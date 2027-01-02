import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/**
 * Multi-Tier Playable Bot Matrix & Balance Telemetry Gate (protected path).
 *
 * Runs 20 deterministic seeds against real `sim-core` ticks at default `bossArrivalSec`
 * across 5 honest policies with ZERO hardcoded outcome shortcuts:
 *   1. `afk_idle`        — BLOCKING: must lose 100% of seeds (proves active opening threat)
 *   2. `no_band_kiter`   — BLOCKING: must lose 100% of seeds (proves band is mandatory)
 *   3. `casual_novice`   — Diagnostic telemetry (basic kiting & naive picks)
 *   4. `skilled_synergy` — BLOCKING Positive Winnability Canary: must defeat Boss on >0% of seeds
 *   5. `random_drafter`  — Draft-Impact Swap diagnostic (identical micro to skilled_synergy, random draft)
 *
 * Usage:
 *   node game/checks/eval-bots.mjs [sim_dist_dir] [--seeds=20] [--json]
 */
const rawArgs = isMainThread ? process.argv.slice(2) : [];
const jsonFlag = rawArgs.includes('--json');
const soakFlag = rawArgs.includes('--soak');
const seedArg = rawArgs.find((a) => a.startsWith('--seeds='));
const soakSecArg = rawArgs.find((a) => a.startsWith('--soak-sec='));
const stressArg = rawArgs.find((a) => a.startsWith('--stress-counts='));
const positional = rawArgs.filter((a) => !a.startsWith('--'));
const simDistArg = isMainThread
  ? (positional[0] ?? 'game/packages/sim-core/dist')
  : workerData.simDistArg;

function parsePositiveInt(raw, fallback, minVal, label) {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) {
    throw new Error(`[eval-bots] Invalid ${label}: '${raw}' (expected integer >= ${minVal})`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < minVal) {
    throw new Error(`[eval-bots] Invalid ${label}: '${raw}' (expected integer >= ${minVal})`);
  }
  return parsed;
}

const SEED_COUNT = isMainThread
  ? parsePositiveInt(
      seedArg ? seedArg.split('=')[1] : undefined,
      soakFlag ? 4 : 20,
      soakFlag ? 1 : 4,
      '--seeds',
    )
  : workerData.seedCount;
const SOAK_SEC = isMainThread
  ? parsePositiveInt(soakSecArg ? soakSecArg.split('=')[1] : undefined, 720, 1, '--soak-sec')
  : 720;
const STRESS_COUNTS = isMainThread
  ? stressArg
    ? stressArg
        .split('=')[1]
        .split(',')
        .map((s) => parsePositiveInt(s.trim(), 0, 1, '--stress-counts'))
    : [500, 1000]
  : [];

const simEntry = pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href;
const sim = await import(simEntry);

const SEEDS = Array.from({ length: SEED_COUNT }, (_, i) => 710001 + i * 97);
const DEFAULT_BOSS_SEC = sim.ECONOMY_RULES?.defaultBossArrivalSec ?? 135;
// Max simulation cap per run: enough time to spawn Boss + full Boss battle (~95s)
const MAX_TICKS_ACTIVE = 60 * (DEFAULT_BOSS_SEC + 95);
const MAX_TICKS_AFK = 60 * 90;
const MAX_TICKS_NOBAND = Math.max(60 * 120, Math.round(DEFAULT_BOSS_SEC * 60 * 1.15));
// Realistic human-like reaction cadence (~150ms at 60Hz) instead of frame-perfect 60Hz micro
const HUMAN_REACTION_CADENCE_TICKS = 9;

