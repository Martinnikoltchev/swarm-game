import { ARENA_PROPS, COMBAT_CONSTANTS, ECONOMY_RULES } from './catalog.js';
import {
  detAbs,
  detAtan2,
  detClamp,
  detCos,
  detFloor,
  detHypot,
  detLerp,
  detMax,
  detMin,
  detNormalizeAngle,
  detSin,
  detSortBy,
  nextRngFloat,
  nextRngRange,
} from './math-det.js';
import { SIM_ARENA_HALF_HEIGHT, SIM_ARENA_HALF_WIDTH, SIM_FIXED_DT } from './protocol.js';
import { resolveEnemySeparationSpatial } from './spatial-grid.js';
import type {
  DropKind,
  DropState,
  EnemyRole,
  EnemyState,
  GuardianAttackShape,
  GuardianState,
  HazardRingState,
  KilnState,
  LossCause,
  PillarState,
  PlayerState,
  SimEvent,
  SimState,
} from './types.js';

export function cleanZero(v: number): number {
  return v === 0 ? 0 : v;
}

export function detRoundInt(v: number): number {
  return cleanZero(detFloor(v + 0.5));
}

export function pushSimEvent(state: SimState, event: SimEvent): void {
  state.simEvents.push(event);
}

export function addKilnHeat(state: SimState, delta: number, fromCrisis: boolean): void {
  if (state.kilnHot || state.phase === 'lost' || state.phase === 'victory') return;
  state.kilnHeat01 = detClamp(state.kilnHeat01 + delta, 0, 1);
  if (fromCrisis && delta > 0) {
    state.kilnCrisisContributed = true;
  }
  if (state.kilnHeat01 >= 1) {
    state.kilnHot = true;
    pushSimEvent(state, {
      type: 'kiln_ready',
      tick: state.tick,
      kilnTier: state.kilnTier,
    });
    if (state.kilnCrisisContributed) {
      state.totalCrisisKilns += 1;
    }
  }
}

export function separateFromPillars(
  entity: { x: number; y: number; radius: number },
  pillars: readonly PillarState[],
): void {
  for (let i = 0; i < pillars.length; i += 1) {
    const p = pillars[i]!;
    const dx = entity.x - p.x;
    const dy = entity.y - p.y;
    const d = detHypot(dx, dy);
    const minSep = entity.radius + p.radius;
    if (d > 1e-4 && d < minSep) {
      const push = minSep - d;
      entity.x = cleanZero(entity.x + (dx / d) * push);
      entity.y = cleanZero(entity.y + (dy / d) * push);
    } else if (d <= 1e-4) {
      entity.x = cleanZero(entity.x + minSep);
    }
  }
}

/**
 * Separates a body from all solid Map 1 terrain circles (pillars, kilns, and ARENA_PROPS).
 * Returns true if any obstacle pushed the entity, enabling tangential wall-slide steering.
 */
export function separateFromObstacles(
  entity: { x: number; y: number; radius: number },
  pillars: readonly PillarState[],
  kilns: readonly KilnState[],
  props = ARENA_PROPS,
): { pushed: boolean; normalX: number; normalY: number } {
  let pushed = false;
  let lastNx = 0;
  let lastNy = 0;
  const applyCircleList = (list: ReadonlyArray<{ readonly x: number; readonly y: number; readonly radius: number }>): void => {
    for (let i = 0; i < list.length; i += 1) {
      const o = list[i]!;
      const dx = entity.x - o.x;
      const dy = entity.y - o.y;
      const d = detHypot(dx, dy);
      const minSep = entity.radius + o.radius;
      if (d > 1e-4 && d < minSep) {
        const nx = dx / d;
        const ny = dy / d;
        const push = minSep - d;
        entity.x = cleanZero(entity.x + nx * push);
        entity.y = cleanZero(entity.y + ny * push);
        pushed = true;
        lastNx = nx;
        lastNy = ny;
      } else if (d <= 1e-4) {
        entity.x = cleanZero(entity.x + minSep);
        pushed = true;
        lastNx = 1;
        lastNy = 0;
      }
    }
  };
  applyCircleList(pillars);
  applyCircleList(kilns);
  applyCircleList(props);
  return { pushed, normalX: lastNx, normalY: lastNy };
}

/**
 * Spawns XP, Gold, or Shard drops.
 * When drops.length >= 64, excess XP/Gold is folded into the nearest same-kind drop
 * across the arena (with deterministic ID tie-break) so currency is NEVER lost.
 */
export function spawnDrop(
  state: SimState,
  kind: DropKind,
  x: number,
  y: number,
  amount: number,
  offsetAngle = 0,
): void {
  if (amount <= 0) return;
  if (state.drops.length >= COMBAT_CONSTANTS.maxDropsBeforeFold && (kind === 'xp' || kind === 'gold')) {
    let nearest: DropState | undefined = undefined;
    let bestDist = Infinity;
    for (let i = 0; i < state.drops.length; i += 1) {
      const d = state.drops[i]!;
      if (d.kind !== kind) continue;
      const dist = detHypot(d.x - x, d.y - y);
      if (dist < bestDist || (dist === bestDist && nearest !== undefined && d.id < nearest.id)) {
        bestDist = dist;
        nearest = d;
      }
    }
    if (nearest !== undefined) {
      nearest.amount += amount;
      nearest.ageTicks = 0;
      return;
    }
  }

  const spread = kind === 'shard' ? 18 : 10;
  const ox = detCos(offsetAngle) * spread;
  const oy = detSin(offsetAngle) * spread;
  const dropPos = {
    x: detClamp(x + ox, -SIM_ARENA_HALF_WIDTH + 28, SIM_ARENA_HALF_WIDTH - 28),
    y: detClamp(y + oy, -SIM_ARENA_HALF_HEIGHT + 28, SIM_ARENA_HALF_HEIGHT - 28),
    radius: 14,
  };
  separateFromObstacles(dropPos, state.pillars, state.kilns, ARENA_PROPS);
  state.drops.push({
    id: state.nextEntityId++,
    kind,
    x: detClamp(dropPos.x, -SIM_ARENA_HALF_WIDTH + 28, SIM_ARENA_HALF_WIDTH - 28),
    y: detClamp(dropPos.y, -SIM_ARENA_HALF_HEIGHT + 28, SIM_ARENA_HALF_HEIGHT - 28),
    amount,
    ageTicks: 0,
  });
}

