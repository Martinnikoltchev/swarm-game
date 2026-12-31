import {
  DET_PI,
  DET_TWO_PI,
  FNV1A_OFFSET_BASIS,
  createRng,
  detClamp,
  detCos,
  detHypot,
  detLerp,
  detMax,
  detMin,
  detQuantize,
  detSin,
  detSortBy,
  hashBool,
  hashFloat64,
  hashInt32,
  hashString,
  hashToHex,
  nextRngFloat,
  nextRngRange,
  normalizeSeed,
} from './math-det.js';
import {
  SIM_ARENA_HALF_HEIGHT,
  SIM_ARENA_HALF_WIDTH,
  SIM_FIXED_DT,
  SIM_PROTOCOL_HASH,
  SIM_TICK_RATE,
} from './protocol.js';
import type {
  BurstEffectState,
  GuardianState,
  PlayerSlotInput,
  RenderState,
  ReplayCheckpoint,
  ReplayLog,
  ReplayRunResult,
  SimInputFrame,
  SimState,
  SwarmerState,
  TelegraphDummyState,
} from './types.js';

const HERO_RADIUS = 18;
const HERO_MAX_SPEED = 245;
const HERO_ACCEL = 1850;
const HERO_DRAG = 1350;
const HERO_STRIKE_COOLDOWN_TICKS = 14;
const HERO_STRIKE_RADIUS = 112;
const HERO_MAX_CRACKS = 4;

const GUARDIAN_RADIUS = 16;
const GUARDIAN_ORBIT_RADIUS = 64;
const GUARDIAN_STRIKE_RANGE = 175;
const GUARDIAN_STRIKE_RADIUS = 72;
const GUARDIAN_PULSE_TICKS = 18;
const GUARDIAN_ORBIT_RAD_PER_SEC = 0.55;

const CHORUS_CHARGE_PER_SEC = 0.55; // ~3.6s for full 2-slot charge
const MAX_SWARMERS = 18;
const SWARMER_RADIUS = 12;
const SWARMER_SPEED = 78;
const SWARMER_SPAWN_INTERVAL_TICKS = 54;

const BURST_MAX_AGE_TICKS = 18; // <= 0.3s fast-clearing bursts (zero persistent floor puddles)

export function createIdlePlayerInput(): PlayerSlotInput {
  return {
    moveX: 0,
    moveY: 0,
    strike: false,
    togglePause: false,
    restart: false,
  };
}

export function createIdleInputFrame(): SimInputFrame {
  return {
    players: [createIdlePlayerInput()],
  };
}

function normalizePlayerInput(input: PlayerSlotInput | undefined): PlayerSlotInput {
  if (!input) return createIdlePlayerInput();
  let mx = Number.isFinite(input.moveX) ? detClamp(input.moveX, -1, 1) : 0;
  let my = Number.isFinite(input.moveY) ? detClamp(input.moveY, -1, 1) : 0;
  const len = detHypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  return {
    moveX: detQuantize(mx, 1000),
    moveY: detQuantize(my, 1000),
    strike: Boolean(input.strike),
    togglePause: Boolean(input.togglePause),
    restart: Boolean(input.restart),
  };
}

export function normalizeInputFrame(frame: SimInputFrame | undefined): SimInputFrame {
  const first = frame && Array.isArray(frame.players) ? frame.players[0] : undefined;
  return {
    players: [normalizePlayerInput(first)],
  };
}

function spawnEdgeSwarmer(
  rng: { state: number },
  nextId: number,
  heroX: number,
  heroY: number,
): SwarmerState {
  const side = Math.floor(nextRngFloat(rng) * 4) % 4;
  const margin = 22;
  let x = 0;
  let y = 0;
  if (side === 0) {
    x = nextRngRange(rng, -SIM_ARENA_HALF_WIDTH + margin, SIM_ARENA_HALF_WIDTH - margin);
    y = -SIM_ARENA_HALF_HEIGHT + margin;
  } else if (side === 1) {
    x = SIM_ARENA_HALF_WIDTH - margin;
    y = nextRngRange(rng, -SIM_ARENA_HALF_HEIGHT + margin, SIM_ARENA_HALF_HEIGHT - margin);
  } else if (side === 2) {
    x = nextRngRange(rng, -SIM_ARENA_HALF_WIDTH + margin, SIM_ARENA_HALF_WIDTH - margin);
    y = SIM_ARENA_HALF_HEIGHT - margin;
  } else {
    x = -SIM_ARENA_HALF_WIDTH + margin;
    y = nextRngRange(rng, -SIM_ARENA_HALF_HEIGHT + margin, SIM_ARENA_HALF_HEIGHT - margin);
  }

  // Keep edge spawn safely separated if Hero hugs that wall.
  if (detHypot(x - heroX, y - heroY) < 120) {
    x = -x;
    y = -y;
  }

  return {
    id: nextId,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: SWARMER_RADIUS,
    hp: 2,
    maxHp: 2,
    hitFlashTicks: 0,
  };
}

function createInitialTelegraphs(): TelegraphDummyState[] {
  return [
    {
      id: 10,
      x: -235,
      y: -95,
      radius: 72,
      cycleTicks: 75, // Already mid-windup at launch so crimson ground contrast reads on frame 1
      cooldownTicks: 60,
      windupTicks: 105,
      impactTicks: 14,
      phase: 'windup',
    },
    {
      id: 11,
      x: 245,
      y: 80,
      radius: 64,
      cycleTicks: 24,
      cooldownTicks: 72,
      windupTicks: 96,
      impactTicks: 14,
      phase: 'cooldown',
    },
  ];
}