const IDLE_PLAYER = {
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

function makeFrame(overrides = {}) {
  return { players: [{ ...IDLE_PLAYER, ...overrides }] };
}

function makeBotRng(seed) {
  let s = (seed | 0) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[idx];
}

function mean(values) {
  if (values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) sum += values[i];
  return sum / values.length;
}

function getStandingGuardians(player) {
  let count = 0;
  for (let i = 0; i < player.guardians.length; i += 1) {
    if (!player.guardians[i].shattered) count += 1;
  }
  return count;
}

function isChorusFull(state, player) {
  if (state.chorusMode === 'flat_cooldown') {
    return player.flatCooldownTicks === 0;
  }
  const standing = getStandingGuardians(player);
  return standing > 0 && player.chorusLitCount >= standing && player.hero.strikeCooldownTicks === 0;
}

/**
 * Shared smart spatial combat/kiting/interrupt micro used by BOTH `skilled_synergy`
 * and `random_drafter` (isolating drafting impact cleanly).
 * Updates heading & triggers on a realistic ~150ms (9-tick) human reaction cadence.
 */
function computeSkilledCombatInput(state, tickCounter, botMem) {
  const elapsedTicks = state.elapsedTicks ?? tickCounter;
  const ticksSinceDecision = elapsedTicks - botMem.lastDecisionTick;
  if (ticksSinceDecision >= 0 && ticksSinceDecision < HUMAN_REACTION_CADENCE_TICKS) {
    return makeFrame({
      moveX: botMem.heldMoveX,
      moveY: botMem.heldMoveY,
      strike: false,
      interact: false,
    });
  }
  botMem.lastDecisionTick = elapsedTicks;

  const p0 = state.players[0];
  const hero = p0.hero;
  const halfW = sim.SIM_ARENA_HALF_WIDTH ?? 520;
  const halfH = sim.SIM_ARENA_HALF_HEIGHT ?? 320;
  const pieceCost = sim.ECONOMY_RULES?.pieceCost ?? 6;
  const fullReady = isChorusFull(state, p0);

  let fx = 0;
  let fy = 0;
  let strike = false;
  let interact = false;

  // Track nearest threats, boss, and winding heavies/boss
  let boss = null;
  let windupThreat = null;
  let windupDist = Infinity;
  let enemiesInStrikeRange = 0;
  let veryCloseEnemy = false;

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (e.hp <= 0) continue;
    const dx = hero.x - e.x;
    const dy = hero.y - e.y;
    const dSq = dx * dx + dy * dy;

    if (e.role === 'boss') boss = e;
    const strikeThresh = 215 + e.radius;
    if (dSq <= strikeThresh * strikeThresh) enemiesInStrikeRange += 1;
    const closeThresh = 78 + e.radius;
    if (dSq <= closeThresh * closeThresh) veryCloseEnemy = true;

    const isWindupThreat = (e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup';
    const safeR =
      e.role === 'boss' ? 165 : e.role === 'heavy' ? 145 : e.role === 'thrower' ? 98 : 92;

    if (!isWindupThreat && dSq >= safeR * safeR) continue;

    const d = Math.sqrt(dSq) + 0.001;

    if (isWindupThreat) {
      if (d < windupDist) {
        windupDist = d;
        windupThreat = e;
      }
      // If we can't interrupt immediately, dodge perpendicular & away from slam cone!
      if (!fullReady || d > 285 + e.radius) {
        const sdx = e.targetX - e.x;
        const sdy = e.targetY - e.y;
        const slen = Math.sqrt(sdx * sdx + sdy * sdy) || 1;
        const sx = sdx / slen;
        const sy = sdy / slen;
        const slamRange = e.role === 'boss' ? 215 : 195;
        if (d < slamRange + 45) {
          const cross = sx * dy - sy * dx;
          const sideSign = cross >= 0 ? 1 : -1;
          fx += (-sy * sideSign * 2.2 + (dx / d) * 1.8) * 9.0;
          fy += (sx * sideSign * 2.2 + (dy / d) * 1.8) * 9.0;
        }
      }
    }

    if (d < safeR) {
      const urg = (safeR - d) / safeR;
      const mult = e.role === 'boss' ? 7.5 : e.role === 'heavy' ? 6.0 : 4.2;
      fx += (dx / d) * urg * urg * mult * 5.0;
      fy += (dy / d) * urg * urg * mult * 5.0;
    }
  }

  // 1. Hazard ring avoidance (highest survival priority)
  for (let i = 0; i < state.hazards.length; i += 1) {
    const hz = state.hazards[i];
    const dx = hero.x - hz.x;
    const dy = hero.y - hz.y;
    const dangerR = hz.radius + 44;
    const dSq = dx * dx + dy * dy;
    if (dSq < dangerR * dangerR) {
      const d = Math.sqrt(dSq) + 0.001;
      const urg = (dangerR - d) / dangerR;
      fx += (dx / d) * (8.0 + urg * 22.0);
      fy += (dy / d) * (8.0 + urg * 22.0);
    }
  }

  // 2. Arena boundary + pillar avoidance (never get pinned in corners)
  const marginX = halfW - 95;
  const marginY = halfH - 72;
  if (hero.x > marginX) fx -= ((hero.x - marginX) / 80) * 6.5;
  if (hero.x < -marginX) fx += ((-marginX - hero.x) / 80) * 6.5;
  if (hero.y > marginY) fy -= ((hero.y - marginY) / 65) * 6.5;
  if (hero.y < -marginY) fy += ((-marginY - hero.y) / 65) * 6.5;

  for (let i = 0; i < state.pillars.length; i += 1) {
    const pil = state.pillars[i];
    const dx = hero.x - pil.x;
    const dy = hero.y - pil.y;
    const pilSafe = pil.radius + hero.radius + 26;
    const dSq = dx * dx + dy * dy;
    if (dSq < pilSafe * pilSafe) {
      const d = Math.sqrt(dSq) + 0.001;
      const push = (pilSafe - d) / pilSafe;
      fx += (dx / d) * push * 5.0;
      fy += (dy / d) * push * 5.0;
    }
  }

  // 3. Hot Kiln objective (ring for upgrades, repairs, & boss prep!)
  const standing = getStandingGuardians(p0);
  const shatteredAny = standing < p0.guardians.length;
  const wantKiln =
    state.kilnHot &&
    (hero.crackCount >= 2 ||
      shatteredAny ||
      p0.gold >= pieceCost ||
      state.kilnTier < 3 ||
      state.bossPreHeatTriggered ||
      state.bossSpawned);

  if (wantKiln && state.kilns.length > 0) {
    let bestK = state.kilns[0];
    let bestScore = Infinity;
    for (let i = 0; i < state.kilns.length; i += 1) {
      const k = state.kilns[i];
      const dist = Math.hypot(k.x - hero.x, k.y - hero.y);
      let threatPenalty = 0;
      for (let j = 0; j < state.hazards.length; j += 1) {
        const hdx = state.hazards[j].x - k.x;
        const hdy = state.hazards[j].y - k.y;
        if (hdx * hdx + hdy * hdy < 95 * 95) {
          threatPenalty += 220;
        }
      }
      if (dist + threatPenalty < bestScore) {
        bestScore = dist + threatPenalty;
        bestK = k;
      }
    }
    const dx = bestK.x - hero.x;
    const dy = bestK.y - hero.y;
    const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
    if (d <= (sim.COMBAT_CONSTANTS?.kilnInteractRadius ?? 64)) {
      interact = true;
    } else {
      fx += (dx / d) * 3.8;
      fy += (dy / d) * 3.8;
    }
  } else if (windupThreat && fullReady && windupDist <= 340) {
    if (windupDist > 265 + windupThreat.radius) {
      const dx = windupThreat.x - hero.x;
      const dy = windupThreat.y - hero.y;
      fx += (dx / windupDist) * 4.0;
      fy += (dy / windupDist) * 4.0;
    }
  } else {
    // 4. Opportunistic drop collection (shards > xp > gold)
    let bestDrop = null;
    let bestDropScore = -Infinity;
    for (let i = 0; i < state.drops.length; i += 1) {
      const dr = state.drops[i];
      const ddx = dr.x - hero.x;
      const ddy = dr.y - hero.y;
      const dSq = ddx * ddx + ddy * ddy;
      if (dSq > 310 * 310) continue;
      let unsafe = false;
      for (let j = 0; j < state.hazards.length; j += 1) {
        const hdx = dr.x - state.hazards[j].x;
        const hdy = dr.y - state.hazards[j].y;
        const hr = state.hazards[j].radius + 25;
        if (hdx * hdx + hdy * hdy < hr * hr) {
          unsafe = true;
          break;
        }
      }
      if (unsafe) continue;
      const dist = Math.sqrt(dSq);
      const val = dr.kind === 'shard' ? 140 : dr.kind === 'xp' ? 85 * dr.amount : 70 * dr.amount;
      const score = val / (dist + 40);
      if (score > bestDropScore) {
        bestDropScore = score;
        bestDrop = dr;
      }
    }

    if (bestDrop && (!boss || hero.crackCount <= 2)) {
      const dx = bestDrop.x - hero.x;
      const dy = bestDrop.y - hero.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      fx += (dx / d) * 2.5;
      fy += (dy / d) * 2.5;
    } else if (boss) {
      const dx = boss.x - hero.x;
      const dy = boss.y - hero.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      const idealR = fullReady ? 150 : 195;
      const radial = (d - idealR) / 90;
      const dir = (elapsedTicks >> 8) % 2 === 0 ? 1 : -1;
      fx += (dx / d) * radial * 2.2 + (-dy / d) * dir * 1.9;
      fy += (dy / d) * radial * 2.2 + (dx / d) * dir * 1.9;
    } else {
      const ang = elapsedTicks * 0.022;
      const tx = sim.detCos(ang) * 255;
      const ty = sim.detSin(ang) * 145;
      const dx = tx - hero.x;
      const dy = ty - hero.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
      fx += (dx / d) * 1.8;
      fy += (dy / d) * 1.8;
    }
  }

  // 5. Chorus Strike timing
  if (fullReady) {
    if (botMem.fullReadySinceTick < 0) botMem.fullReadySinceTick = elapsedTicks;
    const readyElapsed = elapsedTicks - botMem.fullReadySinceTick;
    const canInterrupt =
      windupThreat !== null && windupDist <= (sim.COMBAT_CONSTANTS?.heavyInterruptRange ?? 290) + windupThreat.radius;
    const bossInRange =
      boss !== null && (boss.x - hero.x) ** 2 + (boss.y - hero.y) ** 2 <= 235 * 235;
    const packReady = enemiesInStrikeRange >= 2 || veryCloseEnemy;
    if (canInterrupt || bossInRange || packReady || readyElapsed >= 28) {
      strike = true;
      botMem.fullReadySinceTick = -1;
    }
  } else {
    botMem.fullReadySinceTick = -1;
    if (veryCloseEnemy && hero.crackCount >= 3 && p0.hero.strikeCooldownTicks === 0 && p0.chorusLitCount > 0) {
      strike = true;
    }
  }

  const len = Math.sqrt(fx * fx + fy * fy) || 1;
  const moveX = fx / len;
  const moveY = fy / len;
  botMem.heldMoveX = moveX;
  botMem.heldMoveY = moveY;
  return makeFrame({ moveX, moveY, strike, interact });
}

/**
 * Synergistic Level-Up drafting policy for `skilled_synergy`.
 */
function pickSkilledLevelUpCmd(state) {
  const p0 = state.players[0];
  const tray = p0.pendingLevelUp;
  if (!tray) return null;

  const ownedPayloads = new Set();
  for (const pid of p0.hero.payloads) ownedPayloads.add(pid);
  for (const g of p0.guardians) {
    for (const pid of g.payloads) ownedPayloads.add(pid);
  }

  const hasResin = ownedPayloads.has('resin_coat');
  const hasEmber = ownedPayloads.has('kiln_ember');
  const hasTide = ownedPayloads.has('tide_surge');

  let bestScore = -Infinity;
  let bestCmd = { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } };

  for (let ci = 0; ci < tray.cards.length; ci += 1) {
    const pid = tray.cards[ci];
    // Evaluate every guardian target + hero target
    const targets = [];
    for (let gi = 0; gi < p0.guardians.length; gi += 1) {
      targets.push({ kind: 'guardian', slotIndex: gi, entity: p0.guardians[gi] });
    }
    targets.push({ kind: 'hero', entity: p0.hero });

    for (const t of targets) {
      let score = 10;
      const isGuardian = t.kind === 'guardian';
      const maxSlots = isGuardian ? t.entity.maxPayloadSlots : 1;
      const curPayloads = t.entity.payloads;
      const hasOpenSlot = curPayloads.length < maxSlots;

      // Strongly prefer filling empty slots before overwriting existing payloads
      score += hasOpenSlot ? 40 : -15;
      if (isGuardian && t.entity.gilded) score += 16;
      if (isGuardian && t.entity.pieces >= 2) score += 8;

      // Elemental synergy scoring (Flash-Kiln, Steam, Brittle)
      if (pid === 'kiln_ember') {
        score += hasResin ? 45 : hasTide ? 34 : 20;
        if (isGuardian && t.slotIndex >= 1) score += 6; // detonator later in line
      } else if (pid === 'resin_coat') {
        score += hasEmber ? 45 : hasTide ? 30 : 22;
        if (isGuardian && t.slotIndex === 0) score += 8; // primer early in line
      } else if (pid === 'tide_surge') {
        score += hasEmber ? 36 : hasResin ? 32 : 16;
      } else if (pid === 'breaker_wedge') {
        score += 34; // huge value vs Heavies & Boss!
        if (isGuardian && (t.entity.kind === 'boar' || t.entity.kind === 'lion' || t.entity.kind === 'crane')) {
          score += 10;
        }
      } else if (pid === 'tempo_spark') {
        score += 30;
        if (!isGuardian) score += 10; // great on Hero
      } else if (pid === 'twin_arc') {
        score += 29;
        if (isGuardian && (t.entity.kind === 'lion' || t.entity.kind === 'crane' || t.entity.kind === 'owl')) {
          score += 8;
        }
      } else if (pid === 'crescendo_echo') {
        score += isGuardian && t.slotIndex >= 1 ? 28 : 22;
      } else if (pid === 'seeded_burst') {
        score += isGuardian && t.slotIndex === 0 ? 27 : 18;
      }

      // Avoid mounting the exact same elemental primer twice on a 1-slot target unless stacking 2-slot
      if (!hasOpenSlot && curPayloads[0] === pid) {
        score -= 30;
      }

      if (score > bestScore) {
        bestScore = score;
        bestCmd = {
          type: 'level_pick',
          cardIndex: ci,
          target: isGuardian ? { kind: 'guardian', slotIndex: t.slotIndex } : { kind: 'hero' },
          ...(hasOpenSlot ? {} : { replacePayloadIndex: 0 }),
        };
      }
    }
  }

  // If shards available and best card is underwhelming, reroll the worst slot once
  if (p0.shards > 0 && bestScore < 68) {
    return { type: 'shard_reroll', cardIndex: 4 };
  }
  return bestCmd;
}

