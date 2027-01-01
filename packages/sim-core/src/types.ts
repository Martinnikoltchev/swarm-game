export type SimPhase = 'running' | 'paused' | 'lost';

export type BandId = 'vanguard' | 'bastion';

export type ChorusMode = 'chorus' | 'flat_cooldown';

export type GuardianKind = 'lion' | 'crane' | 'boar' | 'owl';

export type GuardianGlaze = 'cobalt' | 'celadon' | 'ochre' | 'plum';

export type EnemyRole = 'swarmer' | 'thrower' | 'heavy';

export type EnemyIntent = 'move' | 'windup' | 'recover' | 'stagger';

export type LossCause = 'swarmer' | 'thrower' | 'heavy';

export type BurstKind =
  | 'hero_strike'
  | 'guardian_cleave'
  | 'guardian_lance'
  | 'guardian_ram'
  | 'guardian_volley'
  | 'heavy_slam'
  | 'heavy_interrupt'
  | 'ring_impact'
  | 'shard_shatter'
  | 'swarmer_pop'
  | 'hero_crack';

export type SoundEventKind =
  | 'chorus_pip_1'
  | 'chorus_pip_2'
  | 'chorus_full'
  | 'strike_partial'
  | 'strike_full'
  | 'strike_flat'
  | 'auto_cleave'
  | 'auto_lance'
  | 'auto_ram'
  | 'auto_volley'
  | 'enemy_pop'
  | 'heavy_windup'
  | 'heavy_interrupt'
  | 'heavy_slam'
  | 'thrower_cast'
  | 'ring_impact'
  | 'guardian_crack'
  | 'guardian_shatter'
  | 'guardian_reform'
  | 'hero_crack'
  | 'hero_shattered'
  | 'band_switch';

export interface SoundEvent {
  kind: SoundEventKind;
  intensity: number; // [0, 1]
}

export interface SimInitOptions {
  bandId?: BandId;
  chorusMode?: ChorusMode;
  startingGuardians?: 0 | 2;
}

export interface NormalizedSimOptions {
  bandId: BandId;
  chorusMode: ChorusMode;
  startingGuardians: 0 | 2;
}

/**
 * Canonical per-player input snapshot quantized before entering the simulation.
 * bandSelect: 0 = keep current, 1 = vanguard, 2 = bastion.
 */
export interface PlayerSlotInput {
  moveX: number;
  moveY: number;
  strike: boolean;
  togglePause: boolean;
  restart: boolean;
  bandSelect?: 0 | 1 | 2;
}

/**
 * Slot-extensible per-tick input frame (solo uses slot 0 in v0.2; co-op appends slots later).
 */
export interface SimInputFrame {
  players: PlayerSlotInput[];
}

export interface HeroState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingX: number;
  facingY: number;
  crackCount: number;
  maxCracks: number;
  invulnTicks: number;
  hitFlashTicks: number;
  strikeCooldownTicks: number;
}

export interface GuardianState {
  id: number;
  slotIndex: number;
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  x: number;
  y: number;
  baseAngle: number;
  orbitRadius: number;
  radius: number;
  facingX: number;
  facingY: number;
  lit: boolean;
  chargeFraction: number; // [0, 1] traveling ribbon fill into this slot
  cracks: number;
  maxCracks: number;
  shattered: boolean;
  reformTicksRemaining: number;
  reformMaxTicks: number;
  autoCooldownTicks: number;
  hitFlashTicks: number;
  pulseTicks: number;
  lastStrikeTick: number;
}

export interface EnemyState {
  id: number;
  role: EnemyRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  facingX: number;
  facingY: number;
  hitFlashTicks: number;
  intent: EnemyIntent;
  actionCooldownTicks: number;
  windupTicks: number;
  windupMaxTicks: number;
  recoverTicks: number;
  targetGuardianId: number | null;
  targetX: number;
  targetY: number;
}

export interface HazardRingState {
  id: number;
  sourceEnemyId: number;
  x: number;
  y: number;
  radius: number;
  ageTicks: number;
  maxAgeTicks: number;
}

export interface BurstEffectState {
  id: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  angle: number;
  halfArc: number;
  radius: number;
  maxRadius: number;
  ageTicks: number;
  maxAgeTicks: number;
  kind: BurstKind;
  color: string;
  isAuto: boolean;
}

