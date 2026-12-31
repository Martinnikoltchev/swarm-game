export const SIM_PROTOCOL_HASH = 'sunglaze-v0.1.0-det1';
export const SAVE_VERSION = 1;
export const TICK_HZ = 60;
export const FIXED_DT = 1 / TICK_HZ;

export const ARENA_HALF_W = 480;
export const ARENA_HALF_H = 300;
export const HERO_RADIUS = 16;
export const MAX_HERO_CRACKS = 4;

export type SimPhase = 'playing' | 'lost';
export type GuardianRole = 'bulwark' | 'lance';

export interface PlayerInput {
  moveX: number;
  moveY: number;
  strike: boolean;
  restart: boolean;
}

export interface HeroState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  radius: number;
  cracks: number;
  maxCracks: number;
  invulnTicks: number;
  hitFlashTicks: number;
  strikeFlashTicks: number;
}

export interface GuardianState {
  id: number;
  slotIndex: number; // 0 = Slot 1 (opener), 1 = Slot 2 (closer)
  role: GuardianRole;
  name: string;
  glazeColor: string;
  homeAngle: number; // Perimeter sector anchor around Hero
  x: number;
  y: number;
  aimAngle: number;
  recoil: number; // 0..1 cosmetic impulse tracked deterministically
  lastStrikeTick: number;
}

export interface EnemyState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  hitFlashTicks: number;
}

export interface PickupState {
  id: number;
  x: number;
  y: number;
  value: number;
  ageTicks: number;
}

export interface StrikeBurst {
  id: number;
  kind: 'hero-pulse' | 'bulwark-arc' | 'lance-beam';
  x: number;
  y: number;
  angle: number;
  range: number;
  halfArc: number;
  width: number;
  color: string;
  ageTicks: number;
  maxTicks: number;
}

export interface ShardParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ageTicks: number;
  maxTicks: number;
}

export interface ChorusState {
  /** Smoothly advances from 0 to guardianCount. Starts fully lit at tick 0. */
  charge: number;
  maxCharge: number;
  /** Lit slots ready to fire right now (floor(charge)). */
  litSlots: number;
  /** Per-slot charge rate bonus while active threats press near. */
  lastStrikeTick: number;
  lastStrikeLitSlots: number;
  strikeCount: number;
  fullChorusCount: number;
}

export interface SimState {
  protocolHash: string;
  seed: number;
  rngState: number;
  tick: number;
  elapsedSec: number;
  phase: SimPhase;
  hitStopTicks: number;
  screenShake: number; // Decaying scalar rendered purely cosmetically
  nextEntityId: number;
  spawnTimer: number;
  kills: number;
  dropsCollected: number;
  lastDamageTick: number;
  hero: HeroState;
  chorus: ChorusState;
  guardians: GuardianState[];
  enemies: EnemyState[];
  pickups: PickupState[];
  bursts: StrikeBurst[];
  particles: ShardParticle[];
}

export interface SaveEnvelope {
  save_version: number;
  sim_protocol_hash: string;
  state: SimState;
}

export interface ReplayCheckpoint {
  tick: number;
  hash: string;
}

export interface ReplayData {
  schema_version: number;
  sim_protocol_hash: string;
  seed: number;
  frames: PlayerInput[];
  expected_final_hash?: string;
  checkpoints?: ReplayCheckpoint[];
}

export interface ReplayRunResult {
  protocolHash: string;
  seed: number;
  ticksRun: number;
  finalHash: string;
  checkpoints: ReplayCheckpoint[];
  phase: SimPhase;
  kills: number;
  dropsCollected: number;
  heroCracks: number;
  strikeCount: number;
  fullChorusCount: number;
  elapsedSec: number;
}

/** Pure renderer-agnostic snapshot emitted by sim-core (Zero DOM/engine types). */
export interface RenderState {
  protocolHash: string;
  tick: number;
  elapsedSec: number;
  phase: SimPhase;
  arenaHalfW: number;
  arenaHalfH: number;
  screenShake: number;
  kills: number;
  dropsCollected: number;
  enemyCount: number;
  lastHash: string;
  hero: {
    x: number;
    y: number;
    facing: number;
    radius: number;
    cracks: number;
    maxCracks: number;
    invulnerable: boolean;
    hitFlash: number;
    strikeFlash: number;
  };
  chorus: {
    charge: number;
    maxCharge: number;
    litSlots: number;
    fullReady: boolean;
    lastStrikeLitSlots: number;
    strikeCount: number;
    fullChorusCount: number;
  };
  guardians: Array<{
    id: number;
    slotIndex: number;
    role: GuardianRole;
    name: string;
    glazeColor: string;
    x: number;
    y: number;
    aimAngle: number;
    lit: boolean;
    chargeFraction: number;
    recoil: number;
  }>;
  enemies: Array<{
    id: number;
    x: number;
    y: number;
    facing: number;
    radius: number;
    hpRatio: number;
    hitFlash: number;
    nearHero: boolean;
  }>;
  pickups: Array<{
    id: number;
    x: number;
    y: number;
    pulse: number;
  }>;
  bursts: Array<{
    id: number;
    kind: 'hero-pulse' | 'bulwark-arc' | 'lance-beam';
    x: number;
    y: number;
    angle: number;
    range: number;
    halfArc: number;
    width: number;
    color: string;
    progress: number;
  }>;
  particles: Array<{
    id: number;
    x: number;
    y: number;
    size: number;
    color: string;
    alpha: number;
  }>;
}