/**
 * Synergistic Hot Kiln shopping/fusing/locking policy for `skilled_synergy`.
 */
function pickSkilledKilnCmd(state, botMem) {
  const p0 = state.players[0];
  const tray = p0.pendingKiln;
  if (!tray) return { type: 'kiln_close' };

  const ownedByKind = new Map();
  for (let i = 0; i < p0.guardians.length; i += 1) {
    ownedByKind.set(p0.guardians[i].kind, p0.guardians[i]);
  }

  // 1. Score all unsold cards
  let bestBuyIdx = -1;
  let bestBuyScore = -Infinity;
  let wantLockCard = false;

  for (let i = 0; i < tray.cards.length; i += 1) {
    const c = tray.cards[i];
    if (c.sold) continue;
    const owned = ownedByKind.get(c.kind);
    if (owned && owned.pieces >= 3) continue;

    let score = 0;
    if (owned) {
      const nextPieces = Math.min(3, owned.pieces + c.pieces);
      if (nextPieces === 3) {
        // Gild-Fuse is MASSIVE power spike!
        score = 130 + (c.pieces === 2 ? 25 : 0);
      } else {
        // Piece 1 -> Piece 2 unlocks 2nd payload slot + +1 maxCracks
        score = 88;
      }
    } else if (p0.guardians.length < sim.ECONOMY_RULES.maxActiveBandSize) {
      // Fill active band up to 4 (preferring Forged 2-Piece Bundles & frontline/cleave/support)
      score = c.pieces === 2 ? 96 : 64;
      if (c.kind === 'boar' || c.kind === 'lion' || c.kind === 'crane') score += 12;
      if (c.kind === 'tortoise') score += 9;
    } else {
      // Band full: only consider Forged 2-Piece Bundle pivot if we have a 1-piece non-gilded guardian
      continue;
    }

    if (p0.gold >= c.cost) {
      if (score > bestBuyScore) {
        bestBuyScore = score;
        bestBuyIdx = i;
      }
    } else if (score >= 85) {
      wantLockCard = true;
    }
  }

  if (bestBuyIdx >= 0) {
    return { type: 'kiln_buy', cardIndex: bestBuyIdx };
  }

  // 2. If we have gold and haven't rolled too many times this visit, hunt Gild-Fuses / band fills!
  const pieceCost = sim.ECONOMY_RULES?.pieceCost ?? 6;
  const rollsThisVisit = botMem.kilnRollsThisVisit || 0;
  const maxRolls = tray.tier >= 3 ? 4 : 2;
  const reserveAfterRoll = pieceCost;
  if (
    rollsThisVisit < maxRolls &&
    !wantLockCard &&
    p0.gold >= tray.rollCost + reserveAfterRoll
  ) {
    botMem.kilnRollsThisVisit = rollsThisVisit + 1;
    return { type: 'kiln_roll' };
  }

  // 3. Use shard reroll if we have shards and an unwanted slot
  if (p0.shards > 0 && !wantLockCard && p0.gold >= pieceCost) {
    const unsoldIdx = tray.cards.findIndex((c) => !c.sold && !ownedByKind.has(c.kind));
    if (unsoldIdx >= 0) {
      return { type: 'shard_reroll', cardIndex: unsoldIdx };
    }
  }

  // 4. Optimize line order once per kiln visit (put resin/seed primer before ember/echo detonator!)
  if (!botMem.kilnSwappedThisVisit && p0.guardians.length >= 2) {
    const g0 = p0.guardians[0];
    const g1 = p0.guardians[1];
    const g0Detonator = g0.payloads.includes('kiln_ember') || g0.payloads.includes('crescendo_echo');
    const g1Primer = g1.payloads.includes('resin_coat') || g1.payloads.includes('seeded_burst');
    if (g0Detonator && g1Primer) {
      botMem.kilnSwappedThisVisit = true;
      return { type: 'line_swap', indexA: 0, indexB: 1 };
    }
  }

  // 5. Lock shop if a high-value Gild-Fuse/upgrade card is waiting and we're just shy of gold
  if (wantLockCard && !tray.locked) {
    return { type: 'kiln_toggle_lock' };
  }

  botMem.kilnRollsThisVisit = 0;
  botMem.kilnSwappedThisVisit = false;
  return { type: 'kiln_close' };
}

/**
 * Simple novice combat & naive drafting policy (`casual_novice`).
 */
