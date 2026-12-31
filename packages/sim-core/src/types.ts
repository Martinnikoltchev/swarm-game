export type SimPhase = 'running' | 'paused';

export type GuardianGlaze = 'cobalt' | 'celadon';

export type TelegraphPhase = 'cooldown' | 'windup' | 'impact';

export type BurstKind = 'hero_strike' | 'guardian_strike' | 'ring_impact' | 'swarmer_pop';

/**
 * Canonical per-player input snapshot quantized before entering the simulation.
 */
export interface PlayerSlotInput {
  moveX: number;
  moveY: number;
  strike: boolean;
  togglePause: boolean;
  restart: boolean;
}

/**
 * Slot-extensible per-tick input frame (solo uses slot 0 in v0.1; co-op appends slots later).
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
  hitFlashTicks: number;
  strikeCooldownTicks: number;
}

export interface GuardianState {
  id: number;
  slotIndex: number;
  label: string;
  glaze: GuardianGlaze;
  x: number;
  y: number;
  baseAngle: number;
  orbitRadius: number;
  radius: number;
  lit: boolean;
  pulseTicks: number;
  lastStrikeTick: number;
}

export interface SwarmerState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTicks: number;
}

export interface TelegraphDummyState {
  id: number;
  x: number;
  y: number;
  radius: number;
  cycleTicks: number;
  cooldownTicks: number;
  windupTicks: number;
  impactTicks: number;
  phase: TelegraphPhase;
}

export interface BurstEffectState {
  id: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  radius: number;
  maxRadius: number;
  ageTicks: number;
  maxAgeTicks: number;
  kind: BurstKind;
}

export interface SimState {
  protocolHash: string;
  tick: number;
  seed: number;
  rngState: number;
  phase: SimPhase;
  nextEntityId: number;
  chorusCharge: number; // [0, guardians.length] sweeping down the line
  chorusLitCount: number;
  totalStrikes: number;
  totalDefeated: number;
  lastStrikeTick: number;
  lastStrikeLitCount: number;
  spawnTimerTicks: number;
  hero: HeroState;
  guardians: GuardianState[];
  swarmers: SwarmerState[];
  telegraphs: TelegraphDummyState[];
  bursts: BurstEffectState[];
}

/**
 * Renderer-agnostic frame snapshot emitted by sim-core (one-way RenderState boundary).
 */
export interface RenderState {
  protocolHash: string;
  tick: number;
  phase: SimPhase;
  arena: {
    halfWidth: number;
    halfHeight: number;
  };
  chorus: {
    charge01: number;
    litCount: number;
    totalSlots: number;
    readyFull: boolean;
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
    hitFlash01: number;
  };
  guardians: Array<{
    id: number;
    slotIndex: number;
    label: string;
    glaze: GuardianGlaze;
    x: number;
    y: number;
    radius: number;
    lit: boolean;
    pulse01: number;
  }>;
  swarmers: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    hpRatio: number;
    hitFlash01: number;
  }>;
  telegraphs: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    phase: TelegraphPhase;
    progress01: number;
  }>;
  bursts: Array<{
    id: number;
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    radius: number;
    maxRadius: number;
    alpha01: number;
    kind: BurstKind;
  }>;
  hud: {
    totalStrikes: number;
    totalDefeated: number;
    heroCracks: number;
    maxCracks: number;
    lastStrikeLitCount: number;
  };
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
