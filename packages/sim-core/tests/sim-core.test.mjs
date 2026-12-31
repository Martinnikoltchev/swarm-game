import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DET_PI,
  SIM_PROTOCOL_HASH,
  SIM_TICK_RATE,
  computeStateHash,
  createIdleInputFrame,
  createInitialState,
  createReplayLog,
  deserializeState,
  detAtan2,
  detCos,
  detExp,
  detLn,
  detPow,
  detSin,
  detSortBy,
  detTan,
  getRenderState,
  hashFloat64,
  hashToHex,
  runReplay,
  serializeState,
  stepSim,
} from '../dist/index.js';

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
      deepFreeze(obj[key]);
    }
  }
  return obj;
}

function makeSampleInputs(ticks) {
  const inputs = [];
  for (let i = 0; i < ticks; i += 1) {
    const angle = i * 0.04;
    inputs.push({
      players: [
        {
          moveX: detCos(angle),
          moveY: detSin(angle),
          strike: i === 20 || i === 180 || i === 260,
          togglePause: false,
          restart: false,
        },
      ],
    });
  }
  return inputs;
}

test('math-det transcendentals agree closely with IEEE reference values', () => {
  for (let i = -20; i <= 20; i += 1) {
    const rad = (i / 20) * DET_PI * 2;
    assert.ok(Math.abs(detSin(rad) - Math.sin(rad)) < 1e-6, `detSin(${rad})`);
    assert.ok(Math.abs(detCos(rad) - Math.cos(rad)) < 1e-6, `detCos(${rad})`);
    if (Math.abs(Math.cos(rad)) > 0.2) {
      assert.ok(Math.abs(detTan(rad) - Math.tan(rad)) < 1e-5, `detTan(${rad})`);
    }
  }

  const pairs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
    [0, 3],
    [0, -3],
    [3, 0],
    [-3, 0],
    [2.5, 0.7],
  ];
  for (const [y, x] of pairs) {
    assert.ok(Math.abs(detAtan2(y, x) - Math.atan2(y, x)) < 1e-5, `detAtan2(${y},${x})`);
  }

  for (const x of [-4, -1.5, -0.25, 0, 0.5, 2, 4.2]) {
    assert.ok(Math.abs(detExp(x) - Math.exp(x)) / Math.max(1, Math.exp(x)) < 1e-6, `detExp(${x})`);
  }
  for (const x of [0.1, 0.5, 1, 1.7, 3.3, 12.8]) {
    assert.ok(Math.abs(detLn(x) - Math.log(x)) < 1e-6, `detLn(${x})`);
  }
  assert.equal(detPow(2, 10), 1024);
  assert.equal(detPow(2, -2), 0.25);
  assert.ok(Math.abs(detPow(3.5, 1.7) - Math.pow(3.5, 1.7)) < 1e-5);
});

test('detSortBy enforces total order and hashFloat64 normalizes -0 to +0', () => {
  const items = [
    { id: 3, score: 10 },
    { id: 1, score: 10 },
    { id: 2, score: 5 },
    { id: 4, score: 10 },
  ];
  const sorted = detSortBy(items, (a, b) => a.score - b.score, (x) => x.id);
  assert.deepEqual(sorted.map((x) => x.id), [2, 1, 3, 4]);
  // Original untouched
  assert.deepEqual(items.map((x) => x.id), [3, 1, 2, 4]);

  assert.equal(hashToHex(hashFloat64(2166136261, -0)), hashToHex(hashFloat64(2166136261, 0)));
});

test('stepSim is pure (never mutates frozen input state) and bit-exact across replays', () => {
  const initial = deepFreeze(createInitialState(20261231));
  assert.equal(initial.guardians.length, 2);
  assert.equal(initial.chorusLitCount, 2);
  assert.equal(initial.protocolHash, SIM_PROTOCOL_HASH);

  const inputs = makeSampleInputs(300);
  const replayA = createReplayLog(20261231, inputs, 60);
  const replayB = createReplayLog(20261231, inputs, 60);
  const replayDiff = createReplayLog(20261232, inputs, 60);

  assert.equal(replayA.finalHash, replayB.finalHash);
  assert.deepEqual(replayA.checkpoints, replayB.checkpoints);
  assert.notEqual(replayA.finalHash, replayDiff.finalHash);

  const runA = runReplay(replayA);
  assert.equal(runA.ok, true);
  assert.equal(runA.ticksExecuted, 300);
  assert.equal(runA.finalHash, replayA.finalHash);

  // Confirm stepSim didn't mutate the frozen initial state
  const stepped = stepSim(initial, inputs[0]);
  assert.equal(initial.tick, 0);
  assert.equal(stepped.tick, 1);
});

