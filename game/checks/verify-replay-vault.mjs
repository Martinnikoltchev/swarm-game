import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Protocol-Invariant Semantic Replay & Lock Gate (protected path).
 *
 * Replaces multi-MB static replay vaults with:
 * 1. Compact `protocol-lock.json` (~2 KB) binding `(protocolVersion, protocolHash)`
 *    plus golden deterministic trace checkpoints & finalHashes across modes and 2P co-op.
 * 2. On-the-fly semantic traces exercising EVERY DraftCommand and lifecycle transition
 *    with strict semantic post-conditions (catching silent no-ops), deep-freeze mutation
 *    enforcement on every stepSim call, lossless `assert.deepStrictEqual` state round-trips,
 *    SaveEnvelope migration/import/export checks, negative tampering rejections, and fuzzing.
 *
 * Usage:
 *   node game/checks/verify-replay-vault.mjs [sim_dist_dir] [protocol_lock_json] [--update-lock]
 */
const rawArgs = process.argv.slice(2);
if (rawArgs.includes('--help') || rawArgs.includes('-h')) {
  console.log(
    'Usage: node game/checks/verify-replay-vault.mjs [sim_dist_dir] [protocol_lock_json] [--update-lock]',
  );
  process.exit(0);
}
const updateLock = rawArgs.includes('--update-lock');
const positional = rawArgs.filter((a) => a !== '--update-lock');
if (positional.length > 2) {
  console.error(
    'Usage: node game/checks/verify-replay-vault.mjs [sim_dist_dir] [protocol_lock_json] [--update-lock]',
  );
  process.exit(2);
}
const simDistArg = positional[0] ?? 'game/packages/sim-core/dist';
const lockArg = positional[1] ?? 'game/packages/sim-core/protocol-lock.json';

const simEntry = pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href;
const sim = await import(simEntry);
const lockPath = path.resolve(lockArg);

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
      deepFreeze(obj[key]);
    }
  }
  return obj;
}

function stepFrozen(state, input) {
  return deepFreeze(sim.stepSim(deepFreeze(state), input));
}

function cmdFrame(draftCmd, extra = {}) {
  return {
    players: [
      {
        moveX: 0,
        moveY: 0,
        strike: false,
        togglePause: false,
        restart: false,
        bandSelect: 0,
        interact: false,
        startRun: false,
        draftCmd,
        ...extra,
      },
    ],
  };
}

function idleFrame(playerCount = 1) {
  return sim.createIdleInputFrame(playerCount);
}

function roundTripAndAssertExact(state, label) {
  const json = sim.serializeState(state);
  const restored = sim.deserializeState(json);
  assert.deepStrictEqual(restored, state, `[${label}] deserializeState(serializeState(state)) !== state`);
  assert.equal(
    sim.computeStateHash(restored),
    sim.computeStateHash(state),
    `[${label}] computeStateHash mismatch after serialize/deserialize round-trip`,
  );
  return restored;
}

/**
 * Pure rational deterministic trace input generator (zero transcendentals so Node,
 * Chrome, WebKit, Firefox, and Python harnesses all produce bit-identical input arrays).
 */
function buildGoldenInputs(ticks, playerCount = 1) {
  const inputs = [];
  for (let t = 0; t < ticks; t += 1) {
    const players = [];
    for (let p = 0; p < playerCount; p += 1) {
      const phase = (t + p * 37) % 120;
      let moveX = 0;
      let moveY = 0;
      if (phase < 30) {
        moveX = 1;
        moveY = 0.25;
      } else if (phase < 60) {
        moveX = -0.25;
        moveY = 1;
      } else if (phase < 90) {
        moveX = -1;
        moveY = -0.5;
      } else {
        moveX = 0.5;
        moveY = -0.75;
      }
      const strike = (t + p * 15) % 90 === 45;
      const togglePause = p === 0 && (t === 160 || t === 165);
      players.push({
        moveX,
        moveY,
        strike,
        togglePause,
        restart: false,
        bandSelect: 0,
        interact: (t + p * 11) % 60 === 0,
        startRun: false,
        draftCmd: null,
      });
    }
    inputs.push({ players });
  }
  return inputs;
}

const GOLDEN_TRACE_SPECS = [
  {
    name: 'vanguard',
    seed: 501001,
    ticks: 480,
    checkpointInterval: 120,
    options: {
      bandId: 'vanguard',
      chorusMode: 'chorus',
      economyMode: 'surge_interest',
      startingGuardians: 2,
      playerCount: 1,
      startAtTitle: false,
    },
  },
  {
    name: 'bastion',
    seed: 501002,
    ticks: 480,
    checkpointInterval: 120,
    options: {
      bandId: 'bastion',
      chorusMode: 'chorus',
      economyMode: 'surge_interest',
      startingGuardians: 2,
      playerCount: 1,
      startAtTitle: false,
    },
  },
  {
    name: 'flat_cooldown',
    seed: 501003,
    ticks: 480,
    checkpointInterval: 120,
    options: {
      bandId: 'vanguard',
      chorusMode: 'flat_cooldown',
      economyMode: 'surge_interest',
      startingGuardians: 2,
      playerCount: 1,
      startAtTitle: false,
    },
  },
  {
    name: 'kiln_tier',
    seed: 501004,
    ticks: 480,
    checkpointInterval: 120,
    options: {
      bandId: 'bastion',
      chorusMode: 'chorus',
      economyMode: 'kiln_tier',
      startingGuardians: 2,
      playerCount: 1,
      startAtTitle: false,
    },
  },
  {
    name: '2p_coop',
    seed: 501005,
    ticks: 420,
    checkpointInterval: 140,
    options: {
      bandId: 'vanguard',
      chorusMode: 'chorus',
      economyMode: 'surge_interest',
      startingGuardians: 2,
      playerCount: 2,
      startAtTitle: false,
    },
  },
];

// =============================================================================
// 1. Semantic Command & Lifecycle Suite (Protocol-Invariant — runs BEFORE lock)
// =============================================================================

function verifyTitleAndStartRun() {
  let state = deepFreeze(sim.createInitialState(601001, { startAtTitle: true, bandId: 'vanguard' }));
  assert.equal(state.phase, 'title', '[semantic:title] expected initial phase === "title"');
  assert.equal(state.tick, 0);
  assert.equal(sim.getRenderState(state).simPhase, 'title');

  // 120 idle ticks on title screen: zero tick advance, zero AFK damage
  const idle = idleFrame(1);
  for (let i = 0; i < 120; i += 1) {
    state = stepFrozen(state, idle);
  }
  assert.equal(state.phase, 'title', '[semantic:title] left title screen while idle');
  assert.equal(state.tick, 0, '[semantic:title] tick advanced while on title screen');
  assert.equal(state.elapsedTicks, 0, '[semantic:title] elapsedTicks advanced while on title screen');
  assert.equal(state.players[0].hero.crackCount, 0, '[semantic:title] hero took Frame-0 AFK damage');

  // Band switch preview on title keeps phase === 'title'
  state = stepFrozen(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 2 }],
  });
  assert.equal(state.phase, 'title', '[semantic:title] bandSelect exited title');
  assert.equal(state.players[0].bandId, 'bastion', '[semantic:title] bandSelect=2 did not switch to bastion');
  assert.equal(state.players[0].guardians[0].kind, 'boar');

  // start_run transitions cleanly to 'playing'
  state = stepFrozen(state, cmdFrame({ type: 'start_run', bandId: 'vanguard' }));
  assert.equal(state.phase, 'playing', '[semantic:start_run] did not transition to playing');
  assert.equal(state.players[0].bandId, 'vanguard', '[semantic:start_run] bandId override ignored');
  assert.equal(state.players[0].guardians[0].kind, 'lion');
  assert.ok(
    state.simEvents.some((ev) => ev.type === 'run_start'),
    '[semantic:start_run] missing run_start SimEvent',
  );

  // Confirm live ticks advance after start_run
  for (let i = 0; i < 10; i += 1) {
    state = stepFrozen(state, idle);
  }
  assert.equal(state.tick, 10, '[semantic:start_run] simulation failed to tick after start_run');

  // Pause & resume & restart
  state = stepFrozen(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: true, restart: false }],
  });
  assert.equal(state.phase, 'paused', '[semantic:pause] togglePause did not pause');
  const pausedTick = state.tick;
  for (let i = 0; i < 15; i += 1) {
    state = stepFrozen(state, idle);
  }
  assert.equal(state.tick, pausedTick, '[semantic:pause] tick advanced while paused');

  state = stepFrozen(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: true, restart: false }],
  });
  assert.equal(state.phase, 'playing', '[semantic:pause] second togglePause did not resume');

  state = stepFrozen(state, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: true }],
  });
  assert.equal(state.phase, 'playing', '[semantic:restart] restart did not land in playing');
  assert.equal(state.tick, 0, '[semantic:restart] tick did not reset to 0');
  assert.equal(state.elapsedTicks, 0, '[semantic:restart] elapsedTicks did not reset to 0');
}