function computeNoviceCombatInput(state, tickCounter) {
  const p0 = state.players[0];
  const hero = p0.hero;
  let fx = sim.detCos(tickCounter * 0.025) * 0.7;
  let fy = sim.detSin(tickCounter * 0.025) * 0.7;

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    const dx = hero.x - e.x;
    const dy = hero.y - e.y;
    const d = sim.detHypot(dx, dy) + 1;
    if (d < 110) {
      fx += (dx / d) * 2.5;
      fy += (dy / d) * 2.5;
    }
  }
  for (let i = 0; i < state.hazards.length; i += 1) {
    const hz = state.hazards[i];
    const dx = hero.x - hz.x;
    const dy = hero.y - hz.y;
    const d = sim.detHypot(dx, dy) + 1;
    if (d < hz.radius + 30) {
      fx += (dx / d) * 4.5;
      fy += (dy / d) * 4.5;
    }
  }

  let interact = false;
  if (state.kilnHot && state.kilns.length > 0 && hero.crackCount >= 2) {
    let nearestK = state.kilns[0];
    let nearestD = Infinity;
    for (let i = 0; i < state.kilns.length; i += 1) {
      const cand = state.kilns[i];
      const cd = sim.detHypot(cand.x - hero.x, cand.y - hero.y);
      if (cd < nearestD) {
        nearestD = cd;
        nearestK = cand;
      }
    }
    const dx = nearestK.x - hero.x;
    const dy = nearestK.y - hero.y;
    const d = sim.detHypot(dx, dy) + 1;
    if (d <= (sim.COMBAT_CONSTANTS?.kilnInteractRadius ?? 64)) interact = true;
    else {
      fx += (dx / d) * 2.2;
      fy += (dy / d) * 2.2;
    }
  }

  const len = sim.detHypot(fx, fy) || 1;
  return makeFrame({
    moveX: fx / len,
    moveY: fy / len,
    strike: tickCounter % 75 === 0,
    interact,
  });
}

/**
 * Active kiter with zero starting guardians (`no_band_kiter`).
 */
function computeNoBandKiterInput(state, tickCounter) {
  const p0 = state.players[0];
  const hero = p0.hero;
  let fx = -hero.x * 0.002;
  let fy = -hero.y * 0.002;

  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    const dx = hero.x - e.x;
    const dy = hero.y - e.y;
    const d = sim.detHypot(dx, dy) + 1;
    if (d < 220) {
      const w = 1 / (d * d);
      fx += dx * w * 1200;
      fy += dy * w * 1200;
    }
  }
  for (let i = 0; i < state.hazards.length; i += 1) {
    const hz = state.hazards[i];
    const dx = hero.x - hz.x;
    const dy = hero.y - hz.y;
    const d = sim.detHypot(dx, dy) + 1;
    if (d < hz.radius + 70) {
      const w = 4 / (d * d);
      fx += dx * w * 1600;
      fy += dy * w * 1600;
    }
  }
  const len = sim.detHypot(fx, fy) || 1;
  return makeFrame({
    moveX: fx / len,
    moveY: fy / len,
    strike: tickCounter % 18 === 0,
  });
}

