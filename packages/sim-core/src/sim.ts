import {
  PI,
  TAU,
  abs,
  clamp,
  createRng,
  detAtan2,
  detCos,
  detDist,
  detSin,
  floor,
  fnv1a32Init,
  fnv1a32Update,
  lerp,
  max,
  min,
  quantize,
  toHex32,
  wrapAngle,
} from './math-det.ts';
import {
  ARENA_HALF_H,
  ARENA_HALF_W,
  FIXED_DT,
  HERO_RADIUS,
  MAX_HERO_CRACKS,
  SAVE_VERSION,
  SIM_PROTOCOL_HASH,
  type EnemyState,
  type GuardianState,
  type PlayerInput,
  type RenderState,
  type ReplayCheckpoint,
  type ReplayData,
  type ReplayRunResult,
  type SaveEnvelope,
  type SimState,
} from './types.ts';

const HERO_MOVE_SPEED = 225;
const HERO_ACCEL = 14;
const HERO_INVULN_TICKS = 66; // ~1.1s crisp recovery window
const HERO_PULSE_RANGE = 78;
const HERO_PULSE_DAMAGE = 1;
const HERO_PULSE_KNOCKBACK = 260;

const GUARDIAN_LEASH_RADIUS = 64;
const GUARDIAN_FOLLOW_RATE = 10;

const CHORUS_BASE_CHARGE_PER_SEC = 0.88; // ~1.14s per guardian slot
const CHORUS_PRESSURE_BONUS = 0.24; // Faster pulse when Swarmers press close

const BULWARK_RANGE = 132;
const BULWARK_HALF_ARC = 1.08;
const BULWARK_BASE_DAMAGE = 2;
const BULWARK_KNOCKBACK = 340;

const LANCE_RANGE = 245;
const LANCE_HALF_WIDTH = 22;
const LANCE_BASE_DAMAGE = 4;
const LANCE_KNOCKBACK = 390;

const MAX_ENEMIES = 160;
const MAX_PICKUPS = 120;
const MAX_PARTICLES = 180;
const PICKUP_COLLECT_RADIUS = 24;
const PICKUP_MAGNET_RADIUS = 72;

const EMPTY_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  strike: false,
  restart: false,
};

function sanitizeInput(input: PlayerInput): PlayerInput {
  const rawX = Number.isFinite(input.moveX) ? clamp(input.moveX, -1, 1) : 0;
  const rawY = Number.isFinite(input.moveY) ? clamp(input.moveY, -1, 1) : 0;
  // Quantize analog inputs to 1/1000 steps so lockstep clients match bit-for-bit.
  const qx = quantize(rawX, 1000) / 1000;
  const qy = quantize(rawY, 1000) / 1000;
  const mag = detDist(qx, qy);
  const scale = mag > 1 ? 1 / mag : 1;
  return {
    moveX: quantize(qx * scale, 1000) / 1000,
    moveY: quantize(qy * scale, 1000) / 1000,
    strike: Boolean(input.strike),
    restart: Boolean(input.restart),
  };
}

function allocId(state: SimState): number {
  const id = state.nextEntityId;
  state.nextEntityId = id + 1;
  return id;
}

function spawnShards(
  state: SimState,
  x: number,
  y: number,
  color: string,
  count: number,
  speedMin: number,
  speedMax: number,
  sizeMin: number,
  sizeMax: number,
  maxTicks: number,
): void {
  const rng = createRng(state.rngState);
  for (let i = 0; i < count; i += 1) {
    if (state.particles.length >= MAX_PARTICLES) {
      state.particles.shift();
    }
    const angle = rng.range(-PI, PI);
    const speed = rng.range(speedMin, speedMax);
    state.particles.push({
      id: allocId(state),
      x,
      y,
      vx: detCos(angle) * speed,
      vy: detSin(angle) * speed,
      size: rng.range(sizeMin, sizeMax),
      color,
      ageTicks: 0,
      maxTicks,
    });
  }
  state.rngState = rng.getState();
}

