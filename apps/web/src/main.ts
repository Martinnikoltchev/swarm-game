import {
  SIM_FIXED_DT,
  SIM_PROTOCOL_HASH,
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
  LossCause,
  ReplayLog,
  SimInitOptions,
  SimInputFrame,
  SimState,
} from '@game/sim-core';
import { CeramicAudioEngine } from './audio.js';
import { renderTimelineToWavBytes } from './audio-synth.js';
import type { TimelineAudioEvent } from './audio-synth.js';
import { UnifiedInputSampler } from './input.js';
import { SunlitArenaRenderer } from './renderer.js';

const DEFAULT_SEED = 20261231;

const params = new URLSearchParams(window.location.search);
const initialBand: BandId = params.get('band') === 'bastion' ? 'bastion' : 'vanguard';
const initialMode: ChorusMode = params.get('mode') === 'flat' ? 'flat_cooldown' : 'chorus';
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
}

declare global {
  interface Window {
    __SUNGLAZE_RUNNER__?: RunnerApi;
  }
}

type RunnerMode = 'live' | 'recording' | 'replaying' | 'error';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new SunlitArenaRenderer(canvas);
const audio = new CeramicAudioEngine();
const sampler = new UnifiedInputSampler();
sampler.attach();

const elCrackPips = Array.from(document.querySelectorAll<HTMLElement>('#crack-pips .pip'));
const elStrikeTitle = document.getElementById('strike-title') as HTMLElement;
const elChorusSlots = document.getElementById('chorus-slots') as HTMLElement;
const elSlotPips = Array.from(document.querySelectorAll<HTMLElement>('#chorus-slots .slot-pip'));
const elChorusFill = document.getElementById('chorus-fill') as HTMLElement;
const elChorusLabel = document.getElementById('chorus-label') as HTMLElement;
const elStatTime = document.getElementById('stat-time') as HTMLElement;
const elStatDefeated = document.getElementById('stat-defeated') as HTMLElement;
const btnBandCycle = document.getElementById('btn-band-cycle') as HTMLButtonElement;
const btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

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
const btnLostRestart = document.getElementById('btn-lost-restart') as HTMLButtonElement;
const lostBandVanguard = document.getElementById('lost-band-vanguard') as HTMLButtonElement;
const lostBandBastion = document.getElementById('lost-band-bastion') as HTMLButtonElement;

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

function formatTime(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatLossCause(cause: LossCause | null): string {
  if (cause === 'heavy') return "Broken by a Heavy's shatter-swing.";
  if (cause === 'thrower') return 'Caught inside a Thrower crimson ring.';
  if (cause === 'swarmer') return 'Overwhelmed by the perimeter swarm.';
  return 'Your ceramic armor broke.';
}

function setStatus(nextMode: RunnerMode, text: string): void {
  mode = nextMode;
  statusLabel = text;
  elStatus.textContent = text;
  elStatus.className = 'mono-item status-badge';
  if (nextMode === 'recording') elStatus.classList.add('rec');
  if (nextMode === 'replaying') elStatus.classList.add('replay');
  if (nextMode === 'error') elStatus.classList.add('err');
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
  btnBandCycle.textContent = band === 'bastion' ? 'Bastion · B' : 'Vanguard · B';
  pauseBandVanguard.classList.toggle('active', band === 'vanguard');
  pauseBandBastion.classList.toggle('active', band === 'bastion');
  lostBandVanguard.classList.toggle('active', band === 'vanguard');
  lostBandBastion.classList.toggle('active', band === 'bastion');
}

function updateHud(): void {
  const rs = getRenderState(state);

  // 4 discrete cracking/askew Hero INTEGRITY squares
  const remaining = rs.hero.maxCracks - rs.hero.crackCount;
  for (const pip of elCrackPips) {
    const idx = Number(pip.dataset.pip ?? '0');
    pip.classList.toggle('cracked', idx >= remaining);
  }

  // Chorus traveling medallions OR neutral flat cooldown bar (unlabelled A/B mode)
  const isChorus = rs.chorus.mode === 'chorus';
  elStrikeTitle.textContent = isChorus ? 'Chorus' : 'Strike';
  elChorusSlots.hidden = !isChorus;
  elChorusFill.classList.toggle('flat', !isChorus);
  elChorusFill.style.transform = `scaleX(${rs.chorus.charge01.toFixed(4)})`;

  if (isChorus) {
    elChorusLabel.textContent = rs.chorus.readyFull
      ? 'FULL'
      : `${rs.chorus.litCount}/${rs.chorus.standingSlots}`;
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
    }
  } else {
    elChorusLabel.textContent = rs.chorus.flatReady ? 'READY' : 'WAIT';
    elChorusLabel.classList.toggle('full', rs.chorus.flatReady);
  }

  elStatTime.textContent = formatTime(rs.elapsedSec);
  elStatDefeated.textContent = String(rs.hud.totalDefeated);
  updateBandButtons(rs.bandId);

  btnMute.classList.toggle('muted', audio.isMuted());
  btnMute.textContent = audio.isMuted() ? 'SFX OFF' : 'SFX ON';

  elPauseOverlay.hidden = rs.phase !== 'paused';
  elLostOverlay.hidden = rs.phase !== 'lost';
  if (rs.phase === 'lost') {
    elLostCause.textContent = formatLossCause(rs.hud.lossCause);
    elLostTime.textContent = formatTime(rs.elapsedSec);
    elLostDefeated.textContent = String(rs.hud.totalDefeated);
    elLostInterrupts.textContent = String(rs.hud.totalHeavyInterrupts);
    elLostShattered.textContent = String(rs.hud.totalGuardiansShattered);
  }

  if (showDev) {
    elDiagTick.textContent = String(rs.tick);
    elDiagHash.textContent = computeStateHash(state);
    btnPause.textContent = rs.phase === 'paused' ? 'Resume' : 'Pause';
    btnRecord.classList.toggle('recording', mode === 'recording');
    btnRecord.textContent = mode === 'recording' ? 'Stop' : 'Record';
    btnPlayReplay.disabled = savedReplay === null || mode === 'recording' || mode === 'replaying';
    btnStopReplay.hidden = mode !== 'replaying';
    if (rs.phase === 'paused') {
      elStatus.textContent = 'PAUSED';
    } else if (rs.phase === 'lost') {
      elStatus.textContent = 'LOST';
    } else {
      elStatus.textContent = statusLabel;
    }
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
  onCycleBand: () => {
    switchBand(state.bandId === 'vanguard' ? 'bastion' : 'vanguard');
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
btnPause.addEventListener('click', () => {
  sampler.queueTogglePause();
});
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
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i] ?? 0);
    }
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
    const seq = inputs ?? Array.from({ length: ticks }, () => ({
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
};

renderFrame();
requestAnimationFrame(loop);