function createInitialGuardians(heroX: number, heroY: number): GuardianState[] {
  const slots: Array<{ id: number; slotIndex: number; label: string; glaze: 'cobalt' | 'celadon'; angle: number }> = [
    { id: 2, slotIndex: 0, label: 'Lion', glaze: 'cobalt', angle: -DET_PI * 0.25 },
    { id: 3, slotIndex: 1, label: 'Crane', glaze: 'celadon', angle: DET_PI * 0.75 },
  ];
  return slots.map((s) => ({
    id: s.id,
    slotIndex: s.slotIndex,
    label: s.label,
    glaze: s.glaze,
    x: heroX + detCos(s.angle) * GUARDIAN_ORBIT_RADIUS,
    y: heroY + detSin(s.angle) * GUARDIAN_ORBIT_RADIUS,
    baseAngle: s.angle,
    orbitRadius: GUARDIAN_ORBIT_RADIUS,
    radius: GUARDIAN_RADIUS,
    lit: true,
    pulseTicks: 0,
    lastStrikeTick: -100,
  }));
}

export function createInitialState(seedInput: number): SimState {
  const seed = normalizeSeed(seedInput);
  const rng = createRng(seed);
  const heroX = 0;
  const heroY = 0;
  let nextEntityId = 20;

  const swarmers: SwarmerState[] = [];
  for (let i = 0; i < 6; i += 1) {
    // Seed a crisp readable opening ring around the perimeter (not empty on frame 1).
    const angle = (i / 6) * DET_TWO_PI + 0.35;
    const rx = detCos(angle) * (SIM_ARENA_HALF_WIDTH - 95);
    const ry = detSin(angle) * (SIM_ARENA_HALF_HEIGHT - 55);
    swarmers.push({
      id: nextEntityId,
      x: rx,
      y: ry,
      vx: 0,
      vy: 0,
      radius: SWARMER_RADIUS,
      hp: 2,
      maxHp: 2,
      hitFlashTicks: 0,
    });
    nextEntityId += 1;
  }

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: 0,
    seed,
    rngState: rng.state,
    phase: 'running',
    nextEntityId,
    chorusCharge: 2, // Start fully lit at run launch per design intent
    chorusLitCount: 2,
    totalStrikes: 0,
    totalDefeated: 0,
    lastStrikeTick: -100,
    lastStrikeLitCount: 0,
    spawnTimerTicks: SWARMER_SPAWN_INTERVAL_TICKS,
    hero: {
      id: 1,
      x: heroX,
      y: heroY,
      vx: 0,
      vy: 0,
      radius: HERO_RADIUS,
      facingX: 1,
      facingY: 0,
      crackCount: 0,
      maxCracks: HERO_MAX_CRACKS,
      hitFlashTicks: 0,
      strikeCooldownTicks: 0,
    },
    guardians: createInitialGuardians(heroX, heroY),
    swarmers,
    telegraphs: createInitialTelegraphs(),
    bursts: [],
  };
}

function cloneState(state: SimState): SimState {
  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    seed: state.seed,
    rngState: state.rngState,
    phase: state.phase,
    nextEntityId: state.nextEntityId,
    chorusCharge: state.chorusCharge,
    chorusLitCount: state.chorusLitCount,
    totalStrikes: state.totalStrikes,
    totalDefeated: state.totalDefeated,
    lastStrikeTick: state.lastStrikeTick,
    lastStrikeLitCount: state.lastStrikeLitCount,
    spawnTimerTicks: state.spawnTimerTicks,
    hero: { ...state.hero },
    guardians: state.guardians.map((g) => ({ ...g })),
    swarmers: state.swarmers.map((s) => ({ ...s })),
    telegraphs: state.telegraphs.map((t) => ({ ...t })),
    bursts: state.bursts.map((b) => ({ ...b })),
  };
}

function advanceTelegraph(t: TelegraphDummyState): TelegraphDummyState {
  const totalPeriod = t.cooldownTicks + t.windupTicks + t.impactTicks;
  const nextCycle = (t.cycleTicks + 1) % totalPeriod;
  let phase: TelegraphDummyState['phase'] = 'cooldown';
  if (nextCycle >= t.cooldownTicks && nextCycle < t.cooldownTicks + t.windupTicks) {
    phase = 'windup';
  } else if (nextCycle >= t.cooldownTicks + t.windupTicks) {
    phase = 'impact';
  }
  return {
    ...t,
    cycleTicks: nextCycle,
    phase,
  };
}

/**
 * Pure fixed-timestep simulation step. Never mutates `state`.
 */
