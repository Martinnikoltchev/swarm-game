import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DET_PI,
  SIM_PROTOCOL_HASH,
  SIM_PROTOCOL_VERSION,
  SIM_TICK_RATE,
  computeStateHash,
  createIdleInputFrame,
  createInitialState,
  createReplayLog,
  deserializeState,
  detAtan2,
  detCos,
  detExp,
  detHypot,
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
    const angle = i * 0.045;
    inputs.push({
      players: [
        {
          moveX: detCos(angle),
          moveY: detSin(angle),
          strike: i === 20 || i === 190 || i === 380 || i === 560,
          togglePause: false,
          restart: false,
          bandSelect: 0,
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
    [1, 1], [1, -1], [-1, 1], [-1, -1],
    [0, 3], [0, -3], [3, 0], [-3, 0], [2.5, 0.7],
  ];
  for (const [y, x] of pairs) {
    assert.ok(Math.abs(detAtan2(y, x) - Math.atan2(y, x)) < 1e-5, `detAtan2(${y},${x})`);
  }

  for (const x of [-4, -1.5, -0.25, 0, 0.5, 2, 4.2]) {
    assert.ok(Math.abs(detExp(x) - Math.exp(x)) / Math.max(1, Math.exp(x)) < 1e-6);
  }
  for (const x of [0.1, 0.5, 1, 1.7, 3.3, 12.8]) {
    assert.ok(Math.abs(detLn(x) - Math.log(x)) < 1e-6);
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
  assert.deepEqual(items.map((x) => x.id), [3, 1, 2, 4]);
  assert.equal(hashToHex(hashFloat64(2166136261, -0)), hashToHex(hashFloat64(2166136261, 0)));
});

test('v0.2 stepSim is pure and deterministic across both bands and both chorusMode values', () => {
  assert.equal(SIM_PROTOCOL_VERSION, 2);
  const configs = [
    { bandId: 'vanguard', chorusMode: 'chorus' },
    { bandId: 'bastion', chorusMode: 'chorus' },
    { bandId: 'vanguard', chorusMode: 'flat_cooldown' },
    { bandId: 'bastion', chorusMode: 'flat_cooldown' },
  ];
  const inputs = makeSampleInputs(320);

  const hashes = new Set();
  for (const cfg of configs) {
    const init = deepFreeze(createInitialState(20261231, cfg));
    assert.equal(init.protocolHash, SIM_PROTOCOL_HASH);
    assert.equal(init.bandId, cfg.bandId);
    assert.equal(init.chorusMode, cfg.chorusMode);
    assert.equal(init.guardians.length, 2);

    const r1 = createReplayLog(20261231, inputs, 60, cfg);
    const r2 = createReplayLog(20261231, inputs, 60, cfg);
    assert.equal(r1.finalHash, r2.finalHash);
    assert.deepEqual(r1.checkpoints, r2.checkpoints);
    hashes.add(r1.finalHash);

    const check = runReplay(r1);
    assert.equal(check.ok, true, check.error);
    assert.equal(check.finalHash, r1.finalHash);
  }
  assert.equal(hashes.size, 4, 'Each band × chorusMode pair produces distinct authoritative simulation behavior');
});

test('serializeState / deserializeState round-trips mid-combat including hazards, enemies, and cracks', () => {
  const inputs = makeSampleInputs(420);
  let state = deepFreeze(createInitialState(7777, { bandId: 'bastion', chorusMode: 'chorus' }));
  for (let i = 0; i < 210; i += 1) {
    state = deepFreeze(stepSim(state, inputs[i]));
  }
  const midJson = serializeState(state);
  const restored = deserializeState(midJson);
  assert.equal(computeStateHash(restored), computeStateHash(state));

  let curA = state;
  let curB = deepFreeze(restored);
  for (let i = 210; i < 420; i += 1) {
    curA = deepFreeze(stepSim(curA, inputs[i]));
    curB = deepFreeze(stepSim(curB, inputs[i]));
    assert.equal(computeStateHash(curB), computeStateHash(curA));
  }

  assert.throws(() => deserializeState('{not-json'), /Invalid serialized state JSON/);
  const badProto = JSON.parse(midJson);
  badProto.protocolHash = 'deadbeef';
  assert.throws(() => deserializeState(JSON.stringify(badProto)), /Protocol mismatch/);
  const badBand = JSON.parse(midJson);
  badBand.bandId = 'unknown';
  assert.throws(() => deserializeState(JSON.stringify(badBand)), /unsupported bandId/);
});

test('full-Chorus interrupts Heavy shatter-swing whereas flat_cooldown does not', () => {
  const idle = createIdleInputFrame();
  // Advance chorus run until a Heavy enters windup while Chorus is full.
  let chorusState = createInitialState(555, { bandId: 'vanguard', chorusMode: 'chorus' });
  let flatState = createInitialState(555, { bandId: 'vanguard', chorusMode: 'flat_cooldown' });
  let interrupted = false;

  for (let t = 0; t < 1600; t += 1) {
    const heavyWinding = chorusState.enemies.some((e) => e.role === 'heavy' && e.intent === 'windup');
    const heroReady = chorusState.chorusLitCount >= 2;
    const strikeNow = heavyWinding && heroReady;
    const input = {
      players: [{
        moveX: heavyWinding ? 0 : detCos(t * 0.04) * 0.9,
        moveY: heavyWinding ? 0 : detSin(t * 0.04) * 0.9,
        strike: strikeNow,
        togglePause: false,
        restart: false,
        bandSelect: 0,
      }],
    };
    if (chorusState.phase === 'running') {
      chorusState = stepSim(chorusState, input);
      if (chorusState.totalHeavyInterrupts > 0) {
        interrupted = true;
        break;
      }
    }
  }
  assert.equal(interrupted, true, 'Full Chorus Strike must interrupt winding-up Heavy shatter-swing');

  for (let t = 0; t < 1200; t += 1) {
    if (flatState.phase !== 'running') break;
    flatState = stepSim(flatState, {
      players: [{
        moveX: detCos(t * 0.04) * 0.9,
        moveY: detSin(t * 0.04) * 0.9,
        strike: flatState.flatCooldownTicks === 0,
        togglePause: false,
        restart: false,
        bandSelect: 0,
      }],
    });
  }
  assert.equal(flatState.totalHeavyInterrupts, 0, 'flat_cooldown must never trigger Chorus Heavy-interrupts');
  assert.ok(createInitialState(555).bursts.length === 0);
  void idle;
});

test('autonomous perimeter combat fires without player Strike input, and band switch resets cleanly', () => {
  let state = createInitialState(101, { bandId: 'vanguard', chorusMode: 'chorus' });
  const idle = createIdleInputFrame();
  let sawAutoBurst = false;
  for (let t = 0; t < 260; t += 1) {
    state = stepSim(state, idle);
    if (state.bursts.some((b) => b.isAuto)) {
      sawAutoBurst = true;
    }
  }
  assert.equal(sawAutoBurst, true, 'Guardians must autonomously defend their 360° perimeter lanes');
  assert.equal(state.totalStrikes, 0);

  // Switch band via bandSelect=2 -> Bastion (Boar + Owl).
  const switched = stepSim(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 2 }],
  });
  assert.equal(switched.bandId, 'bastion');
  assert.equal(switched.guardians[0].kind, 'boar');
  assert.equal(switched.guardians[1].kind, 'owl');
  assert.equal(switched.tick, 0);
  assert.equal(switched.phase, 'running');
});

