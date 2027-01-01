import {
  ARENA_KILNS,
  ARENA_PILLARS,
  BAND_STARTERS,
  ECONOMY_RULES,
  GUARDIAN_CATALOG,
  GUARDIAN_ORDER,
  PAYLOAD_ORDER,
  computeKilnStipend,
  getXpThresholdForLevel,
} from './catalog.js';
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
  DraftCommand,
  DraftTargetRef,
  DropKind,
  DropState,
  EconomyMode,
  EnemyRole,
  EnemyState,
  GuardianGlaze,
  GuardianKind,
  GuardianState,
  HazardRingState,
  KilnState,
  LossCause,
  NormalizedSimOptions,
  PayloadId,
  PillarState,
  PlayerSlotInput,
  RenderState,
  ReplayCheckpoint,
  ReplayLog,
  ReplayRunResult,
  SideboardSlot,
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
const HERO_INVULN_TICKS = 52;
const HERO_PICKUP_RADIUS = 56;
const HERO_COLLECT_RADIUS = 24;

const GUARDIAN_RADIUS = 16;
const GUARDIAN_ORBIT_RADIUS = 68;
const GUARDIAN_REFORM_TICKS = 660;
const GUARDIAN_PULSE_TICKS = 18;
const GUARDIAN_ORBIT_RAD_PER_SEC = 0.5;

const CHORUS_CHARGE_BASE_PER_SEC = 0.69;
const FLAT_COOLDOWN_MAX_TICKS = 117;

const SWARMER_RADIUS = 12;
const THROWER_RADIUS = 15;
const HEAVY_RADIUS = 25;
const BOSS_RADIUS = 40;

const HAZARD_MAX_AGE_TICKS = 72;
const HAZARD_RADIUS = 64;
const BOSS_HAZARD_RADIUS = 86;

const HEAVY_WINDUP_TICKS = 144;
const HEAVY_RECOVER_TICKS = 78;
const HEAVY_STAGGER_TICKS = 108;
const HEAVY_INTERRUPT_RANGE = 290;

const BOSS_WINDUP_TICKS = 132;
const BOSS_RECOVER_TICKS = 72;
const BOSS_MAX_HP = 110;

const KILN_DWELL_TICKS = 27; // 0.45s intentional stand-in trigger
const KILN_INTERACT_RADIUS = 64;
const PILLAR_TRIGGER_RANGE = 140;
const PILLAR_ECHO_RADIUS = 155;
const PILLAR_COOLDOWN_TICKS = 150; // 2.5s rhythmic echo

const VALID_KINDS = new Set<GuardianKind>(GUARDIAN_ORDER);
const VALID_GLAZES = new Set<GuardianGlaze>(['cobalt', 'celadon', 'ochre', 'plum', 'indigo', 'jade']);
const VALID_PAYLOADS = new Set<PayloadId>(PAYLOAD_ORDER);
const VALID_ROLES = new Set<EnemyRole>(['swarmer', 'thrower', 'heavy', 'boss']);
const VALID_INTENTS = new Set(['move', 'windup', 'recover', 'stagger']);
const VALID_LOSS = new Set<LossCause>(['swarmer', 'thrower', 'heavy', 'boss']);
const VALID_DROPS = new Set<DropKind>(['xp', 'gold', 'shard']);
const VALID_BURSTS = new Set([
  'hero_strike',
  'guardian_cleave',
  'guardian_lance',
  'guardian_ram',
  'guardian_volley',
  'guardian_boomerang',
  'guardian_pulse',
  'pillar_echo',
  'kiln_bell',
  'gild_fuse',
  'combo_flash_kiln',
  'combo_steam',
  'combo_brittle',
  'seed_pop',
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
  'auto_boomerang',
  'auto_pulse',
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
  'pickup_xp',
  'pickup_gold',
  'pickup_shard',
  'level_up',
  'kiln_ready',
  'kiln_open',
  'kiln_roll',
  'kiln_lock',
  'shard_reroll',
  'piece_buy',
  'guardian_sell',
  'guardian_gild_fuse',
  'pillar_echo',
  'combo_flash_kiln',
  'combo_steam',
  'combo_brittle',
  'seed_pop',
  'boss_arrive',
  'boss_break',
  'victory',
]);

function normalizeOptions(opts?: SimInitOptions): NormalizedSimOptions {
  const bandId: BandId = opts?.bandId === 'bastion' ? 'bastion' : 'vanguard';
  const chorusMode: ChorusMode = opts?.chorusMode === 'flat_cooldown' ? 'flat_cooldown' : 'chorus';
  const economyMode: EconomyMode =
    opts?.economyMode === 'kiln_tier' ? 'kiln_tier' : 'surge_interest';
  const startingGuardians: 0 | 2 = opts?.startingGuardians === 0 ? 0 : 2;
  const rawArrival = opts?.bossArrivalSec;
  const bossArrivalSec =
    typeof rawArrival === 'number' && Number.isFinite(rawArrival) && rawArrival >= 20 && rawArrival <= 1200
      ? detRoundInt(rawArrival)
      : ECONOMY_RULES.defaultBossArrivalSec;
  return { bandId, chorusMode, economyMode, startingGuardians, bossArrivalSec };
}

function detRoundInt(v: number): number {
  return detFloor(v + 0.5);
}

export function createIdlePlayerInput(): PlayerSlotInput {
  return {
    moveX: 0,
    moveY: 0,
    strike: false,
    togglePause: false,
    restart: false,
    bandSelect: 0,
    interact: false,
    draftCmd: null,
  };
}

export function createIdleInputFrame(): SimInputFrame {
  return {
    players: [createIdlePlayerInput()],
  };
}

function sanitizeDraftTarget(raw: unknown): DraftTargetRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (t['kind'] === 'hero') return { kind: 'hero' };
  if (t['kind'] === 'guardian' && typeof t['slotIndex'] === 'number' && Number.isInteger(t['slotIndex'])) {
    return { kind: 'guardian', slotIndex: t['slotIndex'] };
  }
  if (
    t['kind'] === 'sideboard' &&
    typeof t['sideboardIndex'] === 'number' &&
    Number.isInteger(t['sideboardIndex'])
  ) {
    return { kind: 'sideboard', sideboardIndex: t['sideboardIndex'] };
  }
  return null;
}

function sanitizeDraftCmd(raw: unknown): DraftCommand | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const type = c['type'];
  if (type === 'kiln_roll') return { type: 'kiln_roll' };
  if (type === 'kiln_toggle_lock') return { type: 'kiln_toggle_lock' };
  if (type === 'kiln_close') return { type: 'kiln_close' };
  if (
    type === 'kiln_sell_guardian' &&
    (c['source'] === 'active' || c['source'] === 'sideboard') &&
    typeof c['index'] === 'number' &&
    Number.isInteger(c['index'])
  ) {
    return { type: 'kiln_sell_guardian', source: c['source'], index: c['index'] };
  }
  if (type === 'shard_reroll' && typeof c['cardIndex'] === 'number' && Number.isInteger(c['cardIndex'])) {
    return { type: 'shard_reroll', cardIndex: c['cardIndex'] };
  }
  if (type === 'level_pick' && typeof c['cardIndex'] === 'number' && Number.isInteger(c['cardIndex'])) {
    const target = sanitizeDraftTarget(c['target']);
    if (!target) return null;
    const cmd: DraftCommand = { type: 'level_pick', cardIndex: c['cardIndex'], target };
    if (typeof c['replacePayloadIndex'] === 'number' && Number.isInteger(c['replacePayloadIndex'])) {
      cmd.replacePayloadIndex = c['replacePayloadIndex'];
    }
    return cmd;
  }
  if (type === 'kiln_buy' && typeof c['cardIndex'] === 'number' && Number.isInteger(c['cardIndex'])) {
    const cmd: DraftCommand = { type: 'kiln_buy', cardIndex: c['cardIndex'] };
    if (typeof c['replaceSlotIndex'] === 'number' && Number.isInteger(c['replaceSlotIndex'])) {
      cmd.replaceSlotIndex = c['replaceSlotIndex'];
    }
    if (typeof c['toSideboard'] === 'boolean') {
      cmd.toSideboard = c['toSideboard'];
    }
    return cmd;
  }
  if (
    type === 'line_swap' &&
    typeof c['indexA'] === 'number' &&
    Number.isInteger(c['indexA']) &&
    typeof c['indexB'] === 'number' &&
    Number.isInteger(c['indexB'])
  ) {
    return { type: 'line_swap', indexA: c['indexA'], indexB: c['indexB'] };
  }
  if (
    type === 'sideboard_swap_guardian' &&
    typeof c['sideboardIndex'] === 'number' &&
    Number.isInteger(c['sideboardIndex']) &&
    typeof c['activeSlotIndex'] === 'number' &&
    Number.isInteger(c['activeSlotIndex'])
  ) {
    return {
      type: 'sideboard_swap_guardian',
      sideboardIndex: c['sideboardIndex'],
      activeSlotIndex: c['activeSlotIndex'],
    };
  }
  if (
    type === 'sideboard_mount_payload' &&
    typeof c['sideboardIndex'] === 'number' &&
    Number.isInteger(c['sideboardIndex'])
  ) {
    const target = sanitizeDraftTarget(c['target']);
    if (!target) return null;
    const cmd: DraftCommand = {
      type: 'sideboard_mount_payload',
      sideboardIndex: c['sideboardIndex'],
      target,
    };
    if (typeof c['replacePayloadIndex'] === 'number' && Number.isInteger(c['replacePayloadIndex'])) {
      cmd.replacePayloadIndex = c['replacePayloadIndex'];
    }
    return cmd;
  }
  return null;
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
    interact: Boolean(input.interact),
    draftCmd: sanitizeDraftCmd(input.draftCmd),
  };
}

export function normalizeInputFrame(frame: SimInputFrame | undefined): SimInputFrame {
  const first = frame && Array.isArray(frame.players) ? frame.players[0] : undefined;
  return {
    players: [normalizePlayerInput(first)],
  };
}

function pushEvent(events: SoundEvent[], kind: SoundEventKind, intensity = 0.8): void {
  if (events.length >= 20) return;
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
    role === 'boss'
      ? BOSS_RADIUS
      : role === 'heavy'
        ? HEAVY_RADIUS
        : role === 'thrower'
          ? THROWER_RADIUS
          : SWARMER_RADIUS;
  const maxHp = role === 'boss' ? BOSS_MAX_HP : role === 'heavy' ? 16 : role === 'thrower' ? 4 : 2;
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
    actionCooldownTicks: role === 'thrower' ? 96 : role === 'boss' ? 90 : 0,
    windupTicks: 0,
    windupMaxTicks:
      role === 'boss' ? BOSS_WINDUP_TICKS : role === 'heavy' ? HEAVY_WINDUP_TICKS : role === 'thrower' ? 30 : 0,
    recoverTicks: 0,
    targetGuardianId: null,
    targetX: heroX,
    targetY: heroY,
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

function createGuardianEntity(
  id: number,
  slotIndex: number,
  kind: GuardianKind,
  heroX: number,
  heroY: number,
  baseAngle: number,
  pieces = 1,
  payloads: PayloadId[] = [],
): GuardianState {
  const def = GUARDIAN_CATALOG[kind];
  const clampedPieces = detClamp(pieces, 1, 3);
  const gilded = clampedPieces >= 3;
  const maxPayloadSlots = clampedPieces >= 2 ? 2 : 1;
  const maxCracks = def.maxCracks + (clampedPieces >= 3 ? 2 : clampedPieces === 2 ? 1 : 0);
  return {
    id,
    slotIndex,
    kind,
    label: def.label,
    glaze: def.glaze,
    pieces: clampedPieces,
    gilded,
    maxPayloadSlots,
    payloads: [...payloads],
    x: heroX + detCos(baseAngle) * GUARDIAN_ORBIT_RADIUS,
    y: heroY + detSin(baseAngle) * GUARDIAN_ORBIT_RADIUS,
    baseAngle,
    orbitRadius: GUARDIAN_ORBIT_RADIUS,
    radius: GUARDIAN_RADIUS,
    facingX: detCos(baseAngle),
    facingY: detSin(baseAngle),
    lit: false,
    chargeFraction: 0,
    cracks: 0,
    maxCracks,
    shattered: false,
    reformTicksRemaining: 0,
    reformMaxTicks: GUARDIAN_REFORM_TICKS,
    autoCooldownTicks: 24 + slotIndex * 18,
    hitFlashTicks: 0,
    pulseTicks: 0,
    lastStrikeTick: -100,
  };
}

function rebalanceGuardianSlots(guardians: GuardianState[], anchorAngle?: number): void {
  const count = guardians.length;
  if (count === 0) return;
  const start = anchorAngle ?? (guardians[0]?.baseAngle ?? -DET_PI * 0.25);
  for (let i = 0; i < count; i += 1) {
    const g = guardians[i]!;
    g.slotIndex = i;
    g.baseAngle = detNormalizeAngle(start + (i / count) * DET_TWO_PI);
  }
}

function createInitialStateInternal(seedInput: number, opts: NormalizedSimOptions): SimState {
  const seed = normalizeSeed(seedInput);
  const rng = createRng(seed);
  const heroX = 0;
  const heroY = 0;
  let nextEntityId = 40;

  const enemies: EnemyState[] = [];
  // 3 cohesive outer-edge swarmer packs (10 total) + 1 ranged thrower: alive Minute 1, center sightlines clean!
  const openingPacks: Array<[number, number]> = [
    [-430, -185], [-400, -155], [-455, -135],
    [420, -165], [448, -125], [392, -138], [435, -80],
    [-255, 228], [215, 238], [255, 212],
  ];
  for (const [rx, ry] of openingPacks) {
    enemies.push(spawnEnemy(rng, nextEntityId++, 'swarmer', heroX, heroY, { x: rx, y: ry }));
  }
  enemies.push(
    spawnEnemy(rng, nextEntityId++, 'thrower', heroX, heroY, {
      x: -SIM_ARENA_HALF_WIDTH + 72,
      y: -SIM_ARENA_HALF_HEIGHT + 68,
    }),
  );

  const guardians: GuardianState[] = [];
  if (opts.startingGuardians === 2) {
    const starter = BAND_STARTERS[opts.bandId];
    guardians.push(createGuardianEntity(2, 0, starter[0], heroX, heroY, -DET_PI * 0.25));
    guardians.push(createGuardianEntity(3, 1, starter[1], heroX, heroY, DET_PI * 0.75));
    if (opts.chorusMode === 'chorus') {
      for (const g of guardians) {
        g.lit = true;
        g.chargeFraction = 1;
      }
    }
  }
  const initialLit = opts.chorusMode === 'chorus' ? guardians.length : 0;
  const bossPreHeatSec = detMax(10, opts.bossArrivalSec - 20);

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: 0,
    elapsedTicks: 0,
    seed,
    rngState: rng.state,
    phase: 'running',
    bandId: opts.bandId,
    chorusMode: opts.chorusMode,
    economyMode: opts.economyMode,
    startingGuardians: opts.startingGuardians,
    bossPreHeatSec,
    bossArrivalSec: opts.bossArrivalSec,
    bossPreHeatTriggered: false,
    bossSpawned: false,
    bossDefeated: false,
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
    totalGildFused: 0,
    totalPivots: 0,
    totalShardsSpent: 0,
    totalCrisisKilns: 0,
    totalCombos: 0,
    totalPillarEchoes: 0,
    lastStrikeTick: -100,
    lastStrikeLitCount: 0,
    lossCause: null,
    swarmerSpawnTimerTicks: 72,
    throwerSpawnTimerTicks: 320,
    heavySpawnTimerTicks: 220,
    level: 1,
    xp: 0,
    nextLevelXp: getXpThresholdForLevel(1),
    pendingLevelUps: 0,
    gold: ECONOMY_RULES.startingGold,
    shards: 0,
    kilnTier: 0,
    kilnHeat01: 0,
    kilnHot: false,
    kilnLocked: false,
    kilnSavedCards: null,
    kilnCrisisContributed: false,
    kilnBreatherTicks: 0,
    pendingLevelUp: null,
    pendingKiln: null,
    sideboard: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'empty' }],
    kilns: ARENA_KILNS.map((k) => ({ id: k.id, x: k.x, y: k.y, radius: k.radius, dwellTicks: 0 })),
    pillars: ARENA_PILLARS.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      radius: p.radius,
      cooldownTicks: 0,
      pulseTicks: 0,
    })),
    drops: [],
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
      payloads: [],
    },
    guardians,
    enemies,
    hazards: [],
    bursts: [],
    tickEvents: [],
  };
}

