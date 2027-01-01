#!/usr/bin/env node
/**
 * Empirical v0.3 Economy Finding Sweep (`kiln_tier` vs. `surge_interest`).
 * Runs:
 *   1. Abstract draft/economy sim: 1,000 seeds x 2 modes x 4 archetypes = 8,000 runs.
 *   2. Full spatial sim-core sweep: 12 seeds x 2 modes x 4 archetypes = 96 runs.
 * Never collapses metrics into a single scalar score.
 */
import {
  ECONOMY_RULES,
  GUARDIAN_ORDER,
  computeKilnStipend,
  createInitialState,
  createRng,
  detCos,
  detHypot,
  detSin,
  nextRngFloat,
  stepSim,
} from '../packages/sim-core/dist/index.js';

const MODES = ['kiln_tier', 'surge_interest'];
const ARCHETYPES = ['greedy_saver', 'early_roller', 'crisis_roller', 'pivoter'];

function dealCards(rng, ownedPieces) {
  const pool = GUARDIAN_ORDER.filter((k) => (ownedPieces.get(k) ?? 0) < 3);
  const use = pool.length > 0 ? pool : [...GUARDIAN_ORDER];
  const out = [];
  for (let i = 0; i < 5; i += 1) {
    const idx = Math.floor(nextRngFloat(rng) * use.length) % use.length;
    out.push(use[idx]);
  }
  return out;
}

function runAbstractSweep(seeds = 1000) {
  const report = {};
  for (const mode of MODES) {
    report[mode] = {};
    for (const arch of ARCHETYPES) {
      let gildCount = 0;
      let totalGilds = 0;
      let shardsSpent = 0;
      let pivots = 0;
      let totalPieces = 0;
      let crisisCracks = 0;
      let endGold = 0;

      for (let s = 0; s < seeds; s += 1) {
        const rng = createRng(10000 + s * 31);
        let gold = ECONOMY_RULES.startingGold;
        let shards = 0;
        const owned = new Map([['lion', 1], ['crane', 1]]);
        let didPivot = false;

        // 4 Kiln stops mirroring tightened v0.3 wave pickups
        const waveGold = [2, 3, 4, 3];
        const waveShards = [0, 1, 1, 1];
        for (let tier = 0; tier < 4; tier += 1) {
          gold += waveGold[tier];
          shards += waveShards[tier];
          const stip = computeKilnStipend(mode, tier, gold);
          gold += stip.total;
          const simulatedCracks = arch === 'greedy_saver' && tier < 3 ? 2 : tier === 2 ? 2 : 1;
          if (simulatedCracks >= 2 && arch === 'greedy_saver') crisisCracks += 1;

          let cards = dealCards(rng, owned);
          const isFinal = tier === 3;
          const minReserve =
            arch === 'greedy_saver' && !isFinal ? 20
              : arch === 'crisis_roller' && simulatedCracks < 2 && !isFinal ? 10
                : 0;

          let guard = 0;
          while (guard < 10) {
            guard += 1;
            const pairIdx = cards.findIndex((k) => (owned.get(k) ?? 0) === 2);
            const matchIdx = cards.findIndex((k) => (owned.get(k) ?? 0) === 1);
            if (shards >= 1 && pairIdx < 0 && [...owned.values()].includes(2)) {
              // Surgical Shard reroll chasing 3/3 Gild-Fuse!
              shards -= 1;
              shardsSpent += 1;
              const targetCard = [...owned.entries()].find(([, v]) => v === 2)?.[0];
              if (targetCard && nextRngFloat(rng) < 0.25) cards[0] = targetCard;
            }

            if (gold < ECONOMY_RULES.pieceCost) break;
            if (gold - ECONOMY_RULES.pieceCost < minReserve && pairIdx < 0) break;

            if (pairIdx >= 0) {
              const k = cards[pairIdx];
              gold -= ECONOMY_RULES.pieceCost;
              owned.set(k, 3);
              cards = dealCards(rng, owned);
            } else if (matchIdx >= 0) {
              const k = cards[matchIdx];
              gold -= ECONOMY_RULES.pieceCost;
              owned.set(k, 2);
              cards = dealCards(rng, owned);
            } else if (owned.size < 4 && (arch !== 'greedy_saver' || isFinal || simulatedCracks >= 3)) {
              const k = cards[0];
              gold -= ECONOMY_RULES.pieceCost;
              owned.set(k, 1);
              cards = dealCards(rng, owned);
            } else if (arch === 'pivoter' && !didPivot && owned.size >= 4 && cards.some((k) => !owned.has(k))) {
              const k = cards.find((c) => !owned.has(c));
              const dropKey = [...owned.entries()].sort((a, b) => a[1] - b[1])[0][0];
              const refund = owned.get(dropKey) * ECONOMY_RULES.pieceCost;
              owned.delete(dropKey);
              owned.set(k, 1);
              gold = gold - ECONOMY_RULES.pieceCost + refund;
              didPivot = true;
              pivots += 1;
              cards = dealCards(rng, owned);
            } else if (gold >= ECONOMY_RULES.rollCost + ECONOMY_RULES.pieceCost && gold - ECONOMY_RULES.rollCost >= minReserve) {
              gold -= ECONOMY_RULES.rollCost;
              cards = dealCards(rng, owned);
            } else {
              break;
            }
          }
        }
        const gilds = [...owned.values()].filter((v) => v >= 3).length;
        if (gilds > 0) gildCount += 1;
        totalGilds += gilds;
        totalPieces += [...owned.values()].reduce((a, b) => a + b, 0);
        endGold += gold;
      }

      report[mode][arch] = {
        gildFuseRate: +(gildCount / seeds).toFixed(3),
        avgGilds: +(totalGilds / seeds).toFixed(2),
        avgPieces: +(totalPieces / seeds).toFixed(2),
        avgShardsSpent: +(shardsSpent / seeds).toFixed(2),
        pivotRate: +(pivots / seeds).toFixed(3),
        crisisExposure: +(crisisCracks / seeds).toFixed(2),
        avgEndGold: +(endGold / seeds).toFixed(1),
      };
    }
  }
  return report;
}

