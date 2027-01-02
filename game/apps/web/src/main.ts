import {
  ARENA_KILNS,
  ARENA_PILLARS,
  ECONOMY_RULES,
  ELEMENTAL_COMBO_TABLE,
  GUARDIAN_CATALOG,
  GUARDIAN_ORDER,
  PAYLOAD_CATALOG,
  PAYLOAD_ORDER,
  SIM_ARENA_HALF_HEIGHT,
  SIM_ARENA_HALF_WIDTH,
  SIM_FIXED_DT,
  SIM_PROTOCOL_HASH,
  buildChorusPreviewState,
  computeStateHash,
  createDefaultSave,
  createIdleInputFrame,
  createIdlePlayerInput,
  createInitialState,
  createReplayLog,
  exportSaveJson,
  getRenderState,
  runReplay,
  stepSim,
  tryImportSaveJson,
} from '@game/sim-core';
import type {
  BandId,
  ChorusMode,
  DraftCommand,
  DraftTargetRef,
  EconomyMode,
  ElementalComboSpec,
  GuardianKind,
  LossCause,
  PayloadId,
  PlayerSlotInput,
  RenderState,
  ReplayLog,
  SaveEnvelope,
  SimInitOptions,
  SimInputFrame,
  SimPhase,
  SimState,
} from '@game/sim-core';
import { CeramicAudioEngine, renderOfflineTestMix } from './audio.js';
import type { OfflineAudioMixResult } from './audio.js';
import { mapSimEventsToAudioEvents, renderTimelineToWavBytes } from './audio-synth.js';
import type { TimelineAudioEvent } from './audio-synth.js';
import { FocusNavManager } from './focus-nav.js';
import type { FocusStateSnapshot } from './focus-nav.js';
import { UnifiedInputSampler } from './input.js';
import type { OverlayNavAction } from './input.js';
import { CanvasPortraitProvider, SunlitArenaRenderer } from './renderer.js';
import type { ArenaRenderer, PortraitProvider } from './renderer-interface.js';

const DEFAULT_SEED = 20261231;
const SAVE_STORAGE_KEY = 'sunglaze_save_v1';
const MAX_AUDIO_TIMELINE = 8000;
const MAX_FRAME_SAMPLES = 240;

const params = new URLSearchParams(window.location.search);
const initialBand: BandId = params.get('band') === 'bastion' ? 'bastion' : 'vanguard';
const initialMode: ChorusMode = params.get('mode') === 'flat' ? 'flat_cooldown' : 'chorus';
const initialEcon: EconomyMode = params.get('econ') === 'tier' ? 'kiln_tier' : 'surge_interest';
const autostart = params.get('autostart') === '1';
const showDev = params.get('dev') === '1';

export interface FrameMetricsSnapshot {
  frameCount: number;
  lastFrameMs: number;
  p50FrameMs: number;
  p95FrameMs: number;
  maxFrameMs: number;
  samples: number[];
}

export interface GameContractSnapshot {
  contractVersion: number;
  protocolHash: string;
  guardianOrder: GuardianKind[];
  payloadOrder: PayloadId[];
  elementalCombos: Array<{
    id: ElementalComboSpec['id'];
    label: string;
    pair: [PayloadId, PayloadId];
    effectTag: string;
  }>;
  arenaHalfWidth: number;
  arenaHalfHeight: number;
  arenaKilns: Array<{ id: number; x: number; y: number; radius: number }>;
  arenaPillars: Array<{ id: number; x: number; y: number; radius: number }>;
  arenaProps: Array<{ id: number; x: number; y: number; radius: number }>;
  screens: SimPhase[];
  controls: {
    move: string[];
    strike: string[];
    interact: string[];
    pause: string[];
    mute: string[];
  };
}

export interface RunnerApi {
  getProtocolHash: () => string;
  getGameContract: () => GameContractSnapshot;
  getTick: () => number;
  getStateHash: () => string;
  getPhase: () => SimPhase;
  getSnapshot: () => RenderState;
  setOptions: (opts: SimInitOptions) => void;
  freezeLoop: (frozen: boolean) => void;
  stepTicks: (
    count: number,
    input?: Partial<PlayerSlotInput> | SimInputFrame,
  ) => { tick: number; stateHash: string; phase: SimPhase };
  dispatchDraftCommand: (cmd: DraftCommand) => {
    tick: number;
    stateHash: string;
    phase: SimPhase;
  };
  getAudioTimeline: () => TimelineAudioEvent[];
  clearAudioTimeline: () => void;
  renderWavBytesBase64: (durationSec?: number) => string;
  renderOfflineAudioMix: (
    events?: readonly TimelineAudioEvent[],
    durationSec?: number,
  ) => Promise<OfflineAudioMixResult>;
  runReplayLog: (replay: ReplayLog) => {
    ok: boolean;
    error?: string;
    ticksExecuted: number;
    finalHash: string;
    checkpointMismatches: Array<{ tick: number; expected: string; actual: string }>;
  };
  loadAndPlayReplay: (replay: ReplayLog) => void;
  getSaveEnvelope: () => SaveEnvelope;
  resetSave: () => SaveEnvelope;
  getFocusState: () => FocusStateSnapshot;
  getFrameMetrics: () => FrameMetricsSnapshot;
  // Convenience helpers for harnesses
  stepBatch: (inputs: SimInputFrame[]) => { tick: number; stateHash: string; phase: SimPhase };
  recordTicks: (ticks: number, inputs?: SimInputFrame[]) => ReplayLog;
  triggerStrike: () => void;
  togglePause: () => void;
  triggerRestart: () => void;
  renderNow: () => void;
  setPreviewTick: (t: number) => void;
  setLevelUpFocus: (cardIndex: number, targetIndex?: number) => void;
  whenReady: () => Promise<void>;
}

declare global {
  interface Window {
    __SUNGLAZE_RUNNER__?: RunnerApi;
  }
}

type RunnerMode = 'live' | 'recording' | 'replaying' | 'error';

const elShell = document.querySelector<HTMLElement>('.shell') as HTMLElement;
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const previewCanvas = document.getElementById('preview-canvas') as HTMLCanvasElement;

// Clean renderer boundary: main.ts depends strictly on ArenaRenderer & PortraitProvider interfaces.
const renderer: ArenaRenderer = new SunlitArenaRenderer(canvas);
const portraits: PortraitProvider = new CanvasPortraitProvider();
const audio = new CeramicAudioEngine();
const focusNav = new FocusNavManager();
const sampler = new UnifiedInputSampler();
sampler.attach();

// Top HUD elements
const elCrackPips = Array.from(document.querySelectorAll<HTMLElement>('#crack-pips .pip'));
const elStatLevel = document.getElementById('stat-level') as HTMLElement;
const elXpFill = document.getElementById('xp-fill') as HTMLElement;
const elStrikeTitle = document.getElementById('strike-title') as HTMLElement;
const elChorusSlots = document.getElementById('chorus-slots') as HTMLElement;
const elSlotPips = Array.from(document.querySelectorAll<HTMLElement>('#chorus-slots .slot-pip'));
const elChorusTrack = document.getElementById('chorus-track') as HTMLElement;
const elChorusFill = document.getElementById('chorus-fill') as HTMLElement;
const elChorusDividers = document.getElementById('chorus-dividers') as HTMLElement;
const elChorusLabel = document.getElementById('chorus-label') as HTMLElement;
const elStatGold = document.getElementById('stat-gold') as HTMLElement;
const elStatShards = document.getElementById('stat-shards') as HTMLElement;
const elStatTime = document.getElementById('stat-time') as HTMLElement;
const elStatDefeated = document.getElementById('stat-defeated') as HTMLElement;
const elHudBandBadge = document.getElementById('hud-band-badge') as HTMLElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

// Title overlay elements
const elTitleOverlay = document.getElementById('title-overlay') as HTMLElement;
const titleBandVanguard = document.getElementById('title-band-vanguard') as HTMLButtonElement;
const titleBandBastion = document.getElementById('title-band-bastion') as HTMLButtonElement;
const btnStartRun = document.getElementById('btn-start-run') as HTMLButtonElement;
const btnTitleAudio = document.getElementById('btn-title-audio') as HTMLButtonElement;
const elTitleSaveRecord = document.getElementById('title-save-record') as HTMLElement;
const elTitleAudioHint = document.getElementById('title-audio-hint') as HTMLElement;

// Level-Up overlay elements
const elLevelUpOverlay = document.getElementById('levelup-overlay') as HTMLElement;
const elLevelUpHeading = document.getElementById('levelup-heading') as HTMLElement;
const elLvlShards = document.getElementById('lvl-shards') as HTMLElement;
const elLvlTargets = document.getElementById('lvl-targets') as HTMLElement;
const elLvlReplaceBar = document.getElementById('lvl-replace-bar') as HTMLElement;
const elLvlCards = document.getElementById('lvl-cards') as HTMLElement;

// Hot Kiln overlay elements
const elKilnOverlay = document.getElementById('kiln-overlay') as HTMLElement;
const elKilnHeading = document.getElementById('kiln-heading') as HTMLElement;
const elKilnStipendNote = document.getElementById('kiln-stipend-note') as HTMLElement;
const elKilnTierCue = document.getElementById('kiln-tier-cue') as HTMLElement;
const elKilnInterestWrap = document.getElementById('kiln-interest-wrap') as HTMLElement;
const elKilnInterestPips = Array.from(
  document.querySelectorAll<HTMLElement>('#kiln-interest-pips .ipip'),
);
const elKilnNextInterest = document.getElementById('kiln-next-interest') as HTMLElement;
const elKilnGold = document.getElementById('kiln-gold') as HTMLElement;
const elKilnShards = document.getElementById('kiln-shards') as HTMLElement;
const btnKilnLock = document.getElementById('btn-kiln-lock') as HTMLButtonElement;
const btnKilnRoll = document.getElementById('btn-kiln-roll') as HTMLButtonElement;
const btnKilnClose = document.getElementById('btn-kiln-close') as HTMLButtonElement;
const elKilnPivotCue = document.getElementById('kiln-pivot-cue') as HTMLElement;
const elKilnLine = document.getElementById('kiln-line') as HTMLElement;
const elKilnCards = document.getElementById('kiln-cards') as HTMLElement;
const elKilnSideboard = document.getElementById('kiln-sideboard') as HTMLElement;

// Pause overlay elements
const elPauseOverlay = document.getElementById('pause-overlay') as HTMLElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;
const btnPauseTitle = document.getElementById('btn-pause-title') as HTMLButtonElement;
const btnPauseMute = document.getElementById('btn-pause-mute') as HTMLButtonElement;
const inputMasterVolume = document.getElementById('input-master-volume') as HTMLInputElement;
const elPauseVolumeVal = document.getElementById('pause-volume-val') as HTMLElement;
const elPauseSaveSummary = document.getElementById('pause-save-summary') as HTMLElement;
const btnSaveExport = document.getElementById('btn-save-export') as HTMLButtonElement;
const btnSaveImport = document.getElementById('btn-save-import') as HTMLButtonElement;
const btnSaveReset = document.getElementById('btn-save-reset') as HTMLButtonElement;
const elSaveJsonIo = document.getElementById('save-json-io') as HTMLTextAreaElement;
const elSaveIoStatus = document.getElementById('save-io-status') as HTMLElement;