export function stepSim(state: SimState, rawInput: SimInputFrame): SimState {
  const input = normalizeInputFrame(rawInput);
  const p0 = input.players[0]!;

  if (p0.restart) {
    return createInitialState(state.seed);
  }

  const next = cloneState(state);

  if (p0.togglePause) {
    next.phase = next.phase === 'paused' ? 'running' : 'paused';
    return next;
  }

  if (next.phase === 'paused') {
    return next;
  }

  const rng = { state: next.rngState };
  next.tick += 1;

  // 1. Hero crisp movement with drag + arena bounds clamping.
  const hero = next.hero;
  const moveLen = detHypot(p0.moveX, p0.moveY);
  if (moveLen > 0.01) {
    hero.vx += p0.moveX * HERO_ACCEL * SIM_FIXED_DT;
    hero.vy += p0.moveY * HERO_ACCEL * SIM_FIXED_DT;
    hero.facingX = p0.moveX / moveLen;
    hero.facingY = p0.moveY / moveLen;
  } else {
    const speed = detHypot(hero.vx, hero.vy);
    const drop = HERO_DRAG * SIM_FIXED_DT;
    if (speed <= drop || speed < 1e-6) {
      hero.vx = 0;
      hero.vy = 0;
    } else {
      const factor = (speed - drop) / speed;
      hero.vx *= factor;
      hero.vy *= factor;
    }
  }

  const speed = detHypot(hero.vx, hero.vy);
  if (speed > HERO_MAX_SPEED) {
    const scale = HERO_MAX_SPEED / speed;
    hero.vx *= scale;
    hero.vy *= scale;
  }

  const maxX = SIM_ARENA_HALF_WIDTH - hero.radius - 10;
  const maxY = SIM_ARENA_HALF_HEIGHT - hero.radius - 10;
  hero.x = detClamp(hero.x + hero.vx * SIM_FIXED_DT, -maxX, maxX);
  hero.y = detClamp(hero.y + hero.vy * SIM_FIXED_DT, -maxY, maxY);
  if (hero.hitFlashTicks > 0) hero.hitFlashTicks -= 1;
  if (hero.strikeCooldownTicks > 0) hero.strikeCooldownTicks -= 1;

  // 2. Charging Chorus Light sweeps sequentially down the guardian line (1 -> 2).
  const guardianCount = next.guardians.length;
  next.chorusCharge = detMin(guardianCount, next.chorusCharge + CHORUS_CHARGE_PER_SEC * SIM_FIXED_DT);
  next.chorusLitCount = Math.floor(next.chorusCharge);

  // 3. Guardians maintain 360-degree perimeter orbit around Hero (no AoE dogpiling).
  for (let i = 0; i < next.guardians.length; i += 1) {
    const g = next.guardians[i]!;
    g.baseAngle += GUARDIAN_ORBIT_RAD_PER_SEC * SIM_FIXED_DT;
    const targetX = detClamp(
      hero.x + detCos(g.baseAngle) * g.orbitRadius,
      -SIM_ARENA_HALF_WIDTH + g.radius + 10,
      SIM_ARENA_HALF_WIDTH - g.radius - 10,
    );
    const targetY = detClamp(
      hero.y + detSin(g.baseAngle) * g.orbitRadius,
      -SIM_ARENA_HALF_HEIGHT + g.radius + 10,
      SIM_ARENA_HALF_HEIGHT - g.radius - 10,
    );
    g.x = detLerp(g.x, targetX, 0.22);
    g.y = detLerp(g.y, targetY, 0.22);
    g.lit = i < next.chorusLitCount;
    if (g.pulseTicks > 0) g.pulseTicks -= 1;
  }

  // 4. Advance existing fast-clearing bursts.
  const survivingBursts: BurstEffectState[] = [];
  for (const b of next.bursts) {
    const age = b.ageTicks + 1;
    if (age < b.maxAgeTicks) {
      const t = age / b.maxAgeTicks;
      survivingBursts.push({
        ...b,
        ageTicks: age,
        radius: detLerp(b.maxRadius * 0.25, b.maxRadius, 1 - (1 - t) * (1 - t)),
      });
    }
  }
  next.bursts = survivingBursts;

  // 5. Strike trigger: Hero strikes + every lit Guardian strikes from its OWN perimeter lane.
  if (p0.strike && hero.strikeCooldownTicks === 0) {
    const litBeforeStrike = next.chorusLitCount;
    const isFullChorus = litBeforeStrike >= guardianCount;
    hero.strikeCooldownTicks = HERO_STRIKE_COOLDOWN_TICKS;
    next.totalStrikes += 1;
    next.lastStrikeTick = next.tick;
    next.lastStrikeLitCount = litBeforeStrike;

    next.bursts.push({
      id: next.nextEntityId++,
      x: hero.x,
      y: hero.y,
      targetX: hero.x + hero.facingX * 26,
      targetY: hero.y + hero.facingY * 26,
      radius: HERO_STRIKE_RADIUS * 0.25,
      maxRadius: HERO_STRIKE_RADIUS,
      ageTicks: 0,
      maxAgeTicks: BURST_MAX_AGE_TICKS,
      kind: 'hero_strike',
    });

    // Hero blast damages swarmers inside Hero radius.
    for (const s of next.swarmers) {
      const dist = detHypot(s.x - hero.x, s.y - hero.y);
      if (dist <= HERO_STRIKE_RADIUS + s.radius) {
        s.hp -= isFullChorus ? 2 : 1;
        s.hitFlashTicks = 8;
        const nx = dist > 1e-4 ? (s.x - hero.x) / dist : 1;
        const ny = dist > 1e-4 ? (s.y - hero.y) / dist : 0;
        s.vx += nx * 240;
        s.vy += ny * 240;
      }
    }

    // Lit Guardians independently strike nearest swarmer within their own perimeter lane.
    for (let i = 0; i < next.guardians.length; i += 1) {
      const g = next.guardians[i]!;
      if (i >= litBeforeStrike) continue;

      g.pulseTicks = GUARDIAN_PULSE_TICKS;
      g.lastStrikeTick = next.tick;
      g.lit = false;

      let bestTarget: SwarmerState | undefined;
      let bestDist = GUARDIAN_STRIKE_RANGE;
      const ordered = detSortBy(
        next.swarmers,
        (a, b) => detHypot(a.x - g.x, a.y - g.y) - detHypot(b.x - g.x, b.y - g.y),
        (item) => item.id,
      );
      for (const candidate of ordered) {
        if (candidate.hp <= 0) continue;
        const d = detHypot(candidate.x - g.x, candidate.y - g.y);
        if (d <= bestDist) {
          bestDist = d;
          bestTarget = candidate;
          break;
        }
      }

      const tx = bestTarget ? bestTarget.x : g.x + detCos(g.baseAngle) * 58;
      const ty = bestTarget ? bestTarget.y : g.y + detSin(g.baseAngle) * 58;
      const strikeRadius = isFullChorus ? GUARDIAN_STRIKE_RADIUS * 1.25 : GUARDIAN_STRIKE_RADIUS;
      next.bursts.push({
        id: next.nextEntityId++,
        x: g.x,
        y: g.y,
        targetX: tx,
        targetY: ty,
        radius: strikeRadius * 0.2,
        maxRadius: strikeRadius,
        ageTicks: 0,
        maxAgeTicks: 15,
        kind: 'guardian_strike',
      });

      for (const s of next.swarmers) {
        const d = detHypot(s.x - tx, s.y - ty);
        if (d <= strikeRadius + s.radius) {
          s.hp -= isFullChorus ? 2 : 1;
          s.hitFlashTicks = 8;
          const nx = d > 1e-4 ? (s.x - tx) / d : detCos(g.baseAngle);
          const ny = d > 1e-4 ? (s.y - ty) / d : detSin(g.baseAngle);
          s.vx += nx * 190;
          s.vy += ny * 190;
        }
      }
    }

    // Reset Chorus Light sweep to Slot 1.
    next.chorusCharge = 0;
    next.chorusLitCount = 0;
  }

  // 6. Advance crimson telegraph dummies (pure ground-contrast verification cycle).
  const nextTelegraphs: TelegraphDummyState[] = [];
  for (const oldT of next.telegraphs) {
    const t = advanceTelegraph(oldT);
    if (oldT.phase === 'windup' && t.phase === 'impact') {
      next.bursts.push({
        id: next.nextEntityId++,
        x: t.x,
        y: t.y,
        targetX: t.x,
        targetY: t.y,
        radius: t.radius * 0.35,
        maxRadius: t.radius * 1.05,
        ageTicks: 0,
        maxAgeTicks: 14,
        kind: 'ring_impact',
      });
    }
    nextTelegraphs.push(t);
  }
  next.telegraphs = nextTelegraphs;

  // 7. Spawn edge-in test swarmers on deterministic cadence.
  next.spawnTimerTicks -= 1;
  if (next.spawnTimerTicks <= 0) {
    next.spawnTimerTicks = SWARMER_SPAWN_INTERVAL_TICKS;
    if (next.swarmers.length < MAX_SWARMERS) {
      next.swarmers.push(spawnEdgeSwarmer(rng, next.nextEntityId++, hero.x, hero.y));
    }
  }

  // 8. Move swarmers toward Hero with crisp soft separation & Hero/Guardian knockback.
  const survivingSwarmers: SwarmerState[] = [];
  for (let i = 0; i < next.swarmers.length; i += 1) {
    const s = next.swarmers[i]!;
    if (s.hp <= 0) {
      next.totalDefeated += 1;
      next.bursts.push({
        id: next.nextEntityId++,
        x: s.x,
        y: s.y,
        targetX: s.x,
        targetY: s.y,
        radius: 6,
        maxRadius: 28,
        ageTicks: 0,
        maxAgeTicks: 12,
        kind: 'swarmer_pop',
      });
      continue;
    }

    const dx = hero.x - s.x;
    const dy = hero.y - s.y;
    const dist = detHypot(dx, dy);
    if (dist > 1e-4) {
      const steerX = (dx / dist) * SWARMER_SPEED;
      const steerY = (dy / dist) * SWARMER_SPEED;
      s.vx = detLerp(s.vx, steerX, 0.14);
      s.vy = detLerp(s.vy, steerY, 0.14);
    }

    // Light deterministic neighbor separation.
    for (let j = 0; j < next.swarmers.length; j += 1) {
      if (i === j) continue;
      const other = next.swarmers[j]!;
      const ox = s.x - other.x;
      const oy = s.y - other.y;
      const od = detHypot(ox, oy);
      const minSep = s.radius + other.radius + 4;
      if (od > 1e-4 && od < minSep) {
        const push = (minSep - od) * 0.18;
        s.x += (ox / od) * push;
        s.y += (oy / od) * push;
      }
    }

    s.x = detClamp(
      s.x + s.vx * SIM_FIXED_DT,
      -SIM_ARENA_HALF_WIDTH + s.radius + 8,
      SIM_ARENA_HALF_WIDTH - s.radius - 8,
    );
    s.y = detClamp(
      s.y + s.vy * SIM_FIXED_DT,
      -SIM_ARENA_HALF_HEIGHT + s.radius + 8,
      SIM_ARENA_HALF_HEIGHT - s.radius - 8,
    );

    // Guardians push contacting swarmers lightly along the perimeter.
    for (const g of next.guardians) {
      const gx = s.x - g.x;
      const gy = s.y - g.y;
      const gd = detHypot(gx, gy);
      const minG = s.radius + g.radius;
      if (gd > 1e-4 && gd < minG) {
        const push = minG - gd;
        s.x += (gx / gd) * push;
        s.y += (gy / gd) * push;
        s.vx += (gx / gd) * 45;
        s.vy += (gy / gd) * 45;
      }
    }

    // Hero contact bounce + flash feedback (full Hero Cracks lose state arrives in v0.2).
    const hx = s.x - hero.x;
    const hy = s.y - hero.y;
    const hd = detHypot(hx, hy);
    const minH = s.radius + hero.radius;
    if (hd > 1e-4 && hd < minH) {
      const push = minH - hd;
      s.x += (hx / hd) * push;
      s.y += (hy / hd) * push;
      s.vx += (hx / hd) * 145;
      s.vy += (hy / hd) * 145;
      if (hero.hitFlashTicks === 0) {
        hero.hitFlashTicks = 16;
      }
    }

    if (s.hitFlashTicks > 0) s.hitFlashTicks -= 1;
    survivingSwarmers.push(s);
  }

  next.swarmers = detSortBy(survivingSwarmers, (a, b) => a.id - b.id, (item) => item.id);
  next.rngState = rng.state >>> 0;
  return next;
}