function runPolicyOnSeed(policy, seed, seedIdx, extraOpts = {}) {
  const bandId = seedIdx % 2 === 0 ? 'vanguard' : 'bastion';
  const startingGuardians = policy === 'no_band_kiter' ? 0 : 2;
  const maxTicks =
    extraOpts.maxTicks ??
    (policy === 'afk_idle'
      ? MAX_TICKS_AFK
      : policy === 'no_band_kiter'
        ? MAX_TICKS_NOBAND
        : MAX_TICKS_ACTIVE);

  let state = sim.createInitialState(seed, {
    bandId,
    chorusMode: 'chorus',
    economyMode: 'surge_interest',
    startingGuardians,
    bossArrivalSec: extraOpts.bossArrivalSec ?? DEFAULT_BOSS_SEC,
    startAtTitle: false,
  });

  if (policy === 'no_band_kiter') {
    const p0Init = state.players ? state.players[0] : state;
    assert.equal(p0Init.guardians.length, 0, '[eval-bots] no_band_kiter must start with 0 guardians');
  }

  const rng = makeBotRng(seed ^ 0x9e3779b9);
  const botMem = {
    kilnRollsThisVisit: 0,
    kilnSwappedThisVisit: false,
    fullReadySinceTick: -1,
    lastDecisionTick: -HUMAN_REACTION_CADENCE_TICKS,
    heldMoveX: 0,
    heldMoveY: 0,
  };
  let interestEarned = 0;
  let lastKilnTierSeen = 0;
  let kilnSteps = 0;
  let levelUpSteps = 0;
  let totalLevelUpSteps = 0;
  let totalKilnSteps = 0;
  let levelUps = 0;
  let kilnVisits = 0;
  let prevPhase = state.phase;
  let combatTicks = 0;
  let peakEnemies = 0;
  let enemyCountSum = 0;
  const enemySamples = [];
  let enemyCountAt30s = null;
  let enemyCountAt120s = null;
  let enemyCountAtBoss = null;
  let peakDrops = 0;
  let peakHazards = 0;
  let maxSimEvents = 0;
  let stuckPhaseReason = null;
  let midSoakRoundTripOk = null;
  let didMidSoakCheck = false;
  const tickRate = sim.SIM_TICK_RATE ?? 60;
  const halfW = sim.SIM_ARENA_HALF_WIDTH ?? 1100;
  const halfH = sim.SIM_ARENA_HALF_HEIGHT ?? 700;
  let loopIter = 0;
  const maxIters = maxTicks + Math.max(2400, Math.round(maxTicks * 0.25));

  while (
    loopIter < maxIters &&
    (state.elapsedTicks ?? state.tick) < maxTicks &&
    state.phase !== 'lost' &&
    state.phase !== 'victory'
  ) {
    loopIter += 1;

    if (state.phase === 'level_up') {
      if (prevPhase !== 'level_up') levelUps += 1;
      prevPhase = 'level_up';
      levelUpSteps += 1;
      totalLevelUpSteps += 1;
      botMem.lastDecisionTick = -HUMAN_REACTION_CADENCE_TICKS;

      // Guard against infinite level_up command loops (matching kilnSteps > 300)
      if (levelUpSteps > 200) {
        const prevTick = state.tick;
        state = sim.stepSim(
          state,
          makeFrame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }),
        );
        if (state.phase === 'level_up' && state.tick === prevTick) {
          stuckPhaseReason = `stuck in level_up soft-lock at tick ${state.tick}`;
          break;
        }
        continue;
      }

      if (policy === 'afk_idle' || policy === 'no_band_kiter' || policy === 'casual_novice') {
        state = sim.stepSim(
          state,
          makeFrame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }),
        );
      } else if (policy === 'skilled_synergy') {
        const cmd = pickSkilledLevelUpCmd(state);
        state = sim.stepSim(state, makeFrame({ draftCmd: cmd }));
      } else if (policy === 'random_drafter') {
        const p0 = state.players[0];
        const cardIndex = Math.floor(rng() * (p0.pendingLevelUp?.cards.length || 1));
        const totalTargets = p0.guardians.length + 1;
        const tIdx = Math.floor(rng() * totalTargets);
        const target =
          tIdx < p0.guardians.length ? { kind: 'guardian', slotIndex: tIdx } : { kind: 'hero' };
        state = sim.stepSim(
          state,
          makeFrame({ draftCmd: { type: 'level_pick', cardIndex, target } }),
        );
      }
      continue;
    }

    if (state.phase === 'kiln') {
      if (prevPhase !== 'kiln') kilnVisits += 1;
      prevPhase = 'kiln';
      kilnSteps += 1;
      totalKilnSteps += 1;
      botMem.lastDecisionTick = -HUMAN_REACTION_CADENCE_TICKS;
      const p0 = state.players[0];
      if (p0.pendingKiln && p0.pendingKiln.tier > lastKilnTierSeen) {
        lastKilnTierSeen = p0.pendingKiln.tier;
        interestEarned += p0.pendingKiln.interestBonus || 0;
      }

      // Guard against infinite kiln command loops
      if (kilnSteps > 300) {
        const prevTick = state.tick;
        state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
        if (state.phase === 'kiln' && state.tick === prevTick) {
          stuckPhaseReason = `stuck in kiln soft-lock at tick ${state.tick}`;
          break;
        }
        continue;
      }

      if (policy === 'afk_idle' || policy === 'no_band_kiter') {
        state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
      } else if (policy === 'casual_novice') {
        const tray = p0.pendingKiln;
        const affordableIdx = tray
          ? tray.cards.findIndex((c) => !c.sold && p0.gold >= c.cost)
          : -1;
        if (affordableIdx >= 0 && p0.guardians.length < sim.ECONOMY_RULES.maxActiveBandSize) {
          state = sim.stepSim(
            state,
            makeFrame({ draftCmd: { type: 'kiln_buy', cardIndex: affordableIdx } }),
          );
        } else {
          state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
        }
      } else if (policy === 'skilled_synergy') {
        const cmd = pickSkilledKilnCmd(state, botMem);
        state = sim.stepSim(state, makeFrame({ draftCmd: cmd }));
      } else if (policy === 'random_drafter') {
        const tray = p0.pendingKiln;
        const affordable = [];
        if (tray) {
          for (let i = 0; i < tray.cards.length; i += 1) {
            const c = tray.cards[i];
            if (!c.sold && p0.gold >= c.cost) affordable.push(i);
          }
        }
        if (affordable.length > 0 && rng() < 0.75) {
          const pick = affordable[Math.floor(rng() * affordable.length)];
          state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_buy', cardIndex: pick } }));
        } else if (
          tray &&
          botMem.kilnRollsThisVisit < 1 &&
          p0.gold >= tray.rollCost &&
          rng() < 0.35
        ) {
          botMem.kilnRollsThisVisit += 1;
          state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_roll' } }));
        } else {
          botMem.kilnRollsThisVisit = 0;
          state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
        }
      }
      continue;
    }

    prevPhase = state.phase;
    kilnSteps = 0;
    levelUpSteps = 0;
    if (policy === 'afk_idle') {
      state = sim.stepSim(state, makeFrame());
    } else if (policy === 'no_band_kiter') {
      state = sim.stepSim(state, computeNoBandKiterInput(state, state.tick));
    } else if (policy === 'casual_novice') {
      state = sim.stepSim(state, computeNoviceCombatInput(state, state.tick));
    } else {
      state = sim.stepSim(state, computeSkilledCombatInput(state, state.tick, botMem));
    }

    if (state.phase === 'playing') {
      combatTicks += 1;
      const eCount = state.enemies.length;
      if (eCount > peakEnemies) peakEnemies = eCount;
      enemyCountSum += eCount;
      if (combatTicks % 30 === 0) enemySamples.push(eCount);
      const secNow = (state.elapsedTicks ?? state.tick) / tickRate;
      if (enemyCountAt30s === null && secNow >= 30) enemyCountAt30s = eCount;
      if (enemyCountAt120s === null && secNow >= 120) enemyCountAt120s = eCount;
      if (enemyCountAtBoss === null && state.bossSpawned) enemyCountAtBoss = eCount;
      if (state.drops && state.drops.length > peakDrops) peakDrops = state.drops.length;
      if (state.hazards && state.hazards.length > peakHazards) peakHazards = state.hazards.length;
      if (state.simEvents && state.simEvents.length > maxSimEvents) maxSimEvents = state.simEvents.length;

      if (extraOpts?.checkSoakIntegrity) {
        assertSoakStateIntegrity(state, halfW, halfH, `seed=${seed}@tick=${state.tick}`, combatTicks % 30 === 0);
        if (
          !didMidSoakCheck &&
          secNow >= Math.min(300, Math.floor((extraOpts.bossArrivalSec ?? DEFAULT_BOSS_SEC) * 0.5)) &&
          typeof sim.serializeState === 'function' &&
          typeof sim.deserializeState === 'function'
        ) {
          didMidSoakCheck = true;
          const rtJson = sim.serializeState(state);
          const restored = sim.deserializeState(rtJson);
          assert.deepStrictEqual(
            restored,
            state,
            `[eval-bots] BLOCKING FAIL (soak_integrity): mid-soak round-trip mismatch (seed=${seed}, tick=${state.tick})`,
          );
          if (typeof sim.computeStateHash === 'function') {
            assert.equal(
              sim.computeStateHash(restored),
              sim.computeStateHash(state),
              `[eval-bots] BLOCKING FAIL (soak_integrity): mid-soak hash mismatch (seed=${seed}, tick=${state.tick})`,
            );
          }
          midSoakRoundTripOk = true;
        }
      }
    }
  }

  if (extraOpts?.checkSoakIntegrity) {
    assert.equal(
      stuckPhaseReason,
      null,
      `[eval-bots] BLOCKING FAIL (soak_integrity): ${stuckPhaseReason} (seed=${seed})`,
    );
    assertSoakStateIntegrity(state, halfW, halfH, `seed=${seed}@end`, true);
  }

  const p0 = state.players ? state.players[0] : state;
  const elapsedSec = (state.elapsedTicks ?? state.tick) / tickRate;
  const combatSec = combatTicks / tickRate;
  let serializedKb = 0;
  if (extraOpts?.checkSoakIntegrity && typeof sim.serializeState === 'function' && typeof sim.deserializeState === 'function') {
    const endJson = sim.serializeState(state);
    serializedKb = Number((Buffer.byteLength(endJson, 'utf8') / 1024).toFixed(1));
    const endRestored = sim.deserializeState(endJson);
    assert.deepStrictEqual(
      endRestored,
      state,
      `[eval-bots] BLOCKING FAIL (soak_integrity): end-soak round-trip mismatch (seed=${seed}, tick=${state.tick})`,
    );
    if (typeof sim.computeStateHash === 'function') {
      const endHash = sim.computeStateHash(state);
      assert.match(endHash, /^[0-9a-f]{8}$/, `[eval-bots] BLOCKING FAIL (soak_integrity): invalid end hash ${endHash}`);
      assert.equal(
        sim.computeStateHash(endRestored),
        endHash,
        `[eval-bots] BLOCKING FAIL (soak_integrity): end-soak hash mismatch (seed=${seed})`,
      );
    }
  }

  return {
    seed,
    bandId,
    phase: state.phase,
    won: state.phase === 'victory',
    lost: state.phase === 'lost',
    lossCause: state.lossCause ?? null,
    survivalSec: Number(elapsedSec.toFixed(2)),
    combatTicks,
    combatSec: Number(combatSec.toFixed(2)),
    bossSpawned: Boolean(state.bossSpawned),
    bossDefeated: Boolean(state.bossDefeated),
    kills: state.totalDefeated ?? 0,
    gildFuses: p0.totalGildFused ?? 0,
    heavyInterrupts: p0.totalHeavyInterrupts ?? 0,
    combos: p0.totalCombos ?? 0,
    crisisKilns: state.totalCrisisKilns ?? 0,
    interestEarned,
    level: p0.level ?? 1,
    kilnTier: state.kilnTier ?? 0,
    levelUps,
    kilnVisits,
    levelUpSteps: totalLevelUpSteps,
    kilnSteps: totalKilnSteps,
    peakEnemies,
    avgEnemies: combatTicks > 0 ? Number((enemyCountSum / combatTicks).toFixed(2)) : 0,
    p95Enemies: enemySamples.length > 0 ? percentile(enemySamples, 0.95) : peakEnemies,
    enemyCountAt30s,
    enemyCountAt120s,
    enemyCountAtBoss,
    peakDrops,
    peakHazards,
    maxSimEvents,
    serializedKb,
    midSoakRoundTripOk,
  };
}