export function createInitialState(seedInput: number, options?: SimInitOptions): SimState {
  return createInitialStateInternal(seedInput, normalizeOptions(options));
}

function cloneSideboardSlot(slot: SideboardSlot): SideboardSlot {
  if (slot.kind === 'empty') return { kind: 'empty' };
  if (slot.kind === 'payload') return { kind: 'payload', payloadId: slot.payloadId };
  return {
    kind: 'guardian',
    guardian: {
      kind: slot.guardian.kind,
      pieces: slot.guardian.pieces,
      gilded: slot.guardian.gilded,
      payloads: [...slot.guardian.payloads],
    },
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
    economyMode: state.economyMode,
    startingGuardians: state.startingGuardians,
    bossPreHeatSec: state.bossPreHeatSec,
    bossArrivalSec: state.bossArrivalSec,
    bossPreHeatTriggered: state.bossPreHeatTriggered,
    bossSpawned: state.bossSpawned,
    bossDefeated: state.bossDefeated,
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
    totalGildFused: state.totalGildFused,
    totalPivots: state.totalPivots,
    totalShardsSpent: state.totalShardsSpent,
    totalCrisisKilns: state.totalCrisisKilns,
    totalCombos: state.totalCombos,
    totalPillarEchoes: state.totalPillarEchoes,
    lastStrikeTick: state.lastStrikeTick,
    lastStrikeLitCount: state.lastStrikeLitCount,
    lossCause: state.lossCause,
    swarmerSpawnTimerTicks: state.swarmerSpawnTimerTicks,
    throwerSpawnTimerTicks: state.throwerSpawnTimerTicks,
    heavySpawnTimerTicks: state.heavySpawnTimerTicks,
    level: state.level,
    xp: state.xp,
    nextLevelXp: state.nextLevelXp,
    pendingLevelUps: state.pendingLevelUps,
    gold: state.gold,
    shards: state.shards,
    kilnTier: state.kilnTier,
    kilnHeat01: state.kilnHeat01,
    kilnHot: state.kilnHot,
    kilnLocked: state.kilnLocked,
    kilnSavedCards: state.kilnSavedCards ? [...state.kilnSavedCards] : null,
    kilnCrisisContributed: state.kilnCrisisContributed,
    kilnBreatherTicks: state.kilnBreatherTicks,
    pendingLevelUp: state.pendingLevelUp
      ? { level: state.pendingLevelUp.level, cards: [...state.pendingLevelUp.cards] }
      : null,
    pendingKiln: state.pendingKiln
      ? {
          tier: state.pendingKiln.tier,
          cards: [...state.pendingKiln.cards],
          locked: state.pendingKiln.locked,
          stipendBase: state.pendingKiln.stipendBase,
          interestBonus: state.pendingKiln.interestBonus,
          kilnId: state.pendingKiln.kilnId,
        }
      : null,
    sideboard: state.sideboard.map(cloneSideboardSlot),
    kilns: state.kilns.map((k) => ({ ...k })),
    pillars: state.pillars.map((p) => ({ ...p })),
    drops: state.drops.map((d) => ({ ...d })),
    hero: { ...state.hero, payloads: [...state.hero.payloads] },
    guardians: state.guardians.map((g) => ({ ...g, payloads: [...g.payloads] })),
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

function addKilnHeat(state: SimState, delta: number, fromCrisis: boolean, events: SoundEvent[]): void {
  if (state.kilnHot || state.phase === 'lost' || state.phase === 'victory') return;
  state.kilnHeat01 = detClamp(state.kilnHeat01 + delta, 0, 1);
  if (fromCrisis && delta > 0) {
    state.kilnCrisisContributed = true;
  }
  if (state.kilnHeat01 >= 1) {
    state.kilnHot = true;
    pushEvent(events, 'kiln_ready', 0.92);
    if (state.kilnCrisisContributed) {
      state.totalCrisisKilns += 1;
    }
  }
}

function spawnDrop(
  state: SimState,
  kind: DropKind,
  x: number,
  y: number,
  amount: number,
  offsetAngle = 0,
): void {
  if (state.drops.length >= 64) {
    // Merge oldest same-kind XP/Gold so arena tokens stay crisp without cap-loss.
    const existing = state.drops.find((d) => d.kind === kind && detHypot(d.x - x, d.y - y) < 80);
    if (existing) {
      existing.amount += amount;
      return;
    }
    if (kind === 'xp' || kind === 'gold') return;
  }
  const ox = detCos(offsetAngle) * (kind === 'shard' ? 18 : 10);
  const oy = detSin(offsetAngle) * (kind === 'shard' ? 18 : 10);
  state.drops.push({
    id: state.nextEntityId++,
    kind,
    x: detClamp(x + ox, -SIM_ARENA_HALF_WIDTH + 28, SIM_ARENA_HALF_WIDTH - 28),
    y: detClamp(y + oy, -SIM_ARENA_HALF_HEIGHT + 28, SIM_ARENA_HALF_HEIGHT - 28),
    amount,
    ageTicks: 0,
  });
}

function dealDistinctPayloads(rng: { state: number }, count: number, exclude: PayloadId[] = []): PayloadId[] {
  const pool = PAYLOAD_ORDER.filter((p) => !exclude.includes(p));
  const out: PayloadId[] = [];
  const available = [...pool];
  while (out.length < count && available.length > 0) {
    const idx = detFloor(nextRngFloat(rng) * available.length) % available.length;
    out.push(available[idx]!);
    available.splice(idx, 1);
  }
  return out;
}

function getGildedKindsSet(state: SimState): Set<GuardianKind> {
  const maxed = new Set<GuardianKind>();
  for (const g of state.guardians) {
    if (g.gilded || g.pieces >= 3) maxed.add(g.kind);
  }
  for (const s of state.sideboard) {
    if (s.kind === 'guardian' && (s.guardian.gilded || s.guardian.pieces >= 3)) {
      maxed.add(s.guardian.kind);
    }
  }
  return maxed;
}

function dealGuardianCards(rng: { state: number }, state: SimState, count: number, exclude: GuardianKind[] = []): GuardianKind[] {
  const maxed = getGildedKindsSet(state);
  const eligible = GUARDIAN_ORDER.filter((k) => !maxed.has(k) && !exclude.includes(k));
  const fallback = GUARDIAN_ORDER.filter((k) => !maxed.has(k));
  const pool = eligible.length > 0 ? eligible : fallback.length > 0 ? fallback : [...GUARDIAN_ORDER];
  const out: GuardianKind[] = [];
  const counts = new Map<GuardianKind, number>();
  for (let i = 0; i < count; i += 1) {
    // Allow natural repeats (max 2 per kind) so trays stay varied while rerolls & Shards matter!
    const eligibleSlot = pool.filter((k) => (counts.get(k) ?? 0) < 2);
    const from = eligibleSlot.length > 0 ? eligibleSlot : pool;
    const idx = detFloor(nextRngFloat(rng) * from.length) % from.length;
    const picked = from[idx]!;
    out.push(picked);
    counts.set(picked, (counts.get(picked) ?? 0) + 1);
  }
  return out;
}

function openNextLevelUp(state: SimState, rng: { state: number }, events: SoundEvent[]): void {
  if (state.pendingLevelUps <= 0 || state.phase !== 'running') return;
  state.pendingLevelUps -= 1;
  state.phase = 'level_up';
  state.pendingLevelUp = {
    level: state.level,
    cards: dealDistinctPayloads(rng, 5),
  };
  pushEvent(events, 'level_up', 0.92);
}

function triggerKilnOpen(state: SimState, kilnId: number, rng: { state: number }, events: SoundEvent[]): void {
  const kiln = state.kilns.find((k) => k.id === kilnId) ?? state.kilns[0];
  const kx = kiln ? kiln.x : state.hero.x;
  const ky = kiln ? kiln.y : state.hero.y;

  // Bell shockwave hurls enemies outward and mends EVERY Hero crack & shattered guardian.
  state.hero.crackCount = 0;
  state.hero.invulnTicks = 60;
  state.hero.hitFlashTicks = 0;
  for (const g of state.guardians) {
    g.cracks = 0;
    g.shattered = false;
    g.reformTicksRemaining = 0;
    g.hitFlashTicks = 0;
    g.pulseTicks = GUARDIAN_PULSE_TICKS;
  }
  for (const e of state.enemies) {
    const dx = e.x - kx;
    const dy = e.y - ky;
    const d = detHypot(dx, dy) || 1;
    const force = e.role === 'boss' ? 140 : e.role === 'heavy' ? 220 : 340;
    e.vx += (dx / d) * force;
    e.vy += (dy / d) * force;
    if (e.role === 'heavy' && e.intent === 'windup') {
      e.intent = 'stagger';
      e.windupTicks = 0;
      e.recoverTicks = 60;
    }
  }
  state.hazards = [];
  state.bursts.push({
    id: state.nextEntityId++,
    x: kx,
    y: ky,
    targetX: kx,
    targetY: ky,
    angle: 0,
    halfArc: DET_PI,
    radius: 24,
    maxRadius: 240,
    ageTicks: 0,
    maxAgeTicks: 24,
    kind: 'kiln_bell',
    color: '#fff4d6',
    isAuto: false,
    gilded: false,
  });
  addShake(state, 10, 5);
  pushEvent(events, 'kiln_open', 1);

  const stipend = computeKilnStipend(state.economyMode, state.kilnTier, state.gold);
  state.gold += stipend.total;
  state.kilnTier += 1;
  state.kilnHot = false;
  state.kilnHeat01 = 0;
  state.kilnCrisisContributed = false;
  for (const k of state.kilns) {
    k.dwellTicks = 0;
  }
  let openCards: Array<GuardianKind | null>;
  let openLocked = false;
  if (state.kilnLocked && state.kilnSavedCards && state.kilnSavedCards.some((c) => c !== null)) {
    openCards = state.kilnSavedCards.map((c) => c ?? dealGuardianCards(rng, state, 1)[0]!);
    openLocked = true;
    state.kilnSavedCards = [...openCards];
  } else {
    openCards = dealGuardianCards(rng, state, 5);
    state.kilnLocked = false;
    state.kilnSavedCards = null;
  }
  state.pendingKiln = {
    tier: state.kilnTier,
    cards: openCards,
    locked: openLocked,
    stipendBase: stipend.baseStipend,
    interestBonus: stipend.interestBonus,
    kilnId,
  };
  state.phase = 'kiln';
}

function findFirstEmptySideboardIndex(state: SimState): number {
  for (let i = 0; i < state.sideboard.length; i += 1) {
    if (state.sideboard[i]?.kind === 'empty') return i;
  }
  return -1;
}

function mountPayloadOnTarget(
  state: SimState,
  payloadId: PayloadId,
  target: DraftTargetRef,
  replacePayloadIndex?: number,
): boolean {
  if (target.kind === 'sideboard') {
    const slot = state.sideboard[target.sideboardIndex];
    if (!slot) return false;
    if (slot.kind === 'empty') {
      state.sideboard[target.sideboardIndex] = { kind: 'payload', payloadId };
      return true;
    }
    if (slot.kind === 'payload') {
      state.sideboard[target.sideboardIndex] = { kind: 'payload', payloadId };
      return true;
    }
    return false;
  }

  if (target.kind === 'hero') {
    const heroPayloads = state.hero.payloads;
    if (heroPayloads.length < 1) {
      heroPayloads.push(payloadId);
      return true;
    }
    const old = heroPayloads[0]!;
    const emptySb = findFirstEmptySideboardIndex(state);
    if (emptySb >= 0 && replacePayloadIndex === undefined) {
      state.sideboard[emptySb] = { kind: 'payload', payloadId: old };
    }
    heroPayloads[0] = payloadId;
    return true;
  }

  const g = state.guardians[target.slotIndex];
  if (!g) return false;
  if (g.payloads.length < g.maxPayloadSlots) {
    g.payloads.push(payloadId);
    return true;
  }
  const repIdx =
    replacePayloadIndex !== undefined && replacePayloadIndex >= 0 && replacePayloadIndex < g.payloads.length
      ? replacePayloadIndex
      : 0;
  const displaced = g.payloads[repIdx]!;
  if (replacePayloadIndex === undefined) {
    const emptySb = findFirstEmptySideboardIndex(state);
    if (emptySb >= 0) {
      state.sideboard[emptySb] = { kind: 'payload', payloadId: displaced };
    }
  }
  g.payloads[repIdx] = payloadId;
  return true;
}

function emitGildFuseEffect(state: SimState, g: GuardianState, events: SoundEvent[]): void {
  state.totalGildFused += 1;
  g.pulseTicks = 28;
  g.cracks = 0;
  g.shattered = false;
  g.reformTicksRemaining = 0;
  addShake(state, 14, 7.5);
  state.bursts.push({
    id: state.nextEntityId++,
    x: g.x,
    y: g.y,
    targetX: g.x,
    targetY: g.y,
    angle: 0,
    halfArc: DET_PI,
    radius: 16,
    maxRadius: 118,
    ageTicks: 0,
    maxAgeTicks: 24,
    kind: 'gild_fuse',
    color: '#ffcb2e',
    isAuto: false,
    gilded: true,
  });
  pushEvent(events, 'guardian_gild_fuse', 1);
}

function upgradeGuardianPiece(
  state: SimState,
  g: GuardianState,
  events: SoundEvent[],
): void {
  if (g.pieces >= 3) return;
  g.pieces += 1;
  const def = GUARDIAN_CATALOG[g.kind];
  g.maxPayloadSlots = 2;
  g.maxCracks = def.maxCracks + (g.pieces >= 3 ? 2 : 1);
  g.cracks = 0;
  g.shattered = false;
  g.pulseTicks = GUARDIAN_PULSE_TICKS;
  if (g.pieces >= 3) {
    g.gilded = true;
    emitGildFuseEffect(state, g, events);
  } else {
    pushEvent(events, 'piece_buy', 0.85);
  }
}

function applyDraftCommand(
  state: SimState,
  cmd: DraftCommand,
  rng: { state: number },
  events: SoundEvent[],
): void {
  if (state.phase === 'level_up' && state.pendingLevelUp) {
    const tray = state.pendingLevelUp;
    if (cmd.type === 'shard_reroll') {
      if (state.shards < ECONOMY_RULES.shardRerollCost) return;
      if (cmd.cardIndex < 0 || cmd.cardIndex >= tray.cards.length) return;
      const others = tray.cards.filter((_, i) => i !== cmd.cardIndex);
      const nextCard = dealDistinctPayloads(rng, 1, [tray.cards[cmd.cardIndex]!, ...others])[0];
      if (!nextCard) return;
      state.shards -= ECONOMY_RULES.shardRerollCost;
      state.totalShardsSpent += 1;
      tray.cards[cmd.cardIndex] = nextCard;
      pushEvent(events, 'shard_reroll', 0.8);
      return;
    }
    if (cmd.type === 'level_pick') {
      const payloadId = tray.cards[cmd.cardIndex];
      if (!payloadId) return;
      const ok = mountPayloadOnTarget(state, payloadId, cmd.target, cmd.replacePayloadIndex);
      if (!ok) {
        // Fallback so players never soft-lock if target slot was invalid.
        const emptySb = findFirstEmptySideboardIndex(state);
        if (emptySb >= 0) {
          state.sideboard[emptySb] = { kind: 'payload', payloadId };
        } else if (state.guardians[0]) {
          state.guardians[0].payloads[0] = payloadId;
        } else {
          state.hero.payloads = [payloadId];
        }
      }
      pushEvent(events, 'piece_buy', 0.72);
      state.pendingLevelUp = null;
      state.phase = 'running';
      if (state.pendingLevelUps > 0) {
        openNextLevelUp(state, rng, events);
      }
    }
    return;
  }

  if (state.phase === 'kiln' && state.pendingKiln) {
    const tray = state.pendingKiln;
    const transferOrphanedPayloads = (payloads: readonly PayloadId[]): void => {
      for (const pid of payloads) {
        const openActive = state.guardians.find((g) => g.payloads.length < g.maxPayloadSlots);
        if (openActive) {
          openActive.payloads.push(pid);
          continue;
        }
        if (state.hero.payloads.length < 1) {
          state.hero.payloads.push(pid);
          continue;
        }
        const emptySb = findFirstEmptySideboardIndex(state);
        if (emptySb >= 0) {
          state.sideboard[emptySb] = { kind: 'payload', payloadId: pid };
          continue;
        }
        if (state.guardians[0]) {
          // Overflow-safe fallback so ZERO payloads are silently lost on sell!
          state.guardians[0].payloads.push(pid);
        } else {
          state.hero.payloads.push(pid);
        }
      }
    };
    const consumeBoughtKilnSlot = (cardIndex: number): void => {
      if (tray.locked) {
        tray.cards[cardIndex] = null;
        if (tray.cards.some((c) => c !== null)) {
          state.kilnSavedCards = [...tray.cards];
        } else {
          state.kilnLocked = false;
          tray.locked = false;
          state.kilnSavedCards = null;
          tray.cards = dealGuardianCards(rng, state, 5);
        }
      } else {
        tray.cards = dealGuardianCards(rng, state, 5);
      }
    };

    if (cmd.type === 'kiln_close') {
      if (state.kilnLocked && tray.cards.some((c) => c !== null)) {
        state.kilnSavedCards = [...tray.cards];
      } else {
        state.kilnLocked = false;
        state.kilnSavedCards = null;
      }
      state.pendingKiln = null;
      state.phase = 'running';
      state.kilnBreatherTicks = 60;
      return;
    }
    if (cmd.type === 'kiln_toggle_lock') {
      const nextLock = !state.kilnLocked;
      if (nextLock && !tray.cards.some((c) => c !== null)) return;
      state.kilnLocked = nextLock;
      tray.locked = nextLock;
      state.kilnSavedCards = nextLock ? [...tray.cards] : null;
      pushEvent(events, 'kiln_lock', 0.6);
      return;
    }
    if (cmd.type === 'kiln_roll') {
      if (state.gold < ECONOMY_RULES.rollCost) return;
      state.gold -= ECONOMY_RULES.rollCost;
      state.kilnLocked = false;
      tray.locked = false;
      state.kilnSavedCards = null;
      tray.cards = dealGuardianCards(rng, state, 5);
      pushEvent(events, 'kiln_roll', 0.76);
      return;
    }
    if (cmd.type === 'shard_reroll') {
      if (state.shards < ECONOMY_RULES.shardRerollCost) return;
      if (cmd.cardIndex < 0 || cmd.cardIndex >= tray.cards.length) return;
      const current = tray.cards[cmd.cardIndex];
      if (!current) return;
      const others = tray.cards.filter((c, i): c is GuardianKind => i !== cmd.cardIndex && c !== null);
      const nextKind = dealGuardianCards(rng, state, 1, [current, ...others])[0];
      if (!nextKind) return;
      state.shards -= ECONOMY_RULES.shardRerollCost;
      state.totalShardsSpent += 1;
      tray.cards[cmd.cardIndex] = nextKind;
      if (tray.locked) state.kilnSavedCards = [...tray.cards];
      pushEvent(events, 'shard_reroll', 0.8);
      return;
    }
    if (cmd.type === 'kiln_sell_guardian') {
      if (cmd.source === 'sideboard') {
        const sb = state.sideboard[cmd.index];
        if (!sb || sb.kind !== 'guardian') return;
        const sold = sb.guardian;
        state.sideboard[cmd.index] = { kind: 'empty' };
        state.gold += sold.pieces * ECONOMY_RULES.pieceCost;
        transferOrphanedPayloads(sold.payloads);
        state.totalPivots += 1;
        pushEvent(events, 'guardian_sell', 0.74);
        return;
      }
      // HARD FLOOR INVARIANT: Never allow selling the last active guardian (0-band soft-lock guard).
      if (state.guardians.length <= 1) return;
      if (cmd.index < 0 || cmd.index >= state.guardians.length) return;
      const removed = state.guardians[cmd.index]!;
      state.guardians.splice(cmd.index, 1);
      rebalanceGuardianSlots(state.guardians);
      state.gold += removed.pieces * ECONOMY_RULES.pieceCost;
      transferOrphanedPayloads(removed.payloads);
      state.totalPivots += 1;
      pushEvent(events, 'guardian_sell', 0.74);
      return;
    }
    if (cmd.type === 'line_swap') {
      const a = cmd.indexA;
      const b = cmd.indexB;
      if (a === b || a < 0 || b < 0 || a >= state.guardians.length || b >= state.guardians.length) {
        return;
      }
      const ga = state.guardians[a]!;
      const gb = state.guardians[b]!;
      state.guardians[a] = gb;
      state.guardians[b] = ga;
      rebalanceGuardianSlots(state.guardians);
      pushEvent(events, 'band_switch', 0.55);
      return;
    }
    if (cmd.type === 'sideboard_swap_guardian') {
      const sb = state.sideboard[cmd.sideboardIndex];
      const active = state.guardians[cmd.activeSlotIndex];
      if (!sb || sb.kind !== 'guardian' || !active) return;
      const reserve = sb.guardian;
      const transferPayloads = [...active.payloads];
      const newActive = createGuardianEntity(
        state.nextEntityId++,
        active.slotIndex,
        reserve.kind,
        state.hero.x,
        state.hero.y,
        active.baseAngle,
        reserve.pieces,
        transferPayloads.length > 0 ? transferPayloads : [...reserve.payloads],
      );
      state.guardians[cmd.activeSlotIndex] = newActive;
      state.sideboard[cmd.sideboardIndex] = {
        kind: 'guardian',
        guardian: {
          kind: active.kind,
          pieces: active.pieces,
          gilded: active.gilded,
          payloads: transferPayloads.length > 0 ? [...reserve.payloads] : [],
        },
      };
      state.totalPivots += 1;
      rebalanceGuardianSlots(state.guardians);
      pushEvent(events, 'band_switch', 0.7);
      return;
    }
    if (cmd.type === 'sideboard_mount_payload') {
      const sb = state.sideboard[cmd.sideboardIndex];
      if (!sb || sb.kind !== 'payload') return;
      const mounted = sb.payloadId;
      state.sideboard[cmd.sideboardIndex] = { kind: 'empty' };
      mountPayloadOnTarget(state, mounted, cmd.target, cmd.replacePayloadIndex);
      pushEvent(events, 'piece_buy', 0.65);
      return;
    }
    if (cmd.type === 'kiln_buy') {
      if (state.gold < ECONOMY_RULES.pieceCost) return;
      const kind = tray.cards[cmd.cardIndex];
      if (!kind) return;

      // 1. Check active field first (no duplicate bodies!)
      const activeMatch = state.guardians.find((g) => g.kind === kind);
      if (activeMatch) {
        if (activeMatch.pieces >= 3) return;
        state.gold -= ECONOMY_RULES.pieceCost;
        upgradeGuardianPiece(state, activeMatch, events);
        consumeBoughtKilnSlot(cmd.cardIndex);
        return;
      }

      // 2. Check sideboard reserve copy (merge without duplicating!)
      const sbMatch = state.sideboard.find((s) => s.kind === 'guardian' && s.guardian.kind === kind);
      if (sbMatch && sbMatch.kind === 'guardian') {
        if (sbMatch.guardian.pieces >= 3) return;
        state.gold -= ECONOMY_RULES.pieceCost;
        sbMatch.guardian.pieces += 1;
        if (sbMatch.guardian.pieces >= 3) {
          sbMatch.guardian.gilded = true;
          state.totalGildFused += 1;
          pushEvent(events, 'guardian_gild_fuse', 1);
        } else {
          pushEvent(events, 'piece_buy', 0.85);
        }
        consumeBoughtKilnSlot(cmd.cardIndex);
        return;
      }

      // 3. Unowned guardian: deploy if band < 4
      if (state.guardians.length < ECONOMY_RULES.maxActiveBandSize && !cmd.toSideboard) {
        state.gold -= ECONOMY_RULES.pieceCost;
        const g = createGuardianEntity(
          state.nextEntityId++,
          state.guardians.length,
          kind,
          state.hero.x,
          state.hero.y,
          -DET_PI * 0.25,
          1,
          [],
        );
        state.guardians.push(g);
        rebalanceGuardianSlots(state.guardians);
        pushEvent(events, 'piece_buy', 0.88);
        consumeBoughtKilnSlot(cmd.cardIndex);
        return;
      }

      // 4. Band full: explicit replace-with-refund + FULL payload transfer (pivot!) OR sideboard stash
      if (cmd.replaceSlotIndex !== undefined && state.guardians[cmd.replaceSlotIndex]) {
        const replaced = state.guardians[cmd.replaceSlotIndex]!;
        state.gold -= ECONOMY_RULES.pieceCost;
        state.gold += replaced.pieces * ECONOMY_RULES.pieceCost; // zero-friction full refund
        const newcomer = createGuardianEntity(
          state.nextEntityId++,
          replaced.slotIndex,
          kind,
          state.hero.x,
          state.hero.y,
          replaced.baseAngle,
          1,
          [...replaced.payloads], // transfer 100% of payloads (incl. OVERFLOW)
        );
        state.guardians[cmd.replaceSlotIndex] = newcomer;
        state.totalPivots += 1;
        rebalanceGuardianSlots(state.guardians);
        pushEvent(events, 'piece_buy', 0.9);
        consumeBoughtKilnSlot(cmd.cardIndex);
        return;
      }

      const emptySb = findFirstEmptySideboardIndex(state);
      if (emptySb >= 0) {
        state.gold -= ECONOMY_RULES.pieceCost;
        state.sideboard[emptySb] = {
          kind: 'guardian',
          guardian: { kind, pieces: 1, gilded: false, payloads: [] },
        };
        pushEvent(events, 'piece_buy', 0.82);
        consumeBoughtKilnSlot(cmd.cardIndex);
      }
    }
  }
}

function applyHeroCrack(state: SimState, cause: LossCause, events: SoundEvent[]): void {
  const hero = state.hero;
  if (state.phase !== 'running' || hero.invulnTicks > 0 || state.kilnBreatherTicks > 0) return;

  hero.crackCount = detMin(hero.maxCracks, hero.crackCount + 1);
  hero.invulnTicks = HERO_INVULN_TICKS;
  hero.hitFlashTicks = 18;
  addShake(state, 12, 8);
  state.hitStopTicks = detMax(state.hitStopTicks, 3);
  addKilnHeat(state, ECONOMY_RULES.crisisHeatHeroCrack, true, events);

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
    gilded: false,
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
      gilded: false,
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
  if (g.shattered || g.hitFlashTicks > 0 || state.kilnBreatherTicks > 0) return;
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
    addKilnHeat(state, ECONOMY_RULES.crisisHeatGuardianShatter, true, events);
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
      color: g.gilded ? '#ffcb2e' : GUARDIAN_CATALOG[g.kind].highlight,
      isAuto: false,
      gilded: g.gilded,
    });
    const standing = state.guardians.filter((item) => !item.shattered).length;
    state.chorusCharge = detMin(state.chorusCharge, standing);
    state.chorusLitCount = detFloor(state.chorusCharge);
  } else {
    pushEvent(events, 'guardian_crack', 0.65);
  }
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

