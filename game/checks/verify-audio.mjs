import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Deterministic Acoustic DSP Mix Sanity Gate (protected path).
 *
 * Drives a real 22-second active gameplay simulation from `sim-core` (movement,
 * Chorus strikes, pickups, Heavy windup/slam/interrupt, level-up, Hot Kiln ring,
 * damage cues, and Boss arrival), maps authoritative `SimEvent[]` through the
 * live shared `audio-synth.js` mixer, and independently decodes the PCM WAV
 * output to verify:
 *   - Valid RIFF/WAVE 16-bit PCM header and sample length
 *   - Zero NaN/Infinity samples
 *   - Peak amplitude finite and bounded (0.02 .. 1.0)
 *   - Hard-clipping ratio < 1%
 *   - Non-silent RMS level within [-45 dB, -3 dB]
 *   - Zero Tier-3 critical voice drops (`droppedHighPriority === 0`) even under
 *     dense Tier-1 pickup/hit voice-cap saturation
 *
 * Objective DSP sanity only; subjective mix/sound feel remains "unjudged" until heard.
 *
 * Usage:
 *   node game/checks/verify-audio.mjs [web_dist_js_dir] [sim_dist_dir]
 */
const [, , webJsArg = 'game/apps/web/dist/js', simDistArg = 'game/packages/sim-core/dist'] = process.argv;

const sim = await import(pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href);
const audio = await import(pathToFileURL(path.join(path.resolve(webJsArg), 'audio-synth.js')).href);

assert.equal(
  typeof audio.mapSimEventsToAudioEvents,
  'function',
  '[verify:audio] audio-synth.js missing mapSimEventsToAudioEvents export',
);
assert.equal(
  typeof audio.analyzeTimelineAudio,
  'function',
  '[verify:audio] audio-synth.js missing analyzeTimelineAudio export',
);
assert.equal(
  typeof audio.renderTimelineToWavBytes,
  'function',
  '[verify:audio] audio-synth.js missing renderTimelineToWavBytes export',
);