function stepTowards(hero, tx, ty, extra = {}) {
  const dx = tx - hero.x;
  const dy = ty - hero.y;
  const d = sim.detHypot(dx, dy) || 1;
  return {
    players: [
      {
        moveX: dx / d,
        moveY: dy / d,
        strike: false,
        togglePause: false,
        restart: false,
        bandSelect: 0,
        interact: false,
        startRun: false,
        draftCmd: null,
        ...extra,
      },
    ],
  };
}

function stepTowardsAvoidingPillars(hero, tx, ty, pillars = [], extra = {}) {
  const dx = tx - hero.x;
  const dy = ty - hero.y;
  const d = sim.detHypot(dx, dy) || 1;
  let mx = dx / d;
  let my = dy / d;
  const heroR = hero.radius ?? 18;
  for (const pil of pillars) {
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
      }
    }
  }
  return {
    players: [
      {
        moveX: mx,
        moveY: my,
        strike: false,
        togglePause: false,
        restart: false,
        bandSelect: 0,
        interact: false,
        startRun: false,
        draftCmd: null,
        ...extra,
      },
    ],
  };
}

function computeExpectedRefund(investedGold, pieces = 1, isPivot = false) {
  if (typeof sim.computeGuardianRefund === 'function') {
    return sim.computeGuardianRefund(investedGold, pieces, isPivot);
  }
  if (typeof sim.computeSellRefund === 'function') {
    return sim.computeSellRefund(investedGold, pieces, isPivot);
  }
  const rules = sim.ECONOMY_RULES ?? {};
  const ratio = isPivot
    ? (rules.pivotRefundRatio ?? rules.sellRefundRatio ?? rules.sellRefundRate ?? rules.refundRatio)
    : (rules.sellRefundRatio ?? rules.sellRefundRate ?? rules.refundRatio);
  if (typeof ratio === 'number') {
    return Math.floor(investedGold * ratio);
  }
  return investedGold;
}

function verifyLevelUpAndShardReroll() {
  // Drive natural combat & drop collection until Level-Up opens
  let state = deepFreeze(
    sim.createInitialState(601002, { bandId: 'vanguard', chorusMode: 'chorus', startingGuardians: 2 }),
  );
  let reachedLevelUp = false;
  for (let t = 0; t < 2400; t += 1) {
    if (state.phase === 'level_up') {
      reachedLevelUp = true;
      break;
    }
    if (state.phase === 'kiln') {
      state = stepFrozen(state, cmdFrame({ type: 'kiln_close' }));
      continue;
    }
    if (state.phase === 'lost') break;

    const p0 = state.players[0];
    let tx = 0;
    let ty = 0;
    if (state.drops.length > 0) {
      let best = state.drops[0];
      let bestD = Infinity;
      for (const d of state.drops) {
        const dist = sim.detHypot(d.x - p0.hero.x, d.y - p0.hero.y);
        if (dist < bestD) {
          bestD = dist;
          best = d;
        }
      }
      tx = best.x;
      ty = best.y;
    } else {
      const ang = t * 0.04;
      tx = sim.detCos(ang) * 210;
      ty = sim.detSin(ang) * 140;
    }
    const strike = p0.chorusLitCount >= p0.guardians.length && t % 20 === 0;
    state = stepFrozen(state, stepTowards(p0.hero, tx, ty, { strike }));
  }
  assert.equal(reachedLevelUp, true, '[semantic:level_up] failed to naturally reach level_up');
  assert.ok(state.players[0].pendingLevelUp !== null);
  assert.ok(
    state.players[0].pendingLevelUp.cards.length >= 3,
    `[semantic:level_up] expected >= 3 level-up cards, got ${state.players[0].pendingLevelUp.cards.length}`,
  );
  roundTripAndAssertExact(state, 'level_up_open');

  // Verify shard_reroll on level_up (grant 2 shards via clean serialized state to test deterministically)
  const levelUpWithShards = JSON.parse(sim.serializeState(state));
  levelUpWithShards.players[0].shards = 2;
  let shardState = deepFreeze(sim.deserializeState(JSON.stringify(levelUpWithShards)));
  const card0Before = shardState.players[0].pendingLevelUp.cards[0];
  shardState = stepFrozen(shardState, cmdFrame({ type: 'shard_reroll', cardIndex: 0 }));
  assert.equal(
    shardState.players[0].shards,
    2 - sim.ECONOMY_RULES.shardRerollCost,
    '[semantic:shard_reroll] shards did not decrement on level_up shard_reroll',
  );
  assert.equal(shardState.players[0].totalShardsSpent, 1, '[semantic:shard_reroll] totalShardsSpent not incremented');
  assert.notEqual(
    shardState.players[0].pendingLevelUp.cards[0],
    card0Before,
    '[semantic:shard_reroll] card 0 did not change after shard_reroll',
  );
  assert.equal(shardState.phase, 'level_up', '[semantic:shard_reroll] prematurely closed level_up');

  // Verify level_pick mounts payload on guardian 0 and returns to playing
  const pickedPayload = shardState.players[0].pendingLevelUp.cards[0];
  const g0PayloadsBefore = shardState.players[0].guardians[0].payloads.length;
  const afterPick = stepFrozen(
    shardState,
    cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } }),
  );
  assert.equal(afterPick.phase, 'playing', '[semantic:level_pick] did not resume playing after level_pick');
  assert.equal(afterPick.players[0].pendingLevelUp, null);
  assert.equal(
    afterPick.players[0].guardians[0].payloads.length,
    g0PayloadsBefore + 1,
    '[semantic:level_pick] guardian 0 payload count did not increase',
  );
  assert.equal(
    afterPick.players[0].guardians[0].payloads[afterPick.players[0].guardians[0].payloads.length - 1],
    pickedPayload,
    '[semantic:level_pick] picked payload missing on guardian 0',
  );

  // Verify level_pick with explicit replacePayloadIndex replaces occupied slot cleanly
  const replRaw = JSON.parse(sim.serializeState(shardState));
  const altCard = replRaw.players[0].pendingLevelUp.cards.find((c) => c !== pickedPayload);
  const altIdx = replRaw.players[0].pendingLevelUp.cards.indexOf(altCard);
  replRaw.players[0].guardians[0].payloads = [pickedPayload];
  let replState = deepFreeze(sim.deserializeState(JSON.stringify(replRaw)));
  replState = stepFrozen(
    replState,
    cmdFrame({
      type: 'level_pick',
      cardIndex: altIdx,
      target: { kind: 'guardian', slotIndex: 0 },
      replacePayloadIndex: 0,
    }),
  );
  assert.equal(
    replState.players[0].guardians[0].payloads[0],
    altCard,
    '[semantic:level_pick:replace] replacePayloadIndex did not replace guardian slot 0',
  );
}

