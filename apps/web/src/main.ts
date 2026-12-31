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
import type { ReplayLog, SimInputFrame, SimState } from '@game/sim-core';
import { UnifiedInputSampler } from './input.js';
import { SunlitArenaRenderer } from './renderer.js';

const DEFAULT_SEED = 20261231;

interface RunnerApi {
  getProtocolHash: () => string;
  getTick: () => number;
  getStateHash: () => string;
  getPhase: () => SimState['phase'];
  getSnapshot: () => ReturnType<typeof getRenderState>;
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
const sampler = new UnifiedInputSampler();
sampler.attach();

const elChorusFill = document.getElementById('chorus-fill') as HTMLElement;
const elChorusLabel = document.getElementById('chorus-label') as HTMLElement;
const elSlotPips = Array.from(document.querySelectorAll<HTMLElement>('.slot-pip'));
const elStatStrikes = document.getElementById('stat-strikes') as HTMLElement;
const elStatDefeated = document.getElementById('stat-defeated') as HTMLElement;
const elStatus = document.getElementById('runner-status') as HTMLElement;
const elDiagProto = document.getElementById('diag-proto') as HTMLElement;
const elDiagTick = document.getElementById('diag-tick') as HTMLElement;
const elDiagHash = document.getElementById('diag-hash') as HTMLElement;
const elPauseOverlay = document.getElementById('pause-overlay') as HTMLElement;
const elPauseTick = document.getElementById('pause-tick') as HTMLElement;

const btnRecord = document.getElementById('btn-record') as HTMLButtonElement;
const btnPlayReplay = document.getElementById('btn-play-replay') as HTMLButtonElement;
const btnStopReplay = document.getElementById('btn-stop-replay') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnPauseRestart = document.getElementById('btn-pause-restart') as HTMLButtonElement;

elDiagProto.textContent = SIM_PROTOCOL_HASH;

let state: SimState = createInitialState(DEFAULT_SEED);
let mode: RunnerMode = 'live';
let statusLabel = 'LIVE';
let recordedSeed = DEFAULT_SEED;
let recordedInputs: SimInputFrame[] = [];
let savedReplay: ReplayLog | null = null;
let activeReplay: ReplayLog | null = null;
let replayCursor = 0;

function setStatus(nextMode: RunnerMode, text: string): void {
  mode = nextMode;
  statusLabel = text;
  elStatus.textContent = text;
  elStatus.className = 'stat-v status-badge';
  if (nextMode === 'recording') elStatus.classList.add('rec');
  if (nextMode === 'replaying') elStatus.classList.add('replay');
  if (nextMode === 'error') elStatus.classList.add('err');
}

function updateHud(): void {
  const rs = getRenderState(state);
  elChorusFill.style.transform = `scaleX(${rs.chorus.charge01.toFixed(4)})`;
  elChorusLabel.textContent = rs.chorus.readyFull
    ? 'FULL'
    : `${rs.chorus.litCount}/${rs.chorus.totalSlots}`;
  elChorusLabel.classList.toggle('full', rs.chorus.readyFull);

  for (const pip of elSlotPips) {
    const slot = Number(pip.dataset.slot ?? '-1');
    pip.classList.toggle('lit', slot < rs.chorus.litCount);
  }

  elStatStrikes.textContent = String(rs.hud.totalStrikes);
  elStatDefeated.textContent = String(rs.hud.totalDefeated);
  elDiagTick.textContent = String(rs.tick);
  elDiagHash.textContent = computeStateHash(state);
  elPauseTick.textContent = String(rs.tick);

  const isPaused = rs.phase === 'paused';
  elPauseOverlay.hidden = !isPaused;
  btnPause.textContent = isPaused ? 'Resume' : 'Pause';

  if (isPaused) {
    elStatus.textContent = 'PAUSED';
    elStatus.className = 'stat-v status-badge paused';
  } else {
    elStatus.textContent = statusLabel;
    elStatus.className = 'stat-v status-badge';
    if (mode === 'recording') elStatus.classList.add('rec');
    if (mode === 'replaying') elStatus.classList.add('replay');
    if (mode === 'error') elStatus.classList.add('err');
  }

  btnRecord.classList.toggle('recording', mode === 'recording');
  btnRecord.textContent = mode === 'recording' ? 'Stop Rec' : 'Record';
  btnPlayReplay.disabled = savedReplay === null || mode === 'recording' || mode === 'replaying';
  btnStopReplay.hidden = mode !== 'replaying';
  void statusLabel;
}

function renderFrame(): void {
  renderer.render(getRenderState(state));
  updateHud();
}

function startRecording(): void {
  recordedSeed = state.seed;
  recordedInputs = [];
  state = createInitialState(recordedSeed);
  activeReplay = null;
  setStatus('recording', 'REC 0f');
  renderFrame();
}

function stopRecording(): void {
  savedReplay = createReplayLog(recordedSeed, recordedInputs, 30);
  setStatus('live', `SAVED ${recordedInputs.length}f`);
  renderFrame();
}

function playReplay(replay: ReplayLog): void {
  const check = runReplay(replay);
  if (!check.ok) {
    setStatus('error', 'MISMATCH');
    elStatus.title = check.error ?? 'Replay verification failed';
    console.error('[runner] Replay rejected:', check.error);
    renderFrame();
    return;
  }
  savedReplay = replay;
  activeReplay = replay;
  replayCursor = 0;
  state = createInitialState(replay.seed);
  setStatus('replaying', `REPLAY 0/${replay.inputs.length}`);
  renderFrame();
}

function stopReplay(): void {
  activeReplay = null;
  replayCursor = 0;
  setStatus('live', 'LIVE');
  renderFrame();
}

btnRecord.addEventListener('click', () => {
  if (mode === 'recording') {
    stopRecording();
  } else {
    startRecording();
  }
  canvas.focus();
});

btnPlayReplay.addEventListener('click', () => {
  if (savedReplay) {
    playReplay(savedReplay);
  }
  canvas.focus();
});

btnStopReplay.addEventListener('click', () => {
  stopReplay();
  canvas.focus();
});

btnPause.addEventListener('click', () => {
  sampler.queueTogglePause();
});

btnResume.addEventListener('click', () => {
  if (state.phase === 'paused') {
    sampler.queueTogglePause();
  }
  canvas.focus();
});

btnRestart.addEventListener('click', () => {
  if (mode === 'replaying') stopReplay();
  sampler.queueRestart();
  canvas.focus();
});

btnPauseRestart.addEventListener('click', () => {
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
      if (expectedHash !== undefined && actualHash !== expectedHash) {
        setStatus('error', 'MISMATCH');
      } else {
        setStatus('live', 'REPLAY MATCH');
      }
      activeReplay = null;
      return;
    }
    const frame = activeReplay.inputs[replayCursor]!;
    state = stepSim(state, frame);
    replayCursor += 1;
    setStatus('replaying', `REPLAY ${replayCursor}/${activeReplay.inputs.length}`);
    return;
  }