/**
 * Canonical deterministic FNV-1a 32-bit digest over every authoritative field of `SimState`.
 */
export function computeStateHash(state: SimState): string {
  let h = FNV1A_OFFSET_BASIS;
  h = hashString(h, state.protocolHash);
  h = hashInt32(h, state.tick);
  h = hashInt32(h, state.seed);
  h = hashInt32(h, state.rngState);
  h = hashString(h, state.phase);
  h = hashInt32(h, state.nextEntityId);
  h = hashFloat64(h, state.chorusCharge);
  h = hashInt32(h, state.chorusLitCount);
  h = hashInt32(h, state.totalStrikes);
  h = hashInt32(h, state.totalDefeated);
  h = hashInt32(h, state.lastStrikeTick);
  h = hashInt32(h, state.lastStrikeLitCount);
  h = hashInt32(h, state.spawnTimerTicks);

  const hero = state.hero;
  h = hashInt32(h, hero.id);
  h = hashFloat64(h, hero.x);
  h = hashFloat64(h, hero.y);
  h = hashFloat64(h, hero.vx);
  h = hashFloat64(h, hero.vy);
  h = hashFloat64(h, hero.radius);
  h = hashFloat64(h, hero.facingX);
  h = hashFloat64(h, hero.facingY);
  h = hashInt32(h, hero.crackCount);
  h = hashInt32(h, hero.maxCracks);
  h = hashInt32(h, hero.hitFlashTicks);
  h = hashInt32(h, hero.strikeCooldownTicks);

  h = hashInt32(h, state.guardians.length);
  for (const g of state.guardians) {
    h = hashInt32(h, g.id);
    h = hashInt32(h, g.slotIndex);
    h = hashString(h, g.label);
    h = hashString(h, g.glaze);
    h = hashFloat64(h, g.x);
    h = hashFloat64(h, g.y);
    h = hashFloat64(h, g.baseAngle);
    h = hashFloat64(h, g.orbitRadius);
    h = hashFloat64(h, g.radius);
    h = hashBool(h, g.lit);
    h = hashInt32(h, g.pulseTicks);
    h = hashInt32(h, g.lastStrikeTick);
  }

  h = hashInt32(h, state.swarmers.length);
  for (const s of state.swarmers) {
    h = hashInt32(h, s.id);
    h = hashFloat64(h, s.x);
    h = hashFloat64(h, s.y);
    h = hashFloat64(h, s.vx);
    h = hashFloat64(h, s.vy);
    h = hashFloat64(h, s.radius);
    h = hashInt32(h, s.hp);
    h = hashInt32(h, s.maxHp);
    h = hashInt32(h, s.hitFlashTicks);
  }

  h = hashInt32(h, state.telegraphs.length);
  for (const t of state.telegraphs) {
    h = hashInt32(h, t.id);
    h = hashFloat64(h, t.x);
    h = hashFloat64(h, t.y);
    h = hashFloat64(h, t.radius);
    h = hashInt32(h, t.cycleTicks);
    h = hashInt32(h, t.cooldownTicks);
    h = hashInt32(h, t.windupTicks);
    h = hashInt32(h, t.impactTicks);
    h = hashString(h, t.phase);
  }

  h = hashInt32(h, state.bursts.length);
  for (const b of state.bursts) {
    h = hashInt32(h, b.id);
    h = hashFloat64(h, b.x);
    h = hashFloat64(h, b.y);
    h = hashFloat64(h, b.targetX);
    h = hashFloat64(h, b.targetY);
    h = hashFloat64(h, b.radius);
    h = hashFloat64(h, b.maxRadius);
    h = hashInt32(h, b.ageTicks);
    h = hashInt32(h, b.maxAgeTicks);
    h = hashString(h, b.kind);
  }

  return hashToHex(h);
}