function verifyKilnCommandsAndLifecycle() {
  // 1. Naturally heat & ring Hot Kiln #1 (bossArrivalSec: 25 -> bossPreHeatSec: 10s heats kiln!)
  let state = deepFreeze(
    sim.createInitialState(601003, {
      bandId: 'vanguard',
      chorusMode: 'chorus',
      economyMode: 'surge_interest',
      startingGuardians: 2,
      bossArrivalSec: 25,
    }),
  );
  let goldBeforeRing = 0;
  let reachedKiln = false;
  const interactRadius = sim.COMBAT_CONSTANTS?.kilnInteractRadius ?? 64;
  for (let t = 0; t < 3600; t += 1) {
    if (state.phase === 'kiln') {
      reachedKiln = true;
      break;
    }
    if (state.phase === 'level_up') {
      state = stepFrozen(
        state,
        cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } }),
      );
      continue;
    }
    if (state.phase === 'lost') break;
    const p0 = state.players[0];
    goldBeforeRing = p0.gold;
    if (state.kilnHot && state.kilns.length > 0) {
      let nearestK = state.kilns[0];
      let nearestDist = Infinity;
      for (const cand of state.kilns) {
        const cd = sim.detHypot(cand.x - p0.hero.x, cand.y - p0.hero.y);
        if (cd < nearestDist) {
          nearestDist = cd;
          nearestK = cand;
        }
      }
      state = stepFrozen(
        state,
        stepTowardsAvoidingPillars(p0.hero, nearestK.x, nearestK.y, state.pillars ?? [], {
          interact: nearestDist <= interactRadius,
        }),
      );
    } else {
      const ang = t * 0.045;
      state = stepFrozen(
        state,
        stepTowardsAvoidingPillars(
          p0.hero,
          sim.detCos(ang) * 260,
          sim.detSin(ang) * 165,
          state.pillars ?? [],
          {
            strike: p0.chorusLitCount >= p0.guardians.length && t % 30 === 0,
          },
        ),
      );
    }
  }
  assert.equal(reachedKiln, true, '[semantic:kiln] failed to naturally ring Hot Kiln');
  assert.equal(state.kilnTier, 1, '[semantic:kiln] kilnTier did not advance to 1');
  const tray1 = state.players[0].pendingKiln;
  assert.ok(
    tray1 !== null && Array.isArray(tray1.cards) && tray1.cards.length >= 3,
    `[semantic:kiln] expected >= 3 kiln offer cards, got ${tray1?.cards?.length}`,
  );
  const initialKilnCardCount = tray1.cards.length;
  assert.equal(
    state.players[0].gold,
    goldBeforeRing + tray1.stipendBase + tray1.interestBonus,
    '[semantic:kiln] stipendBase + interestBonus mismatch on kiln ring',
  );
  assert.ok(
    state.simEvents.some((ev) => ev.type === 'kiln_ring'),
    '[semantic:kiln] missing kiln_ring event',
  );
  roundTripAndAssertExact(state, 'kiln_visit_1');

  // Seed generous gold & shards via clean round-tripped state so we can exercise EVERY Kiln command
  const richRaw = JSON.parse(sim.serializeState(state));
  const templateCard = richRaw.players[0].pendingKiln.cards[0];
  assert.ok(templateCard && typeof templateCard === 'object', '[semantic:kiln] missing live template KilnOfferCard');
  const pieceCost = sim.ECONOMY_RULES?.pieceCost ?? templateCard.cost ?? 6;
  const maxActiveBandSize = sim.ECONOMY_RULES?.maxActiveBandSize ?? 4;
  const shardRerollCost = sim.ECONOMY_RULES?.shardRerollCost ?? 1;
  const makeOfferCard = (overrides) => ({
    ...templateCard,
    pieces: 1,
    cost: pieceCost,
    sold: false,
    lockedFromPrev: false,
    ...overrides,
  });

  richRaw.players[0].gold = Math.max(60, pieceCost * (maxActiveBandSize + 6));
  richRaw.players[0].shards = Math.max(3, shardRerollCost * 3);
  // Spread from live templateCard so schema extensions (e.g. rarity/tier) survive deserializeState()
  const seedKinds = ['boar', 'owl', 'lion', 'ibis', 'tortoise', 'crane'];
  richRaw.players[0].pendingKiln.cards = Array.from({ length: initialKilnCardCount }, (_, idx) =>
    makeOfferCard({ kind: seedKinds[idx % seedKinds.length] }),
  );
  let kState = deepFreeze(sim.deserializeState(JSON.stringify(richRaw)));

  // 2. Unlocked kiln_buy: marks ONLY bought slot sold=true while preserving sibling cards!
  const beforeBuyCards = kState.players[0].pendingKiln.cards.map((c) => ({ ...c }));
  const goldBeforeBuy0 = kState.players[0].gold;
  const buy0Cost = kState.players[0].pendingKiln.cards[0].cost;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 0 }));
  assert.equal(
    kState.players[0].gold,
    goldBeforeBuy0 - buy0Cost,
    '[semantic:kiln_buy] gold did not decrease by card cost',
  );
  assert.equal(kState.players[0].guardians.length, 3, '[semantic:kiln_buy] new guardian not added to band');
  assert.equal(kState.players[0].guardians[2].kind, 'boar');
  assert.equal(kState.players[0].pendingKiln.cards[0].sold, true, '[semantic:kiln_buy] bought slot not marked sold');
  for (let i = 1; i < initialKilnCardCount; i += 1) {
    assert.deepStrictEqual(
      kState.players[0].pendingKiln.cards[i],
      beforeBuyCards[i],
      `[semantic:kiln_buy] unlocked buy mutated sibling slot ${i}`,
    );
  }

  // 3. kiln_buy with toSideboard: true
  const goldBeforeBuy1 = kState.players[0].gold;
  const buy1Cost = kState.players[0].pendingKiln.cards[1].cost;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 1, toSideboard: true }));
  assert.equal(
    kState.players[0].gold,
    goldBeforeBuy1 - buy1Cost,
    '[semantic:kiln_buy:toSideboard] gold did not decrease by card cost',
  );
  assert.equal(kState.players[0].guardians.length, 3, '[semantic:kiln_buy:toSideboard] unexpectedly added to active band');
  assert.equal(kState.players[0].sideboard[0].kind, 'guardian', '[semantic:kiln_buy:toSideboard] guardian not placed in sideboard');
  assert.equal(kState.players[0].sideboard[0].guardian.kind, 'owl');
  assert.equal(kState.players[0].pendingKiln.cards[1].sold, true);

  // 4. kiln_buy merging into owned guardian + Gild-Fuse to 3 pieces!
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 2 })); // lion: 1 -> 2 pieces
  assert.equal(kState.players[0].guardians[0].pieces, 2, '[semantic:kiln_buy:merge] lion did not reach 2 pieces');
  assert.equal(kState.players[0].guardians[0].maxPayloadSlots, 2, '[semantic:kiln_buy:merge] 2-piece maxPayloadSlots !== 2');
  // Put a 3rd lion piece via live template spread to trigger Gild-Fuse
  const fuseRaw = JSON.parse(sim.serializeState(kState));
  const fuseSlotIdx = fuseRaw.players[0].pendingKiln.cards.length > 3 ? 3 : 0;
  fuseRaw.players[0].pendingKiln.cards[fuseSlotIdx] = makeOfferCard({ kind: 'lion' });
  kState = deepFreeze(sim.deserializeState(JSON.stringify(fuseRaw)));
  const gildBefore = kState.players[0].totalGildFused;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: fuseSlotIdx })); // lion: 2 -> 3 pieces (Gild-Fuse!)
  assert.equal(kState.players[0].guardians[0].pieces, 3, '[semantic:gild_fuse] lion did not reach 3 pieces');
  assert.equal(kState.players[0].guardians[0].gilded, true, '[semantic:gild_fuse] lion gilded flag not set');
  assert.equal(kState.players[0].totalGildFused, gildBefore + 1, '[semantic:gild_fuse] totalGildFused not incremented');
  assert.ok(
    kState.simEvents.some((ev) => ev.type === 'gild_fuse' && ev.guardianKind === 'lion'),
    '[semantic:gild_fuse] missing gild_fuse SimEvent',
  );

  // 5. Fill active band dynamically to ECONOMY_RULES.maxActiveBandSize then test replaceSlotIndex on full band!
  const fillPool = (sim.GUARDIAN_ORDER ?? ['lion', 'crane', 'boar', 'owl', 'ibis', 'tortoise']).filter(
    (k) => k !== 'ibis',
  );
  while (kState.players[0].guardians.length < maxActiveBandSize) {
    const ownedKinds = new Set([
      ...kState.players[0].guardians.map((g) => g.kind),
      ...kState.players[0].sideboard
        .filter((s) => s.kind === 'guardian')
        .map((s) => s.guardian.kind),
    ]);
    const nextKind = fillPool.find((k) => !ownedKinds.has(k));
    assert.ok(nextKind, '[semantic:kiln_buy] no unowned guardian kind left to fill active band');
    let buySlot = kState.players[0].pendingKiln.cards.findIndex((c) => !c.sold && c.kind === nextKind);
    if (buySlot < 0) {
      const fillRaw = JSON.parse(sim.serializeState(kState));
      buySlot = fillRaw.players[0].pendingKiln.cards.length - 1;
      fillRaw.players[0].pendingKiln.cards[buySlot] = makeOfferCard({ kind: nextKind });
      kState = deepFreeze(sim.deserializeState(JSON.stringify(fillRaw)));
    }
    kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: buySlot }));
  }
  assert.equal(
    kState.players[0].guardians.length,
    maxActiveBandSize,
    `[semantic:kiln_buy] failed to fill active band to ${maxActiveBandSize}`,
  );

  // 6. kiln_roll: deducts dynamic rollCost and refreshes all cards (all sold: false)
  const goldBeforeRoll = kState.players[0].gold;
  const rollCost = kState.players[0].pendingKiln.rollCost;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_roll' }));
  assert.equal(kState.players[0].gold, goldBeforeRoll - rollCost, '[semantic:kiln_roll] gold did not decrement by rollCost');
  assert.ok(
    kState.players[0].pendingKiln.cards.length >= 3,
    `[semantic:kiln_roll] expected >= 3 rolled cards, got ${kState.players[0].pendingKiln.cards.length}`,
  );
  assert.ok(
    kState.players[0].pendingKiln.cards.every((c) => c.sold === false),
    '[semantic:kiln_roll] rolled tray still has sold cards',
  );

  // 7. shard_reroll inside kiln
  const kilnCard0Kind = kState.players[0].pendingKiln.cards[0].kind;
  const shardsBeforeKilnReroll = kState.players[0].shards;
  kState = stepFrozen(kState, cmdFrame({ type: 'shard_reroll', cardIndex: 0 }));
  assert.equal(
    kState.players[0].shards,
    shardsBeforeKilnReroll - shardRerollCost,
    '[semantic:kiln:shard_reroll] shards did not decrement by shardRerollCost',
  );
  assert.notEqual(
    kState.players[0].pendingKiln.cards[0].kind,
    kilnCard0Kind,
    '[semantic:kiln:shard_reroll] card 0 kind did not change',
  );

  // 8. kiln_buy with replaceSlotIndex on full active band (unowned 'ibis' replacing slot 1)
  const pivotRaw = JSON.parse(sim.serializeState(kState));
  const liveCardTemplate = pivotRaw.players[0].pendingKiln.cards[0] ?? templateCard;
  pivotRaw.players[0].guardians[1].payloads = ['resin_coat'];
  pivotRaw.players[0].pendingKiln.cards[0] = {
    ...liveCardTemplate,
    kind: 'ibis',
    pieces: 1,
    cost: pieceCost,
    sold: false,
    lockedFromPrev: false,
  };
  kState = deepFreeze(sim.deserializeState(JSON.stringify(pivotRaw)));
  const goldBeforePivot = kState.players[0].gold;
  const pivotCardCost = kState.players[0].pendingKiln.cards[0].cost;
  const replacedInvested = kState.players[0].guardians[1].investedGold;
  const replacedPieces = kState.players[0].guardians[1].pieces;
  const expectedPivotRefund = computeExpectedRefund(replacedInvested, replacedPieces, true);
  const pivotsBefore = kState.players[0].totalPivots;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_buy', cardIndex: 0, replaceSlotIndex: 1 }));
  assert.equal(kState.players[0].guardians[1].kind, 'ibis', '[semantic:kiln_buy:replace] slot 1 not replaced with ibis');
  assert.deepStrictEqual(
    kState.players[0].guardians[1].payloads,
    ['resin_coat'],
    '[semantic:kiln_buy:replace] payloads not transferred on replaceSlotIndex',
  );
  assert.equal(
    kState.players[0].gold,
    goldBeforePivot - pivotCardCost + expectedPivotRefund,
    '[semantic:kiln_buy:replace] pivot refund/cost mismatch',
  );
  assert.equal(kState.players[0].totalPivots, pivotsBefore + 1);
  assert.equal(kState.players[0].pendingKiln.cards[0].sold, true);

  // 9. line_swap
  const id0Before = kState.players[0].guardians[0].id;
  const id1Before = kState.players[0].guardians[1].id;
  kState = stepFrozen(kState, cmdFrame({ type: 'line_swap', indexA: 0, indexB: 1 }));
  assert.equal(kState.players[0].guardians[0].id, id1Before, '[semantic:line_swap] slot 0 did not swap');
  assert.equal(kState.players[0].guardians[1].id, id0Before, '[semantic:line_swap] slot 1 did not swap');
  assert.equal(kState.players[0].guardians[0].slotIndex, 0);
  assert.equal(kState.players[0].guardians[1].slotIndex, 1);

  // 10. sideboard_swap_guardian
  const sbKindBefore = kState.players[0].sideboard[0].guardian.kind; // 'owl'
  const active0KindBefore = kState.players[0].guardians[0].kind; // 'ibis'
  kState = stepFrozen(
    kState,
    cmdFrame({ type: 'sideboard_swap_guardian', sideboardIndex: 0, activeSlotIndex: 0 }),
  );
  assert.equal(
    kState.players[0].guardians[0].kind,
    sbKindBefore,
    '[semantic:sideboard_swap_guardian] active slot did not receive sideboard guardian',
  );
  assert.equal(kState.players[0].sideboard[0].kind, 'guardian');
  assert.equal(
    kState.players[0].sideboard[0].guardian.kind,
    active0KindBefore,
    '[semantic:sideboard_swap_guardian] sideboard did not receive displaced active guardian',
  );

  // 11. sideboard_mount_payload (invalid target non-destruction + valid mount + valid swap)
  const sbPayloadRaw = JSON.parse(sim.serializeState(kState));
  sbPayloadRaw.players[0].sideboard[1] = { kind: 'payload', payloadId: 'kiln_ember' };
  sbPayloadRaw.players[0].hero.payloads = ['tide_surge'];
  kState = deepFreeze(sim.deserializeState(JSON.stringify(sbPayloadRaw)));

  // 11a. Invalid target MUST NOT destroy sideboard payload!
  kState = stepFrozen(
    kState,
    cmdFrame({
      type: 'sideboard_mount_payload',
      sideboardIndex: 1,
      target: { kind: 'guardian', slotIndex: 99 },
    }),
  );
  assert.deepStrictEqual(
    kState.players[0].sideboard[1],
    { kind: 'payload', payloadId: 'kiln_ember' },
    '[semantic:sideboard_mount_payload] invalid target destroyed sideboard payload!',
  );

  // 11b. Valid swap onto occupied Hero swaps displaced payload back to sideboard!
  kState = stepFrozen(
    kState,
    cmdFrame({
      type: 'sideboard_mount_payload',
      sideboardIndex: 1,
      target: { kind: 'hero' },
    }),
  );
  assert.deepStrictEqual(
    kState.players[0].hero.payloads,
    ['kiln_ember'],
    '[semantic:sideboard_mount_payload] hero did not receive mounted payload',
  );
  assert.deepStrictEqual(
    kState.players[0].sideboard[1],
    { kind: 'payload', payloadId: 'tide_surge' },
    '[semantic:sideboard_mount_payload] displaced hero payload lost instead of swapped to sideboard',
  );

  // 12. kiln_sell_guardian (sideboard AND active + last-guardian refusal guard!)
  const sbSellInvested = kState.players[0].sideboard[0].guardian.investedGold;
  const sbSellPieces = kState.players[0].sideboard[0].guardian.pieces;
  const expectedSbRefund = computeExpectedRefund(sbSellInvested, sbSellPieces, false);
  const goldBeforeSbSell = kState.players[0].gold;
  kState = stepFrozen(
    kState,
    cmdFrame({ type: 'kiln_sell_guardian', source: 'sideboard', index: 0 }),
  );
  assert.deepStrictEqual(
    kState.players[0].sideboard[0],
    { kind: 'empty' },
    '[semantic:kiln_sell_guardian:sideboard] sideboard guardian was NOT removed (silent no-op!)',
  );
  assert.equal(
    kState.players[0].gold,
    goldBeforeSbSell + expectedSbRefund,
    '[semantic:kiln_sell_guardian:sideboard] gold refund mismatch',
  );

  const activeCountBefore = kState.players[0].guardians.length;
  const sellActiveIdx = activeCountBefore - 1;
  const activeSellInvested = kState.players[0].guardians[sellActiveIdx].investedGold;
  const activeSellPieces = kState.players[0].guardians[sellActiveIdx].pieces;
  const expectedActiveRefund = computeExpectedRefund(activeSellInvested, activeSellPieces, false);
  const activeSellId = kState.players[0].guardians[sellActiveIdx].id;
  const goldBeforeActiveSell = kState.players[0].gold;
  kState = stepFrozen(
    kState,
    cmdFrame({ type: 'kiln_sell_guardian', source: 'active', index: sellActiveIdx }),
  );
  assert.equal(
    kState.players[0].guardians.length,
    activeCountBefore - 1,
    '[semantic:kiln_sell_guardian:active] active guardian was NOT removed (silent no-op!)',
  );
  assert.ok(
    !kState.players[0].guardians.some((g) => g.id === activeSellId),
    '[semantic:kiln_sell_guardian:active] sold guardian id still present',
  );
  assert.equal(
    kState.players[0].gold,
    goldBeforeActiveSell + expectedActiveRefund,
    '[semantic:kiln_sell_guardian:active] gold refund mismatch',
  );

  // Last-active-guardian refusal guard (sell down to 1, then verify 1 -> 0 is refused)
  while (kState.players[0].guardians.length > 1) {
    kState = stepFrozen(
      kState,
      cmdFrame({
        type: 'kiln_sell_guardian',
        source: 'active',
        index: kState.players[0].guardians.length - 1,
      }),
    );
  }
  assert.equal(kState.players[0].guardians.length, 1);
  const goldAtOne = kState.players[0].gold;
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_sell_guardian', source: 'active', index: 0 }));
  assert.equal(
    kState.players[0].guardians.length,
    1,
    '[semantic:kiln_sell_guardian:guard] allowed selling last active guardian!',
  );
  assert.equal(kState.players[0].gold, goldAtOne);

  // 13. kiln_toggle_lock + kiln_close + next Kiln visit (auto-unlock & lockedFromPrev ONLY on preserved slots!)
  // Right now slot 0 is sold=true, remaining slots are sold=false
  const lockedCardCount = kState.players[0].pendingKiln.cards.length;
  assert.equal(kState.players[0].pendingKiln.cards[0].sold, true);
  assert.ok(kState.players[0].pendingKiln.cards.slice(1).every((c) => c.sold === false));
  const preservedKinds = kState.players[0].pendingKiln.cards.slice(1).map((c) => c.kind);

  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_toggle_lock' }));
  assert.equal(kState.players[0].pendingKiln.locked, true, '[semantic:kiln_toggle_lock] did not lock');
  assert.equal(kState.players[0].kilnLocked, true);
  // Toggle unlock -> lock to verify round-trip toggle
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_toggle_lock' }));
  assert.equal(kState.players[0].pendingKiln.locked, false, '[semantic:kiln_toggle_lock] did not unlock');
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_toggle_lock' }));
  assert.equal(kState.players[0].pendingKiln.locked, true, '[semantic:kiln_toggle_lock] did not re-lock');

  // Close Kiln #1
  kState = stepFrozen(kState, cmdFrame({ type: 'kiln_close' }));
  assert.equal(kState.phase, 'playing', '[semantic:kiln_close] did not resume playing');
  assert.equal(kState.players[0].pendingKiln, null);
  assert.equal(kState.players[0].kilnLocked, true);
  assert.equal(kState.players[0].kilnSavedCards[0], null);
  for (let i = 1; i < lockedCardCount; i += 1) {
    assert.equal(kState.players[0].kilnSavedCards[i].kind, preservedKinds[i - 1]);
  }
  roundTripAndAssertExact(kState, 'after_kiln_lock_close');

  // Trigger Kiln #2 cleanly (heat kiln & ring via interact at Kiln 0)
  const k2Raw = JSON.parse(sim.serializeState(kState));
  k2Raw.kilnHot = true;
  k2Raw.kilnHeat01 = 1;
  k2Raw.players[0].hero.x = k2Raw.kilns[0].x;
  k2Raw.players[0].hero.y = k2Raw.kilns[0].y;
  let k2State = deepFreeze(sim.deserializeState(JSON.stringify(k2Raw)));
  k2State = stepFrozen(k2State, {
    players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, interact: true }],
  });
  assert.equal(k2State.phase, 'kiln', '[semantic:kiln2] failed to open Kiln #2');
  assert.equal(k2State.kilnTier, 2, '[semantic:kiln2] kilnTier did not advance to 2');
  assert.equal(
    k2State.players[0].pendingKiln.locked,
    false,
    '[semantic:kiln2:lock] next Kiln visit did not auto-unlock!',
  );
  assert.equal(k2State.players[0].kilnLocked, false);
  // Slot 0 was sold before lock -> freshly refilled with lockedFromPrev: false
  assert.equal(
    k2State.players[0].pendingKiln.cards[0].lockedFromPrev,
    false,
    '[semantic:kiln2:lock] freshly refilled slot 0 wrongly marked lockedFromPrev=true!',
  );
  assert.equal(k2State.players[0].pendingKiln.cards[0].sold, false);
  // Remaining slots were preserved -> lockedFromPrev: true with exact preserved kinds
  for (let i = 1; i < lockedCardCount; i += 1) {
    assert.equal(
      k2State.players[0].pendingKiln.cards[i].lockedFromPrev,
      true,
      `[semantic:kiln2:lock] preserved slot ${i} missing lockedFromPrev=true`,
    );
    assert.equal(
      k2State.players[0].pendingKiln.cards[i].kind,
      preservedKinds[i - 1],
      `[semantic:kiln2:lock] preserved slot ${i} kind mismatch`,
    );
  }
  k2State = stepFrozen(k2State, cmdFrame({ type: 'kiln_close' }));
  assert.equal(k2State.phase, 'playing');
}

