import {
  ARENA_KILNS,
  ARENA_PILLARS,
  ARENA_PROPS,
  BAND_STARTERS,
  COMBAT_CONSTANTS,
  ECONOMY_RULES,
  getXpThresholdForLevel,
} from './catalog.js';
import { executePlayerStrike, updatePlayerBandAndAutos } from './combat.js';
import {
  applyDraftCommand,
  cloneKilnCard,
  cloneSideboardSlot,
  closePlayerKiln,
  createGuardianEntity,
  openNextLevelUp,
  triggerKilnOpen,
} from './draft.js';
import {
  addKilnHeat,
  cleanZero,
  detRoundInt,
  pickNearestAlivePlayer,
  pushSimEvent,
  separateFromObstacles,
  spawnEnemy,
  spawnWaveEnemies,
  updateEnemies,
  updateHazards,
} from './enemies.js';
import { computeStateHash } from './hash.js';
import {
  DET_PI,
  createRng,
  detClamp,
  detCos,
  detHypot,
  detMax,
  detMin,
  detQuantize,
  detSin,
  normalizeSeed,
} from './math-det.js';
import {
  SIM_ARENA_HALF_HEIGHT,
  SIM_ARENA_HALF_WIDTH,
  SIM_FIXED_DT,
  SIM_MAX_PLAYERS,
  SIM_PROTOCOL_HASH,
  SIM_TICK_RATE,
} from './protocol.js';
import { getRenderState } from './render-projection.js';
import { deserializeState, serializeState } from './serialize.js';
import type {
  BandId,
  ChorusMode,
  DraftCommand,
  DraftTargetRef,
  DropState,
  EconomyMode,
  EnemyState,
  GuardianState,
  NormalizedSimOptions,
  PlayerSlotInput,
  PlayerState,
  ReplayCheckpoint,
  ReplayLog,
  ReplayRunResult,
  SimInitOptions,
  SimInputFrame,
  SimState,
} from './types.js';

export { computeStateHash, deserializeState, getRenderState, serializeState };

export function normalizeOptions(opts?: SimInitOptions): NormalizedSimOptions {
  const bandId: BandId = opts?.bandId === 'bastion' ? 'bastion' : 'vanguard';
  const chorusMode: ChorusMode = opts?.chorusMode === 'flat_cooldown' ? 'flat_cooldown' : 'chorus';
  const economyMode: EconomyMode =
    opts?.economyMode === 'kiln_tier' ? 'kiln_tier' : 'surge_interest';
  const startingGuardians: 0 | 2 = opts?.startingGuardians === 0 ? 0 : 2;
  const rawArrival = opts?.bossArrivalSec;
  const bossArrivalSec =
    typeof rawArrival === 'number' &&
    Number.isFinite(rawArrival) &&
    rawArrival >= 20 &&
    rawArrival <= 1200
      ? detRoundInt(rawArrival)
      : ECONOMY_RULES.defaultBossArrivalSec;
  const rawPlayers = opts?.playerCount;
  const playerCount: 1 | 2 | 3 | 4 =
    rawPlayers === 2 || rawPlayers === 3 || rawPlayers === 4 ? rawPlayers : 1;
  const startAtTitle = opts?.startAtTitle === true || opts?.skipTitle === false;

  return {
    bandId,
    chorusMode,
    economyMode,
    startingGuardians,
    bossArrivalSec,
    playerCount,
    startAtTitle,
  };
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
    startRun: false,
    draftCmd: null,
  };
}

export function createIdleInputFrame(playerCount = 1): SimInputFrame {
  const clamped = detClamp(detRoundInt(playerCount), 1, SIM_MAX_PLAYERS);
  const players: PlayerSlotInput[] = [];
  for (let i = 0; i < clamped; i += 1) {
    players.push(createIdlePlayerInput());
  }
  return { players };
}