export function pickEdgePosition(
  rng: { state: number },
  refX: number,
  refY: number,
  margin: number,
  moveVx = 0,
  moveVy = 0,
): { x: number; y: number } {
  const minX = -SIM_ARENA_HALF_WIDTH + margin;
  const maxX = SIM_ARENA_HALF_WIDTH - margin;
  const minY = -SIM_ARENA_HALF_HEIGHT + margin;
  const maxY = SIM_ARENA_HALF_HEIGHT - margin;

  // Bias most rim spawns ahead of sustained movement so endless linear kiting runs into courtyard packs.
  const spd = detHypot(moveVx, moveVy);
  const useLead = spd > 80 && nextRngFloat(rng) < 0.68;
  let preferredSide = -1;
  if (useLead) {
    if (detAbs(moveVx) >= detAbs(moveVy)) {
      preferredSide = moveVx >= 0 ? 1 : 3;
    } else {
      preferredSide = moveVy >= 0 ? 2 : 0;
    }
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const side =
      preferredSide >= 0
        ? (preferredSide + attempt) % 4
        : (detFloor(nextRngFloat(rng) * 4) + attempt) % 4;
    let x = refX;
    let y = refY;
    if (side === 0) {
      x = refX + nextRngRange(rng, -500, 500);
      y = refY - nextRngRange(rng, 330, 420);
    } else if (side === 1) {
      x = refX + nextRngRange(rng, 480, 600);
      y = refY + nextRngRange(rng, -340, 340);
    } else if (side === 2) {
      x = refX + nextRngRange(rng, -500, 500);
      y = refY + nextRngRange(rng, 330, 420);
    } else {
      x = refX - nextRngRange(rng, 480, 600);
      y = refY + nextRngRange(rng, -340, 340);
    }
    x = detClamp(x, minX, maxX);
    y = detClamp(y, minY, maxY);
    if (detHypot(x - refX, y - refY) >= 220) {
      return { x: cleanZero(x), y: cleanZero(y) };
    }
  }

  // Fallback opposite quadrant away from wall corner
  const fx = refX >= 0 ? detClamp(refX - 560, minX, maxX) : detClamp(refX + 560, minX, maxX);
  const fy = refY >= 0 ? detClamp(refY - 360, minY, maxY) : detClamp(refY + 360, minY, maxY);
  return { x: cleanZero(fx), y: cleanZero(fy) };
}

export function spawnEnemy(
  rng: { state: number },
  nextId: number,
  role: EnemyRole,
  refX: number,
  refY: number,
  overridePos?: { x: number; y: number },
  elapsedSec = 0,
  moveVx = 0,
  moveVy = 0,
): EnemyState {
  const radius =
    role === 'boss'
      ? COMBAT_CONSTANTS.bossRadius
      : role === 'heavy'
        ? COMBAT_CONSTANTS.heavyRadius
        : role === 'thrower'
          ? COMBAT_CONSTANTS.throwerRadius
          : COMBAT_CONSTANTS.swarmerRadius;
  const maxHp =
    role === 'boss'
      ? COMBAT_CONSTANTS.bossMaxHp
      : role === 'heavy'
        ? elapsedSec >= 180
          ? 20
          : 16
        : role === 'thrower'
          ? elapsedSec >= 300
            ? 5
            : 4
          : elapsedSec >= 420
            ? 2
            : 1;
  const pos = overridePos ?? pickEdgePosition(rng, refX, refY, radius + 12, moveVx, moveVy);
  const dx = refX - pos.x;
  const dy = refY - pos.y;
  const d = detHypot(dx, dy) || 1;
  return {
    id: nextId,
    role,
    x: cleanZero(pos.x),
    y: cleanZero(pos.y),
    vx: 0,
    vy: 0,
    radius,
    hp: maxHp,
    maxHp,
    facingX: cleanZero(dx / d),
    facingY: cleanZero(dy / d),
    intent: 'move',
    actionCooldownTicks: role === 'thrower' ? 96 : role === 'boss' ? 90 : 0,
    windupTicks: 0,
    windupMaxTicks:
      role === 'boss'
        ? COMBAT_CONSTANTS.bossWindupTicks
        : role === 'heavy'
          ? COMBAT_CONSTANTS.heavyWindupTicks
          : role === 'thrower'
            ? 30
            : 0,
    recoverTicks: 0,
    targetPlayerId: null,
    targetGuardianId: null,
    targetX: cleanZero(refX),
    targetY: cleanZero(refY),
    attackPattern: 0,
    shardInterruptDropped: false,
    bossBreakPhase: 0,
    resinTicks: 0,
    emberTicks: 0,
    tideTicks: 0,
    brittleTicks: 0,
    seedCount: 0,
    seedTickCooldown: 0,
  };
}

/**
 * Zero-allocation O(N) linear min-scan with deterministic ID tie-break.
 */
export function pickNearestEnemy(
  enemies: readonly EnemyState[],
  x: number,
  y: number,
  maxDist: number,
  preferHeavyWindup: boolean,
): EnemyState | undefined {
  let bestWindup: EnemyState | undefined;
  let bestWindupDist = Infinity;
  let bestAny: EnemyState | undefined;
  let bestAnyDist = Infinity;

  for (let i = 0; i < enemies.length; i += 1) {
    const e = enemies[i]!;
    if (e.hp <= 0) continue;
    const dist = detHypot(e.x - x, e.y - y);

    if (
      preferHeavyWindup &&
      (e.role === 'heavy' || e.role === 'boss') &&
      e.intent === 'windup' &&
      dist <= COMBAT_CONSTANTS.heavyInterruptRange + e.radius
    ) {
      if (
        dist < bestWindupDist ||
        (dist === bestWindupDist && bestWindup !== undefined && e.id < bestWindup.id)
      ) {
        bestWindupDist = dist;
        bestWindup = e;
      }
    }

    if (dist <= maxDist + e.radius) {
      if (
        dist < bestAnyDist ||
        (dist === bestAnyDist && bestAny !== undefined && e.id < bestAny.id)
      ) {
        bestAnyDist = dist;
        bestAny = e;
      }
    }
  }

  return bestWindup ?? bestAny;
}