// Lost & Victory overlay elements
const elLostOverlay = document.getElementById('lost-overlay') as HTMLElement;
const elLostCause = document.getElementById('lost-cause') as HTMLElement;
const elLostTime = document.getElementById('lost-time') as HTMLElement;
const elLostDefeated = document.getElementById('lost-defeated') as HTMLElement;
const elLostInterrupts = document.getElementById('lost-interrupts') as HTMLElement;
const elLostShattered = document.getElementById('lost-shattered') as HTMLElement;
const elLostLevel = document.getElementById('lost-level') as HTMLElement;
const elLostGilded = document.getElementById('lost-gilded') as HTMLElement;
const btnLostRestart = document.getElementById('btn-lost-restart') as HTMLButtonElement;
const btnLostTitle = document.getElementById('btn-lost-title') as HTMLButtonElement;
const lostBandVanguard = document.getElementById('lost-band-vanguard') as HTMLButtonElement;
const lostBandBastion = document.getElementById('lost-band-bastion') as HTMLButtonElement;

const elVictoryOverlay = document.getElementById('victory-overlay') as HTMLElement;
const elVicTime = document.getElementById('vic-time') as HTMLElement;
const elVicDefeated = document.getElementById('vic-defeated') as HTMLElement;
const elVicInterrupts = document.getElementById('vic-interrupts') as HTMLElement;
const elVicShattered = document.getElementById('vic-shattered') as HTMLElement;
const elVicLevel = document.getElementById('vic-level') as HTMLElement;
const elVicGilded = document.getElementById('vic-gilded') as HTMLElement;
const btnVicRestart = document.getElementById('btn-vic-restart') as HTMLButtonElement;
const btnVicTitle = document.getElementById('btn-vic-title') as HTMLButtonElement;
const vicBandVanguard = document.getElementById('vic-band-vanguard') as HTMLButtonElement;
const vicBandBastion = document.getElementById('vic-band-bastion') as HTMLButtonElement;

// Dev diagnostics bar
const elDevBar = document.getElementById('dev-bar') as HTMLElement;
const elControlsHint = document.querySelector<HTMLElement>('.controls-hint');
const elStatus = document.getElementById('runner-status') as HTMLElement;
const elDiagProto = document.getElementById('diag-proto') as HTMLElement;
const elDiagTick = document.getElementById('diag-tick') as HTMLElement;
const elDiagHash = document.getElementById('diag-hash') as HTMLElement;
const btnRecord = document.getElementById('btn-record') as HTMLButtonElement;
const btnPlayReplay = document.getElementById('btn-play-replay') as HTMLButtonElement;
const btnStopReplay = document.getElementById('btn-stop-replay') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;

elDevBar.hidden = !showDev;
elDiagProto.textContent = SIM_PROTOCOL_HASH;

// SaveEnvelope persistence
function loadSaveEnvelope(): SaveEnvelope {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (raw) {
      const parsed = tryImportSaveJson(raw, DEFAULT_SEED);
      if (parsed.ok) return parsed.save;
    }
  } catch {
    // Restricted storage environment — use clean in-memory SaveEnvelope
  }
  return createDefaultSave(DEFAULT_SEED);
}

let saveEnvelope: SaveEnvelope = loadSaveEnvelope();

function persistSaveEnvelope(): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, exportSaveJson(saveEnvelope));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

function applyAudioSettingsFromSave(): void {
  audio.setMuted(saveEnvelope.settings.muted);
  audio.setMasterVolume(saveEnvelope.settings.masterVolume);
}

applyAudioSettingsFromSave();

let activeOptions: SimInitOptions = {
  bandId: initialBand,
  chorusMode: initialMode,
  economyMode: initialEcon,
  startingGuardians: 2,
  startAtTitle: !autostart,
};
let state: SimState = createInitialState(DEFAULT_SEED, activeOptions);
let mode: RunnerMode = 'live';
let statusLabel = 'LIVE';
let recordedSeed = DEFAULT_SEED;
let recordedInputs: SimInputFrame[] = [];
let savedReplay: ReplayLog | null = null;
let activeReplay: ReplayLog | null = null;
let replayCursor = 0;
let loopFrozen = false;
let runEndRecorded = false;
const audioTimeline: TimelineAudioEvent[] = [];

// UI draft focus & selection state (purely client cosmetic; authoritative state lives in sim-core)
let lvlFocusCard = 0;
let lvlFocusTargetIdx = 0;
let lvlReplacePayloadIdx: number | undefined = undefined;
let kilnFocusCard = 0;
let kilnReplaceSlotIdx = 3;
let previewTick = 10;
let lastDraftSignature = '';
let lastPhaseForOverlay: SimPhase | null = null;

// Frame timing telemetry
const frameDeltaSamples: number[] = [];
let totalFrameCount = 0;
let lastFrameDurationMs = 16.67;

function recordFrameDelta(ms: number): void {
  totalFrameCount += 1;
  lastFrameDurationMs = ms;
  if (ms > 0 && ms < 500) {
    frameDeltaSamples.push(ms);
    if (frameDeltaSamples.length > MAX_FRAME_SAMPLES) {
      frameDeltaSamples.shift();
    }
  }
}

function computeFrameMetrics(): FrameMetricsSnapshot {
  const sorted = [...frameDeltaSamples].sort((a, b) => a - b);
  const pickPct = (p: number): number => {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
    return Number((sorted[idx] ?? 0).toFixed(2));
  };
  return {
    frameCount: totalFrameCount,
    lastFrameMs: Number(lastFrameDurationMs.toFixed(2)),
    p50FrameMs: pickPct(0.5),
    p95FrameMs: pickPct(0.95),
    maxFrameMs: sorted.length > 0 ? Number((sorted[sorted.length - 1] ?? 0).toFixed(2)) : 0,
    samples: sorted.slice(-60).map((n) => Number(n.toFixed(2))),
  };
}

function formatTime(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatLossCause(cause: LossCause | null): string {
  if (cause === 'boss') return 'Shattered by the Kiln-Warden.';
  if (cause === 'heavy') return "Shattered by a Heavy's swing.";
  if (cause === 'thrower') return 'Caught inside a crimson caster ring.';
  if (cause === 'swarmer') return 'Overwhelmed by the perimeter swarm.';
  return 'Your last ceramic seal cracked.';
}

function setSaveStatus(text: string, isError = false): void {
  elSaveIoStatus.textContent = text;
  elSaveIoStatus.classList.toggle('error', isError);
}

function updateSaveSummaries(): void {
  const s = saveEnvelope.stats;
  const text = `Runs: ${s.runsPlayed} · Wins: ${s.runsWon} · Best: ${formatTime(s.bestSurvivalSec)} · Tier ${saveEnvelope.highestTier}`;
  elTitleSaveRecord.textContent = text;
  elPauseSaveSummary.textContent = text;
}

function updateAudioUi(): void {
  const muted = audio.isMuted();
  const volPct = Math.round(audio.getMasterVolume() * 100);
  btnMute.classList.toggle('muted', muted);
  btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
  btnTitleAudio.textContent = muted ? 'SFX OFF (M)' : `SFX ON · ${volPct}% (M)`;
  elTitleAudioHint.textContent = muted
    ? 'SFX muted · press M to unmute.'
    : audio.isUnlocked()
      ? 'Audio ready.'
      : 'Audio unlocks on first press or click.';
  btnPauseMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
  inputMasterVolume.value = String(volPct);
  elPauseVolumeVal.textContent = `${volPct}%`;
}

function recordRunOutcomeIfNeeded(rs: RenderState): void {
  if (rs.phase !== 'lost' && rs.phase !== 'victory') {
    if (rs.phase === 'playing' && rs.tick <= 2) {
      runEndRecorded = false;
    }
    return;
  }
  if (runEndRecorded) return;
  runEndRecorded = true;

  const won = rs.phase === 'victory';
  const st = saveEnvelope.stats;
  const reward = Math.floor(rs.hud.totalDefeated / 5) + (won ? 25 : 0);
  const unlocks = new Set(saveEnvelope.unlocks);
  if (won) unlocks.add('title:warden_breaker');
  if (rs.hud.totalGildFused > 0) unlocks.add('feat:gild_fused');

  saveEnvelope = {
    ...saveEnvelope,
    metaCurrency: saveEnvelope.metaCurrency + reward,
    highestTier: Math.max(saveEnvelope.highestTier, rs.economy.kilnTier),
    unlocks: Array.from(unlocks),
    stats: {
      runsPlayed: st.runsPlayed + 1,
      runsWon: st.runsWon + (won ? 1 : 0),
      totalDefeated: st.totalDefeated + rs.hud.totalDefeated,
      totalHeavyInterrupts: st.totalHeavyInterrupts + rs.hud.totalHeavyInterrupts,
      totalGildFused: st.totalGildFused + rs.hud.totalGildFused,
      bestSurvivalSec: Math.max(st.bestSurvivalSec, Math.round(rs.elapsedSec * 10) / 10),
      highestLevel: Math.max(st.highestLevel, rs.hud.level),
    },
  };
  persistSaveEnvelope();
  updateSaveSummaries();
}

/**
 * Consumes authoritative `simEvents` EXACTLY ONCE per simulation step to drive
 * audio synthesis, audio timeline recording, and renderer VFX/shake/flashes.
 */
function consumeStepEvents(nextState: SimState): void {
  if (nextState.simEvents.length === 0) return;
  const timeSec = nextState.tick * SIM_FIXED_DT;

  const audioEvents = mapSimEventsToAudioEvents(nextState.simEvents, timeSec);
  for (let i = 0; i < audioEvents.length; i += 1) {
    const ev = audioEvents[i];
    if (ev && audioTimeline.length < MAX_AUDIO_TIMELINE) {
      audioTimeline.push(ev);
    }
  }
  audio.playEvents(audioEvents);
  renderer.ingestSimEvents(nextState.simEvents, nextState.tick);

  for (let i = 0; i < nextState.simEvents.length; i += 1) {
    if (nextState.simEvents[i]?.type === 'run_start') {
      runEndRecorded = false;
    }
  }
}

interface LevelUpTargetEntry {
  label: string;
  shortLabel: string;
  ref: DraftTargetRef;
  isFull: boolean;
  equipped: readonly PayloadId[];
  maxSlots: number;
}

function getLevelUpTargets(rs: RenderState): LevelUpTargetEntry[] {
  const list: LevelUpTargetEntry[] = [];
  for (const g of rs.guardians) {
    const equippedNames = g.payloads.map((p) => PAYLOAD_CATALOG[p].label).join('/');
    const isFull = g.payloads.length >= g.maxPayloadSlots;
    const tag = isFull ? `FULL: ${equippedNames}` : `${g.payloads.length}/${g.maxPayloadSlots}`;
    list.push({
      label: `${g.slotIndex + 1} · ${g.label} (${tag})`,
      shortLabel: g.label,
      ref: { kind: 'guardian', slotIndex: g.slotIndex },
      isFull,
      equipped: g.payloads,
      maxSlots: g.maxPayloadSlots,
    });
  }
  const heroEqNames = rs.hero.payloads.map((p) => PAYLOAD_CATALOG[p].label).join('/');
  const heroFull = rs.hero.payloads.length >= 1;
  list.push({
    label: `Hero (${heroFull ? `FULL: ${heroEqNames}` : '0/1'})`,
    shortLabel: 'Hero',
    ref: { kind: 'hero' },
    isFull: heroFull,
    equipped: rs.hero.payloads,
    maxSlots: 1,
  });
  const emptySb = rs.sideboard.findIndex((s) => s.kind === 'empty');
  if (emptySb >= 0) {
    list.push({
      label: `Shelf #${emptySb + 1} (Reserve)`,
      shortLabel: `Shelf #${emptySb + 1}`,
      ref: { kind: 'sideboard', sideboardIndex: emptySb },
      isFull: false,
      equipped: [],
      maxSlots: 1,
    });
  }
  return list;
}

function findElementalSynergyMatches(
  payloadId: PayloadId,
  rs: RenderState,
): Array<{ comboLabel: string; partnerLabel: string; owner: string }> {
  const owners: Array<{ owner: string; pid: PayloadId }> = [];
  for (const g of rs.guardians) {
    for (const pid of g.payloads) owners.push({ owner: g.label, pid });
  }
  for (const pid of rs.hero.payloads) owners.push({ owner: 'Hero', pid });
  for (const sb of rs.sideboard) {
    if (sb.kind === 'payload') owners.push({ owner: 'Shelf', pid: sb.payloadId });
  }

  const matches: Array<{ comboLabel: string; partnerLabel: string; owner: string }> = [];
  for (let ci = 0; ci < ELEMENTAL_COMBO_TABLE.length; ci += 1) {
    const spec = ELEMENTAL_COMBO_TABLE[ci];
    if (!spec) continue;
    const [a, b] = spec.pair;
    const partnerId = a === payloadId ? b : b === payloadId ? a : null;
    if (!partnerId) continue;
    for (let oi = 0; oi < owners.length; oi += 1) {
      const entry = owners[oi];
      if (entry && entry.pid === partnerId) {
        matches.push({
          comboLabel: spec.label,
          partnerLabel: PAYLOAD_CATALOG[partnerId].label,
          owner: entry.owner,
        });
      }
    }
  }
  return matches;
}

function buildDynamicPreviewBadge(payloadId: PayloadId, rs: RenderState): string {
  const matches = findElementalSynergyMatches(payloadId, rs);
  const firstMatch = matches[0];
  if (firstMatch) {
    return `COMBO: ${firstMatch.comboLabel.toUpperCase()} (+${firstMatch.owner})`;
  }
  const pairs: string[] = [];
  for (let i = 0; i < ELEMENTAL_COMBO_TABLE.length; i += 1) {
    const spec = ELEMENTAL_COMBO_TABLE[i];
    if (!spec) continue;
    const [a, b] = spec.pair;
    const partner = a === payloadId ? b : b === payloadId ? a : null;
    if (partner) {
      pairs.push(`+${PAYLOAD_CATALOG[partner].label}→${spec.label}`);
    }
  }
  if (pairs.length > 0) {
    return pairs.join(' · ').toUpperCase();
  }
  const def = PAYLOAD_CATALOG[payloadId];
  return `${def.label.toUpperCase()} · ${def.tag.toUpperCase()}`;
}

function sendDraftCmdNow(cmd: DraftCommand): void {
  if (loopFrozen) {
    state = stepSim(state, {
      players: [{ ...createIdlePlayerInput(), draftCmd: cmd }],
    });
    consumeStepEvents(state);
    lastDraftSignature = '';
    renderFrame();
  } else {
    sampler.queueDraftCmd(cmd);
  }
}

function makePayloadIconCanvas(payloadId: PayloadId, size = 58): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  portraits.renderPayloadIcon(c, payloadId);
  return c;
}