function spawnEdgeSwarmer(state: SimState, edgeOverride?: number): void {
  if (state.enemies.length >= MAX_ENEMIES) return;
  const rng = createRng(state.rngState);
  const edge = edgeOverride !== undefined ? edgeOverride & 3 : rng.nextUint32() & 3;
  const margin = 20;
  let x = 0;
  let y = 0;
  if (edge === 0) {
    x = rng.range(-ARENA_HALF_W + margin, ARENA_HALF_W - margin);
    y = -ARENA_HALF_H + margin;
  } else if (edge === 1) {
    x = ARENA_HALF_W - margin;
    y = rng.range(-ARENA_HALF_H + margin, ARENA_HALF_H - margin);
  } else if (edge === 2) {
    x = rng.range(-ARENA_HALF_W + margin, ARENA_HALF_W - margin);
    y = ARENA_HALF_H - margin;
  } else {
    x = -ARENA_HALF_W + margin;
    y = rng.range(-ARENA_HALF_H + margin, ARENA_HALF_H - margin);
  }

  // Slight escalation over elapsed seconds so Minute 1 stays alive and threatening.
  const speed = 78 + min(52, state.elapsedSec * 1.15) + rng.range(-8, 12);
  const hp = state.elapsedSec >= 28 && rng.nextFloat() < 0.35 ? 3 : 2;
  const radius = hp >= 3 ? 13 : 11;

  state.enemies.push({
    id: allocId(state),
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    hp,
    maxHp: hp,
    speed,
    hitFlashTicks: 0,
  });
  state.rngState = rng.getState();
}

function createStarterGuardians(state: SimState): GuardianState[] {
  return [
    {
      id: allocId(state),
      slotIndex: 0,
      role: 'bulwark',
      name: 'Cobalt Bulwark',
      glazeColor: '#255c99',
      homeAngle: -0.65,
      x: state.hero.x + detCos(-0.65) * GUARDIAN_LEASH_RADIUS,
      y: state.hero.y + detSin(-0.65) * GUARDIAN_LEASH_RADIUS,
      aimAngle: 0,
      recoil: 0,
      lastStrikeTick: -999,
    },
    {
      id: allocId(state),
      slotIndex: 1,
      role: 'lance',
      name: 'Plum Lance',
      glazeColor: '#7a3e8c',
      homeAngle: 2.5,
      x: state.hero.x + detCos(2.5) * GUARDIAN_LEASH_RADIUS,
      y: state.hero.y + detSin(2.5) * GUARDIAN_LEASH_RADIUS,
      aimAngle: PI,
      recoil: 0,
      lastStrikeTick: -999,
    },
  ];
}

export function createInitialState(seed = 20261231): SimState {
  const safeSeed = seed >>> 0;
  const rng = createRng(safeSeed);

  const state: SimState = {
    protocolHash: SIM_PROTOCOL_HASH,
    seed: safeSeed,
    rngState: rng.getState(),
    tick: 0,
    elapsedSec: 0,
    phase: 'playing',
    hitStopTicks: 0,
    screenShake: 0,
    nextEntityId: 1,
    spawnTimer: 0.65,
    kills: 0,
    dropsCollected: 0,
    lastDamageTick: -999,
    hero: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: 0,
      radius: HERO_RADIUS,
      cracks: 0,
      maxCracks: MAX_HERO_CRACKS,
      invulnTicks: 0,
      hitFlashTicks: 0,
      strikeFlashTicks: 0,
    },
    chorus: {
      charge: 2, // Start fully lit at run start per GAME_DESIGN.md
      maxCharge: 2,
      litSlots: 2,
      lastStrikeTick: -999,
      lastStrikeLitSlots: 0,
      strikeCount: 0,
      fullChorusCount: 0,
    },
    guardians: [],
    enemies: [],
    pickups: [],
    bursts: [],
    particles: [],
  };

  state.guardians = createStarterGuardians(state);

  // Seed 4 distant edge-in Swarmers on tick 0 so the courtyard reads alive immediately.
  spawnEdgeSwarmer(state, 0);
  spawnEdgeSwarmer(state, 1);
  spawnEdgeSwarmer(state, 2);
  spawnEdgeSwarmer(state, 3);

  return state;
}

function findGuardianAimTarget(
  guardian: GuardianState,
  heroX: number,
  heroY: number,
  enemies: EnemyState[],
): EnemyState | null {
  if (enemies.length === 0) return null;

  // Prefer the closest threat inside this guardian's own perimeter sector
  // so the band preserves 360° coverage instead of dogpiling one side.
  let bestSector: EnemyState | null = null;
  let bestSectorDistSq = Number.POSITIVE_INFINITY;
  let bestAny: EnemyState | null = null;
  let bestAnyDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy) continue;
    const dx = enemy.x - guardian.x;
    const dy = enemy.y - guardian.y;
    const distSq = dx * dx + dy * dy;

    if (distSq < bestAnyDistSq || (distSq === bestAnyDistSq && bestAny && enemy.id < bestAny.id)) {
      bestAnyDistSq = distSq;
      bestAny = enemy;
    }

    const angleFromHero = detAtan2(enemy.y - heroY, enemy.x - heroX);
    const sectorDelta = abs(wrapAngle(angleFromHero - guardian.homeAngle));
    if (sectorDelta <= 1.85) {
      if (
        distSq < bestSectorDistSq ||
        (distSq === bestSectorDistSq && bestSector && enemy.id < bestSector.id)
      ) {
        bestSectorDistSq = distSq;
        bestSector = enemy;
      }
    }
  }

  return bestSector ?? bestAny;
}