/**
 * Project authoritative SimState onto a pure renderer-agnostic RenderState snapshot.
 */
export function getRenderState(state: SimState): RenderState {
  const totalSlots = detMax(1, state.guardians.length);
  const strikeAge = state.tick - state.lastStrikeTick;
  const recentStrikeFlash01 =
    strikeAge >= 0 && strikeAge < 12 ? 1 - strikeAge / 12 : 0;

  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    phase: state.phase,
    arena: {
      halfWidth: SIM_ARENA_HALF_WIDTH,
      halfHeight: SIM_ARENA_HALF_HEIGHT,
    },
    chorus: {
      charge01: detClamp(state.chorusCharge / totalSlots, 0, 1),
      litCount: state.chorusLitCount,
      totalSlots: state.guardians.length,
      readyFull: state.chorusLitCount >= state.guardians.length && state.guardians.length > 0,
      recentStrikeFlash01,
    },
    hero: {
      id: state.hero.id,
      x: state.hero.x,
      y: state.hero.y,
      radius: state.hero.radius,
      facingX: state.hero.facingX,
      facingY: state.hero.facingY,
      crackCount: state.hero.crackCount,
      maxCracks: state.hero.maxCracks,
      hitFlash01: state.hero.hitFlashTicks > 0 ? detClamp(state.hero.hitFlashTicks / 16, 0, 1) : 0,
    },
    guardians: state.guardians.map((g) => ({
      id: g.id,
      slotIndex: g.slotIndex,
      label: g.label,
      glaze: g.glaze,
      x: g.x,
      y: g.y,
      radius: g.radius,
      lit: g.lit,
      pulse01: g.pulseTicks > 0 ? detClamp(g.pulseTicks / GUARDIAN_PULSE_TICKS, 0, 1) : 0,
    })),
    swarmers: state.swarmers.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      radius: s.radius,
      hpRatio: detClamp(s.hp / detMax(1, s.maxHp), 0, 1),
      hitFlash01: s.hitFlashTicks > 0 ? detClamp(s.hitFlashTicks / 8, 0, 1) : 0,
    })),
    telegraphs: state.telegraphs.map((t) => {
      let progress01 = 0;
      if (t.phase === 'windup') {
        progress01 = detClamp((t.cycleTicks - t.cooldownTicks) / detMax(1, t.windupTicks), 0, 1);
      } else if (t.phase === 'impact') {
        progress01 = 1;
      }
      return {
        id: t.id,
        x: t.x,
        y: t.y,
        radius: t.radius,
        phase: t.phase,
        progress01,
      };
    }),
    bursts: state.bursts.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      targetX: b.targetX,
      targetY: b.targetY,
      radius: b.radius,
      maxRadius: b.maxRadius,
      alpha01: detClamp(1 - b.ageTicks / detMax(1, b.maxAgeTicks), 0, 1),
      kind: b.kind,
    })),
    hud: {
      totalStrikes: state.totalStrikes,
      totalDefeated: state.totalDefeated,
      heroCracks: state.hero.crackCount,
      maxCracks: state.hero.maxCracks,
      lastStrikeLitCount: state.lastStrikeLitCount,
    },
  };
}