function bindFocusHover(el: HTMLElement): void {
  el.addEventListener('mouseenter', () => {
    focusNav.focusElement(el, true);
  });
}

function rebuildLevelUpDom(rs: RenderState): void {
  if (!rs.pendingLevelUp) return;
  const tray = rs.pendingLevelUp;
  const targets = getLevelUpTargets(rs);
  if (lvlFocusTargetIdx >= targets.length) lvlFocusTargetIdx = 0;
  if (lvlFocusCard >= tray.cards.length) lvlFocusCard = 0;

  const activeTarget = targets[lvlFocusTargetIdx] ?? targets[0];
  if (!activeTarget || !activeTarget.isFull) {
    lvlReplacePayloadIdx = undefined;
  } else if (
    lvlReplacePayloadIdx !== undefined &&
    lvlReplacePayloadIdx >= activeTarget.equipped.length
  ) {
    lvlReplacePayloadIdx = 0;
  }

  elLevelUpHeading.textContent = `Level ${tray.level} · Pick 1 Upgrade`;
  elLvlShards.textContent = String(rs.economy.shards);

  // Target Picker
  elLvlTargets.innerHTML = '';
  targets.forEach((t, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `target-btn${idx === lvlFocusTargetIdx ? ' active' : ''}`;
    btn.dataset['focusItem'] = `lvl-target-${idx}`;
    btn.dataset['lvlTarget'] = String(idx);
    btn.textContent = t.label;
    btn.addEventListener('click', () => {
      if (lvlFocusTargetIdx !== idx) {
        lvlFocusTargetIdx = idx;
        lvlReplacePayloadIdx = undefined;
        lastDraftSignature = '';
        renderFrame();
      }
    });
    bindFocusHover(btn);
    elLvlTargets.appendChild(btn);
  });

  // Explicit Slot-Replace chooser when selected holder's slots are full
  elLvlReplaceBar.innerHTML = '';
  const hasEmptySb = rs.sideboard.some((s) => s.kind === 'empty');
  if (activeTarget && activeTarget.isFull && activeTarget.ref.kind !== 'sideboard') {
    elLvlReplaceBar.hidden = false;
    const lbl = document.createElement('span');
    lbl.textContent =
      activeTarget.maxSlots >= 2
        ? `Choose slot to replace on ${activeTarget.shortLabel}:`
        : `${activeTarget.shortLabel} slot full (${activeTarget.equipped.map((p) => PAYLOAD_CATALOG[p].label).join('/')}):`;
    elLvlReplaceBar.appendChild(lbl);

    if (hasEmptySb) {
      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = `replace-chip${lvlReplacePayloadIdx === undefined ? ' active' : ''}`;
      autoBtn.dataset['focusItem'] = 'lvl-replace-auto';
      autoBtn.textContent = 'Move Displaced → Shelf';
      autoBtn.addEventListener('click', () => {
        lvlReplacePayloadIdx = undefined;
        lastDraftSignature = '';
        renderFrame();
      });
      bindFocusHover(autoBtn);
      elLvlReplaceBar.appendChild(autoBtn);
    }

    activeTarget.equipped.forEach((pid, slotIdx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      const isSelected =
        lvlReplacePayloadIdx === slotIdx || (!hasEmptySb && lvlReplacePayloadIdx === undefined && slotIdx === 0);
      chip.className = `replace-chip${isSelected ? ' active' : ''}`;
      chip.dataset['focusItem'] = `lvl-replace-${slotIdx}`;
      chip.textContent = `Replace Slot ${slotIdx + 1}: ${PAYLOAD_CATALOG[pid].label}`;
      chip.addEventListener('click', () => {
        lvlReplacePayloadIdx = slotIdx;
        lastDraftSignature = '';
        renderFrame();
      });
      bindFocusHover(chip);
      elLvlReplaceBar.appendChild(chip);
    });
  } else {
    elLvlReplaceBar.hidden = true;
  }

  // 5 Payload Cards
  elLvlCards.innerHTML = '';
  const dispatchPick = (cardIndex: number): void => {
    const targetRef = activeTarget ? activeTarget.ref : ({ kind: 'hero' } as const);
    const cmd: DraftCommand = { type: 'level_pick', cardIndex, target: targetRef };
    if (lvlReplacePayloadIdx !== undefined && activeTarget?.isFull) {
      cmd.replacePayloadIndex = lvlReplacePayloadIdx;
    }
    sendDraftCmdNow(cmd);
  };

  tray.cards.forEach((pid, idx) => {
    const def = PAYLOAD_CATALOG[pid];
    const matches = findElementalSynergyMatches(pid, rs);
    const topMatch = matches[0];
    const synHint = topMatch ? `${topMatch.comboLabel} · +${topMatch.owner}` : null;

    const card = document.createElement('div');
    card.className = `draft-tile${idx === lvlFocusCard ? ' focused' : ''}${synHint ? ' synergy-ready' : ''}`;
    card.addEventListener('mouseenter', () => {
      if (lvlFocusCard !== idx) {
        lvlFocusCard = idx;
        lastDraftSignature = '';
        renderFrame();
      }
    });

    card.appendChild(makePayloadIconCanvas(pid, 58));

    const title = document.createElement('div');
    title.className = 'tile-title';
    title.textContent = def.label;
    const tag = document.createElement('span');
    tag.className = 'tile-tag';
    tag.textContent = def.tag;
    const comboHintEl = document.createElement('div');
    comboHintEl.className = 'tile-combo-hint';
    comboHintEl.textContent =
      pid === 'crescendo_echo'
        ? "Repeats the previous guardian's attack (or Hero pulse)"
        : pid === 'tempo_spark'
          ? 'Faster Chorus recharge on Hero or Guardian (stacks)'
          : pid === 'resin_coat'
            ? '+ Ember → Flash-Kiln · + Tide → Brittle'
            : pid === 'kiln_ember'
              ? 'Ignites foes · + Resin → Flash-Kiln · + Tide → Steam'
              : pid === 'tide_surge'
                ? 'Surges AoE · + Ember → Steam · + Resin → Brittle'
                : def.comboHint;

    const actions = document.createElement('div');
    actions.className = 'tile-actions';

    const btnPick = document.createElement('button');
    btnPick.type = 'button';
    btnPick.className = 'btn-mini buy';
    btnPick.dataset['focusItem'] = `lvl-card-${idx}`;
    btnPick.dataset['lvlCard'] = String(idx);
    const shortTarget = activeTarget ? activeTarget.shortLabel : 'Hero';
    btnPick.textContent = `Slot → ${shortTarget}`;
    btnPick.addEventListener('click', (ev) => {
      ev.stopPropagation();
      dispatchPick(idx);
    });
    bindFocusHover(btnPick);
    actions.appendChild(btnPick);

    const hasShard = rs.economy.shards >= ECONOMY_RULES.shardRerollCost;
    const btnRe = document.createElement('button');
    btnRe.type = 'button';
    btnRe.className = 'btn-mini shard';
    btnRe.disabled = !hasShard;
    btnRe.innerHTML = '↻ <i class="icon-shard icon-shard-sm" aria-hidden="true"></i>1';
    btnRe.title = hasShard
      ? 'Reroll this card only (1 Shard)'
      : 'Reroll this card only (needs 1 Shard from Elites/Boss)';
    btnRe.setAttribute('aria-label', `Reroll ${def.label} for 1 Shard`);
    if (hasShard) {
      btnRe.dataset['focusItem'] = `lvl-reroll-${idx}`;
      btnRe.dataset['focusZone'] = 'rerolls';
      btnRe.dataset['lvlCard'] = String(idx);
      btnRe.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: idx });
      });
      bindFocusHover(btnRe);
    }
    actions.appendChild(btnRe);

    card.addEventListener('click', () => dispatchPick(idx));
    card.appendChild(title);
    card.appendChild(tag);
    card.appendChild(comboHintEl);
    if (synHint) {
      const syn = document.createElement('span');
      syn.className = 'tile-synergy';
      syn.textContent = synHint;
      card.appendChild(syn);
    }
    card.appendChild(actions);
    elLvlCards.appendChild(card);
  });

  focusNav.refresh(false);
}