function hasPayload(payloads: readonly PayloadId[], id: PayloadId): boolean {
  return payloads.includes(id);
}

function triggerFlashKiln(state: SimState, cx: number, cy: number, potency: number, events: SoundEvent[]): void {
  state.totalCombos += 1;
  pushEvent(events, 'combo_flash_kiln', 0.85);
  addShake(state, 9, 5.8);
  state.bursts.push({
    id: state.nextEntityId++,
    x: cx,
    y: cy,
    targetX: cx,
    targetY: cy,
    angle: 0,
    halfArc: DET_PI,
    radius: 18,
    maxRadius: 86,
    ageTicks: 0,
    maxAgeTicks: 20,
    kind: 'combo_flash_kiln',
    color: '#ff944d',
    isAuto: false,
    gilded: false,
  });
  const blastDmg = detRoundInt(4 * potency);
  for (const other of state.enemies) {
    if (other.hp <= 0) continue;
    const d = detHypot(other.x - cx, other.y - cy);
    if (d <= 86 + other.radius) {
      other.hp -= blastDmg;
      other.hitFlashTicks = 8;
      const nx = d > 1e-4 ? (other.x - cx) / d : 1;
      const ny = d > 1e-4 ? (other.y - cy) / d : 0;
      const res = other.role === 'boss' ? 0.15 : other.role === 'heavy' ? 0.4 : 1;
      other.vx += nx * 190 * res;
      other.vy += ny * 190 * res;
    }
  }
}

