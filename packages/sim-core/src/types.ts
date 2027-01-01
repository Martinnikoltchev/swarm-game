export type SimPhase = 'running' | 'paused' | 'level_up' | 'kiln' | 'lost' | 'victory';

export type BandId = 'vanguard' | 'bastion';

export type ChorusMode = 'chorus' | 'flat_cooldown';

export type EconomyMode = 'kiln_tier' | 'surge_interest';

export type GuardianKind = 'lion' | 'crane' | 'boar' | 'owl' | 'ibis' | 'tortoise';

export type GuardianGlaze = 'cobalt' | 'celadon' | 'ochre' | 'plum' | 'indigo' | 'jade';

export type PayloadId =
  | 'crescendo_echo'
  | 'breaker_wedge'
  | 'seeded_burst'
  | 'tempo_spark'
  | 'twin_arc'
  | 'resin_coat'
  | 'kiln_ember'
  | 'tide_surge';

export type EnemyRole = 'swarmer' | 'thrower' | 'heavy' | 'boss';

export type EnemyIntent = 'move' | 'windup' | 'recover' | 'stagger';

export type LossCause = 'swarmer' | 'thrower' | 'heavy' | 'boss';

export type DropKind = 'xp' | 'gold' | 'shard';

export type BurstKind =
  | 'hero_strike'
  | 'guardian_cleave'
  | 'guardian_lance'
  | 'guardian_ram'
  | 'guardian_volley'
  | 'guardian_boomerang'
  | 'guardian_pulse'
  | 'pillar_echo'
  | 'kiln_bell'
  | 'gild_fuse'
  | 'combo_flash_kiln'
  | 'combo_steam'
  | 'combo_brittle'
  | 'seed_pop'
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
  | 'auto_boomerang'
  | 'auto_pulse'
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
  | 'band_switch'
  | 'pickup_xp'
  | 'pickup_gold'
  | 'pickup_shard'
  | 'level_up'
  | 'kiln_ready'
  | 'kiln_open'
  | 'kiln_roll'
  | 'kiln_lock'
  | 'shard_reroll'
  | 'piece_buy'
  | 'guardian_sell'
  | 'guardian_gild_fuse'
  | 'pillar_echo'
  | 'combo_flash_kiln'
  | 'combo_steam'
  | 'combo_brittle'
  | 'seed_pop'
  | 'boss_arrive'
  | 'boss_break'
  | 'victory';

export interface SoundEvent {
  kind: SoundEventKind;
  intensity: number; // [0, 1]
}

export interface SimInitOptions {
  bandId?: BandId;
  chorusMode?: ChorusMode;
  economyMode?: EconomyMode;
  startingGuardians?: 0 | 2;
  bossArrivalSec?: number;
}

export interface NormalizedSimOptions {
  bandId: BandId;
  chorusMode: ChorusMode;
  economyMode: EconomyMode;
  startingGuardians: 0 | 2;
  bossArrivalSec: number;
}

export type DraftTargetRef =
  | { kind: 'guardian'; slotIndex: number }
  | { kind: 'hero' }
  | { kind: 'sideboard'; sideboardIndex: number };

export type DraftCommand =
  | {
      type: 'level_pick';
      cardIndex: number;
      target: DraftTargetRef;
      replacePayloadIndex?: number;
    }
  | {
      type: 'shard_reroll';
      cardIndex: number;
    }
  | {
      type: 'kiln_buy';
      cardIndex: number;
      replaceSlotIndex?: number;
      toSideboard?: boolean;
    }
  | {
      type: 'kiln_roll';
    }
  | {
      type: 'line_swap';
      indexA: number;
      indexB: number;
    }
  | {
      type: 'sideboard_swap_guardian';
      sideboardIndex: number;
      activeSlotIndex: number;
    }
  | {
      type: 'sideboard_mount_payload';
      sideboardIndex: number;
      target: DraftTargetRef;
      replacePayloadIndex?: number;
    }
  | {
      type: 'kiln_toggle_lock';
    }
  | {
      type: 'kiln_sell_guardian';
      source: 'active' | 'sideboard';
      index: number;
    }
  | {
      type: 'kiln_close';
    };

/**
 * Canonical per-player input snapshot quantized before entering the simulation.
 * New v3 fields (`interact`, `draftCmd`) stay optional so v2-shaped minimal frames work cleanly.
 */
export interface PlayerSlotInput {
  moveX: number;
  moveY: number;
  strike: boolean;
  togglePause: boolean;
  restart: boolean;
  bandSelect?: 0 | 1 | 2;
  interact?: boolean;
  draftCmd?: DraftCommand | null;
}