function rebuildKilnDom(rs: RenderState): void {
  if (!rs.pendingKiln) return;
  const tray = rs.pendingKiln;
  const bandFull = rs.guardians.length >= ECONOMY_RULES.maxActiveBandSize;
  const hasEmptySb = rs.sideboard.some((s) => s.kind === 'empty');

  if (kilnReplaceSlotIdx >= rs.guardians.length) {
    kilnReplaceSlotIdx = Math.max(0, rs.guardians.length - 1);
  }
  if (kilnFocusCard >= tray.cards.length) {
    kilnFocusCard = 0;
  }

  // Non-contradictory concise Stipend & Interest display
  elKilnHeading.textContent = `Hot Kiln · Tier ${tray.tier}`;
  const isSurgeInterest = rs.economyMode === 'surge_interest';
  elKilnStipendNote.textContent =
    isSurgeInterest && tray.interestBonus > 0
      ? `+${tray.stipendBase}g Stipend · +${tray.interestBonus}g Interest`
      : `+${tray.stipendBase}g Stipend`;

  const remBoss = Math.max(0, Math.ceil(rs.boss.arrivalSec - rs.elapsedSec));
  const nextTier = Math.min(4, tray.tier + 1);
  const nextStipendArr = isSurgeInterest
    ? ECONOMY_RULES.surgeInterestBaseStipend
    : ECONOMY_RULES.kilnTierStipend;
  const nextBase = nextStipendArr[Math.min(3, nextTier - 1)] ?? 4;
  const tierPerk =
    tray.tier >= 3
      ? '1g Rolls'
      : tray.tier === 2
        ? '10g 2-pc Bundles'
        : '10g Bundles';
  elKilnTierCue.textContent =
    tray.tier < 4
      ? `Next T${nextTier}: +${nextBase}g stipend · ${tierPerk} · ${rs.boss.spawned ? 'Warden NOW' : `Warden in ${formatTime(remBoss)}`}`
      : `${tierPerk} · ${rs.boss.spawned ? 'Warden NOW' : `Warden in ${formatTime(remBoss)}`}`;

  elKilnGold.textContent = String(rs.economy.gold);
  elKilnInterestWrap.hidden = !isSurgeInterest;
  const nextInterest = isSurgeInterest
    ? Math.min(
        ECONOMY_RULES.interestCap,
        Math.floor(rs.economy.gold / ECONOMY_RULES.interestPerGold),
      )
    : 0;
  elKilnInterestPips.forEach((pip, i) => {
    pip.classList.toggle('lit', isSurgeInterest && i < nextInterest);
  });
  elKilnNextInterest.textContent = `Interest +${nextInterest}g (max +4g)`;

  elKilnShards.textContent = String(rs.economy.shards);
  btnKilnLock.textContent = tray.locked ? 'Locked (L / Y)' : 'Lock (L / Y)';
  btnKilnLock.classList.toggle('locked', tray.locked);
  btnKilnRoll.textContent = `Roll ${tray.rollCost}g (X)`;
  btnKilnRoll.disabled = rs.economy.gold < tray.rollCost;

  // Pivot slot cue when band is full
  const pivotVictim = rs.guardians[kilnReplaceSlotIdx];
  elKilnPivotCue.hidden = !bandFull;
  if (bandFull && pivotVictim) {
    elKilnPivotCue.textContent = `Band Full · Pivot Target: #${kilnReplaceSlotIdx + 1} ${pivotVictim.label} (or Buy → Shelf)`;
  }

  // Active Chorus Line (clean 2-row compact cards, zero awkward wrapping across 4 guardians!)
  const canSellActive = rs.economy.canSellActive;
  elKilnLine.innerHTML = '';
  rs.guardians.forEach((g, idx) => {
    const isPivotTarget = bandFull && idx === kilnReplaceSlotIdx;
    const slot = document.createElement('div');
    slot.className = `line-slot${g.gilded ? ' gilded' : ''}${isPivotTarget ? ' pivot-target' : ''}`;

    const top = document.createElement('div');
    top.className = 'line-top';
    const miniPort = document.createElement('canvas');
    miniPort.className = 'line-portrait';
    miniPort.width = 48;
    miniPort.height = 48;
    portraits.renderGuardianPortrait(miniPort, g.kind, g.gilded);
    top.appendChild(miniPort);

    const info = document.createElement('div');
    info.className = 'line-info';
    const nameRow = document.createElement('div');
    nameRow.className = 'line-name-row';
    const nameStrong = document.createElement('strong');
    nameStrong.textContent = `${idx + 1}. ${g.label}`;
    const pieceBadge = document.createElement('span');
    pieceBadge.className = `line-pieces-badge${g.gilded ? ' gilded' : ''}`;
    pieceBadge.textContent = g.gilded ? 'GILD' : `${g.pieces}/3`;
    nameRow.appendChild(nameStrong);
    nameRow.appendChild(pieceBadge);

    const payloadLine = document.createElement('span');
    payloadLine.className = 'line-pips';
    payloadLine.textContent =
      g.payloads.map((p) => PAYLOAD_CATALOG[p].label).join(' · ') || 'No Upgrade';
    info.appendChild(nameRow);
    info.appendChild(payloadLine);
    top.appendChild(info);
    slot.appendChild(top);

    const ctrls = document.createElement('div');
    ctrls.className = 'line-ctrls';
    if (idx > 0) {
      const bL = document.createElement('button');
      bL.type = 'button';
      bL.className = 'btn-mini reorder-btn';
      bL.dataset['focusItem'] = `line-left-${idx}`;
      bL.textContent = '←';
      bL.title = `Move ${g.label} earlier in Chorus Line`;
      bL.setAttribute('aria-label', `Move ${g.label} left`);
      bL.addEventListener('click', () =>
        sendDraftCmdNow({ type: 'line_swap', indexA: idx, indexB: idx - 1 }),
      );
      bindFocusHover(bL);
      ctrls.appendChild(bL);
    }
    if (idx < rs.guardians.length - 1) {
      const bR = document.createElement('button');
      bR.type = 'button';
      bR.className = 'btn-mini reorder-btn';
      bR.dataset['focusItem'] = `line-right-${idx}`;
      bR.textContent = '→';
      bR.title = `Move ${g.label} later in Chorus Line`;
      bR.setAttribute('aria-label', `Move ${g.label} right`);
      bR.addEventListener('click', () =>
        sendDraftCmdNow({ type: 'line_swap', indexA: idx, indexB: idx + 1 }),
      );
      bindFocusHover(bR);
      ctrls.appendChild(bR);
    }
    if (bandFull) {
      const bPivot = document.createElement('button');
      bPivot.type = 'button';
      bPivot.className = `btn-mini pivot-btn${isPivotTarget ? ' active' : ''}`;
      bPivot.dataset['focusItem'] = `line-pivot-${idx}`;
      bPivot.textContent = isPivotTarget ? 'Pivot ✓' : 'Pivot';
      bPivot.title = `Select #${idx + 1} ${g.label} as replacement slot when buying a new guardian`;
      bPivot.addEventListener('click', () => {
        kilnReplaceSlotIdx = idx;
        lastDraftSignature = '';
        renderFrame();
      });
      bindFocusHover(bPivot);
      ctrls.appendChild(bPivot);
    }

    const sellRefund = g.investedGold;
    const bSell = document.createElement('button');
    bSell.type = 'button';
    bSell.className = 'btn-mini sell';
    bSell.dataset['focusItem'] = `line-sell-${idx}`;
    bSell.textContent = `Sell +${sellRefund}g`;
    bSell.disabled = !canSellActive;
    bSell.title = canSellActive
      ? `Refund ${sellRefund}g and keep all held payloads`
      : 'Keep at least 1 active guardian';
    bSell.addEventListener('click', () =>
      sendDraftCmdNow({ type: 'kiln_sell_guardian', source: 'active', index: idx }),
    );
    bindFocusHover(bSell);
    ctrls.appendChild(bSell);

    slot.appendChild(ctrls);
    elKilnLine.appendChild(slot);
  });

  for (let i = rs.guardians.length; i < ECONOMY_RULES.maxActiveBandSize; i += 1) {
    const empty = document.createElement('div');
    empty.className = 'line-slot empty-slot';
    empty.innerHTML = `<div class="line-info"><strong>${i + 1}. Open Slot</strong><span class="line-pips">Deploy new guardian</span></div>`;
    elKilnLine.appendChild(empty);
  }

  // 5 Guardian Offer Cards (KilnOfferCard v5: sold, pieces: 1|2, cost: 6|10, lockedFromPrev!)
  const shopCounts = new Map<string, number>();
  for (const c of tray.cards) {
    if (!c.sold) shopCounts.set(c.kind, (shopCounts.get(c.kind) ?? 0) + 1);
  }

  elKilnCards.innerHTML = '';
  tray.cards.forEach((offer, idx) => {
    if (offer.sold) {
      const sold = document.createElement('div');
      sold.className = 'draft-tile sold-slot';
      sold.innerHTML = `<div class="tile-title">Sold</div><div class="tile-meta">Refills next Kiln</div>`;
      elKilnCards.appendChild(sold);
      return;
    }

    const kind = offer.kind;
    const def = GUARDIAN_CATALOG[kind];
    const ownedActive = rs.guardians.find((g) => g.kind === kind);
    const ownedSb = rs.sideboard.find((s) => s.kind === 'guardian' && s.guardian.kind === kind);
    const currentPieces = ownedActive
      ? ownedActive.pieces
      : ownedSb && ownedSb.kind === 'guardian'
        ? ownedSb.guardian.pieces
        : 0;
    const afterPieces = Math.min(3, currentPieces + offer.pieces);
    const isMaxed = currentPieces >= 3;
    const isGildNext = !isMaxed && afterPieces >= 3;
    const isUpgrade2 = !isMaxed && currentPieces >= 1 && afterPieces === 2;
    const isBundle = offer.pieces === 2;
    const isOwned = currentPieces > 0;
    const isFullPivot = !isOwned && bandFull;
    const isShopPair = (shopCounts.get(kind) ?? 0) >= 2 && !isOwned;
    const canAfford = rs.economy.gold >= offer.cost && !isMaxed;

    // LOCKED badge strictly ONLY when offer.lockedFromPrev === true!
    const showLockedBadge = offer.lockedFromPrev === true;

    const card = document.createElement('div');
    card.className = `draft-tile${idx === kilnFocusCard ? ' focused' : ''}${showLockedBadge ? ' locked-card' : ''}${isGildNext ? (canAfford ? ' gild3' : ' gild3 unaffordable') : isBundle ? ' bundle2' : isUpgrade2 ? ' upgrade2' : ''}`;
    card.addEventListener('mouseenter', () => {
      kilnFocusCard = idx;
    });

    if (isBundle) {
      const bundleRibbon = document.createElement('span');
      bundleRibbon.className = 'bundle-ribbon';
      bundleRibbon.textContent = 'FORGED ×2';
      card.appendChild(bundleRibbon);
    }

    if (showLockedBadge) {
      const lockBadge = document.createElement('span');
      lockBadge.className = 'lock-ribbon';
      lockBadge.textContent = 'LOCKED';
      card.appendChild(lockBadge);
    }

    if (def.tier >= 2) {
      const tierBadge = document.createElement('span');
      tierBadge.className = `tier-ribbon t${def.tier}`;
      tierBadge.textContent = `T${def.tier}`;
      card.appendChild(tierBadge);
    }

    const pCanvas = document.createElement('canvas');
    pCanvas.width = 76;
    pCanvas.height = 76;
    portraits.renderGuardianPortrait(pCanvas, kind, isGildNext);
    card.appendChild(pCanvas);

    const title = document.createElement('div');
    title.className = 'tile-title';
    title.textContent = def.label;

    const pipsRow = document.createElement('div');
    pipsRow.className = 'piece-pips';
    pipsRow.setAttribute('aria-label', `${currentPieces} of 3 pieces owned`);
    for (let pi = 0; pi < 3; pi += 1) {
      const pip = document.createElement('span');
      const filled = pi < currentPieces;
      const next = pi >= currentPieces && pi < afterPieces;
      pip.className = `piece-pip${filled ? ' filled' : next ? ' next' : ''}${isGildNext && (filled || next) ? ' gild' : ''}`;
      pipsRow.appendChild(pip);
    }

    const tag = document.createElement('span');
    tag.className = `tile-tag${isGildNext ? ' gild' : ''}`;
    tag.textContent = isMaxed
      ? '3/3 · MAXED'
      : isGildNext
        ? '3/3 · GILD-FUSE'
        : isBundle && !isOwned
          ? `2/3 BUNDLE · ${offer.cost}g`
          : isUpgrade2
            ? '2/3 · +SLOT'
            : isFullPivot
              ? `⇄ PIVOT #${kilnReplaceSlotIdx + 1}`
              : isShopPair
                ? `PAIR · ${offer.cost}g`
                : `NEW · ${offer.cost}g`;

    const meta = document.createElement('div');
    meta.className = 'tile-meta';
    meta.textContent = isGildNext ? def.gildTitle : def.roleTag;

    const statsLine = document.createElement('div');
    statsLine.className = 'tile-stats';
    statsLine.textContent = isGildNext
      ? `DMG ${def.strikeDamage}+ · Gilded`
      : `Strike ${def.strikeDamage} · Auto ${def.autoDamage} · ${def.weaknessTag.toLowerCase()}`;

    const actions = document.createElement('div');
    actions.className = 'tile-actions';

    const btnBuy = document.createElement('button');
    btnBuy.type = 'button';
    btnBuy.className = 'btn-mini buy';
    btnBuy.dataset['focusItem'] = `kiln-buy-${idx}`;
    btnBuy.dataset['kilnCard'] = String(idx);
    btnBuy.disabled = !canAfford;
    btnBuy.textContent = isGildNext
      ? `Fuse ${offer.cost}g`
      : isFullPivot
        ? `Swap #${kilnReplaceSlotIdx + 1} · ${offer.cost}g`
        : isUpgrade2
          ? `Upgrade ${offer.cost}g`
          : isBundle
            ? `Bundle ${offer.cost}g`
            : `Buy ${offer.cost}g`;
    btnBuy.addEventListener('click', () => {
      if (isFullPivot) {
        sendDraftCmdNow({ type: 'kiln_buy', cardIndex: idx, replaceSlotIndex: kilnReplaceSlotIdx });
      } else {
        sendDraftCmdNow({ type: 'kiln_buy', cardIndex: idx });
      }
    });
    bindFocusHover(btnBuy);
    actions.appendChild(btnBuy);

    // Explicit Buy-to-Sideboard action (`toSideboard: true`) whenever unowned and Shelf has room!
    if (!isOwned && hasEmptySb) {
      const btnShelf = document.createElement('button');
      btnShelf.type = 'button';
      btnShelf.className = 'btn-mini shelf';
      btnShelf.dataset['focusItem'] = `kiln-shelf-${idx}`;
      btnShelf.dataset['kilnCard'] = String(idx);
      btnShelf.disabled = !canAfford;
      btnShelf.textContent = '→ Shelf';
      btnShelf.title = `Buy ${def.label} directly into Sideboard Shelf (${offer.cost}g)`;
      btnShelf.addEventListener('click', () => {
        sendDraftCmdNow({ type: 'kiln_buy', cardIndex: idx, toSideboard: true });
      });
      bindFocusHover(btnShelf);
      actions.appendChild(btnShelf);
    }

    const hasKilnShard = rs.economy.shards >= ECONOMY_RULES.shardRerollCost;
    const btnRe = document.createElement('button');
    btnRe.type = 'button';
    btnRe.className = 'btn-mini shard';
    btnRe.disabled = !hasKilnShard;
    btnRe.innerHTML = '↻ <i class="icon-shard icon-shard-sm" aria-hidden="true"></i>1';
    btnRe.title = hasKilnShard
      ? 'Reroll this card only (1 Shard)'
      : 'Reroll this card only (needs 1 Shard from Elites/Boss)';
    btnRe.setAttribute('aria-label', `Reroll ${def.label} for 1 Shard`);
    if (hasKilnShard) {
      btnRe.dataset['focusItem'] = `kiln-reroll-${idx}`;
      btnRe.dataset['focusZone'] = 'rerolls';
      btnRe.dataset['kilnCard'] = String(idx);
      btnRe.addEventListener('click', () => sendDraftCmdNow({ type: 'shard_reroll', cardIndex: idx }));
      bindFocusHover(btnRe);
    }
    actions.appendChild(btnRe);

    card.appendChild(title);
    card.appendChild(pipsRow);
    card.appendChild(tag);
    card.appendChild(meta);
    card.appendChild(statsLine);
    card.appendChild(actions);
    elKilnCards.appendChild(card);
  });

  // 3-Slot Unified Sideboard Shelf (Mount Payload + Swap Guardian + Sell Reserve Guardian)
  elKilnSideboard.innerHTML = '';
  rs.sideboard.forEach((slot, sbIdx) => {
    const el = document.createElement('div');
    el.className = `sb-slot${slot.kind !== 'empty' ? ' filled sb-slot-stacked' : ''}`;
    if (slot.kind === 'empty') {
      el.innerHTML = `<span>Shelf ${sbIdx + 1} · Open</span>`;
    } else if (slot.kind === 'payload') {
      const pDef = PAYLOAD_CATALOG[slot.payloadId];
      const head = document.createElement('div');
      head.className = 'sb-head';
      const headLeft = document.createElement('div');
      headLeft.className = 'sb-head-left';
      const iconC = makePayloadIconCanvas(slot.payloadId, 28);
      iconC.className = 'sb-mini-icon';
      headLeft.appendChild(iconC);
      const labelSpan = document.createElement('span');
      labelSpan.innerHTML = `<strong>${pDef.label}</strong> · ${pDef.tag}`;
      headLeft.appendChild(labelSpan);
      head.appendChild(headLeft);
      el.appendChild(head);

      const targetsRow = document.createElement('div');
      targetsRow.className = 'sb-targets';
      for (const g of rs.guardians) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-mini buy';
        btn.dataset['focusItem'] = `sb-${sbIdx}-mount-g-${g.slotIndex}`;
        btn.textContent = `→ #${g.slotIndex + 1} ${g.label}`;
        btn.title =
          g.payloads.length >= g.maxPayloadSlots
            ? `Swap onto #${g.slotIndex + 1} ${g.label} (replaces ${PAYLOAD_CATALOG[g.payloads[0] ?? slot.payloadId].label})`
            : `Mount onto #${g.slotIndex + 1} ${g.label}`;
        btn.addEventListener('click', () => {
          sendDraftCmdNow({
            type: 'sideboard_mount_payload',
            sideboardIndex: sbIdx,
            target: { kind: 'guardian', slotIndex: g.slotIndex },
          });
        });
        bindFocusHover(btn);
        targetsRow.appendChild(btn);
      }
      const btnHero = document.createElement('button');
      btnHero.type = 'button';
      btnHero.className = 'btn-mini buy';
      btnHero.dataset['focusItem'] = `sb-${sbIdx}-mount-hero`;
      btnHero.textContent = '→ Hero';
      btnHero.addEventListener('click', () => {
        sendDraftCmdNow({
          type: 'sideboard_mount_payload',
          sideboardIndex: sbIdx,
          target: { kind: 'hero' },
        });
      });
      bindFocusHover(btnHero);
      targetsRow.appendChild(btnHero);
      el.appendChild(targetsRow);
    } else {
      const gDef = GUARDIAN_CATALOG[slot.guardian.kind];
      const sellVal = slot.guardian.investedGold;
      const head = document.createElement('div');
      head.className = 'sb-head';
      const headLeft = document.createElement('div');
      headLeft.className = 'sb-head-left';
      const port = document.createElement('canvas');
      port.className = 'sb-mini-icon';
      port.width = 32;
      port.height = 32;
      portraits.renderGuardianPortrait(port, slot.guardian.kind, slot.guardian.gilded);
      headLeft.appendChild(port);
      const labelSpan = document.createElement('span');
      labelSpan.innerHTML = `<strong>${gDef.label}</strong> (${slot.guardian.gilded ? 'GILD' : `${slot.guardian.pieces}/3`})`;
      headLeft.appendChild(labelSpan);
      head.appendChild(headLeft);

      const btnSell = document.createElement('button');
      btnSell.type = 'button';
      btnSell.className = 'btn-mini sell';
      btnSell.dataset['focusItem'] = `sb-${sbIdx}-sell`;
      btnSell.textContent = `Sell +${sellVal}g`;
      btnSell.addEventListener('click', () => {
        sendDraftCmdNow({ type: 'kiln_sell_guardian', source: 'sideboard', index: sbIdx });
      });
      bindFocusHover(btnSell);
      head.appendChild(btnSell);
      el.appendChild(head);

      const targetsRow = document.createElement('div');
      targetsRow.className = 'sb-targets';
      for (const g of rs.guardians) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-mini buy';
        btn.dataset['focusItem'] = `sb-${sbIdx}-swap-${g.slotIndex}`;
        btn.textContent = `⇄ #${g.slotIndex + 1} ${g.label}`;
        btn.addEventListener('click', () => {
          sendDraftCmdNow({
            type: 'sideboard_swap_guardian',
            sideboardIndex: sbIdx,
            activeSlotIndex: g.slotIndex,
          });
        });
        bindFocusHover(btn);
        targetsRow.appendChild(btn);
      }
      el.appendChild(targetsRow);
    }
    elKilnSideboard.appendChild(el);
  });

  focusNav.refresh(false);
}

