import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Structural Canary Gate for v0.2+ (protected path).
 * Proves two non-negotiable failure modes remain real without pinning brittle timing bands:
 * 1. Idle-Hero + Strong Band MUST lose cleanly across both bands.
 * 2. Skilled-Hero + No Band (kiting & striking) MUST lose cleanly.
 */
const [, , simDistArg] = process.argv;
if (!simDistArg) {
  console.error('Usage: node verify-canaries.mjs <trusted_sim_dist_dir>');
  process.exit(2);
}

const simEntry = pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href;
const sim = await import(simEntry);

const IDLE_FRAME = {
  players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0 }],
};

// 1. Idle-Hero + Strong Band MUST lose across both bands (up to 90 simulated seconds).
for (const bandId of ['vanguard', 'bastion']) {
  let state = sim.createInitialState(90123001, { bandId, chorusMode: 'chorus', startingGuardians: 2 });
  let ticks = 0;
  const maxTicks = 60 * 90;
  while (ticks < maxTicks && state.phase !== 'lost') {
    if (state.phase === 'level_up') {
      state = sim.stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }],
      });
      ticks += 1;
      continue;
    }
    if (state.phase === 'kiln') {
      state = sim.stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, draftCmd: { type: 'kiln_close' } }],
      });
      ticks += 1;
      continue;
    }
    state = sim.stepSim(state, IDLE_FRAME);
    ticks += 1;
  }
  assert.equal(state.phase, 'lost', `[canary] Idle-Hero + ${bandId} survived ${maxTicks / 60}s without losing`);
  assert.ok(state.lossCause !== null && state.lossCause !== undefined, `[canary] Idle-Hero + ${bandId} missing lossCause`);
  console.log(`[verify:canary] OK — Idle-Hero + ${bandId} lost cleanly at ${(ticks / 60).toFixed(1)}s (cause=${state.lossCause})`);
}

// 2. Skilled-Hero + No Band MUST lose (up to 120 simulated seconds).
{
  let state = sim.createInitialState(90123002, { bandId: 'vanguard', chorusMode: 'chorus', startingGuardians: 0 });
  assert.equal(state.guardians.length, 0, '[canary] No-Band run must start with 0 guardians');
  let ticks = 0;
  const maxTicks = 60 * 120;
  while (ticks < maxTicks && state.phase !== 'lost') {
    if (state.phase === 'level_up') {
      state = sim.stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }],
      });
      ticks += 1;
      continue;
    }
    if (state.phase === 'kiln') {
      state = sim.stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, draftCmd: { type: 'kiln_close' } }],
      });
      ticks += 1;
      continue;
    }
    let ax = 0;
    let ay = 0;
    for (const e of state.enemies) {
      const dx = state.hero.x - e.x;
      const dy = state.hero.y - e.y;
      const d = sim.detHypot(dx, dy) + 1;
      if (d < 220) {
        const w = 1 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    for (const hz of state.hazards) {
      const dx = state.hero.x - hz.x;
      const dy = state.hero.y - hz.y;
      const d = sim.detHypot(dx, dy) + 1;
      if (d < hz.radius + 70) {
        const w = 4 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    ax += -state.hero.x * 0.000015;
    ay += -state.hero.y * 0.000015;
    const len = sim.detHypot(ax, ay) || 1;
    state = sim.stepSim(state, {
      players: [{
        moveX: ax / len,
        moveY: ay / len,
        strike: ticks % 18 === 0,
        togglePause: false,
        restart: false,
        bandSelect: 0,
      }],
    });
    ticks += 1;
  }
  assert.equal(state.phase, 'lost', `[canary] Skilled-Hero + No-Band survived ${maxTicks / 60}s without losing`);
  assert.ok(state.lossCause !== null && state.lossCause !== undefined, '[canary] No-Band run missing lossCause');
  console.log(`[verify:canary] OK — Skilled-Hero + No-Band lost cleanly at ${(ticks / 60).toFixed(1)}s (cause=${state.lossCause})`);
}

console.log('[verify:canary] ALL structural failure canaries PASSED.');