function applyPayloadsToEnemy(
  state: SimState,
  e: EnemyState,
  payloads: readonly PayloadId[],
  isChorusStrike: boolean,
  isGilded: boolean,
  sourceX: number,
  sourceY: number,
  events: SoundEvent[],
): number {
  const potency = isGilded ? 1.4 : 1.0;
  let bonusDmg = 0;

  if (e.brittleTicks > 0 && isChorusStrike) {
    bonusDmg += 3;
    e.brittleTicks = 0;
  }

  // Later lit Chorus hit pops Bloom-Seeds planted by earlier guardians!
  if (isChorusStrike && e.seedCount > 0 && !hasPayload(payloads, 'seeded_burst')) {
    bonusDmg += detRoundInt(e.seedCount * 2 * potency);
    e.seedCount = 0;
    pushEvent(events, 'seed_pop', 0.65);
    state.bursts.push({
      id: state.nextEntityId++,
      x: e.x,
      y: e.y,
      targetX: e.x,
      targetY: e.y,
      angle: 0,
      halfArc: DET_PI,
      radius: 8,
      maxRadius: 34,
      ageTicks: 0,
      maxAgeTicks: 11,
      kind: 'seed_pop',
      color: '#8bd454',
      isAuto: false,
      gilded: false,
    });
  }

  if (hasPayload(payloads, 'breaker_wedge') && (e.role === 'heavy' || e.role === 'boss')) {
    if (e.intent === 'windup' || e.intent === 'stagger') {
      bonusDmg += detRoundInt(4 * potency);
    }
  }

  if (hasPayload(payloads, 'seeded_burst')) {
    e.seedCount = detMin(3, e.seedCount + 1);
  }

  const hitsResin = hasPayload(payloads, 'resin_coat');
  const hitsEmber = hasPayload(payloads, 'kiln_ember');
  const hitsTide = hasPayload(payloads, 'tide_surge');

  if (hitsResin) e.resinTicks = detMax(e.resinTicks, 150);
  if (hitsEmber) e.emberTicks = detMax(e.emberTicks, 130);
  if (hitsTide) {
    e.tideTicks = detMax(e.tideTicks, 150);
    const dx = e.x - sourceX;
    const dy = e.y - sourceY;
    const d = detHypot(dx, dy) || 1;
    const res = e.role === 'boss' ? 0.1 : e.role === 'heavy' ? 0.35 : 1.0;
    e.vx += (dx / d) * 160 * potency * res;
    e.vy += (dy / d) * 160 * potency * res;
  }

  // Elemental body-status combos (instant crisp burst, ZERO persistent puddles!)
  if (e.resinTicks > 0 && e.emberTicks > 0) {
    e.resinTicks = 0;
    e.emberTicks = 0;
    triggerFlashKiln(state, e.x, e.y, potency, events);
  } else if (e.tideTicks > 0 && e.emberTicks > 0) {
    e.tideTicks = 0;
    e.emberTicks = 0;
    state.totalCombos += 1;
    bonusDmg += detRoundInt(5 * potency);
    pushEvent(events, 'combo_steam', 0.85);
    state.bursts.push({
      id: state.nextEntityId++,
      x: e.x,
      y: e.y,
      targetX: e.x,
      targetY: e.y,
      angle: 0,
      halfArc: DET_PI,
      radius: 10,
      maxRadius: 48,
      ageTicks: 0,
      maxAgeTicks: 14,
      kind: 'combo_steam',
      color: '#d8f4ff',
      isAuto: false,
      gilded: false,
    });
    if (e.role === 'heavy' && e.intent === 'windup') {
      interruptHeavyOrBoss(state, e, events);
    }
  } else if (e.resinTicks > 0 && e.tideTicks > 0) {
    e.resinTicks = 0;
    e.tideTicks = 0;
    e.brittleTicks = 180;
    state.totalCombos += 1;
    pushEvent(events, 'combo_brittle', 0.75);
    state.bursts.push({
      id: state.nextEntityId++,
      x: e.x,
      y: e.y,
      targetX: e.x,
      targetY: e.y,
      angle: 0,
      halfArc: DET_PI,
      radius: 10,
      maxRadius: 42,
      ageTicks: 0,
      maxAgeTicks: 13,
      kind: 'combo_brittle',
      color: '#9ee6ff',
      isAuto: false,
      gilded: false,
    });
  }

  return bonusDmg;
}

function interruptHeavyOrBoss(state: SimState, e: EnemyState, events: SoundEvent[]): void {
  if ((e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') return;
  e.intent = 'stagger';
  e.windupTicks = 0;
  e.recoverTicks = e.role === 'boss' ? 96 : HEAVY_STAGGER_TICKS;
  e.targetGuardianId = null;
  e.hp -= e.role === 'boss' ? 6 : 4;
  e.hitFlashTicks = 16;
  const dx = e.x - state.hero.x;
  const dy = e.y - state.hero.y;
  const d = detHypot(dx, dy) || 1;
  const push = e.role === 'boss' ? 90 : 185;
  e.vx = (dx / d) * push;
  e.vy = (dy / d) * push;
  state.totalHeavyInterrupts += 1;
  state.hitStopTicks = detMax(state.hitStopTicks, 5);
  addShake(state, 16, 10);
  pushEvent(events, 'heavy_interrupt', 1);

  // Strict combat-risk Shard: max ONCE per Heavy!
  if (e.role === 'heavy' && !e.shardInterruptDropped) {
    e.shardInterruptDropped = true;
    spawnDrop(state, 'shard', e.x, e.y, 1, detAtan2(dy, dx));
  }

  state.bursts.push({
    id: state.nextEntityId++,
    x: e.x,
    y: e.y,
    targetX: e.x,
    targetY: e.y,
    angle: 0,
    halfArc: DET_PI,
    radius: e.radius * 0.6,
    maxRadius: e.role === 'boss' ? 140 : 108,
    ageTicks: 0,
    maxAgeTicks: 22,
    kind: 'heavy_interrupt',
    color: '#fff6cf',
    isAuto: false,
    gilded: false,
  });
}

function fireGuardianShapeAsKind(
  state: SimState,
  g: GuardianState,
  shapeKind: GuardianKind,
  payloads: readonly PayloadId[],
  targetX: number,
  targetY: number,
  damage: number,
  scaleInput: number,
  knockback: number,
  isAuto: boolean,
  isChorusStrike: boolean,
  canInterruptHeavy: boolean,
  events: SoundEvent[],
): void {
  const def = GUARDIAN_CATALOG[shapeKind];
  const splitBoost = hasPayload(payloads, 'twin_arc') ? 1.3 : 1.0;
  const scale = scaleInput * splitBoost;
  const aimAngle = detAtan2(targetY - g.y, targetX - g.x);
  g.facingX = detCos(aimAngle);
  g.facingY = detSin(aimAngle);
  g.pulseTicks = isAuto ? 10 : GUARDIAN_PULSE_TICKS;
  g.lastStrikeTick = state.tick;
  const color = g.gilded ? '#ffcb2e' : def.highlight;
  const gilded = g.gilded && !isAuto;

  const hitEnemy = (e: EnemyState, dmg: number, kbScale: number): void => {
    if (e.hp <= 0) return;
    const bonus = applyPayloadsToEnemy(state, e, payloads, isChorusStrike, g.gilded, g.x, g.y, events);
    e.hp -= dmg + bonus;
    e.hitFlashTicks = isAuto ? 5 : 9;
    const dx = e.x - g.x;
    const dy = e.y - g.y;
    const d = detHypot(dx, dy) || 1;
    const res = e.role === 'boss' ? 0.12 : e.role === 'heavy' ? 0.35 : 1;
    e.vx += (dx / d) * knockback * kbScale * res;
    e.vy += (dy / d) * knockback * kbScale * res;

    if (canInterruptHeavy && (e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup') {
      interruptHeavyOrBoss(state, e, events);
    } else if (g.gilded && !isAuto && shapeKind === 'boar' && e.role === 'heavy' && e.intent === 'windup') {
      interruptHeavyOrBoss(state, e, events);
    }
  };

  if (shapeKind === 'lion') {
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
      gilded,
    });
    if (gilded) {
      // Twin whirlwind back-arc on Gild-Fused Lion!
      state.bursts.push({
        id: state.nextEntityId++,
        x: g.x,
        y: g.y,
        targetX: g.x - detCos(aimAngle) * range * 0.9,
        targetY: g.y - detSin(aimAngle) * range * 0.9,
        angle: aimAngle + DET_PI,
        halfArc,
        radius: range * 0.4,
        maxRadius: range * 0.92,
        ageTicks: 0,
        maxAgeTicks: 18,
        kind: 'guardian_cleave',
        color: '#ffcb2e',
        isAuto: false,
        gilded: true,
      });
    }
    for (const e of state.enemies) {
      const dist = detHypot(e.x - g.x, e.y - g.y);
      if (dist > range + e.radius) continue;
      const diff = detAbs(detNormalizeAngle(detAtan2(e.y - g.y, e.x - g.x) - aimAngle));
      const hitFront = diff <= halfArc + 0.18 || dist < e.radius + g.radius + 14;
      const hitBack = gilded && dist <= range * 0.92 + e.radius && diff >= DET_PI - halfArc - 0.18;
      if (hitFront || hitBack) {
        hitEnemy(e, damage, 1.15);
      }
    }
    if (isAuto) pushEvent(events, 'auto_cleave', 0.3);
  } else if (shapeKind === 'crane') {
    const range = (isAuto ? 178 : 250) * scale;
    const halfWidth = isAuto ? 16 : 26;
    const angles = gilded ? [aimAngle - 0.24, aimAngle, aimAngle + 0.24] : [aimAngle];
    const hitSet = new Set<number>();
    for (const a of angles) {
      const tx = g.x + detCos(a) * range;
      const ty = g.y + detSin(a) * range;
      state.bursts.push({
        id: state.nextEntityId++,
        x: g.x,
        y: g.y,
        targetX: tx,
        targetY: ty,
        angle: a,
        halfArc: 0,
        radius: range,
        maxRadius: halfWidth * 2,
        ageTicks: 0,
        maxAgeTicks: isAuto ? 11 : 17,
        kind: 'guardian_lance',
        color,
        isAuto,
        gilded,
      });
      for (const e of state.enemies) {
        if (hitSet.has(e.id)) continue;
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, tx, ty) <= halfWidth + e.radius) {
          hitSet.add(e.id);
          hitEnemy(e, damage, 0.85);
        }
      }
    }
    if (isAuto) pushEvent(events, 'auto_lance', 0.3);
  } else if (shapeKind === 'boar') {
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
      gilded,
    });
    if (gilded) {
      const slam2X = g.x + detCos(aimAngle) * (range * 1.05);
      const slam2Y = g.y + detSin(aimAngle) * (range * 1.05);
      state.bursts.push({
        id: state.nextEntityId++,
        x: slamX,
        y: slamY,
        targetX: slam2X,
        targetY: slam2Y,
        angle: aimAngle,
        halfArc: DET_PI,
        radius: slamRadius * 0.45,
        maxRadius: slamRadius * 1.15,
        ageTicks: 0,
        maxAgeTicks: 21,
        kind: 'guardian_ram',
        color: '#ffcb2e',
        isAuto: false,
        gilded: true,
      });
    }
    for (const e of state.enemies) {
      const d1 = detHypot(e.x - slamX, e.y - slamY);
      const slam2X = g.x + detCos(aimAngle) * (range * 1.05);
      const slam2Y = g.y + detSin(aimAngle) * (range * 1.05);
      const d2 = gilded ? detHypot(e.x - slam2X, e.y - slam2Y) : 9999;
      if (d1 <= slamRadius + e.radius || d2 <= slamRadius * 1.15 + e.radius) {
        hitEnemy(e, damage, 1.55);
      }
    }
    if (isAuto) pushEvent(events, 'auto_ram', 0.34);
  } else if (shapeKind === 'owl') {
    const range = (isAuto ? 190 : 250) * scale;
    const baseRays = isAuto || scaleInput < 1.15 ? 3 : 5;
    const rayCount = gilded ? 7 : hasPayload(payloads, 'twin_arc') && !isAuto ? baseRays + 2 : baseRays;
    const spread = rayCount >= 7 ? 0.68 : rayCount === 5 ? 0.52 : 0.34;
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
      gilded,
    });
    const rayHits = new Map<number, number>();
    for (let r = 0; r < rayCount; r += 1) {
      const frac = rayCount === 1 ? 0 : (r / (rayCount - 1)) * 2 - 1;
      const a = aimAngle + frac * spread;
      const rx = g.x + detCos(a) * range;
      const ry = g.y + detSin(a) * range;
      for (const e of state.enemies) {
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, rx, ry) <= 14 + e.radius) {
          rayHits.set(e.id, (rayHits.get(e.id) ?? 0) + 1);
        }
      }
    }
    for (const e of state.enemies) {
      const hits = rayHits.get(e.id) ?? 0;
      if (hits > 0) {
        hitEnemy(e, detMin(hits, 2) * damage, 0.72);
      }
    }
    if (isAuto) pushEvent(events, 'auto_volley', 0.3);
  } else if (shapeKind === 'ibis') {
    const range = (isAuto ? 175 : 230) * scale;
    const angles = gilded ? [aimAngle - 0.32, aimAngle + 0.32] : [aimAngle];
    for (const a of angles) {
      const tx = g.x + detCos(a) * range;
      const ty = g.y + detSin(a) * range;
      state.bursts.push({
        id: state.nextEntityId++,
        x: g.x,
        y: g.y,
        targetX: tx,
        targetY: ty,
        angle: a,
        halfArc: 0.45,
        radius: range * 0.5,
        maxRadius: range,
        ageTicks: 0,
        maxAgeTicks: isAuto ? 15 : 21,
        kind: 'guardian_boomerang',
        color,
        isAuto,
        gilded,
      });
      for (const e of state.enemies) {
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, tx, ty) <= (isAuto ? 24 : 34) + e.radius) {
          hitEnemy(e, damage, 0.9);
        }
      }
    }
    if (isAuto) pushEvent(events, 'auto_boomerang', 0.32);
  } else {
    // tortoise radial shell bastion pulse
    const radius = (isAuto ? 86 : 122) * scale * (gilded ? 1.32 : 1.0);
    state.bursts.push({
      id: state.nextEntityId++,
      x: g.x,
      y: g.y,
      targetX: g.x,
      targetY: g.y,
      angle: 0,
      halfArc: DET_PI,
      radius: radius * 0.35,
      maxRadius: radius,
      ageTicks: 0,
      maxAgeTicks: isAuto ? 14 : 20,
      kind: 'guardian_pulse',
      color,
      isAuto,
      gilded,
    });
    for (const e of state.enemies) {
      if (detHypot(e.x - g.x, e.y - g.y) <= radius + e.radius) {
        hitEnemy(e, damage, 1.45);
        if (gilded && e.role === 'heavy' && e.intent === 'windup') {
          interruptHeavyOrBoss(state, e, events);
        }
      }
    }
    if (isAuto) pushEvent(events, 'auto_pulse', 0.34);
  }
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
          (e.role === 'heavy' || e.role === 'boss') &&
          e.intent === 'windup' &&
          detHypot(e.x - x, e.y - y) <= HEAVY_INTERRUPT_RANGE + e.radius,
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
  if (first && detHypot(first.x - x, first.y - y) <= maxDist + first.radius) {
    return first;
  }
  return undefined;
}