function assertSoakStateIntegrity(state, halfW, halfH, ctx, checkHash = true) {
  const players = state.players || [];
  for (const p of players) {
    assert.ok(
      Number.isFinite(p.hero.x) && Number.isFinite(p.hero.y),
      `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite hero coords (${ctx})`,
    );
    if (p.gold !== undefined) {
      assert.ok(Number.isFinite(p.gold), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite gold (${ctx})`);
    }
    if (p.xp !== undefined) {
      assert.ok(Number.isFinite(p.xp), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite xp (${ctx})`);
    }
    for (const g of p.guardians || []) {
      if (g.x !== undefined && g.y !== undefined) {
        assert.ok(
          Number.isFinite(g.x) && Number.isFinite(g.y),
          `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite guardian coords (${ctx})`,
        );
      }
    }
  }
  const enemies = state.enemies || [];
  for (const e of enemies) {
    assert.ok(
      Number.isFinite(e.x) && Number.isFinite(e.y) && (e.hp === undefined || Number.isFinite(e.hp)),
      `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite/NaN enemy field on id=${e.id} (${ctx})`,
    );
    assert.ok(
      Math.abs(e.x) <= halfW + 120 && Math.abs(e.y) <= halfH + 120,
      `[eval-bots] BLOCKING FAIL (soak_integrity): out-of-bounds enemy id=${e.id} at (${e.x}, ${e.y}) (${ctx})`,
    );
  }
  const drops = state.drops || [];
  for (const d of drops) {
    assert.ok(
      Number.isFinite(d.x) && Number.isFinite(d.y),
      `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite drop coords on id=${d.id} (${ctx})`,
    );
  }
  const hazards = state.hazards || [];
  for (const hz of hazards) {
    assert.ok(
      Number.isFinite(hz.x) && Number.isFinite(hz.y),
      `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite hazard coords (${ctx})`,
    );
  }
  if (checkHash && typeof sim.computeStateHash === 'function') {
    const h = sim.computeStateHash(state);
    assert.match(
      h,
      /^[0-9a-f]{8}$/,
      `[eval-bots] BLOCKING FAIL (soak_integrity): invalid 8-hex hash '${h}' (${ctx})`,
    );
  }
}

function summarizePolicy(policy, runs) {
  const survivals = runs.map((r) => r.survivalSec);
  const wins = runs.filter((r) => r.won).length;
  const losses = runs.filter((r) => r.lost).length;
  const bossArrivals = runs.filter((r) => r.bossSpawned).length;
  const bossKills = runs.filter((r) => r.bossDefeated).length;
  const avgCombatSec = mean(runs.map((r) => r.combatSec));
  const avgKilnVisits = mean(runs.map((r) => r.kilnVisits));
  const avgLevelUps = mean(runs.map((r) => r.levelUps));
  const avgCombatTicks = mean(runs.map((r) => r.combatTicks));
  const avgOverlaySteps = mean(runs.map((r) => r.levelUpSteps + r.kilnSteps));
  const at30s = runs.map((r) => r.enemyCountAt30s).filter((v) => v !== null);
  const at120s = runs.map((r) => r.enemyCountAt120s).filter((v) => v !== null);
  const atBoss = runs.map((r) => r.enemyCountAtBoss).filter((v) => v !== null);

  return {
    policy,
    seeds: runs.length,
    winRate: Number(((wins / runs.length) * 100).toFixed(1)),
    lossRate: Number(((losses / runs.length) * 100).toFixed(1)),
    medianSurvivalSec: Number(median(survivals).toFixed(1)),
    p90SurvivalSec: Number(percentile(survivals, 0.9).toFixed(1)),
    bossArrivalRate: Number(((bossArrivals / runs.length) * 100).toFixed(1)),
    bossKillRate: Number(((bossKills / runs.length) * 100).toFixed(1)),
    avgKills: Number(mean(runs.map((r) => r.kills)).toFixed(1)),
    avgGildFuses: Number(mean(runs.map((r) => r.gildFuses)).toFixed(2)),
    avgInterrupts: Number(mean(runs.map((r) => r.heavyInterrupts)).toFixed(2)),
    avgCombos: Number(mean(runs.map((r) => r.combos)).toFixed(1)),
    avgCrisisKilns: Number(mean(runs.map((r) => r.crisisKilns)).toFixed(2)),
    avgInterestGold: Number(mean(runs.map((r) => r.interestEarned)).toFixed(2)),
    avgCombatSec: Number(avgCombatSec.toFixed(1)),
    avgKilnVisits: Number(avgKilnVisits.toFixed(2)),
    avgLevelUps: Number(avgLevelUps.toFixed(2)),
    overlayEventsPerMin: Number(
      ((avgKilnVisits + avgLevelUps) / Math.max(1 / 60, avgCombatSec / 60)).toFixed(2),
    ),
    combatToOverlayStepRatio: Number((avgCombatTicks / Math.max(1, avgOverlaySteps)).toFixed(1)),
    peakEnemies: Math.max(...runs.map((r) => r.peakEnemies)),
    avgEnemies: Number(mean(runs.map((r) => r.avgEnemies)).toFixed(2)),
    p95Enemies: Number(mean(runs.map((r) => r.p95Enemies)).toFixed(1)),
    avgEnemiesAt30s: at30s.length > 0 ? Number(mean(at30s).toFixed(1)) : null,
    avgEnemiesAt120s: at120s.length > 0 ? Number(mean(at120s).toFixed(1)) : null,
    avgEnemiesAtBoss: atBoss.length > 0 ? Number(mean(atBoss).toFixed(1)) : null,
  };
}