function sanitizeDraftTarget(raw: unknown): DraftTargetRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (t['kind'] === 'hero') return { kind: 'hero' };
  if (
    t['kind'] === 'guardian' &&
    typeof t['slotIndex'] === 'number' &&
    Number.isInteger(t['slotIndex'])
  ) {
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
  if (type === 'start_run') {
    const cmd: DraftCommand = { type: 'start_run' };
    if (c['bandId'] === 'vanguard' || c['bandId'] === 'bastion') {
      cmd.bandId = c['bandId'];
    }
    return cmd;
  }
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
  if (
    type === 'shard_reroll' &&
    typeof c['cardIndex'] === 'number' &&
    Number.isInteger(c['cardIndex'])
  ) {
    return { type: 'shard_reroll', cardIndex: c['cardIndex'] };
  }
  if (
    type === 'level_pick' &&
    typeof c['cardIndex'] === 'number' &&
    Number.isInteger(c['cardIndex'])
  ) {
    const target = sanitizeDraftTarget(c['target']);
    if (!target) return null;
    const cmd: DraftCommand = { type: 'level_pick', cardIndex: c['cardIndex'], target };
    if (
      typeof c['replacePayloadIndex'] === 'number' &&
      Number.isInteger(c['replacePayloadIndex'])
    ) {
      cmd.replacePayloadIndex = c['replacePayloadIndex'];
    }
    return cmd;
  }
  if (
    type === 'kiln_buy' &&
    typeof c['cardIndex'] === 'number' &&
    Number.isInteger(c['cardIndex'])
  ) {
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
    if (
      typeof c['replacePayloadIndex'] === 'number' &&
      Number.isInteger(c['replacePayloadIndex'])
    ) {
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
    startRun: Boolean(input.startRun),
    draftCmd: sanitizeDraftCmd(input.draftCmd),
  };
}

/**
 * Normalizes a 1..4 player input frame without truncating multiplayer slots.
 */
export function normalizeInputFrame(frame: SimInputFrame | undefined): SimInputFrame {
  if (!frame || !Array.isArray(frame.players) || frame.players.length === 0) {
    return { players: [createIdlePlayerInput()] };
  }
  const count = detMin(frame.players.length, SIM_MAX_PLAYERS);
  const players: PlayerSlotInput[] = [];
  for (let i = 0; i < count; i += 1) {
    players.push(normalizePlayerInput(frame.players[i]));
  }
  return { players };
}

function computePlayerSpawnPosition(playerIndex: number, playerCount: number): { x: number; y: number } {
  if (playerCount <= 1) return { x: 0, y: 0 };
  if (playerCount === 2) {
    return { x: playerIndex === 0 ? -56 : 56, y: 0 };
  }
  const angle = (playerIndex / playerCount) * DET_PI * 2 - DET_PI * 0.5;
  return {
    x: cleanZero(detCos(angle) * 56),
    y: cleanZero(detSin(angle) * 56),
  };
}

function buildStarterGuardians(
  ownerPlayerId: number,
  bandId: BandId,
  chorusMode: ChorusMode,
  startingGuardians: 0 | 2,
  heroX: number,
  heroY: number,
  allocId: () => number,
): GuardianState[] {
  const guardians: GuardianState[] = [];
  if (startingGuardians === 2) {
    const starter = BAND_STARTERS[bandId];
    guardians.push(
      createGuardianEntity(allocId(), ownerPlayerId, 0, starter[0], heroX, heroY, -DET_PI * 0.25),
    );
    guardians.push(
      createGuardianEntity(allocId(), ownerPlayerId, 1, starter[1], heroX, heroY, DET_PI * 0.75),
    );
    if (chorusMode === 'chorus') {
      for (let i = 0; i < guardians.length; i += 1) {
        guardians[i]!.lit = true;
        guardians[i]!.chargeFraction = 1;
      }
    }
  }
  return guardians;
}

function createPlayerState(
  playerId: number,
  playerCount: number,
  opts: NormalizedSimOptions,
  allocId: () => number,
): PlayerState {
  const pos = computePlayerSpawnPosition(playerId, playerCount);
  const heroId = allocId();
  const guardians = buildStarterGuardians(
    playerId,
    opts.bandId,
    opts.chorusMode,
    opts.startingGuardians,
    pos.x,
    pos.y,
    allocId,
  );
  const initialLit = opts.chorusMode === 'chorus' ? guardians.length : 0;

  return {
    playerId,
    bandId: opts.bandId,
    alive: true,
    lossCause: null,
    hero: {
      id: heroId,
      ownerPlayerId: playerId,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: COMBAT_CONSTANTS.heroRadius,
      facingX: 1,
      facingY: 0,
      crackCount: 0,
      maxCracks: COMBAT_CONSTANTS.heroMaxCracks,
      invulnTicks: 0,
      strikeCooldownTicks: 0,
      payloads: [],
    },
    guardians,
    chorusCharge: initialLit,
    chorusLitCount: initialLit,
    flatCooldownTicks: 0,
    flatCooldownMaxTicks: COMBAT_CONSTANTS.flatCooldownMaxTicks,
    lastStrikeTick: -100,
    lastStrikeLitCount: 0,
    level: 1,
    xp: 0,
    nextLevelXp: getXpThresholdForLevel(1),
    pendingLevelUps: 0,
    gold: ECONOMY_RULES.startingGold,
    shards: 0,
    kilnLocked: false,
    kilnSavedCards: null,
    kilnBreatherTicks: 0,
    pendingLevelUp: null,
    pendingKiln: null,
    sideboard: [{ kind: 'empty' }, { kind: 'empty' }, { kind: 'empty' }],
    totalStrikes: 0,
    totalHeavyInterrupts: 0,
    totalGuardiansShattered: 0,
    totalGildFused: 0,
    totalPivots: 0,
    totalShardsSpent: 0,
    totalCombos: 0,
    totalPillarEchoes: 0,
  };
}

function createInitialStateInternal(seedInput: number, opts: NormalizedSimOptions): SimState {
  const seed = normalizeSeed(seedInput);
  const rng = createRng(seed);
  let nextEntityId = 1;
  const allocId = (): number => nextEntityId++;

  const players: PlayerState[] = [];
  for (let pi = 0; pi < opts.playerCount; pi += 1) {
    players.push(createPlayerState(pi, opts.playerCount, opts, allocId));
  }

  // Reserve clean entity IDs before spawning opening enemies
  if (nextEntityId < 40) nextEntityId = 40;

  const enemies: EnemyState[] = [];
  const openingPacks: Array<[number, number]> = [
    [-390, -210],
    [-345, -160],
    [-425, -110],
    [380, -195],
    [435, -135],
    [340, -105],
    [-255, 290],
    [265, 285],
  ];
  for (let i = 0; i < openingPacks.length; i += 1) {
    const [rx, ry] = openingPacks[i]!;
    enemies.push(spawnEnemy(rng, allocId(), 'swarmer', 0, 0, { x: rx, y: ry }));
  }
  enemies.push(
    spawnEnemy(rng, allocId(), 'thrower', 0, 0, {
      x: -400,
      y: -290,
    }),
  );

  const preHeatLead = opts.bossArrivalSec >= 120 ? 35 : 25;
  const bossPreHeatSec = detMax(10, opts.bossArrivalSec - preHeatLead);

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: 0,
    elapsedTicks: 0,
    seed,
    rngState: rng.state,
    phase: opts.startAtTitle ? 'title' : 'playing',
    localPlayerId: 0,
    chorusMode: opts.chorusMode,
    economyMode: opts.economyMode,
    startingGuardians: opts.startingGuardians,
    bossPreHeatSec,
    bossArrivalSec: opts.bossArrivalSec,
    bossPreHeatTriggered: false,
    bossSpawned: false,
    bossDefeated: false,
    nextEntityId,
    hitStopTicks: 0,
    totalDefeated: 0,
    totalCrisisKilns: 0,
    lossCause: null,
    swarmerSpawnTimerTicks: 60,
    throwerSpawnTimerTicks: 340,
    heavySpawnTimerTicks: 300,
    kilnTier: 0,
    kilnHeat01: 0,
    kilnHot: false,
    kilnCrisisContributed: false,
    players,
    kilns: ARENA_KILNS.map((k) => ({ id: k.id, x: k.x, y: k.y, radius: k.radius, dwellTicks: 0 })),
    pillars: ARENA_PILLARS.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      radius: p.radius,
      cooldownTicks: 0,
    })),
    drops: [],
    enemies,
    hazards: [],
    simEvents: [],
  };
}