/**
 * Lossless canonical JSON serialization of SimState for checkpoints and reconnects.
 */
export function serializeState(state: SimState): string {
  return JSON.stringify(state);
}

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid serialized state: expected finite number for ${label}`);
  }
  return value;
}

function assertInteger(value: unknown, label: string): number {
  const num = assertFiniteNumber(value, label);
  if (!Number.isInteger(num)) {
    throw new Error(`Invalid serialized state: expected integer for ${label}`);
  }
  return num;
}

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid serialized state: expected object for ${label}`);
  }
  return value as Record<string, unknown>;
}

/**
 * Strict inverse of `serializeState`; validates schema and SIM_PROTOCOL_HASH.
 */
export function deserializeState(json: string): SimState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    throw new Error(`Invalid serialized state JSON: ${(err as Error).message}`);
  }

  const obj = assertObject(raw, 'root');
  if (obj['protocolHash'] !== SIM_PROTOCOL_HASH) {
    throw new Error(
      `Protocol mismatch: expected ${SIM_PROTOCOL_HASH}, got ${String(obj['protocolHash'])}`,
    );
  }

  const phase = obj['phase'];
  if (phase !== 'running' && phase !== 'paused') {
    throw new Error(`Invalid serialized state: unsupported phase ${String(phase)}`);
  }

  const heroObj = assertObject(obj['hero'], 'hero');
  if (!Array.isArray(obj['guardians']) || !Array.isArray(obj['swarmers']) || !Array.isArray(obj['telegraphs']) || !Array.isArray(obj['bursts'])) {
    throw new Error('Invalid serialized state: entity collections must be arrays');
  }

  const guardians: GuardianState[] = obj['guardians'].map((item, idx) => {
    const g = assertObject(item, `guardians[${idx}]`);
    const glaze = g['glaze'];
    if (glaze !== 'cobalt' && glaze !== 'celadon') {
      throw new Error(`Invalid serialized state: unknown glaze ${String(glaze)} at guardians[${idx}]`);
    }
    if (typeof g['label'] !== 'string' || typeof g['lit'] !== 'boolean') {
      throw new Error(`Invalid serialized state: bad label/lit at guardians[${idx}]`);
    }
    return {
      id: assertInteger(g['id'], `guardians[${idx}].id`),
      slotIndex: assertInteger(g['slotIndex'], `guardians[${idx}].slotIndex`),
      label: g['label'],
      glaze,
      x: assertFiniteNumber(g['x'], `guardians[${idx}].x`),
      y: assertFiniteNumber(g['y'], `guardians[${idx}].y`),
      baseAngle: assertFiniteNumber(g['baseAngle'], `guardians[${idx}].baseAngle`),
      orbitRadius: assertFiniteNumber(g['orbitRadius'], `guardians[${idx}].orbitRadius`),
      radius: assertFiniteNumber(g['radius'], `guardians[${idx}].radius`),
      lit: g['lit'],
      pulseTicks: assertInteger(g['pulseTicks'], `guardians[${idx}].pulseTicks`),
      lastStrikeTick: assertInteger(g['lastStrikeTick'], `guardians[${idx}].lastStrikeTick`),
    };
  });

  const swarmers: SwarmerState[] = obj['swarmers'].map((item, idx) => {
    const s = assertObject(item, `swarmers[${idx}]`);
    return {
      id: assertInteger(s['id'], `swarmers[${idx}].id`),
      x: assertFiniteNumber(s['x'], `swarmers[${idx}].x`),
      y: assertFiniteNumber(s['y'], `swarmers[${idx}].y`),
      vx: assertFiniteNumber(s['vx'], `swarmers[${idx}].vx`),
      vy: assertFiniteNumber(s['vy'], `swarmers[${idx}].vy`),
      radius: assertFiniteNumber(s['radius'], `swarmers[${idx}].radius`),
      hp: assertInteger(s['hp'], `swarmers[${idx}].hp`),
      maxHp: assertInteger(s['maxHp'], `swarmers[${idx}].maxHp`),
      hitFlashTicks: assertInteger(s['hitFlashTicks'], `swarmers[${idx}].hitFlashTicks`),
    };
  });

  const telegraphs: TelegraphDummyState[] = obj['telegraphs'].map((item, idx) => {
    const t = assertObject(item, `telegraphs[${idx}]`);
    const tPhase = t['phase'];
    if (tPhase !== 'cooldown' && tPhase !== 'windup' && tPhase !== 'impact') {
      throw new Error(`Invalid serialized state: bad phase ${String(tPhase)} at telegraphs[${idx}]`);
    }
    return {
      id: assertInteger(t['id'], `telegraphs[${idx}].id`),
      x: assertFiniteNumber(t['x'], `telegraphs[${idx}].x`),
      y: assertFiniteNumber(t['y'], `telegraphs[${idx}].y`),
      radius: assertFiniteNumber(t['radius'], `telegraphs[${idx}].radius`),
      cycleTicks: assertInteger(t['cycleTicks'], `telegraphs[${idx}].cycleTicks`),
      cooldownTicks: assertInteger(t['cooldownTicks'], `telegraphs[${idx}].cooldownTicks`),
      windupTicks: assertInteger(t['windupTicks'], `telegraphs[${idx}].windupTicks`),
      impactTicks: assertInteger(t['impactTicks'], `telegraphs[${idx}].impactTicks`),
      phase: tPhase,
    };
  });

  const bursts: BurstEffectState[] = obj['bursts'].map((item, idx) => {
    const b = assertObject(item, `bursts[${idx}]`);
    const kind = b['kind'];
    if (
      kind !== 'hero_strike' &&
      kind !== 'guardian_strike' &&
      kind !== 'ring_impact' &&
      kind !== 'swarmer_pop'
    ) {
      throw new Error(`Invalid serialized state: bad kind ${String(kind)} at bursts[${idx}]`);
    }
    return {
      id: assertInteger(b['id'], `bursts[${idx}].id`),
      x: assertFiniteNumber(b['x'], `bursts[${idx}].x`),
      y: assertFiniteNumber(b['y'], `bursts[${idx}].y`),
      targetX: assertFiniteNumber(b['targetX'], `bursts[${idx}].targetX`),
      targetY: assertFiniteNumber(b['targetY'], `bursts[${idx}].targetY`),
      radius: assertFiniteNumber(b['radius'], `bursts[${idx}].radius`),
      maxRadius: assertFiniteNumber(b['maxRadius'], `bursts[${idx}].maxRadius`),
      ageTicks: assertInteger(b['ageTicks'], `bursts[${idx}].ageTicks`),
      maxAgeTicks: assertInteger(b['maxAgeTicks'], `bursts[${idx}].maxAgeTicks`),
      kind,
    };
  });

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: assertInteger(obj['tick'], 'tick'),
    seed: assertInteger(obj['seed'], 'seed') >>> 0,
    rngState: assertInteger(obj['rngState'], 'rngState') >>> 0,
    phase,
    nextEntityId: assertInteger(obj['nextEntityId'], 'nextEntityId'),
    chorusCharge: assertFiniteNumber(obj['chorusCharge'], 'chorusCharge'),
    chorusLitCount: assertInteger(obj['chorusLitCount'], 'chorusLitCount'),
    totalStrikes: assertInteger(obj['totalStrikes'], 'totalStrikes'),
    totalDefeated: assertInteger(obj['totalDefeated'], 'totalDefeated'),
    lastStrikeTick: assertInteger(obj['lastStrikeTick'], 'lastStrikeTick'),
    lastStrikeLitCount: assertInteger(obj['lastStrikeLitCount'], 'lastStrikeLitCount'),
    spawnTimerTicks: assertInteger(obj['spawnTimerTicks'], 'spawnTimerTicks'),
    hero: {
      id: assertInteger(heroObj['id'], 'hero.id'),
      x: assertFiniteNumber(heroObj['x'], 'hero.x'),
      y: assertFiniteNumber(heroObj['y'], 'hero.y'),
      vx: assertFiniteNumber(heroObj['vx'], 'hero.vx'),
      vy: assertFiniteNumber(heroObj['vy'], 'hero.vy'),
      radius: assertFiniteNumber(heroObj['radius'], 'hero.radius'),
      facingX: assertFiniteNumber(heroObj['facingX'], 'hero.facingX'),
      facingY: assertFiniteNumber(heroObj['facingY'], 'hero.facingY'),
      crackCount: assertInteger(heroObj['crackCount'], 'hero.crackCount'),
      maxCracks: assertInteger(heroObj['maxCracks'], 'hero.maxCracks'),
      hitFlashTicks: assertInteger(heroObj['hitFlashTicks'], 'hero.hitFlashTicks'),
      strikeCooldownTicks: assertInteger(heroObj['strikeCooldownTicks'], 'hero.strikeCooldownTicks'),
    },
    guardians,
    swarmers,
    telegraphs,
    bursts,
  };
}