function chooseDraftCmd(state, arch) {
  if (state.phase === 'level_up' && state.pendingLevelUp) {
    const idx = state.pendingLevelUp.cards.findIndex((c) => c === 'kiln_ember' || c === 'resin_coat' || c === 'breaker_wedge');
    const pick = idx >= 0 ? idx : 0;
    const gIdx = state.guardians.findIndex((g) => g.payloads.length < g.maxPayloadSlots);
    return {
      type: 'level_pick',
      cardIndex: pick,
      target: gIdx >= 0 ? { kind: 'guardian', slotIndex: gIdx } : { kind: 'guardian', slotIndex: 0 },
    };
  }
  if (state.phase === 'kiln' && state.pendingKiln) {
    const cards = state.pendingKiln.cards;
    const isPreBoss = state.bossPreHeatTriggered || state.kilnTier >= 4;
    const reserve =
      arch === 'greedy_saver' && !isPreBoss ? 20
        : arch === 'crisis_roller' && state.hero.crackCount < 2 && !isPreBoss ? 10
          : 0;
    const pairIdx = cards.findIndex((k) => state.guardians.some((g) => g.kind === k && g.pieces === 2));
    const matchIdx = cards.findIndex((k) => state.guardians.some((g) => g.kind === k && g.pieces === 1));
    if (state.shards >= 1 && pairIdx < 0 && state.guardians.some((g) => g.pieces === 2)) {
      return { type: 'shard_reroll', cardIndex: 0 };
    }
    if (pairIdx >= 0 && state.gold >= ECONOMY_RULES.pieceCost) {
      return { type: 'kiln_buy', cardIndex: pairIdx };
    }
    if (matchIdx >= 0 && state.gold >= ECONOMY_RULES.pieceCost && state.gold - ECONOMY_RULES.pieceCost >= reserve) {
      return { type: 'kiln_buy', cardIndex: matchIdx };
    }
    if (state.guardians.length < 4 && state.gold >= ECONOMY_RULES.pieceCost && state.gold - ECONOMY_RULES.pieceCost >= reserve) {
      return { type: 'kiln_buy', cardIndex: 0 };
    }
    if (arch === 'pivoter' && state.totalPivots === 0 && state.guardians.length >= 4 && state.gold >= ECONOMY_RULES.pieceCost) {
      const unownedIdx = cards.findIndex((k) => !state.guardians.some((g) => g.kind === k));
      if (unownedIdx >= 0) return { type: 'kiln_buy', cardIndex: unownedIdx, replaceSlotIndex: 3 };
    }
    if (state.gold >= ECONOMY_RULES.rollCost + ECONOMY_RULES.pieceCost && state.gold - ECONOMY_RULES.rollCost >= reserve) {
      return { type: 'kiln_roll' };
    }
    return { type: 'kiln_close' };
  }
  return null;
}