function runEnemyStressBenchmark(targetCount) {
  let base = sim.createInitialState(990001 + targetCount, {
    bandId: 'vanguard',
    chorusMode: 'chorus',
    economyMode: 'surge_interest',
    startingGuardians: 2,
    bossArrivalSec: Math.max(20, SOAK_SEC),
    startAtTitle: false,
  });
  for (let i = 0; i < 60 && base.phase === 'playing'; i += 1) {
    base = sim.stepSim(base, makeFrame({ moveX: 0.6, moveY: 0.4 }));
  }

  let state = base;
  if (typeof sim.serializeState === 'function' && typeof sim.deserializeState === 'function') {
    const raw = JSON.parse(sim.serializeState(base));
    const template = raw.enemies[0] ?? {
      id: 1, role: 'swarmer', x: 0, y: 0, vx: 0, vy: 0, radius: 12, hp: 999, maxHp: 999,
      facingX: 1, facingY: 0, intent: 'move', actionCooldownTicks: 0, windupTicks: 0, windupMaxTicks: 0,
      recoverTicks: 0, targetPlayerId: null, targetGuardianId: null, targetX: 0, targetY: 0,
      attackPattern: 0, shardInterruptDropped: false, bossBreakPhase: 0,
      resinTicks: 0, emberTicks: 0, tideTicks: 0, brittleTicks: 0, seedCount: 0, seedTickCooldown: 0,
    };
    const halfW = sim.SIM_ARENA_HALF_WIDTH ?? 520;
    const halfH = sim.SIM_ARENA_HALF_HEIGHT ?? 320;
    const rng = makeBotRng(0x57ae5500 + targetCount);
    raw.enemies = [];
    // Packed clusters (~92% swarmer, ~6% thrower, ~2% heavy) exercising real spatial-grid neighbor checks
    const clusterCenters = [
      [0, -210], [260, -140], [-260, -140], [280, 150], [-280, 150], [0, 220],
    ];
    for (let i = 0; i < targetCount; i += 1) {
      const c = clusterCenters[i % clusterCenters.length];
      const ang = rng() * Math.PI * 2;
      const rad = 22 + Math.sqrt(rng()) * 135;
      const x = Math.max(-halfW + 30, Math.min(halfW - 30, c[0] + Math.cos(ang) * rad));
      const y = Math.max(-halfH + 30, Math.min(halfH - 30, c[1] + Math.sin(ang) * rad));
      const roll = rng();
      const role = roll < 0.92 ? 'swarmer' : roll < 0.98 ? 'thrower' : 'heavy';
      const radius = role === 'heavy' ? 25 : role === 'thrower' ? 15 : 12;
      raw.enemies.push({
        ...template,
        id: 10000 + i,
        role,
        radius,
        x,
        y,
        hp: 999,
        maxHp: 999,
        intent: 'move',
        actionCooldownTicks: 0,
        windupTicks: 0,
        recoverTicks: 0,
      });
    }
    raw.nextEntityId = 10000 + targetCount + 16;
    state = sim.deserializeState(JSON.stringify(raw));
  }

  const warmupTicks = 15;
  const timedTicks = 180;
  for (let i = 0; i < warmupTicks && state.phase === 'playing'; i += 1) {
    state = sim.stepSim(state, makeFrame({ moveX: Math.cos(i * 0.08), moveY: Math.sin(i * 0.08) }));
  }

  const tickTimes = [];
  let minEnemiesDuringWindow = state.enemies.length;
  for (let i = 0; i < timedTicks; i += 1) {
    if (state.phase === 'level_up') {
      state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }));
      continue;
    }
    if (state.phase === 'kiln') {
      state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
      continue;
    }
    if (state.phase !== 'playing') break;
    const f = makeFrame({
      moveX: Math.cos((i + warmupTicks) * 0.05),
      moveY: Math.sin((i + warmupTicks) * 0.05),
      strike: i % 60 === 30,
    });
    const t0 = performance.now();
    state = sim.stepSim(state, f);
    tickTimes.push(performance.now() - t0);
    if (state.enemies.length < minEnemiesDuringWindow) minEnemiesDuringWindow = state.enemies.length;
  }

  const tRender0 = performance.now();
  if (typeof sim.getRenderState === 'function') sim.getRenderState(state);
  const renderProjMs = Number((performance.now() - tRender0).toFixed(3));

  const tHash0 = performance.now();
  if (typeof sim.computeStateHash === 'function') sim.computeStateHash(state);
  const hashMs = Number((performance.now() - tHash0).toFixed(3));

  const p50TickMs = Number(percentile(tickTimes, 0.5).toFixed(3));
  const p95TickMs = Number(percentile(tickTimes, 0.95).toFixed(3));
  const maxTickMs = Number((tickTimes.length > 0 ? Math.max(...tickTimes) : 0).toFixed(3));
  const budgetShareOf16_67msPct = Number(((p95TickMs / 16.667) * 100).toFixed(1));
  return {
    targetCount,
    ticksTimed: tickTimes.length,
    minEnemiesDuringWindow,
    p50TickMs,
    p95TickMs,
    maxTickMs,
    budgetShareOf16_67msPct,
    renderProjMs,
    hashMs,
  };
}

const POLICIES = ['afk_idle', 'no_band_kiter', 'casual_novice', 'skilled_synergy', 'random_drafter'];

if (!isMainThread) {
  const { jobs } = workerData;
  const results = jobs.map(({ policy, seed, seedIdx }) => ({
    policy,
    seedIdx,
    result: runPolicyOnSeed(policy, seed, seedIdx),
  }));
  parentPort.postMessage(results);
  process.exit(0);
}

if (soakFlag) {
  const tStart = Date.now();
  const heapBefore = process.memoryUsage().heapUsed;
  const soakSeeds = Array.from({ length: SEED_COUNT }, (_, i) => 810001 + i * 131);
  const soakRuns = [];
  for (let i = 0; i < soakSeeds.length; i += 1) {
    soakRuns.push(
      runPolicyOnSeed('skilled_synergy', soakSeeds[i], i, {
        bossArrivalSec: SOAK_SEC,
        maxTicks: 60 * (SOAK_SEC + 95),
        checkSoakIntegrity: true,
      }),
    );
  }
  const soakSummary = summarizePolicy('skilled_synergy', soakRuns);
  const peakDrops = Math.max(...soakRuns.map((r) => r.peakDrops));
  const peakHazards = Math.max(...soakRuns.map((r) => r.peakHazards));
  const maxSimEvents = Math.max(...soakRuns.map((r) => r.maxSimEvents));
  const maxSerializedKb = Math.max(...soakRuns.map((r) => r.serializedKb));
  const stress = STRESS_COUNTS.map((n) => runEnemyStressBenchmark(n));
  const heapDeltaMb = Number(((process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024)).toFixed(2));
  const elapsedMs = Date.now() - tStart;

  if (jsonFlag) {
    console.log(
      JSON.stringify(
        {
          mode: 'soak',
          protocolVersion: sim.SIM_PROTOCOL_VERSION,
          protocolHash: sim.SIM_PROTOCOL_HASH,
          soakSec: SOAK_SEC,
          seeds: SEED_COUNT,
          elapsedMs,
          heapDeltaMb,
          endurance: {
            ...soakSummary,
            peakDrops,
            peakHazards,
            maxSimEvents,
            maxSerializedKb,
          },
          stress,
        },
        null,
        2,
      ),
    );
  } else {
    console.log(
      `[eval-bots --soak] Map 1 Endurance (${SEED_COUNT} seeds, bossArrivalSec=${SOAK_SEC}s, runtime=${elapsedMs}ms, heapDelta=${heapDeltaMb}MB)`,
    );
    console.log(
      `  win=${soakSummary.winRate}%, med=${soakSummary.medianSurvivalSec}s, kills=${soakSummary.avgKills}, ` +
        `kilnVisits=${soakSummary.avgKilnVisits}, levelUps=${soakSummary.avgLevelUps}, ` +
        `overlays/min=${soakSummary.overlayEventsPerMin}, combat:overlaySteps=${soakSummary.combatToOverlayStepRatio}:1`,
    );
    console.log(
      `  enemies: avg=${soakSummary.avgEnemies}, p95=${soakSummary.p95Enemies}, peak=${soakSummary.peakEnemies} ` +
        `(30s=${soakSummary.avgEnemiesAt30s ?? '-'}, 120s=${soakSummary.avgEnemiesAt120s ?? '-'}, boss=${soakSummary.avgEnemiesAtBoss ?? '-'}) | ` +
        `peakDrops=${peakDrops}, peakHazards=${peakHazards}, maxSimEvents=${maxSimEvents}, maxState=${maxSerializedKb}KB`,
    );
    for (const s of stress) {
      const warn = s.p95TickMs > 16.667 ? ' [WARN: p95 > 16.67ms 60Hz budget]' : '';
      console.log(
        `  stress N=${s.targetCount} (minAlive=${s.minEnemiesDuringWindow}, ${s.ticksTimed}t): ` +
          `p50=${s.p50TickMs}ms p95=${s.p95TickMs}ms max=${s.maxTickMs}ms (${s.budgetShareOf16_67msPct}% of 16.67ms) ` +
          `renderProj=${s.renderProjMs}ms hash=${s.hashMs}ms${warn}`,
      );
    }
    console.log('[eval-bots --soak] BLOCKING soak_integrity checks PASSED (advisory telemetry logged above).');
  }
  process.exit(0);
}

const tStart = Date.now();
const summaries = {};
const rawRuns = {};
for (const policy of POLICIES) {
  rawRuns[policy] = new Array(SEEDS.length);
}

const allJobs = [];
for (const policy of POLICIES) {
  for (let idx = 0; idx < SEEDS.length; idx += 1) {
    allJobs.push({ policy, seed: SEEDS[idx], seedIdx: idx });
  }
}