  const input = sampler.sample();
  if (mode === 'recording') {
    recordedInputs.push(input);
    state = stepSim(state, input);
    setStatus('recording', `REC ${recordedInputs.length}f`);
    return;
  }

  state = stepSim(state, input);
}

let accumulator = 0;
let lastTime = performance.now();

function loop(now: number): void {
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
  requestAnimationFrame(loop);
}

// Minimal deterministic verification API for headless browser/cross-engine checks.
window.__SUNGLAZE_RUNNER__ = {
  getProtocolHash: () => SIM_PROTOCOL_HASH,
  getTick: () => state.tick,
  getStateHash: () => computeStateHash(state),
  getPhase: () => state.phase,
  getSnapshot: () => getRenderState(state),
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
    }
    renderFrame();
    return { tick: state.tick, stateHash: computeStateHash(state) };
  },
  recordTicks: (ticks: number, inputs?: SimInputFrame[]) => {
    const seq = inputs ?? Array.from({ length: ticks }, () => ({
      players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false }],
    }));
    const log = createReplayLog(state.seed, seq, 30);
    savedReplay = log;
    renderFrame();
    return log;
  },
  triggerStrike: () => {
    sampler.queueStrike();
  },
  togglePause: () => {
    sampler.queueTogglePause();
  },
  triggerRestart: () => {
    if (mode === 'replaying') stopReplay();
    sampler.queueRestart();
  },
  renderNow: () => renderFrame(),
};

renderFrame();
requestAnimationFrame(loop);
