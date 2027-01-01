import {
  DET_PI,
  DET_TWO_PI,
  FNV1A_OFFSET_BASIS,
  createRng,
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
  BandId,
  BurstEffectState,
  ChorusMode,
  EnemyRole,
  EnemyState,
  GuardianGlaze,
  GuardianKind,
  GuardianState,
  HazardRingState,
  LossCause,
  NormalizedSimOptions,
  PlayerSlotInput,
  RenderState,
  ReplayCheckpoint,
  ReplayLog,
  ReplayRunResult,
  SimInitOptions,
  SimInputFrame,
  SimState,
  SoundEvent,
  SoundEventKind,
} from './types.js';

const HERO_RADIUS = 18;
const HERO_MAX_SPEED = 258;
const HERO_ACCEL = 2150;
const HERO_DRAG = 1600;
const HERO_STRIKE_COOLDOWN_TICKS = 16;
const HERO_STRIKE_RADIUS = 92;
const HERO_MAX_CRACKS = 4;
const HERO_INVULN_TICKS = 52; // ~0.87s clear recovery window per crack

const GUARDIAN_RADIUS = 16;
const GUARDIAN_ORBIT_RADIUS = 66;
const GUARDIAN_MAX_CRACKS = 4;
const GUARDIAN_REFORM_TICKS = 660; // 11s slice reform cadence so shattered gaps hurt without stalling Chorus
const GUARDIAN_PULSE_TICKS = 18;
const GUARDIAN_ORBIT_RAD_PER_SEC = 0.5;

// Chorus light charges ~1.45s per standing slot (~2.9s for full 2-slot crescendo).
const CHORUS_CHARGE_PER_SEC = 0.69;
// Flat-cooldown A/B twin: fair steady 1.95s cooldown, zero slot sweep, zero Heavy-interrupt bonus.
const FLAT_COOLDOWN_MAX_TICKS = 117;

const SWARMER_RADIUS = 12;
const THROWER_RADIUS = 15;
const HEAVY_RADIUS = 25;

const HAZARD_MAX_AGE_TICKS = 72; // 1.2s crisp crimson danger ring windup
const HAZARD_RADIUS = 64;

const HEAVY_WINDUP_TICKS = 144; // 2.4s heavily telegraphed guardian-shattering swing
const HEAVY_RECOVER_TICKS = 78;
const HEAVY_STAGGER_TICKS = 108;
const HEAVY_INTERRUPT_RANGE = 285;

interface BandGuardianDef {
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  autoCooldownTicks: number;
  autoRange: number;
  color: string;
}

const BAND_DEFS: Record<BandId, readonly [BandGuardianDef, BandGuardianDef]> = {
  vanguard: [
    {
      kind: 'lion',
      label: 'Lion',
      glaze: 'cobalt',
      autoCooldownTicks: 46,
      autoRange: 155,
      color: '#5ca0e8',
    },
    {
      kind: 'crane',
      label: 'Crane',
      glaze: 'celadon',
      autoCooldownTicks: 42,
      autoRange: 225,
      color: '#6cd1ba',
    },
  ],
  bastion: [
    {
      kind: 'boar',
      label: 'Boar',
      glaze: 'ochre',
      autoCooldownTicks: 54,
      autoRange: 145,
      color: '#e08b3e',
    },
    {
      kind: 'owl',
      label: 'Owl',
      glaze: 'plum',
      autoCooldownTicks: 48,
      autoRange: 230,
      color: '#b774ba',
    },
  ],
};

function normalizeOptions(opts?: SimInitOptions): NormalizedSimOptions {
  const bandId: BandId = opts?.bandId === 'bastion' ? 'bastion' : 'vanguard';
  const chorusMode: ChorusMode = opts?.chorusMode === 'flat_cooldown' ? 'flat_cooldown' : 'chorus';
  const startingGuardians: 0 | 2 = opts?.startingGuardians === 0 ? 0 : 2;
  return { bandId, chorusMode, startingGuardians };
}

export function createIdlePlayerInput(): PlayerSlotInput {
  return {
    moveX: 0,
    moveY: 0,
    strike: false,
    togglePause: false,
    restart: false,
    bandSelect: 0,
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
  const rawBand = input.bandSelect;
  const bandSelect: 0 | 1 | 2 = rawBand === 1 ? 1 : rawBand === 2 ? 2 : 0;
  return {
    moveX: detQuantize(mx, 1000),
    moveY: detQuantize(my, 1000),
    strike: Boolean(input.strike),
    togglePause: Boolean(input.togglePause),
    restart: Boolean(input.restart),
    bandSelect,
  };
}

export function normalizeInputFrame(frame: SimInputFrame | undefined): SimInputFrame {
  const first = frame && Array.isArray(frame.players) ? frame.players[0] : undefined;
  return {
    players: [normalizePlayerInput(first)],
  };
}

function pushEvent(events: SoundEvent[], kind: SoundEventKind, intensity = 0.8): void {
  if (events.length >= 16) return;
  events.push({ kind, intensity: detClamp(intensity, 0.05, 1) });
}

function pickEdgePosition(
  rng: { state: number },
  heroX: number,
  heroY: number,
  margin: number,
): { x: number; y: number } {
  const side = detFloor(nextRngFloat(rng) * 4) % 4;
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
  if (detHypot(x - heroX, y - heroY) < 165) {
    x = -x;
    y = -y;
  }
  return { x, y };
}

function spawnEnemy(
  rng: { state: number },
  nextId: number,
  role: EnemyRole,
  heroX: number,
  heroY: number,
  overridePos?: { x: number; y: number },
): EnemyState {
  const radius =
    role === 'heavy' ? HEAVY_RADIUS : role === 'thrower' ? THROWER_RADIUS : SWARMER_RADIUS;
  const maxHp = role === 'heavy' ? 16 : role === 'thrower' ? 4 : 2;
  const pos = overridePos ?? pickEdgePosition(rng, heroX, heroY, radius + 12);
  const dx = heroX - pos.x;
  const dy = heroY - pos.y;
  const d = detHypot(dx, dy) || 1;
  return {
    id: nextId,
    role,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    radius,
    hp: maxHp,
    maxHp,
    facingX: dx / d,
    facingY: dy / d,
    hitFlashTicks: 0,
    intent: 'move',
    actionCooldownTicks: role === 'thrower' ? 96 : 0,
    windupTicks: 0,
    windupMaxTicks: role === 'heavy' ? HEAVY_WINDUP_TICKS : role === 'thrower' ? 30 : 0,
    recoverTicks: 0,
    targetGuardianId: null,
    targetX: heroX,
    targetY: heroY,
  };
}

function createGuardians(
  bandId: BandId,
  startingGuardians: 0 | 2,
  heroX: number,
  heroY: number,
): GuardianState[] {
  if (startingGuardians === 0) return [];
  const defs = BAND_DEFS[bandId];
  const angles = [-DET_PI * 0.25, DET_PI * 0.75];
  return [0, 1].map((slotIndex) => {
    const def = defs[slotIndex]!;
    const angle = angles[slotIndex]!;
    return {
      id: 2 + slotIndex,
      slotIndex,
      kind: def.kind,
      label: def.label,
      glaze: def.glaze,
      x: heroX + detCos(angle) * GUARDIAN_ORBIT_RADIUS,
      y: heroY + detSin(angle) * GUARDIAN_ORBIT_RADIUS,
      baseAngle: angle,
      orbitRadius: GUARDIAN_ORBIT_RADIUS,
      radius: GUARDIAN_RADIUS,
      facingX: detCos(angle),
      facingY: detSin(angle),
      lit: true,
      chargeFraction: 1,
      cracks: 0,
      maxCracks: GUARDIAN_MAX_CRACKS,
      shattered: false,
      reformTicksRemaining: 0,
      reformMaxTicks: GUARDIAN_REFORM_TICKS,
      autoCooldownTicks: 24 + slotIndex * 22,
      hitFlashTicks: 0,
      pulseTicks: 0,
      lastStrikeTick: -100,
    };
  });
}

export function createInitialState(seedInput: number, options?: SimInitOptions): SimState {
  const seed = normalizeSeed(seedInput);
  const opts = normalizeOptions(options);
  const rng = createRng(seed);
  const heroX = 0;
  const heroY = 0;
  let nextEntityId = 20;

  // Unobstructed sunlit arena: opening ring enters from edges with 5 Swarmers + 1 Thrower.
  const enemies: EnemyState[] = [];
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * DET_TWO_PI + 0.4;
    const rx = detCos(angle) * (SIM_ARENA_HALF_WIDTH - 68);
    const ry = detSin(angle) * (SIM_ARENA_HALF_HEIGHT - 48);
    enemies.push(spawnEnemy(rng, nextEntityId++, 'swarmer', heroX, heroY, { x: rx, y: ry }));
  }
  enemies.push(
    spawnEnemy(rng, nextEntityId++, 'thrower', heroX, heroY, {
      x: -SIM_ARENA_HALF_WIDTH + 72,
      y: -SIM_ARENA_HALF_HEIGHT + 68,
    }),
  );

  const guardians = createGuardians(opts.bandId, opts.startingGuardians, heroX, heroY);
  const initialLit = opts.chorusMode === 'chorus' ? guardians.length : 0;

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: 0,
    elapsedTicks: 0,
    seed,
    rngState: rng.state,
    phase: 'running',
    bandId: opts.bandId,
    chorusMode: opts.chorusMode,
    startingGuardians: opts.startingGuardians,
    nextEntityId,
    chorusCharge: initialLit,
    chorusLitCount: initialLit,
    flatCooldownTicks: 0,
    flatCooldownMaxTicks: FLAT_COOLDOWN_MAX_TICKS,
    hitStopTicks: 0,
    screenShakeTicks: 0,
    screenShakeMagnitude: 0,
    totalStrikes: 0,
    totalDefeated: 0,
    totalHeavyInterrupts: 0,
    totalGuardiansShattered: 0,
    lastStrikeTick: -100,
    lastStrikeLitCount: 0,
    lossCause: null,
    swarmerSpawnTimerTicks: 52,
    throwerSpawnTimerTicks: 320,
    heavySpawnTimerTicks: 210, // First Heavy enters at 3.5s so short clips showcase shatter-swing tension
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
      invulnTicks: 0,
      hitFlashTicks: 0,
      strikeCooldownTicks: 0,
    },
    guardians,
    enemies,
    hazards: [],
    bursts: [],
    tickEvents: [],
  };
}