function damageEnemy(
  state: SimState,
  enemy: EnemyState,
  damage: number,
  knockX: number,
  knockY: number,
): boolean {
  enemy.hp -= damage;
  enemy.vx += knockX;
  enemy.vy += knockY;
  enemy.hitFlashTicks = 8;

  if (enemy.hp <= 0) {
    state.kills += 1;
    spawnShards(state, enemy.x, enemy.y, '#e63946', 4, 55, 165, 2.5, 5, 22);
    spawnShards(state, enemy.x, enemy.y, '#2e2629', 5, 45, 140, 3, 6.5, 28);
    if (state.pickups.length >= MAX_PICKUPS) {
      state.pickups.shift();
    }
    state.pickups.push({
      id: allocId(state),
      x: enemy.x,
      y: enemy.y,
      value: 1,
      ageTicks: 0,
    });
    return true;
  }

  spawnShards(state, enemy.x, enemy.y, '#f4ece0', 2, 40, 110, 2, 3.5, 12);
  return false;
}

function executeChorusStrike(state: SimState): void {
  const lit = floor(state.chorus.charge);
  const fullBonus = lit >= state.chorus.maxCharge ? 1.5 : 1.0;

  state.chorus.charge = 0;
  state.chorus.litSlots = 0;
  state.chorus.lastStrikeTick = state.tick;
  state.chorus.lastStrikeLitSlots = lit;
  state.chorus.strikeCount += 1;
  if (fullBonus > 1) {
    state.chorus.fullChorusCount += 1;
  }

  state.hero.strikeFlashTicks = fullBonus > 1 ? 12 : 7;
  state.hitStopTicks = fullBonus > 1 ? 4 : lit >= 1 ? 2 : 1;
  state.screenShake = max(state.screenShake, fullBonus > 1 ? 8.5 : lit >= 1 ? 4.5 : 2.5);

  const killedIds = new Set<number>();

  // Hero tempo pulse keeps close threats responsive even if struck at 0 lit.
  state.bursts.push({
    id: allocId(state),
    kind: 'hero-pulse',
    x: state.hero.x,
    y: state.hero.y,
    angle: state.hero.facing,
    range: HERO_PULSE_RANGE * (fullBonus > 1 ? 1.15 : 1),
    halfArc: PI,
    width: 14,
    color: fullBonus > 1 ? '#fff4d4' : '#f4ece0',
    ageTicks: 0,
    maxTicks: fullBonus > 1 ? 16 : 11,
  });

  const pulseRange = HERO_PULSE_RANGE * (fullBonus > 1 ? 1.15 : 1);
  for (let i = 0; i < state.enemies.length; i += 1) {
    const enemy = state.enemies[i];
    if (!enemy) continue;
    const dx = enemy.x - state.hero.x;
    const dy = enemy.y - state.hero.y;
    const dist = detDist(dx, dy);
    if (dist <= pulseRange + enemy.radius) {
      const nx = dist > 0.001 ? dx / dist : detCos(state.hero.facing);
      const ny = dist > 0.001 ? dy / dist : detSin(state.hero.facing);
      const dead = damageEnemy(
        state,
        enemy,
        HERO_PULSE_DAMAGE,
        nx * HERO_PULSE_KNOCKBACK,
        ny * HERO_PULSE_KNOCKBACK,
      );
      if (dead) killedIds.add(enemy.id);
    }
  }

  // Every lit guardian fires from its OWN perimeter lane toward its OWN sector threat.
  for (let gIdx = 0; gIdx < state.guardians.length; gIdx += 1) {
    const g = state.guardians[gIdx];
    if (!g || g.slotIndex >= lit) continue;

    g.recoil = 1;
    g.lastStrikeTick = state.tick;
    const dirX = detCos(g.aimAngle);
    const dirY = detSin(g.aimAngle);

    if (g.role === 'bulwark') {
      const range = BULWARK_RANGE * (fullBonus > 1 ? 1.12 : 1);
      const damage = Math.floor(BULWARK_BASE_DAMAGE * fullBonus + 0.5);
      state.bursts.push({
        id: allocId(state),
        kind: 'bulwark-arc',
        x: g.x,
        y: g.y,
        angle: g.aimAngle,
        range,
        halfArc: BULWARK_HALF_ARC,
        width: 24,
        color: fullBonus > 1 ? '#fff4d4' : g.glazeColor,
        ageTicks: 0,
        maxTicks: 15,
      });

      for (let i = 0; i < state.enemies.length; i += 1) {
        const enemy = state.enemies[i];
        if (!enemy || killedIds.has(enemy.id)) continue;
        const dx = enemy.x - g.x;
        const dy = enemy.y - g.y;
        const dist = detDist(dx, dy);
        if (dist <= range + enemy.radius) {
          const ang = detAtan2(dy, dx);
          if (abs(wrapAngle(ang - g.aimAngle)) <= BULWARK_HALF_ARC + 0.12) {
            const nx = dist > 0.001 ? dx / dist : dirX;
            const ny = dist > 0.001 ? dy / dist : dirY;
            const dead = damageEnemy(
              state,
              enemy,
              damage,
              nx * BULWARK_KNOCKBACK * fullBonus,
              ny * BULWARK_KNOCKBACK * fullBonus,
            );
            if (dead) killedIds.add(enemy.id);
          }
        }
      }
      spawnShards(
        state,
        g.x + dirX * 36,
        g.y + dirY * 36,
        fullBonus > 1 ? '#f5d79b' : '#5897d6',
        fullBonus > 1 ? 8 : 5,
        75,
        210,
        3,
        5.5,
        16,
      );
    } else {
      const range = LANCE_RANGE * (fullBonus > 1 ? 1.15 : 1);
      const damage = Math.floor(LANCE_BASE_DAMAGE * fullBonus + 0.5);
      state.bursts.push({
        id: allocId(state),
        kind: 'lance-beam',
        x: g.x,
        y: g.y,
        angle: g.aimAngle,
        range,
        halfArc: 0,
        width: LANCE_HALF_WIDTH * (fullBonus > 1 ? 1.25 : 1),
        color: fullBonus > 1 ? '#fff4d4' : g.glazeColor,
        ageTicks: 0,
        maxTicks: 16,
      });

      for (let i = 0; i < state.enemies.length; i += 1) {
        const enemy = state.enemies[i];
        if (!enemy || killedIds.has(enemy.id)) continue;
        const dx = enemy.x - g.x;
        const dy = enemy.y - g.y;
        const proj = dx * dirX + dy * dirY;
        const perp = abs(dx * -dirY + dy * dirX);
        if (proj >= -10 && proj <= range && perp <= LANCE_HALF_WIDTH + enemy.radius) {
          const dead = damageEnemy(
            state,
            enemy,
            damage,
            dirX * LANCE_KNOCKBACK * fullBonus,
            dirY * LANCE_KNOCKBACK * fullBonus,
          );
          if (dead) killedIds.add(enemy.id);
        }
      }
      spawnShards(
        state,
        g.x + dirX * 60,
        g.y + dirY * 60,
        fullBonus > 1 ? '#fff1c9' : '#b173c7',
        fullBonus > 1 ? 9 : 5,
        90,
        240,
        2.5,
        5,
        18,
      );
    }
  }

  if (killedIds.size > 0) {
    state.enemies = state.enemies.filter((e) => !killedIds.has(e.id));
  }
}

