import {
  ECONOMY_RULES,
  GUARDIAN_CATALOG,
  PAYLOAD_CATALOG,
  SIM_FIXED_DT,
  SIM_PROTOCOL_HASH,
  buildChorusPreviewState,
  computeStateHash,
  createInitialState,
  createReplayLog,
  getRenderState,
  runReplay,
  stepSim,
} from '@game/sim-core';
import type {
  BandId,
  ChorusMode,
  DraftCommand,
  DraftTargetRef,
  EconomyMode,
  LossCause,
  PayloadId,
  ReplayLog,
  SimInitOptions,
  SimInputFrame,
  SimState,
} from '@game/sim-core';
import { CeramicAudioEngine } from './audio.js';
import { renderTimelineToWavBytes } from './audio-synth.js';
import type { TimelineAudioEvent } from './audio-synth.js';
import { UnifiedInputSampler } from './input.js';
import { SunlitArenaRenderer, drawGuardianPortrait, drawPayloadGlyph } from './renderer.js';

const DEFAULT_SEED = 20261231;

const params = new URLSearchParams(window.location.search);
const initialBand: BandId = params.get('band') === 'bastion' ? 'bastion' : 'vanguard';
const initialMode: ChorusMode = params.get('mode') === 'flat' ? 'flat_cooldown' : 'chorus';
const initialEcon: EconomyMode = params.get('econ') === 'tier' ? 'kiln_tier' : 'surge_interest';
const showDev = params.get('dev') === '1';

interface RunnerApi {
  getProtocolHash: () => string;
  getTick: () => number;
  getStateHash: () => string;
  getPhase: () => SimState['phase'];
  getSnapshot: () => ReturnType<typeof getRenderState>;
  setOptions: (opts: SimInitOptions) => void;
  freezeLoop: (frozen: boolean) => void;
  getAudioTimeline: () => TimelineAudioEvent[];
  clearAudioTimeline: () => void;
  renderWavBytesBase64: (durationSec?: number) => string;
  runReplayLog: (replay: ReplayLog) => {
    ok: boolean;
    error?: string;
    ticksExecuted: number;
    finalHash: string;
    checkpointMismatches: Array<{ tick: number; expected: string; actual: string }>;
  };
  loadAndPlayReplay: (replay: ReplayLog) => void;
  stepBatch: (inputs: SimInputFrame[]) => { tick: number; stateHash: string };
  recordTicks: (ticks: number, inputs?: SimInputFrame[]) => ReplayLog;
  triggerStrike: () => void;
  togglePause: () => void;
  triggerRestart: () => void;
  renderNow: () => void;
  setPreviewTick: (t: number) => void;
  setLevelUpFocus: (cardIndex: number, targetIndex?: number) => void;
}

declare global {
  interface Window {
    __SUNGLAZE_RUNNER__?: RunnerApi;
  }
}

type RunnerMode = 'live' | 'recording' | 'replaying' | 'error';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const previewCanvas = document.getElementById('preview-canvas') as HTMLCanvasElement;
const renderer = new SunlitArenaRenderer(canvas);
const audio = new CeramicAudioEngine();
const sampler = new UnifiedInputSampler();
sampler.attach();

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
const btnBandCycle = document.getElementById('btn-band-cycle') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

const elLevelUpOverlay = document.getElementById('levelup-overlay') as HTMLElement;
const elLevelUpHeading = document.getElementById('levelup-heading') as HTMLElement;
const elLvlShards = document.getElementById('lvl-shards') as HTMLElement;
const elLvlTargets = document.getElementById('lvl-targets') as HTMLElement;
const elLvlCards = document.getElementById('lvl-cards') as HTMLElement;

const elKilnOverlay = document.getElementById('kiln-overlay') as HTMLElement;
const elKilnHeading = document.getElementById('kiln-heading') as HTMLElement;
const elKilnStipendNote = document.getElementById('kiln-stipend-note') as HTMLElement;
const elKilnGold = document.getElementById('kiln-gold') as HTMLElement;
const elKilnShards = document.getElementById('kiln-shards') as HTMLElement;
const btnKilnRoll = document.getElementById('btn-kiln-roll') as HTMLButtonElement;
const btnKilnClose = document.getElementById('btn-kiln-close') as HTMLButtonElement;
const elKilnLine = document.getElementById('kiln-line') as HTMLElement;
const elKilnCards = document.getElementById('kiln-cards') as HTMLElement;
const elKilnSideboard = document.getElementById('kiln-sideboard') as HTMLElement;