function cloneState(state: SimState): SimState {
  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    elapsedTicks: state.elapsedTicks,
    seed: state.seed,
    rngState: state.rngState,
    phase: state.phase,
    bandId: state.bandId,
    chorusMode: state.chorusMode,
    startingGuardians: state.startingGuardians,
    nextEntityId: state.nextEntityId,
    chorusCharge: state.chorusCharge,
    chorusLitCount: state.chorusLitCount,
    flatCooldownTicks: state.flatCooldownTicks,
    flatCooldownMaxTicks: state.flatCooldownMaxTicks,
    hitStopTicks: state.hitStopTicks,
    screenShakeTicks: state.screenShakeTicks,
    screenShakeMagnitude: state.screenShakeMagnitude,
    totalStrikes: state.totalStrikes,
    totalDefeated: state.totalDefeated,
    totalHeavyInterrupts: state.totalHeavyInterrupts,
    totalGuardiansShattered: state.totalGuardiansShattered,
    lastStrikeTick: state.lastStrikeTick,
    lastStrikeLitCount: state.lastStrikeLitCount,
    lossCause: state.lossCause,
    swarmerSpawnTimerTicks: state.swarmerSpawnTimerTicks,
    throwerSpawnTimerTicks: state.throwerSpawnTimerTicks,
    heavySpawnTimerTicks: state.heavySpawnTimerTicks,
    hero: { ...state.hero },
    guardians: state.guardians.map((g) => ({ ...g })),
    enemies: state.enemies.map((e) => ({ ...e })),
    hazards: state.hazards.map((h) => ({ ...h })),
    bursts: state.bursts.map((b) => ({ ...b })),
    tickEvents: [],
  };
}

function addShake(state: SimState, ticks: number, magnitude: number): void {
  if (magnitude >= state.screenShakeMagnitude || ticks > state.screenShakeTicks) {
    state.screenShakeTicks = detMax(state.screenShakeTicks, ticks);
    state.screenShakeMagnitude = detMax(state.screenShakeMagnitude, magnitude);
  }
}

function applyHeroCrack(state: SimState, cause: LossCause, events: SoundEvent[]): void {
  const hero = state.hero;
  if (state.phase !== 'running' || hero.invulnTicks > 0) return;

  hero.crackCount = detMin(hero.maxCracks, hero.crackCount + 1);
  hero.invulnTicks = HERO_INVULN_TICKS;
  hero.hitFlashTicks = 18;
  addShake(state, 12, 8);
  state.hitStopTicks = detMax(state.hitStopTicks, 3);

  state.bursts.push({
    id: state.nextEntityId++,
    x: hero.x,
    y: hero.y,
    targetX: hero.x,
    targetY: hero.y,
    angle: 0,
    halfArc: DET_PI,
    radius: hero.radius,
    maxRadius: 56,
    ageTicks: 0,
    maxAgeTicks: 16,
    kind: 'hero_crack',
    color: '#ff4b5c',
    isAuto: false,
  });

  if (hero.crackCount >= hero.maxCracks) {
    state.phase = 'lost';
    state.lossCause = cause;
    pushEvent(events, 'hero_shattered', 1);
    state.bursts.push({
      id: state.nextEntityId++,
      x: hero.x,
      y: hero.y,
      targetX: hero.x,
      targetY: hero.y,
      angle: 0,
      halfArc: DET_PI,
      radius: 12,
      maxRadius: 112,
      ageTicks: 0,
      maxAgeTicks: 24,
      kind: 'shard_shatter',
      color: '#f5efe4',
      isAuto: false,
    });
  } else {
    pushEvent(events, 'hero_crack', 0.9);
  }
}

function applyGuardianCrack(
  state: SimState,
  g: GuardianState,
  amount: number,
  events: SoundEvent[],
): void {
  if (g.shattered || g.hitFlashTicks > 0) return;
  g.cracks = detMin(g.maxCracks, g.cracks + amount);
  g.hitFlashTicks = 54;
  if (g.cracks >= g.maxCracks) {
    g.shattered = true;
    g.lit = false;
    g.chargeFraction = 0;
    g.reformTicksRemaining = g.reformMaxTicks;
    state.totalGuardiansShattered += 1;
    state.hitStopTicks = detMax(state.hitStopTicks, 3);
    addShake(state, 10, 6);
    pushEvent(events, 'guardian_shatter', 0.95);
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: g.x,
      targetY: g.y,
      angle: g.baseAngle,
      halfArc: DET_PI,
      radius: g.radius * 0.7,
      maxRadius: 68,
      ageTicks: 0,
      maxAgeTicks: 22,
      kind: 'shard_shatter',
      color: getGuardianAccentColor(g.kind),
      isAuto: false,
    });
    // Clamp chorus charge to remaining standing guardians so the ribbon stays honest.
    const standing = state.guardians.filter((item) => !item.shattered).length;
    state.chorusCharge = detMin(state.chorusCharge, standing);
    state.chorusLitCount = detFloor(state.chorusCharge);
  } else {
    pushEvent(events, 'guardian_crack', 0.65);
  }
}

function getGuardianAccentColor(kind: GuardianKind): string {
  if (kind === 'lion') return '#5ca0e8';
  if (kind === 'crane') return '#6cd1ba';
  if (kind === 'boar') return '#e08b3e';
  return '#b774ba';
}

function pointToSegmentDist(
  px: number,
  py: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return detHypot(px - x0, py - y0);
  const t = detClamp(((px - x0) * vx + (py - y0) * vy) / lenSq, 0, 1);
  return detHypot(px - (x0 + vx * t), py - (y0 + vy * t));
}

