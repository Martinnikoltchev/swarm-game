export type SimPhase = 'title' | 'playing' | 'level_up' | 'kiln' | 'paused' | 'lost' | 'victory';

export type BandId = 'vanguard' | 'bastion';

export type ChorusMode = 'chorus' | 'flat_cooldown';

export type EconomyMode = 'kiln_tier' | 'surge_interest';

export type GuardianKind =
  | 'lion'
  | 'crane'
  | 'boar'
  | 'owl'
  | 'ibis'
  | 'tortoise'
  | 'ram'
  | 'falcon'
  | 'cobra'
  | 'stag'
  | 'bull'
  | 'griffin';

export type GuardianGlaze =
  | 'cobalt'
  | 'celadon'
  | 'ochre'
  | 'plum'
  | 'indigo'
  | 'jade'
  | 'slate'
  | 'cerulean'
  | 'teal'
  | 'sage'
  | 'sapphire'
  | 'violet';

export type GuardianFormationRole = 'vanguard' | 'flanker' | 'support';

export type GuardianAttackShape = 'cleave' | 'lance' | 'ram' | 'volley' | 'boomerang' | 'pulse';

export type PayloadId =
  | 'crescendo_echo'
  | 'breaker_wedge'
  | 'seeded_burst'
  | 'tempo_spark'
  | 'twin_arc'
  | 'resin_coat'
  | 'kiln_ember'
  | 'tide_surge';

export type ElementalComboKind = 'flash_kiln' | 'steam' | 'brittle';

export type EnemyRole = 'swarmer' | 'thrower' | 'heavy' | 'boss';

export type EnemyIntent = 'move' | 'windup' | 'recover' | 'stagger';

export type LossCause = 'swarmer' | 'thrower' | 'heavy' | 'boss';

export type DropKind = 'xp' | 'gold' | 'shard';

export type KilnActionKind =
  | 'buy'
  | 'roll'
  | 'lock'
  | 'unlock'
  | 'sell'
  | 'swap'
  | 'shard_reroll'
  | 'close';

/**
 * Authoritative per-tick gameplay events (ZERO cosmetic fields or hex colors).
 * Clients drive all bursts, particles, hit flashes, screen shake, and audio from these events.
 */