const elPauseOverlay = document.getElementById('pause-overlay') as HTMLElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;
const pauseBandVanguard = document.getElementById('pause-band-vanguard') as HTMLButtonElement;
const pauseBandBastion = document.getElementById('pause-band-bastion') as HTMLButtonElement;

const elLostOverlay = document.getElementById('lost-overlay') as HTMLElement;
const elLostCause = document.getElementById('lost-cause') as HTMLElement;
const elLostTime = document.getElementById('lost-time') as HTMLElement;
const elLostDefeated = document.getElementById('lost-defeated') as HTMLElement;
const elLostInterrupts = document.getElementById('lost-interrupts') as HTMLElement;
const elLostShattered = document.getElementById('lost-shattered') as HTMLElement;
const elLostLevel = document.getElementById('lost-level') as HTMLElement;
const elLostGilded = document.getElementById('lost-gilded') as HTMLElement;
const btnLostRestart = document.getElementById('btn-lost-restart') as HTMLButtonElement;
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

const elDevBar = document.getElementById('dev-bar') as HTMLElement;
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

let activeOptions: SimInitOptions = {
  bandId: initialBand,
  chorusMode: initialMode,
  economyMode: initialEcon,
  startingGuardians: 2,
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
const audioTimeline: TimelineAudioEvent[] = [];

// UI draft focus state (cosmetic navigation only; authoritative state stays in sim-core).
let lvlFocusCard = 0;
let lvlFocusTargetIdx = 0;
let kilnFocusCard = 0;
let previewTick = 10;
let lastDraftSignature = '';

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

function getLevelUpTargets(): Array<{ label: string; ref: DraftTargetRef }> {
  const list: Array<{ label: string; ref: DraftTargetRef }> = [];
  for (const g of state.guardians) {
    const tag = g.payloads.length >= g.maxPayloadSlots ? 'SWAP' : `${g.payloads.length}/${g.maxPayloadSlots}`;
    list.push({ label: `${g.slotIndex + 1} · ${g.label} (${tag})`, ref: { kind: 'guardian', slotIndex: g.slotIndex } });
  }
  list.push({ label: `Hero (${state.hero.payloads.length}/1)`, ref: { kind: 'hero' } });
  const emptySb = state.sideboard.findIndex((s) => s.kind === 'empty');
  if (emptySb >= 0) {
    list.push({ label: `Shelf #${emptySb + 1}`, ref: { kind: 'sideboard', sideboardIndex: emptySb } });
  }
  return list;
}

function sendDraftCmdNow(cmd: DraftCommand): void {
  if (loopFrozen) {
    state = stepSim(state, {
      players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, draftCmd: cmd }],
    });
    recordAndPlayEvents(state);
    lastDraftSignature = '';
    renderFrame();
  } else {
    sampler.queueDraftCmd(cmd);
  }
}

function renderPayloadIconCanvas(payloadId: PayloadId): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 58;
  c.height = 58;
  const ctx = c.getContext('2d');
  if (ctx) {
    drawPayloadGlyph(ctx, payloadId, 29, 29, 17);
  }
  return c;
}

function findSynergyHint(payloadId: PayloadId): string | null {
  const def = PAYLOAD_CATALOG[payloadId];
  const owners: Array<{ owner: string; pid: PayloadId }> = [];
  for (const g of state.guardians) {
    for (const pid of g.payloads) owners.push({ owner: g.label, pid });
  }
  for (const pid of state.hero.payloads) owners.push({ owner: 'Hero', pid });
  for (const sb of state.sideboard) {
    if (sb.kind === 'payload') owners.push({ owner: 'Shelf', pid: sb.payloadId });
  }
  for (const entry of owners) {
    const ownedDef = PAYLOAD_CATALOG[entry.pid];
    if (def.pairWith === entry.pid || ownedDef.pairWith === payloadId) {
      return `SYNERGY · ${entry.owner}`;
    }
  }
  return null;
}