const workerCount = Math.min(
  4,
  Math.max(1, typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length),
  allJobs.length,
);

if (workerCount <= 1 || SEED_COUNT <= 4) {
  for (const job of allJobs) {
    rawRuns[job.policy][job.seedIdx] = runPolicyOnSeed(job.policy, job.seed, job.seedIdx);
  }
} else {
  const buckets = Array.from({ length: workerCount }, () => []);
  for (let i = 0; i < allJobs.length; i += 1) {
    buckets[i % workerCount].push(allJobs[i]);
  }
  const scriptFile = fileURLToPath(import.meta.url);
  await Promise.all(
    buckets.map(
      (jobs) =>
        new Promise((resolve, reject) => {
          const w = new Worker(scriptFile, {
            workerData: { simDistArg, seedCount: SEED_COUNT, jobs },
          });
          w.on('message', (batch) => {
            for (const item of batch) {
              rawRuns[item.policy][item.seedIdx] = item.result;
            }
          });
          w.on('error', reject);
          w.on('exit', (code) => {
            if (code !== 0) reject(new Error(`eval-bots worker exited with code ${code}`));
            else resolve();
          });
        }),
    ),
  );
}

for (const policy of POLICIES) {
  summaries[policy] = summarizePolicy(policy, rawRuns[policy]);
}

const elapsedMs = Date.now() - tStart;

// Draft-Impact Swap Delta (skilled_synergy vs random_drafter — identical combat micro!)
const sk = summaries.skilled_synergy;
const rd = summaries.random_drafter;
const draftImpactDelta = {
  winRateDeltaPct: Number((sk.winRate - rd.winRate).toFixed(1)),
  bossKillDeltaPct: Number((sk.bossKillRate - rd.bossKillRate).toFixed(1)),
  medianSurvivalDeltaSec: Number((sk.medianSurvivalSec - rd.medianSurvivalSec).toFixed(1)),
  avgKillsDelta: Number((sk.avgKills - rd.avgKills).toFixed(1)),
  avgGildFusesDelta: Number((sk.avgGildFuses - rd.avgGildFuses).toFixed(2)),
  avgCombosDelta: Number((sk.avgCombos - rd.avgCombos).toFixed(1)),
};

if (jsonFlag) {
  console.log(
    JSON.stringify(
      {
        protocolVersion: sim.SIM_PROTOCOL_VERSION,
        protocolHash: sim.SIM_PROTOCOL_HASH,
        bossArrivalSec: DEFAULT_BOSS_SEC,
        seeds: SEED_COUNT,
        elapsedMs,
        policies: summaries,
        draftImpactDelta,
      },
      null,
      2,
    ),
  );
} else {
  console.log(
    `[eval-bots] Multi-Tier Playable Bot Matrix (${SEED_COUNT} seeds, bossArrivalSec=${DEFAULT_BOSS_SEC}s, runtime=${elapsedMs}ms)`,
  );
  console.log(
    'Policy           | Win%  | Loss% | Med(s) | P90(s) | Boss% | Kill% | Kills | Fuses | Intr | Combos | Crisis | Int(g) | PkEn | Ovl/m',
  );
  console.log(
    '-----------------|-------|-------|--------|--------|-------|-------|-------|-------|------|--------|--------|--------|------|------',
  );
  for (const policy of POLICIES) {
    const s = summaries[policy];
    console.log(
      `${policy.padEnd(16)} | ${String(s.winRate).padStart(5)} | ${String(s.lossRate).padStart(5)} | ${String(s.medianSurvivalSec).padStart(6)} | ${String(s.p90SurvivalSec).padStart(6)} | ${String(s.bossArrivalRate).padStart(5)} | ${String(s.bossKillRate).padStart(5)} | ${String(s.avgKills).padStart(5)} | ${String(s.avgGildFuses).padStart(5)} | ${String(s.avgInterrupts).padStart(4)} | ${String(s.avgCombos).padStart(6)} | ${String(s.avgCrisisKilns).padStart(6)} | ${String(s.avgInterestGold).padStart(6)} | ${String(s.peakEnemies).padStart(4)} | ${String(s.overlayEventsPerMin).padStart(5)}`,
    );
  }
  console.log(
    `[eval-bots] Draft-Impact Swap (skilled_synergy - random_drafter): ` +
      `win=${draftImpactDelta.winRateDeltaPct >= 0 ? '+' : ''}${draftImpactDelta.winRateDeltaPct}%, ` +
      `medSurvival=${draftImpactDelta.medianSurvivalDeltaSec >= 0 ? '+' : ''}${draftImpactDelta.medianSurvivalDeltaSec}s, ` +
      `kills=${draftImpactDelta.avgKillsDelta >= 0 ? '+' : ''}${draftImpactDelta.avgKillsDelta}, ` +
      `fuses=${draftImpactDelta.avgGildFusesDelta >= 0 ? '+' : ''}${draftImpactDelta.avgGildFusesDelta}, ` +
      `combos=${draftImpactDelta.avgCombosDelta >= 0 ? '+' : ''}${draftImpactDelta.avgCombosDelta}`,
  );
  console.log(
    `[eval-bots] Density & Cadence (skilled_synergy): avgEnemies=${sk.avgEnemies} p95=${sk.p95Enemies} peak=${sk.peakEnemies} ` +
      `(30s=${sk.avgEnemiesAt30s ?? '-'}, 120s=${sk.avgEnemiesAt120s ?? '-'}, boss=${sk.avgEnemiesAtBoss ?? '-'}) | ` +
      `kilns=${sk.avgKilnVisits} lvls=${sk.avgLevelUps} combat:overlaySteps=${sk.combatToOverlayStepRatio}:1`,
  );
}

// =============================================================================
// Blocking Canaries (registered in project/benchmarks/ratchets.json)
// =============================================================================

// 1. Structural Failure Canary A: afk_idle MUST lose 100% of seeds quickly
const afkSurvivors = rawRuns.afk_idle.filter((r) => !r.lost);
assert.equal(
  afkSurvivors.length,
  0,
  `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): afk_idle survived ${afkSurvivors.length}/${SEED_COUNT} seeds (seeds: ${afkSurvivors.map((r) => r.seed).join(', ')})`,
);
assert.ok(
  summaries.afk_idle.p90SurvivalSec <= 45,
  `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): afk_idle p90 survival too slow (${summaries.afk_idle.p90SurvivalSec}s > 45s)`,
);

// 2. Structural Failure Canary B: no_band_kiter MUST lose 100% of seeds
const noBandSurvivors = rawRuns.no_band_kiter.filter((r) => !r.lost);
assert.equal(
  noBandSurvivors.length,
  0,
  `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): no_band_kiter survived ${noBandSurvivors.length}/${SEED_COUNT} seeds`,
);

// 3. Positive Winnability Canary: skilled_synergy MUST defeat the Boss on > 0% of seeds
const skilledWins = rawRuns.skilled_synergy.filter((r) => r.bossDefeated && r.won).length;
assert.ok(
  skilledWins > 0,
  `[eval-bots] BLOCKING FAIL (gameplay.positive_winnability_canary): skilled_synergy defeated the Boss on 0/${SEED_COUNT} seeds (medSurvival=${summaries.skilled_synergy.medianSurvivalSec}s, bossArrival=${summaries.skilled_synergy.bossArrivalRate}%)`,
);

console.log(
  `[eval-bots] ALL BLOCKING CANARIES PASSED — afk_idle=0% win (med ${summaries.afk_idle.medianSurvivalSec}s), ` +
    `no_band_kiter=0% win (med ${summaries.no_band_kiter.medianSurvivalSec}s), ` +
    `skilled_synergy=${summaries.skilled_synergy.winRate}% Boss kill (${skilledWins}/${SEED_COUNT}).`,
);