export function stepSim(state: SimState, rawInput: PlayerInput = EMPTY_INPUT): SimState {
  const input = sanitizeInput(rawInput);

  if (input.restart && state.phase === 'lost') {
    const fresh = createInitialState((state.seed + 1) >>> 0);
    return fresh;
  }
  if (input.restart && state.phase === 'playing') {
    return createInitialState((state.seed + 1) >>> 0);
  }

  // Decay cosmetic bursts/particles even during hit-stop or lost state so screens stay alive.
  for (let i = state.bursts.length - 1; i >= 0; i -= 1) {
    const b = state.bursts[i];
    if (!b) continue;
    b.ageTicks += 1;
    if (b.ageTicks >= b.maxTicks) {
      state.bursts.splice(i, 1);
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    if (!p) continue;
    p.x += p.vx * FIXED_DT;
    p.y += p.vy * FIXED_DT;
    p.vx *= 0.89;
    p.vy *= 0.89;
    p.ageTicks += 1;
    if (p.ageTicks >= p.maxTicks) {
      state.particles.splice(i, 1);
    }
  }
  state.screenShake = max(0, state.screenShake - 28 * FIXED_DT);

  state.tick += 1;

  if (state.phase === 'lost') {
    return state;
  }

  if (state.hitStopTicks > 0) {
    state.hitStopTicks -= 1;
    return state;
  }

  state.elapsedSec = state.tick * FIXED_DT;

  // 1. Hero movement (crisp response inside bounded sunlit courtyard).
  const targetVx = input.moveX * HERO_MOVE_SPEED;
  const targetVy = input.moveY * HERO_MOVE_SPEED;
  const blend = min(1, HERO_ACCEL * FIXED_DT);
  state.hero.vx = lerp(state.hero.vx, targetVx, blend);
  state.hero.vy = lerp(state.hero.vy, targetVy, blend);
  state.hero.x = clamp(
    state.hero.x + state.hero.vx * FIXED_DT,
    -ARENA_HALF_W + state.hero.radius + 8,
    ARENA_HALF_W - state.hero.radius - 8,
  );
  state.hero.y = clamp(
    state.hero.y + state.hero.vy * FIXED_DT,
    -ARENA_HALF_H + state.hero.radius + 8,
    ARENA_HALF_H - state.hero.radius - 8,
  );

  if (abs(input.moveX) > 0.05 || abs(input.moveY) > 0.05) {
    state.hero.facing = detAtan2(input.moveY, input.moveX);
  }
  if (state.hero.invulnTicks > 0) state.hero.invulnTicks -= 1;
  if (state.hero.hitFlashTicks > 0) state.hero.hitFlashTicks -= 1;
  if (state.hero.strikeFlashTicks > 0) state.hero.strikeFlashTicks -= 1;

  // 2. Guardians hold 360° perimeter coverage around Hero & track their sector threats.
  let closeThreatCount = 0;
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e) continue;
    if (detDist(e.x - state.hero.x, e.y - state.hero.y) < 160) {
      closeThreatCount += 1;
    }
  }

  for (let i = 0; i < state.guardians.length; i += 1) {
    const g = state.guardians[i];
    if (!g) continue;
    // Slowly rotate the perimeter pair slightly to complement Hero's travel direction
    // while keeping them clearly separated on opposite flanks.
    const desiredHome = wrapAngle(
      g.slotIndex === 0 ? state.hero.facing - 0.85 : state.hero.facing + 2.29,
    );
    const angleDiff = wrapAngle(desiredHome - g.homeAngle);
    g.homeAngle = wrapAngle(g.homeAngle + angleDiff * min(1, 2.2 * FIXED_DT));

    const anchorX = clamp(
      state.hero.x + detCos(g.homeAngle) * GUARDIAN_LEASH_RADIUS,
      -ARENA_HALF_W + 24,
      ARENA_HALF_W - 24,
    );
    const anchorY = clamp(
      state.hero.y + detSin(g.homeAngle) * GUARDIAN_LEASH_RADIUS,
      -ARENA_HALF_H + 24,
      ARENA_HALF_H - 24,
    );
    g.x = lerp(g.x, anchorX, min(1, GUARDIAN_FOLLOW_RATE * FIXED_DT));
    g.y = lerp(g.y, anchorY, min(1, GUARDIAN_FOLLOW_RATE * FIXED_DT));
    g.recoil = max(0, g.recoil - 6 * FIXED_DT);

    const target = findGuardianAimTarget(g, state.hero.x, state.hero.y, state.enemies);
    if (target) {
      g.aimAngle = detAtan2(target.y - g.y, target.x - g.x);
    } else {
      g.aimAngle = g.homeAngle;
    }
  }

  // 3. Advance Charging Chorus Light down the band line (0 -> 1 -> 2).
  const chargeSpeed =
    CHORUS_BASE_CHARGE_PER_SEC + (closeThreatCount > 0 ? CHORUS_PRESSURE_BONUS : 0);
  state.chorus.charge = min(state.chorus.maxCharge, state.chorus.charge + chargeSpeed * FIXED_DT);
  state.chorus.litSlots = floor(state.chorus.charge);

  if (input.strike) {
    executeChorusStrike(state);
  }

  // 4. Escalating edge-in Swarmers keep Minute 1 active and punishing if idle.
  state.spawnTimer -= FIXED_DT;
  if (state.spawnTimer <= 0) {
    const waveInterval = max(0.36, 1.25 - state.elapsedSec * 0.022);
    state.spawnTimer = waveInterval;
    spawnEdgeSwarmer(state);
    if (state.elapsedSec >= 10) {
      spawnEdgeSwarmer(state);
    }
    if (state.elapsedSec >= 25) {
      spawnEdgeSwarmer(state);
    }
  }

  // 5. Enemy movement, soft separation, and Hero Crack collision.
  let heroHitThisTick = false;
  let hitPushX = 0;
  let hitPushY = 0;

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e) continue;
    if (e.hitFlashTicks > 0) e.hitFlashTicks -= 1;

    const dx = state.hero.x - e.x;
    const dy = state.hero.y - e.y;
    const dist = detDist(dx, dy);
    const dirX = dist > 0.001 ? dx / dist : 1;
    const dirY = dist > 0.001 ? dy / dist : 0;

    // Soft steering toward Hero + decaying knockback velocity
    e.vx = lerp(e.vx, dirX * e.speed, min(1, 5.2 * FIXED_DT));
    e.vy = lerp(e.vy, dirY * e.speed, min(1, 5.2 * FIXED_DT));
  }

  // Pairwise soft separation so crowds stay legible instead of collapsing to 1 dot.
  for (let i = 0; i < state.enemies.length; i += 1) {
    const a = state.enemies[i];
    if (!a) continue;
    for (let j = i + 1; j < state.enemies.length; j += 1) {
      const b = state.enemies[j];
      if (!b) continue;
      const sx = b.x - a.x;
      const sy = b.y - a.y;
      const minDist = a.radius + b.radius + 3;
      const dSq = sx * sx + sy * sy;
      if (dSq > 0.0001 && dSq < minDist * minDist) {
        const d = Math.sqrt(dSq);
        const push = (minDist - d) * 0.45;
        const nx = sx / d;
        const ny = sy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e) continue;
    e.x = clamp(e.x + e.vx * FIXED_DT, -ARENA_HALF_W + e.radius, ARENA_HALF_W - e.radius);
    e.y = clamp(e.y + e.vy * FIXED_DT, -ARENA_HALF_H + e.radius, ARENA_HALF_H - e.radius);

    const dx = state.hero.x - e.x;
    const dy = state.hero.y - e.y;
    const hitDist = state.hero.radius + e.radius;
    const dist = detDist(dx, dy);
    if (dist < hitDist && state.hero.invulnTicks === 0 && !heroHitThisTick) {
      heroHitThisTick = true;
      hitPushX = dist > 0.001 ? dx / dist : 1;
      hitPushY = dist > 0.001 ? dy / dist : 0;
    }
  }

  if (heroHitThisTick) {
    state.hero.cracks += 1;
    state.hero.invulnTicks = HERO_INVULN_TICKS;
    state.hero.hitFlashTicks = 14;
    state.lastDamageTick = state.tick;
    state.hitStopTicks = 5;
    state.screenShake = 11;
    spawnShards(
      state,
      state.hero.x,
      state.hero.y,
      '#f6f1e6',
      12,
      85,
      250,
      3.5,
      7,
      30,
    );
    spawnShards(
      state,
      state.hero.x,
      state.hero.y,
      '#4aa39a',
      8,
      70,
      210,
      3,
      6,
      28,
    );

    // Clear breathing room around the Hero on crack so one contact never insta-kills.
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i];
      if (!e) continue;
      const dx = e.x - state.hero.x;
      const dy = e.y - state.hero.y;
      const dist = detDist(dx, dy);
      if (dist < 145) {
        const nx = dist > 0.001 ? dx / dist : -hitPushX;
        const ny = dist > 0.001 ? dy / dist : -hitPushY;
        e.vx = nx * 320;
        e.vy = ny * 320;
      }
    }

    if (state.hero.cracks >= state.hero.maxCracks) {
      state.phase = 'lost';
    }
  }

  // 6. Walk-to-pickups (rewards moving into cleared lanes).
  for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
    const p = state.pickups[i];
    if (!p) continue;
    p.ageTicks += 1;
    const dx = state.hero.x - p.x;
    const dy = state.hero.y - p.y;
    const dist = detDist(dx, dy);
    if (dist <= PICKUP_COLLECT_RADIUS) {
      state.dropsCollected += p.value;
      state.pickups.splice(i, 1);
    } else if (dist <= PICKUP_MAGNET_RADIUS && dist > 0.001) {
      const pull = (1 - dist / PICKUP_MAGNET_RADIUS) * 280 * FIXED_DT;
      p.x += (dx / dist) * pull;
      p.y += (dy / dist) * pull;
    }
  }

  // Guarantee deterministic total ordering across entities.
  state.enemies.sort((a, b) => a.id - b.id);
  state.pickups.sort((a, b) => a.id - b.id);
  state.guardians.sort((a, b) => a.slotIndex - b.slotIndex);

  return state;
}

