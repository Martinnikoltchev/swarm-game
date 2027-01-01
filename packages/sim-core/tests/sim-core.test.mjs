import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DET_PI,
  ECONOMY_RULES,
  SIM_PROTOCOL_HASH,
  SIM_PROTOCOL_VERSION,
  SIM_TICK_RATE,
  buildChorusPreviewState,
  computeKilnStipend,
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
    assert.ok(Math.abs(detSin(rad) - Math.sin(rad)) < 1e-6);
    assert.ok(Math.abs(detCos(rad) - Math.cos(rad)) < 1e-6);
    if (Math.abs(Math.cos(rad)) > 0.2) {
      assert.ok(Math.abs(detTan(rad) - Math.tan(rad)) < 1e-5);
    }
  }
  assert.ok(Math.abs(detAtan2(1, 1) - Math.atan2(1, 1)) < 1e-5);
  assert.ok(Math.abs(detExp(2) - Math.exp(2)) / Math.exp(2) < 1e-6);
  assert.ok(Math.abs(detLn(3.3) - Math.log(3.3)) < 1e-6);
  assert.equal(detPow(2, 10), 1024);
  assert.equal(detPow(2, -2), 0.25);
});

test('detSortBy enforces total order and hashFloat64 normalizes -0 to +0', () => {
  const items = [
    { id: 3, score: 10 },
    { id: 1, score: 10 },
    { id: 2, score: 5 },
  ];
  const sorted = detSortBy(items, (a, b) => a.score - b.score, (x) => x.id);
  assert.deepEqual(sorted.map((x) => x.id), [2, 1, 3]);
  assert.equal(hashToHex(hashFloat64(2166136261, -0)), hashToHex(hashFloat64(2166136261, 0)));
});

test('v3 stepSim is pure and deterministic across bands, chorusMode, and economyMode', () => {
  assert.equal(SIM_PROTOCOL_VERSION, 3);
  const configs = [
    { bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'kiln_tier' },
    { bandId: 'bastion', chorusMode: 'chorus', economyMode: 'surge_interest' },
    { bandId: 'vanguard', chorusMode: 'flat_cooldown', economyMode: 'kiln_tier' },
  ];
  const inputs = makeSampleInputs(240);
  const hashes = new Set();
  for (const cfg of configs) {
    const r1 = createReplayLog(20261231, inputs, 60, cfg);
    const r2 = createReplayLog(20261231, inputs, 60, cfg);
    assert.equal(r1.finalHash, r2.finalHash);
    assert.equal(runReplay(r1).ok, true);
    hashes.add(r1.finalHash);
  }
  assert.equal(hashes.size, 3);
});

test('economy stipend math separates kiln_tier vs surge_interest cleanly', () => {
  assert.deepEqual(computeKilnStipend('kiln_tier', 0, 20), { baseStipend: 3, interestBonus: 0, total: 3 });
  assert.deepEqual(computeKilnStipend('kiln_tier', 3, 25), { baseStipend: 6, interestBonus: 0, total: 6 });
  assert.deepEqual(computeKilnStipend('surge_interest', 0, 0), { baseStipend: 1, interestBonus: 0, total: 1 });
  assert.deepEqual(computeKilnStipend('surge_interest', 1, 15), { baseStipend: 2, interestBonus: 3, total: 5 });
  assert.deepEqual(computeKilnStipend('surge_interest', 3, 40), { baseStipend: 4, interestBonus: 4, total: 8 });
});

