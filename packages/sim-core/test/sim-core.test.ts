import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scanSource } from '../scripts/lint-det.mjs';
import {
  PI,
  SIM_PROTOCOL_HASH,
  TAU,
  buildRenderState,
  createInitialState,
  createRng,
  createSampleReplay,
  deserializeState,
  detAtan2,
  detCos,
  detExp,
  detPowInt,
  detSin,
  hashSimState,
  runReplay,
  serializeState,
  stepSim,
} from '../src/index.ts';

test('deterministic PRNG produces repeatable sequences and diverges by seed (absorbed from smoke.test.mjs)', () => {
  const rngA = createRng(20261231);
  const rngB = createRng(20261231);
  const rngDiff = createRng(20261232);
  for (let i = 0; i < 1000; i += 1) {
    assert.equal(rngA.nextUint32(), rngB.nextUint32());
  }
  const rngA2 = createRng(20261231);
  assert.notEqual(rngA2.nextUint32(), rngDiff.nextUint32());
});

test('math-det trig, atan2, exp, and integer pow stay accurate and finite', () => {
  for (let i = -360; i <= 360; i += 15) {
    const rad = (i * PI) / 180;
    const s = detSin(rad);
    const c = detCos(rad);
    assert.ok(Number.isFinite(s) && Number.isFinite(c));
    assert.ok(Math.abs(s - Math.sin(rad)) < 1e-4, `detSin(${rad}) err too high`);
    assert.ok(Math.abs(c - Math.cos(rad)) < 1e-4, `detCos(${rad}) err too high`);
  }
  for (let i = 0; i < 32; i += 1) {
    const a = (i / 32) * TAU - PI;
    const y = Math.sin(a);
    const x = Math.cos(a);
    const err = Math.abs(Math.atan2(y, x) - detAtan2(y, x));
    const wrappedErr = Math.min(err, Math.abs(TAU - err));
    assert.ok(wrappedErr < 2e-3, `detAtan2(${y}, ${x}) err=${wrappedErr}`);
  }
  assert.ok(Math.abs(detExp(0) - 1) < 1e-6);
  assert.ok(Math.abs(detExp(1) - Math.E) < 1e-4);
  assert.ok(Math.abs(detExp(-2) - Math.exp(-2)) < 1e-4);
  assert.equal(detPowInt(2, 10), 1024);
  assert.equal(detPowInt(2, -2), 0.25);
});

test('static lint passes on sim-core/src and catches planted nondeterminism violations', () => {
  const srcDir = path.resolve(import.meta.dirname, '../src');
  for (const name of fs.readdirSync(srcDir)) {
    if (!name.endsWith('.ts')) continue;
    const source = fs.readFileSync(path.join(srcDir, name), 'utf8');
    const hits = scanSource(source, name);
    assert.deepEqual(hits, [], `Unexpected lint violations in ${name}: ${JSON.stringify(hits)}`);
  }

  const planted = [
    'const x = 2 ** 3;',
    'const r = Math.random();',
    'const s = Math.sin(1);',
    'const t = Date.now();',
    'arr.sort();',
    'const el = document.getElementById("a");',
    "import fs from 'node:fs';",
  ].join('\n');
  const caught = scanSource(planted, 'planted.ts');
  assert.equal(caught.length, 7, `Expected 7 caught violations, got ${JSON.stringify(caught)}`);
});

test('same seed + inputs yields bit-exact replay hashes and distinct seeds diverge', () => {
  const replay = createSampleReplay(20261231, 480);
  const resA = runReplay(replay, 60);
  const resB = runReplay(replay, 60);
  assert.equal(resA.finalHash, resB.finalHash);
  assert.deepEqual(resA.checkpoints, resB.checkpoints);
  assert.ok(resA.kills > 0, 'Sample kiting + Chorus Strike replay should score kills');
  assert.ok(resA.strikeCount >= 4, 'Sample replay should trigger Chorus Strikes');

  const diffReplay = { ...replay, seed: 20261232 };
  const resDiff = runReplay(diffReplay, 60);
  assert.notEqual(resA.finalHash, resDiff.finalHash);
});

test('serializeState and deserializeState resume mid-run with bit-exact final hash', () => {
  const replay = createSampleReplay(777, 420);
  const full = createInitialState(replay.seed);
  let snapshot = '';
  for (let i = 0; i < replay.frames.length; i += 1) {
    stepSim(full, replay.frames[i]);
    if (i === 180) {
      snapshot = serializeState(full);
    }
  }
  const expectedHash = hashSimState(full);

  const resumed = deserializeState(snapshot);
  for (let i = 181; i < replay.frames.length; i += 1) {
    stepSim(resumed, replay.frames[i]);
  }
  assert.equal(hashSimState(resumed), expectedHash);

  const badProtocol = snapshot.replace(SIM_PROTOCOL_HASH, 'sunglaze-wrong-proto');
  assert.throws(() => deserializeState(badProtocol), /Protocol mismatch/);

  const badVersion = snapshot.replace('"save_version":1', '"save_version":99');
  assert.throws(() => deserializeState(badVersion), /Unsupported save_version/);
});

test('idle Hero loses via Hero Cracks and instant restart resets cleanly with zero NaN', () => {
  const state = createInitialState(42);
  const idle = { moveX: 0, moveY: 0, strike: false, restart: false };
  for (let i = 0; i < 3600 && state.phase === 'playing'; i += 1) {
    stepSim(state, idle);
    assert.ok(Number.isFinite(state.hero.x) && Number.isFinite(state.hero.y));
  }
  assert.equal(state.phase, 'lost', 'Idle Hero with no strikes must lose within 60s');
  assert.equal(state.hero.cracks, state.hero.maxCracks);

  const restarted = stepSim(state, { moveX: 0, moveY: 0, strike: false, restart: true });
  assert.equal(restarted.phase, 'playing');
  assert.equal(restarted.hero.cracks, 0);
  assert.equal(restarted.tick, 0);
  assert.equal(restarted.chorus.litSlots, 2, 'New run starts fully lit');

  const rs = buildRenderState(restarted);
  assert.equal(rs.guardians.length, 2);
  assert.equal(rs.protocolHash, SIM_PROTOCOL_HASH);
});

test('extended 60s active simulation stays finite and free of soft-locks', () => {
  const replay = createSampleReplay(9999, 3600);
  const res = runReplay(replay, 600);
  assert.equal(res.ticksRun, 3600);
  assert.ok(res.finalHash.length === 8);
});