export function hashSimState(state: SimState): string {
  let h = fnv1a32Init();
  h = fnv1a32Update(h, state.seed);
  h = fnv1a32Update(h, state.rngState);
  h = fnv1a32Update(h, state.tick);
  h = fnv1a32Update(h, state.phase === 'lost' ? 1 : 0);
  h = fnv1a32Update(h, state.hitStopTicks);
  h = fnv1a32Update(h, state.nextEntityId);
  h = fnv1a32Update(h, quantize(state.spawnTimer, 10000));
  h = fnv1a32Update(h, state.kills);
  h = fnv1a32Update(h, state.dropsCollected);

  h = fnv1a32Update(h, quantize(state.hero.x));
  h = fnv1a32Update(h, quantize(state.hero.y));
  h = fnv1a32Update(h, quantize(state.hero.vx));
  h = fnv1a32Update(h, quantize(state.hero.vy));
  h = fnv1a32Update(h, state.hero.cracks);
  h = fnv1a32Update(h, state.hero.invulnTicks);

  h = fnv1a32Update(h, quantize(state.chorus.charge, 10000));
  h = fnv1a32Update(h, state.chorus.litSlots);
  h = fnv1a32Update(h, state.chorus.strikeCount);
  h = fnv1a32Update(h, state.chorus.fullChorusCount);

  h = fnv1a32Update(h, state.guardians.length);
  for (let i = 0; i < state.guardians.length; i += 1) {
    const g = state.guardians[i];
    if (!g) continue;
    h = fnv1a32Update(h, g.id);
    h = fnv1a32Update(h, quantize(g.x));
    h = fnv1a32Update(h, quantize(g.y));
    h = fnv1a32Update(h, quantize(g.aimAngle, 10000));
  }

  h = fnv1a32Update(h, state.enemies.length);
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e) continue;
    h = fnv1a32Update(h, e.id);
    h = fnv1a32Update(h, quantize(e.x));
    h = fnv1a32Update(h, quantize(e.y));
    h = fnv1a32Update(h, e.hp);
  }

  h = fnv1a32Update(h, state.pickups.length);
  for (let i = 0; i < state.pickups.length; i += 1) {
    const p = state.pickups[i];
    if (!p) continue;
    h = fnv1a32Update(h, p.id);
    h = fnv1a32Update(h, quantize(p.x));
    h = fnv1a32Update(h, quantize(p.y));
  }

  return toHex32(h);
}