test('serializeState / deserializeState round-trip continues with bit-exact hashes', () => {
  const inputs = makeSampleInputs(160);
  let state = createInitialState(7777);
  for (let i = 0; i < 80; i += 1) {
    state = stepSim(state, inputs[i]);
  }
  const midJson = serializeState(state);
  const restored = deserializeState(midJson);
  assert.equal(computeStateHash(restored), computeStateHash(state));

  for (let i = 80; i < 160; i += 1) {
    state = stepSim(state, inputs[i]);
    const nextRestored = stepSim(restored, inputs[i]);
    assert.equal(computeStateHash(nextRestored), computeStateHash(state));
    Object.assign(restored, nextRestored);
  }

  assert.throws(() => deserializeState('{not-json'), /Invalid serialized state JSON/);
  const badProto = JSON.parse(midJson);
  badProto.protocolHash = 'deadbeef';
  assert.throws(() => deserializeState(JSON.stringify(badProto)), /Protocol mismatch/);
});

test('runReplay rejects mismatched protocol hashes, tampered checkpoints, and tampered finalHash', () => {
  const replay = createReplayLog(42, makeSampleInputs(90), 30);

  const badProto = { ...replay, protocolHash: '00000000' };
  const badProtoRes = runReplay(badProto);
  assert.equal(badProtoRes.ok, false);
  assert.match(badProtoRes.error ?? '', /protocol mismatch/i);

  const badRate = { ...replay, tickRate: SIM_TICK_RATE + 1 };
  assert.equal(runReplay(badRate).ok, false);

  const badCheckpoint = {
    ...replay,
    checkpoints: replay.checkpoints.map((cp, idx) =>
      idx === 0 ? { ...cp, stateHash: 'ffffffff' } : cp,
    ),
  };
  const cpRes = runReplay(badCheckpoint);
  assert.equal(cpRes.ok, false);
  assert.equal(cpRes.checkpointMismatches.length, 1);

  const badFinal = { ...replay, finalHash: 'cafebabe' };
  const finalRes = runReplay(badFinal);
  assert.equal(finalRes.ok, false);
  assert.ok(finalRes.hashMismatch);
});

test('Chorus Strike fires lit guardians, resets charge, pause freezes ticks, restart resets cleanly', () => {
  let state = createInitialState(101);
  assert.equal(state.chorusLitCount, 2);

  state = stepSim(state, {
    players: [{ moveX: 0, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.equal(state.totalStrikes, 1);
  assert.equal(state.lastStrikeLitCount, 2);
  assert.equal(state.chorusLitCount, 0);
  assert.ok(state.bursts.length >= 3, 'Hero + both lit guardians emit fast-clearing bursts');

  // Advance until all bursts expire (zero persistent puddles).
  const idle = createIdleInputFrame();
  for (let i = 0; i < 25; i += 1) {
    state = stepSim(state, idle);
  }
  assert.equal(state.bursts.length, 0);

  // Pause freezes tick counter completely.
  const paused = stepSim(state, {
    players: [{ moveX: 1, moveY: 0, strike: true, togglePause: true, restart: false }],
  });
  assert.equal(paused.phase, 'paused');
  const tickWhilePaused = paused.tick;
  const stillPaused = stepSim(paused, {
    players: [{ moveX: 1, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.equal(stillPaused.tick, tickWhilePaused);

  // Restart resets cleanly to initial deterministic state.
  const restarted = stepSim(stillPaused, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: true }],
  });
  assert.equal(restarted.tick, 0);
  assert.equal(restarted.phase, 'running');
  assert.equal(restarted.chorusLitCount, 2);
  assert.equal(computeStateHash(restarted), computeStateHash(createInitialState(101)));

  // RenderState projection carries all renderer-agnostic layers cleanly.
  const render = getRenderState(restarted);
  assert.equal(render.guardians.length, 2);
  assert.equal(render.telegraphs.length, 2);
  assert.equal(render.chorus.readyFull, true);
});

test('checkpointed replay remains valid across pause, unpause, and mid-replay restart', () => {
  const inputs = Array.from({ length: 160 }, (_, i) => ({
    players: [
      {
        moveX: i < 80 ? 1 : -0.6,
        moveY: i < 80 ? -0.4 : 0.6,
        strike: i === 5 || i === 120,
        togglePause: i === 30 || i === 55,
        restart: i === 95,
      },
    ],
  }));
  const replay = createReplayLog(99991, inputs, 20);
  const res = runReplay(replay);
  assert.equal(res.ok, true, res.error);
  assert.equal(res.finalHash, replay.finalHash);
  assert.equal(res.checkpointMismatches.length, 0);
});