export type SimEvent =
  | {
      type: 'run_start';
      tick: number;
      ownerPlayerId: number;
      bandId: BandId;
    }
  | {
      type: 'chorus_pip';
      tick: number;
      ownerPlayerId: number;
      litCount: number;
      standingCount: number;
      isFull: boolean;
    }
  | {
      type: 'chorus_strike';
      tick: number;
      ownerPlayerId: number;
      x: number;
      y: number;
      angle: number;
      radius: number;
      litCount: number;
      isFull: boolean;
      isFlat: boolean;
      isTwinWave: boolean;
      isEcho: boolean;
    }
  | {
      type: 'guardian_attack';
      tick: number;
      ownerPlayerId: number;
      guardianId: number;
      guardianKind: GuardianKind;
      shape: GuardianAttackShape;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      angle: number;
      halfArc: number;
      range: number;
      rayCount: number;
      isAuto: boolean;
      isChorus: boolean;
      isEcho: boolean;
      gilded: boolean;
    }
  | {
      type: 'enemy_hit';
      tick: number;
      ownerPlayerId: number;
      enemyId: number;
      role: EnemyRole;
      x: number;
      y: number;
      damage: number;
      isAuto: boolean;
      isCrit: boolean;
    }
  | {
      type: 'enemy_killed';
      tick: number;
      enemyId: number;
      role: EnemyRole;
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'combo_trigger';
      tick: number;
      ownerPlayerId: number;
      combo: ElementalComboKind;
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'seed_pop';
      tick: number;
      ownerPlayerId: number;
      enemyId: number;
      x: number;
      y: number;
      seeds: number;
      radius: number;
    }
  | {
      type: 'guardian_crack';
      tick: number;
      ownerPlayerId: number;
      guardianId: number;
      guardianKind: GuardianKind;
      x: number;
      y: number;
      cracks: number;
      maxCracks: number;
    }
  | {
      type: 'guardian_shatter';
      tick: number;
      ownerPlayerId: number;
      guardianId: number;
      guardianKind: GuardianKind;
      x: number;
      y: number;
      gilded: boolean;
    }
  | {
      type: 'guardian_reform';
      tick: number;
      ownerPlayerId: number;
      guardianId: number;
      guardianKind: GuardianKind;
      x: number;
      y: number;
    }
  | {
      type: 'hero_crack';
      tick: number;
      ownerPlayerId: number;
      x: number;
      y: number;
      cause: LossCause;
      cracks: number;
      maxCracks: number;
    }
  | {
      type: 'hero_down';
      tick: number;
      ownerPlayerId: number;
      x: number;
      y: number;
      cause: LossCause;
    }
  | {
      type: 'heavy_windup';
      tick: number;
      enemyId: number;
      role: 'heavy' | 'boss';
      x: number;
      y: number;
      targetX: number;
      targetY: number;
    }
  | {
      type: 'heavy_slam';
      tick: number;
      enemyId: number;
      role: 'heavy' | 'boss';
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      angle: number;
      halfArc: number;
      range: number;
    }
  | {
      type: 'heavy_interrupt';
      tick: number;
      ownerPlayerId: number;
      enemyId: number;
      role: 'heavy' | 'boss';
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'thrower_cast';
      tick: number;
      enemyId: number;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      radius: number;
      fromBoss: boolean;
    }
  | {
      type: 'ring_impact';
      tick: number;
      hazardId: number;
      x: number;
      y: number;
      radius: number;
      fromBoss: boolean;
    }
  | {
      type: 'pillar_pulse';
      tick: number;
      ownerPlayerId: number;
      pillarId: number;
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'kiln_ready';
      tick: number;
      kilnTier: number;
    }
  | {
      type: 'kiln_ring';
      tick: number;
      ownerPlayerId: number;
      kilnId: number;
      x: number;
      y: number;
      radius: number;
      kilnTier: number;
    }
  | {
      type: 'kiln_action';
      tick: number;
      ownerPlayerId: number;
      action: KilnActionKind;
    }
  | {
      type: 'level_up';
      tick: number;
      ownerPlayerId: number;
      level: number;
    }
  | {
      type: 'gild_fuse';
      tick: number;
      ownerPlayerId: number;
      guardianId: number;
      guardianKind: GuardianKind;
      x: number;
      y: number;
      radius: number;
    }
  | {
      type: 'boss_arrive';
      tick: number;
      enemyId: number;
      x: number;
      y: number;
    }
  | {
      type: 'boss_break';
      tick: number;
      enemyId: number;
      x: number;
      y: number;
      phase: number;
    }
  | {
      type: 'victory';
      tick: number;
      x: number;
      y: number;
    }
  | {
      type: 'pickup';
      tick: number;
      ownerPlayerId: number;
      kind: DropKind;
      x: number;
      y: number;
      amount: number;
    }
  | {
      type: 'band_switch';
      tick: number;
      ownerPlayerId: number;
      bandId: BandId;
    };

export interface SimInitOptions {
  bandId?: BandId;
  chorusMode?: ChorusMode;
  economyMode?: EconomyMode;
  startingGuardians?: 0 | 2;
  bossArrivalSec?: number;
  playerCount?: 1 | 2 | 3 | 4;
  startAtTitle?: boolean;
  skipTitle?: boolean;
}

export interface NormalizedSimOptions {
  bandId: BandId;
  chorusMode: ChorusMode;
  economyMode: EconomyMode;
  startingGuardians: 0 | 2;
  bossArrivalSec: number;
  playerCount: 1 | 2 | 3 | 4;
  startAtTitle: boolean;
}

export type DraftTargetRef =
  | { kind: 'guardian'; slotIndex: number }
  | { kind: 'hero' }
  | { kind: 'sideboard'; sideboardIndex: number };