export interface SimState {
  protocolHash: string;
  tick: number;
  elapsedTicks: number;
  seed: number;
  rngState: number;
  phase: SimPhase;
  bandId: BandId;
  chorusMode: ChorusMode;
  startingGuardians: 0 | 2;
  nextEntityId: number;
  chorusCharge: number; // [0, standingSlots] sweeping sequentially down the band line
  chorusLitCount: number;
  flatCooldownTicks: number;
  flatCooldownMaxTicks: number;
  hitStopTicks: number;
  screenShakeTicks: number;
  screenShakeMagnitude: number;
  totalStrikes: number;
  totalDefeated: number;
  totalHeavyInterrupts: number;
  totalGuardiansShattered: number;
  lastStrikeTick: number;
  lastStrikeLitCount: number;
  lossCause: LossCause | null;
  swarmerSpawnTimerTicks: number;
  throwerSpawnTimerTicks: number;
  heavySpawnTimerTicks: number;
  hero: HeroState;
  guardians: GuardianState[];
  enemies: EnemyState[];
  hazards: HazardRingState[];
  bursts: BurstEffectState[];
  tickEvents: SoundEvent[];
}

/**
 * Renderer-agnostic frame snapshot emitted by sim-core (one-way RenderState boundary).
 */
export interface RenderState {
  protocolHash: string;
  tick: number;
  elapsedSec: number;
  phase: SimPhase;
  bandId: BandId;
  chorusMode: ChorusMode;
  arena: {
    halfWidth: number;
    halfHeight: number;
  };
  shake: {
    x: number;
    y: number;
    intensity01: number;
  };
  chorus: {
    mode: ChorusMode;
    charge01: number;
    litCount: number;
    totalSlots: number;
    standingSlots: number;
    readyFull: boolean;
    flatReady: boolean;
    flatProgress01: number;
    recentStrikeFlash01: number;
  };
  hero: {
    id: number;
    x: number;
    y: number;
    radius: number;
    facingX: number;
    facingY: number;
    crackCount: number;
    maxCracks: number;
    invuln01: number;
    hitFlash01: number;
  };
  guardians: Array<{
    id: number;
    slotIndex: number;
    kind: GuardianKind;
    label: string;
    glaze: GuardianGlaze;
    x: number;
    y: number;
    radius: number;
    facingX: number;
    facingY: number;
    lit: boolean;
    chargeFraction: number;
    cracks: number;
    maxCracks: number;
    shattered: boolean;
    reformProgress01: number;
    hitFlash01: number;
    pulse01: number;
  }>;
  enemies: Array<{
    id: number;
    role: EnemyRole;
    x: number;
    y: number;
    radius: number;
    hpRatio: number;
    facingX: number;
    facingY: number;
    hitFlash01: number;
    intent: EnemyIntent;
    windupProgress01: number;
    targetGuardianId: number | null;
    targetX: number;
    targetY: number;
    interruptibleNow: boolean;
  }>;
  hazards: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    progress01: number;
    sourceX: number | null;
    sourceY: number | null;
  }>;
  bursts: Array<{
    id: number;
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    angle: number;
    halfArc: number;
    radius: number;
    maxRadius: number;
    alpha01: number;
    kind: BurstKind;
    color: string;
    isAuto: boolean;
  }>;
  hud: {
    totalStrikes: number;
    totalDefeated: number;
    totalHeavyInterrupts: number;
    totalGuardiansShattered: number;
    heroCracks: number;
    maxCracks: number;
    lastStrikeLitCount: number;
    lossCause: LossCause | null;
  };
  tickEvents: SoundEvent[];
}

export interface ReplayCheckpoint {
  tick: number;
  stateHash: string;
}

export interface ReplayLog {
  formatVersion: 1;
  protocolHash: string;
  seed: number;
  tickRate: number;
  options?: NormalizedSimOptions;
  inputs: SimInputFrame[];
  checkpoints: ReplayCheckpoint[];
  finalHash?: string;
}

export interface ReplayRunResult {
  ok: boolean;
  error?: string;
  protocolHash: string;
  ticksExecuted: number;
  finalHash: string;
  checkpointMismatches: Array<{
    tick: number;
    expected: string;
    actual: string;
  }>;
  hashMismatch?: {
    expected: string;
    actual: string;
  };
  state: SimState;
}