export function createInitialState(seedInput: number, options?: SimInitOptions): SimState {
  return createInitialStateInternal(seedInput, normalizeOptions(options));
}

function clonePlayerState(p: PlayerState): PlayerState {
  return {
    playerId: p.playerId,
    bandId: p.bandId,
    alive: p.alive,
    lossCause: p.lossCause,
    hero: { ...p.hero, payloads: [...p.hero.payloads] },
    guardians: p.guardians.map((g) => ({ ...g, payloads: [...g.payloads] })),
    chorusCharge: p.chorusCharge,
    chorusLitCount: p.chorusLitCount,
    flatCooldownTicks: p.flatCooldownTicks,
    flatCooldownMaxTicks: p.flatCooldownMaxTicks,
    lastStrikeTick: p.lastStrikeTick,
    lastStrikeLitCount: p.lastStrikeLitCount,
    level: p.level,
    xp: p.xp,
    nextLevelXp: p.nextLevelXp,
    pendingLevelUps: p.pendingLevelUps,
    gold: p.gold,
    shards: p.shards,
    kilnLocked: p.kilnLocked,
    kilnSavedCards: p.kilnSavedCards
      ? p.kilnSavedCards.map((c) => (c === null ? null : cloneKilnCard(c)))
      : null,
    kilnBreatherTicks: p.kilnBreatherTicks,
    pendingLevelUp: p.pendingLevelUp
      ? { level: p.pendingLevelUp.level, cards: [...p.pendingLevelUp.cards] }
      : null,
    pendingKiln: p.pendingKiln
      ? {
          tier: p.pendingKiln.tier,
          cards: p.pendingKiln.cards.map(cloneKilnCard),
          locked: p.pendingKiln.locked,
          rollCost: p.pendingKiln.rollCost,
          stipendBase: p.pendingKiln.stipendBase,
          interestBonus: p.pendingKiln.interestBonus,
          kilnId: p.pendingKiln.kilnId,
        }
      : null,
    sideboard: p.sideboard.map(cloneSideboardSlot),
    totalStrikes: p.totalStrikes,
    totalHeavyInterrupts: p.totalHeavyInterrupts,
    totalGuardiansShattered: p.totalGuardiansShattered,
    totalGildFused: p.totalGildFused,
    totalPivots: p.totalPivots,
    totalShardsSpent: p.totalShardsSpent,
    totalCombos: p.totalCombos,
    totalPillarEchoes: p.totalPillarEchoes,
  };
}