function rebuildLevelUpDom(): void {
  if (!state.pendingLevelUp) return;
  const tray = state.pendingLevelUp;
  const targets = getLevelUpTargets();
  if (lvlFocusTargetIdx >= targets.length) lvlFocusTargetIdx = 0;
  if (lvlFocusCard >= tray.cards.length) lvlFocusCard = 0;

  elLevelUpHeading.textContent = `Level ${tray.level} · Pick 1 Payload`;
  elLvlShards.textContent = String(state.shards);

  elLvlTargets.innerHTML = '';
  targets.forEach((t, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `target-btn${idx === lvlFocusTargetIdx ? ' active' : ''}`;
    btn.textContent = t.label;
    btn.addEventListener('click', () => {
      lvlFocusTargetIdx = idx;
      lastDraftSignature = '';
      renderFrame();
    });
    elLvlTargets.appendChild(btn);
  });

  elLvlCards.innerHTML = '';
  tray.cards.forEach((pid, idx) => {
    const def = PAYLOAD_CATALOG[pid];
    const synHint = findSynergyHint(pid);
    const card = document.createElement('div');
    card.className = `draft-tile${idx === lvlFocusCard ? ' focused' : ''}${synHint ? ' synergy-ready' : ''}`;
    card.addEventListener('mouseenter', () => {
      if (lvlFocusCard !== idx) {
        lvlFocusCard = idx;
        lastDraftSignature = '';
        renderFrame();
      }
    });
    card.addEventListener('click', () => {
      const targetRef = targets[lvlFocusTargetIdx]?.ref ?? { kind: 'hero' };
      sendDraftCmdNow({ type: 'level_pick', cardIndex: idx, target: targetRef });
    });

    card.appendChild(renderPayloadIconCanvas(pid));
    const title = document.createElement('div');
    title.className = 'tile-title';
    title.textContent = def.label;
    const tag = document.createElement('span');
    tag.className = 'tile-tag';
    tag.textContent = def.tag;

    const actions = document.createElement('div');
    actions.className = 'tile-actions';
    const btnPick = document.createElement('button');
    btnPick.type = 'button';
    btnPick.className = 'btn-mini buy';
    const curTarget = targets[lvlFocusTargetIdx];
    const shortTarget = curTarget ? curTarget.label.replace(/^\d+\s*·\s*/, '').replace(/\s*\(.*\)$/, '') : 'Hero';
    btnPick.textContent = idx === lvlFocusCard ? `Slot → ${shortTarget}` : 'Slot';
    btnPick.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const targetRef = targets[lvlFocusTargetIdx]?.ref ?? { kind: 'hero' };
      sendDraftCmdNow({ type: 'level_pick', cardIndex: idx, target: targetRef });
    });
    actions.appendChild(btnPick);

    if (state.shards >= 1) {
      const btnRe = document.createElement('button');
      btnRe.type = 'button';
      btnRe.className = 'btn-mini shard';
      btnRe.innerHTML = '↻ <i class="icon-shard icon-shard-sm" aria-hidden="true"></i>1';
      btnRe.title = 'Reroll this card only (1 Shard)';
      btnRe.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: idx });
      });
      actions.appendChild(btnRe);
    }

    card.appendChild(title);
    card.appendChild(tag);
    if (synHint) {
      const syn = document.createElement('span');
      syn.className = 'tile-synergy';
      syn.textContent = synHint;
      card.appendChild(syn);
    }
    card.appendChild(actions);
    elLvlCards.appendChild(card);
  });
}