function verifyBossLossVictoryAndCoop() {
  // 1. Loss lifecycle (AFK hero)
  let lossState = deepFreeze(sim.createInitialState(601004, { bandId: 'vanguard', startingGuardians: 2 }));
  const idle = idleFrame(1);
  for (let t = 0; t < 3600 && lossState.phase !== 'lost'; t += 1) {
    if (lossState.phase === 'level_up') {
      lossState = stepFrozen(lossState, cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } }));
    } else if (lossState.phase === 'kiln') {
      lossState = stepFrozen(lossState, cmdFrame({ type: 'kiln_close' }));
    } else {
      lossState = stepFrozen(lossState, idle);
    }
  }
  assert.equal(lossState.phase, 'lost', '[semantic:loss] AFK hero did not reach lost phase');
  assert.ok(lossState.lossCause !== null, '[semantic:loss] missing lossCause');
  roundTripAndAssertExact(lossState, 'loss_state');

  // 2. Boss arrival & Victory lifecycle
  let bossState = deepFreeze(
    sim.createInitialState(601005, { bandId: 'vanguard', startingGuardians: 2, bossArrivalSec: 20 }),
  );
  let sawBossArriveEvent = false;
  for (let t = 0; t < 1500 && !bossState.bossSpawned; t += 1) {
    if (bossState.phase === 'level_up') {
      bossState = stepFrozen(bossState, cmdFrame({ type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } }));
      continue;
    }
    if (bossState.phase === 'kiln') {
      bossState = stepFrozen(bossState, cmdFrame({ type: 'kiln_close' }));
      continue;
    }
    if (bossState.phase === 'lost') break;
    const p0 = bossState.players[0];
    // Simple circular kiting to reach t=20s cleanly
    const ang = t * 0.05;
    bossState = stepFrozen(
      bossState,
      stepTowards(p0.hero, sim.detCos(ang) * 320, sim.detSin(ang) * 195, {
        strike: p0.chorusLitCount >= p0.guardians.length && t % 24 === 0,
      }),
    );
    if (bossState.simEvents.some((ev) => ev.type === 'boss_arrive')) {
      sawBossArriveEvent = true;
    }
  }
  assert.equal(bossState.bossSpawned, true, '[semantic:boss] boss failed to spawn at bossArrivalSec=20');
  assert.equal(sawBossArriveEvent, true, '[semantic:boss] missing boss_arrive SimEvent');
  const bossObj = bossState.enemies.find((e) => e.role === 'boss');
  assert.ok(bossObj, '[semantic:boss] boss entity missing after bossSpawned=true');

  // Bring boss to 1 HP right next to Hero with full Chorus charge and finish via real Chorus strike -> Victory!
  const finRaw = JSON.parse(sim.serializeState(bossState));
  const finBoss = finRaw.enemies.find((e) => e.role === 'boss');
  finBoss.hp = 1;
  finBoss.x = finRaw.players[0].hero.x + 48;
  finBoss.y = finRaw.players[0].hero.y;
  finRaw.players[0].hero.strikeCooldownTicks = 0;
  finRaw.players[0].hero.facingX = 1;
  finRaw.players[0].hero.facingY = 0;
  finRaw.players[0].chorusLitCount = finRaw.players[0].guardians.length;
  finRaw.players[0].chorusCharge = finRaw.players[0].guardians.length;
  for (const g of finRaw.players[0].guardians) {
    g.lit = true;
    g.shattered = false;
  }
  let vicState = deepFreeze(sim.deserializeState(JSON.stringify(finRaw)));
  vicState = stepFrozen(vicState, {
    players: [{ moveX: 1, moveY: 0, strike: true, togglePause: false, restart: false }],
  });
  assert.equal(vicState.bossDefeated, true, '[semantic:victory] bossDefeated not set after killing boss');
  assert.equal(vicState.phase, 'victory', '[semantic:victory] phase did not transition to victory');
  assert.ok(
    vicState.simEvents.some((ev) => ev.type === 'victory'),
    '[semantic:victory] missing victory SimEvent',
  );
  roundTripAndAssertExact(vicState, 'victory_state');

  // 3. 2P Co-Op initialization, independent control & round-trip
  let coop = deepFreeze(sim.createInitialState(601006, { playerCount: 2, bandId: 'vanguard' }));
  assert.equal(coop.players.length, 2, '[semantic:2p] expected 2 players');
  assert.notEqual(coop.players[0].hero.x, coop.players[1].hero.x, '[semantic:2p] P0 and P1 spawned overlapping');
  const p0x0 = coop.players[0].hero.x;
  const p1x0 = coop.players[1].hero.x;
  for (let i = 0; i < 20; i += 1) {
    coop = stepFrozen(coop, {
      players: [
        { moveX: -1, moveY: 0, strike: i === 10, togglePause: false, restart: false },
        { moveX: 1, moveY: 0, strike: i === 15, togglePause: false, restart: false },
      ],
    });
  }
  assert.ok(coop.players[0].hero.x < p0x0, '[semantic:2p] P0 failed to move left');
  assert.ok(coop.players[1].hero.x > p1x0, '[semantic:2p] P1 failed to move right');
  roundTripAndAssertExact(coop, '2p_coop_state');
}