function runSpatialSweep(seeds = 12) {
  const report = {};
  for (const mode of MODES) {
    report[mode] = {};
    for (const arch of ARCHETYPES) {
      let gildRuns = 0;
      let bossWins = 0;
      let totalCrisis = 0;
      let totalShardsSpent = 0;
      let totalPivots = 0;
      let totalCracks = 0;
      const survSecs = [];

      for (let s = 0; s < seeds; s += 1) {
        let state = createInitialState(5000 + s * 97, {
          bandId: s % 2 === 0 ? 'vanguard' : 'bastion',
          economyMode: mode,
          bossArrivalSec: 95, // snappy combat-to-boss sweep
        });
        let lastCracks = 0;
        let kilnSteps = 0;

        for (let t = 0; t < 60 * 180; t += 1) {
          if (state.phase === 'lost' || state.phase === 'victory') break;
          if (state.phase === 'level_up' || state.phase === 'kiln') {
            kilnSteps += 1;
            const cmd = kilnSteps > 12 && state.phase === 'kiln' ? { type: 'kiln_close' } : chooseDraftCmd(state, arch);
            state = stepSim(state, { players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: cmd }] });
            if (state.phase === 'running') kilnSteps = 0;
            continue;
          }
          // Skilled player steering: head to hot Kiln when ready, collect drops, kite hazards, strike full Chorus!
          let mx = 0;
          let my = 0;
          let interact = false;
          if (state.kilnHot && (state.hero.crackCount >= 1 || arch !== 'greedy_saver' || state.bossPreHeatTriggered)) {
            const k = state.kilns[0];
            const dx = k.x - state.hero.x;
            const dy = k.y - state.hero.y;
            const d = detHypot(dx, dy) || 1;
            mx = dx / d;
            my = dy / d;
            if (d < 56) interact = true;
          } else if (state.drops.length > 0 && t % 90 < 45) {
            const d0 = state.drops[0];
            const dx = d0.x - state.hero.x;
            const dy = d0.y - state.hero.y;
            const d = detHypot(dx, dy) || 1;
            mx = dx / d;
            my = dy / d;
          } else {
            mx = detCos(t * 0.032) * 0.9;
            my = detSin(t * 0.032) * 0.9;
          }
          // Hazard dodge override
          for (const hz of state.hazards) {
            const dx = state.hero.x - hz.x;
            const dy = state.hero.y - hz.y;
            const d = detHypot(dx, dy) || 1;
            if (d < hz.radius + 36) {
              mx = dx / d;
              my = dy / d;
            }
          }
          const standing = state.guardians.filter((g) => !g.shattered).length;
          const strike = standing >= 2 ? state.chorusLitCount >= standing : state.chorusLitCount >= 1;
          state = stepSim(state, { players: [{ moveX: mx, moveY: my, strike, togglePause: false, restart: false, interact }] });
          if (state.hero.crackCount > lastCracks) totalCracks += state.hero.crackCount - lastCracks;
          lastCracks = state.hero.crackCount;
        }
        if (state.totalGildFused > 0) gildRuns += 1;
        if (state.phase === 'victory') bossWins += 1;
        totalCrisis += state.totalCrisisKilns;
        totalShardsSpent += state.totalShardsSpent;
        totalPivots += state.totalPivots;
        survSecs.push(+(state.elapsedTicks / 60).toFixed(1));
      }
      survSecs.sort((a, b) => a - b);
      report[mode][arch] = {
        gildFuseRate: +(gildRuns / seeds).toFixed(3),
        bossKillRate: +(bossWins / seeds).toFixed(3),
        medianSurvivalSec: survSecs[Math.floor(survSecs.length / 2)],
        meanHeroCracksTaken: +(totalCracks / seeds).toFixed(2),
        avgCrisisKilns: +(totalCrisis / seeds).toFixed(2),
        avgShardsSpent: +(totalShardsSpent / seeds).toFixed(2),
        avgPivots: +(totalPivots / seeds).toFixed(2),
      };
    }
  }
  return report;
}

console.log('=== ABSTRACT DRAFT SWEEP (8,000 runs) ===');
console.log(JSON.stringify(runAbstractSweep(1000), null, 2));
console.log('\n=== SPATIAL SIM-CORE SWEEP (96 runs) ===');
console.log(JSON.stringify(runSpatialSweep(12), null, 2));