export type DraftCommand =
  | {
      type: 'start_run';
      bandId?: BandId;
    }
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
 */
export interface PlayerSlotInput {
  moveX: number;
  moveY: number;
  strike: boolean;
  togglePause: boolean;
  restart: boolean;
  bandSelect?: 0 | 1 | 2;
  interact?: boolean;
  startRun?: boolean;
  draftCmd?: DraftCommand | null;
}

/**
 * Slot-extensible per-tick input frame (supports 1..4 co-op players cleanly).
 */
export interface SimInputFrame {
  players: PlayerSlotInput[];
}

export interface HeroState {
  id: number;
  ownerPlayerId: number;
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
  strikeCooldownTicks: number;
  payloads: PayloadId[];
}

export interface GuardianState {
  id: number;
  ownerPlayerId: number;
  slotIndex: number;
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  pieces: number; // 1, 2, or 3 (3 = Gild-Fused)
  investedGold: number;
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
  invulnTicks: number;
  shattered: boolean;
  reformTicksRemaining: number;
  reformMaxTicks: number;
  autoCooldownTicks: number;
  lastStrikeTick: number;
}

export interface ReserveGuardianData {
  kind: GuardianKind;
  pieces: number;
  investedGold: number;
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
  intent: EnemyIntent;
  actionCooldownTicks: number;
  windupTicks: number;
  windupMaxTicks: number;
  recoverTicks: number;
  targetPlayerId: number | null;
  targetGuardianId: number | null;
  targetX: number;
  targetY: number;
  attackPattern: number;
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

export interface PendingLevelUpState {
  level: number;
  cards: PayloadId[];
}

export interface KilnOfferCard {
  kind: GuardianKind;
  pieces: 1 | 2;
  cost: number;
  sold: boolean;
  lockedFromPrev: boolean;
}

export interface PendingKilnState {
  tier: number;
  cards: KilnOfferCard[];
  locked: boolean;
  rollCost: number;
  stipendBase: number;
  interestBonus: number;
  kilnId: number;
}

export interface PlayerState {
  playerId: number;
  bandId: BandId;
  alive: boolean;
  lossCause: LossCause | null;
  hero: HeroState;
  guardians: GuardianState[];
  chorusCharge: number;
  chorusLitCount: number;
  flatCooldownTicks: number;
  flatCooldownMaxTicks: number;
  lastStrikeTick: number;
  lastStrikeLitCount: number;
  level: number;
  xp: number;
  nextLevelXp: number;
  pendingLevelUps: number;
  gold: number;
  shards: number;
  kilnLocked: boolean;
  kilnSavedCards: Array<KilnOfferCard | null> | null;
  kilnBreatherTicks: number;
  pendingLevelUp: PendingLevelUpState | null;
  pendingKiln: PendingKilnState | null;
  sideboard: SideboardSlot[];
  totalStrikes: number;
  totalHeavyInterrupts: number;
  totalGuardiansShattered: number;
  totalGildFused: number;
  totalPivots: number;
  totalShardsSpent: number;
  totalCombos: number;
  totalPillarEchoes: number;
}

export interface SimState {
  protocolHash: string;
  tick: number;
  elapsedTicks: number;
  seed: number;
  rngState: number;
  phase: SimPhase;
  localPlayerId: number;
  chorusMode: ChorusMode;
  economyMode: EconomyMode;
  startingGuardians: 0 | 2;
  bossPreHeatSec: number;
  bossArrivalSec: number;
  bossPreHeatTriggered: boolean;
  bossSpawned: boolean;
  bossDefeated: boolean;
  nextEntityId: number;
  hitStopTicks: number;
  totalDefeated: number;
  totalCrisisKilns: number;
  lossCause: LossCause | null;
  swarmerSpawnTimerTicks: number;
  throwerSpawnTimerTicks: number;
  heavySpawnTimerTicks: number;
  kilnTier: number;
  kilnHeat01: number;
  kilnHot: boolean;
  kilnCrisisContributed: boolean;
  players: PlayerState[];
  kilns: KilnState[];
  pillars: PillarState[];
  drops: DropState[];
  enemies: EnemyState[];
  hazards: HazardRingState[];
  simEvents: SimEvent[];
}

export interface RenderHeroState {
  id: number;
  ownerPlayerId: number;
  x: number;
  y: number;
  radius: number;
  facingX: number;
  facingY: number;
  crackCount: number;
  maxCracks: number;
  invuln01: number;
  payloads: PayloadId[];
}

export interface RenderGuardianState {
  id: number;
  ownerPlayerId: number;
  slotIndex: number;
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  pieces: number;
  investedGold: number;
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
  invuln01: number;
  shattered: boolean;
  reformProgress01: number;
}

export interface RenderChorusState {
  mode: ChorusMode;
  charge01: number;
  litCount: number;
  totalSlots: number;
  standingSlots: number;
  readyFull: boolean;
  flatReady: boolean;
  flatProgress01: number;
  lastStrikeTick: number;
}

export interface RenderEconomyState {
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
  bundleCost: number;
  rollCost: number;
}

export interface RenderHudState {
  totalStrikes: number;
  totalDefeated: number;
  totalHeavyInterrupts: number;
  totalGuardiansShattered: number;
  totalGildFused: number;
  level: number;
  lastStrikeLitCount: number;
  lossCause: LossCause | null;
}

export interface RenderPlayerState {
  playerId: number;
  bandId: BandId;
  alive: boolean;
  lossCause: LossCause | null;
  hero: RenderHeroState;
  guardians: RenderGuardianState[];
  chorus: RenderChorusState;
  economy: RenderEconomyState;
  sideboard: SideboardSlot[];
  pendingLevelUp: PendingLevelUpState | null;
  pendingKiln: PendingKilnState | null;
  hud: RenderHudState;
}

export interface RenderState {
  protocolHash: string;
  tick: number;
  elapsedSec: number;
  phase: SimPhase;
  simPhase: SimPhase;
  localPlayerId: number;
  bandId: BandId;
  chorusMode: ChorusMode;
  economyMode: EconomyMode;
  arena: {
    halfWidth: number;
    halfHeight: number;
  };
  players: RenderPlayerState[];
  // Local-player convenience projections
  chorus: RenderChorusState;
  economy: RenderEconomyState;
  sideboard: SideboardSlot[];
  pendingLevelUp: PendingLevelUpState | null;
  pendingKiln: PendingKilnState | null;
  hero: RenderHeroState;
  guardians: RenderGuardianState[];
  hud: RenderHudState;
  // Shared world projections
  boss: {
    preHeatSec: number;
    arrivalSec: number;
    progress01: number;
    spawned: boolean;
    defeated: boolean;
    hpRatio: number;
    armored: boolean;
    staggered: boolean;
    breakPhase: number;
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
  }>;
  drops: Array<{
    id: number;
    kind: DropKind;
    x: number;
    y: number;
    amount: number;
    ageTicks: number;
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
    intent: EnemyIntent;
    windupProgress01: number;
    targetPlayerId: number | null;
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
  simEvents: SimEvent[];
}

export interface PreviewTimelineEvent {
  emittedAtCycleTick: number;
  ageTicks: number;
  event: SimEvent;
}

export interface ChorusPreviewState extends RenderState {
  previewCycleTick: number;
  previewTimelineEvents: PreviewTimelineEvent[];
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

export interface SaveSettings {
  muted: boolean;
  masterVolume: number;
}

export interface SaveStats {
  runsPlayed: number;
  runsWon: number;
  totalDefeated: number;
  totalHeavyInterrupts: number;
  totalGildFused: number;
  bestSurvivalSec: number;
  highestLevel: number;
}

export interface SaveEnvelope {
  save_version: number;
  local_profile_id: string;
  metaCurrency: number;
  unlocks: string[];
  highestTier: number;
  stats: SaveStats;
  settings: SaveSettings;
}