function rebuildKilnDom(): void {
  if (!state.pendingKiln) return;
  const tray = state.pendingKiln;
  elKilnHeading.textContent = `Hot Kiln · Tier ${tray.tier}`;
  const interestNote =
    state.economyMode === 'surge_interest'
      ? `  ·  Interest: +1g / ${ECONOMY_RULES.interestPerGold}g (max +${ECONOMY_RULES.interestCap}g)`
      : '';
  elKilnStipendNote.textContent =
    tray.interestBonus > 0
      ? `+${tray.stipendBase}g Stipend  +${tray.interestBonus}g Interest${interestNote}`
      : `+${tray.stipendBase}g Stipend${interestNote}`;
  elKilnGold.textContent = String(state.gold);
  elKilnShards.textContent = String(state.shards);
  btnKilnRoll.textContent = `Reroll ${ECONOMY_RULES.rollCost}g`;
  btnKilnRoll.disabled = state.gold < ECONOMY_RULES.rollCost;

  // Active Chorus Line reorder row (with compact sculpted beast portraits!)
  elKilnLine.innerHTML = '';
  state.guardians.forEach((g, idx) => {
    const slot = document.createElement('div');
    slot.className = `line-slot${g.gilded ? ' gilded' : ''}`;

    const left = document.createElement('div');
    left.className = 'line-left';
    const miniPort = document.createElement('canvas');
    miniPort.className = 'line-portrait';
    miniPort.width = 48;
    miniPort.height = 48;
    drawGuardianPortrait(miniPort, g.kind, g.gilded);
    left.appendChild(miniPort);

    const info = document.createElement('div');
    info.className = 'line-info';
    const pips = g.gilded ? 'GILD-FUSED' : `${g.pieces}/3 pieces`;
    const payloads = g.payloads.map((p) => PAYLOAD_CATALOG[p].label).join(' · ') || 'Empty core';
    info.innerHTML = `<strong>${idx + 1}. ${g.label}</strong><span class="line-pips">${pips} · ${payloads}</span>`;
    left.appendChild(info);
    slot.appendChild(left);

    const ctrls = document.createElement('div');
    ctrls.style.display = 'flex';
    ctrls.style.gap = '3px';
    if (idx > 0) {
      const bL = document.createElement('button');
      bL.type = 'button';
      bL.className = 'btn-mini';
      bL.textContent = '←';
      bL.addEventListener('click', () => sendDraftCmdNow({ type: 'line_swap', indexA: idx, indexB: idx - 1 }));
      ctrls.appendChild(bL);
    }
    if (idx < state.guardians.length - 1) {
      const bR = document.createElement('button');
      bR.type = 'button';
      bR.className = 'btn-mini';
      bR.textContent = '→';
      bR.addEventListener('click', () => sendDraftCmdNow({ type: 'line_swap', indexA: idx, indexB: idx + 1 }));
      ctrls.appendChild(bR);
    }
    slot.appendChild(ctrls);
    elKilnLine.appendChild(slot);
  });
  for (let i = state.guardians.length; i < ECONOMY_RULES.maxActiveBandSize; i += 1) {
    const empty = document.createElement('div');
    empty.className = 'line-slot';
    empty.style.borderStyle = 'dashed';
    empty.style.opacity = '0.58';
    empty.innerHTML = `<div class="line-info"><strong>${i + 1}. Open</strong><span class="line-pips">Buy unowned piece</span></div>`;
    elKilnLine.appendChild(empty);
  }

  // 5 Guardian Piece Cards
  const shopCounts = new Map<string, number>();
  for (const k of tray.cards) shopCounts.set(k, (shopCounts.get(k) ?? 0) + 1);
  const lastActive = state.guardians[state.guardians.length - 1];
  elKilnCards.innerHTML = '';
  tray.cards.forEach((kind, idx) => {
    const def = GUARDIAN_CATALOG[kind];
    const owned = state.guardians.find((g) => g.kind === kind);
    const sbOwned = state.sideboard.find((s) => s.kind === 'guardian' && s.guardian.kind === kind);
    const currentPieces = owned ? owned.pieces : sbOwned && sbOwned.kind === 'guardian' ? sbOwned.guardian.pieces : 0;
    const isGildNext = currentPieces === 2;
    const isUpgrade2 = currentPieces === 1;
    const isFullPivot = currentPieces === 0 && state.guardians.length >= 4;
    const isShopPair = (shopCounts.get(kind) ?? 0) >= 2 && currentPieces === 0;

    const card = document.createElement('div');
    const canAfford = state.gold >= ECONOMY_RULES.pieceCost;
    card.className = `draft-tile${idx === kilnFocusCard ? ' focused' : ''}${isGildNext ? (canAfford ? ' gild3' : ' gild3 unaffordable') : isUpgrade2 ? ' upgrade2' : ''}`;
    card.addEventListener('mouseenter', () => {
      kilnFocusCard = idx;
    });

    const pCanvas = document.createElement('canvas');
    pCanvas.width = 76;
    pCanvas.height = 76;
    drawGuardianPortrait(pCanvas, kind, isGildNext);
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
      const next = pi === currentPieces;
      pip.className = `piece-pip${filled ? ' filled' : next ? ' next' : ''}${isGildNext && (filled || next) ? ' gild' : ''}`;
      pipsRow.appendChild(pip);
    }

    const tag = document.createElement('span');
    tag.className = `tile-tag${isGildNext ? ' gild' : ''}`;
    tag.textContent = isGildNext
      ? '3/3 · GILD-FUSE'
      : isUpgrade2
        ? '2/3 · +SLOT'
        : isFullPivot
          ? `⇄ PIVOT #4 · ${lastActive ? lastActive.label : 'Slot 4'}`
          : isShopPair
            ? `PAIR · ${ECONOMY_RULES.pieceCost}g`
            : `NEW · ${ECONOMY_RULES.pieceCost}g`;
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
    btnBuy.disabled = state.gold < ECONOMY_RULES.pieceCost;
    btnBuy.textContent = isGildNext ? `Fuse ${ECONOMY_RULES.pieceCost}g` : `Buy ${ECONOMY_RULES.pieceCost}g`;
    btnBuy.addEventListener('click', () => {
      sendDraftCmdNow(
        isFullPivot
          ? { type: 'kiln_buy', cardIndex: idx, replaceSlotIndex: 3 }
          : { type: 'kiln_buy', cardIndex: idx },
      );
    });
    actions.appendChild(btnBuy);

    if (state.shards >= 1) {
      const btnRe = document.createElement('button');
      btnRe.type = 'button';
      btnRe.className = 'btn-mini shard';
      btnRe.innerHTML = '↻ <i class="icon-shard icon-shard-sm" aria-hidden="true"></i>1';
      btnRe.title = 'Reroll this card only (1 Shard)';
      btnRe.addEventListener('click', () => sendDraftCmdNow({ type: 'shard_reroll', cardIndex: idx }));
      actions.appendChild(btnRe);
    }

    card.appendChild(title);
    card.appendChild(pipsRow);
    card.appendChild(tag);
    card.appendChild(meta);
    card.appendChild(statsLine);
    card.appendChild(actions);
    elKilnCards.appendChild(card);
  });

  // 3-Slot Unified Sideboard Shelf
  const firstGuardian = state.guardians[0];
  elKilnSideboard.innerHTML = '';
  state.sideboard.forEach((slot, sbIdx) => {
    const el = document.createElement('div');
    el.className = `sb-slot${slot.kind !== 'empty' ? ' filled' : ''}`;
    if (slot.kind === 'empty') {
      el.innerHTML = `<span>Shelf ${sbIdx + 1} · Empty</span>`;
    } else if (slot.kind === 'payload') {
      const pDef = PAYLOAD_CATALOG[slot.payloadId];
      el.innerHTML = `<span>${pDef.label} (${pDef.tag})</span>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-mini buy';
      btn.textContent = firstGuardian ? `Mount → ${firstGuardian.label}` : 'Mount → Hero';
      btn.style.flex = '0 0 auto';
      btn.addEventListener('click', () => {
        sendDraftCmdNow({
          type: 'sideboard_mount_payload',
          sideboardIndex: sbIdx,
          target: firstGuardian ? { kind: 'guardian', slotIndex: 0 } : { kind: 'hero' },
        });
      });
      el.appendChild(btn);
    } else {
      const gDef = GUARDIAN_CATALOG[slot.guardian.kind];
      el.innerHTML = `<span>${gDef.label} (${slot.guardian.pieces}/3)</span>`;
      if (state.guardians.length > 0) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-mini buy';
        btn.textContent = lastActive ? `Swap → ${lastActive.label}` : 'Swap #4';
        btn.style.flex = '0 0 auto';
        btn.addEventListener('click', () => {
          sendDraftCmdNow({
            type: 'sideboard_swap_guardian',
            sideboardIndex: sbIdx,
            activeSlotIndex: state.guardians.length - 1,
          });
        });
        el.appendChild(btn);
      }
    }
    elKilnSideboard.appendChild(el);
  });
}

function setStatus(nextMode: RunnerMode, text: string): void {
  mode = nextMode;
  statusLabel = text;
  elStatus.textContent = text;
  elStatus.className = 'mono-item status-badge';
}

function recordAndPlayEvents(nextState: SimState): void {
  if (nextState.tickEvents.length === 0) return;
  const timeSec = nextState.tick * SIM_FIXED_DT;
  for (const ev of nextState.tickEvents) {
    if (audioTimeline.length < 4000) {
      audioTimeline.push({ timeSec, event: { kind: ev.kind, intensity: ev.intensity } });
    }
  }
  audio.playEvents(nextState.tickEvents);
}

function updateBandButtons(band: BandId): void {
  btnBandCycle.textContent = band === 'bastion' ? 'Bastion' : 'Vanguard';
  pauseBandVanguard.classList.toggle('active', band === 'vanguard');
  pauseBandBastion.classList.toggle('active', band === 'bastion');
  lostBandVanguard.classList.toggle('active', band === 'vanguard');
  lostBandBastion.classList.toggle('active', band === 'bastion');
}

function updateHud(): void {
  const rs = getRenderState(state);
  const inDraft = rs.phase === 'level_up' || rs.phase === 'kiln';
  sampler.setOverlayActive(inDraft);
  document.querySelector('.shell')?.classList.toggle('modal-open', rs.phase !== 'running');

  const remaining = rs.hero.maxCracks - rs.hero.crackCount;
  for (const pip of elCrackPips) {
    const idx = Number(pip.dataset.pip ?? '0');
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
      for (let i = 0; i < standing; i += 1) elChorusDividers.appendChild(document.createElement('span'));
    }
    elChorusLabel.textContent = rs.chorus.readyFull ? 'READY' : `${rs.chorus.litCount}/${rs.chorus.standingSlots}`;
    elChorusLabel.classList.toggle('full', rs.chorus.readyFull);
    for (const pip of elSlotPips) {
      const slot = Number(pip.dataset.slot ?? '-1');
      const g = rs.guardians[slot];
      if (!g) {
        pip.hidden = true;
        continue;
      }
      pip.hidden = false;
      pip.dataset.glaze = g.glaze;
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
  btnMute.classList.toggle('muted', audio.isMuted());
  btnMute.textContent = audio.isMuted() ? 'SFX OFF' : 'SFX ON';

  elLevelUpOverlay.hidden = rs.phase !== 'level_up';
  elKilnOverlay.hidden = rs.phase !== 'kiln';
  elPauseOverlay.hidden = rs.phase !== 'paused';
  elLostOverlay.hidden = rs.phase !== 'lost';
  elVictoryOverlay.hidden = rs.phase !== 'victory';

  if (rs.phase === 'level_up' && rs.pendingLevelUp) {
    const sig = `L:${rs.tick}:${rs.shards}:${lvlFocusCard}:${lvlFocusTargetIdx}:${rs.pendingLevelUp.cards.join(',')}`;
    if (sig !== lastDraftSignature) {
      lastDraftSignature = sig;
      rebuildLevelUpDom();
    }
    const targets = getLevelUpTargets();
    const hovered = rs.pendingLevelUp.cards[lvlFocusCard] ?? rs.pendingLevelUp.cards[0]!;
    const targetRef = targets[lvlFocusTargetIdx]?.ref ?? { kind: 'hero' };
    renderer.renderPreview(previewCanvas, buildChorusPreviewState(state, hovered, targetRef, previewTick));
  } else if (rs.phase === 'kiln' && rs.pendingKiln) {
    const sig = `K:${rs.tick}:${rs.economy.gold}:${rs.shards}:${kilnFocusCard}:${rs.pendingKiln.cards.join(',')}:${rs.guardians.map((g) => g.kind + g.pieces).join(',')}:${rs.sideboard.map((s) => s.kind).join(',')}`;
    if (sig !== lastDraftSignature) {
      lastDraftSignature = sig;
      rebuildKilnDom();
    }
  } else {
    lastDraftSignature = '';
  }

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
    elStatus.textContent = rs.phase === 'paused' ? 'PAUSED' : rs.phase === 'lost' ? 'LOST' : statusLabel;
  }
}

function renderFrame(): void {
  renderer.render(getRenderState(state));
  updateHud();
}

function switchBand(band: BandId): void {
  activeOptions = { ...activeOptions, bandId: band };
  if (mode === 'replaying') stopReplay();
  sampler.queueBandSelect(band === 'bastion' ? 2 : 1);
  canvas.focus();
}

sampler.setCallbacks({
  onUserGesture: () => audio.unlock(),
  onToggleMute: () => {
    audio.toggleMute();
    updateHud();
  },
  onCycleBand: () => switchBand(state.bandId === 'vanguard' ? 'bastion' : 'vanguard'),
  onOverlayKey: (code: string) => {
    if (state.phase === 'level_up' && state.pendingLevelUp) {
      const targets = getLevelUpTargets();
      if (code === 'ArrowLeft' || code === 'KeyA') {
        lvlFocusCard = (lvlFocusCard + 4) % 5;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        lvlFocusCard = (lvlFocusCard + 1) % 5;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'ArrowUp' || code === 'KeyW') {
        lvlFocusTargetIdx = (lvlFocusTargetIdx + targets.length - 1) % targets.length;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'ArrowDown' || code === 'KeyS') {
        lvlFocusTargetIdx = (lvlFocusTargetIdx + 1) % targets.length;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'KeyX' || code === 'KeyQ') {
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: lvlFocusCard });
        return true;
      }
      if (code === 'Space' || code === 'Enter') {
        sendDraftCmdNow({
          type: 'level_pick',
          cardIndex: lvlFocusCard,
          target: targets[lvlFocusTargetIdx]?.ref ?? { kind: 'hero' },
        });
        return true;
      }
    } else if (state.phase === 'kiln' && state.pendingKiln) {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        kilnFocusCard = (kilnFocusCard + 4) % 5;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        kilnFocusCard = (kilnFocusCard + 1) % 5;
        lastDraftSignature = '';
        renderFrame();
        return true;
      }
      if (code === 'KeyX' || code === 'KeyQ') {
        sendDraftCmdNow({ type: 'shard_reroll', cardIndex: kilnFocusCard });
        return true;
      }
      if (code === 'Escape' || code === 'KeyP') {
        sendDraftCmdNow({ type: 'kiln_close' });
        return true;
      }
      if (code === 'Enter' || code === 'Space') {
        const kind = state.pendingKiln.cards[kilnFocusCard]!;
        const owned = state.guardians.some((g) => g.kind === kind);
        sendDraftCmdNow(
          !owned && state.guardians.length >= 4
            ? { type: 'kiln_buy', cardIndex: kilnFocusCard, replaceSlotIndex: 3 }
            : { type: 'kiln_buy', cardIndex: kilnFocusCard },
        );
        return true;
      }
    }
    return false;
  },
});

function startRecording(): void {
  recordedSeed = state.seed;
  recordedInputs = [];
  audioTimeline.length = 0;
  state = createInitialState(recordedSeed, activeOptions);
  activeReplay = null;
  setStatus('recording', 'REC 0f');
  renderFrame();
}

function stopRecording(): void {
  savedReplay = createReplayLog(recordedSeed, recordedInputs, 30, activeOptions);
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

btnKilnRoll.addEventListener('click', () => sendDraftCmdNow({ type: 'kiln_roll' }));
btnKilnClose.addEventListener('click', () => sendDraftCmdNow({ type: 'kiln_close' }));
btnBandCycle.addEventListener('click', () => switchBand(state.bandId === 'vanguard' ? 'bastion' : 'vanguard'));
pauseBandVanguard.addEventListener('click', () => switchBand('vanguard'));
pauseBandBastion.addEventListener('click', () => switchBand('bastion'));
lostBandVanguard.addEventListener('click', () => switchBand('vanguard'));
lostBandBastion.addEventListener('click', () => switchBand('bastion'));
btnMute.addEventListener('click', () => {
  audio.unlock();
  audio.toggleMute();
  updateHud();
  canvas.focus();
});
btnResume.addEventListener('click', () => {
  if (state.phase === 'paused') sampler.queueTogglePause();
  canvas.focus();
});
btnPauseRestart.addEventListener('click', () => {
  if (mode === 'replaying') stopReplay();
  sampler.queueRestart();
  canvas.focus();
});
btnLostRestart.addEventListener('click', () => {
  if (mode === 'replaying') stopReplay();
  sampler.queueRestart();
  canvas.focus();
});
btnVicRestart.addEventListener('click', () => {
  if (mode === 'replaying') stopReplay();
  sampler.queueRestart();
  canvas.focus();
});
btnRecord.addEventListener('click', () => {
  if (mode === 'recording') stopRecording();
  else startRecording();
  canvas.focus();
});
btnPlayReplay.addEventListener('click', () => {
  if (savedReplay) playReplay(savedReplay);
  canvas.focus();
});
btnStopReplay.addEventListener('click', () => {
  stopReplay();
  canvas.focus();
});
btnPause.addEventListener('click', () => sampler.queueTogglePause());
btnRestart.addEventListener('click', () => {
  if (mode === 'replaying') stopReplay();
  sampler.queueRestart();
  canvas.focus();
});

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
    const frame = activeReplay.inputs[replayCursor]!;
    state = stepSim(state, frame);
    recordAndPlayEvents(state);
    replayCursor += 1;
    setStatus('replaying', `REPLAY ${replayCursor}/${activeReplay.inputs.length}`);
    return;
  }

  const input = sampler.sample();
  if (mode === 'recording') {
    recordedInputs.push(input);
    state = stepSim(state, input);
    recordAndPlayEvents(state);
    setStatus('recording', `REC ${recordedInputs.length}f`);
    return;
  }
  state = stepSim(state, input);
  recordAndPlayEvents(state);
}

let accumulator = 0;
let lastTime = performance.now();

function loop(now: number): void {
  if (!loopFrozen) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += dt;
    let steps = 0;
    while (accumulator >= SIM_FIXED_DT && steps < 4) {
      advanceOneTick();
      accumulator -= SIM_FIXED_DT;
      steps += 1;
    }
    if (state.phase === 'level_up') {
      previewTick += 1;
    }
    renderFrame();
  } else {
    lastTime = now;
  }
  requestAnimationFrame(loop);
}

window.__SUNGLAZE_RUNNER__ = {
  getProtocolHash: () => SIM_PROTOCOL_HASH,
  getTick: () => state.tick,
  getStateHash: () => computeStateHash(state),
  getPhase: () => state.phase,
  getSnapshot: () => getRenderState(state),
  setOptions: (opts: SimInitOptions) => {
    activeOptions = { ...activeOptions, ...opts };
    audioTimeline.length = 0;
    state = createInitialState(state.seed, activeOptions);
    lastDraftSignature = '';
    renderFrame();
  },
  freezeLoop: (frozen: boolean) => {
    loopFrozen = frozen;
    accumulator = 0;
    lastTime = performance.now();
  },
  getAudioTimeline: () => audioTimeline.map((item) => ({ timeSec: item.timeSec, event: { ...item.event } })),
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
  stepBatch: (inputs: SimInputFrame[]) => {
    for (const frame of inputs) {
      state = stepSim(state, frame);
      recordAndPlayEvents(state);
    }
    renderFrame();
    return { tick: state.tick, stateHash: computeStateHash(state) };
  },
  recordTicks: (ticks: number, inputs?: SimInputFrame[]) => {
    const seq =
      inputs ??
      Array.from({ length: ticks }, () => ({
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0 as const }],
      }));
    const log = createReplayLog(state.seed, seq, 30, activeOptions);
    savedReplay = log;
    renderFrame();
    return log;
  },
  triggerStrike: () => sampler.queueStrike(),
  togglePause: () => sampler.queueTogglePause(),
  triggerRestart: () => {
    if (mode === 'replaying') stopReplay();
    sampler.queueRestart();
  },
  renderNow: () => renderFrame(),
  setPreviewTick: (t: number) => {
    previewTick = t;
    renderFrame();
  },
  setLevelUpFocus: (cardIndex: number, targetIndex = 0) => {
    lvlFocusCard = cardIndex;
    lvlFocusTargetIdx = targetIndex;
    lastDraftSignature = '';
    renderFrame();
  },
};

renderFrame();
requestAnimationFrame(loop);