function separateFromPillars(entity: { x: number; y: number; radius: number }, pillars: readonly PillarState[]): void {
  for (const p of pillars) {
    const dx = entity.x - p.x;
    const dy = entity.y - p.y;
    const d = detHypot(dx, dy);
    const minSep = entity.radius + p.radius;
    if (d > 1e-4 && d < minSep) {
      const push = minSep - d;
      entity.x += (dx / d) * push;
      entity.y += (dy / d) * push;
    } else if (d <= 1e-4) {
      entity.x += minSep;
    }
  }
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
    const restarted = createInitialStateInternal(state.seed, {
      bandId: nextBand,
      chorusMode: state.chorusMode,
      economyMode: state.economyMode,
      startingGuardians: state.startingGuardians,
      bossArrivalSec: state.bossArrivalSec,
    });
    if (p0.bandSelect === 1 || p0.bandSelect === 2) {
      pushEvent(restarted.tickEvents, 'band_switch', 0.65);
    }
    return restarted;
  }

  const next = cloneState(state);
  const rng = { state: next.rngState };
  const events = next.tickEvents;

  if (next.phase === 'level_up' || next.phase === 'kiln') {
    if (p0.draftCmd) {
      applyDraftCommand(next, p0.draftCmd, rng, events);
    } else if (next.phase === 'kiln' && p0.togglePause) {
      if (next.kilnLocked && next.pendingKiln && next.pendingKiln.cards.some((c) => c !== null)) {
        next.kilnSavedCards = [...next.pendingKiln.cards];
      } else {
        next.kilnLocked = false;
        next.kilnSavedCards = null;
      }
      next.pendingKiln = null;
      next.phase = 'running';
      next.kilnBreatherTicks = 60;
    }
    next.rngState = rng.state >>> 0;
    return next;
  }

  if (p0.togglePause && next.phase !== 'lost' && next.phase !== 'victory') {
    next.phase = next.phase === 'paused' ? 'running' : 'paused';
    next.rngState = rng.state >>> 0;
    return next;
  }

  if (next.phase !== 'running') {
    return next;
  }

  next.tick += 1;

  if (next.screenShakeTicks > 0) {
    next.screenShakeTicks -= 1;
    if (next.screenShakeTicks === 0) next.screenShakeMagnitude = 0;
  }
  if (next.kilnBreatherTicks > 0) {
    next.kilnBreatherTicks -= 1;
  }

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

  // 1. Hero movement + pillar collision + bounds.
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
  separateFromPillars(hero, next.pillars);
  if (hero.invulnTicks > 0) hero.invulnTicks -= 1;
  if (hero.hitFlashTicks > 0) hero.hitFlashTicks -= 1;
  if (hero.strikeCooldownTicks > 0) hero.strikeCooldownTicks -= 1;

  // 2. Walk-to-pickup drops (XP, Gold, Shards — no endless edge-kiting vacuum).
  const survivingDrops: DropState[] = [];
  for (const d of next.drops) {
    d.ageTicks += 1;
    const dx = hero.x - d.x;
    const dy = hero.y - d.y;
    const dist = detHypot(dx, dy);
    if (dist <= HERO_COLLECT_RADIUS) {
      if (d.kind === 'xp') {
        next.xp += d.amount;
        pushEvent(events, 'pickup_xp', 0.42);
        while (next.xp >= next.nextLevelXp) {
          next.xp -= next.nextLevelXp;
          next.level += 1;
          next.nextLevelXp = getXpThresholdForLevel(next.level);
          next.pendingLevelUps += 1;
        }
      } else if (d.kind === 'gold') {
        next.gold += d.amount;
        pushEvent(events, 'pickup_gold', 0.5);
      } else {
        next.shards += d.amount;
        pushEvent(events, 'pickup_shard', 0.85);
      }
      continue;
    }
    if (dist <= HERO_PICKUP_RADIUS && dist > 1e-4) {
      const pull = (1 - dist / HERO_PICKUP_RADIUS) * 290 + 85;
      d.x += (dx / dist) * pull * SIM_FIXED_DT;
      d.y += (dy / dist) * pull * SIM_FIXED_DT;
    }
    if (d.ageTicks < 60 * 50) {
      survivingDrops.push(d);
    }
  }
  next.drops = survivingDrops;

  if (next.pendingLevelUps > 0 && next.phase === 'running') {
    openNextLevelUp(next, rng, events);
    next.rngState = rng.state >>> 0;
    return next;
  }

  // 3. Resonant Pillars cooldowns + Shared Hot Kiln heat / Boss pre-heat / Boss arrival.
  for (const p of next.pillars) {
    if (p.cooldownTicks > 0) p.cooldownTicks -= 1;
    if (p.pulseTicks > 0) p.pulseTicks -= 1;
  }

  if (!next.kilnHot) {
    const warmSec =
      ECONOMY_RULES.kilnWarmSecByTier[detMin(next.kilnTier, ECONOMY_RULES.kilnWarmSecByTier.length - 1)] ?? 48;
    addKilnHeat(next, SIM_FIXED_DT / warmSec, false, events);
  }
  if (!next.bossPreHeatTriggered && elapsedSec >= next.bossPreHeatSec) {
    next.bossPreHeatTriggered = true;
    addKilnHeat(next, 1, false, events);
  }
  if (!next.bossSpawned && elapsedSec >= next.bossArrivalSec) {
    next.bossSpawned = true;
    next.enemies.push(
      spawnEnemy(rng, next.nextEntityId++, 'boss', hero.x, hero.y, {
        x: 0,
        y: -SIM_ARENA_HALF_HEIGHT + BOSS_RADIUS + 18,
      }),
    );
    addShake(next, 20, 9);
    pushEvent(events, 'boss_arrive', 1);
  }

  // Check Kiln ringing (explicit interact button OR intentional 0.45s stand-in dwell)
  if (next.kilnHot) {
    for (const k of next.kilns) {
      const dist = detHypot(hero.x - k.x, hero.y - k.y);
      if (dist <= KILN_INTERACT_RADIUS) {
        k.dwellTicks += 1;
        if (p0.interact || k.dwellTicks >= KILN_DWELL_TICKS) {
          triggerKilnOpen(next, k.id, rng, events);
          next.rngState = rng.state >>> 0;
          return next;
        }
      } else {
        k.dwellTicks = 0;
      }
    }
  } else {
    for (const k of next.kilns) k.dwellTicks = 0;
  }

  // 4. Guardian reform countdown + Chorus light sweep OR flat cooldown.
  let standingCount = 0;
  let tempoBoost = 1.0;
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
          color: GUARDIAN_CATALOG[g.kind].highlight,
          isAuto: false,
          gilded: false,
        });
      }
    }
    if (!g.shattered) {
      standingCount += 1;
      if (hasPayload(g.payloads, 'tempo_spark')) {
        tempoBoost += g.gilded ? 0.45 : 0.35;
      }
    }
  }

  if (next.chorusMode === 'chorus') {
    const prevLit = next.chorusLitCount;
    if (standingCount > 0) {
      // Gently normalize fill pace so a 4-guardian crescendo takes ~4.4s instead of ~5.8s.
      const rateScale = standingCount <= 2 ? 1.0 : standingCount === 3 ? 1.15 : 1.32;
      next.chorusCharge = detMin(
        standingCount,
        next.chorusCharge + CHORUS_CHARGE_BASE_PER_SEC * rateScale * tempoBoost * SIM_FIXED_DT,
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
    if (next.flatCooldownTicks > 0) next.flatCooldownTicks -= 1;
  }

  // 5. Guardians 360-degree autonomous perimeter orbit + auto-combat.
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

    const def = GUARDIAN_CATALOG[g.kind];
    g.autoCooldownTicks -= 1;
    if (g.autoCooldownTicks <= 0) {
      const target = pickNearestEnemy(next.enemies, g.x, g.y, def.autoRange, false);
      if (target) {
        g.autoCooldownTicks = def.autoCooldownTicks;
        const pieceScale = g.pieces >= 3 ? 1.7 : g.pieces === 2 ? 1.4 : 1.0;
        const autoDmg = detMax(1, detRoundInt(def.autoDamage * pieceScale));
        fireGuardianShapeAsKind(
          next,
          g,
          g.kind,
          g.payloads,
          target.x,
          target.y,
          autoDmg,
          1.0,
          130,
          true,
          false,
          false,
          events,
        );
      } else {
        g.autoCooldownTicks = 6;
      }
    }
  }

  // 6. Strike trigger (Chorus traveling crescendo OR flat_cooldown twin).
  const canFlatFire = next.chorusMode === 'flat_cooldown' && next.flatCooldownTicks === 0;
  const canChorusFire = next.chorusMode === 'chorus' && hero.strikeCooldownTicks === 0;
  if (p0.strike && (canChorusFire || canFlatFire)) {
    const isChorus = next.chorusMode === 'chorus';
    const litBeforeStrike = isChorus ? next.chorusLitCount : standingCount;
    const isFullChorus = isChorus && standingCount >= 2 && litBeforeStrike >= standingCount;

    hero.strikeCooldownTicks = HERO_STRIKE_COOLDOWN_TICKS;
    if (!isChorus) next.flatCooldownTicks = next.flatCooldownMaxTicks;
    next.totalStrikes += 1;
    next.lastStrikeTick = next.tick;
    next.lastStrikeLitCount = litBeforeStrike;

    const heroStrikeRadius = isFullChorus ? HERO_STRIKE_RADIUS * 1.24 : HERO_STRIKE_RADIUS;
    next.bursts.push({
      id: next.nextEntityId++,
      x: hero.x,
      y: hero.y,
      targetX: hero.x + hero.facingX * 26,
      targetY: hero.y + hero.facingY * 26,
      angle: detAtan2(hero.facingY, hero.facingX),
      halfArc: DET_PI,
      radius: HERO_STRIKE_RADIUS * 0.3,
      maxRadius: heroStrikeRadius,
      ageTicks: 0,
      maxAgeTicks: isFullChorus ? 20 : 15,
      kind: 'hero_strike',
      color: isFullChorus ? '#fff6cf' : '#f6f0e6',
      isAuto: false,
      gilded: false,
    });

    const heroDmg = isFullChorus ? 2 : 1;
    for (const e of next.enemies) {
      const dist = detHypot(e.x - hero.x, e.y - hero.y);
      if (dist <= heroStrikeRadius + e.radius) {
        const bonus =
          hero.payloads.length > 0
            ? applyPayloadsToEnemy(next, e, hero.payloads, isChorus, false, hero.x, hero.y, events)
            : 0;
        e.hp -= heroDmg + bonus;
        e.hitFlashTicks = 8;
        const nx = dist > 1e-4 ? (e.x - hero.x) / dist : 1;
        const ny = dist > 1e-4 ? (e.y - hero.y) / dist : 0;
        const res = e.role === 'boss' ? 0.12 : e.role === 'heavy' ? 0.35 : 1;
        e.vx += nx * 240 * res;
        e.vy += ny * 240 * res;
      }
      if (
        isFullChorus &&
        (e.role === 'heavy' || e.role === 'boss') &&
        e.intent === 'windup' &&
        dist <= HEAVY_INTERRUPT_RANGE + e.radius
      ) {
        interruptHeavyOrBoss(next, e, events);
      }
    }

    // Resonant Stone Pillars echo full Chorus Strikes!
    if (isFullChorus) {
      for (const p of next.pillars) {
        if (p.cooldownTicks > 0) continue;
        if (detHypot(hero.x - p.x, hero.y - p.y) <= PILLAR_TRIGGER_RANGE) {
          p.cooldownTicks = PILLAR_COOLDOWN_TICKS;
          p.pulseTicks = 22;
          next.totalPillarEchoes += 1;
          pushEvent(events, 'pillar_echo', 0.9);
          next.bursts.push({
            id: next.nextEntityId++,
            x: p.x,
            y: p.y,
            targetX: p.x,
            targetY: p.y,
            angle: 0,
            halfArc: DET_PI,
            radius: 26,
            maxRadius: PILLAR_ECHO_RADIUS,
            ageTicks: 0,
            maxAgeTicks: 20,
            kind: 'pillar_echo',
            color: '#fff6db',
            isAuto: false,
            gilded: false,
          });
          for (const e of next.enemies) {
            const d = detHypot(e.x - p.x, e.y - p.y);
            if (d <= PILLAR_ECHO_RADIUS + e.radius) {
              e.hp -= 4;
              e.hitFlashTicks = 9;
              const nx = d > 1e-4 ? (e.x - p.x) / d : 1;
              const ny = d > 1e-4 ? (e.y - p.y) / d : 0;
              const res = e.role === 'boss' ? 0.15 : e.role === 'heavy' ? 0.45 : 1;
              e.vx += nx * 240 * res;
              e.vy += ny * 240 * res;
              if ((e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup') {
                interruptHeavyOrBoss(next, e, events);
              }
            }
          }
        }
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

    // Fire lit guardians from their own perimeter lanes (no AoE dogpiling!)
    let firedCursor = 0;
    let prevStandingKind: GuardianKind | null = null;
    for (const g of next.guardians) {
      if (g.shattered) continue;
      const shouldFire = isChorus ? firedCursor < litBeforeStrike : true;
      firedCursor += 1;
      if (!shouldFire) {
        prevStandingKind = g.kind;
        continue;
      }

      g.lit = false;
      g.chargeFraction = 0;
      const def = GUARDIAN_CATALOG[g.kind];
      const target = pickNearestEnemy(next.enemies, g.x, g.y, def.autoRange + 55, isFullChorus);
      const tx = target ? target.x : g.x + detCos(g.baseAngle) * 105;
      const ty = target ? target.y : g.y + detSin(g.baseAngle) * 105;

      const pieceMult = g.pieces >= 3 ? 1.75 : g.pieces === 2 ? 1.45 : 1.0;
      const baseDmg = isFullChorus ? def.strikeDamage : detMax(2, detRoundInt(def.strikeDamage * 0.55));
      const dmg = detRoundInt(baseDmg * pieceMult);
      const scale = isFullChorus ? 1.24 : 1.0;
      const kb = isFullChorus ? 290 : 210;

      fireGuardianShapeAsKind(
        next,
        g,
        g.kind,
        g.payloads,
        tx,
        ty,
        dmg,
        scale,
        kb,
        false,
        isChorus,
        isFullChorus,
        events,
      );

      // Echo payload: repeats previous guardian's strike shape in Chorus Line order!
      if (hasPayload(g.payloads, 'crescendo_echo') && isChorus) {
        const echoKind = prevStandingKind ?? g.kind;
        const echoDmg = detMax(1, detRoundInt(dmg * 0.5));
        fireGuardianShapeAsKind(
          next,
          g,
          echoKind,
          [],
          tx,
          ty,
          echoDmg,
          scale * 0.9,
          kb * 0.65,
          false,
          true,
          false,
          events,
        );
      }
      prevStandingKind = g.kind;
    }

    if (isChorus) {
      next.chorusCharge = 0;
      next.chorusLitCount = 0;
    }
  }

  // 7. Advance crimson danger rings (zero persistent floor puddles).
  const survivingHazards: HazardRingState[] = [];
  for (const h of next.hazards) {
    const age = h.ageTicks + 1;
    if (age >= h.maxAgeTicks) {
      pushEvent(events, 'ring_impact', h.fromBoss ? 0.92 : 0.72);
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
        gilded: false,
      });
      if (detHypot(hero.x - h.x, hero.y - h.y) <= h.radius + hero.radius * 0.55) {
        applyHeroCrack(next, h.fromBoss ? 'boss' : 'thrower', events);
      }
      for (const g of next.guardians) {
        if (!g.shattered && detHypot(g.x - h.x, g.y - h.y) <= h.radius + g.radius * 0.55) {
          applyGuardianCrack(next, g, h.fromBoss ? 2 : 1, events);
        }
      }
    } else {
      survivingHazards.push({ ...h, ageTicks: age });
    }
  }
  next.hazards = survivingHazards;

  // 8. Escalating edge-in waves across 3 regular roles.
  const maxSwarmers = elapsedSec < 15 ? 10 : elapsedSec < 45 ? 18 : elapsedSec < 95 ? 25 : 30;
  const maxThrowers = elapsedSec < 18 ? 1 : elapsedSec < 45 ? 2 : 3;
  const maxHeavies = elapsedSec < 22 ? 1 : elapsedSec < 50 ? 2 : 3;

  let swarmerCount = 0;
  let throwerCount = 0;
  let heavyCount = 0;
  for (const e of next.enemies) {
    if (e.role === 'swarmer') swarmerCount += 1;
    else if (e.role === 'thrower') throwerCount += 1;
    else if (e.role === 'heavy') heavyCount += 1;
  }

  next.swarmerSpawnTimerTicks -= 1;
  if (next.swarmerSpawnTimerTicks <= 0) {
    next.swarmerSpawnTimerTicks = elapsedSec < 15 ? 64 : elapsedSec < 40 ? 35 : 24;
    if (swarmerCount < maxSwarmers) {
      const lead = spawnEnemy(rng, next.nextEntityId++, 'swarmer', hero.x, hero.y);
      next.enemies.push(lead);
      if (elapsedSec >= 25 && swarmerCount + 1 < maxSwarmers) {
        const pairX = detClamp(lead.x + (nextRngFloat(rng) - 0.5) * 44, -SIM_ARENA_HALF_WIDTH + 24, SIM_ARENA_HALF_WIDTH - 24);
        const pairY = detClamp(lead.y + (nextRngFloat(rng) - 0.5) * 44, -SIM_ARENA_HALF_HEIGHT + 24, SIM_ARENA_HALF_HEIGHT - 24);
        next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'swarmer', hero.x, hero.y, { x: pairX, y: pairY }));
      }
    }
  }
  next.throwerSpawnTimerTicks -= 1;
  if (next.throwerSpawnTimerTicks <= 0) {
    next.throwerSpawnTimerTicks = elapsedSec < 20 ? 340 : 260;
    if (throwerCount < maxThrowers) {
      next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'thrower', hero.x, hero.y));
    }
  }
  next.heavySpawnTimerTicks -= 1;
  if (next.heavySpawnTimerTicks <= 0) {
    next.heavySpawnTimerTicks = elapsedSec < 25 ? 720 : 540;
    if (heavyCount < maxHeavies) {
      next.enemies.push(spawnEnemy(rng, next.nextEntityId++, 'heavy', hero.x, hero.y));
    }
  }

  // 9. Enemy updates, body-status ticks, Boss carapace breaks, separation & collisions.
  const swarmerSpeed = detMin(138, 76 + elapsedSec * 0.85);
  const throwerSpeed = 60;
  const heavySpeed = 58;
  const bossSpeed = 64;

  const survivingEnemies: EnemyState[] = [];
  for (let i = 0; i < next.enemies.length; i += 1) {
    const e = next.enemies[i]!;

    // Tick body statuses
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

    // Boss carapace shard breaks at 66% & 33% HP!
    if (e.role === 'boss' && e.hp > 0) {
      if (e.bossBreakPhase === 0 && e.hp <= e.maxHp * 0.66) {
        e.bossBreakPhase = 1;
        e.intent = 'stagger';
        e.windupTicks = 0;
        e.recoverTicks = 75;
        pushEvent(events, 'boss_break', 1);
        addShake(next, 14, 8);
        spawnDrop(next, 'shard', e.x, e.y, 1, 0.4);
        spawnDrop(next, 'gold', e.x, e.y, ECONOMY_RULES.goldBossBreak, 2.2);
        spawnDrop(next, 'xp', e.x, e.y, ECONOMY_RULES.xpBossBreak, -1.5);
      } else if (e.bossBreakPhase === 1 && e.hp <= e.maxHp * 0.33) {
        e.bossBreakPhase = 2;
        e.intent = 'stagger';
        e.windupTicks = 0;
        e.recoverTicks = 75;
        pushEvent(events, 'boss_break', 1);
        addShake(next, 16, 9);
        spawnDrop(next, 'shard', e.x, e.y, 1, 1.2);
        spawnDrop(next, 'gold', e.x, e.y, ECONOMY_RULES.goldBossBreak, -0.6);
        spawnDrop(next, 'xp', e.x, e.y, ECONOMY_RULES.xpBossBreak, 2.8);
      }
    }

    if (e.hp <= 0) {
      next.totalDefeated += 1;
      pushEvent(events, 'enemy_pop', e.role === 'boss' || e.role === 'heavy' ? 0.92 : 0.42);
      next.bursts.push({
        id: next.nextEntityId++,
        x: e.x,
        y: e.y,
        targetX: e.x,
        targetY: e.y,
        angle: 0,
        halfArc: DET_PI,
        radius: 6,
        maxRadius: e.role === 'boss' ? 140 : e.role === 'heavy' ? 76 : e.role === 'thrower' ? 40 : 28,
        ageTicks: 0,
        maxAgeTicks: e.role === 'boss' ? 28 : e.role === 'heavy' ? 20 : 12,
        kind: e.role === 'heavy' || e.role === 'boss' ? 'shard_shatter' : 'swarmer_pop',
        color: e.role === 'boss' ? '#fff4d6' : e.role === 'heavy' ? '#ffebd2' : '#d6b79f',
        isAuto: false,
        gilded: false,
      });

      if (e.role === 'swarmer') {
        spawnDrop(next, 'xp', e.x, e.y, ECONOMY_RULES.xpSwarmer, 0);
        if (nextRngFloat(rng) < ECONOMY_RULES.goldSwarmerChance) {
          spawnDrop(next, 'gold', e.x, e.y, ECONOMY_RULES.goldSwarmer, 2.1);
        }
      } else if (e.role === 'thrower') {
        spawnDrop(next, 'xp', e.x, e.y, ECONOMY_RULES.xpThrower, 0.3);
        spawnDrop(next, 'gold', e.x, e.y, ECONOMY_RULES.goldThrower, 2.7);
      } else if (e.role === 'heavy') {
        spawnDrop(next, 'xp', e.x, e.y, ECONOMY_RULES.xpHeavy, -0.4);
        spawnDrop(next, 'gold', e.x, e.y, ECONOMY_RULES.goldHeavy, 1.5);
        spawnDrop(next, 'shard', e.x, e.y, 1, 3.1);
      } else {
        // Boss defeated -> Victory!
        next.bossDefeated = true;
        next.phase = 'victory';
        pushEvent(events, 'victory', 1);
      }
      continue;
    }

    const slowMult = e.resinTicks > 0 ? 0.58 : 1.0;
    const dxHero = hero.x - e.x;
    const dyHero = hero.y - e.y;
    const distHero = detHypot(dxHero, dyHero) || 1;
    const dirHeroX = dxHero / distHero;
    const dirHeroY = dyHero / distHero;

    if (e.role === 'swarmer') {
      e.facingX = dirHeroX;
      e.facingY = dirHeroY;
      e.vx = detLerp(e.vx, dirHeroX * swarmerSpeed * slowMult, 0.14);
      e.vy = detLerp(e.vy, dirHeroY * swarmerSpeed * slowMult, 0.14);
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
            fromBoss: false,
          });
          pushEvent(events, 'thrower_cast', 0.56);
        }
      } else {
        const desired = distHero < 175 ? -throwerSpeed * 0.7 : distHero > 295 ? throwerSpeed : 0;
        const strafeX = -dirHeroY * 22;
        const strafeY = dirHeroX * 22;
        e.vx = detLerp(e.vx, (dirHeroX * desired + strafeX) * slowMult, 0.12);
        e.vy = detLerp(e.vy, (dirHeroY * desired + strafeY) * slowMult, 0.12);
        e.actionCooldownTicks -= 1;
        if (e.actionCooldownTicks <= 0 && next.hazards.length < 4) {
          e.intent = 'windup';
          e.windupTicks = e.windupMaxTicks;
          e.targetX = detClamp(hero.x, -SIM_ARENA_HALF_WIDTH + HAZARD_RADIUS, SIM_ARENA_HALF_WIDTH - HAZARD_RADIUS);
          e.targetY = detClamp(hero.y, -SIM_ARENA_HALF_HEIGHT + HAZARD_RADIUS, SIM_ARENA_HALF_HEIGHT - HAZARD_RADIUS);
        }
      }
    } else {
      // Heavy & Boss shared windup / stagger state machine
      const isBoss = e.role === 'boss';
      const moveSpd = (isBoss ? bossSpeed : heavySpeed) * slowMult;
      const slamRange = isBoss ? 195 : 175;
      const slamHalfArc = isBoss ? 0.85 : 0.72;

      if (e.intent === 'stagger' || e.intent === 'recover') {
        e.vx = detLerp(e.vx, 0, 0.16);
        e.vy = detLerp(e.vy, 0, 0.16);
        e.recoverTicks -= 1;
        if (e.recoverTicks <= 0) e.intent = 'move';
      } else if (e.intent === 'windup') {
        e.vx = detLerp(e.vx, 0, 0.35);
        e.vy = detLerp(e.vy, 0, 0.35);
        const lockedG = next.guardians.find((g) => g.id === e.targetGuardianId && !g.shattered);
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
          pushEvent(events, 'heavy_slam', 0.96);
          addShake(next, 14, isBoss ? 11 : 9);
          next.bursts.push({
            id: next.nextEntityId++,
            x: e.x,
            y: e.y,
            targetX: e.targetX,
            targetY: e.targetY,
            angle: detAtan2(e.facingY, e.facingX),
            halfArc: slamHalfArc,
            radius: 40,
            maxRadius: slamRange,
            ageTicks: 0,
            maxAgeTicks: 18,
            kind: 'heavy_slam',
            color: '#ff3650',
            isAuto: false,
            gilded: false,
          });
          if (lockedG) {
            applyGuardianCrack(next, lockedG, lockedG.maxCracks, events);
          } else if (detHypot(hero.x - e.x, hero.y - e.y) <= slamRange + hero.radius) {
            applyHeroCrack(next, isBoss ? 'boss' : 'heavy', events);
          }
          if (lockedG && detHypot(hero.x - e.x, hero.y - e.y) <= slamRange + hero.radius) {
            const diff = detAbs(
              detNormalizeAngle(detAtan2(hero.y - e.y, hero.x - e.x) - detAtan2(e.facingY, e.facingX)),
            );
            if (diff <= slamHalfArc) applyHeroCrack(next, isBoss ? 'boss' : 'heavy', events);
          }
          e.intent = 'recover';
          e.windupTicks = 0;
          e.recoverTicks = isBoss ? BOSS_RECOVER_TICKS : HEAVY_RECOVER_TICKS;
          e.targetGuardianId = null;
          e.attackPattern = (e.attackPattern + 1) % 2;
        }
      } else {
        if (isBoss) {
          e.actionCooldownTicks -= 1;
          if (e.actionCooldownTicks <= 0 && e.attackPattern === 1 && next.hazards.length < 5) {
            next.hazards.push({
              id: next.nextEntityId++,
              sourceEnemyId: e.id,
              x: detClamp(hero.x, -SIM_ARENA_HALF_WIDTH + BOSS_HAZARD_RADIUS, SIM_ARENA_HALF_WIDTH - BOSS_HAZARD_RADIUS),
              y: detClamp(hero.y, -SIM_ARENA_HALF_HEIGHT + BOSS_HAZARD_RADIUS, SIM_ARENA_HALF_HEIGHT - BOSS_HAZARD_RADIUS),
              radius: BOSS_HAZARD_RADIUS,
              ageTicks: 0,
              maxAgeTicks: HAZARD_MAX_AGE_TICKS,
              fromBoss: true,
            });
            pushEvent(events, 'thrower_cast', 0.85);
            e.actionCooldownTicks = 135;
            e.attackPattern = 0;
          }
        }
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
        e.vx = detLerp(e.vx, e.facingX * moveSpd, 0.1);
        e.vy = detLerp(e.vy, e.facingY * moveSpd, 0.1);

        if (ad <= (isBoss ? 182 : focusG ? 168 : 155)) {
          e.intent = 'windup';
          e.windupTicks = 0;
          e.targetGuardianId = focusG ? focusG.id : null;
          e.targetX = aimX;
          e.targetY = aimY;
          pushEvent(events, 'heavy_windup', isBoss ? 0.96 : 0.84);
        }
      }
    }

    for (let j = 0; j < next.enemies.length; j += 1) {
      if (i === j) continue;
      const other = next.enemies[j]!;
      const ox = e.x - other.x;
      const oy = e.y - other.y;
      const od = detHypot(ox, oy);
      const minSep = e.radius + other.radius + 4;
      if (od > 1e-4 && od < minSep) {
        const push = (minSep - od) * (e.role === 'boss' ? 0.02 : e.role === 'heavy' ? 0.06 : 0.18);
        e.x += (ox / od) * push;
        e.y += (oy / od) * push;
      }
    }

    e.x = detClamp(e.x + e.vx * SIM_FIXED_DT, -SIM_ARENA_HALF_WIDTH + e.radius + 8, SIM_ARENA_HALF_WIDTH - e.radius - 8);
    e.y = detClamp(e.y + e.vy * SIM_FIXED_DT, -SIM_ARENA_HALF_HEIGHT + e.radius + 8, SIM_ARENA_HALF_HEIGHT - e.radius - 8);
    separateFromPillars(e, next.pillars);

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
        if (e.role !== 'heavy' && e.role !== 'boss' && e.intent !== 'stagger') {
          applyGuardianCrack(next, g, 1, events);
        }
      }
    }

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
  h = hashString(h, state.economyMode);
  h = hashInt32(h, state.startingGuardians);
  h = hashInt32(h, state.bossPreHeatSec);
  h = hashInt32(h, state.bossArrivalSec);
  h = hashBool(h, state.bossPreHeatTriggered);
  h = hashBool(h, state.bossSpawned);
  h = hashBool(h, state.bossDefeated);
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
  h = hashInt32(h, state.totalGildFused);
  h = hashInt32(h, state.totalPivots);
  h = hashInt32(h, state.totalShardsSpent);
  h = hashInt32(h, state.totalCrisisKilns);
  h = hashInt32(h, state.totalCombos);
  h = hashInt32(h, state.totalPillarEchoes);
  h = hashInt32(h, state.lastStrikeTick);
  h = hashInt32(h, state.lastStrikeLitCount);
  h = hashString(h, state.lossCause ?? 'none');
  h = hashInt32(h, state.swarmerSpawnTimerTicks);
  h = hashInt32(h, state.throwerSpawnTimerTicks);
  h = hashInt32(h, state.heavySpawnTimerTicks);
  h = hashInt32(h, state.level);
  h = hashInt32(h, state.xp);
  h = hashInt32(h, state.nextLevelXp);
  h = hashInt32(h, state.pendingLevelUps);
  h = hashInt32(h, state.gold);
  h = hashInt32(h, state.shards);
  h = hashInt32(h, state.kilnTier);
  h = hashFloat64(h, state.kilnHeat01);
  h = hashBool(h, state.kilnHot);
  h = hashBool(h, state.kilnLocked);
  h = hashBool(h, state.kilnSavedCards !== null);
  if (state.kilnSavedCards) {
    h = hashInt32(h, state.kilnSavedCards.length);
    for (const c of state.kilnSavedCards) h = hashString(h, c ?? 'empty');
  }
  h = hashBool(h, state.kilnCrisisContributed);
  h = hashInt32(h, state.kilnBreatherTicks);

  h = hashBool(h, state.pendingLevelUp !== null);
  if (state.pendingLevelUp) {
    h = hashInt32(h, state.pendingLevelUp.level);
    h = hashInt32(h, state.pendingLevelUp.cards.length);
    for (const c of state.pendingLevelUp.cards) h = hashString(h, c);
  }
  h = hashBool(h, state.pendingKiln !== null);
  if (state.pendingKiln) {
    h = hashInt32(h, state.pendingKiln.tier);
    h = hashBool(h, state.pendingKiln.locked);
    h = hashInt32(h, state.pendingKiln.stipendBase);
    h = hashInt32(h, state.pendingKiln.interestBonus);
    h = hashInt32(h, state.pendingKiln.kilnId);
    h = hashInt32(h, state.pendingKiln.cards.length);
    for (const c of state.pendingKiln.cards) h = hashString(h, c ?? 'empty');
  }

  h = hashInt32(h, state.sideboard.length);
  for (const s of state.sideboard) {
    h = hashString(h, s.kind);
    if (s.kind === 'payload') {
      h = hashString(h, s.payloadId);
    } else if (s.kind === 'guardian') {
      h = hashString(h, s.guardian.kind);
      h = hashInt32(h, s.guardian.pieces);
      h = hashBool(h, s.guardian.gilded);
      h = hashInt32(h, s.guardian.payloads.length);
      for (const p of s.guardian.payloads) h = hashString(h, p);
    }
  }

  h = hashInt32(h, state.kilns.length);
  for (const k of state.kilns) {
    h = hashInt32(h, k.id);
    h = hashFloat64(h, k.x);
    h = hashFloat64(h, k.y);
    h = hashFloat64(h, k.radius);
    h = hashInt32(h, k.dwellTicks);
  }
  h = hashInt32(h, state.pillars.length);
  for (const p of state.pillars) {
    h = hashInt32(h, p.id);
    h = hashFloat64(h, p.x);
    h = hashFloat64(h, p.y);
    h = hashFloat64(h, p.radius);
    h = hashInt32(h, p.cooldownTicks);
    h = hashInt32(h, p.pulseTicks);
  }
  h = hashInt32(h, state.drops.length);
  for (const d of state.drops) {
    h = hashInt32(h, d.id);
    h = hashString(h, d.kind);
    h = hashFloat64(h, d.x);
    h = hashFloat64(h, d.y);
    h = hashInt32(h, d.amount);
    h = hashInt32(h, d.ageTicks);
  }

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
  h = hashInt32(h, hero.payloads.length);
  for (const p of hero.payloads) h = hashString(h, p);

  h = hashInt32(h, state.guardians.length);
  for (const g of state.guardians) {
    h = hashInt32(h, g.id);
    h = hashInt32(h, g.slotIndex);
    h = hashString(h, g.kind);
    h = hashString(h, g.label);
    h = hashString(h, g.glaze);
    h = hashInt32(h, g.pieces);
    h = hashBool(h, g.gilded);
    h = hashInt32(h, g.maxPayloadSlots);
    h = hashInt32(h, g.payloads.length);
    for (const p of g.payloads) h = hashString(h, p);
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
    h = hashInt32(h, e.attackPattern);
    h = hashBool(h, e.shardInterruptDropped);
    h = hashInt32(h, e.bossBreakPhase);
    h = hashInt32(h, e.resinTicks);
    h = hashInt32(h, e.emberTicks);
    h = hashInt32(h, e.tideTicks);
    h = hashInt32(h, e.brittleTicks);
    h = hashInt32(h, e.seedCount);
    h = hashInt32(h, e.seedTickCooldown);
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
    h = hashBool(h, hz.fromBoss);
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
    h = hashBool(h, b.gilded);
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
  const elapsedSec = state.elapsedTicks * SIM_FIXED_DT;
  const activeBoss = state.enemies.find((e) => e.role === 'boss');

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
    elapsedSec,
    phase: state.phase,
    bandId: state.bandId,
    chorusMode: state.chorusMode,
    economyMode: state.economyMode,
    arena: {
      halfWidth: SIM_ARENA_HALF_WIDTH,
      halfHeight: SIM_ARENA_HALF_HEIGHT,
    },
    shake: { x: shakeX, y: shakeY, intensity01: detClamp(state.screenShakeMagnitude / 10, 0, 1) },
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
    boss: {
      preHeatSec: state.bossPreHeatSec,
      arrivalSec: state.bossArrivalSec,
      progress01: state.bossSpawned
        ? 1
        : detClamp(elapsedSec / detMax(1, state.bossArrivalSec), 0, 1),
      spawned: state.bossSpawned,
      defeated: state.bossDefeated,
      hpRatio: activeBoss ? detClamp(activeBoss.hp / detMax(1, activeBoss.maxHp), 0, 1) : 0,
    },
    economy: {
      level: state.level,
      xp: state.xp,
      nextLevelXp: state.nextLevelXp,
      gold: state.gold,
      shards: state.shards,
      kilnTier: state.kilnTier,
      kilnHeat01: state.kilnHeat01,
      kilnHot: state.kilnHot,
      kilnLocked: state.kilnLocked,
      canSellActive: state.guardians.length > 1,
      sellRefundPerPiece: ECONOMY_RULES.pieceCost,
      canAffordPiece: state.gold >= ECONOMY_RULES.pieceCost,
      needsRepair: state.hero.crackCount > 0 || state.guardians.some((g) => g.shattered),
      pieceCost: ECONOMY_RULES.pieceCost,
      rollCost: ECONOMY_RULES.rollCost,
    },
    kilns: state.kilns.map((k) => ({
      id: k.id,
      x: k.x,
      y: k.y,
      radius: k.radius,
      heat01: state.kilnHeat01,
      hot: state.kilnHot,
      dwell01: detClamp(k.dwellTicks / KILN_DWELL_TICKS, 0, 1),
    })),
    pillars: state.pillars.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      radius: p.radius,
      ready01: detClamp(1 - p.cooldownTicks / PILLAR_COOLDOWN_TICKS, 0, 1),
      pulse01: p.pulseTicks > 0 ? detClamp(p.pulseTicks / 22, 0, 1) : 0,
    })),
    drops: state.drops.map((d) => ({
      id: d.id,
      kind: d.kind,
      x: d.x,
      y: d.y,
      amount: d.amount,
      bob01: (detSin((state.tick + d.id * 7) * 0.1) + 1) * 0.5,
    })),
    sideboard: state.sideboard.map(cloneSideboardSlot),
    pendingLevelUp: state.pendingLevelUp
      ? { level: state.pendingLevelUp.level, cards: [...state.pendingLevelUp.cards] }
      : null,
    pendingKiln: state.pendingKiln
      ? {
          tier: state.pendingKiln.tier,
          cards: [...state.pendingKiln.cards],
          locked: state.pendingKiln.locked,
          stipendBase: state.pendingKiln.stipendBase,
          interestBonus: state.pendingKiln.interestBonus,
          kilnId: state.pendingKiln.kilnId,
        }
      : null,
    hero: {
      id: state.hero.id,
      x: state.hero.x,
      y: state.hero.y,
      radius: state.hero.radius,
      facingX: state.hero.facingX,
      facingY: state.hero.facingY,
      crackCount: state.hero.crackCount,
      maxCracks: state.hero.maxCracks,
      invuln01: state.hero.invulnTicks > 0 ? detClamp(state.hero.invulnTicks / HERO_INVULN_TICKS, 0, 1) : 0,
      hitFlash01: state.hero.hitFlashTicks > 0 ? detClamp(state.hero.hitFlashTicks / 18, 0, 1) : 0,
      payloads: [...state.hero.payloads],
    },
    guardians: state.guardians.map((g) => ({
      id: g.id,
      slotIndex: g.slotIndex,
      kind: g.kind,
      label: g.label,
      glaze: g.glaze,
      pieces: g.pieces,
      gilded: g.gilded,
      maxPayloadSlots: g.maxPayloadSlots,
      payloads: [...g.payloads],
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
          ? e.role === 'heavy' || e.role === 'boss'
            ? detClamp(e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
            : detClamp(1 - e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
          : 0,
      targetGuardianId: e.targetGuardianId,
      targetX: e.targetX,
      targetY: e.targetY,
      attackPattern: e.attackPattern,
      interruptibleNow:
        readyFull &&
        (e.role === 'heavy' || e.role === 'boss') &&
        e.intent === 'windup' &&
        detHypot(e.x - state.hero.x, e.y - state.hero.y) <= HEAVY_INTERRUPT_RANGE + e.radius,
      resin: e.resinTicks > 0,
      ember: e.emberTicks > 0,
      tide: e.tideTicks > 0,
      brittle: e.brittleTicks > 0,
      seedCount: e.seedCount,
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
        fromBoss: hz.fromBoss,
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
      gilded: b.gilded,
    })),
    hud: {
      totalStrikes: state.totalStrikes,
      totalDefeated: state.totalDefeated,
      totalHeavyInterrupts: state.totalHeavyInterrupts,
      totalGuardiansShattered: state.totalGuardiansShattered,
      totalGildFused: state.totalGildFused,
      level: state.level,
      lastStrikeLitCount: state.lastStrikeLitCount,
      lossCause: state.lossCause,
    },
    tickEvents: state.tickEvents.map((ev) => ({ kind: ev.kind, intensity: ev.intensity })),
  };
}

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

