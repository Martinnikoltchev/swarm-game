import {
  FIXED_DT,
  buildRenderState,
  createInitialState,
  runReplay,
  stepSim,
  type PlayerInput,
  type RenderState,
  type ReplayData,
  type ReplayRunResult,
} from '@sunglaze/sim-core';
import { renderCourtyard } from './renderer.js';

declare global {
  interface Window {
    __SUNGLAZE_REPLAY_CHECK__?: (replay: ReplayData, checkpointEvery?: number) => ReplayRunResult;
    __SUNGLAZE_STATE__?: () => RenderState;
  }
}

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game-canvas element.');
}
const ctx = canvas.getContext('2d');
if (!ctx) {
  throw new Error('Could not initialize 2D canvas context.');
}

const crackPipsEl = document.getElementById('crack-pips')!;
const chorusFillEl = document.getElementById('chorus-fill')!;
const chorusLabelEl = document.getElementById('chorus-label')!;
const statTimeEl = document.getElementById('stat-time')!;
const statKillsEl = document.getElementById('stat-kills')!;
const statDropsEl = document.getElementById('stat-drops')!;
const lostOverlayEl = document.getElementById('lost-overlay')!;
const lostSummaryEl = document.getElementById('lost-summary')!;
const restartBtn = document.getElementById('restart-btn') as HTMLButtonElement;

const pressedKeys = new Set<string>();
let queuedStrike = false;
let queuedRestart = false;
let padStrikePrev = false;
let padRestartPrev = false;

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (
    code === 'ArrowUp' ||
    code === 'ArrowDown' ||
    code === 'ArrowLeft' ||
    code === 'ArrowRight' ||
    code === 'Space'
  ) {
    e.preventDefault();
  }
  if (!pressedKeys.has(code)) {
    if (code === 'Space' || code === 'KeyJ' || code === 'Enter') {
      queuedStrike = true;
    }
    if (code === 'KeyR') {
      queuedRestart = true;
    }
  }
  pressedKeys.add(code);
});

window.addEventListener('keyup', (e) => {
  pressedKeys.delete(e.code);
});

window.addEventListener('blur', () => {
  pressedKeys.clear();
});

canvas.addEventListener('pointerdown', () => {
  queuedStrike = true;
});

restartBtn.addEventListener('click', () => {
  queuedRestart = true;
  restartBtn.blur();
});

function readGamepad(): { mx: number; my: number; strike: boolean; restart: boolean } {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const pad = pads[0];
  if (!pad) {
    padStrikePrev = false;
    padRestartPrev = false;
    return { mx: 0, my: 0, strike: false, restart: false };
  }
  const dead = 0.22;
  const ax = Math.abs(pad.axes[0] ?? 0) > dead ? (pad.axes[0] ?? 0) : 0;
  const ay = Math.abs(pad.axes[1] ?? 0) > dead ? (pad.axes[1] ?? 0) : 0;
  const dUp = pad.buttons[12]?.pressed ? -1 : 0;
  const dDown = pad.buttons[13]?.pressed ? 1 : 0;
  const dLeft = pad.buttons[14]?.pressed ? -1 : 0;
  const dRight = pad.buttons[15]?.pressed ? 1 : 0;

  const strikeDown = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed);
  const restartDown = Boolean(pad.buttons[9]?.pressed);
  const strikeEdge = strikeDown && !padStrikePrev;
  const restartEdge = restartDown && !padRestartPrev;
  padStrikePrev = strikeDown;
  padRestartPrev = restartDown;

  return {
    mx: ax !== 0 ? ax : dLeft + dRight,
    my: ay !== 0 ? ay : dUp + dDown,
    strike: strikeEdge,
    restart: restartEdge,
  };
}

function sampleInput(): PlayerInput {
  let mx = 0;
  let my = 0;
  if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) mx -= 1;
  if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) mx += 1;
  if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) my -= 1;
  if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) my += 1;

  const pad = readGamepad();
  if (mx === 0 && my === 0) {
    mx = pad.mx;
    my = pad.my;
  }

  const strike = queuedStrike || pad.strike;
  const restart = queuedRestart || pad.restart;
  queuedStrike = false;
  queuedRestart = false;

  return { moveX: mx, moveY: my, strike, restart };
}