function fireGuardianShape(
  state: SimState,
  g: GuardianState,
  targetX: number,
  targetY: number,
  damage: number,
  scale: number,
  knockback: number,
  isAuto: boolean,
  canInterruptHeavy: boolean,
  events: SoundEvent[],
): void {
  const aimAngle = detAtan2(targetY - g.y, targetX - g.x);
  g.facingX = detCos(aimAngle);
  g.facingY = detSin(aimAngle);
  g.pulseTicks = isAuto ? 10 : GUARDIAN_PULSE_TICKS;
  g.lastStrikeTick = state.tick;
  const color = getGuardianAccentColor(g.kind);

  const hitEnemy = (e: EnemyState, dmg: number, kbScale: number): void => {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitFlashTicks = isAuto ? 5 : 9;
    const dx = e.x - g.x;
    const dy = e.y - g.y;
    const d = detHypot(dx, dy) || 1;
    const resistance = e.role === 'heavy' ? 0.35 : 1;
    e.vx += (dx / d) * knockback * kbScale * resistance;
    e.vy += (dy / d) * knockback * kbScale * resistance;

    if (canInterruptHeavy && e.role === 'heavy' && e.intent === 'windup') {
      interruptHeavy(state, e, events);
    }
  };

  if (g.kind === 'lion') {
    const range = (isAuto ? 112 : 148) * scale;
    const halfArc = isAuto ? 0.8 : 1.02;
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: g.x + detCos(aimAngle) * range,
      targetY: g.y + detSin(aimAngle) * range,
      angle: aimAngle,
      halfArc,
      radius: range * 0.45,
      maxRadius: range,
      ageTicks: 0,
      maxAgeTicks: isAuto ? 12 : 18,
      kind: 'guardian_cleave',
      color,
      isAuto,
    });
    for (const e of state.enemies) {
      const dist = detHypot(e.x - g.x, e.y - g.y);
      if (dist > range + e.radius) continue;
      const diff = detAbs(detNormalizeAngle(detAtan2(e.y - g.y, e.x - g.x) - aimAngle));
      if (diff <= halfArc + 0.18 || dist < e.radius + g.radius + 14) {
        hitEnemy(e, damage, 1.15);
      }
    }
    if (isAuto) pushEvent(events, 'auto_cleave', 0.32);
  } else if (g.kind === 'crane') {
    const range = (isAuto ? 178 : 250) * scale;
    const halfWidth = isAuto ? 16 : 26;
    const tx = g.x + detCos(aimAngle) * range;
    const ty = g.y + detSin(aimAngle) * range;
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: tx,
      targetY: ty,
      angle: aimAngle,
      halfArc: 0,
      radius: range,
      maxRadius: halfWidth * 2,
      ageTicks: 0,
      maxAgeTicks: isAuto ? 11 : 17,
      kind: 'guardian_lance',
      color,
      isAuto,
    });
    for (const e of state.enemies) {
      const d = pointToSegmentDist(e.x, e.y, g.x, g.y, tx, ty);
      if (d <= halfWidth + e.radius) {
        hitEnemy(e, damage, 0.85);
      }
    }
    if (isAuto) pushEvent(events, 'auto_lance', 0.32);
  } else if (g.kind === 'boar') {
    const range = (isAuto ? 104 : 142) * scale;
    const slamX = g.x + detCos(aimAngle) * (range * 0.56);
    const slamY = g.y + detSin(aimAngle) * (range * 0.56);
    const slamRadius = (isAuto ? 54 : 78) * scale;
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: slamX,
      targetY: slamY,
      angle: aimAngle,
      halfArc: DET_PI,
      radius: slamRadius * 0.4,
      maxRadius: slamRadius,
      ageTicks: 0,
      maxAgeTicks: isAuto ? 13 : 19,
      kind: 'guardian_ram',
      color,
      isAuto,
    });
    for (const e of state.enemies) {
      const d = detHypot(e.x - slamX, e.y - slamY);
      if (d <= slamRadius + e.radius) {
        hitEnemy(e, damage, 1.55);
      }
    }
    if (isAuto) pushEvent(events, 'auto_ram', 0.36);
  } else {
    // Owl feathered spread volley (3 rays auto / partial, 5 rays full-Chorus)
    const range = (isAuto ? 190 : 250) * scale;
    const rayCount = isAuto || scale < 1.15 ? 3 : 5;
    const spread = rayCount === 5 ? 0.52 : 0.34;
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: g.x + detCos(aimAngle) * range,
      targetY: g.y + detSin(aimAngle) * range,
      angle: aimAngle,
      halfArc: spread,
      radius: range,
      maxRadius: rayCount,
      ageTicks: 0,
      maxAgeTicks: isAuto ? 12 : 17,
      kind: 'guardian_volley',
      color,
      isAuto,
    });
    const rayHits = new Map<number, number>();
    for (let r = 0; r < rayCount; r += 1) {
      const frac = rayCount === 1 ? 0 : (r / (rayCount - 1)) * 2 - 1;
      const a = aimAngle + frac * spread;
      const rx = g.x + detCos(a) * range;
      const ry = g.y + detSin(a) * range;
      for (const e of state.enemies) {
        const d = pointToSegmentDist(e.x, e.y, g.x, g.y, rx, ry);
        if (d <= 14 + e.radius) {
          rayHits.set(e.id, (rayHits.get(e.id) ?? 0) + 1);
        }
      }
    }
    for (const e of state.enemies) {
      const hits = rayHits.get(e.id) ?? 0;
      if (hits > 0) {
        const dartDmg = detMin(hits, 2) * damage;
        hitEnemy(e, dartDmg, 0.72);
      }
    }
    if (isAuto) pushEvent(events, 'auto_volley', 0.3);
  }
}

function interruptHeavy(state: SimState, e: EnemyState, events: SoundEvent[]): void {
  if (e.intent !== 'windup') return;
  e.intent = 'stagger';
  e.windupTicks = 0;
  e.recoverTicks = HEAVY_STAGGER_TICKS;
  e.targetGuardianId = null;
  e.hp -= 4;
  e.hitFlashTicks = 16;
  const dx = e.x - state.hero.x;
  const dy = e.y - state.hero.y;
  const d = detHypot(dx, dy) || 1;
  e.vx = (dx / d) * 185;
  e.vy = (dy / d) * 185;
  state.totalHeavyInterrupts += 1;
  state.hitStopTicks = detMax(state.hitStopTicks, 5);
  addShake(state, 16, 10);
  pushEvent(events, 'heavy_interrupt', 1);

  state.bursts.push({
    id: state.nextEntityId++,
    x: e.x,
    y: e.y,
    targetX: e.x,
    targetY: e.y,
    angle: 0,
    halfArc: DET_PI,
    radius: e.radius * 0.6,
    maxRadius: 108,
    ageTicks: 0,
    maxAgeTicks: 22,
    kind: 'heavy_interrupt',
    color: '#fff6cf',
    isAuto: false,
  });
}

function pickNearestEnemy(
  enemies: readonly EnemyState[],
  x: number,
  y: number,
  maxDist: number,
  preferHeavyWindup: boolean,
): EnemyState | undefined {
  if (preferHeavyWindup) {
    const winding = detSortBy(
      enemies.filter(
        (e) =>
          e.hp > 0 &&
          e.role === 'heavy' &&
          e.intent === 'windup' &&
          detHypot(e.x - x, e.y - y) <= HEAVY_INTERRUPT_RANGE,
      ),
      (a, b) => detHypot(a.x - x, a.y - y) - detHypot(b.x - x, b.y - y),
      (item) => item.id,
    );
    if (winding.length > 0) return winding[0];
  }

  const ordered = detSortBy(
    enemies.filter((e) => e.hp > 0),
    (a, b) => detHypot(a.x - x, a.y - y) - detHypot(b.x - x, b.y - y),
    (item) => item.id,
  );
  const first = ordered[0];
  if (first && detHypot(first.x - x, first.y - y) <= maxDist) {
    return first;
  }
  return undefined;
}

/**
 * Pure fixed-timestep simulation step. Never mutates `state`.
 */