function setStatus(nextMode: RunnerMode, text: string): void {
  mode = nextMode;
  statusLabel = text;
  elStatus.textContent = text;
  elStatus.className = 'mono-item status-badge';
}

function updateBandButtons(band: BandId): void {
  elHudBandBadge.textContent = band === 'bastion' ? 'Bastion' : 'Vanguard';
  titleBandVanguard.classList.toggle('active', band === 'vanguard');
  titleBandBastion.classList.toggle('active', band === 'bastion');
  lostBandVanguard.classList.toggle('active', band === 'vanguard');
  lostBandBastion.classList.toggle('active', band === 'bastion');
  vicBandVanguard.classList.toggle('active', band === 'vanguard');
  vicBandBastion.classList.toggle('active', band === 'bastion');
}

function syncActiveOverlayFocus(phase: SimPhase): void {
  if (phase === lastPhaseForOverlay) return;
  lastPhaseForOverlay = phase;

  if (phase === 'title') {
    focusNav.setOverlay(elTitleOverlay, 'actions', 'start-run');
  } else if (phase === 'level_up') {
    focusNav.setOverlay(elLevelUpOverlay, 'cards', `lvl-card-${lvlFocusCard}`);
  } else if (phase === 'kiln') {
    focusNav.setOverlay(elKilnOverlay, 'cards', `kiln-buy-${kilnFocusCard}`);
  } else if (phase === 'paused') {
    focusNav.setOverlay(elPauseOverlay, 'actions', 'pause-resume');
  } else if (phase === 'lost') {
    focusNav.setOverlay(elLostOverlay, 'actions', 'lost-restart');
  } else if (phase === 'victory') {
    focusNav.setOverlay(elVictoryOverlay, 'actions', 'vic-restart');
  } else {
    focusNav.setOverlay(null);
    canvas.focus({ preventScroll: true });
  }
}