/**
 * Record a complete ReplayLog with checkpoints and final digest from a seed + inputs.
 */
export function createReplayLog(
  seed: number,
  inputs: readonly SimInputFrame[],
  checkpointInterval = 30,
): ReplayLog {
  const normalizedSeed = normalizeSeed(seed);
  const normalizedInputs = inputs.map((frame) => normalizeInputFrame(frame));
  let state = createInitialState(normalizedSeed);
  const checkpoints: ReplayCheckpoint[] = [];

  for (let i = 0; i < normalizedInputs.length; i += 1) {
    state = stepSim(state, normalizedInputs[i]!);
    if (checkpointInterval > 0 && (i + 1) % checkpointInterval === 0) {
      checkpoints.push({
        tick: state.tick,
        stateHash: computeStateHash(state),
      });
    }
  }

  return {
    formatVersion: 1,
    protocolHash: SIM_PROTOCOL_HASH,
    seed: normalizedSeed,
    tickRate: SIM_TICK_RATE,
    inputs: normalizedInputs,
    checkpoints,
    finalHash: computeStateHash(state),
  };
}

/**
 * Execute a ReplayLog strictly, rejecting protocol/format mismatches loudly and reporting
 * any checkpoint or final-hash divergence.
 */
export function runReplay(replay: ReplayLog): ReplayRunResult {
  const fallbackState = createInitialState(
    replay && typeof replay.seed === 'number' ? replay.seed : 0,
  );

  if (!replay || typeof replay !== 'object') {
    return {
      ok: false,
      error: 'Replay payload is missing or not an object.',
      protocolHash: SIM_PROTOCOL_HASH,
      ticksExecuted: 0,
      finalHash: computeStateHash(fallbackState),
      checkpointMismatches: [],
      state: fallbackState,
    };
  }

  if (replay.formatVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported replay formatVersion: ${String(replay.formatVersion)}`,
      protocolHash: SIM_PROTOCOL_HASH,
      ticksExecuted: 0,
      finalHash: computeStateHash(fallbackState),
      checkpointMismatches: [],
      state: fallbackState,
    };
  }

  if (replay.protocolHash !== SIM_PROTOCOL_HASH) {
    return {
      ok: false,
      error: `Replay protocol mismatch: expected ${SIM_PROTOCOL_HASH}, got ${String(replay.protocolHash)}`,
      protocolHash: SIM_PROTOCOL_HASH,
      ticksExecuted: 0,
      finalHash: computeStateHash(fallbackState),
      checkpointMismatches: [],
      state: fallbackState,
    };
  }

  if (replay.tickRate !== SIM_TICK_RATE) {
    return {
      ok: false,
      error: `Replay tickRate mismatch: expected ${SIM_TICK_RATE}, got ${String(replay.tickRate)}`,
      protocolHash: SIM_PROTOCOL_HASH,
      ticksExecuted: 0,
      finalHash: computeStateHash(fallbackState),
      checkpointMismatches: [],
      state: fallbackState,
    };
  }

  if (!Array.isArray(replay.inputs)) {
    return {
      ok: false,
      error: 'Replay inputs must be an array.',
      protocolHash: SIM_PROTOCOL_HASH,
      ticksExecuted: 0,
      finalHash: computeStateHash(fallbackState),
      checkpointMismatches: [],
      state: fallbackState,
    };
  }

  const checkpointMap = new Map<number, string>();
  if (Array.isArray(replay.checkpoints)) {
    for (const cp of replay.checkpoints) {
      checkpointMap.set(cp.tick, cp.stateHash);
    }
  }

  let state = createInitialState(replay.seed);
  const checkpointMismatches: Array<{ tick: number; expected: string; actual: string }> = [];

  for (let i = 0; i < replay.inputs.length; i += 1) {
    state = stepSim(state, replay.inputs[i]!);
    const expected = checkpointMap.get(i + 1);
    if (expected !== undefined) {
      const actual = computeStateHash(state);
      if (actual !== expected) {
        checkpointMismatches.push({
          tick: i + 1,
          expected,
          actual,
        });
      }
    }
  }

  const finalHash = computeStateHash(state);
  const hashMismatch =
    replay.finalHash !== undefined && replay.finalHash !== finalHash
      ? { expected: replay.finalHash, actual: finalHash }
      : undefined;

  const ok = checkpointMismatches.length === 0 && hashMismatch === undefined;
  const result: ReplayRunResult = {
    ok,
    protocolHash: SIM_PROTOCOL_HASH,
    ticksExecuted: replay.inputs.length,
    finalHash,
    checkpointMismatches,
    state,
  };
  if (hashMismatch !== undefined) {
    result.hashMismatch = hashMismatch;
    result.error = `Replay final hash mismatch: expected ${hashMismatch.expected}, got ${hashMismatch.actual}`;
  } else if (checkpointMismatches.length > 0) {
    result.error = `Replay checkpoint mismatch at tick ${checkpointMismatches[0]!.tick}`;
  }
  return result;
}