const IDLE = {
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

function frame(overrides = {}) {
  return { players: [{ ...IDLE, ...overrides }] };
}

/**
 * Generates a real 22-second active gameplay audio event timeline directly from sim-core.
 * Uses bossArrivalSec=20 so the timeline naturally exercises early swarmers, Heavy windup/
 * interrupt, pickups, level-up, Hot Kiln ring (pre-heat at 10s), damage cues, and Boss arrival.
 */
function simulateActiveGameplayTimeline() {
  let state = sim.createInitialState(880201, {
    bandId: 'vanguard',
    chorusMode: 'chorus',
    economyMode: 'surge_interest',
    startingGuardians: 2,
    bossArrivalSec: 20,
    startAtTitle: true,
  });

  const timeline = [];
  const simEventTypesSeen = new Set();
  const dt = 1 / (sim.SIM_TICK_RATE ?? 60);
  let simTimeSec = 0;

  const collect = (st, tSec) => {
    if (!Array.isArray(st.simEvents) || st.simEvents.length === 0) return;
    for (const ev of st.simEvents) simEventTypesSeen.add(ev.type);
    const mapped = audio.mapSimEventsToAudioEvents(st.simEvents, tSec);
    for (const item of mapped) timeline.push(item);
  };

  // Start run from Title so run_start cue is included
  state = sim.stepSim(state, frame({ draftCmd: { type: 'start_run', bandId: 'vanguard' } }));
  collect(state, simTimeSec);

  const targetSimSec = 22;
  const maxSteps = 2200;
  let kilnOpenedOnce = false;

  for (let step = 0; step < maxSteps && simTimeSec < targetSimSec; step += 1) {
    if (state.phase === 'lost' || state.phase === 'victory') break;

    if (state.phase === 'level_up') {
      state = sim.stepSim(
        state,
        frame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }),
      );
      collect(state, simTimeSec);
      continue;
    }

    if (state.phase === 'kiln') {
      const p0 = state.players[0];
      const tray = p0.pendingKiln;
      const buyIdx = tray ? tray.cards.findIndex((c) => !c.sold && p0.gold >= c.cost) : -1;
      if (buyIdx >= 0) {
        state = sim.stepSim(state, frame({ draftCmd: { type: 'kiln_buy', cardIndex: buyIdx } }));
      } else {
        state = sim.stepSim(state, frame({ draftCmd: { type: 'kiln_close' } }));
      }
      collect(state, simTimeSec);
      continue;
    }

    const p0 = state.players[0];
    const hero = p0.hero;
    let fx = sim.detCos(step * 0.038) * 1.4;
    let fy = sim.detSin(step * 0.038) * 1.2;
    let interact = false;
    let strike = false;

    // Avoid hazards & dodge lethal clusters (while staying engaged enough for action & occasional crack)
    for (const hz of state.hazards) {
      const dx = hero.x - hz.x;
      const dy = hero.y - hz.y;
      const d = sim.detHypot(dx, dy) + 0.1;
      if (d < hz.radius + 36) {
        fx += (dx / d) * 8;
        fy += (dy / d) * 8;
      }
    }

    let windupHeavy = null;
    for (const e of state.enemies) {
      const dx = hero.x - e.x;
      const dy = hero.y - e.y;
      const d = sim.detHypot(dx, dy) + 0.1;
      if ((e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup' && d <= 290 + e.radius) {
        windupHeavy = e;
      }
      if (d < 95 && hero.crackCount >= 2) {
        fx += (dx / d) * 5;
        fy += (dy / d) * 5;
      }
    }

    // Ring Hot Kiln once it heats up (seek nearest kiln with pillar deflection)
    if (state.kilnHot && !kilnOpenedOnce && state.kilns.length > 0) {
      let nearestK = state.kilns[0];
      let nearestD = Infinity;
      for (const cand of state.kilns) {
        const cd = sim.detHypot(cand.x - hero.x, cand.y - hero.y);
        if (cd < nearestD) {
          nearestD = cd;
          nearestK = cand;
        }
      }
      const dx = nearestK.x - hero.x;
      const dy = nearestK.y - hero.y;
      const d = sim.detHypot(dx, dy) + 0.1;
      fx = dx / d;
      fy = dy / d;
      if (d <= (sim.COMBAT_CONSTANTS?.kilnInteractRadius ?? 64)) {
        interact = true;
        kilnOpenedOnce = true;
      }
    } else if (state.drops.length > 0) {
      const dr = state.drops[0];
      const dx = dr.x - hero.x;
      const dy = dr.y - hero.y;
      const d = sim.detHypot(dx, dy) + 0.1;
      fx += (dx / d) * 2.4;
      fy += (dy / d) * 2.4;
    }

    // Simple radial + tangential pillar deflection so Hero never stalls behind a pillar
    if (Array.isArray(state.pillars) && state.pillars.length > 0) {
      const heroR = hero.radius ?? 18;
      const curLen = sim.detHypot(fx, fy) || 1;
      let mx = fx / curLen;
      let my = fy / curLen;
      let deflected = false;
      for (const pil of state.pillars) {
        const px = hero.x - pil.x;
        const py = hero.y - pil.y;
        const pd = sim.detHypot(px, py) || 1;
        const clearR = (pil.radius ?? 26) + heroR + 28;
        if (pd < clearR) {
          const dotHeading = mx * (-px / pd) + my * (-py / pd);
          if (dotHeading > -0.2) {
            const push = (clearR - pd) / clearR;
            const tangX = -py / pd;
            const tangY = px / pd;
            const side = mx * tangX + my * tangY >= 0 ? 1 : -1;
            mx += (px / pd) * (0.8 + push * 1.6) + tangX * side * 1.5;
            my += (py / pd) * (0.8 + push * 1.6) + tangY * side * 1.5;
            const nLen = sim.detHypot(mx, my) || 1;
            mx /= nLen;
            my /= nLen;
            deflected = true;
          }
        }
      }
      if (deflected) {
        fx = mx;
        fy = my;
      }
    }

    const standing = p0.guardians.filter((g) => !g.shattered).length;
    const fullReady = standing > 0 && p0.chorusLitCount >= standing && hero.strikeCooldownTicks === 0;
    if (fullReady && (windupHeavy !== null || step % 70 === 0)) {
      strike = true;
    }

    const len = sim.detHypot(fx, fy) || 1;
    state = sim.stepSim(state, frame({ moveX: fx / len, moveY: fy / len, strike, interact }));
    simTimeSec += dt;
    collect(state, simTimeSec);
  }

  // Ensure critical Tier-3 damage/boss/fuse cues are also exercised even if the hero played flawlessly
  const supplementalCritical = [
    { type: 'hero_crack', tick: 900, ownerPlayerId: 0, x: 0, y: 0, cause: 'swarmer', cracks: 1, maxCracks: 4 },
    { type: 'guardian_shatter', tick: 960, ownerPlayerId: 0, guardianId: 2, guardianKind: 'lion', x: 40, y: 0, gilded: false },
    { type: 'gild_fuse', tick: 1020, ownerPlayerId: 0, guardianId: 2, guardianKind: 'lion', x: 40, y: 0, radius: 118 },
  ];
  for (const ev of supplementalCritical) {
    if (!simEventTypesSeen.has(ev.type)) {
      const tSec = Math.min(targetSimSec - 1, ev.tick * dt);
      for (const mapped of audio.mapSimEventsToAudioEvents([ev], tSec)) {
        timeline.push(mapped);
      }
    }
  }

  return { timeline, durationSec: targetSimSec + 0.6, simEventTypesSeen };
}