export function serializeState(state: SimState): string {
  const envelope: SaveEnvelope = {
    save_version: SAVE_VERSION,
    sim_protocol_hash: state.protocolHash,
    state,
  };
  return JSON.stringify(envelope);
}

export function deserializeState(json: string): SimState {
  const parsed = JSON.parse(json) as Partial<SaveEnvelope>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid state envelope: expected JSON object.');
  }
  if (parsed.save_version !== SAVE_VERSION) {
    throw new Error(
      `Unsupported save_version '${String(parsed.save_version)}' (expected ${SAVE_VERSION}).`,
    );
  }
  if (parsed.sim_protocol_hash !== SIM_PROTOCOL_HASH) {
    throw new Error(
      `Protocol mismatch: '${String(parsed.sim_protocol_hash)}' != '${SIM_PROTOCOL_HASH}'.`,
    );
  }
  const s = parsed.state;
  if (!s || typeof s !== 'object' || !s.hero || !s.chorus || !Array.isArray(s.guardians)) {
    throw new Error('Invalid state payload: missing core entities.');
  }
  if (!Number.isFinite(s.hero.x) || !Number.isFinite(s.hero.y) || !Number.isFinite(s.tick)) {
    throw new Error('Invalid state payload: non-finite core numeric fields.');
  }
  return s;
}