export function stepSim(state: SimState, rawInput: SimInputFrame): SimState {
  const input = normalizeInputFrame(rawInput);
  const p0 = input.players[0]!;

  if (p0.restart || p0.bandSelect === 1 || p0.bandSelect === 2) {
    const nextBand: BandId =
      p0.bandSelect === 1 ? 'vanguard' : p0.bandSelect === 2 ? 'bastion' : state.bandId;
    const restarted = createInitialState(state.seed, {
      bandId: nextBand,
      chorusMode: state.chorusMode,
      startingGuardians: state.startingGuardians,
    });
    if (p0.bandSelect === 1 || p0.bandSelect === 2) {
      pushEvent(restarted.tickEvents, 'band_switch', 0.65);
    }
    return restarted;
  }

  const next = cloneState(state);

  if (p0.togglePause && next.phase !== 'lost') {
    next.phase = next.phase === 'paused' ? 'running' : 'paused';
    return next;
  }

  if (next.phase !== 'running') {
    return next;
  }

  const rng = { state: next.rngState };
  const events = next.tickEvents;
  next.tick += 1;

  // Decay screen shake smoothly even across hit-stop frames.
  if (next.screenShakeTicks > 0) {
    next.screenShakeTicks -= 1;
    if (next.screenShakeTicks === 0) {
      next.screenShakeMagnitude = 0;
    }
  }

  // Advance fast-clearing bursts smoothly during hit-stop too so impact sparks crisp out.
  const survivingBursts: BurstEffectState[] = [];
  for (const b of next.bursts) {
    const age = b.ageTicks + 1;
    if (age < b.maxAgeTicks) {
      const t = age / b.maxAgeTicks;
      survivingBursts.push({
        ...b,
        ageTicks: age,
        radius: detLerp(b.maxRadius * 0.28, b.maxRadius, 1 - (1 - t) * (1 - t)),
      });
    }
  }
  next.bursts = survivingBursts;

  if (next.hitStopTicks > 0) {
    next.hitStopTicks -= 1;
    next.rngState = rng.state >>> 0;
    return next;
  }

  next.elapsedTicks += 1;
  const elapsedSec = next.elapsedTicks * SIM_FIXED_DT;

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

  const heroSpeed = detHypot(hero.vx, hero.vy);
  if (heroSpeed > HERO_MAX_SPEED) {
    const scale = HERO_MAX_SPEED / heroSpeed;
    hero.vx *= scale;
    hero.vy *= scale;
  }

  const maxX = SIM_ARENA_HALF_WIDTH - hero.radius - 10;
  const maxY = SIM_ARENA_HALF_HEIGHT - hero.radius - 10;
  hero.x = detClamp(hero.x + hero.vx * SIM_FIXED_DT, -maxX, maxX);
  hero.y = detClamp(hero.y + hero.vy * SIM_FIXED_DT, -maxY, maxY);
  if (hero.invulnTicks > 0) hero.invulnTicks -= 1;
  if (hero.hitFlashTicks > 0) hero.hitFlashTicks -= 1;
  if (hero.strikeCooldownTicks > 0) hero.strikeCooldownTicks -= 1;

  // 2. Guardian reform countdown + Chorus light sweep OR flat cooldown.
  let standingCount = 0;
  for (const g of next.guardians) {
    if (g.shattered) {
      g.reformTicksRemaining -= 1;
      if (g.reformTicksRemaining <= 0) {
        g.shattered = false;
        g.cracks = 0;
        g.reformTicksRemaining = 0;
        g.hitFlashTicks = 0;
        g.pulseTicks = GUARDIAN_PULSE_TICKS;
        pushEvent(events, 'guardian_reform', 0.85);
        next.bursts.push({
          id: next.nextEntityId++,
          x: g.x,
          y: g.y,
          targetX: g.x,
          targetY: g.y,
          angle: 0,
          halfArc: DET_PI,
          radius: 8,
          maxRadius: 48,
          ageTicks: 0,
          maxAgeTicks: 18,
          kind: 'swarmer_pop',
          color: getGuardianAccentColor(g.kind),
          isAuto: false,
        });
      }
    }
    if (!g.shattered) standingCount += 1;
  }

  if (next.chorusMode === 'chorus') {
    const prevLit = next.chorusLitCount;
    if (standingCount > 0) {
      next.chorusCharge = detMin(
        standingCount,
        next.chorusCharge + CHORUS_CHARGE_PER_SEC * SIM_FIXED_DT,
      );
      next.chorusLitCount = detFloor(next.chorusCharge);
    } else {
      next.chorusCharge = 0;
      next.chorusLitCount = 0;
    }

    if (next.chorusLitCount > prevLit) {
      if (next.chorusLitCount >= standingCount && standingCount >= 2) {
        pushEvent(events, 'chorus_full', 0.88);
      } else if (next.chorusLitCount === 1) {
        pushEvent(events, 'chorus_pip_1', 0.58);
      } else {
        pushEvent(events, 'chorus_pip_2', 0.72);
      }
    }
  } else {
    next.chorusCharge = 0;
    next.chorusLitCount = 0;
    if (next.flatCooldownTicks > 0) {
      next.flatCooldownTicks -= 1;
    }
  }

  // 3. Guardians maintain 360-degree autonomous perimeter orbit + auto-combat (Entry 3).
  let standingCursor = 0;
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
    if (g.pulseTicks > 0) g.pulseTicks -= 1;
    if (g.hitFlashTicks > 0) g.hitFlashTicks -= 1;

    if (g.shattered) {
      g.lit = false;
      g.chargeFraction = 0;
      continue;
    }

    if (next.chorusMode === 'chorus') {
      g.chargeFraction = detClamp(next.chorusCharge - standingCursor, 0, 1);
      g.lit = standingCursor < next.chorusLitCount;
    } else {
      g.chargeFraction = 0;
      g.lit = false;
    }
    standingCursor += 1;

    // Autonomous perimeter combat in guardian's own lane (never dogpiles cleared Hero AoE).
    const def = BAND_DEFS[next.bandId][g.slotIndex]!;
    g.autoCooldownTicks -= 1;
    if (g.autoCooldownTicks <= 0) {
      const target = pickNearestEnemy(next.enemies, g.x, g.y, def.autoRange, false);
      if (target) {
        g.autoCooldownTicks = def.autoCooldownTicks;
        const autoDmg = g.kind === 'boar' ? 2 : 1;
        fireGuardianShape(next, g, target.x, target.y, autoDmg, 1.0, 130, true, false, events);
      } else {
        g.autoCooldownTicks = 6;
      }
    }
  }

  // 4. Strike trigger (Chorus traveling crescendo OR fair flat_cooldown twin).
  const canFlatFire = next.chorusMode === 'flat_cooldown' && next.flatCooldownTicks === 0;
  const canChorusFire = next.chorusMode === 'chorus' && hero.strikeCooldownTicks === 0;
  if (p0.strike && (canChorusFire || canFlatFire)) {
    const isChorus = next.chorusMode === 'chorus';
    const litBeforeStrike = isChorus ? next.chorusLitCount : standingCount;
    const isFullChorus = isChorus && standingCount >= 2 && litBeforeStrike >= standingCount;

    hero.strikeCooldownTicks = HERO_STRIKE_COOLDOWN_TICKS;
    if (!isChorus) {
      next.flatCooldownTicks = next.flatCooldownMaxTicks;
    }
    next.totalStrikes += 1;
    next.lastStrikeTick = next.tick;
    next.lastStrikeLitCount = litBeforeStrike;

    // Hero lightweight tempo pulse (modest peel; Band drives real power).
    next.bursts.push({
      id: next.nextEntityId++,
      x: hero.x,
      y: hero.y,
      targetX: hero.x + hero.facingX * 26,
      targetY: hero.y + hero.facingY * 26,
      angle: detAtan2(hero.facingY, hero.facingX),
      halfArc: DET_PI,
      radius: HERO_STRIKE_RADIUS * 0.3,
      maxRadius: isFullChorus ? HERO_STRIKE_RADIUS * 1.24 : HERO_STRIKE_RADIUS,
      ageTicks: 0,
      maxAgeTicks: isFullChorus ? 20 : 15,
      kind: 'hero_strike',
      color: isFullChorus ? '#fff6cf' : '#f6f0e6',
      isAuto: false,
    });

    const heroStrikeRadius = isFullChorus ? HERO_STRIKE_RADIUS * 1.24 : HERO_STRIKE_RADIUS;
    const heroDmg = isFullChorus ? 2 : 1;
    for (const e of next.enemies) {
      const dist = detHypot(e.x - hero.x, e.y - hero.y);
      if (dist <= heroStrikeRadius + e.radius) {
        e.hp -= heroDmg;
        e.hitFlashTicks = 8;
        const nx = dist > 1e-4 ? (e.x - hero.x) / dist : 1;
        const ny = dist > 1e-4 ? (e.y - hero.y) / dist : 0;
        const resist = e.role === 'heavy' ? 0.35 : 1;
        e.vx += nx * 240 * resist;
        e.vy += ny * 240 * resist;
      }
      // Full-Chorus crescendo can break any winding-up Heavy threatening the Hero's reach!
      if (
        isFullChorus &&
        e.role === 'heavy' &&
        e.intent === 'windup' &&
        dist <= HEAVY_INTERRUPT_RANGE
      ) {
        interruptHeavy(next, e, events);
      }
    }

    if (isChorus) {
      if (isFullChorus) {
        pushEvent(events, 'strike_full', 1);
        addShake(next, 9, 5.5);
        next.hitStopTicks = detMax(next.hitStopTicks, 2);
      } else {
        pushEvent(events, 'strike_partial', 0.65);
      }
    } else {
      pushEvent(events, 'strike_flat', 0.7);
      addShake(next, 5, 2.8);
    }

    // Guardians unleash their shape from their own perimeter lanes!
    let firedCursor = 0;
    for (const g of next.guardians) {
      if (g.shattered) continue;
      const shouldFire = isChorus ? firedCursor < litBeforeStrike : true;
      firedCursor += 1;
      if (!shouldFire) continue;

      g.lit = false;
      g.chargeFraction = 0;
      const def = BAND_DEFS[next.bandId][g.slotIndex]!;
      const target = pickNearestEnemy(
        next.enemies,
        g.x,
        g.y,
        def.autoRange + 55,
        isFullChorus,
      );
      const tx = target ? target.x : g.x + detCos(g.baseAngle) * 105;
      const ty = target ? target.y : g.y + detSin(g.baseAngle) * 105;

      const dmg = isFullChorus ? (g.kind === 'boar' ? 5 : g.kind === 'owl' ? 2 : 4) : 2;
      const scale = isFullChorus ? 1.24 : 1.0;
      const kb = isFullChorus ? 290 : 210;
      fireGuardianShape(next, g, tx, ty, dmg, scale, kb, false, isFullChorus, events);
    }

    if (isChorus) {
      next.chorusCharge = 0;
      next.chorusLitCount = 0;
    }
  }

  // 5. Advance Thrower crimson danger rings (zero persistent floor puddles).
  const survivingHazards: HazardRingState[] = [];
  for (const h of next.hazards) {
    const age = h.ageTicks + 1;
    if (age >= h.maxAgeTicks) {
      pushEvent(events, 'ring_impact', 0.72);
      next.bursts.push({
        id: next.nextEntityId++,
        x: h.x,
        y: h.y,
        targetX: h.x,
        targetY: h.y,
        angle: 0,
        halfArc: DET_PI,
        radius: h.radius * 0.45,
        maxRadius: h.radius * 1.06,
        ageTicks: 0,
        maxAgeTicks: 14,
        kind: 'ring_impact',
        color: '#ff3b57',
        isAuto: false,
      });
      if (detHypot(hero.x - h.x, hero.y - h.y) <= h.radius + hero.radius * 0.55) {
        applyHeroCrack(next, 'thrower', events);
      }
      for (const g of next.guardians) {
        if (!g.shattered && detHypot(g.x - h.x, g.y - h.y) <= h.radius + g.radius * 0.55) {
          applyGuardianCrack(next, g, 1, events);
        }
      }
    } else {
      survivingHazards.push({ ...h, ageTicks: age });
    }
  }
  next.hazards = survivingHazards;

  // 6. Escalating edge-in waves across 3 roles.
  const maxSwarmers = elapsedSec < 15 ? 9 : elapsedSec < 38 ? 17 : 26;
  const maxThrowers = elapsedSec < 18 ? 1 : elapsedSec < 38 ? 2 : 3;
  const maxHeavies = elapsedSec < 22 ? 1 : elapsedSec < 44 ? 2 : 3;

  let swarmerCount = 0;
  let throwerCount = 0;
  let heavyCount = 0;
  for (const e of next.enemies) {
    if (e.role === 'swarmer') swarmerCount += 1;
    else if (e.role === 'thrower') throwerCount += 1;
    else heavyCount += 1;
  }

  next.swarmerSpawnTimerTicks -= 1;
  if (next.swarmerSpawnTimerTicks <= 0) {
    next.swarmerSpawnTimerTicks = elapsedSec < 15 ? 52 : elapsedSec < 35 ? 36 : 26;
    if (swarmerCount < maxSwarmers) {
      next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'swarmer', hero.x, hero.y));
    }
  }

  next.throwerSpawnTimerTicks -= 1;
  if (next.throwerSpawnTimerTicks <= 0) {
    next.throwerSpawnTimerTicks = elapsedSec < 20 ? 340 : 270;
    if (throwerCount < maxThrowers) {
      next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'thrower', hero.x, hero.y));
    }
  }

  next.heavySpawnTimerTicks -= 1;
  if (next.heavySpawnTimerTicks <= 0) {
    next.heavySpawnTimerTicks = elapsedSec < 25 ? 780 : 580;
    if (heavyCount < maxHeavies) {
      next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'heavy', hero.x, hero.y));
    }
  }

  // 7. Enemy behaviors, separation, guardian cracks & Hero crack collisions.
  const swarmerSpeed = detMin(132, 86 + elapsedSec * 0.92);
  const throwerSpeed = 60;
  const heavySpeed = 58;

  const survivingEnemies: EnemyState[] = [];
  for (let i = 0; i < next.enemies.length; i += 1) {
    const e = next.enemies[i]!;
    if (e.hp <= 0) {
      next.totalDefeated += 1;
      pushEvent(events, 'enemy_pop', e.role === 'heavy' ? 0.92 : 0.45);
      next.bursts.push({
        id: next.nextEntityId++,
        x: e.x,
        y: e.y,
        targetX: e.x,
        targetY: e.y,
        angle: 0,
        halfArc: DET_PI,
        radius: 6,
        maxRadius: e.role === 'heavy' ? 76 : e.role === 'thrower' ? 40 : 28,
        ageTicks: 0,
        maxAgeTicks: e.role === 'heavy' ? 20 : 12,
        kind: e.role === 'heavy' ? 'shard_shatter' : 'swarmer_pop',
        color: e.role === 'heavy' ? '#ffebd2' : '#d6b79f',
        isAuto: false,
      });
      continue;
    }

    const dxHero = hero.x - e.x;
    const dyHero = hero.y - e.y;
    const distHero = detHypot(dxHero, dyHero) || 1;
    const dirHeroX = dxHero / distHero;
    const dirHeroY = dyHero / distHero;

    if (e.role === 'swarmer') {
      e.facingX = dirHeroX;
      e.facingY = dirHeroY;
      e.vx = detLerp(e.vx, dirHeroX * swarmerSpeed, 0.14);
      e.vy = detLerp(e.vy, dirHeroY * swarmerSpeed, 0.14);
    } else if (e.role === 'thrower') {
      e.facingX = dirHeroX;
      e.facingY = dirHeroY;
      if (e.intent === 'windup') {
        e.vx = detLerp(e.vx, 0, 0.25);
        e.vy = detLerp(e.vy, 0, 0.25);
        e.windupTicks -= 1;
        if (e.windupTicks <= 0) {
          e.intent = 'move';
          e.actionCooldownTicks = 178;
          next.hazards.push({
            id: next.nextEntityId++,
            sourceEnemyId: e.id,
            x: e.targetX,
            y: e.targetY,
            radius: HAZARD_RADIUS,
            ageTicks: 0,
            maxAgeTicks: HAZARD_MAX_AGE_TICKS,
          });
          pushEvent(events, 'thrower_cast', 0.56);
        }
      } else {
        // Keep mid-range distance so Throwers feel clearly distinct from melee Swarmers.
        const desired = distHero < 175 ? -throwerSpeed * 0.7 : distHero > 295 ? throwerSpeed : 0;
        const strafeX = -dirHeroY * 22;
        const strafeY = dirHeroX * 22;
        e.vx = detLerp(e.vx, dirHeroX * desired + strafeX, 0.12);
        e.vy = detLerp(e.vy, dirHeroY * desired + strafeY, 0.12);
        e.actionCooldownTicks -= 1;
        if (e.actionCooldownTicks <= 0 && next.hazards.length < 4) {
          e.intent = 'windup';
          e.windupTicks = e.windupMaxTicks;
          e.targetX = detClamp(
            hero.x,
            -SIM_ARENA_HALF_WIDTH + HAZARD_RADIUS,
            SIM_ARENA_HALF_WIDTH - HAZARD_RADIUS,
          );
          e.targetY = detClamp(
            hero.y,
            -SIM_ARENA_HALF_HEIGHT + HAZARD_RADIUS,
            SIM_ARENA_HALF_HEIGHT - HAZARD_RADIUS,
          );
        }
      }
    } else {
      // Heavy juggernaut: advances toward nearest standing guardian (or Hero if none stand)
      if (e.intent === 'stagger' || e.intent === 'recover') {
        e.vx = detLerp(e.vx, 0, 0.16);
        e.vy = detLerp(e.vy, 0, 0.16);
        e.recoverTicks -= 1;
        if (e.recoverTicks <= 0) {
          e.intent = 'move';
        }
      } else if (e.intent === 'windup') {
        e.vx = detLerp(e.vx, 0, 0.35);
        e.vy = detLerp(e.vy, 0, 0.35);
        // Track target gently while winding up so shatter-swing aim line remains unmistakable.
        const lockedG = next.guardians.find(
          (g) => g.id === e.targetGuardianId && !g.shattered,
        );
        if (lockedG) {
          e.targetX = lockedG.x;
          e.targetY = lockedG.y;
        } else {
          e.targetGuardianId = null;
          e.targetX = hero.x;
          e.targetY = hero.y;
        }
        const tx = e.targetX - e.x;
        const ty = e.targetY - e.y;
        const td = detHypot(tx, ty) || 1;
        e.facingX = tx / td;
        e.facingY = ty / td;

        e.windupTicks += 1;
        if (e.windupTicks >= e.windupMaxTicks) {
          // Completed un-interrupted shatter-swing!
          pushEvent(events, 'heavy_slam', 0.96);
          addShake(next, 14, 9);
          next.bursts.push({
            id: next.nextEntityId++,
            x: e.x,
            y: e.y,
            targetX: e.targetX,
            targetY: e.targetY,
            angle: detAtan2(e.facingY, e.facingX),
            halfArc: 0.72,
            radius: 40,
            maxRadius: 175,
            ageTicks: 0,
            maxAgeTicks: 18,
            kind: 'heavy_slam',
            color: '#ff3650',
            isAuto: false,
          });
          if (lockedG) {
            applyGuardianCrack(next, lockedG, lockedG.maxCracks, events);
          } else if (detHypot(hero.x - e.x, hero.y - e.y) <= 185 + hero.radius) {
            applyHeroCrack(next, 'heavy', events);
          }
          // Splash damage if Hero stands directly in front of the shatter-swing arc.
          if (lockedG && detHypot(hero.x - e.x, hero.y - e.y) <= 170 + hero.radius) {
            const diff = detAbs(
              detNormalizeAngle(
                detAtan2(hero.y - e.y, hero.x - e.x) - detAtan2(e.facingY, e.facingX),
              ),
            );
            if (diff <= 0.72) {
              applyHeroCrack(next, 'heavy', events);
            }
          }
          e.intent = 'recover';
          e.windupTicks = 0;
          e.recoverTicks = HEAVY_RECOVER_TICKS;
          e.targetGuardianId = null;
        }
      } else {
        // Choose nearest standing guardian if one exists; otherwise pursue Hero.
        const standing = detSortBy(
          next.guardians.filter((g) => !g.shattered),
          (a, b) => detHypot(a.x - e.x, a.y - e.y) - detHypot(b.x - e.x, b.y - e.y),
          (item) => item.id,
        );
        const focusG = standing[0];
        const aimX = focusG ? focusG.x : hero.x;
        const aimY = focusG ? focusG.y : hero.y;
        const adx = aimX - e.x;
        const ady = aimY - e.y;
        const ad = detHypot(adx, ady) || 1;
        e.facingX = adx / ad;
        e.facingY = ady / ad;
        e.vx = detLerp(e.vx, e.facingX * heavySpeed, 0.1);
        e.vy = detLerp(e.vy, e.facingY * heavySpeed, 0.1);

        if (ad <= (focusG ? 168 : 155)) {
          e.intent = 'windup';
          e.windupTicks = 0;
          e.targetGuardianId = focusG ? focusG.id : null;
          e.targetX = aimX;
          e.targetY = aimY;
          pushEvent(events, 'heavy_windup', 0.84);
        }
      }
    }

    // Soft enemy separation.
    for (let j = 0; j < next.enemies.length; j += 1) {
      if (i === j) continue;
      const other = next.enemies[j]!;
      const ox = e.x - other.x;
      const oy = e.y - other.y;
      const od = detHypot(ox, oy);
      const minSep = e.radius + other.radius + 4;
      if (od > 1e-4 && od < minSep) {
        const push = (minSep - od) * (e.role === 'heavy' ? 0.06 : 0.18);
        e.x += (ox / od) * push;
        e.y += (oy / od) * push;
      }
    }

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

    // Standing guardians block & take cracks on contact.
    for (const g of next.guardians) {
      if (g.shattered) continue;
      const gx = e.x - g.x;
      const gy = e.y - g.y;
      const gd = detHypot(gx, gy);
      const minG = e.radius + g.radius;
      if (gd > 1e-4 && gd < minG) {
        const push = minG - gd;
        e.x += (gx / gd) * push;
        e.y += (gy / gd) * push;
        e.vx += (gx / gd) * 140;
        e.vy += (gy / gd) * 140;
        if (e.role !== 'heavy' && e.intent !== 'stagger') {
          applyGuardianCrack(next, g, 1, events);
        }
      }
    }

    // Hero collision -> crack Hero integrity!
    const hx = e.x - hero.x;
    const hy = e.y - hero.y;
    const hd = detHypot(hx, hy);
    const minH = e.radius + hero.radius;
    if (hd > 1e-4 && hd < minH) {
      const push = minH - hd;
      e.x += (hx / hd) * push;
      e.y += (hy / hd) * push;
      e.vx += (hx / hd) * 165;
      e.vy += (hy / hd) * 165;
      if (e.intent !== 'stagger') {
        applyHeroCrack(next, e.role, events);
      }
    }

    if (e.hitFlashTicks > 0) e.hitFlashTicks -= 1;
    survivingEnemies.push(e);
  }

  next.enemies = detSortBy(survivingEnemies, (a, b) => a.id - b.id, (item) => item.id);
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
  h = hashInt32(h, state.elapsedTicks);
  h = hashInt32(h, state.seed);
  h = hashInt32(h, state.rngState);
  h = hashString(h, state.phase);
  h = hashString(h, state.bandId);
  h = hashString(h, state.chorusMode);
  h = hashInt32(h, state.startingGuardians);
  h = hashInt32(h, state.nextEntityId);
  h = hashFloat64(h, state.chorusCharge);
  h = hashInt32(h, state.chorusLitCount);
  h = hashInt32(h, state.flatCooldownTicks);
  h = hashInt32(h, state.flatCooldownMaxTicks);
  h = hashInt32(h, state.hitStopTicks);
  h = hashInt32(h, state.screenShakeTicks);
  h = hashFloat64(h, state.screenShakeMagnitude);
  h = hashInt32(h, state.totalStrikes);
  h = hashInt32(h, state.totalDefeated);
  h = hashInt32(h, state.totalHeavyInterrupts);
  h = hashInt32(h, state.totalGuardiansShattered);
  h = hashInt32(h, state.lastStrikeTick);
  h = hashInt32(h, state.lastStrikeLitCount);
  h = hashString(h, state.lossCause ?? 'none');
  h = hashInt32(h, state.swarmerSpawnTimerTicks);
  h = hashInt32(h, state.throwerSpawnTimerTicks);
  h = hashInt32(h, state.heavySpawnTimerTicks);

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
  h = hashInt32(h, hero.invulnTicks);
  h = hashInt32(h, hero.hitFlashTicks);
  h = hashInt32(h, hero.strikeCooldownTicks);

  h = hashInt32(h, state.guardians.length);
  for (const g of state.guardians) {
    h = hashInt32(h, g.id);
    h = hashInt32(h, g.slotIndex);
    h = hashString(h, g.kind);
    h = hashString(h, g.label);
    h = hashString(h, g.glaze);
    h = hashFloat64(h, g.x);
    h = hashFloat64(h, g.y);
    h = hashFloat64(h, g.baseAngle);
    h = hashFloat64(h, g.orbitRadius);
    h = hashFloat64(h, g.radius);
    h = hashFloat64(h, g.facingX);
    h = hashFloat64(h, g.facingY);
    h = hashBool(h, g.lit);
    h = hashFloat64(h, g.chargeFraction);
    h = hashInt32(h, g.cracks);
    h = hashInt32(h, g.maxCracks);
    h = hashBool(h, g.shattered);
    h = hashInt32(h, g.reformTicksRemaining);
    h = hashInt32(h, g.reformMaxTicks);
    h = hashInt32(h, g.autoCooldownTicks);
    h = hashInt32(h, g.hitFlashTicks);
    h = hashInt32(h, g.pulseTicks);
    h = hashInt32(h, g.lastStrikeTick);
  }

  h = hashInt32(h, state.enemies.length);
  for (const e of state.enemies) {
    h = hashInt32(h, e.id);
    h = hashString(h, e.role);
    h = hashFloat64(h, e.x);
    h = hashFloat64(h, e.y);
    h = hashFloat64(h, e.vx);
    h = hashFloat64(h, e.vy);
    h = hashFloat64(h, e.radius);
    h = hashInt32(h, e.hp);
    h = hashInt32(h, e.maxHp);
    h = hashFloat64(h, e.facingX);
    h = hashFloat64(h, e.facingY);
    h = hashInt32(h, e.hitFlashTicks);
    h = hashString(h, e.intent);
    h = hashInt32(h, e.actionCooldownTicks);
    h = hashInt32(h, e.windupTicks);
    h = hashInt32(h, e.windupMaxTicks);
    h = hashInt32(h, e.recoverTicks);
    h = hashInt32(h, e.targetGuardianId ?? -1);
    h = hashFloat64(h, e.targetX);
    h = hashFloat64(h, e.targetY);
  }

  h = hashInt32(h, state.hazards.length);
  for (const hz of state.hazards) {
    h = hashInt32(h, hz.id);
    h = hashInt32(h, hz.sourceEnemyId);
    h = hashFloat64(h, hz.x);
    h = hashFloat64(h, hz.y);
    h = hashFloat64(h, hz.radius);
    h = hashInt32(h, hz.ageTicks);
    h = hashInt32(h, hz.maxAgeTicks);
  }

  h = hashInt32(h, state.bursts.length);
  for (const b of state.bursts) {
    h = hashInt32(h, b.id);
    h = hashFloat64(h, b.x);
    h = hashFloat64(h, b.y);
    h = hashFloat64(h, b.targetX);
    h = hashFloat64(h, b.targetY);
    h = hashFloat64(h, b.angle);
    h = hashFloat64(h, b.halfArc);
    h = hashFloat64(h, b.radius);
    h = hashFloat64(h, b.maxRadius);
    h = hashInt32(h, b.ageTicks);
    h = hashInt32(h, b.maxAgeTicks);
    h = hashString(h, b.kind);
    h = hashString(h, b.color);
    h = hashBool(h, b.isAuto);
  }

  h = hashInt32(h, state.tickEvents.length);
  for (const ev of state.tickEvents) {
    h = hashString(h, ev.kind);
    h = hashFloat64(h, ev.intensity);
  }

  return hashToHex(h);
}