function readAscii(view, offset, length) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function decodeAndVerifyWav(wavBytes, expectedSampleRate) {
  assert.ok(wavBytes instanceof Uint8Array, '[verify:audio] renderTimelineToWavBytes did not return Uint8Array');
  assert.ok(wavBytes.byteLength > 44, `[verify:audio] WAV byteLength too small: ${wavBytes.byteLength}`);

  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  assert.equal(readAscii(view, 0, 4), 'RIFF', '[verify:audio] Invalid WAV RIFF header');
  assert.equal(view.getUint32(4, true), wavBytes.byteLength - 8, '[verify:audio] WAV RIFF chunk size mismatch');
  assert.equal(readAscii(view, 8, 4), 'WAVE', '[verify:audio] Invalid WAV WAVE header');
  assert.equal(readAscii(view, 12, 4), 'fmt ', '[verify:audio] Invalid WAV fmt chunk');
  assert.equal(view.getUint32(16, true), 16, '[verify:audio] Unexpected PCM fmt chunk size');
  assert.equal(view.getUint16(20, true), 1, '[verify:audio] WAV audioFormat must be 1 (PCM)');
  assert.equal(view.getUint16(22, true), 1, '[verify:audio] WAV numChannels must be 1 (mono)');
  const sampleRate = view.getUint32(24, true);
  assert.equal(sampleRate, expectedSampleRate, '[verify:audio] WAV sampleRate mismatch');
  assert.equal(view.getUint16(34, true), 16, '[verify:audio] WAV bitsPerSample must be 16');
  assert.equal(readAscii(view, 36, 4), 'data', '[verify:audio] Invalid WAV data chunk');
  const dataBytes = view.getUint32(40, true);
  assert.equal(dataBytes, wavBytes.byteLength - 44, '[verify:audio] WAV data chunk size mismatch');
  assert.equal(dataBytes % 2, 0, '[verify:audio] WAV 16-bit data size not even');

  const sampleCount = dataBytes / 2;
  let peakAbs = 0;
  let clipped = 0;
  let softClipped = 0;
  let nonFinite = 0;
  let sumSq = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const s = view.getInt16(44 + i * 2, true) / 32768;
    if (!Number.isFinite(s)) {
      nonFinite += 1;
      continue;
    }
    const a = Math.abs(s);
    if (a > peakAbs) peakAbs = a;
    if (a >= 0.985) clipped += 1;
    if (a >= 0.8) softClipped += 1;
    sumSq += s * s;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, sampleCount));
  const rmsDb = rms > 1e-9 ? 20 * Math.log10(rms) : -120;
  return {
    sampleCount,
    sampleRate,
    peakAbs,
    clippingRatio: clipped / Math.max(1, sampleCount),
    softClipRatio: softClipped / Math.max(1, sampleCount),
    nonFinite,
    rmsDb,
  };
}