export function cloneState(state: SimState): SimState {
  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    elapsedTicks: state.elapsedTicks,
    seed: state.seed,
    rngState: state.rngState,
    phase: state.phase,
    localPlayerId: state.localPlayerId,
    chorusMode: state.chorusMode,
    economyMode: state.economyMode,
    startingGuardians: state.startingGuardians,
    bossPreHeatSec: state.bossPreHeatSec,
    bossArrivalSec: state.bossArrivalSec,
    bossPreHeatTriggered: state.bossPreHeatTriggered,
    bossSpawned: state.bossSpawned,
    bossDefeated: state.bossDefeated,
    nextEntityId: state.nextEntityId,
    hitStopTicks: state.hitStopTicks,
    totalDefeated: state.totalDefeated,
    totalCrisisKilns: state.totalCrisisKilns,
    lossCause: state.lossCause,
    swarmerSpawnTimerTicks: state.swarmerSpawnTimerTicks,
    throwerSpawnTimerTicks: state.throwerSpawnTimerTicks,
    heavySpawnTimerTicks: state.heavySpawnTimerTicks,
    kilnTier: state.kilnTier,
    kilnHeat01: state.kilnHeat01,
    kilnHot: state.kilnHot,
    kilnCrisisContributed: state.kilnCrisisContributed,
    players: state.players.map(clonePlayerState),
    kilns: state.kilns.map((k) => ({ ...k })),
    pillars: state.pillars.map((p) => ({ ...p })),
    drops: state.drops.map((d) => ({ ...d })),
    enemies: state.enemies.map((e) => ({ ...e })),
    hazards: state.hazards.map((h) => ({ ...h })),
    simEvents: [],
  };
}