function makeSaveFuzzRng(seed) {
  let s = (seed | 0) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertNoNegZeroDeep(value, label) {
  if (typeof value === 'number') {
    assert.ok(!Object.is(value, -0), `${label}: found -0`);
    assert.ok(Number.isFinite(value), `${label}: found non-finite number ${String(value)}`);
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoNegZeroDeep(value[i], `${label}[${i}]`);
    }
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      assertNoNegZeroDeep(v, `${label}.${k}`);
    }
  }
}

function assertValidSaveEnvelope(env, label) {
  assert.ok(env !== null && typeof env === 'object' && !Array.isArray(env), `${label}: expected object`);
  assert.equal(env.save_version, sim.SAVE_VERSION, `${label}: save_version mismatch`);
  assert.ok(
    typeof env.local_profile_id === 'string' && env.local_profile_id.trim().length > 0,
    `${label}: empty local_profile_id`,
  );
  assert.ok(
    typeof env.metaCurrency === 'number' && Number.isFinite(env.metaCurrency) && env.metaCurrency >= 0 && Math.floor(env.metaCurrency) === env.metaCurrency,
    `${label}: invalid metaCurrency ${String(env.metaCurrency)}`,
  );
  assert.ok(
    typeof env.highestTier === 'number' && Number.isFinite(env.highestTier) && env.highestTier >= 0 && Math.floor(env.highestTier) === env.highestTier,
    `${label}: invalid highestTier ${String(env.highestTier)}`,
  );
  assert.ok(Array.isArray(env.unlocks), `${label}: unlocks not array`);
  const seenUnlocks = new Set();
  for (const item of env.unlocks) {
    assert.ok(typeof item === 'string' && item.length > 0 && item === item.trim(), `${label}: bad unlock entry`);
    assert.ok(!seenUnlocks.has(item), `${label}: duplicate unlock '${item}'`);
    seenUnlocks.add(item);
  }
  assert.ok(env.stats !== null && typeof env.stats === 'object', `${label}: missing stats`);
  for (const intKey of ['runsPlayed', 'runsWon', 'totalDefeated', 'totalHeavyInterrupts', 'totalGildFused']) {
    const v = env.stats[intKey];
    assert.ok(
      typeof v === 'number' && Number.isFinite(v) && v >= 0 && Math.floor(v) === v,
      `${label}: invalid stats.${intKey} = ${String(v)}`,
    );
  }
  assert.ok(
    typeof env.stats.bestSurvivalSec === 'number' && Number.isFinite(env.stats.bestSurvivalSec) && env.stats.bestSurvivalSec >= 0,
    `${label}: invalid stats.bestSurvivalSec = ${String(env.stats.bestSurvivalSec)}`,
  );
  assert.ok(
    typeof env.stats.highestLevel === 'number' && Number.isFinite(env.stats.highestLevel) && env.stats.highestLevel >= 1 && Math.floor(env.stats.highestLevel) === env.stats.highestLevel,
    `${label}: invalid stats.highestLevel = ${String(env.stats.highestLevel)}`,
  );
  assert.ok(env.settings !== null && typeof env.settings === 'object', `${label}: missing settings`);
  assert.equal(typeof env.settings.muted, 'boolean', `${label}: settings.muted not boolean`);
  assert.ok(
    typeof env.settings.masterVolume === 'number' && Number.isFinite(env.settings.masterVolume) && env.settings.masterVolume >= 0 && env.settings.masterVolume <= 1,
    `${label}: invalid settings.masterVolume = ${String(env.settings.masterVolume)}`,
  );
  assertNoNegZeroDeep(env, label);
}