function updateHud(rs: RenderState): void {
  sampler.setPhase(rs.phase);
  elShell.classList.toggle('title-open', rs.phase === 'title');
  elShell.classList.toggle('modal-open', rs.phase !== 'playing');
  if (elControlsHint) {
    elControlsHint.classList.toggle('controls-faded', rs.phase === 'playing' && rs.elapsedSec > 4.0);
  }

  recordRunOutcomeIfNeeded(rs);

  const remaining = rs.hero.maxCracks - rs.hero.crackCount;
  for (const pip of elCrackPips) {
    const idx = Number(pip.dataset['pip'] ?? '0');
    const isCracked = idx >= remaining;
    pip.classList.toggle('cracked', isCracked);
    pip.classList.toggle('critical', !isCracked && remaining === 1);
  }

  elStatLevel.textContent = `LV ${rs.economy.level}`;
  elXpFill.style.width = `${Math.min(100, Math.round((rs.economy.xp / Math.max(1, rs.economy.nextLevelXp)) * 100))}%`;
  elStatGold.textContent = String(rs.economy.gold);
  elStatShards.textContent = String(rs.economy.shards);

  const isChorus = rs.chorus.mode === 'chorus';
  elStrikeTitle.textContent = isChorus ? 'Chorus' : 'Strike';
  elChorusSlots.hidden = !isChorus;
  elChorusFill.classList.toggle('flat', !isChorus);
  elChorusFill.style.transform = `scaleX(${rs.chorus.charge01.toFixed(4)})`;
  elChorusTrack.classList.toggle('ready', isChorus ? rs.chorus.readyFull : rs.chorus.flatReady);

  if (isChorus) {
    const standing = Math.max(1, rs.chorus.standingSlots);
    if (elChorusDividers.childElementCount !== standing) {
      elChorusDividers.innerHTML = '';
      for (let i = 0; i < standing; i += 1) {
        elChorusDividers.appendChild(document.createElement('span'));
      }
    }
    elChorusLabel.textContent = rs.chorus.readyFull
      ? 'READY'
      : `${rs.chorus.litCount}/${rs.chorus.standingSlots}`;
    elChorusLabel.classList.toggle('full', rs.chorus.readyFull);
    for (const pip of elSlotPips) {
      const slot = Number(pip.dataset['slot'] ?? '-1');
      const g = rs.guardians[slot];
      if (!g) {
        pip.hidden = true;
        continue;
      }
      pip.hidden = false;
      pip.dataset['glaze'] = g.glaze;
      pip.title = `Slot ${slot + 1}: ${g.label}`;
      pip.classList.toggle('lit', g.lit && !g.shattered);
      pip.classList.toggle('shattered', g.shattered);
      pip.classList.toggle('gilded', g.gilded);
    }
  } else {
    elChorusDividers.innerHTML = '';
    elChorusLabel.textContent = rs.chorus.flatReady ? 'READY' : 'WAIT';
    elChorusLabel.classList.toggle('full', rs.chorus.flatReady);
  }

  elStatTime.textContent = formatTime(rs.elapsedSec);
  elStatDefeated.textContent = String(rs.hud.totalDefeated);
  updateBandButtons(rs.bandId);
  if (rs.phase !== lastPhaseForOverlay) {
    updateAudioUi();
    updateSaveSummaries();
  }

  elTitleOverlay.hidden = rs.phase !== 'title';
  elLevelUpOverlay.hidden = rs.phase !== 'level_up';
  elKilnOverlay.hidden = rs.phase !== 'kiln';
  elPauseOverlay.hidden = rs.phase !== 'paused';
  elLostOverlay.hidden = rs.phase !== 'lost';
  elVictoryOverlay.hidden = rs.phase !== 'victory';

  if (rs.phase === 'level_up' && rs.pendingLevelUp) {
    const sig = `L:${rs.tick}:${rs.economy.shards}:${lvlFocusCard}:${lvlFocusTargetIdx}:${lvlReplacePayloadIdx ?? 'auto'}:${rs.pendingLevelUp.cards.join(',')}`;
    if (sig !== lastDraftSignature) {
      lastDraftSignature = sig;
      rebuildLevelUpDom(rs);
    }
    const targets = getLevelUpTargets(rs);
    const hovered = rs.pendingLevelUp.cards[lvlFocusCard] ?? rs.pendingLevelUp.cards[0];
    if (hovered) {
      const targetRef = targets[lvlFocusTargetIdx]?.ref ?? { kind: 'hero' };
      const previewState = buildChorusPreviewState(state, hovered, targetRef, previewTick);
      const badgeText = buildDynamicPreviewBadge(hovered, rs);
      renderer.renderPreview(previewCanvas, previewState, hovered, badgeText);
    }
  } else if (rs.phase === 'kiln' && rs.pendingKiln) {
    const cardsSig = rs.pendingKiln.cards
      .map((c) => `${c.sold ? 'S' : c.kind}:${c.pieces}:${c.cost}:${c.lockedFromPrev ? 1 : 0}`)
      .join(',');
    const guardiansSig = rs.guardians
      .map((g) => `${g.kind}:${g.pieces}:${g.investedGold}:${g.payloads.join('+')}`)
      .join(',');
    const sbSig = rs.sideboard
      .map((s) =>
        s.kind === 'guardian'
          ? `G:${s.guardian.kind}:${s.guardian.pieces}:${s.guardian.investedGold}`
          : s.kind === 'payload'
            ? `P:${s.payloadId}`
            : 'E',
      )
      .join(',');
    const sig = `K:${rs.tick}:${rs.economy.gold}:${rs.economy.shards}:${kilnFocusCard}:${kilnReplaceSlotIdx}:${rs.pendingKiln.locked}:${rs.pendingKiln.rollCost}:${cardsSig}:${guardiansSig}:${sbSig}`;
    if (sig !== lastDraftSignature) {
      lastDraftSignature = sig;
      rebuildKilnDom(rs);
    }
  } else {
    lastDraftSignature = '';
  }

  syncActiveOverlayFocus(rs.phase);

  if (rs.phase === 'lost') {
    elLostCause.textContent = formatLossCause(rs.hud.lossCause);
    elLostTime.textContent = formatTime(rs.elapsedSec);
    elLostDefeated.textContent = String(rs.hud.totalDefeated);
    elLostInterrupts.textContent = String(rs.hud.totalHeavyInterrupts);
    elLostShattered.textContent = String(rs.hud.totalGuardiansShattered);
    elLostLevel.textContent = String(rs.hud.level);
    elLostGilded.textContent = String(rs.hud.totalGildFused);
  }
  if (rs.phase === 'victory') {
    elVicTime.textContent = formatTime(rs.elapsedSec);
    elVicDefeated.textContent = String(rs.hud.totalDefeated);
    elVicInterrupts.textContent = String(rs.hud.totalHeavyInterrupts);
    elVicShattered.textContent = String(rs.hud.totalGuardiansShattered);
    elVicLevel.textContent = String(rs.hud.level);
    elVicGilded.textContent = String(rs.hud.totalGildFused);
  }

  if (showDev) {
    elDiagTick.textContent = String(rs.tick);
    elDiagHash.textContent = computeStateHash(state);
    btnPause.textContent = rs.phase === 'paused' ? 'Resume' : 'Pause';
    btnRecord.textContent = mode === 'recording' ? 'Stop' : 'Record';
    btnPlayReplay.disabled = savedReplay === null || mode === 'recording' || mode === 'replaying';
    btnStopReplay.hidden = mode !== 'replaying';
    elStatus.textContent =
      rs.phase === 'paused'
        ? 'PAUSED'
        : rs.phase === 'lost'
          ? 'LOST'
          : rs.phase === 'title'
            ? 'TITLE'
            : statusLabel;
  }
}

/**
 * Single `getRenderState()` call per frame shared between ArenaRenderer and HUD!
 */
let lastRenderedArenaKey = '';

function renderFrame(forceArena = true): void {
  const rs = getRenderState(state);
  audio.setAmbientState(rs.phase === 'playing', rs.boss.spawned && !rs.boss.defeated);
  const isStaticBackdropPhase =
    rs.phase === 'kiln' || rs.phase === 'level_up' || rs.phase === 'paused';
  const arenaKey = `${rs.phase}:${state.tick}:${canvas.width}x${canvas.height}`;
  if (forceArena || !isStaticBackdropPhase || arenaKey !== lastRenderedArenaKey) {
    renderer.render(rs);
    lastRenderedArenaKey = arenaKey;
  }
  updateHud(rs);
}