// 1. Run 22-second active gameplay audio mix analysis & WAV verification
const sampleRate = audio.DEFAULT_SAMPLE_RATE ?? 22050;
const { timeline, durationSec, simEventTypesSeen } = simulateActiveGameplayTimeline();

assert.ok(timeline.length >= 25, `[verify:audio] Expected rich active timeline (>=25 events), got ${timeline.length}`);
assert.ok(
  simEventTypesSeen.has('chorus_strike') && simEventTypesSeen.has('boss_arrive'),
  `[verify:audio] Active timeline missing key gameplay events (seen: ${[...simEventTypesSeen].join(', ')})`,
);

const analysis = audio.analyzeTimelineAudio(timeline, durationSec, sampleRate);
const wavBytes = audio.renderTimelineToWavBytes(timeline, durationSec, sampleRate);
const decoded = decodeAndVerifyWav(wavBytes, sampleRate);

assert.equal(decoded.nonFinite, 0, '[verify:audio] Non-finite PCM sample decoded from WAV');
assert.equal(decoded.sampleCount, analysis.sampleCount, '[verify:audio] WAV sampleCount != analysis.sampleCount');

assert.ok(
  Number.isFinite(analysis.peakAbs) && analysis.peakAbs > 0.02 && analysis.peakAbs <= 1.0,
  `[verify:audio] Out-of-bounds peakAbs: ${analysis.peakAbs}`,
);
assert.ok(
  Number.isFinite(decoded.peakAbs) && decoded.peakAbs > 0.02 && decoded.peakAbs <= 1.0,
  `[verify:audio] Out-of-bounds decoded WAV peakAbs: ${decoded.peakAbs}`,
);
assert.ok(
  Math.abs(analysis.peakAbs - decoded.peakAbs) < 0.02,
  `[verify:audio] Analysis peak (${analysis.peakAbs}) diverged from decoded WAV peak (${decoded.peakAbs})`,
);

assert.ok(
  Number.isFinite(analysis.clippingRatio) && analysis.clippingRatio < 0.01,
  `[verify:audio] Excessive clipping in analysis: ${(analysis.clippingRatio * 100).toFixed(3)}% >= 1%`,
);
assert.ok(
  decoded.clippingRatio < 0.01,
  `[verify:audio] Excessive clipping in decoded WAV: ${(decoded.clippingRatio * 100).toFixed(3)}% >= 1%`,
);

assert.ok(
  Number.isFinite(analysis.rmsDb) && analysis.rmsDb >= -45 && analysis.rmsDb <= -3,
  `[verify:audio] RMS dB out of sane bounds [-45, -3]: ${analysis.rmsDb.toFixed(2)} dB`,
);
assert.ok(
  decoded.rmsDb >= -45 && decoded.rmsDb <= -3,
  `[verify:audio] Decoded WAV RMS dB out of sane bounds [-45, -3]: ${decoded.rmsDb.toFixed(2)} dB`,
);
assert.ok(Number.isFinite(analysis.lufsApprox), `[verify:audio] Non-finite lufsApprox: ${analysis.lufsApprox}`);
assert.equal(
  analysis.droppedHighPriority,
  0,
  `[verify:audio] Tier-3 critical audio cue was dropped (${analysis.droppedHighPriority})!`,
);

// Mandatory falsifiable pre-limiter overload telemetry (prevents silent tanh-masked clipping)
assert.ok(
  typeof analysis.rawPeakAbs === 'number' && Number.isFinite(analysis.rawPeakAbs),
  `[verify:audio] Missing or non-finite pre-limiter rawPeakAbs: ${analysis.rawPeakAbs}`,
);
assert.ok(
  typeof analysis.rawOverloadRatio === 'number' && Number.isFinite(analysis.rawOverloadRatio),
  `[verify:audio] Missing or non-finite pre-limiter rawOverloadRatio: ${analysis.rawOverloadRatio}`,
);
assert.ok(
  analysis.rawPeakAbs > 0.02 && analysis.rawPeakAbs <= 2.5,
  `[verify:audio] Pre-limiter rawPeakAbs out of bounds (0.02, 2.5]: ${analysis.rawPeakAbs}`,
);
assert.ok(
  analysis.rawOverloadRatio >= 0 && analysis.rawOverloadRatio < 0.01,
  `[verify:audio] Pre-limiter overload ratio >= 1% on 22s timeline: ${(analysis.rawOverloadRatio * 100).toFixed(3)}%`,
);