function formatClock(sec: number): string {
  const whole = Math.floor(sec);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

let lastPipCount = -1;
let lastCrackValue = -1;
let lastPhase = '';

function updateHud(renderState: RenderState): void {
  if (lastPipCount !== renderState.hero.maxCracks || lastCrackValue !== renderState.hero.cracks) {
    lastPipCount = renderState.hero.maxCracks;
    lastCrackValue = renderState.hero.cracks;
    crackPipsEl.innerHTML = '';
    for (let i = 0; i < renderState.hero.maxCracks; i += 1) {
      const pip = document.createElement('span');
      const cracked = i >= renderState.hero.maxCracks - renderState.hero.cracks;
      pip.className = cracked ? 'pip cracked' : 'pip';
      crackPipsEl.appendChild(pip);
    }
  }

  const pct = Math.min(100, (renderState.chorus.charge / renderState.chorus.maxCharge) * 100);
  chorusFillEl.style.width = `${pct.toFixed(1)}%`;
  if (renderState.chorus.fullReady) {
    chorusFillEl.classList.add('full');
    chorusLabelEl.textContent = 'Full Chorus Ready (2/2)';
  } else if (renderState.chorus.litSlots >= 1) {
    chorusFillEl.classList.remove('full');
    chorusLabelEl.textContent = 'Slot 1 Ready (1/2) — Hold for Full';
  } else {
    chorusFillEl.classList.remove('full');
    chorusLabelEl.textContent = 'Charging Chorus Light...';
  }

  statTimeEl.textContent = formatClock(renderState.elapsedSec);
  statKillsEl.textContent = String(renderState.kills);
  statDropsEl.textContent = String(renderState.dropsCollected);

  if (lastPhase !== renderState.phase) {
    lastPhase = renderState.phase;
    if (renderState.phase === 'lost') {
      const foeWord = renderState.kills === 1 ? 'Swarmer' : 'Swarmers';
      const shardWord = renderState.dropsCollected === 1 ? 'shard' : 'shards';
      const strikeWord =
        renderState.chorus.fullChorusCount === 1 ? 'full Chorus strike' : 'full Chorus strikes';
      lostOverlayEl.classList.toggle('align-bottom', renderState.hero.y < 0);
      lostOverlayEl.classList.remove('hidden');
      lostSummaryEl.textContent = `Swarmers cracked your vessel at ${formatClock(renderState.elapsedSec)}. You broke ${renderState.kills}\u00a0${foeWord}, gathered ${renderState.dropsCollected}\u00a0${shardWord}, and landed ${renderState.chorus.fullChorusCount}\u00a0${strikeWord}.`;
      restartBtn.focus();
    } else {
      lostOverlayEl.classList.add('hidden');
    }
  }
}

let simState = createInitialState(20261231);
let lastRenderState = buildRenderState(simState);
let accumulator = 0;
let lastFrameMs = performance.now();

// Read-only verification hook for cross-engine V8 vs browser replay checks.
window.__SUNGLAZE_REPLAY_CHECK__ = (replay: ReplayData, checkpointEvery = 60): ReplayRunResult => {
  return runReplay(replay, checkpointEvery);
};
window.__SUNGLAZE_STATE__ = (): RenderState => lastRenderState;

function frame(nowMs: number): void {
  const deltaSec = Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  accumulator += deltaSec;

  while (accumulator >= FIXED_DT) {
    const input = sampleInput();
    simState = stepSim(simState, input);
    accumulator -= FIXED_DT;
  }

  lastRenderState = buildRenderState(simState);
  renderCourtyard(ctx!, lastRenderState);
  updateHud(lastRenderState);
  requestAnimationFrame(frame);
}

renderCourtyard(ctx, lastRenderState);
updateHud(lastRenderState);
requestAnimationFrame(frame);