function verifySaveEnvelope() {
  const def = sim.createDefaultSave(20270101);
  assertValidSaveEnvelope(def, '[semantic:save] default');
  assert.ok(def.local_profile_id.startsWith('profile-'));
  assert.ok(def.unlocks.includes('band:vanguard') && def.unlocks.includes('band:bastion'));

  // Seed determinism
  assert.deepStrictEqual(
    sim.createDefaultSave(123),
    sim.createDefaultSave(123),
    '[semantic:save:fuzz] createDefaultSave(123) not deterministic',
  );
  assert.notDeepStrictEqual(
    sim.createDefaultSave(123),
    sim.createDefaultSave(124),
    '[semantic:save:fuzz] createDefaultSave ignored seed',
  );

  const migrated = sim.migrateSave({
    profileId: 'legacy-artisan',
    currency: 120,
    bestTier: 4,
    muted: true,
    volume: 0.45,
    unlocks: ['band:vanguard', 'band:bastion', 'band:vanguard', '  ', 123],
    stats: { runsPlayed: 9, runsWon: 3, bestSurvivalSec: 184.5, highestLevel: 6 },
  });
  assertValidSaveEnvelope(migrated, '[semantic:save] migrated_legacy');
  assert.equal(migrated.local_profile_id, 'legacy-artisan');
  assert.equal(migrated.metaCurrency, 120);
  assert.equal(migrated.highestTier, 4);
  assert.deepStrictEqual(migrated.unlocks, ['band:vanguard', 'band:bastion']);
  assert.equal(migrated.settings.muted, true);
  assert.equal(migrated.settings.masterVolume, 0.45);
  assert.equal(migrated.stats.runsWon, 3);
  assert.equal(migrated.stats.highestLevel, 6);

  const exported = sim.exportSaveJson(migrated);
  const imported = sim.importSaveJson(exported);
  assert.deepStrictEqual(imported, migrated, '[semantic:save] export/import SaveEnvelope round-trip mismatch');

  const badTry = sim.tryImportSaveJson('{not-valid-json');
  assert.equal(badTry.ok, false, '[semantic:save] tryImportSaveJson did not reject corrupt JSON');
  assertValidSaveEnvelope(badTry.save, '[semantic:save] corrupt_fallback');
  assert.throws(() => sim.importSaveJson('{not-valid-json'), '[semantic:save:fuzz] importSaveJson did not throw on corrupt JSON');

  // Non-object & corrupt scalar inputs (must never throw & must stay valid)
  const scalarInputs = [null, undefined, true, false, 0, -0, 42, -1, NaN, Infinity, -Infinity, '', 'hello', [], [1, 2, 3]];
  for (let i = 0; i < scalarInputs.length; i += 1) {
    const out = sim.migrateSave(scalarInputs[i]);
    assertValidSaveEnvelope(out, `[semantic:save:fuzz] scalar[${i}]`);
    const twice = sim.migrateSave(out);
    assert.deepStrictEqual(twice, out, `[semantic:save:idempotence] scalar[${i}] migrateSave not idempotent`);
  }

  // Numeric boundaries & masterVolume edge cases
  const zeroVol = sim.migrateSave({ settings: { masterVolume: 0, muted: false } });
  assert.equal(zeroVol.settings.masterVolume, 0, '[semantic:save:fuzz] masterVolume 0 wrongly replaced by fallback');
  assert.equal(sim.migrateSave({ settings: { masterVolume: -0.5 } }).settings.masterVolume, 0);
  assert.equal(sim.migrateSave({ settings: { masterVolume: 1.5 } }).settings.masterVolume, 1);
  assert.equal(sim.migrateSave({ metaCurrency: -5 }).metaCurrency, 0);
  assert.equal(sim.migrateSave({ metaCurrency: 3.9 }).metaCurrency, 3);
  assert.equal(sim.migrateSave({ metaCurrency: -0 }).metaCurrency, 0);
  assert.ok(!Object.is(sim.migrateSave({ metaCurrency: -0 }).metaCurrency, -0));

  const numericBoundaries = [
    NaN, Infinity, -Infinity, -0, -5, 0, 3.9, 1e12, Number.MAX_SAFE_INTEGER + 100, 1e308, '99', true, null, {},
  ];
  for (let i = 0; i < numericBoundaries.length; i += 1) {
    const v = numericBoundaries[i];
    const candidate = {
      profileId: '   ',
      metaCurrency: v,
      highestTier: v,
      unlocks: i % 2 === 0 ? 'band:vanguard' : ['band:vanguard', '  band:vanguard  ', '', 123, null],
      stats: i % 3 === 0 ? [] : i % 3 === 1 ? 'bad' : {
        runsPlayed: v, runsWon: v, totalDefeated: v, totalHeavyInterrupts: v,
        totalGildFused: v, bestSurvivalSec: v, highestLevel: v,
      },
      settings: i % 3 === 0 ? [] : i % 3 === 1 ? 42 : { muted: v, masterVolume: v },
    };
    const once = sim.migrateSave(candidate);
    assertValidSaveEnvelope(once, `[semantic:save:fuzz] boundary[${i}]`);
    const twice = sim.migrateSave(once);
    assert.deepStrictEqual(twice, once, `[semantic:save:idempotence] boundary[${i}] migrateSave not idempotent`);
    const rt = sim.importSaveJson(sim.exportSaveJson(once));
    assert.deepStrictEqual(rt, once, `[semantic:save:fuzz] boundary[${i}] JSON round-trip mismatch`);
  }

  // Prototype pollution JSON resilience
  const hostilePayloads = [
    '{"__proto__":{"polluted":"yes"},"metaCurrency":7}',
    '{"constructor":{"prototype":{"polluted":"yes"}},"highestTier":2}',
    '{"toString":123,"valueOf":null,"settings":{"__proto__":{"polluted":"yes"},"masterVolume":0.3}}',
  ];
  for (let i = 0; i < hostilePayloads.length; i += 1) {
    const res = sim.tryImportSaveJson(hostilePayloads[i]);
    assert.equal(res.ok, true, `[semantic:save:fuzz] hostile[${i}] failed JSON parse unexpectedly`);
    assertValidSaveEnvelope(res.save, `[semantic:save:fuzz] hostile[${i}]`);
    assert.equal(({}).polluted, undefined, `[semantic:save:fuzz] Object.prototype polluted by hostile[${i}]`);
  }

  // 200 seeded pseudo-random mutated SaveEnvelopes (idempotence + JSON round-trip)
  const rng = makeSaveFuzzRng(0x5a7e2027);
  const poolValues = () => {
    const r = rng();
    if (r < 0.12) return null;
    if (r < 0.24) return undefined;
    if (r < 0.36) return NaN;
    if (r < 0.44) return r < 0.4 ? Infinity : -Infinity;
    if (r < 0.54) return (rng() - 0.5) * 1e6;
    if (r < 0.64) return Math.floor(rng() * 50) - 10;
    if (r < 0.72) return rng() < 0.5 ? -0 : 0;
    if (r < 0.82) return rng() < 0.5 ? '  band:x  ' : '';
    if (r < 0.91) return rng() < 0.5;
    return rng() < 0.5 ? [] : { junk: 1 };
  };
  for (let i = 0; i < 200; i += 1) {
    const raw = {
      save_version: rng() < 0.2 ? 99 : poolValues(),
      local_profile_id: rng() < 0.5 ? poolValues() : `fuzz-${i}`,
      profileId: poolValues(),
      metaCurrency: poolValues(),
      currency: poolValues(),
      highestTier: poolValues(),
      bestTier: poolValues(),
      unlocks: rng() < 0.6 ? [poolValues(), 'band:vanguard', '  band:bastion ', 'band:vanguard'] : poolValues(),
      stats: rng() < 0.75 ? {
        runsPlayed: poolValues(),
        runsWon: poolValues(),
        totalDefeated: poolValues(),
        totalHeavyInterrupts: poolValues(),
        totalGildFused: poolValues(),
        bestSurvivalSec: poolValues(),
        highestLevel: poolValues(),
      } : poolValues(),
      settings: rng() < 0.75 ? { muted: poolValues(), masterVolume: poolValues() } : poolValues(),
      muted: poolValues(),
      volume: poolValues(),
    };
    const once = sim.migrateSave(raw, 1000 + i);
    assertValidSaveEnvelope(once, `[semantic:save:fuzz] rand[${i}]`);
    const twice = sim.migrateSave(once, 9999 + i);
    assert.deepStrictEqual(twice, once, `[semantic:save:idempotence] rand[${i}] migrateSave not idempotent`);
    const roundTripped = sim.importSaveJson(sim.exportSaveJson(once), 8888 + i);
    assert.deepStrictEqual(roundTripped, once, `[semantic:save:fuzz] rand[${i}] JSON round-trip mismatch`);
  }
}