/**
 * Zero-allocation O(P) nearest alive player lookup with deterministic playerId tie-break.
 */
export function pickNearestAlivePlayer(
  players: readonly PlayerState[],
  x: number,
  y: number,
): PlayerState | undefined {
  let best: PlayerState | undefined;
  let bestDist = Infinity;
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i]!;
    if (!p.alive) continue;
    const d = detHypot(p.hero.x - x, p.hero.y - y);
    if (d < bestDist || (d === bestDist && best !== undefined && p.playerId < best.playerId)) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/**
 * Zero-allocation nearest standing guardian lookup across all alive players (deterministic guardian ID tie-break).
 */
export function pickNearestStandingGuardian(
  players: readonly PlayerState[],
  x: number,
  y: number,
): { player: PlayerState; guardian: GuardianState } | undefined {
  let bestPlayer: PlayerState | undefined;
  let bestGuardian: GuardianState | undefined;
  let bestDist = Infinity;

  for (let pi = 0; pi < players.length; pi += 1) {
    const p = players[pi]!;
    if (!p.alive) continue;
    for (let gi = 0; gi < p.guardians.length; gi += 1) {
      const g = p.guardians[gi]!;
      if (g.shattered) continue;
      const d = detHypot(g.x - x, g.y - y);
      if (
        d < bestDist ||
        (d === bestDist && bestGuardian !== undefined && g.id < bestGuardian.id)
      ) {
        bestDist = d;
        bestGuardian = g;
        bestPlayer = p;
      }
    }
  }

  if (bestPlayer !== undefined && bestGuardian !== undefined) {
    return { player: bestPlayer, guardian: bestGuardian };
  }
  return undefined;
}

function findStandingGuardianById(
  players: readonly PlayerState[],
  guardianId: number | null,
): { player: PlayerState; guardian: GuardianState } | undefined {
  if (guardianId === null) return undefined;
  for (let pi = 0; pi < players.length; pi += 1) {
    const p = players[pi]!;
    if (!p.alive) continue;
    for (let gi = 0; gi < p.guardians.length; gi += 1) {
      const g = p.guardians[gi]!;
      if (g.id === guardianId && !g.shattered) {
        return { player: p, guardian: g };
      }
    }
  }
  return undefined;
}

export function applyHeroCrack(state: SimState, player: PlayerState, cause: LossCause): void {
  const hero = player.hero;
  if (
    state.phase !== 'playing' ||
    !player.alive ||
    hero.invulnTicks > 0 ||
    player.kilnBreatherTicks > 0
  ) {
    return;
  }

  hero.crackCount = detMin(hero.maxCracks, hero.crackCount + 1);
  hero.invulnTicks = COMBAT_CONSTANTS.heroInvulnTicks;
  state.hitStopTicks = detMax(state.hitStopTicks, 3);
  addKilnHeat(state, ECONOMY_RULES.crisisHeatHeroCrack, true);

  pushSimEvent(state, {
    type: 'hero_crack',
    tick: state.tick,
    ownerPlayerId: player.playerId,
    x: hero.x,
    y: hero.y,
    cause,
    cracks: hero.crackCount,
    maxCracks: hero.maxCracks,
  });

  if (hero.crackCount >= hero.maxCracks) {
    player.alive = false;
    player.lossCause = cause;
    pushSimEvent(state, {
      type: 'hero_down',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      x: hero.x,
      y: hero.y,
      cause,
    });

    const anyAlive = state.players.some((p) => p.alive);
    if (!anyAlive) {
      state.phase = 'lost';
      state.lossCause = cause;
    }
  }
}

/**
 * Applies crack damage to a guardian using dedicated `invulnTicks` (separate from visuals).
 * Heavy/Boss shatter slams pass `bypassMinorInvuln = true` so a minor Swarmer tap NEVER
 * immunizes a guardian against a Heavy/Boss shatter slam.
 */
export function applyGuardianCrack(
  state: SimState,
  player: PlayerState,
  g: GuardianState,
  amount: number,
  bypassMinorInvuln: boolean,
): void {
  if (g.shattered || !player.alive || player.kilnBreatherTicks > 0) return;
  if (!bypassMinorInvuln && g.invulnTicks > 0) return;

  g.cracks = detMin(g.maxCracks, g.cracks + amount);
  g.invulnTicks = COMBAT_CONSTANTS.guardianInvulnTicks;

  if (g.cracks >= g.maxCracks) {
    g.shattered = true;
    g.lit = false;
    g.chargeFraction = 0;
    g.invulnTicks = 0;
    g.reformTicksRemaining = g.reformMaxTicks;
    player.totalGuardiansShattered += 1;
    state.hitStopTicks = detMax(state.hitStopTicks, 3);
    addKilnHeat(state, ECONOMY_RULES.crisisHeatGuardianShatter, true);

    pushSimEvent(state, {
      type: 'guardian_shatter',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: g.kind,
      x: g.x,
      y: g.y,
      gilded: g.gilded,
    });

    let standing = 0;
    for (let i = 0; i < player.guardians.length; i += 1) {
      if (!player.guardians[i]!.shattered) standing += 1;
    }
    player.chorusCharge = detMin(player.chorusCharge, standing);
    player.chorusLitCount = detFloor(player.chorusCharge);
  } else {
    pushSimEvent(state, {
      type: 'guardian_crack',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: g.kind,
      x: g.x,
      y: g.y,
      cracks: g.cracks,
      maxCracks: g.maxCracks,
    });
  }
}

/**
 * Immediately removes defeated enemies (`hp <= 0`), handles Boss 66%/33% carapace breaks,
 * awards drops & victory, and eliminates corpse push or phantom Heavy interrupts.
 */