function assertPayloadArray(raw: unknown, label: string): PayloadId[] {
  if (!Array.isArray(raw)) {
    throw new Error(`Invalid serialized state: expected array for ${label}`);
  }
  return raw.map((p, idx) => {
    if (typeof p !== 'string' || !VALID_PAYLOADS.has(p as PayloadId)) {
      throw new Error(`Invalid serialized state: bad payload ${String(p)} at ${label}[${idx}]`);
    }
    return p as PayloadId;
  });
}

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
  if (
    phase !== 'running' &&
    phase !== 'paused' &&
    phase !== 'level_up' &&
    phase !== 'kiln' &&
    phase !== 'lost' &&
    phase !== 'victory'
  ) {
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
  const economyMode = obj['economyMode'];
  if (economyMode !== 'kiln_tier' && economyMode !== 'surge_interest') {
    throw new Error(`Invalid serialized state: unsupported economyMode ${String(economyMode)}`);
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
    !Array.isArray(obj['tickEvents']) ||
    !Array.isArray(obj['sideboard']) ||
    !Array.isArray(obj['kilns']) ||
    !Array.isArray(obj['pillars']) ||
    !Array.isArray(obj['drops'])
  ) {
    throw new Error('Invalid serialized state: entity collections must be arrays');
  }

  let pendingLevelUp: SimState['pendingLevelUp'] = null;
  if (obj['pendingLevelUp'] !== null && obj['pendingLevelUp'] !== undefined) {
    const pl = assertObject(obj['pendingLevelUp'], 'pendingLevelUp');
    pendingLevelUp = {
      level: assertInteger(pl['level'], 'pendingLevelUp.level'),
      cards: assertPayloadArray(pl['cards'], 'pendingLevelUp.cards'),
    };
  }

  let pendingKiln: SimState['pendingKiln'] = null;
  if (obj['pendingKiln'] !== null && obj['pendingKiln'] !== undefined) {
    const pk = assertObject(obj['pendingKiln'], 'pendingKiln');
    if (!Array.isArray(pk['cards'])) {
      throw new Error('Invalid serialized state: pendingKiln.cards must be array');
    }
    const cards = pk['cards'].map((k, idx) => {
      if (k === null) return null;
      if (typeof k !== 'string' || !VALID_KINDS.has(k as GuardianKind)) {
        throw new Error(`Invalid serialized state: bad kiln card ${String(k)} at [${idx}]`);
      }
      return k as GuardianKind;
    });
    pendingKiln = {
      tier: assertInteger(pk['tier'], 'pendingKiln.tier'),
      cards,
      locked: assertBoolean(pk['locked'], 'pendingKiln.locked'),
      stipendBase: assertInteger(pk['stipendBase'], 'pendingKiln.stipendBase'),
      interestBonus: assertInteger(pk['interestBonus'], 'pendingKiln.interestBonus'),
      kilnId: assertInteger(pk['kilnId'], 'pendingKiln.kilnId'),
    };
  }

  let kilnSavedCards: SimState['kilnSavedCards'] = null;
  if (obj['kilnSavedCards'] !== null && obj['kilnSavedCards'] !== undefined) {
    if (!Array.isArray(obj['kilnSavedCards'])) {
      throw new Error('Invalid serialized state: kilnSavedCards must be array or null');
    }
    kilnSavedCards = obj['kilnSavedCards'].map((k, idx) => {
      if (k === null) return null;
      if (typeof k !== 'string' || !VALID_KINDS.has(k as GuardianKind)) {
        throw new Error(`Invalid serialized state: bad kilnSavedCards entry ${String(k)} at [${idx}]`);
      }
      return k as GuardianKind;
    });
  }

  const sideboard: SideboardSlot[] = obj['sideboard'].map((item, idx) => {
    const s = assertObject(item, `sideboard[${idx}]`);
    if (s['kind'] === 'empty') return { kind: 'empty' };
    if (s['kind'] === 'payload') {
      const pid = s['payloadId'];
      if (typeof pid !== 'string' || !VALID_PAYLOADS.has(pid as PayloadId)) {
        throw new Error(`Invalid serialized state: bad sideboard payload at [${idx}]`);
      }
      return { kind: 'payload', payloadId: pid as PayloadId };
    }
    if (s['kind'] === 'guardian') {
      const g = assertObject(s['guardian'], `sideboard[${idx}].guardian`);
      const k = g['kind'];
      if (typeof k !== 'string' || !VALID_KINDS.has(k as GuardianKind)) {
        throw new Error(`Invalid serialized state: bad sideboard guardian kind at [${idx}]`);
      }
      return {
        kind: 'guardian',
        guardian: {
          kind: k as GuardianKind,
          pieces: assertInteger(g['pieces'], `sideboard[${idx}].guardian.pieces`),
          gilded: assertBoolean(g['gilded'], `sideboard[${idx}].guardian.gilded`),
          payloads: assertPayloadArray(g['payloads'], `sideboard[${idx}].guardian.payloads`),
        },
      };
    }
    throw new Error(`Invalid serialized state: bad sideboard kind ${String(s['kind'])}`);
  });

  const kilns: KilnState[] = obj['kilns'].map((item, idx) => {
    const k = assertObject(item, `kilns[${idx}]`);
    return {
      id: assertInteger(k['id'], `kilns[${idx}].id`),
      x: assertFiniteNumber(k['x'], `kilns[${idx}].x`),
      y: assertFiniteNumber(k['y'], `kilns[${idx}].y`),
      radius: assertFiniteNumber(k['radius'], `kilns[${idx}].radius`),
      dwellTicks: assertInteger(k['dwellTicks'], `kilns[${idx}].dwellTicks`),
    };
  });

  const pillars: PillarState[] = obj['pillars'].map((item, idx) => {
    const p = assertObject(item, `pillars[${idx}]`);
    return {
      id: assertInteger(p['id'], `pillars[${idx}].id`),
      x: assertFiniteNumber(p['x'], `pillars[${idx}].x`),
      y: assertFiniteNumber(p['y'], `pillars[${idx}].y`),
      radius: assertFiniteNumber(p['radius'], `pillars[${idx}].radius`),
      cooldownTicks: assertInteger(p['cooldownTicks'], `pillars[${idx}].cooldownTicks`),
      pulseTicks: assertInteger(p['pulseTicks'], `pillars[${idx}].pulseTicks`),
    };
  });

  const drops: DropState[] = obj['drops'].map((item, idx) => {
    const d = assertObject(item, `drops[${idx}]`);
    const kind = d['kind'];
    if (typeof kind !== 'string' || !VALID_DROPS.has(kind as DropKind)) {
      throw new Error(`Invalid serialized state: bad drop kind ${String(kind)}`);
    }
    return {
      id: assertInteger(d['id'], `drops[${idx}].id`),
      kind: kind as DropKind,
      x: assertFiniteNumber(d['x'], `drops[${idx}].x`),
      y: assertFiniteNumber(d['y'], `drops[${idx}].y`),
      amount: assertInteger(d['amount'], `drops[${idx}].amount`),
      ageTicks: assertInteger(d['ageTicks'], `drops[${idx}].ageTicks`),
    };
  });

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
      pieces: assertInteger(g['pieces'], `guardians[${idx}].pieces`),
      gilded: assertBoolean(g['gilded'], `guardians[${idx}].gilded`),
      maxPayloadSlots: assertInteger(g['maxPayloadSlots'], `guardians[${idx}].maxPayloadSlots`),
      payloads: assertPayloadArray(g['payloads'], `guardians[${idx}].payloads`),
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
      attackPattern: assertInteger(e['attackPattern'], `enemies[${idx}].attackPattern`),
      shardInterruptDropped: assertBoolean(e['shardInterruptDropped'], `enemies[${idx}].shardInterruptDropped`),
      bossBreakPhase: assertInteger(e['bossBreakPhase'], `enemies[${idx}].bossBreakPhase`),
      resinTicks: assertInteger(e['resinTicks'], `enemies[${idx}].resinTicks`),
      emberTicks: assertInteger(e['emberTicks'], `enemies[${idx}].emberTicks`),
      tideTicks: assertInteger(e['tideTicks'], `enemies[${idx}].tideTicks`),
      brittleTicks: assertInteger(e['brittleTicks'], `enemies[${idx}].brittleTicks`),
      seedCount: assertInteger(e['seedCount'], `enemies[${idx}].seedCount`),
      seedTickCooldown: assertInteger(e['seedTickCooldown'], `enemies[${idx}].seedTickCooldown`),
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
      fromBoss: assertBoolean(hz['fromBoss'], `hazards[${idx}].fromBoss`),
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
      gilded: assertBoolean(b['gilded'], `bursts[${idx}].gilded`),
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
    economyMode,
    startingGuardians,
    bossPreHeatSec: assertInteger(obj['bossPreHeatSec'], 'bossPreHeatSec'),
    bossArrivalSec: assertInteger(obj['bossArrivalSec'], 'bossArrivalSec'),
    bossPreHeatTriggered: assertBoolean(obj['bossPreHeatTriggered'], 'bossPreHeatTriggered'),
    bossSpawned: assertBoolean(obj['bossSpawned'], 'bossSpawned'),
    bossDefeated: assertBoolean(obj['bossDefeated'], 'bossDefeated'),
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
    totalGildFused: assertInteger(obj['totalGildFused'], 'totalGildFused'),
    totalPivots: assertInteger(obj['totalPivots'], 'totalPivots'),
    totalShardsSpent: assertInteger(obj['totalShardsSpent'], 'totalShardsSpent'),
    totalCrisisKilns: assertInteger(obj['totalCrisisKilns'], 'totalCrisisKilns'),
    totalCombos: assertInteger(obj['totalCombos'], 'totalCombos'),
    totalPillarEchoes: assertInteger(obj['totalPillarEchoes'], 'totalPillarEchoes'),
    lastStrikeTick: assertInteger(obj['lastStrikeTick'], 'lastStrikeTick'),
    lastStrikeLitCount: assertInteger(obj['lastStrikeLitCount'], 'lastStrikeLitCount'),
    lossCause,
    swarmerSpawnTimerTicks: assertInteger(obj['swarmerSpawnTimerTicks'], 'swarmerSpawnTimerTicks'),
    throwerSpawnTimerTicks: assertInteger(obj['throwerSpawnTimerTicks'], 'throwerSpawnTimerTicks'),
    heavySpawnTimerTicks: assertInteger(obj['heavySpawnTimerTicks'], 'heavySpawnTimerTicks'),
    level: assertInteger(obj['level'], 'level'),
    xp: assertInteger(obj['xp'], 'xp'),
    nextLevelXp: assertInteger(obj['nextLevelXp'], 'nextLevelXp'),
    pendingLevelUps: assertInteger(obj['pendingLevelUps'], 'pendingLevelUps'),
    gold: assertInteger(obj['gold'], 'gold'),
    shards: assertInteger(obj['shards'], 'shards'),
    kilnTier: assertInteger(obj['kilnTier'], 'kilnTier'),
    kilnHeat01: assertFiniteNumber(obj['kilnHeat01'], 'kilnHeat01'),
    kilnHot: assertBoolean(obj['kilnHot'], 'kilnHot'),
    kilnLocked: assertBoolean(obj['kilnLocked'], 'kilnLocked'),
    kilnSavedCards,
    kilnCrisisContributed: assertBoolean(obj['kilnCrisisContributed'], 'kilnCrisisContributed'),
    kilnBreatherTicks: assertInteger(obj['kilnBreatherTicks'], 'kilnBreatherTicks'),
    pendingLevelUp,
    pendingKiln,
    sideboard,
    kilns,
    pillars,
    drops,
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
      payloads: assertPayloadArray(heroObj['payloads'], 'hero.payloads'),
    },
    guardians,
    enemies,
    hazards,
    bursts,
    tickEvents,
  };
}