/**
 * Slot-extensible per-tick input frame (solo uses slot 0 in v0.3; co-op appends slots later).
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
  payloads: PayloadId[];
}

export interface GuardianState {
  id: number;
  slotIndex: number;
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  pieces: number; // 1, 2, or 3 (3 = Gild-Fused)
  gilded: boolean;
  maxPayloadSlots: number; // 1 at Piece 1, 2 at Piece 2/3
  payloads: PayloadId[];
  x: number;
  y: number;
  baseAngle: number;
  orbitRadius: number;
  radius: number;
  facingX: number;
  facingY: number;
  lit: boolean;
  chargeFraction: number;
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

export interface ReserveGuardianData {
  kind: GuardianKind;
  pieces: number;
  gilded: boolean;
  payloads: PayloadId[];
}

export type SideboardSlot =
  | { kind: 'empty' }
  | { kind: 'payload'; payloadId: PayloadId }
  | { kind: 'guardian'; guardian: ReserveGuardianData };

export interface DropState {
  id: number;
  kind: DropKind;
  x: number;
  y: number;
  amount: number;
  ageTicks: number;
}

export interface KilnState {
  id: number;
  x: number;
  y: number;
  radius: number;
  dwellTicks: number;
}

export interface PillarState {
  id: number;
  x: number;
  y: number;
  radius: number;
  cooldownTicks: number;
  pulseTicks: number;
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
  attackPattern: number; // used by boss to alternate slam ring vs sweep arc
  shardInterruptDropped: boolean;
  bossBreakPhase: number; // 0 = intact, 1 = 66% popped, 2 = 33% popped
  resinTicks: number;
  emberTicks: number;
  tideTicks: number;
  brittleTicks: number;
  seedCount: number;
  seedTickCooldown: number;
}

export interface HazardRingState {
  id: number;
  sourceEnemyId: number;
  x: number;
  y: number;
  radius: number;
  ageTicks: number;
  maxAgeTicks: number;
  fromBoss: boolean;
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
  gilded: boolean;
}

export interface PendingLevelUpState {
  level: number;
  cards: PayloadId[];
}

export interface PendingKilnState {
  tier: number;
  cards: Array<GuardianKind | null>;
  locked: boolean;
  stipendBase: number;
  interestBonus: number;
  kilnId: number;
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
  economyMode: EconomyMode;
  startingGuardians: 0 | 2;
  bossPreHeatSec: number;
  bossArrivalSec: number;
  bossPreHeatTriggered: boolean;
  bossSpawned: boolean;
  bossDefeated: boolean;
  nextEntityId: number;
  chorusCharge: number;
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
  totalGildFused: number;
  totalPivots: number;
  totalShardsSpent: number;
  totalCrisisKilns: number;
  totalCombos: number;
  totalPillarEchoes: number;
  lastStrikeTick: number;
  lastStrikeLitCount: number;
  lossCause: LossCause | null;
  swarmerSpawnTimerTicks: number;
  throwerSpawnTimerTicks: number;
  heavySpawnTimerTicks: number;
  // Progression & Economy
  level: number;
  xp: number;
  nextLevelXp: number;
  pendingLevelUps: number;
  gold: number;
  shards: number;
  kilnTier: number;
  kilnHeat01: number;
  kilnHot: boolean;
  kilnLocked: boolean;
  kilnSavedCards: Array<GuardianKind | null> | null;
  kilnCrisisContributed: boolean;
  kilnBreatherTicks: number;
  pendingLevelUp: PendingLevelUpState | null;
  pendingKiln: PendingKilnState | null;
  sideboard: SideboardSlot[];
  kilns: KilnState[];
  pillars: PillarState[];
  drops: DropState[];
  hero: HeroState;
  guardians: GuardianState[];
  enemies: EnemyState[];
  hazards: HazardRingState[];
  bursts: BurstEffectState[];
  tickEvents: SoundEvent[];
}

export interface RenderState {
  protocolHash: string;
  tick: number;
  elapsedSec: number;
  phase: SimPhase;
  bandId: BandId;
  chorusMode: ChorusMode;
  economyMode: EconomyMode;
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
  boss: {
    preHeatSec: number;
    arrivalSec: number;
    progress01: number;
    spawned: boolean;
    defeated: boolean;
    hpRatio: number;
  };
  economy: {
    level: number;
    xp: number;
    nextLevelXp: number;
    gold: number;
    shards: number;
    kilnTier: number;
    kilnHeat01: number;
    kilnHot: boolean;
    kilnLocked: boolean;
    canSellActive: boolean;
    sellRefundPerPiece: number;
    canAffordPiece: boolean;
    needsRepair: boolean;
    pieceCost: number;
    rollCost: number;
  };
  kilns: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    heat01: number;
    hot: boolean;
    dwell01: number;
  }>;
  pillars: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    ready01: number;
    pulse01: number;
  }>;
  drops: Array<{
    id: number;
    kind: DropKind;
    x: number;
    y: number;
    amount: number;
    bob01: number;
  }>;
  sideboard: SideboardSlot[];
  pendingLevelUp: PendingLevelUpState | null;
  pendingKiln: PendingKilnState | null;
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
    payloads: PayloadId[];
  };
  guardians: Array<{
    id: number;
    slotIndex: number;
    kind: GuardianKind;
    label: string;
    glaze: GuardianGlaze;
    pieces: number;
    gilded: boolean;
    maxPayloadSlots: number;
    payloads: PayloadId[];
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
    attackPattern: number;
    interruptibleNow: boolean;
    resin: boolean;
    ember: boolean;
    tide: boolean;
    brittle: boolean;
    seedCount: number;
  }>;
  hazards: Array<{
    id: number;
    x: number;
    y: number;
    radius: number;
    progress01: number;
    sourceX: number | null;
    sourceY: number | null;
    fromBoss: boolean;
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
    gilded: boolean;
  }>;
  hud: {
    totalStrikes: number;
    totalDefeated: number;
    totalHeavyInterrupts: number;
    totalGuardiansShattered: number;
    totalGildFused: number;
    level: number;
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