function applyBandSelectionOnTitle(next: SimState, player: PlayerState, bandId: BandId): void {
  if (player.bandId === bandId) return;
  player.bandId = bandId;
  player.guardians = buildStarterGuardians(
    player.playerId,
    bandId,
    next.chorusMode,
    next.startingGuardians,
    player.hero.x,
    player.hero.y,
    () => next.nextEntityId++,
  );
  const initialLit = next.chorusMode === 'chorus' ? player.guardians.length : 0;
  player.chorusCharge = initialLit;
  player.chorusLitCount = initialLit;
}

/**
 * Pure fixed-timestep simulation step. Never mutates `state`.
 */
export function stepSim(state: SimState, rawInput: SimInputFrame): SimState {
  const input = normalizeInputFrame(rawInput);
  const p0Input = input.players[0]!;
  const p0Band = state.players[0]?.bandId ?? 'vanguard';

  // Title phase: zero simulation ticks, zero AFK death; transitions cleanly on `start_run` / `startRun`.
  if (state.phase === 'title') {
    const next = cloneState(state);
    let started = false;
    for (let pi = 0; pi < next.players.length; pi += 1) {
      const player = next.players[pi]!;
      const pInput = input.players[pi] ?? createIdlePlayerInput();
      if (pInput.bandSelect === 1 || pInput.bandSelect === 2) {
        const chosen: BandId = pInput.bandSelect === 1 ? 'vanguard' : 'bastion';
        applyBandSelectionOnTitle(next, player, chosen);
        pushSimEvent(next, {
          type: 'band_switch',
          tick: next.tick,
          ownerPlayerId: player.playerId,
          bandId: chosen,
        });
      }
      if (pInput.draftCmd?.type === 'start_run' || pInput.startRun) {
        if (pInput.draftCmd?.type === 'start_run' && pInput.draftCmd.bandId) {
          applyBandSelectionOnTitle(next, player, pInput.draftCmd.bandId);
        }
        started = true;
      }
    }
    if (started) {
      next.phase = 'playing';
      for (let pi = 0; pi < next.players.length; pi += 1) {
        const p = next.players[pi]!;
        pushSimEvent(next, {
          type: 'run_start',
          tick: next.tick,
          ownerPlayerId: p.playerId,
          bandId: p.bandId,
        });
      }
    }
    return next;
  }

  // Restart or mid-run band switch (restarts cleanly into 'playing')
  if (p0Input.restart || p0Input.bandSelect === 1 || p0Input.bandSelect === 2) {
    const nextBand: BandId =
      p0Input.bandSelect === 1 ? 'vanguard' : p0Input.bandSelect === 2 ? 'bastion' : p0Band;
    const playerCount = detClamp(state.players.length, 1, SIM_MAX_PLAYERS) as 1 | 2 | 3 | 4;
    const restarted = createInitialStateInternal(state.seed, {
      bandId: nextBand,
      chorusMode: state.chorusMode,
      economyMode: state.economyMode,
      startingGuardians: state.startingGuardians,
      bossArrivalSec: state.bossArrivalSec,
      playerCount,
      startAtTitle: false,
    });
    restarted.localPlayerId = detClamp(state.localPlayerId, 0, restarted.players.length - 1);
    if (p0Input.bandSelect === 1 || p0Input.bandSelect === 2) {
      pushSimEvent(restarted, {
        type: 'band_switch',
        tick: 0,
        ownerPlayerId: 0,
        bandId: nextBand,
      });
    }
    return restarted;
  }

  const next = cloneState(state);
  const rng = { state: next.rngState };

  // Level-Up / Hot Kiln paused draft phases (per-player trays supported in 1..4P)
  if (next.phase === 'level_up' || next.phase === 'kiln') {
    for (let pi = 0; pi < next.players.length; pi += 1) {
      const player = next.players[pi]!;
      const pInput = input.players[pi] ?? createIdlePlayerInput();
      if (pInput.draftCmd) {
        applyDraftCommand(next, player, pInput.draftCmd, rng);
      } else if (next.phase === 'kiln' && pInput.togglePause && player.pendingKiln !== null) {
        closePlayerKiln(next, player);
      }
    }

    if (next.phase === 'level_up') {
      const anyOpen = next.players.some((p) => p.pendingLevelUp !== null);
      if (!anyOpen) {
        next.phase = 'playing';
      }
    } else if (next.phase === 'kiln') {
      const anyOpen = next.players.some((p) => p.pendingKiln !== null);
      if (!anyOpen) {
        next.phase = 'playing';
      }
    }

    next.rngState = rng.state >>> 0;
    return next;
  }

  if (p0Input.togglePause && next.phase !== 'lost' && next.phase !== 'victory') {
    next.phase = next.phase === 'paused' ? 'playing' : 'paused';
    next.rngState = rng.state >>> 0;
    return next;
  }

  if (next.phase !== 'playing') {
    return next;
  }

  next.tick += 1;

  for (let pi = 0; pi < next.players.length; pi += 1) {
    const p = next.players[pi]!;
    if (p.kilnBreatherTicks > 0) p.kilnBreatherTicks -= 1;
  }

  if (next.hitStopTicks > 0) {
    next.hitStopTicks -= 1;
    next.rngState = rng.state >>> 0;
    return next;
  }

  next.elapsedTicks += 1;
  const elapsedSec = next.elapsedTicks * SIM_FIXED_DT;

  // 1. Hero movement + pillar collision + bounds across all alive players
  for (let pi = 0; pi < next.players.length; pi += 1) {
    const player = next.players[pi]!;
    if (!player.alive) continue;
    const pInput = input.players[pi] ?? createIdlePlayerInput();
    const hero = player.hero;
    const moveLen = detHypot(pInput.moveX, pInput.moveY);
    if (moveLen > 0.01) {
      hero.vx = cleanZero(hero.vx + pInput.moveX * COMBAT_CONSTANTS.heroAccel * SIM_FIXED_DT);
      hero.vy = cleanZero(hero.vy + pInput.moveY * COMBAT_CONSTANTS.heroAccel * SIM_FIXED_DT);
      hero.facingX = cleanZero(pInput.moveX / moveLen);
      hero.facingY = cleanZero(pInput.moveY / moveLen);
    } else {
      const speed = detHypot(hero.vx, hero.vy);
      const drop = COMBAT_CONSTANTS.heroDrag * SIM_FIXED_DT;
      if (speed <= drop || speed < 1e-6) {
        hero.vx = 0;
        hero.vy = 0;
      } else {
        const factor = (speed - drop) / speed;
        hero.vx = cleanZero(hero.vx * factor);
        hero.vy = cleanZero(hero.vy * factor);
      }
    }

    const heroSpeed = detHypot(hero.vx, hero.vy);
    if (heroSpeed > COMBAT_CONSTANTS.heroMaxSpeed) {
      const scale = COMBAT_CONSTANTS.heroMaxSpeed / heroSpeed;
      hero.vx = cleanZero(hero.vx * scale);
      hero.vy = cleanZero(hero.vy * scale);
    }

    const maxX = SIM_ARENA_HALF_WIDTH - hero.radius - 10;
    const maxY = SIM_ARENA_HALF_HEIGHT - hero.radius - 10;
    hero.x = detClamp(hero.x + hero.vx * SIM_FIXED_DT, -maxX, maxX);
    hero.y = detClamp(hero.y + hero.vy * SIM_FIXED_DT, -maxY, maxY);
    separateFromObstacles(hero, next.pillars, next.kilns, ARENA_PROPS);
    hero.x = detClamp(hero.x, -maxX, maxX);
    hero.y = detClamp(hero.y, -maxY, maxY);

    if (hero.invulnTicks > 0) hero.invulnTicks -= 1;
    if (hero.strikeCooldownTicks > 0) hero.strikeCooldownTicks -= 1;
  }

  // 2. Walk-to-pickup drops (collected by nearest alive player; zero infinite vacuum)
  const survivingDrops: DropState[] = [];
  for (let i = 0; i < next.drops.length; i += 1) {
    const d = next.drops[i]!;
    d.ageTicks += 1;
    const collector = pickNearestAlivePlayer(next.players, d.x, d.y);
    if (collector) {
      const dx = collector.hero.x - d.x;
      const dy = collector.hero.y - d.y;
      const dist = detHypot(dx, dy);
      if (dist <= COMBAT_CONSTANTS.heroCollectRadius) {
        pushSimEvent(next, {
          type: 'pickup',
          tick: next.tick,
          ownerPlayerId: collector.playerId,
          kind: d.kind,
          x: d.x,
          y: d.y,
          amount: d.amount,
        });
        if (d.kind === 'xp') {
          collector.xp += d.amount;
          while (collector.xp >= collector.nextLevelXp) {
            collector.xp -= collector.nextLevelXp;
            collector.level += 1;
            collector.nextLevelXp = getXpThresholdForLevel(collector.level);
            collector.pendingLevelUps += 1;
          }
        } else if (d.kind === 'gold') {
          collector.gold += d.amount;
        } else {
          collector.shards += d.amount;
        }
        continue;
      }
      if (dist <= COMBAT_CONSTANTS.heroPickupRadius && dist > 1e-4) {
        const pull = (1 - dist / COMBAT_CONSTANTS.heroPickupRadius) * 290 + 85;
        d.x = cleanZero(d.x + (dx / dist) * pull * SIM_FIXED_DT);
        d.y = cleanZero(d.y + (dy / dist) * pull * SIM_FIXED_DT);
      }
    }
    if (d.ageTicks < 60 * 50) {
      survivingDrops.push(d);
    }
  }
  next.drops = survivingDrops;

  let openedLevelUp = false;
  for (let pi = 0; pi < next.players.length; pi += 1) {
    const p = next.players[pi]!;
    if (p.pendingLevelUps > 0 && p.pendingLevelUp === null) {
      openNextLevelUp(next, p, rng);
      openedLevelUp = true;
    }
  }
  if (openedLevelUp) {
    next.rngState = rng.state >>> 0;
    return next;
  }

  // 3. Resonant Pillars cooldowns + Shared Hot Kiln heat / Boss pre-heat / Boss arrival
  for (let i = 0; i < next.pillars.length; i += 1) {
    const p = next.pillars[i]!;
    if (p.cooldownTicks > 0) p.cooldownTicks -= 1;
  }

  if (!next.kilnHot) {
    const warmSec =
      ECONOMY_RULES.kilnWarmSecByTier[
        detMin(next.kilnTier, ECONOMY_RULES.kilnWarmSecByTier.length - 1)
      ] ?? 48;
    addKilnHeat(next, SIM_FIXED_DT / warmSec, false);
  }
  if (!next.bossPreHeatTriggered && elapsedSec >= next.bossPreHeatSec) {
    next.bossPreHeatTriggered = true;
    addKilnHeat(next, 1, false);
  }
  if (!next.bossSpawned && elapsedSec >= next.bossArrivalSec) {
    next.bossSpawned = true;
    const anchor = next.players.find((p) => p.alive) ?? next.players[0]!;
    const boss = spawnEnemy(rng, next.nextEntityId++, 'boss', anchor.hero.x, anchor.hero.y, {
      x: 0,
      y: -SIM_ARENA_HALF_HEIGHT + COMBAT_CONSTANTS.bossRadius + 24,
    });
    next.enemies.push(boss);
    pushSimEvent(next, {
      type: 'boss_arrive',
      tick: next.tick,
      enemyId: boss.id,
      x: boss.x,
      y: boss.y,
    });
  }

  // Check Hot Kiln ringing (explicit interact button OR 0.45s stand-in dwell)
  if (next.kilnHot) {
    for (let ki = 0; ki < next.kilns.length; ki += 1) {
      const k = next.kilns[ki]!;
      let insidePlayer: PlayerState | undefined;
      let interactPressed = false;
      for (let pi = 0; pi < next.players.length; pi += 1) {
        const p = next.players[pi]!;
        if (!p.alive) continue;
        const dist = detHypot(p.hero.x - k.x, p.hero.y - k.y);
        if (dist <= COMBAT_CONSTANTS.kilnInteractRadius) {
          if (insidePlayer === undefined) insidePlayer = p;
          const pInput = input.players[pi] ?? createIdlePlayerInput();
          if (pInput.interact) {
            insidePlayer = p;
            interactPressed = true;
            break;
          }
        }
      }
      if (insidePlayer !== undefined) {
        k.dwellTicks += 1;
        if (interactPressed || k.dwellTicks >= COMBAT_CONSTANTS.kilnDwellTicks) {
          triggerKilnOpen(next, insidePlayer, k.id, rng);
          next.rngState = rng.state >>> 0;
          return next;
        }
      } else {
        k.dwellTicks = 0;
      }
    }
  } else {
    for (let ki = 0; ki < next.kilns.length; ki += 1) {
      next.kilns[ki]!.dwellTicks = 0;
    }
  }

  // 4 & 5. Per-player Guardian reform, Chorus charge, role-based positioning, and auto-combat
  const standingCounts = new Array<number>(next.players.length);
  for (let pi = 0; pi < next.players.length; pi += 1) {
    const player = next.players[pi]!;
    if (!player.alive) {
      standingCounts[pi] = 0;
      continue;
    }
    standingCounts[pi] = updatePlayerBandAndAutos(next, player, rng);
    if (next.phase !== 'playing') {
      next.rngState = rng.state >>> 0;
      return next;
    }
  }

  // 6. Per-player Chorus Strike / flat_cooldown trigger
  for (let pi = 0; pi < next.players.length; pi += 1) {
    const player = next.players[pi]!;
    if (!player.alive) continue;
    const pInput = input.players[pi] ?? createIdlePlayerInput();
    const canFlatFire = next.chorusMode === 'flat_cooldown' && player.flatCooldownTicks === 0;
    const canChorusFire =
      next.chorusMode === 'chorus' && player.hero.strikeCooldownTicks === 0;
    if (pInput.strike && (canChorusFire || canFlatFire)) {
      executePlayerStrike(next, player, standingCounts[pi] ?? 0, rng);
      if (next.phase !== 'playing') {
        next.rngState = rng.state >>> 0;
        return next;
      }
    }
  }

  // 7. Advance hazard rings
  updateHazards(next);
  if (next.phase !== 'playing') {
    next.rngState = rng.state >>> 0;
    return next;
  }

  // 8. Spawn escalating edge-in waves
  spawnWaveEnemies(next, elapsedSec, rng);

  // 9. Enemy updates, body-status ticks, slams, O(N) spatial-grid separation & collisions
  updateEnemies(next, elapsedSec, rng);

  next.rngState = rng.state >>> 0;
  return next;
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
    for (let i = 0; i < replay.checkpoints.length; i += 1) {
      const cp = replay.checkpoints[i]!;
      checkpointMap.set(cp.tick, cp.stateHash);
    }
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