export function createReplayLog(
  seed: number,
  inputs: readonly SimInputFrame[],
  checkpointInterval = 30,
  options?: SimInitOptions,
): ReplayLog {
  const normalizedSeed = normalizeSeed(seed);
  const normalizedOpts = normalizeOptions(options);
  const normalizedInputs = inputs.map((frame) => normalizeInputFrame(frame));
  let state = createInitialStateInternal(normalizedSeed, normalizedOpts);
  const checkpoints: ReplayCheckpoint[] = [];

  for (let i = 0; i < normalizedInputs.length; i += 1) {
    state = stepSim(state, normalizedInputs[i]!);
    if (checkpointInterval > 0 && (i + 1) % checkpointInterval === 0) {
      checkpoints.push({ tick: i + 1, stateHash: computeStateHash(state) });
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

export function runReplay(replay: ReplayLog): ReplayRunResult {
  const opts = normalizeOptions(replay?.options);
  const fallbackState = createInitialStateInternal(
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
    for (const cp of replay.checkpoints) checkpointMap.set(cp.tick, cp.stateHash);
  }

  let state = createInitialStateInternal(replay.seed, opts);
  const checkpointMismatches: Array<{ tick: number; expected: string; actual: string }> = [];
  for (let i = 0; i < replay.inputs.length; i += 1) {
    state = stepSim(state, replay.inputs[i]!);
    const expected = checkpointMap.get(i + 1);
    if (expected !== undefined) {
      const actual = computeStateHash(state);
      if (actual !== expected) {
        checkpointMismatches.push({ tick: i + 1, expected, actual });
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