export function pruneDefeatedEnemies(state: SimState, rng: { state: number }): void {
  let hasDead = false;
  const pendingSummons: Array<{ role: EnemyRole; x: number; y: number }> = [];
  let swarmerCount = 0;
  let throwerCount = 0;
  let heavyCount = 0;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    if (e.hp > 0) {
      if (e.role === 'swarmer') swarmerCount += 1;
      else if (e.role === 'thrower') throwerCount += 1;
      else if (e.role === 'heavy') heavyCount += 1;
    }
  }

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    if (e.role === 'boss' && e.hp > 0) {
      if (e.bossBreakPhase === 0 && e.hp <= e.maxHp * 0.66) {
        e.bossBreakPhase = 1;
        e.intent = 'stagger';
        e.windupTicks = 0;
        e.recoverTicks = 75;
        e.actionCooldownTicks = 60;
        pushSimEvent(state, {
          type: 'boss_break',
          tick: state.tick,
          enemyId: e.id,
          x: e.x,
          y: e.y,
          phase: 1,
        });
        spawnDrop(state, 'shard', e.x, e.y, 1, 0.4);
        spawnDrop(state, 'gold', e.x, e.y, ECONOMY_RULES.goldBossBreak, 2.2);
        spawnDrop(state, 'xp', e.x, e.y, ECONOMY_RULES.xpBossBreak, -1.5);
        // Phase 1 reinforcement wave: 6 Swarmers + 1 Thrower
        for (let s = 0; s < 6 && swarmerCount < 64; s += 1) {
          const ang = (s / 6) * 6.283185 + 0.4;
          pendingSummons.push({
            role: 'swarmer',
            x: detClamp(e.x + detCos(ang) * 165, -SIM_ARENA_HALF_WIDTH + 32, SIM_ARENA_HALF_WIDTH - 32),
            y: detClamp(e.y + detSin(ang) * 165, -SIM_ARENA_HALF_HEIGHT + 32, SIM_ARENA_HALF_HEIGHT - 32),
          });
          swarmerCount += 1;
        }
        if (throwerCount < 4) {
          pendingSummons.push({
            role: 'thrower',
            x: detClamp(e.x + 205, -SIM_ARENA_HALF_WIDTH + 36, SIM_ARENA_HALF_WIDTH - 36),
            y: detClamp(e.y - 40, -SIM_ARENA_HALF_HEIGHT + 36, SIM_ARENA_HALF_HEIGHT - 36),
          });
          throwerCount += 1;
        }
      } else if (e.bossBreakPhase === 1 && e.hp <= e.maxHp * 0.33) {
        e.bossBreakPhase = 2;
        e.intent = 'stagger';
        e.windupTicks = 0;
        e.recoverTicks = 75;
        e.windupMaxTicks = 96;
        e.actionCooldownTicks = 48;
        pushSimEvent(state, {
          type: 'boss_break',
          tick: state.tick,
          enemyId: e.id,
          x: e.x,
          y: e.y,
          phase: 2,
        });
        spawnDrop(state, 'shard', e.x, e.y, 1, 1.2);
        spawnDrop(state, 'gold', e.x, e.y, ECONOMY_RULES.goldBossBreak, -0.6);
        spawnDrop(state, 'xp', e.x, e.y, ECONOMY_RULES.xpBossBreak, 2.8);
        // Phase 2 overdrive summons: 1 Heavy (if < 2) + 6 Swarmers
        if (heavyCount < 2) {
          pendingSummons.push({
            role: 'heavy',
            x: detClamp(e.x - 180, -SIM_ARENA_HALF_WIDTH + 40, SIM_ARENA_HALF_WIDTH - 40),
            y: detClamp(e.y + 45, -SIM_ARENA_HALF_HEIGHT + 40, SIM_ARENA_HALF_HEIGHT - 40),
          });
          heavyCount += 1;
        }
        for (let s = 0; s < 6 && swarmerCount < 70; s += 1) {
          const ang = (s / 6) * 6.283185 + 1.1;
          pendingSummons.push({
            role: 'swarmer',
            x: detClamp(e.x + detCos(ang) * 168, -SIM_ARENA_HALF_WIDTH + 32, SIM_ARENA_HALF_WIDTH - 32),
            y: detClamp(e.y + detSin(ang) * 168, -SIM_ARENA_HALF_HEIGHT + 32, SIM_ARENA_HALF_HEIGHT - 32),
          });
          swarmerCount += 1;
        }
      }
    }
    if (e.hp <= 0) {
      hasDead = true;
    }
  }

  if (hasDead) {
    const alive: EnemyState[] = [];
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      if (e.hp > 0) {
        alive.push(e);
        continue;
      }

      state.totalDefeated += 1;
      pushSimEvent(state, {
        type: 'enemy_killed',
        tick: state.tick,
        enemyId: e.id,
        role: e.role,
        x: e.x,
        y: e.y,
        radius: e.radius,
      });

      if (e.role === 'swarmer') {
        spawnDrop(state, 'xp', e.x, e.y, ECONOMY_RULES.xpSwarmer, 0);
        if (nextRngFloat(rng) < ECONOMY_RULES.goldSwarmerChance) {
          spawnDrop(state, 'gold', e.x, e.y, ECONOMY_RULES.goldSwarmer, 2.1);
        }
      } else if (e.role === 'thrower') {
        spawnDrop(state, 'xp', e.x, e.y, ECONOMY_RULES.xpThrower, 0.3);
        spawnDrop(state, 'gold', e.x, e.y, ECONOMY_RULES.goldThrower, 2.7);
      } else if (e.role === 'heavy') {
        spawnDrop(state, 'xp', e.x, e.y, ECONOMY_RULES.xpHeavy, -0.4);
        spawnDrop(state, 'gold', e.x, e.y, ECONOMY_RULES.goldHeavy, 1.5);
        spawnDrop(state, 'shard', e.x, e.y, 1, 3.1);
      } else {
        state.bossDefeated = true;
        state.phase = 'victory';
        pushSimEvent(state, {
          type: 'victory',
          tick: state.tick,
          x: e.x,
          y: e.y,
        });
      }
    }

    state.enemies = alive;
  }

  if (pendingSummons.length > 0 && state.phase === 'playing') {
    const elapsedSec = state.elapsedTicks * SIM_FIXED_DT;
    const anchor = state.players.find((p) => p.alive) ?? state.players[0]!;
    for (let i = 0; i < pendingSummons.length; i += 1) {
      const s = pendingSummons[i]!;
      const spawned = spawnEnemy(
        rng,
        state.nextEntityId++,
        s.role,
        anchor.hero.x,
        anchor.hero.y,
        { x: s.x, y: s.y },
        elapsedSec,
      );
      separateFromObstacles(spawned, state.pillars, state.kilns, ARENA_PROPS);
      state.enemies.push(spawned);
    }
  }
}