function selectBandNonDestructive(band: BandId): void {
  activeOptions = { ...activeOptions, bandId: band };
  if (state.phase === 'title') {
    const code: 1 | 2 = band === 'bastion' ? 2 : 1;
    if (loopFrozen) {
      state = stepSim(state, {
        players: [{ ...createIdlePlayerInput(), bandSelect: code }],
      });
      consumeStepEvents(state);
      renderFrame();
    } else {
      sampler.queueBandSelect(code);
    }
    return;
  }
  // On Lost/Victory screens, clicking a band selects it for the next Play Again (and updates highlight)
  updateBandButtons(band);
}

function startRunFromTitle(): void {
  audio.unlock();
  const cmd: DraftCommand = {
    type: 'start_run',
    bandId: activeOptions.bandId === 'bastion' ? 'bastion' : 'vanguard',
  };
  sendDraftCmdNow(cmd);
}

function restartIntoPlaying(): void {
  audio.unlock();
  if (mode === 'replaying') stopReplay();
  activeOptions = { ...activeOptions, startAtTitle: false };
  runEndRecorded = false;
  audioTimeline.length = 0;
  renderer.resetCosmetics();
  state = createInitialState(state.seed, activeOptions);
  lastDraftSignature = '';
  lastPhaseForOverlay = null;
  renderFrame();
}

function returnToTitleScreen(): void {
  if (mode === 'replaying') stopReplay();
  activeOptions = { ...activeOptions, startAtTitle: true };
  runEndRecorded = false;
  audioTimeline.length = 0;
  renderer.resetCosmetics();
  state = createInitialState(state.seed, activeOptions);
  lastDraftSignature = '';
  lastPhaseForOverlay = null;
  renderFrame();
}

function handleToggleMute(): void {
  audio.unlock();
  const muted = audio.toggleMute();
  saveEnvelope = {
    ...saveEnvelope,
    settings: { ...saveEnvelope.settings, muted },
  };
  persistSaveEnvelope();
  updateAudioUi();
}

// Keep Level-Up live preview & Kiln card focus synchronized with 2D FocusNavManager!
focusNav.setOnFocusChange((el) => {
  if (state.phase === 'level_up') {
    const cStr = el.dataset['lvlCard'];
    if (cStr !== undefined) {
      const idx = Number(cStr);
      if (Number.isInteger(idx) && idx !== lvlFocusCard) {
        lvlFocusCard = idx;
        lastDraftSignature = '';
        renderFrame();
      }
      return;
    }
    const tStr = el.dataset['lvlTarget'];
    if (tStr !== undefined) {
      const idx = Number(tStr);
      if (Number.isInteger(idx) && idx !== lvlFocusTargetIdx) {
        lvlFocusTargetIdx = idx;
        lvlReplacePayloadIdx = undefined;
        lastDraftSignature = '';
        renderFrame();
      }
    }
  } else if (state.phase === 'kiln') {
    const cStr = el.dataset['kilnCard'];
    if (cStr !== undefined) {
      const idx = Number(cStr);
      if (Number.isInteger(idx) && idx !== kilnFocusCard) {
        kilnFocusCard = idx;
        lastDraftSignature = '';
        renderFrame();
      }
    }
  }
});

sampler.setCallbacks({
  onUserGesture: () => {
    audio.unlock();
    updateAudioUi();
  },
  onToggleMute: () => handleToggleMute(),
  onOverlayAction: (action: OverlayNavAction): boolean => {
    const phase = state.phase;
    if (action === 'nav_left') {
      focusNav.move(-1, 0);
      return true;
    }
    if (action === 'nav_right') {
      focusNav.move(1, 0);
      return true;
    }
    if (action === 'nav_up') {
      focusNav.move(0, -1);
      return true;
    }
    if (action === 'nav_down') {
      focusNav.move(0, 1);
      return true;
    }
    if (action === 'prev_zone') {
      focusNav.cycleZone(-1);
      return true;
    }
    if (action === 'next_zone') {
      focusNav.cycleZone(1);
      return true;
    }
    if (action === 'confirm') {
      return focusNav.activateFocused();
    }
    if (action === 'start') {
      if (phase === 'title') {
        startRunFromTitle();
        return true;
      }
      if (phase === 'paused') {
        if (loopFrozen) {
          state = stepSim(state, {
            players: [{ ...createIdlePlayerInput(), togglePause: true }],
          });
          consumeStepEvents(state);
          renderFrame();
        } else {
          sampler.queueTogglePause();
        }
        return true;
      }
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'kiln_close' });
        return true;
      }
      return false;
    }
    if (action === 'back') {
      if (phase === 'paused') {
        if (loopFrozen) {
          state = stepSim(state, {
            players: [{ ...createIdlePlayerInput(), togglePause: true }],
          });
          consumeStepEvents(state);
          renderFrame();
        } else {
          sampler.queueTogglePause();
        }
        return true;
      }
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'kiln_close' });
        return true;
      }
      if (phase === 'lost' || phase === 'victory') {
        returnToTitleScreen();
        return true;
      }
      return false;
    }
    if (action === 'action_x') {
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'kiln_roll' });
        return true;
      }
      return false;
    }
    if (action === 'shard_reroll') {
      if (phase === 'level_up') {
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: lvlFocusCard });
        return true;
      }
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: kilnFocusCard });
        return true;
      }
      return false;
    }
    if (action === 'toggle_lock') {
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'kiln_toggle_lock' });
        return true;
      }
      return false;
    }
    if (action === 'action_y') {
      if (phase === 'kiln') {
        sendDraftCmdNow({ type: 'kiln_toggle_lock' });
        return true;
      }
      if (phase === 'level_up') {
        focusNav.cycleZone(1);
        return true;
      }
      return false;
    }
    if (action === 'restart_run') {
      if (phase === 'lost' || phase === 'victory') {
        restartIntoPlaying();
        return true;
      }
      return false;
    }
    return false;
  },
});

function startRecording(): void {
  recordedSeed = state.seed;
  recordedInputs = [];
  audioTimeline.length = 0;
  renderer.resetCosmetics();
  runEndRecorded = false;
  const recOpts: SimInitOptions = { ...activeOptions, startAtTitle: false };
  state = createInitialState(recordedSeed, recOpts);
  activeReplay = null;
  setStatus('recording', 'REC 0f');
  renderFrame();
}

function stopRecording(): void {
  const recOpts: SimInitOptions = { ...activeOptions, startAtTitle: false };
  savedReplay = createReplayLog(recordedSeed, recordedInputs, 30, recOpts);
  setStatus('live', `SAVED ${recordedInputs.length}f`);
  renderFrame();
}

function playReplay(replay: ReplayLog): void {
  const check = runReplay(replay);
  if (!check.ok) {
    setStatus('error', 'MISMATCH');
    console.error('[runner] Replay rejected:', check.error);
    renderFrame();
    return;
  }
  savedReplay = replay;
  activeReplay = replay;
  replayCursor = 0;
  audioTimeline.length = 0;
  renderer.resetCosmetics();
  runEndRecorded = false;
  state = createInitialState(replay.seed, replay.options ?? activeOptions);
  setStatus('replaying', `REPLAY 0/${replay.inputs.length}`);
  renderFrame();
}

function stopReplay(): void {
  activeReplay = null;
  replayCursor = 0;
  setStatus('live', 'LIVE');
  renderFrame();
}

// Wire static DOM controls + hover-focus synchronization
for (const staticFocusEl of Array.from(document.querySelectorAll<HTMLElement>('[data-focus-item]'))) {
  bindFocusHover(staticFocusEl);
}

titleBandVanguard.addEventListener('click', () => selectBandNonDestructive('vanguard'));
titleBandBastion.addEventListener('click', () => selectBandNonDestructive('bastion'));
btnStartRun.addEventListener('click', () => startRunFromTitle());
btnTitleAudio.addEventListener('click', () => handleToggleMute());

btnKilnLock.addEventListener('click', () => sendDraftCmdNow({ type: 'kiln_toggle_lock' }));
btnKilnRoll.addEventListener('click', () => sendDraftCmdNow({ type: 'kiln_roll' }));
btnKilnClose.addEventListener('click', () => sendDraftCmdNow({ type: 'kiln_close' }));

btnMute.addEventListener('click', () => {
  handleToggleMute();
  canvas.focus({ preventScroll: true });
});

btnResume.addEventListener('click', () => {
  if (state.phase === 'paused') {
    if (loopFrozen) {
      state = stepSim(state, {
        players: [{ ...createIdlePlayerInput(), togglePause: true }],
      });
      consumeStepEvents(state);
      renderFrame();
    } else {
      sampler.queueTogglePause();
    }
  }
  canvas.focus({ preventScroll: true });
});
btnPauseRestart.addEventListener('click', () => restartIntoPlaying());
btnPauseTitle.addEventListener('click', () => returnToTitleScreen());
btnPauseMute.addEventListener('click', () => handleToggleMute());

inputMasterVolume.addEventListener('input', () => {
  audio.unlock();
  const vol = Math.max(0, Math.min(1, Number(inputMasterVolume.value) / 100));
  audio.setMasterVolume(vol);
  saveEnvelope = {
    ...saveEnvelope,
    settings: { ...saveEnvelope.settings, masterVolume: vol },
  };
  persistSaveEnvelope();
  updateAudioUi();
});

btnSaveExport.addEventListener('click', () => {
  const json = exportSaveJson(saveEnvelope);
  elSaveJsonIo.value = json;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    void navigator.clipboard.writeText(json).catch(() => {});
  }
  setSaveStatus('Exported SaveEnvelope v1 JSON.', false);
});

btnSaveImport.addEventListener('click', () => {
  const raw = elSaveJsonIo.value.trim();
  if (raw.length === 0) {
    setSaveStatus('Paste SaveEnvelope JSON into the box first.', true);
    return;
  }
  const res = tryImportSaveJson(raw, DEFAULT_SEED);
  if (!res.ok) {
    setSaveStatus(res.error ?? 'Invalid SaveEnvelope JSON.', true);
    return;
  }
  saveEnvelope = res.save;
  applyAudioSettingsFromSave();
  persistSaveEnvelope();
  updateAudioUi();
  updateSaveSummaries();
  setSaveStatus(`Imported profile ${saveEnvelope.local_profile_id} (v${saveEnvelope.save_version}).`, false);
});

btnSaveReset.addEventListener('click', () => {
  saveEnvelope = createDefaultSave(DEFAULT_SEED);
  applyAudioSettingsFromSave();
  persistSaveEnvelope();
  elSaveJsonIo.value = '';
  updateAudioUi();
  updateSaveSummaries();
  setSaveStatus('Profile save reset to defaults.', false);
});

lostBandVanguard.addEventListener('click', () => selectBandNonDestructive('vanguard'));
lostBandBastion.addEventListener('click', () => selectBandNonDestructive('bastion'));
btnLostRestart.addEventListener('click', () => restartIntoPlaying());
btnLostTitle.addEventListener('click', () => returnToTitleScreen());

vicBandVanguard.addEventListener('click', () => selectBandNonDestructive('vanguard'));
vicBandBastion.addEventListener('click', () => selectBandNonDestructive('bastion'));
btnVicRestart.addEventListener('click', () => restartIntoPlaying());
btnVicTitle.addEventListener('click', () => returnToTitleScreen());