// 2. Priority Voice-Cap Starvation Stress Test (24 simultaneous Tier-1 spam + 4 Tier-3 critical cues)
const stressEvents = [];
for (let i = 0; i < 24; i += 1) {
  stressEvents.push({
    timeSec: 0.5 + i * 0.001,
    kind: i % 2 === 0 ? 'pickup' : 'enemy_hit',
    priority: 1,
    intensity: 0.45,
    variationSeed: i + 1,
  });
}
for (const [idx, kind] of ['hero_crack', 'boss_arrive', 'heavy_interrupt', 'gild_fuse'].entries()) {
  stressEvents.push({
    timeSec: 0.525 + idx * 0.002,
    kind,
    priority: 3,
    intensity: 0.98,
    variationSeed: 100 + idx,
  });
}
const stressAnalysis = audio.analyzeTimelineAudio(stressEvents, 1.5, sampleRate);
assert.equal(
  stressAnalysis.droppedHighPriority,
  0,
  `[verify:audio] Voice-cap starvation: Tier-3 cue dropped under Tier-1 spam (${stressAnalysis.droppedHighPriority})`,
);
assert.ok(
  stressAnalysis.droppedTotal > 0,
  '[verify:audio] Voice cap did not engage under 28 simultaneous cues (expected Tier-1 shedding)',
);
assert.ok(stressAnalysis.clippingRatio < 0.01, '[verify:audio] Stress burst clipped >= 1%');
assert.ok(
  typeof stressAnalysis.rawPeakAbs === 'number' &&
    Number.isFinite(stressAnalysis.rawPeakAbs) &&
    stressAnalysis.rawPeakAbs <= 3.0,
  `[verify:audio] Stress burst pre-limiter rawPeakAbs missing, non-finite, or > 3.0: ${stressAnalysis.rawPeakAbs}`,
);
assert.ok(
  typeof stressAnalysis.rawOverloadRatio === 'number' &&
    Number.isFinite(stressAnalysis.rawOverloadRatio) &&
    stressAnalysis.rawOverloadRatio >= 0 &&
    stressAnalysis.rawOverloadRatio < 0.05,
  `[verify:audio] Stress burst pre-limiter rawOverloadRatio missing or >= 5%: ${stressAnalysis.rawOverloadRatio}`,
);

const tierCounts = { 1: 0, 2: 0, 3: 0 };
for (const ev of timeline) {
  tierCounts[ev.priority] = (tierCounts[ev.priority] || 0) + 1;
}

console.log(
  `[verify:audio] OK — ${analysis.renderedEvents}/${analysis.totalEvents} cues rendered ` +
    `(T1=${tierCounts[1]}, T2=${tierCounts[2]}, T3=${tierCounts[3]}, dropped=${analysis.droppedTotal}, droppedT3=${analysis.droppedHighPriority}), ` +
    `peak=${decoded.peakAbs.toFixed(3)}, clip=${(decoded.clippingRatio * 100).toFixed(3)}%, ` +
    `rawPeak=${analysis.rawPeakAbs.toFixed(3)} (stress=${stressAnalysis.rawPeakAbs.toFixed(3)}), ` +
    `rawOverload=${(analysis.rawOverloadRatio * 100).toFixed(3)}% (stress=${(stressAnalysis.rawOverloadRatio * 100).toFixed(3)}%), ` +
    `rms=${decoded.rmsDb.toFixed(1)} dB, lufs≈${analysis.lufsApprox.toFixed(1)}, wav=${(wavBytes.byteLength / 1024).toFixed(1)} KB ` +
    '(objective DSP sanity only; subjective audio craft = "unjudged").',
);