export function updateHazards(state: SimState): void {
  if (state.hazards.length === 0) return;
  const surviving: HazardRingState[] = [];
  for (let i = 0; i < state.hazards.length; i += 1) {
    const h = state.hazards[i]!;
    const age = h.ageTicks + 1;
    if (age >= h.maxAgeTicks) {
      pushSimEvent(state, {
        type: 'ring_impact',
        tick: state.tick,
        hazardId: h.id,
        x: h.x,
        y: h.y,
        radius: h.radius,
        fromBoss: h.fromBoss,
      });
      for (let pi = 0; pi < state.players.length; pi += 1) {
        const player = state.players[pi]!;
        if (!player.alive) continue;
        const hero = player.hero;
        if (detHypot(hero.x - h.x, hero.y - h.y) <= h.radius + hero.radius * 0.55) {
          applyHeroCrack(state, player, h.fromBoss ? 'boss' : 'thrower');
        }
        for (let gi = 0; gi < player.guardians.length; gi += 1) {
          const g = player.guardians[gi]!;
          if (!g.shattered && detHypot(g.x - h.x, g.y - h.y) <= h.radius + g.radius * 0.55) {
            applyGuardianCrack(state, player, g, h.fromBoss ? 2 : 1, h.fromBoss);
          }
        }
      }
    } else {
      surviving.push({
        id: h.id,
        sourceEnemyId: h.sourceEnemyId,
        x: h.x,
        y: h.y,
        radius: h.radius,
        ageTicks: age,
        maxAgeTicks: h.maxAgeTicks,
        fromBoss: h.fromBoss,
      });
    }
  }
  state.hazards = surviving;
}

export function spawnWaveEnemies(state: SimState, elapsedSec: number, rng: { state: number }): void {
  const playerExtra = (state.players.length - 1) * 8;
  // Gentle ~12s surge pulse every 60s after 1:50 once the player's band has grown
  const inMiniSurge = elapsedSec >= 110 && !state.bossSpawned && detFloor(elapsedSec) % 60 < 12;
  const surgeBonus = inMiniSurge ? 10 : 0;
  const maxSwarmers =
    (state.bossSpawned
      ? 44
      : elapsedSec < 16
        ? 18
        : elapsedSec < 50
          ? 34
          : elapsedSec < 95
            ? 48
            : elapsedSec < 180
              ? 64
              : elapsedSec < 360
                ? 78
                : elapsedSec < 540
                  ? 92
                  : 108) +
    surgeBonus +
    playerExtra;
  const maxThrowers = state.bossSpawned
    ? 3
    : elapsedSec < 22
      ? 1
      : elapsedSec < 75
        ? 2
        : elapsedSec < 240
          ? 3
          : 4;
  const maxHeavies = elapsedSec < 50 ? 1 : elapsedSec < 180 ? 2 : 3;

  let swarmerCount = 0;
  let throwerCount = 0;
  let heavyCount = 0;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const role = state.enemies[i]!.role;
    if (role === 'swarmer') swarmerCount += 1;
    else if (role === 'thrower') throwerCount += 1;
    else if (role === 'heavy') heavyCount += 1;
  }

  const anchor = state.players.find((p) => p.alive) ?? state.players[0]!;
  const refX = anchor.hero.x;
  const refY = anchor.hero.y;
  const refVx = anchor.hero.vx;
  const refVy = anchor.hero.vy;

  state.swarmerSpawnTimerTicks -= 1;
  if (state.swarmerSpawnTimerTicks <= 0) {
    const baseCd = state.bossSpawned
      ? 48
      : elapsedSec < 16
        ? 56
        : elapsedSec < 50
          ? 38
          : elapsedSec < 95
            ? 36
            : elapsedSec < 180
              ? 34
              : elapsedSec < 360
                ? 30
                : elapsedSec < 540
                  ? 28
                  : 26;
    state.swarmerSpawnTimerTicks = inMiniSurge ? detMax(20, baseCd - 3) : baseCd;
    if (swarmerCount < maxSwarmers) {
      const targetPack = state.bossSpawned
        ? 2
        : elapsedSec < 14
          ? 1
          : elapsedSec < 18
            ? 2
            : elapsedSec < 95
              ? 3
              : elapsedSec < 360
                ? 4
                : 5;
      const packSize = detMin(targetPack + (inMiniSurge ? 2 : 0), maxSwarmers - swarmerCount);
      const lead = spawnEnemy(rng, state.nextEntityId++, 'swarmer', refX, refY, undefined, elapsedSec, refVx, refVy);
      separateFromObstacles(lead, state.pillars, state.kilns, ARENA_PROPS);
      state.enemies.push(lead);
      for (let pi = 1; pi < packSize; pi += 1) {
        const ang = (pi / packSize) * 6.283185 + nextRngFloat(rng) * 0.6;
        const dist = 26 + nextRngFloat(rng) * 42;
        const px = detClamp(
          lead.x + detCos(ang) * dist,
          -SIM_ARENA_HALF_WIDTH + 24,
          SIM_ARENA_HALF_WIDTH - 24,
        );
        const py = detClamp(
          lead.y + detSin(ang) * dist,
          -SIM_ARENA_HALF_HEIGHT + 24,
          SIM_ARENA_HALF_HEIGHT - 24,
        );
        const member = spawnEnemy(rng, state.nextEntityId++, 'swarmer', refX, refY, { x: px, y: py }, elapsedSec);
        separateFromObstacles(member, state.pillars, state.kilns, ARENA_PROPS);
        state.enemies.push(member);
      }
    }
  }

  state.throwerSpawnTimerTicks -= 1;
  if (state.throwerSpawnTimerTicks <= 0) {
    state.throwerSpawnTimerTicks = elapsedSec < 25 ? 280 : elapsedSec < 180 ? 220 : 190;
    if (throwerCount < maxThrowers) {
      const th = spawnEnemy(rng, state.nextEntityId++, 'thrower', refX, refY, undefined, elapsedSec, refVx, refVy);
      separateFromObstacles(th, state.pillars, state.kilns, ARENA_PROPS);
      state.enemies.push(th);
    }
  }

  state.heavySpawnTimerTicks -= 1;
  if (state.heavySpawnTimerTicks <= 0) {
    state.heavySpawnTimerTicks = elapsedSec < 45 ? 780 : elapsedSec < 160 ? 540 : 450;
    if (heavyCount < maxHeavies) {
      const hv = spawnEnemy(rng, state.nextEntityId++, 'heavy', refX, refY, undefined, elapsedSec, refVx, refVy);
      separateFromObstacles(hv, state.pillars, state.kilns, ARENA_PROPS);
      state.enemies.push(hv);
    }
  }
}