export function runReplay(replay: ReplayData, checkpointEvery = 60): ReplayRunResult {
  if (replay.sim_protocol_hash !== SIM_PROTOCOL_HASH) {
    throw new Error(
      `Replay protocol mismatch: '${replay.sim_protocol_hash}' != '${SIM_PROTOCOL_HASH}'.`,
    );
  }
  const state = createInitialState(replay.seed);
  const checkpoints: ReplayCheckpoint[] = [];

  for (let i = 0; i < replay.frames.length; i += 1) {
    const frame = replay.frames[i] ?? EMPTY_INPUT;
    stepSim(state, frame);
    if (checkpointEvery > 0 && state.tick % checkpointEvery === 0) {
      checkpoints.push({ tick: state.tick, hash: hashSimState(state) });
    }
  }

  const finalHash = hashSimState(state);
  return {
    protocolHash: state.protocolHash,
    seed: state.seed,
    ticksRun: state.tick,
    finalHash,
    checkpoints,
    phase: state.phase,
    kills: state.kills,
    dropsCollected: state.dropsCollected,
    heroCracks: state.hero.cracks,
    strikeCount: state.chorus.strikeCount,
    fullChorusCount: state.chorus.fullChorusCount,
    elapsedSec: state.elapsedSec,
  };
}