test('Level-Up 5 distinct payloads, live preview, single-slot Shard reroll & full-band pivot', () => {
  let state = createInitialState(4242, { bandId: 'vanguard', economyMode: 'surge_interest' });
  state = {
    ...state,
    phase: 'level_up',
    level: 2,
    shards: 2,
    pendingLevelUp: {
      level: 2,
      cards: ['resin_coat', 'kiln_ember', 'crescendo_echo', 'breaker_wedge', 'seeded_burst'],
    },
  };
  const preview = buildChorusPreviewState(state, 'kiln_ember', { kind: 'guardian', slotIndex: 0 }, 10);
  assert.ok(preview.bursts.length > 0, 'Live preview must fire Chorus bursts');

  const before = [...state.pendingLevelUp.cards];
  const afterReroll = stepSim(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'shard_reroll', cardIndex: 2 } }],
  });
  assert.equal(afterReroll.shards, 1);
  assert.equal(afterReroll.pendingLevelUp.cards[0], before[0]);
  assert.equal(afterReroll.pendingLevelUp.cards[1], before[1]);
  assert.notEqual(afterReroll.pendingLevelUp.cards[2], before[2]);
  assert.equal(afterReroll.pendingLevelUp.cards[3], before[3]);
  assert.equal(afterReroll.pendingLevelUp.cards[4], before[4]);

  const slotted = stepSim(afterReroll, {
    players: [{
      moveX: 0,
      moveY: 0,
      strike: false,
      togglePause: false,
      restart: false,
      draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } },
    }],
  });
  assert.equal(slotted.phase, 'running');
  assert.deepEqual(slotted.guardians[0].payloads, ['resin_coat']);

  let kilnState = {
    ...slotted,
    phase: 'kiln',
    gold: 40,
    kilnTier: 1,
    pendingKiln: { tier: 1, cards: ['lion', 'crane', 'boar', 'ibis', 'tortoise'], stipendBase: 1, interestBonus: 1, kilnId: 1 },
  };
  kilnState = stepSim(kilnState, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_buy', cardIndex: 0 } }],
  });
  assert.equal(kilnState.guardians.length, 2, 'Buying owned guardian adds Piece without duplicate body');
  assert.equal(kilnState.guardians[0].pieces, 2);
  assert.equal(kilnState.guardians[0].maxPayloadSlots, 2);

  kilnState = { ...kilnState, pendingKiln: { ...kilnState.pendingKiln, cards: ['lion', 'boar', 'owl', 'ibis', 'tortoise'] } };
  kilnState = stepSim(kilnState, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_buy', cardIndex: 0 } }],
  });
  assert.equal(kilnState.guardians[0].pieces, 3);
  assert.equal(kilnState.guardians[0].gilded, true);
  assert.equal(kilnState.totalGildFused, 1);

  kilnState = { ...kilnState, pendingKiln: { ...kilnState.pendingKiln, cards: ['boar', 'owl', 'ibis', 'tortoise', 'crane'] } };
  kilnState = stepSim(kilnState, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_buy', cardIndex: 0 } }],
  });
  kilnState = { ...kilnState, pendingKiln: { ...kilnState.pendingKiln, cards: ['owl', 'ibis', 'tortoise', 'crane', 'boar'] } };
  kilnState = stepSim(kilnState, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_buy', cardIndex: 0 } }],
  });
  assert.equal(kilnState.guardians.length, 4);
  const goldBeforePivot = kilnState.gold;
  kilnState = { ...kilnState, pendingKiln: { ...kilnState.pendingKiln, cards: ['ibis', 'tortoise', 'boar', 'owl', 'crane'] } };
  kilnState = stepSim(kilnState, {
    players: [{
      moveX: 0,
      moveY: 0,
      strike: false,
      togglePause: false,
      restart: false,
      draftCmd: { type: 'kiln_buy', cardIndex: 0, replaceSlotIndex: 0 },
    }],
  });
  assert.equal(kilnState.guardians[0].kind, 'ibis');
  assert.deepEqual(kilnState.guardians[0].payloads, ['resin_coat'], 'Pivot must transfer 100% of held payloads');
  assert.equal(kilnState.gold, goldBeforePivot - ECONOMY_RULES.pieceCost + 3 * ECONOMY_RULES.pieceCost);
  assert.equal(kilnState.totalPivots, 1);

  const firstKind = kilnState.guardians[0].kind;
  const secondKind = kilnState.guardians[1].kind;
  kilnState = stepSim(kilnState, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'line_swap', indexA: 0, indexB: 1 } }],
  });
  assert.equal(kilnState.guardians[0].kind, secondKind);
  assert.equal(kilnState.guardians[1].kind, firstKind);
});