function verifyFuzzAndDeserializationRejections() {
  const fuzzFrames = [
    { players: [{ moveX: NaN, moveY: Infinity, strike: true, togglePause: false, restart: false }] },
    {
      players: [
        {
          moveX: -Infinity,
          moveY: -0,
          strike: false,
          togglePause: false,
          restart: false,
          draftCmd: { type: 'kiln_sell_guardian', source: 'invalid', index: NaN },
        },
      ],
    },
    { players: [] },
    undefined,
  ];
  let fuzzState = deepFreeze(sim.createInitialState(NaN));
  for (const frame of fuzzFrames) {
    fuzzState = stepFrozen(fuzzState, frame);
    const h = sim.computeStateHash(fuzzState);
    assert.match(h, /^[0-9a-f]{8}$/, '[fuzz] expected 8-char hex hash after fuzz frame');
  }

  const validJson = sim.serializeState(fuzzState);
  assert.throws(() => sim.deserializeState('{bad-json'));

  const badProto = JSON.parse(validJson);
  badProto.protocolHash = 'ffffffff';
  assert.throws(() => sim.deserializeState(JSON.stringify(badProto)));

  const badTick = JSON.parse(validJson);
  badTick.tick = null;
  assert.throws(() => sim.deserializeState(JSON.stringify(badTick)));

  const badHero = JSON.parse(validJson);
  badHero.players[0].hero.x = 'not-a-number';
  assert.throws(() => sim.deserializeState(JSON.stringify(badHero)));

  const emptyPlayers = JSON.parse(validJson);
  emptyPlayers.players = [];
  assert.throws(() => sim.deserializeState(JSON.stringify(emptyPlayers)));
}

// Run all semantic invariant suites first!
verifyTitleAndStartRun();
verifyLevelUpAndShardReroll();
verifyKilnCommandsAndLifecycle();
verifyBossLossVictoryAndCoop();
verifySaveEnvelope();
verifyFuzzAndDeserializationRejections();
console.log('[verify:protocol] Semantic command & lifecycle suite PASSED (all DraftCommands, 2P co-op, SaveEnvelope, fuzz).');

// =============================================================================
// 2. Golden Protocol-Lock Verification (or --update-lock generation)
// =============================================================================