export function createSampleReplay(seed = 20261231, ticks = 420): ReplayData {
  const frames: PlayerInput[] = [];
  for (let i = 0; i < ticks; i += 1) {
    const t = i * FIXED_DT;
    // Responsive figure-oval kiting + mix of early peel (every ~90 ticks) and full Chorus waits.
    const moveX = quantize(detCos(t * 1.15), 1000) / 1000;
    const moveY = quantize(detSin(t * 1.75) * 0.72, 1000) / 1000;
    const strike = i === 18 || i === 165 || i === 250 || i === 385;
    frames.push({ moveX, moveY, strike, restart: false });
  }
  const result = runReplay({
    schema_version: 1,
    sim_protocol_hash: SIM_PROTOCOL_HASH,
    seed,
    frames,
  });
  return {
    schema_version: 1,
    sim_protocol_hash: SIM_PROTOCOL_HASH,
    seed,
    frames,
    expected_final_hash: result.finalHash,
    checkpoints: result.checkpoints,
  };
}

export function buildRenderState(state: SimState): RenderState {
  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    elapsedSec: state.elapsedSec,
    phase: state.phase,
    arenaHalfW: ARENA_HALF_W,
    arenaHalfH: ARENA_HALF_H,
    screenShake: state.screenShake,
    kills: state.kills,
    dropsCollected: state.dropsCollected,
    enemyCount: state.enemies.length,
    lastHash: hashSimState(state),
    hero: {
      x: state.hero.x,
      y: state.hero.y,
      facing: state.hero.facing,
      radius: state.hero.radius,
      cracks: state.hero.cracks,
      maxCracks: state.hero.maxCracks,
      invulnerable: state.hero.invulnTicks > 0,
      hitFlash: state.hero.hitFlashTicks / 14,
      strikeFlash: state.hero.strikeFlashTicks / 12,
    },
    chorus: {
      charge: state.chorus.charge,
      maxCharge: state.chorus.maxCharge,
      litSlots: state.chorus.litSlots,
      fullReady: state.chorus.litSlots >= state.chorus.maxCharge,
      lastStrikeLitSlots: state.chorus.lastStrikeLitSlots,
      strikeCount: state.chorus.strikeCount,
      fullChorusCount: state.chorus.fullChorusCount,
    },
    guardians: state.guardians.map((g) => {
      const slotFill = clamp(state.chorus.charge - g.slotIndex, 0, 1);
      return {
        id: g.id,
        slotIndex: g.slotIndex,
        role: g.role,
        name: g.name,
        glazeColor: g.glazeColor,
        x: g.x,
        y: g.y,
        aimAngle: g.aimAngle,
        lit: state.chorus.litSlots > g.slotIndex,
        chargeFraction: slotFill,
        recoil: g.recoil,
      };
    }),
    enemies: state.enemies.map((e) => {
      const dx = state.hero.x - e.x;
      const dy = state.hero.y - e.y;
      const d = detDist(dx, dy);
      return {
        id: e.id,
        x: e.x,
        y: e.y,
        facing: detAtan2(dy, dx),
        radius: e.radius,
        hpRatio: e.maxHp > 0 ? clamp(e.hp / e.maxHp, 0, 1) : 0,
        hitFlash: e.hitFlashTicks / 8,
        nearHero: d < 92,
      };
    }),
    pickups: state.pickups.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      pulse: (detSin(p.ageTicks * 0.14 + p.id) + 1) * 0.5,
    })),
    bursts: state.bursts.map((b) => ({
      id: b.id,
      kind: b.kind,
      x: b.x,
      y: b.y,
      angle: b.angle,
      range: b.range,
      halfArc: b.halfArc,
      width: b.width,
      color: b.color,
      progress: clamp(b.ageTicks / max(1, b.maxTicks), 0, 1),
    })),
    particles: state.particles.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      size: p.size,
      color: p.color,
      alpha: clamp(1 - p.ageTicks / max(1, p.maxTicks), 0, 1),
    })),
  };
}

export { TAU };