test('full-Chorus interrupts Heavy (max 1 Shard drop), Resonant Pillar echoes, Boss arrives & pre-heats Kiln', () => {
  let state = createInitialState(555, { bandId: 'vanguard', chorusMode: 'chorus', bossArrivalSec: 40 });
  let sawHeavyInterrupt = false;
  let sawShardDrop = false;
  let sawBoss = false;
  for (let t = 0; t < 60 * 44; t += 1) {
    if (state.phase === 'level_up') {
      state = stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }],
      });
      continue;
    }
    if (state.phase === 'kiln') {
      state = stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_close' } }],
      });
      continue;
    }
    if (state.phase !== 'running') break;
    const heavyWinding = state.enemies.some((e) => e.role === 'heavy' && e.intent === 'windup');
    const strikeNow = heavyWinding && state.chorusLitCount >= 2;
    state = stepSim(state, {
      players: [{
        moveX: detCos(t * 0.04) * 0.75,
        moveY: detSin(t * 0.04) * 0.75,
        strike: strikeNow,
        togglePause: false,
        restart: false,
        bandSelect: 0,
      }],
    });
    if (state.totalHeavyInterrupts > 0) sawHeavyInterrupt = true;
    if (state.drops.some((d) => d.kind === 'shard')) sawShardDrop = true;
    if (state.bossSpawned) sawBoss = true;
  }
  assert.equal(sawHeavyInterrupt, true, 'Full Chorus must interrupt winding Heavy');
  assert.equal(sawShardDrop, true, 'Interrupting a Heavy must drop a combat-risk Shard');
  assert.equal(sawBoss || state.phase === 'lost', true);
  assert.equal(state.bossPreHeatTriggered || state.phase === 'lost', true);
});

test('serializeState / deserializeState round-trips every v3 field cleanly and rejects corruption', () => {
  let state = deepFreeze(createInitialState(7777, { bandId: 'bastion', economyMode: 'surge_interest' }));
  for (let i = 0; i < 200; i += 1) {
    state = deepFreeze(stepSim(state, { players: [{ moveX: detCos(i * 0.05), moveY: detSin(i * 0.05), strike: i === 25, togglePause: false, restart: false }] }));
  }
  const json = serializeState(state);
  const restored = deserializeState(json);
  assert.equal(computeStateHash(restored), computeStateHash(state));
  assert.equal(restored.protocolHash, SIM_PROTOCOL_HASH);
  assert.equal(getRenderState(restored).economy.pieceCost, ECONOMY_RULES.pieceCost);

  const badEcon = JSON.parse(json);
  badEcon.economyMode = 'infinite_gold';
  assert.throws(() => deserializeState(JSON.stringify(badEcon)), /unsupported economyMode/);
});

test('canary: Idle-Hero + Strong Band MUST lose cleanly across both bands', () => {
  const idle = createIdleInputFrame();
  for (const bandId of ['vanguard', 'bastion']) {
    let state = createInitialState(20270101, { bandId, chorusMode: 'chorus' });
    for (let t = 0; t < 60 * 90 && state.phase === 'running'; t += 1) {
      state = stepSim(state, idle);
    }
    assert.equal(state.phase, 'lost', `Idle-Hero + ${bandId} survived`);
    assert.ok(state.lossCause !== null);
  }
});

test('canary: Skilled-Hero + No Band MUST lose cleanly', () => {
  let state = createInitialState(20270102, { bandId: 'vanguard', chorusMode: 'chorus', startingGuardians: 0 });
  for (let t = 0; t < 60 * 120 && state.phase !== 'lost'; t += 1) {
    if (state.phase === 'level_up') {
      state = stepSim(state, {
        players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }],
      });
      continue;
    }
    let ax = 0;
    let ay = 0;
    for (const e of state.enemies) {
      const dx = state.hero.x - e.x;
      const dy = state.hero.y - e.y;
      const d = detHypot(dx, dy) + 1;
      if (d < 220) {
        const w = 1 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    for (const hz of state.hazards) {
      const dx = state.hero.x - hz.x;
      const dy = state.hero.y - hz.y;
      const d = detHypot(dx, dy) + 1;
      if (d < hz.radius + 70) {
        const w = 4 / (d * d);
        ax += dx * w;
        ay += dy * w;
      }
    }
    ax += -state.hero.x * 0.000015;
    ay += -state.hero.y * 0.000015;
    const len = detHypot(ax, ay) || 1;
    state = stepSim(state, {
      players: [{ moveX: ax / len, moveY: ay / len, strike: t % 18 === 0, togglePause: false, restart: false }],
    });
  }
  assert.equal(state.phase, 'lost', 'No-Band Hero survived 120s');
});

test('runReplay rejects mismatched protocol/tickRate/checkpoints/finalHash', () => {
  const inputs = makeSampleInputs(120);
  const replay = createReplayLog(99991, inputs, 30, { bandId: 'bastion' });
  assert.equal(runReplay(replay).ok, true);
  assert.equal(runReplay({ ...replay, protocolHash: '00000000' }).ok, false);
  assert.equal(runReplay({ ...replay, tickRate: SIM_TICK_RATE + 1 }).ok, false);
  assert.equal(runReplay({ ...replay, finalHash: 'cafebabe' }).ok, false);
});