const generatedTraces = [];
for (const spec of GOLDEN_TRACE_SPECS) {
  const inputs = buildGoldenInputs(spec.ticks, spec.options.playerCount ?? 1);
  const replay = sim.createReplayLog(spec.seed, inputs, spec.checkpointInterval, spec.options);

  // Verify runReplay & deep-freeze + mid-run exact round-trip continuity
  const res = sim.runReplay(replay);
  assert.equal(res.ok, true, `[${spec.name}] runReplay failed: ${res.error}`);
  assert.equal(res.finalHash, replay.finalHash, `[${spec.name}] runReplay finalHash mismatch`);
  assert.equal(res.checkpointMismatches.length, 0, `[${spec.name}] checkpoint mismatches present`);

  let state = deepFreeze(sim.createInitialState(spec.seed, spec.options));
  const midTick = Math.max(1, Math.floor(inputs.length / 2));
  let restored = null;
  for (let i = 0; i < inputs.length; i += 1) {
    const frame = inputs[i];
    state = stepFrozen(state, frame);
    if (i + 1 === midTick) {
      restored = deepFreeze(roundTripAndAssertExact(state, `${spec.name}@tick${midTick}`));
    } else if (restored !== null) {
      restored = stepFrozen(restored, frame);
      assert.equal(
        sim.computeStateHash(restored),
        sim.computeStateHash(state),
        `[${spec.name}] post-deserialize drift at tick ${i + 1}`,
      );
    }
  }
  assert.equal(sim.computeStateHash(state), replay.finalHash, `[${spec.name}] deep-frozen hash mismatch`);

  // Negative checks: tampered protocolHash, checkpoint, and finalHash must be rejected
  assert.equal(
    sim.runReplay({ ...replay, protocolHash: '00000000' }).ok,
    false,
    `[${spec.name}] accepted wrong protocolHash`,
  );
  assert.equal(
    sim.runReplay({
      ...replay,
      checkpoints: replay.checkpoints.map((cp, idx) => (idx === 0 ? { ...cp, stateHash: 'deadbeef' } : cp)),
    }).ok,
    false,
    `[${spec.name}] accepted tampered checkpoint`,
  );
  assert.equal(
    sim.runReplay({ ...replay, finalHash: 'badc0ffe' }).ok,
    false,
    `[${spec.name}] accepted tampered finalHash`,
  );

  generatedTraces.push({
    name: spec.name,
    seed: spec.seed,
    ticks: spec.ticks,
    checkpointInterval: spec.checkpointInterval,
    options: spec.options,
    checkpoints: replay.checkpoints,
    finalHash: replay.finalHash,
  });
}

if (updateLock) {
  const lockDoc = {
    schema_version: 2,
    protocolVersion: sim.SIM_PROTOCOL_VERSION,
    protocolHash: sim.SIM_PROTOCOL_HASH,
    inputProfile: 'rational_periodic_v1',
    traces: generatedTraces,
  };
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(lockPath, `${JSON.stringify(lockDoc, null, 2)}\n`, 'utf8');
  console.log(
    `[verify:protocol] Updated ${path.relative(process.cwd(), lockPath)} — v${lockDoc.protocolVersion}/${lockDoc.protocolHash} (${generatedTraces.length} golden traces, ${Buffer.byteLength(JSON.stringify(lockDoc, null, 2))} bytes).`,
  );
  process.exit(0);
}

if (!fs.existsSync(lockPath)) {
  console.error(`[verify:protocol] Missing protocol lock file: ${lockPath}`);
  process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));

if (lock.schema_version !== 2) {
  console.error(`[verify:protocol] Unsupported protocol-lock schema_version: ${String(lock.schema_version)} (expected 2).`);
  process.exit(1);
}

if (lock.inputProfile !== 'rational_periodic_v1') {
  console.error(
    `[verify:protocol] Unsupported inputProfile '${String(lock.inputProfile)}' (expected 'rational_periodic_v1').`,
  );
  process.exit(1);
}

if (lock.protocolVersion !== sim.SIM_PROTOCOL_VERSION) {
  console.error(
    `[verify:protocol] Protocol version/hash binding mismatch! Lock expects v${lock.protocolVersion}, candidate reports v${sim.SIM_PROTOCOL_VERSION}.`,
  );
  process.exit(1);
}

if (lock.protocolHash !== sim.SIM_PROTOCOL_HASH) {
  console.error(
    `[verify:protocol] Protocol hash changed! Lock expects ${lock.protocolHash}, candidate reports ${sim.SIM_PROTOCOL_HASH}. ` +
      'Run `node game/checks/verify-replay-vault.mjs game/packages/sim-core/dist game/packages/sim-core/protocol-lock.json --update-lock` after intentional balance or protocol changes.',
  );
  process.exit(1);
}

if (!Array.isArray(lock.traces) || lock.traces.length === 0) {
  console.error('[verify:protocol] Protocol lock contains zero golden traces.');
  process.exit(1);
}

const MIN_GOLDEN_TICKS = 420;
const lockByName = new Map();
for (const trace of lock.traces) {
  if (!trace || typeof trace.name !== 'string' || trace.name.length === 0) {
    console.error('[verify:protocol] Protocol lock contains an unnamed trace entry.');
    process.exit(1);
  }
  if (lockByName.has(trace.name)) {
    console.error(`[verify:protocol] Duplicate golden trace '${trace.name}' in protocol-lock.json.`);
    process.exit(1);
  }
  lockByName.set(trace.name, trace);
}

// Enforce ALL 5 required golden trace IDs, minimum tick lengths (>= 420), seeds, intervals, and options
for (const spec of GOLDEN_TRACE_SPECS) {
  const expected = lockByName.get(spec.name);
  if (!expected) {
    console.error(
      `[verify:protocol] Missing required golden trace '${spec.name}' in protocol-lock.json ` +
        `(required: ${GOLDEN_TRACE_SPECS.map((s) => s.name).join(', ')}).`,
    );
    process.exit(1);
  }
  const minTicks = Math.max(MIN_GOLDEN_TICKS, spec.ticks);
  if (!Number.isInteger(expected.ticks) || expected.ticks < minTicks) {
    console.error(
      `[verify:protocol] Required golden trace '${spec.name}' has invalid tick length ${String(expected.ticks)} (minimum ${minTicks}).`,
    );
    process.exit(1);
  }
  if (expected.seed !== spec.seed) {
    console.error(
      `[verify:protocol] Required golden trace '${spec.name}' seed mismatch: expected ${spec.seed}, got ${String(expected.seed)}.`,
    );
    process.exit(1);
  }
  if (expected.checkpointInterval !== spec.checkpointInterval) {
    console.error(
      `[verify:protocol] Required golden trace '${spec.name}' checkpointInterval mismatch: expected ${spec.checkpointInterval}, got ${String(expected.checkpointInterval)}.`,
    );
    process.exit(1);
  }
  assert.deepStrictEqual(
    expected.options,
    spec.options,
    `[verify:protocol] Required golden trace '${spec.name}' options tampered in protocol-lock.json`,
  );
}

const genByName = new Map(generatedTraces.map((t) => [t.name, t]));
for (const expected of lock.traces) {
  const { name } = expected;
  if (!Number.isInteger(expected.ticks) || expected.ticks < MIN_GOLDEN_TICKS) {
    throw new Error(
      `[verify:protocol] Trace '${name}' has invalid tick length ${String(expected.ticks)} (minimum ${MIN_GOLDEN_TICKS}).`,
    );
  }
  if (typeof expected.finalHash !== 'string' || !/^[0-9a-f]{8}$/.test(expected.finalHash)) {
    throw new Error(`[verify:protocol] Trace '${name}' is missing valid 8-hex finalHash.`);
  }
  if (!Array.isArray(expected.checkpoints) || expected.checkpoints.length === 0) {
    throw new Error(`[verify:protocol] Trace '${name}' is missing required checkpoints.`);
  }
  const precomputed = genByName.get(name);
  let actual =
    precomputed && precomputed.ticks === expected.ticks ? precomputed : null;
  if (!actual) {
    const inputs = buildGoldenInputs(expected.ticks, expected.options?.playerCount ?? 1);
    const replay = sim.createReplayLog(
      expected.seed,
      inputs,
      expected.checkpointInterval ?? 120,
      expected.options,
    );
    actual = { checkpoints: replay.checkpoints, finalHash: replay.finalHash };
  }
  assert.deepStrictEqual(
    actual.checkpoints,
    expected.checkpoints,
    `[verify:protocol] [${name}] checkpoint hash mismatch against protocol-lock.json`,
  );
  assert.equal(
    actual.finalHash,
    expected.finalHash,
    `[verify:protocol] [${name}] final hash mismatch: expected ${expected.finalHash}, got ${actual.finalHash}`,
  );
  console.log(`[verify:protocol] OK — ${name} (${expected.ticks} ticks, hash=${expected.finalHash})`);
}

console.log(
  `[verify:protocol] ALL ${lock.traces.length} golden traces (v${lock.protocolVersion}/${lock.protocolHash}) + semantic command suite + deep-freeze + fuzz checks PASSED.`,
);