test('canary: Idle-Hero + Strong Band MUST lose cleanly across both bands', () => {
  const idle = createIdleInputFrame();
  for (const bandId of ['vanguard', 'bastion']) {
    let state = createInitialState(20270101, { bandId, chorusMode: 'chorus' });
    for (let t = 0; t < 60 * 60 && state.phase === 'running'; t += 1) {
      state = stepSim(state, idle);
    }
    assert.equal(state.phase, 'lost', `Idle-Hero + ${bandId} survived 60s instead of losing`);
    assert.ok(state.lossCause !== null, 'lossCause must explain what broke the Hero');
  }
});

test('canary: Skilled-Hero + No Band (kiting & striking) MUST lose cleanly', () => {
  let state = createInitialState(20270102, {
    bandId: 'vanguard',
    chorusMode: 'chorus',
    startingGuardians: 0,
  });
  assert.equal(state.guardians.length, 0);
  for (let t = 0; t < 60 * 90 && state.phase === 'running'; t += 1) {
    // Simple reactive kiting away from nearest enemy/hazard while striking on cooldown.
    let avoidX = 0;
    let avoidY = 0;
    for (const e of state.enemies) {
      const dx = state.hero.x - e.x;
      const dy = state.hero.y - e.y;
      const d = detHypot(dx, dy) + 1;
      if (d < 220) {
        const w = 1 / (d * d);
        avoidX += dx * w;
        avoidY += dy * w;
      }
    }
    for (const hz of state.hazards) {
      const dx = state.hero.x - hz.x;
      const dy = state.hero.y - hz.y;
      const d = detHypot(dx, dy) + 1;
      if (d < hz.radius + 70) {
        const w = 4 / (d * d);
        avoidX += dx * w;
        avoidY += dy * w;
      }
    }
    // Gentle pull away from walls so Hero keeps circling.
    avoidX += -state.hero.x * 0.000015;
    avoidY += -state.hero.y * 0.000015;
    const len = detHypot(avoidX, avoidY) || 1;
    state = stepSim(state, {
      players: [{
        moveX: avoidX / len,
        moveY: avoidY / len,
        strike: t % 18 === 0,
        togglePause: false,
        restart: false,
        bandSelect: 0,
      }],
    });
  }
  assert.equal(state.phase, 'lost', 'Skilled kiting Hero with No Band survived 90s instead of losing');
  assert.ok(state.lossCause !== null);
});

test('runReplay rejects mismatched protocol/tickRate/checkpoints/finalHash and handles pause+restart', () => {
  const inputs = Array.from({ length: 180 }, (_, i) => ({
    players: [{
      moveX: i < 90 ? 1 : -0.7,
      moveY: i < 90 ? -0.3 : 0.7,
      strike: i === 5 || i === 130,
      togglePause: i === 30 || i === 55,
      restart: i === 95,
      bandSelect: 0,
    }],
  }));
  const replay = createReplayLog(99991, inputs, 20, { bandId: 'bastion', chorusMode: 'chorus' });
  const res = runReplay(replay);
  assert.equal(res.ok, true, res.error);
  assert.equal(runReplay({ ...replay, protocolHash: '00000000' }).ok, false);
  assert.equal(runReplay({ ...replay, tickRate: SIM_TICK_RATE + 1 }).ok, false);
  assert.equal(runReplay({ ...replay, finalHash: 'cafebabe' }).ok, false);
  assert.equal(
    runReplay({
      ...replay,
      checkpoints: replay.checkpoints.map((cp, idx) => (idx === 0 ? { ...cp, stateHash: 'ffffffff' } : cp)),
    }).ok,
    false,
  );
  assert.equal(getRenderState(res.state).bandId, 'bastion');
});