/**
 * Project authoritative SimState onto a pure renderer-agnostic RenderState snapshot.
 */
export function getRenderState(state: SimState): RenderState {
  const standingSlots = state.guardians.filter((g) => !g.shattered).length;
  const totalSlots = detMax(1, standingSlots);
  const strikeAge = state.tick - state.lastStrikeTick;
  const recentStrikeFlash01 = strikeAge >= 0 && strikeAge < 12 ? 1 - strikeAge / 12 : 0;
  const readyFull =
    state.chorusMode === 'chorus' && standingSlots >= 2 && state.chorusLitCount >= standingSlots;
  const flatProgress01 =
    state.chorusMode === 'flat_cooldown'
      ? detClamp(1 - state.flatCooldownTicks / detMax(1, state.flatCooldownMaxTicks), 0, 1)
      : 0;

  let shakeX = 0;
  let shakeY = 0;
  if (state.screenShakeTicks > 0 && state.screenShakeMagnitude > 0) {
    const angle = state.tick * 2.37;
    const decay = detClamp(state.screenShakeTicks / 12, 0, 1);
    shakeX = detCos(angle) * state.screenShakeMagnitude * decay;
    shakeY = detSin(angle * 1.31) * state.screenShakeMagnitude * decay;
  }

  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    elapsedSec: state.elapsedTicks * SIM_FIXED_DT,
    phase: state.phase,
    bandId: state.bandId,
    chorusMode: state.chorusMode,
    arena: {
      halfWidth: SIM_ARENA_HALF_WIDTH,
      halfHeight: SIM_ARENA_HALF_HEIGHT,
    },
    shake: {
      x: shakeX,
      y: shakeY,
      intensity01: detClamp(state.screenShakeMagnitude / 10, 0, 1),
    },
    chorus: {
      mode: state.chorusMode,
      charge01:
        state.chorusMode === 'chorus'
          ? standingSlots > 0
            ? detClamp(state.chorusCharge / totalSlots, 0, 1)
            : 0
          : flatProgress01,
      litCount: state.chorusLitCount,
      totalSlots: state.guardians.length,
      standingSlots,
      readyFull,
      flatReady: state.chorusMode === 'flat_cooldown' && state.flatCooldownTicks === 0,
      flatProgress01,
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
      invuln01:
        state.hero.invulnTicks > 0 ? detClamp(state.hero.invulnTicks / HERO_INVULN_TICKS, 0, 1) : 0,
      hitFlash01: state.hero.hitFlashTicks > 0 ? detClamp(state.hero.hitFlashTicks / 18, 0, 1) : 0,
    },
    guardians: state.guardians.map((g) => ({
      id: g.id,
      slotIndex: g.slotIndex,
      kind: g.kind,
      label: g.label,
      glaze: g.glaze,
      x: g.x,
      y: g.y,
      radius: g.radius,
      facingX: g.facingX,
      facingY: g.facingY,
      lit: g.lit,
      chargeFraction: g.chargeFraction,
      cracks: g.cracks,
      maxCracks: g.maxCracks,
      shattered: g.shattered,
      reformProgress01: g.shattered
        ? detClamp(1 - g.reformTicksRemaining / detMax(1, g.reformMaxTicks), 0, 1)
        : 1,
      hitFlash01: g.hitFlashTicks > 0 ? detClamp(g.hitFlashTicks / 28, 0, 1) : 0,
      pulse01: g.pulseTicks > 0 ? detClamp(g.pulseTicks / GUARDIAN_PULSE_TICKS, 0, 1) : 0,
    })),
    enemies: state.enemies.map((e) => ({
      id: e.id,
      role: e.role,
      x: e.x,
      y: e.y,
      radius: e.radius,
      hpRatio: detClamp(e.hp / detMax(1, e.maxHp), 0, 1),
      facingX: e.facingX,
      facingY: e.facingY,
      hitFlash01: e.hitFlashTicks > 0 ? detClamp(e.hitFlashTicks / 10, 0, 1) : 0,
      intent: e.intent,
      windupProgress01:
        e.intent === 'windup'
          ? e.role === 'heavy'
            ? detClamp(e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
            : detClamp(1 - e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
          : 0,
      targetGuardianId: e.targetGuardianId,
      targetX: e.targetX,
      targetY: e.targetY,
      interruptibleNow:
        readyFull &&
        e.role === 'heavy' &&
        e.intent === 'windup' &&
        detHypot(e.x - state.hero.x, e.y - state.hero.y) <= HEAVY_INTERRUPT_RANGE,
    })),
    hazards: state.hazards.map((hz) => {
      const source = state.enemies.find((e) => e.id === hz.sourceEnemyId);
      return {
        id: hz.id,
        x: hz.x,
        y: hz.y,
        radius: hz.radius,
        progress01: detClamp(hz.ageTicks / detMax(1, hz.maxAgeTicks), 0, 1),
        sourceX: source ? source.x : null,
        sourceY: source ? source.y : null,
      };
    }),
    bursts: state.bursts.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      targetX: b.targetX,
      targetY: b.targetY,
      angle: b.angle,
      halfArc: b.halfArc,
      radius: b.radius,
      maxRadius: b.maxRadius,
      alpha01: detClamp(1 - b.ageTicks / detMax(1, b.maxAgeTicks), 0, 1),
      kind: b.kind,
      color: b.color,
      isAuto: b.isAuto,
    })),
    hud: {
      totalStrikes: state.totalStrikes,
      totalDefeated: state.totalDefeated,
      totalHeavyInterrupts: state.totalHeavyInterrupts,
      totalGuardiansShattered: state.totalGuardiansShattered,
      heroCracks: state.hero.crackCount,
      maxCracks: state.hero.maxCracks,
      lastStrikeLitCount: state.lastStrikeLitCount,
      lossCause: state.lossCause,
    },
    tickEvents: state.tickEvents.map((ev) => ({ kind: ev.kind, intensity: ev.intensity })),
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

function assertBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid serialized state: expected boolean for ${label}`);
  }
  return value;
}

const VALID_KINDS = new Set<GuardianKind>(['lion', 'crane', 'boar', 'owl']);
const VALID_GLAZES = new Set<GuardianGlaze>(['cobalt', 'celadon', 'ochre', 'plum']);
const VALID_ROLES = new Set<EnemyRole>(['swarmer', 'thrower', 'heavy']);
const VALID_INTENTS = new Set(['move', 'windup', 'recover', 'stagger']);
const VALID_LOSS = new Set<LossCause>(['swarmer', 'thrower', 'heavy']);
const VALID_BURSTS = new Set([
  'hero_strike',
  'guardian_cleave',
  'guardian_lance',
  'guardian_ram',
  'guardian_volley',
  'heavy_slam',
  'heavy_interrupt',
  'ring_impact',
  'shard_shatter',
  'swarmer_pop',
  'hero_crack',
]);
const VALID_EVENTS = new Set<SoundEventKind>([
  'chorus_pip_1',
  'chorus_pip_2',
  'chorus_full',
  'strike_partial',
  'strike_full',
  'strike_flat',
  'auto_cleave',
  'auto_lance',
  'auto_ram',
  'auto_volley',
  'enemy_pop',
  'heavy_windup',
  'heavy_interrupt',
  'heavy_slam',
  'thrower_cast',
  'ring_impact',
  'guardian_crack',
  'guardian_shatter',
  'guardian_reform',
  'hero_crack',
  'hero_shattered',
  'band_switch',
]);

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
  if (phase !== 'running' && phase !== 'paused' && phase !== 'lost') {
    throw new Error(`Invalid serialized state: unsupported phase ${String(phase)}`);
  }

  const bandId = obj['bandId'];
  if (bandId !== 'vanguard' && bandId !== 'bastion') {
    throw new Error(`Invalid serialized state: unsupported bandId ${String(bandId)}`);
  }

  const chorusMode = obj['chorusMode'];
  if (chorusMode !== 'chorus' && chorusMode !== 'flat_cooldown') {
    throw new Error(`Invalid serialized state: unsupported chorusMode ${String(chorusMode)}`);
  }

  const startingGuardians = obj['startingGuardians'];
  if (startingGuardians !== 0 && startingGuardians !== 2) {
    throw new Error(`Invalid serialized state: unsupported startingGuardians ${String(startingGuardians)}`);
  }

  const rawLoss = obj['lossCause'];
  let lossCause: LossCause | null = null;
  if (rawLoss !== null && rawLoss !== undefined) {
    if (typeof rawLoss !== 'string' || !VALID_LOSS.has(rawLoss as LossCause)) {
      throw new Error(`Invalid serialized state: invalid lossCause ${String(rawLoss)}`);
    }
    lossCause = rawLoss as LossCause;
  }

  const heroObj = assertObject(obj['hero'], 'hero');
  if (
    !Array.isArray(obj['guardians']) ||
    !Array.isArray(obj['enemies']) ||
    !Array.isArray(obj['hazards']) ||
    !Array.isArray(obj['bursts']) ||
    !Array.isArray(obj['tickEvents'])
  ) {
    throw new Error('Invalid serialized state: entity collections must be arrays');
  }

  const guardians: GuardianState[] = obj['guardians'].map((item, idx) => {
    const g = assertObject(item, `guardians[${idx}]`);
    const kind = g['kind'];
    const glaze = g['glaze'];
    if (typeof kind !== 'string' || !VALID_KINDS.has(kind as GuardianKind)) {
      throw new Error(`Invalid serialized state: bad kind ${String(kind)} at guardians[${idx}]`);
    }
    if (typeof glaze !== 'string' || !VALID_GLAZES.has(glaze as GuardianGlaze)) {
      throw new Error(`Invalid serialized state: bad glaze ${String(glaze)} at guardians[${idx}]`);
    }
    if (typeof g['label'] !== 'string') {
      throw new Error(`Invalid serialized state: bad label at guardians[${idx}]`);
    }
    return {
      id: assertInteger(g['id'], `guardians[${idx}].id`),
      slotIndex: assertInteger(g['slotIndex'], `guardians[${idx}].slotIndex`),
      kind: kind as GuardianKind,
      label: g['label'],
      glaze: glaze as GuardianGlaze,
      x: assertFiniteNumber(g['x'], `guardians[${idx}].x`),
      y: assertFiniteNumber(g['y'], `guardians[${idx}].y`),
      baseAngle: assertFiniteNumber(g['baseAngle'], `guardians[${idx}].baseAngle`),
      orbitRadius: assertFiniteNumber(g['orbitRadius'], `guardians[${idx}].orbitRadius`),
      radius: assertFiniteNumber(g['radius'], `guardians[${idx}].radius`),
      facingX: assertFiniteNumber(g['facingX'], `guardians[${idx}].facingX`),
      facingY: assertFiniteNumber(g['facingY'], `guardians[${idx}].facingY`),
      lit: assertBoolean(g['lit'], `guardians[${idx}].lit`),
      chargeFraction: assertFiniteNumber(g['chargeFraction'], `guardians[${idx}].chargeFraction`),
      cracks: assertInteger(g['cracks'], `guardians[${idx}].cracks`),
      maxCracks: assertInteger(g['maxCracks'], `guardians[${idx}].maxCracks`),
      shattered: assertBoolean(g['shattered'], `guardians[${idx}].shattered`),
      reformTicksRemaining: assertInteger(g['reformTicksRemaining'], `guardians[${idx}].reformTicksRemaining`),
      reformMaxTicks: assertInteger(g['reformMaxTicks'], `guardians[${idx}].reformMaxTicks`),
      autoCooldownTicks: assertInteger(g['autoCooldownTicks'], `guardians[${idx}].autoCooldownTicks`),
      hitFlashTicks: assertInteger(g['hitFlashTicks'], `guardians[${idx}].hitFlashTicks`),
      pulseTicks: assertInteger(g['pulseTicks'], `guardians[${idx}].pulseTicks`),
      lastStrikeTick: assertInteger(g['lastStrikeTick'], `guardians[${idx}].lastStrikeTick`),
    };
  });

  const enemies: EnemyState[] = obj['enemies'].map((item, idx) => {
    const e = assertObject(item, `enemies[${idx}]`);
    const role = e['role'];
    const intent = e['intent'];
    if (typeof role !== 'string' || !VALID_ROLES.has(role as EnemyRole)) {
      throw new Error(`Invalid serialized state: bad role ${String(role)} at enemies[${idx}]`);
    }
    if (typeof intent !== 'string' || !VALID_INTENTS.has(intent)) {
      throw new Error(`Invalid serialized state: bad intent ${String(intent)} at enemies[${idx}]`);
    }
    const rawTarget = e['targetGuardianId'];
    const targetGuardianId =
      rawTarget === null || rawTarget === undefined
        ? null
        : assertInteger(rawTarget, `enemies[${idx}].targetGuardianId`);
    return {
      id: assertInteger(e['id'], `enemies[${idx}].id`),
      role: role as EnemyRole,
      x: assertFiniteNumber(e['x'], `enemies[${idx}].x`),
      y: assertFiniteNumber(e['y'], `enemies[${idx}].y`),
      vx: assertFiniteNumber(e['vx'], `enemies[${idx}].vx`),
      vy: assertFiniteNumber(e['vy'], `enemies[${idx}].vy`),
      radius: assertFiniteNumber(e['radius'], `enemies[${idx}].radius`),
      hp: assertInteger(e['hp'], `enemies[${idx}].hp`),
      maxHp: assertInteger(e['maxHp'], `enemies[${idx}].maxHp`),
      facingX: assertFiniteNumber(e['facingX'], `enemies[${idx}].facingX`),
      facingY: assertFiniteNumber(e['facingY'], `enemies[${idx}].facingY`),
      hitFlashTicks: assertInteger(e['hitFlashTicks'], `enemies[${idx}].hitFlashTicks`),
      intent: intent as EnemyState['intent'],
      actionCooldownTicks: assertInteger(e['actionCooldownTicks'], `enemies[${idx}].actionCooldownTicks`),
      windupTicks: assertInteger(e['windupTicks'], `enemies[${idx}].windupTicks`),
      windupMaxTicks: assertInteger(e['windupMaxTicks'], `enemies[${idx}].windupMaxTicks`),
      recoverTicks: assertInteger(e['recoverTicks'], `enemies[${idx}].recoverTicks`),
      targetGuardianId,
      targetX: assertFiniteNumber(e['targetX'], `enemies[${idx}].targetX`),
      targetY: assertFiniteNumber(e['targetY'], `enemies[${idx}].targetY`),
    };
  });

  const hazards: HazardRingState[] = obj['hazards'].map((item, idx) => {
    const hz = assertObject(item, `hazards[${idx}]`);
    return {
      id: assertInteger(hz['id'], `hazards[${idx}].id`),
      sourceEnemyId: assertInteger(hz['sourceEnemyId'], `hazards[${idx}].sourceEnemyId`),
      x: assertFiniteNumber(hz['x'], `hazards[${idx}].x`),
      y: assertFiniteNumber(hz['y'], `hazards[${idx}].y`),
      radius: assertFiniteNumber(hz['radius'], `hazards[${idx}].radius`),
      ageTicks: assertInteger(hz['ageTicks'], `hazards[${idx}].ageTicks`),
      maxAgeTicks: assertInteger(hz['maxAgeTicks'], `hazards[${idx}].maxAgeTicks`),
    };
  });

  const bursts: BurstEffectState[] = obj['bursts'].map((item, idx) => {
    const b = assertObject(item, `bursts[${idx}]`);
    const kind = b['kind'];
    if (typeof kind !== 'string' || !VALID_BURSTS.has(kind)) {
      throw new Error(`Invalid serialized state: bad kind ${String(kind)} at bursts[${idx}]`);
    }
    if (typeof b['color'] !== 'string') {
      throw new Error(`Invalid serialized state: bad color at bursts[${idx}]`);
    }
    return {
      id: assertInteger(b['id'], `bursts[${idx}].id`),
      x: assertFiniteNumber(b['x'], `bursts[${idx}].x`),
      y: assertFiniteNumber(b['y'], `bursts[${idx}].y`),
      targetX: assertFiniteNumber(b['targetX'], `bursts[${idx}].targetX`),
      targetY: assertFiniteNumber(b['targetY'], `bursts[${idx}].targetY`),
      angle: assertFiniteNumber(b['angle'], `bursts[${idx}].angle`),
      halfArc: assertFiniteNumber(b['halfArc'], `bursts[${idx}].halfArc`),
      radius: assertFiniteNumber(b['radius'], `bursts[${idx}].radius`),
      maxRadius: assertFiniteNumber(b['maxRadius'], `bursts[${idx}].maxRadius`),
      ageTicks: assertInteger(b['ageTicks'], `bursts[${idx}].ageTicks`),
      maxAgeTicks: assertInteger(b['maxAgeTicks'], `bursts[${idx}].maxAgeTicks`),
      kind: kind as BurstEffectState['kind'],
      color: b['color'],
      isAuto: assertBoolean(b['isAuto'], `bursts[${idx}].isAuto`),
    };
  });

  const tickEvents: SoundEvent[] = obj['tickEvents'].map((item, idx) => {
    const ev = assertObject(item, `tickEvents[${idx}]`);
    const kind = ev['kind'];
    if (typeof kind !== 'string' || !VALID_EVENTS.has(kind as SoundEventKind)) {
      throw new Error(`Invalid serialized state: bad event kind ${String(kind)} at tickEvents[${idx}]`);
    }
    return {
      kind: kind as SoundEventKind,
      intensity: assertFiniteNumber(ev['intensity'], `tickEvents[${idx}].intensity`),
    };
  });

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: assertInteger(obj['tick'], 'tick'),
    elapsedTicks: assertInteger(obj['elapsedTicks'], 'elapsedTicks'),
    seed: assertInteger(obj['seed'], 'seed') >>> 0,
    rngState: assertInteger(obj['rngState'], 'rngState') >>> 0,
    phase,
    bandId,
    chorusMode,
    startingGuardians,
    nextEntityId: assertInteger(obj['nextEntityId'], 'nextEntityId'),
    chorusCharge: assertFiniteNumber(obj['chorusCharge'], 'chorusCharge'),
    chorusLitCount: assertInteger(obj['chorusLitCount'], 'chorusLitCount'),
    flatCooldownTicks: assertInteger(obj['flatCooldownTicks'], 'flatCooldownTicks'),
    flatCooldownMaxTicks: assertInteger(obj['flatCooldownMaxTicks'], 'flatCooldownMaxTicks'),
    hitStopTicks: assertInteger(obj['hitStopTicks'], 'hitStopTicks'),
    screenShakeTicks: assertInteger(obj['screenShakeTicks'], 'screenShakeTicks'),
    screenShakeMagnitude: assertFiniteNumber(obj['screenShakeMagnitude'], 'screenShakeMagnitude'),
    totalStrikes: assertInteger(obj['totalStrikes'], 'totalStrikes'),
    totalDefeated: assertInteger(obj['totalDefeated'], 'totalDefeated'),
    totalHeavyInterrupts: assertInteger(obj['totalHeavyInterrupts'], 'totalHeavyInterrupts'),
    totalGuardiansShattered: assertInteger(obj['totalGuardiansShattered'], 'totalGuardiansShattered'),
    lastStrikeTick: assertInteger(obj['lastStrikeTick'], 'lastStrikeTick'),
    lastStrikeLitCount: assertInteger(obj['lastStrikeLitCount'], 'lastStrikeLitCount'),
    lossCause,
    swarmerSpawnTimerTicks: assertInteger(obj['swarmerSpawnTimerTicks'], 'swarmerSpawnTimerTicks'),
    throwerSpawnTimerTicks: assertInteger(obj['throwerSpawnTimerTicks'], 'throwerSpawnTimerTicks'),
    heavySpawnTimerTicks: assertInteger(obj['heavySpawnTimerTicks'], 'heavySpawnTimerTicks'),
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
      invulnTicks: assertInteger(heroObj['invulnTicks'], 'hero.invulnTicks'),
      hitFlashTicks: assertInteger(heroObj['hitFlashTicks'], 'hero.hitFlashTicks'),
      strikeCooldownTicks: assertInteger(heroObj['strikeCooldownTicks'], 'hero.strikeCooldownTicks'),
    },
    guardians,
    enemies,
    hazards,
    bursts,
    tickEvents,
  };
}

/**
 * Record a complete ReplayLog with checkpoints and final digest from a seed + inputs.
 */
export function createReplayLog(
  seed: number,
  inputs: readonly SimInputFrame[],
  checkpointInterval = 30,
  options?: SimInitOptions,
): ReplayLog {
  const normalizedSeed = normalizeSeed(seed);
  const normalizedOpts = normalizeOptions(options);
  const normalizedInputs = inputs.map((frame) => normalizeInputFrame(frame));
  let state = createInitialState(normalizedSeed, normalizedOpts);
  const checkpoints: ReplayCheckpoint[] = [];

  for (let i = 0; i < normalizedInputs.length; i += 1) {
    state = stepSim(state, normalizedInputs[i]!);
    if (checkpointInterval > 0 && (i + 1) % checkpointInterval === 0) {
      checkpoints.push({
        tick: i + 1,
        stateHash: computeStateHash(state),
      });
    }
  }

  return {
    formatVersion: 1,
    protocolHash: SIM_PROTOCOL_HASH,
    seed: normalizedSeed,
    tickRate: SIM_TICK_RATE,
    options: normalizedOpts,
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
  const opts = normalizeOptions(replay?.options);
  const fallbackState = createInitialState(
    replay && typeof replay.seed === 'number' ? replay.seed : 0,
    opts,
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

  let state = createInitialState(replay.seed, opts);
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