function isEnemiesSortedById(enemies: readonly EnemyState[]): boolean {
  for (let i = 1; i < enemies.length; i += 1) {
    if (enemies[i]!.id < enemies[i - 1]!.id) return false;
  }
  return true;
}

/**
 * Updates enemy body statuses, AI intents, Heavy/Boss range+cone-verified slams,
 * O(N) spatial-grid separation, pillar separation, and guardian/hero collisions.
 */
export function updateEnemies(state: SimState, elapsedSec: number, rng: { state: number }): void {
  // Phase 1: Tick body statuses & immediately prune enemies killed by Ember DoT.
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    if (e.resinTicks > 0) e.resinTicks -= 1;
    if (e.tideTicks > 0) e.tideTicks -= 1;
    if (e.brittleTicks > 0) e.brittleTicks -= 1;
    if (e.emberTicks > 0) {
      e.emberTicks -= 1;
      e.seedTickCooldown += 1;
      if (e.seedTickCooldown >= 30) {
        e.seedTickCooldown = 0;
        e.hp -= 1;
      }
    }
  }
  pruneDefeatedEnemies(state, rng);
  if (state.enemies.length === 0 || state.phase !== 'playing') return;

  // Phase 2: AI steering, thrower casts, and Heavy/Boss windups & slams.
  const swarmerSpeed = detMin(192, 104 + elapsedSec * 0.26);
  const throwerSpeed = elapsedSec >= 90 ? 86 : 68;
  const heavySpeed = elapsedSec >= 110 ? 70 : 58;
  const bossSpeed = 68;

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    // Stacked resin (> 150 ticks) applies stronger slow (0.50x) vs single resin (0.58x)
    const slowMult = e.resinTicks > 150 ? 0.5 : e.resinTicks > 0 ? 0.58 : 1.0;

    const targetPlayer = pickNearestAlivePlayer(state.players, e.x, e.y) ?? state.players[0]!;
    const hero = targetPlayer.hero;
    const dxHero = hero.x - e.x;
    const dyHero = hero.y - e.y;
    const distHero = detHypot(dxHero, dyHero) || 1;
    const dirHeroX = dxHero / distHero;
    const dirHeroY = dyHero / distHero;

    if (e.role === 'swarmer') {
      let aimDirX = dirHeroX;
      let aimDirY = dirHeroY;
      // Half of distant swarmers lead the player's heading to cut off endless linear circling.
      if (distHero > 135 && (e.id & 1) === 0) {
        const lx = hero.x + hero.vx * 0.65 - e.x;
        const ly = hero.y + hero.vy * 0.65 - e.y;
        const ld = detHypot(lx, ly);
        if (ld > 1) {
          aimDirX = lx / ld;
          aimDirY = ly / ld;
        }
      }
      e.facingX = cleanZero(aimDirX);
      e.facingY = cleanZero(aimDirY);
      e.vx = cleanZero(detLerp(e.vx, aimDirX * swarmerSpeed * slowMult, 0.16));
      e.vy = cleanZero(detLerp(e.vy, aimDirY * swarmerSpeed * slowMult, 0.16));
    } else if (e.role === 'thrower') {
      e.facingX = cleanZero(dirHeroX);
      e.facingY = cleanZero(dirHeroY);
      if (e.intent === 'windup') {
        e.vx = cleanZero(detLerp(e.vx, 0, 0.25));
        e.vy = cleanZero(detLerp(e.vy, 0, 0.25));
        e.windupTicks -= 1;
        if (e.windupTicks <= 0) {
          e.intent = 'move';
          e.actionCooldownTicks = 156;
          state.hazards.push({
            id: state.nextEntityId++,
            sourceEnemyId: e.id,
            x: e.targetX,
            y: e.targetY,
            radius: COMBAT_CONSTANTS.hazardRadius,
            ageTicks: 0,
            maxAgeTicks: COMBAT_CONSTANTS.hazardMaxAgeTicks,
            fromBoss: false,
          });
          pushSimEvent(state, {
            type: 'thrower_cast',
            tick: state.tick,
            enemyId: e.id,
            x: e.x,
            y: e.y,
            targetX: e.targetX,
            targetY: e.targetY,
            radius: COMBAT_CONSTANTS.hazardRadius,
            fromBoss: false,
          });
        }
      } else {
        const desired = distHero < 175 ? -throwerSpeed * 0.7 : distHero > 280 ? throwerSpeed : 0;
        const strafeX = -dirHeroY * 22;
        const strafeY = dirHeroX * 22;
        e.vx = cleanZero(detLerp(e.vx, (dirHeroX * desired + strafeX) * slowMult, 0.12));
        e.vy = cleanZero(detLerp(e.vy, (dirHeroY * desired + strafeY) * slowMult, 0.12));
        e.actionCooldownTicks -= 1;
        if (e.actionCooldownTicks <= 0 && state.hazards.length < 5) {
          e.intent = 'windup';
          e.windupTicks = e.windupMaxTicks;
          e.targetPlayerId = targetPlayer.playerId;
          e.targetX = detClamp(
            hero.x + hero.vx * 0.42,
            -SIM_ARENA_HALF_WIDTH + COMBAT_CONSTANTS.hazardRadius,
            SIM_ARENA_HALF_WIDTH - COMBAT_CONSTANTS.hazardRadius,
          );
          e.targetY = detClamp(
            hero.y + hero.vy * 0.42,
            -SIM_ARENA_HALF_HEIGHT + COMBAT_CONSTANTS.hazardRadius,
            SIM_ARENA_HALF_HEIGHT - COMBAT_CONSTANTS.hazardRadius,
          );
        }
      }
    } else {
      // Heavy & Boss windup / stagger / slam state machine
      const isBoss = e.role === 'boss';
      const moveSpd = (isBoss ? (e.bossBreakPhase >= 2 ? 78 : bossSpeed) : heavySpeed) * slowMult;
      const slamRange = isBoss ? COMBAT_CONSTANTS.bossSlamRange : COMBAT_CONSTANTS.heavySlamRange;
      const slamHalfArc = isBoss
        ? COMBAT_CONSTANTS.bossSlamHalfArc
        : COMBAT_CONSTANTS.heavySlamHalfArc;

      if (e.intent === 'stagger' || e.intent === 'recover') {
        e.vx = cleanZero(detLerp(e.vx, 0, 0.16));
        e.vy = cleanZero(detLerp(e.vy, 0, 0.16));
        e.recoverTicks -= 1;
        if (e.recoverTicks <= 0) e.intent = 'move';
      } else if (e.intent === 'windup') {
        e.vx = cleanZero(detLerp(e.vx, 0, 0.35));
        e.vy = cleanZero(detLerp(e.vy, 0, 0.35));

        // Track target during early windup, then lock slam direction cleanly for fair telegraph dodging
        const lockTick = detFloor(e.windupMaxTicks * COMBAT_CONSTANTS.heavyAimLockFraction);
        if (e.windupTicks < lockTick) {
          const locked = findStandingGuardianById(state.players, e.targetGuardianId);
          if (locked) {
            e.targetPlayerId = locked.player.playerId;
            e.targetX = locked.guardian.x;
            e.targetY = locked.guardian.y;
          } else {
            e.targetGuardianId = null;
            e.targetPlayerId = targetPlayer.playerId;
            e.targetX = hero.x;
            e.targetY = hero.y;
          }
          const tx = e.targetX - e.x;
          const ty = e.targetY - e.y;
          const td = detHypot(tx, ty) || 1;
          e.facingX = cleanZero(tx / td);
          e.facingY = cleanZero(ty / td);
        }

        e.windupTicks += 1;
        if (e.windupTicks >= e.windupMaxTicks) {
          const slamAngle = detAtan2(e.facingY, e.facingX);
          pushSimEvent(state, {
            type: 'heavy_slam',
            tick: state.tick,
            enemyId: e.id,
            role: isBoss ? 'boss' : 'heavy',
            x: e.x,
            y: e.y,
            targetX: e.targetX,
            targetY: e.targetY,
            angle: slamAngle,
            halfArc: slamHalfArc,
            range: slamRange,
          });

          // STRICT RANGE + CONE VERIFICATION AT IMPACT TICK (zero teleport-shatter across map!)
          for (let pi = 0; pi < state.players.length; pi += 1) {
            const p = state.players[pi]!;
            if (!p.alive) continue;

            for (let gi = 0; gi < p.guardians.length; gi += 1) {
              const g = p.guardians[gi]!;
              if (g.shattered) continue;
              const gd = detHypot(g.x - e.x, g.y - e.y);
              if (gd > slamRange + g.radius) continue;
              const gDiff = detAbs(detNormalizeAngle(detAtan2(g.y - e.y, g.x - e.x) - slamAngle));
              if (gDiff <= slamHalfArc || gd <= e.radius + g.radius + 12) {
                // Heavy/Boss slam ALWAYS bypasses minor Swarmer-tap i-frames!
                applyGuardianCrack(state, p, g, g.maxCracks, true);
              }
            }

            const ph = p.hero;
            const hd = detHypot(ph.x - e.x, ph.y - e.y);
            if (hd <= slamRange + ph.radius) {
              const hDiff = detAbs(
                detNormalizeAngle(detAtan2(ph.y - e.y, ph.x - e.x) - slamAngle),
              );
              if (hDiff <= slamHalfArc || hd <= e.radius + ph.radius + 12) {
                applyHeroCrack(state, p, isBoss ? 'boss' : 'heavy');
              }
            }
          }

          e.intent = 'recover';
          e.windupTicks = 0;
          e.recoverTicks = isBoss
            ? e.bossBreakPhase >= 1
              ? 48
              : COMBAT_CONSTANTS.bossRecoverTicks
            : COMBAT_CONSTANTS.heavyRecoverTicks;
          e.targetGuardianId = null;
          e.targetPlayerId = null;
          e.attackPattern = (e.attackPattern + 1) % 2;
        }
      } else {
        if (isBoss) {
          e.actionCooldownTicks -= 1;
          const maxHazards = e.bossBreakPhase >= 2 ? 9 : e.bossBreakPhase >= 1 ? 7 : 5;
          if (e.actionCooldownTicks <= 0 && e.attackPattern === 1 && state.hazards.length < maxHazards) {
            const minX = -SIM_ARENA_HALF_WIDTH + COMBAT_CONSTANTS.bossHazardRadius;
            const maxX = SIM_ARENA_HALF_WIDTH - COMBAT_CONSTANTS.bossHazardRadius;
            const minY = -SIM_ARENA_HALF_HEIGHT + COMBAT_CONSTANTS.bossHazardRadius;
            const maxY = SIM_ARENA_HALF_HEIGHT - COMBAT_CONSTANTS.bossHazardRadius;
            const ringOffsets: Array<[number, number]> =
              e.bossBreakPhase >= 2
                ? [
                    [0, 0],
                    [130, 0],
                    [-130, 0],
                    [0, 120],
                    [0, -120],
                  ]
                : e.bossBreakPhase === 1
                  ? [
                      [0, 0],
                      [112, 72],
                      [-112, 72],
                    ]
                  : [[0, 0]];
            for (let ri = 0; ri < ringOffsets.length && state.hazards.length < maxHazards; ri += 1) {
              const [ox, oy] = ringOffsets[ri]!;
              const hx = detClamp(hero.x + ox, minX, maxX);
              const hy = detClamp(hero.y + oy, minY, maxY);
              state.hazards.push({
                id: state.nextEntityId++,
                sourceEnemyId: e.id,
                x: hx,
                y: hy,
                radius: COMBAT_CONSTANTS.bossHazardRadius,
                ageTicks: 0,
                maxAgeTicks: COMBAT_CONSTANTS.hazardMaxAgeTicks,
                fromBoss: true,
              });
              pushSimEvent(state, {
                type: 'thrower_cast',
                tick: state.tick,
                enemyId: e.id,
                x: e.x,
                y: e.y,
                targetX: hx,
                targetY: hy,
                radius: COMBAT_CONSTANTS.bossHazardRadius,
                fromBoss: true,
              });
            }
            e.actionCooldownTicks = e.bossBreakPhase >= 2 ? 95 : e.bossBreakPhase === 1 ? 105 : 135;
            e.attackPattern = 0;
          }
        }

        const nearestG = pickNearestStandingGuardian(state.players, e.x, e.y);
        const aimX = nearestG ? nearestG.guardian.x : hero.x;
        const aimY = nearestG ? nearestG.guardian.y : hero.y;
        const adx = aimX - e.x;
        const ady = aimY - e.y;
        const ad = detHypot(adx, ady) || 1;
        e.facingX = cleanZero(adx / ad);
        e.facingY = cleanZero(ady / ad);
        e.vx = cleanZero(detLerp(e.vx, e.facingX * moveSpd, 0.1));
        e.vy = cleanZero(detLerp(e.vy, e.facingY * moveSpd, 0.1));

        const triggerDist = isBoss ? 198 : nearestG ? 168 : 155;
        if (ad <= triggerDist) {
          e.intent = 'windup';
          e.windupTicks = 0;
          e.targetGuardianId = nearestG ? nearestG.guardian.id : null;
          e.targetPlayerId = nearestG ? nearestG.player.playerId : targetPlayer.playerId;
          e.targetX = aimX;
          e.targetY = aimY;
          pushSimEvent(state, {
            type: 'heavy_windup',
            tick: state.tick,
            enemyId: e.id,
            role: isBoss ? 'boss' : 'heavy',
            x: e.x,
            y: e.y,
            targetX: aimX,
            targetY: aimY,
          });
        }
      }
    }
  }

  // Phase 3: Deterministic O(N) uniform spatial-grid separation across all living enemies.
  resolveEnemySeparationSpatial(state.enemies, COMBAT_CONSTANTS.spatialGridCellSize);

  // Phase 4: Velocity integration, arena bounds, pillar separation, and guardian/hero collisions.
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    e.x = detClamp(
      e.x + e.vx * SIM_FIXED_DT,
      -SIM_ARENA_HALF_WIDTH + e.radius + 8,
      SIM_ARENA_HALF_WIDTH - e.radius - 8,
    );
    e.y = detClamp(
      e.y + e.vy * SIM_FIXED_DT,
      -SIM_ARENA_HALF_HEIGHT + e.radius + 8,
      SIM_ARENA_HALF_HEIGHT - e.radius - 8,
    );
    const obs = separateFromObstacles(e, state.pillars, state.kilns, ARENA_PROPS);
    if (obs.pushed) {
      // Gentle tangential slide so swarms stream cleanly around kilns, pillars, and urns instead of flattening
      const vn = e.vx * obs.normalX + e.vy * obs.normalY;
      if (vn < 0) {
        e.vx = cleanZero(e.vx - obs.normalX * vn);
        e.vy = cleanZero(e.vy - obs.normalY * vn);
      }
      const tangSign = (e.id & 1) === 0 ? 1 : -1;
      const tangX = -obs.normalY * tangSign;
      const tangY = obs.normalX * tangSign;
      e.vx = cleanZero(e.vx + tangX * 26);
      e.vy = cleanZero(e.vy + tangY * 26);
      e.x = detClamp(e.x, -SIM_ARENA_HALF_WIDTH + e.radius + 8, SIM_ARENA_HALF_WIDTH - e.radius - 8);
      e.y = detClamp(e.y, -SIM_ARENA_HALF_HEIGHT + e.radius + 8, SIM_ARENA_HALF_HEIGHT - e.radius - 8);
    }

    for (let pi = 0; pi < state.players.length; pi += 1) {
      const player = state.players[pi]!;
      if (!player.alive) continue;

      for (let gi = 0; gi < player.guardians.length; gi += 1) {
        const g = player.guardians[gi]!;
        if (g.shattered) continue;
        const gx = e.x - g.x;
        const gy = e.y - g.y;
        const gd = detHypot(gx, gy);
        const minG = e.radius + g.radius;
        if (gd > 1e-4 && gd < minG) {
          const push = minG - gd;
          e.x = cleanZero(e.x + (gx / gd) * push);
          e.y = cleanZero(e.y + (gy / gd) * push);
          e.vx = cleanZero(e.vx + (gx / gd) * 140);
          e.vy = cleanZero(e.vy + (gy / gd) * 140);
          if (e.role !== 'heavy' && e.role !== 'boss' && e.intent !== 'stagger') {
            applyGuardianCrack(state, player, g, 1, false);
          }
        }
      }

      const hero = player.hero;
      const hx = e.x - hero.x;
      const hy = e.y - hero.y;
      const hd = detHypot(hx, hy);
      const minH = e.radius + hero.radius;
      if (hd > 1e-4 && hd < minH) {
        const push = minH - hd;
        e.x = cleanZero(e.x + (hx / hd) * push);
        e.y = cleanZero(e.y + (hy / hd) * push);
        e.vx = cleanZero(e.vx + (hx / hd) * 165);
        e.vy = cleanZero(e.vy + (hy / hd) * 165);
        if (e.intent !== 'stagger') {
          applyHeroCrack(state, player, e.role);
        }
      }
    }
  }

  if (!isEnemiesSortedById(state.enemies)) {
    state.enemies = detSortBy(state.enemies, (a, b) => a.id - b.id, (item) => item.id);
  }
}

export function getGuardianAttackShapeForKind(kind: GuardianState['kind']): GuardianAttackShape {
  switch (kind) {
    case 'lion':
    case 'bull':
      return 'cleave';
    case 'crane':
    case 'falcon':
      return 'lance';
    case 'boar':
    case 'ram':
      return 'ram';
    case 'owl':
    case 'griffin':
      return 'volley';
    case 'ibis':
    case 'cobra':
      return 'boomerang';
    case 'tortoise':
    case 'stag':
      return 'pulse';
  }
}