btnRecord.addEventListener('click', () => {
  if (mode === 'recording') stopRecording();
  else startRecording();
  canvas.focus({ preventScroll: true });
});
btnPlayReplay.addEventListener('click', () => {
  if (savedReplay) playReplay(savedReplay);
  canvas.focus({ preventScroll: true });
});
btnStopReplay.addEventListener('click', () => {
  stopReplay();
  canvas.focus({ preventScroll: true });
});
btnPause.addEventListener('click', () => sampler.queueTogglePause());
btnRestart.addEventListener('click', () => restartIntoPlaying());

window.addEventListener('resize', () => {
  renderer.resize();
  renderFrame();
});

function advanceOneTick(): void {
  if (mode === 'replaying' && activeReplay) {
    if (replayCursor >= activeReplay.inputs.length) {
      const actualHash = computeStateHash(state);
      const expectedHash = activeReplay.finalHash;
      setStatus(
        expectedHash !== undefined && actualHash !== expectedHash ? 'error' : 'live',
        expectedHash !== undefined && actualHash !== expectedHash ? 'MISMATCH' : 'MATCH',
      );
      activeReplay = null;
      return;
    }
    const frame = activeReplay.inputs[replayCursor];
    if (!frame) return;
    state = stepSim(state, frame);
    consumeStepEvents(state);
    replayCursor += 1;
    setStatus('replaying', `REPLAY ${replayCursor}/${activeReplay.inputs.length}`);
    return;
  }

  const input = sampler.sample();
  if (mode === 'recording') {
    recordedInputs.push(input);
    state = stepSim(state, input);
    consumeStepEvents(state);
    setStatus('recording', `REC ${recordedInputs.length}f`);
    return;
  }
  state = stepSim(state, input);
  consumeStepEvents(state);
}

let accumulator = 0;
let lastTime = performance.now();

function loop(now: number): void {
  const frameDeltaMs = Math.max(0, now - lastTime);
  lastTime = now;
  recordFrameDelta(frameDeltaMs);

  if (!loopFrozen) {
    const dt = Math.min(0.05, frameDeltaMs / 1000);
    accumulator += dt;
    let steps = 0;
    while (accumulator >= SIM_FIXED_DT && steps < 4) {
      advanceOneTick();
      accumulator -= SIM_FIXED_DT;
      steps += 1;
    }
    if (steps === 0 && state.phase !== 'playing') {
      sampler.pollOverlayGamepad(now);
    }
    if (state.phase === 'level_up') {
      previewTick += 1;
    }
    renderFrame(false);
  } else {
    sampler.pollOverlayGamepad(now);
  }
  requestAnimationFrame(loop);
}

function buildStepFrame(
  input: Partial<PlayerSlotInput> | SimInputFrame | undefined,
): SimInputFrame {
  if (!input) {
    return createIdleInputFrame(state.players.length);
  }
  if ('players' in input && Array.isArray(input.players)) {
    return input;
  }
  const p = input as Partial<PlayerSlotInput>;
  const slot = createIdlePlayerInput();
  if (p.moveX !== undefined) slot.moveX = p.moveX;
  if (p.moveY !== undefined) slot.moveY = p.moveY;
  if (p.strike !== undefined) slot.strike = p.strike;
  if (p.togglePause !== undefined) slot.togglePause = p.togglePause;
  if (p.restart !== undefined) slot.restart = p.restart;
  if (p.bandSelect !== undefined) slot.bandSelect = p.bandSelect;
  if (p.interact !== undefined) slot.interact = p.interact;
  if (p.startRun !== undefined) slot.startRun = p.startRun;
  if (p.draftCmd !== undefined) slot.draftCmd = p.draftCmd;
  return { players: [slot] };
}

window.__SUNGLAZE_RUNNER__ = {
  getProtocolHash: () => SIM_PROTOCOL_HASH,
  getGameContract: () => ({
    contractVersion: 1,
    protocolHash: SIM_PROTOCOL_HASH,
    guardianOrder: [...GUARDIAN_ORDER],
    payloadOrder: [...PAYLOAD_ORDER],
    elementalCombos: ELEMENTAL_COMBO_TABLE.map((c) => ({
      id: c.id,
      label: c.label,
      pair: [c.pair[0], c.pair[1]] as [PayloadId, PayloadId],
      effectTag: c.effectTag,
    })),
    arenaHalfWidth: SIM_ARENA_HALF_WIDTH,
    arenaHalfHeight: SIM_ARENA_HALF_HEIGHT,
    arenaKilns: ARENA_KILNS.map((k) => ({ id: k.id, x: k.x, y: k.y, radius: k.radius })),
    arenaPillars: ARENA_PILLARS.map((p) => ({ id: p.id, x: p.x, y: p.y, radius: p.radius })),
    arenaProps: [],
    screens: ['title', 'playing', 'level_up', 'kiln', 'paused', 'lost', 'victory'],
    controls: {
      move: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'],
      strike: ['Space'],
      interact: ['KeyE'],
      pause: ['Escape', 'KeyP'],
      mute: ['KeyM'],
    },
  }),
  getTick: () => state.tick,
  getStateHash: () => computeStateHash(state),
  getPhase: () => state.phase,
  getSnapshot: () => getRenderState(state),
  setOptions: (opts: SimInitOptions) => {
    const nextOpts: SimInitOptions = { ...activeOptions, ...opts };
    if (opts.skipTitle === true && opts.startAtTitle === undefined) {
      nextOpts.startAtTitle = false;
    } else if (opts.skipTitle === false && opts.startAtTitle === undefined) {
      nextOpts.startAtTitle = true;
    }
    activeOptions = nextOpts;
    runEndRecorded = false;
    audioTimeline.length = 0;
    renderer.resetCosmetics();
    state = createInitialState(state.seed, activeOptions);
    lastDraftSignature = '';
    lastPhaseForOverlay = null;
    renderFrame();
  },
  freezeLoop: (frozen: boolean) => {
    loopFrozen = frozen;
    accumulator = 0;
    lastTime = performance.now();
  },
  stepTicks: (count: number, input?: Partial<PlayerSlotInput> | SimInputFrame) => {
    const n = Math.max(0, Math.floor(count));
    const prevPhase = state.phase;
    const frame = buildStepFrame(input);
    for (let i = 0; i < n; i += 1) {
      state = stepSim(state, frame);
      consumeStepEvents(state);
    }
    if (!loopFrozen || state.phase !== prevPhase) {
      renderFrame();
    }
    return {
      tick: state.tick,
      stateHash: computeStateHash(state),
      phase: state.phase,
    };
  },
  dispatchDraftCommand: (cmd: DraftCommand) => {
    state = stepSim(state, {
      players: [{ ...createIdlePlayerInput(), draftCmd: cmd }],
    });
    consumeStepEvents(state);
    lastDraftSignature = '';
    renderFrame();
    return {
      tick: state.tick,
      stateHash: computeStateHash(state),
      phase: state.phase,
    };
  },
  getAudioTimeline: () => audioTimeline.map((item) => ({ ...item })),
  clearAudioTimeline: () => {
    audioTimeline.length = 0;
  },
  renderWavBytesBase64: (durationSec?: number) => {
    const dur = durationSec ?? Math.max(1, (state.tick + 1) * SIM_FIXED_DT + 0.6);
    const bytes = renderTimelineToWavBytes(audioTimeline, dur);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i] ?? 0);
    return btoa(binary);
  },
  renderOfflineAudioMix: (events?: readonly TimelineAudioEvent[], durationSec?: number) => {
    const list = events ?? audioTimeline;
    const maxEvTime = list.reduce((m, e) => (e.timeSec > m ? e.timeSec : m), 0);
    const dur = durationSec ?? Math.max(1.5, maxEvTime + 0.7);
    return renderOfflineTestMix(list, dur);
  },
  runReplayLog: (replay: ReplayLog) => {
    const res = runReplay(replay);
    const out: {
      ok: boolean;
      error?: string;
      ticksExecuted: number;
      finalHash: string;
      checkpointMismatches: Array<{ tick: number; expected: string; actual: string }>;
    } = {
      ok: res.ok,
      ticksExecuted: res.ticksExecuted,
      finalHash: res.finalHash,
      checkpointMismatches: res.checkpointMismatches,
    };
    if (res.error !== undefined) out.error = res.error;
    return out;
  },
  loadAndPlayReplay: (replay: ReplayLog) => playReplay(replay),
  getSaveEnvelope: () => ({
    ...saveEnvelope,
    unlocks: [...saveEnvelope.unlocks],
    stats: { ...saveEnvelope.stats },
    settings: { ...saveEnvelope.settings },
  }),
  resetSave: () => {
    saveEnvelope = createDefaultSave(DEFAULT_SEED);
    applyAudioSettingsFromSave();
    persistSaveEnvelope();
    updateAudioUi();
    updateSaveSummaries();
    return {
      ...saveEnvelope,
      unlocks: [...saveEnvelope.unlocks],
      stats: { ...saveEnvelope.stats },
      settings: { ...saveEnvelope.settings },
    };
  },
  getFocusState: () => focusNav.getFocusState(),
  getFrameMetrics: () => computeFrameMetrics(),
  stepBatch: (inputs: SimInputFrame[]) => {
    for (let i = 0; i < inputs.length; i += 1) {
      const frame = inputs[i];
      if (!frame) continue;
      state = stepSim(state, frame);
      consumeStepEvents(state);
    }
    renderFrame();
    return {
      tick: state.tick,
      stateHash: computeStateHash(state),
      phase: state.phase,
    };
  },
  recordTicks: (ticks: number, inputs?: SimInputFrame[]) => {
    const seq =
      inputs ?? Array.from({ length: ticks }, () => createIdleInputFrame(state.players.length));
    const log = createReplayLog(state.seed, seq, 30, activeOptions);
    savedReplay = log;
    renderFrame();
    return log;
  },
  triggerStrike: () => sampler.queueStrike(),
  togglePause: () => sampler.queueTogglePause(),
  triggerRestart: () => restartIntoPlaying(),
  renderNow: () => renderFrame(),
  setPreviewTick: (t: number) => {
    previewTick = t;
    renderFrame();
  },
  setLevelUpFocus: (cardIndex: number, targetIndex = 0) => {
    lvlFocusCard = cardIndex;
    lvlFocusTargetIdx = targetIndex;
    lvlReplacePayloadIdx = undefined;
    lastDraftSignature = '';
    renderFrame();
  },
  whenReady: async () => {
    const r = renderer as { ready?: Promise<void> };
    const p = portraits as { ready?: Promise<void> };
    await Promise.all([r.ready ?? Promise.resolve(), p.ready ?? Promise.resolve()]);
    lastDraftSignature = '';
    renderFrame();
  },
};

const initReady = (renderer as { ready?: Promise<void> }).ready;
const initPortReady = (portraits as { ready?: Promise<void> }).ready;
if (initReady || initPortReady) {
  void Promise.all([initReady ?? Promise.resolve(), initPortReady ?? Promise.resolve()]).then(() => {
    lastDraftSignature = '';
    renderFrame();
  });
}
renderFrame();
requestAnimationFrame(loop);
