import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/**
 * Catalog-Driven Multi-Archetype Bot Matrix, Balance EKG & Soak Gate (protected path).
 *
 * Policies (zero hardcoded guardian/payload names; reads sim catalogs dynamically):
 *   Canaries: `afk_idle` (0% win, p90<=45s), `no_band_kiter` (0% win), `exploit_canary` (0% Boss kill)
 *   4-Archetype Portfolio (>=20% best skilled win): `econ_pivot`, `t1_rush`, `combo_line_order`, `greedy_no_roll`
 *   Draft-Impact Control: `random_drafter` (identical combat micro to `econ_pivot`)
 *
 * Usage:
 *   node game/checks/eval-bots.mjs [sim_dist_dir] [--seeds=20] [--holdout-seeds] [--full]
 *                                  [--json] [--judge-summary] [--soak] [--soak-sec=720] [--stress-counts=500,1000]
 */
const rawArgs = isMainThread ? process.argv.slice(2) : [];
const hasFlag = (f) => rawArgs.includes(f);
const flagVal = (prefix) => rawArgs.find((a) => a.startsWith(prefix))?.slice(prefix.length);
const jsonFlag = hasFlag('--json'), judgeSummaryFlag = hasFlag('--judge-summary');
const holdoutFlag = hasFlag('--holdout-seeds'), fullFlag = hasFlag('--full'), soakFlag = hasFlag('--soak');
const simDistArg = isMainThread ? (rawArgs.find((a) => !a.startsWith('--')) ?? 'game/packages/sim-core/dist') : workerData.simDistArg;

function parsePositiveInt(raw, fallback, minVal, label) {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`[eval-bots] Invalid ${label}: '${raw}' (expected integer >= ${minVal})`);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < minVal) throw new Error(`[eval-bots] Invalid ${label}: '${raw}' (expected integer >= ${minVal})`);
  return parsed;
}

const SEED_COUNT = isMainThread ? parsePositiveInt(flagVal('--seeds='), soakFlag ? 4 : 20, soakFlag ? 1 : 4, '--seeds') : workerData.seedCount;
const SOAK_SEC = isMainThread ? parsePositiveInt(flagVal('--soak-sec='), 720, 1, '--soak-sec') : 720;
const STRESS_COUNTS = isMainThread
  ? (flagVal('--stress-counts=') ? flagVal('--stress-counts=').split(',').map((s) => parsePositiveInt(s.trim(), 0, 1, '--stress-counts')) : [500, 1000])
  : [];

const sim = await import(pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href);

// Dynamic catalog discovery (gracefully tolerates minimal stub sims in self-test.mjs)
const GUARDIAN_CATALOG = sim.GUARDIAN_CATALOG ?? {};
const GUARDIAN_ORDER = Array.isArray(sim.GUARDIAN_ORDER) ? sim.GUARDIAN_ORDER : Object.keys(GUARDIAN_CATALOG);
const PAYLOAD_CATALOG = sim.PAYLOAD_CATALOG ?? {};
const PAYLOAD_ORDER = Array.isArray(sim.PAYLOAD_ORDER) ? sim.PAYLOAD_ORDER : Object.keys(PAYLOAD_CATALOG);
const COMBO_TABLE = Array.isArray(sim.ELEMENTAL_COMBO_TABLE) ? sim.ELEMENTAL_COMBO_TABLE : [];
const ARENA_PROPS = Array.isArray(sim.ARENA_PROPS) ? sim.ARENA_PROPS : [];
const ECON = sim.ECONOMY_RULES ?? {}, COMBAT = sim.COMBAT_CONSTANTS ?? {};
const TICK_RATE = sim.SIM_TICK_RATE ?? 60;
const HALF_W = sim.SIM_ARENA_HALF_WIDTH ?? 520, HALF_H = sim.SIM_ARENA_HALF_HEIGHT ?? 320;
const DEFAULT_BOSS_SEC = ECON.defaultBossArrivalSec ?? 135;
const MAX_BAND = ECON.maxActiveBandSize ?? 4, PIECE_COST = ECON.pieceCost ?? 6;
const INTEREST_STEP = ECON.interestPerGold ?? 5, INTEREST_CAP_GOLD = INTEREST_STEP * (ECON.interestCap ?? 4);
const HUMAN_REACTION_TICKS = 9; // ~150ms human reaction cadence at 60Hz
const MAX_TICKS_ACTIVE = TICK_RATE * (DEFAULT_BOSS_SEC + 95);
const MAX_TICKS_AFK = TICK_RATE * 90;
const MAX_TICKS_NOBAND = Math.max(TICK_RATE * 120, Math.round(DEFAULT_BOSS_SEC * TICK_RATE * 1.15));

// Build combo graph & Chorus Line order ranks directly from sim catalogs
const COMBO_PARTNERS = new Map(), COMBO_PRIMERS = new Set(), COMBO_DETONATORS = new Set();
const linkCombo = (a, b) => { if (!COMBO_PARTNERS.has(a)) COMBO_PARTNERS.set(a, new Set()); COMBO_PARTNERS.get(a).add(b); };
for (const c of COMBO_TABLE) {
  if (Array.isArray(c?.pair) && c.pair.length >= 2) {
    linkCombo(c.pair[0], c.pair[1]); linkCombo(c.pair[1], c.pair[0]);
    COMBO_PRIMERS.add(c.pair[0]); COMBO_DETONATORS.add(c.pair[1]);
  }
}
for (const [pid, spec] of Object.entries(PAYLOAD_CATALOG)) {
  for (const partner of spec?.synergyPairs ?? []) linkCombo(pid, partner);
}

function payloadLineRank(pid) {
  if (COMBO_PRIMERS.has(pid) && !COMBO_DETONATORS.has(pid)) return -2;
  if (COMBO_DETONATORS.has(pid) && !COMBO_PRIMERS.has(pid)) return 2;
  const hint = `${PAYLOAD_CATALOG[pid]?.tag ?? ''} ${PAYLOAD_CATALOG[pid]?.comboHint ?? ''}`.toLowerCase();
  return /plant|later/.test(hint) ? -1 : /prior|repeat/.test(hint) ? 1 : 0;
}

function guardianPower(kind, pieces = 1) {
  const def = GUARDIAN_CATALOG[kind];
  if (!def) return 30 * pieces;
  const autoDps = ((def.autoDamage ?? 1) * TICK_RATE) / Math.max(12, def.autoCooldownTicks ?? 50);
  const base = autoDps * 8 + (def.strikeDamage ?? 3) * 4.4 + (def.tier ?? 1) * 11 + (def.maxCracks ?? 4) * 2.5 + Math.min(320, def.autoRange ?? 160) * 0.03;
  return base * (pieces >= 3 ? 2.45 : pieces === 2 ? 1.55 : 1.0);
}

const IDLE_PLAYER = { moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, bandSelect: 0, interact: false, startRun: false, draftCmd: null };
const makeFrame = (ov = {}) => ({ players: [{ ...IDLE_PLAYER, ...ov }] });
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const r1 = (v) => Number(v.toFixed(1)), r2 = (v) => Number(v.toFixed(2));
const signed = (v, u = '') => `${v >= 0 ? '+' : ''}${v}${u}`;
const getStanding = (p) => (p.guardians ?? []).reduce((n, g) => n + (g.shattered ? 0 : 1), 0);
const isChorusFull = (st, p) => (st.chorusMode === 'flat_cooldown' ? p.flatCooldownTicks === 0 : getStanding(p) > 0 && p.chorusLitCount >= getStanding(p) && p.hero.strikeCooldownTicks === 0);

function makeBotRng(seed) {
  let s = (seed | 0) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))];
}
function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
}
function normalizedEntropy(countsMap, catalogSize) {
  if (catalogSize <= 1) return 0;
  let total = 0, h = 0;
  for (const v of countsMap.values()) total += v;
  if (total <= 0) return 0;
  for (const v of countsMap.values()) if (v > 0) h -= (v / total) * Math.log2(v / total);
  return h / Math.log2(catalogSize);
}

/** Shared human-cadence (~150ms) combat micro used identically by all 4 archetypes + `random_drafter`. */
function computeSkilledCombatInput(state, tickCounter, botMem) {
  const elapsed = state.elapsedTicks ?? tickCounter;
  const since = elapsed - botMem.lastDecisionTick;
  if (since >= 0 && since < HUMAN_REACTION_TICKS) return makeFrame({ moveX: botMem.heldMoveX, moveY: botMem.heldMoveY });
  botMem.lastDecisionTick = elapsed;

  const p0 = state.players[0], hero = p0.hero, heroR = hero.radius ?? COMBAT.heroRadius ?? 18;
  const fullReady = isChorusFull(state, p0), interruptRange = COMBAT.heavyInterruptRange ?? 290, kilnRadius = COMBAT.kilnInteractRadius ?? 64;
  const enemies = state.enemies ?? [], hazards = state.hazards ?? [], drops = state.drops ?? [], kilns = state.kilns ?? [];
  let fx = 0, fy = 0, strike = false, interact = false;
  let boss = null, windupThreat = null, windupDist = Infinity, inStrikeRange = 0, veryClose = false;

  // 1. Enemy spacing & Heavy/Boss windup avoidance (sized for 9-tick ~55px closing distance)
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dx = hero.x - e.x, dy = hero.y - e.y, dSq = dx * dx + dy * dy, eR = e.radius ?? 14;
    if (e.role === 'boss') boss = e;
    if (dSq <= (215 + eR) ** 2) inStrikeRange += 1;
    if (dSq <= (78 + eR) ** 2) veryClose = true;
    const isWindup = (e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup';
    const safeR = e.role === 'boss' ? 192 : e.role === 'heavy' ? 168 : 118;
    if (!isWindup && dSq >= safeR * safeR) continue;
    const d = Math.sqrt(dSq) + 0.001;
    if (isWindup) {
      if (d < windupDist) { windupDist = d; windupThreat = e; }
      if (!fullReady || d > interruptRange - 5 + eR) {
        const sdx = (e.targetX ?? hero.x) - e.x, sdy = (e.targetY ?? hero.y) - e.y, sLen = Math.hypot(sdx, sdy) || 1;
        const slamR = e.role === 'boss' ? (COMBAT.bossSlamRange ?? 215) : (COMBAT.heavySlamRange ?? 175);
        if (d < slamR + 55) {
          const sx = sdx / sLen, sy = sdy / sLen, side = sx * dy - sy * dx >= 0 ? 1 : -1;
          fx += (-sy * side * 2.4 + (dx / d) * 1.9) * 10.5;
          fy += (sx * side * 2.4 + (dy / d) * 1.9) * 10.5;
        }
      }
    }
    if (d < safeR) {
      const urg = (safeR - d) / safeR;
      const mult = (e.role === 'boss' ? 8.2 : e.role === 'heavy' ? 6.5 : 4.8) * (hero.crackCount >= 2 ? 1.3 : 1);
      const force = (urg * 0.65 + urg * urg * 1.45) * mult * 5.0;
      fx += (dx / d) * force; fy += (dy / d) * force;
    }
  }

  // 2. Hazard rings & arena boundaries
  for (const hz of hazards) {
    const dx = hero.x - hz.x, dy = hero.y - hz.y, dangerR = (hz.radius ?? 64) + heroR + 34, dSq = dx * dx + dy * dy;
    if (dSq < dangerR * dangerR) {
      const d = Math.sqrt(dSq) + 0.001, force = 10.0 + ((dangerR - d) / dangerR) * 26.0;
      fx += (dx / d) * force; fy += (dy / d) * force;
    }
  }
  const marginX = Math.max(80, HALF_W - 110), marginY = Math.max(60, HALF_H - 85);
  if (hero.x > marginX) fx -= ((hero.x - marginX) / 80) * 7.5;
  if (hero.x < -marginX) fx += ((-marginX - hero.x) / 80) * 7.5;
  if (hero.y > marginY) fy -= ((hero.y - marginY) / 65) * 7.5;
  if (hero.y < -marginY) fy += ((-marginY - hero.y) / 65) * 7.5;

  // 3. Objective steering: Hot Kiln > Interrupt > Safe Drops > Boss Orbit / Patrol
  const wantKiln = state.kilnHot && kilns.length > 0 && (
    hero.crackCount >= 2 || getStanding(p0) < (p0.guardians?.length ?? 0) || p0.gold >= PIECE_COST ||
    (state.kilnTier ?? 0) < 3 || state.bossPreHeatTriggered || state.bossSpawned
  );
  if (wantKiln) {
    let bestK = kilns[0], bestScore = Infinity;
    for (const k of kilns) {
      let sc = Math.hypot(k.x - hero.x, k.y - hero.y);
      for (const hz of hazards) if ((hz.x - k.x) ** 2 + (hz.y - k.y) ** 2 < 110 ** 2) sc += 280;
      if (sc < bestScore) { bestScore = sc; bestK = k; }
    }
    const dx = bestK.x - hero.x, dy = bestK.y - hero.y, d = Math.hypot(dx, dy) + 0.001;
    if (d <= kilnRadius) interact = true;
    else { fx += (dx / d) * 4.8; fy += (dy / d) * 4.8; }
  } else if (windupThreat && fullReady && windupDist <= interruptRange + 70) {
    if (windupDist > interruptRange - 25 + (windupThreat.radius ?? 25)) {
      fx += ((windupThreat.x - hero.x) / windupDist) * 4.2;
      fy += ((windupThreat.y - hero.y) / windupDist) * 4.2;
    }
  } else {
    let bestDrop = null, bestDropScore = -Infinity;
    for (const dr of drops) {
      const dSq = (dr.x - hero.x) ** 2 + (dr.y - hero.y) ** 2;
      if (dSq > 330 ** 2) continue;
      if (hazards.some((hz) => (dr.x - hz.x) ** 2 + (dr.y - hz.y) ** 2 < ((hz.radius ?? 64) + 28) ** 2)) continue;
      if (enemies.some((e) => e.hp > 0 && (dr.x - e.x) ** 2 + (dr.y - e.y) ** 2 < 68 ** 2)) continue;
      const val = dr.kind === 'shard' ? 150 : (dr.kind === 'xp' ? 88 : 76) * (dr.amount ?? 1);
      const sc = val / (Math.sqrt(dSq) + 45);
      if (sc > bestDropScore) { bestDropScore = sc; bestDrop = dr; }
    }
    if (bestDrop && (!boss || hero.crackCount <= 2)) {
      const dx = bestDrop.x - hero.x, dy = bestDrop.y - hero.y, d = Math.hypot(dx, dy) + 0.001;
      fx += (dx / d) * 2.3; fy += (dy / d) * 2.3;
    } else if (boss) {
      const dx = boss.x - hero.x, dy = boss.y - hero.y, d = Math.hypot(dx, dy) + 0.001;
      const radial = (d - (fullReady ? 155 : 205)) / 90, dir = (elapsed >> 8) % 2 === 0 ? 1 : -1;
      fx += (dx / d) * radial * 2.3 + (-dy / d) * dir * 2.1;
      fy += (dy / d) * radial * 2.3 + (dx / d) * dir * 2.1;
    } else {
      const ang = elapsed * 0.022;
      const dx = sim.detCos(ang) * Math.min(340, HALF_W * 0.44) - hero.x;
      const dy = sim.detSin(ang) * Math.min(200, HALF_H * 0.36) - hero.y;
      const d = Math.hypot(dx, dy) + 0.001;
      fx += (dx / d) * 1.9; fy += (dy / d) * 1.9;
    }
  }

  // 4. Radial + tangential deflection around pillars & catalog ARENA_PROPS
  const preLen = Math.hypot(fx, fy) || 1, hx = fx / preLen, hy = fy / preLen;
  for (const ob of [...(state.pillars ?? []), ...ARENA_PROPS]) {
    if (!ob || !Number.isFinite(ob.x) || !Number.isFinite(ob.y)) continue;
    const dx = hero.x - ob.x, dy = hero.y - ob.y, clearR = (ob.radius ?? 26) + heroR + 30, dSq = dx * dx + dy * dy;
    if (dSq < clearR * clearR) {
      const d = Math.sqrt(dSq) + 0.001, push = (clearR - d) / clearR, tx = -dy / d, ty = dx / d;
      const side = hx * tx + hy * ty >= 0 ? 1 : -1;
      fx += (dx / d) * (2.6 + push * 5.2) + tx * side * (1.8 + push * 3.0);
      fy += (dy / d) * (2.6 + push * 5.2) + ty * side * (1.8 + push * 3.0);
    }
  }

  // 5. Chorus Strike timing
  if (fullReady) {
    if (botMem.fullReadySinceTick < 0) botMem.fullReadySinceTick = elapsed;
    const canInt = windupThreat !== null && windupDist <= interruptRange + (windupThreat.radius ?? 25);
    const bossNear = boss !== null && (boss.x - hero.x) ** 2 + (boss.y - hero.y) ** 2 <= 240 ** 2;
    if (canInt || bossNear || inStrikeRange >= 2 || veryClose || elapsed - botMem.fullReadySinceTick >= 24) {
      strike = true; botMem.fullReadySinceTick = -1;
    }
  } else {
    botMem.fullReadySinceTick = -1;
    if (veryClose && hero.crackCount >= 3 && hero.strikeCooldownTicks === 0 && p0.chorusLitCount > 0) strike = true;
  }

  const len = Math.hypot(fx, fy) || 1;
  botMem.heldMoveX = fx / len; botMem.heldMoveY = fy / len;
  return makeFrame({ moveX: botMem.heldMoveX, moveY: botMem.heldMoveY, strike, interact });
}

function computeNoBandKiterInput(state, tickCounter) {
  const hero = state.players[0].hero;
  let fx = -hero.x * 0.002, fy = -hero.y * 0.002;
  for (const e of state.enemies ?? []) {
    const dx = hero.x - e.x, dy = hero.y - e.y, d = sim.detHypot(dx, dy) + 1;
    if (d < 220) { fx += (dx * 1200) / (d * d); fy += (dy * 1200) / (d * d); }
  }
  for (const hz of state.hazards ?? []) {
    const dx = hero.x - hz.x, dy = hero.y - hz.y, d = sim.detHypot(dx, dy) + 1;
    if (d < (hz.radius ?? 64) + 70) { fx += (dx * 6400) / (d * d); fy += (dy * 6400) / (d * d); }
  }
  const len = sim.detHypot(fx, fy) || 1;
  return makeFrame({ moveX: fx / len, moveY: fy / len, strike: tickCounter % 18 === 0 });
}

function computeExploitCanaryInput(state, tickCounter) {
  const hero = state.players[0].hero, corner = Math.floor(tickCounter / (TICK_RATE * 14)) % 4;
  const cx = (corner === 0 || corner === 3 ? 1 : -1) * Math.max(80, HALF_W - 42);
  const cy = (corner < 2 ? 1 : -1) * Math.max(60, HALF_H - 42);
  let fx = (cx - hero.x) * 0.025, fy = (cy - hero.y) * 0.025;
  for (const hz of state.hazards ?? []) {
    const dx = hero.x - hz.x, dy = hero.y - hz.y, d = sim.detHypot(dx, dy) + 1;
    if (d < (hz.radius ?? 64) + 42) { fx += (dx / d) * 10; fy += (dy / d) * 10; }
  }
  const len = sim.detHypot(fx, fy) || 1;
  return makeFrame({ moveX: fx / len, moveY: fy / len, strike: false, interact: false });
}

function pickArchetypeLevelUpCmd(state, policy) {
  const p0 = state.players[0], tray = p0.pendingLevelUp;
  if (!tray?.cards?.length) return null;
  const owned = new Map();
  for (const pid of p0.hero.payloads ?? []) owned.set(pid, (owned.get(pid) ?? 0) + 1);
  for (const g of p0.guardians ?? []) for (const pid of g.payloads ?? []) owned.set(pid, (owned.get(pid) ?? 0) + 1);

  const isCombo = policy === 'combo_line_order';
  const activeComboPairs = COMBO_TABLE.filter((c) => c?.pair?.length >= 2 && (owned.get(c.pair[0]) ?? 0) > 0 && (owned.get(c.pair[1]) ?? 0) > 0).length;
  const targets = [...(p0.guardians ?? []).map((g, slotIndex) => ({ kind: 'guardian', slotIndex, entity: g })), { kind: 'hero', slotIndex: -1, entity: p0.hero }];
  let bestScore = -Infinity, bestCmd = { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } };

  for (let ci = 0; ci < tray.cards.length; ci += 1) {
    const pid = tray.cards[ci], spec = PAYLOAD_CATALOG[pid], rank = payloadLineRank(pid);
    const text = `${spec?.tag ?? ''} ${spec?.comboHint ?? ''}`.toLowerCase();
    const partners = COMBO_PARTNERS.get(pid);
    let partnerHits = 0;
    if (partners) for (const partnerId of partners) if ((owned.get(partnerId) ?? 0) > 0) partnerHits += 1;

    for (const t of targets) {
      const isG = t.kind === 'guardian', cur = t.entity.payloads ?? [];
      const hasOpen = cur.length < (isG ? (t.entity.maxPayloadSlots ?? 1) : 1);
      let score = hasOpen ? 44 : -14;
      if (isG) {
        const gDef = GUARDIAN_CATALOG[t.entity.kind];
        score += (t.entity.gilded ? 16 : 0) + ((t.entity.pieces ?? 1) >= 2 ? 9 : 0) + ((gDef?.tier ?? 1) - 1) * 5;
        if (rank < 0 && t.slotIndex === 0) score += isCombo ? 16 : 9;
        if (rank > 0 && t.slotIndex >= 1) score += isCombo ? 16 : 8;
      }
      if (partners?.size) {
        const wantCombo = isCombo && activeComboPairs < 2;
        score += partnerHits > 0 ? (wantCombo ? 58 : 42) + partnerHits * 8 : (wantCombo ? 32 : 20);
        if (cur.includes(pid)) score -= isCombo ? 18 : 8;
      } else {
        if (/boss|heavy|break/.test(text)) score += (policy === 't1_rush' ? 37 : 34) + (isG && (GUARDIAN_CATALOG[t.entity.kind]?.strikeDamage ?? 0) >= 4 ? 8 : 0);
        else if (/charge|chorus|speed/.test(text)) score += 30 + (!isG ? 14 : 0);
        else if (/reach|arc|twin|wide/.test(text)) score += 28 + (isG && GUARDIAN_CATALOG[t.entity.kind]?.formationRole === 'flanker' ? 9 : 0);
        else score += /repeat|prior|seed|plant/.test(text) ? 24 : 20;
        score -= Math.max(0, (owned.get(pid) ?? 0) - 1) * 7;
      }
      if (!hasOpen && cur[0] === pid) score -= 34;
      if (score > bestScore) {
        bestScore = score;
        bestCmd = { type: 'level_pick', cardIndex: ci, target: isG ? { kind: 'guardian', slotIndex: t.slotIndex } : { kind: 'hero' }, ...(hasOpen ? {} : { replacePayloadIndex: 0 }) };
      }
    }
  }
  return (p0.shards ?? 0) > 0 && bestScore < (isCombo ? 76 : 66) ? { type: 'shard_reroll', cardIndex: tray.cards.length - 1 } : bestCmd;
}

function findBestLineSwap(guardians) {
  if (!Array.isArray(guardians) || guardians.length < 2) return null;
  for (let a = 0; a < guardians.length; a += 1) {
    for (let b = a + 1; b < guardians.length; b += 1) {
      const pA = guardians[a].payloads ?? [], pB = guardians[b].payloads ?? [];
      for (const spec of COMBO_TABLE) {
        if (spec?.pair?.length >= 2 && pB.includes(spec.pair[0]) && pA.includes(spec.pair[1]) && !pA.includes(spec.pair[0])) {
          return { type: 'line_swap', indexA: a, indexB: b };
        }
      }
    }
  }
  const rankOf = (g) => ((g.payloads?.length ?? 0) ? mean(g.payloads.map(payloadLineRank)) : 0);
  for (let a = 0; a < guardians.length - 1; a += 1) {
    if (rankOf(guardians[a]) > rankOf(guardians[a + 1]) + 0.4) return { type: 'line_swap', indexA: a, indexB: a + 1 };
  }
  return null;
}

function findWeakestActive(guardians) {
  let index = -1, power = Infinity;
  for (let i = 0; i < guardians.length; i += 1) {
    if (guardians[i].gilded) continue;
    const p = guardianPower(guardians[i].kind, guardians[i].pieces ?? 1) + (guardians[i].payloads?.length ?? 0) * 6;
    if (p < power) { power = p; index = i; }
  }
  return { index, power };
}

function pickArchetypeKilnCmd(state, policy, botMem) {
  const p0 = state.players[0], tray = p0.pendingKiln;
  if (!tray?.cards) return { type: 'kiln_close' };
  const guardians = p0.guardians ?? [], sideboard = p0.sideboard ?? [];
  const tier = tray.tier ?? state.kilnTier ?? 1, rollCost = tray.rollCost ?? (ECON.rollCost ?? 2);

  // 1. Mount any stranded sideboard payload into an open slot
  for (let si = 0; si < sideboard.length; si += 1) {
    if (sideboard[si]?.kind !== 'payload') continue;
    const openG = guardians.findIndex((g) => (g.payloads?.length ?? 0) < (g.maxPayloadSlots ?? 1));
    if (openG >= 0) return { type: 'sideboard_mount_payload', sideboardIndex: si, target: { kind: 'guardian', slotIndex: openG } };
    if ((p0.hero.payloads?.length ?? 0) < 1) return { type: 'sideboard_mount_payload', sideboardIndex: si, target: { kind: 'hero' } };
  }

  // 2. Promote stronger sideboard guardian into active line
  const weakActive = findWeakestActive(guardians);
  const weakG = weakActive.index >= 0 ? guardians[weakActive.index] : null;
  if ((policy === 'econ_pivot' || policy === 'combo_line_order') && weakG && botMem.kilnSwapsThisVisit < 3) {
    let bestSbIdx = -1, bestSbPow = weakActive.power + 14;
    for (let si = 0; si < sideboard.length; si += 1) {
      if (sideboard[si]?.kind !== 'guardian') continue;
      const pow = guardianPower(sideboard[si].guardian.kind, sideboard[si].guardian.pieces ?? 1);
      if (pow > bestSbPow) { bestSbPow = pow; bestSbIdx = si; }
    }
    if (bestSbIdx >= 0) { botMem.kilnSwapsThisVisit += 1; return { type: 'sideboard_swap_guardian', sideboardIndex: bestSbIdx, activeSlotIndex: weakActive.index }; }
  }

  const ownedActive = new Map(), roleCounts = new Map(), ownedSideboard = new Map();
  let emptySbIdx = -1;
  for (let i = 0; i < guardians.length; i += 1) {
    ownedActive.set(guardians[i].kind, { index: i, entity: guardians[i] });
    const role = GUARDIAN_CATALOG[guardians[i].kind]?.formationRole ?? 'vanguard';
    roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
  }
  for (let si = 0; si < sideboard.length; si += 1) {
    if (sideboard[si]?.kind === 'empty' && emptySbIdx < 0) emptySbIdx = si;
    if (sideboard[si]?.kind === 'guardian') ownedSideboard.set(sideboard[si].guardian.kind, { index: si, entity: sideboard[si].guardian });
  }

  const interestFloor = policy === 'econ_pivot' && tier <= 2 ? Math.min(INTEREST_CAP_GOLD, Math.floor((p0.gold ?? 0) / INTEREST_STEP) * INTEREST_STEP) : 0;
  let bestAction = null, bestScore = -Infinity, wantLock = false;

  for (let i = 0; i < tray.cards.length; i += 1) {
    const c = tray.cards[i];
    if (!c || c.sold) continue;
    const def = GUARDIAN_CATALOG[c.kind], cTier = def?.tier ?? 1;
    const active = ownedActive.get(c.kind), reserve = ownedSideboard.get(c.kind);
    if ((active && active.entity.pieces >= 3) || (reserve && reserve.entity.pieces >= 3)) continue;

    let score = -Infinity, cmd = { type: 'kiln_buy', cardIndex: i }, sellFirst = null;
    if (active) {
      const nextP = Math.min(3, active.entity.pieces + c.pieces);
      const gain = guardianPower(c.kind, nextP) - guardianPower(c.kind, active.entity.pieces);
      score = nextP === 3
        ? 162 + gain * 0.55 + (policy === 't1_rush' && cTier === 1 ? 22 : 0)
        : 96 + gain * 0.45 + (policy === 'combo_line_order' ? 14 : 0) + (policy === 't1_rush' && cTier === 1 ? 14 : 0);
    } else if (reserve) {
      const nextP = Math.min(3, reserve.entity.pieces + c.pieces);
      score = (nextP === 3 ? 142 : 84) + guardianPower(c.kind, nextP) * 0.35;
    } else if (guardians.length < MAX_BAND) {
      const roleBonus = (roleCounts.get(def?.formationRole ?? 'vanguard') ?? 0) === 0 ? 14 : 0;
      const tierBias = policy === 't1_rush' ? (cTier === 1 ? 22 : -12) : cTier * 14;
      score = 84 + guardianPower(c.kind, c.pieces) * 0.42 + roleBonus + tierBias + (c.pieces === 2 ? 32 : 0);
    } else if (policy !== 't1_rush' && weakG) {
      const candPow = guardianPower(c.kind, c.pieces), delta = candPow - weakActive.power;
      if (delta >= (policy === 'econ_pivot' ? 16 : 24) && (c.pieces === 2 || cTier >= 2)) {
        score = 92 + delta * 0.78 + (c.pieces === 2 ? 22 : 0);
        if (policy === 'econ_pivot' && guardians.length > 2 && weakG.pieces === 1 && (GUARDIAN_CATALOG[weakG.kind]?.tier ?? 1) === 1 && botMem.kilnSellsThisVisit < 2) {
          sellFirst = { type: 'kiln_sell_guardian', source: 'active', index: weakActive.index };
        } else {
          cmd = { type: 'kiln_buy', cardIndex: i, replaceSlotIndex: weakActive.index };
        }
      } else if (policy === 'econ_pivot' && emptySbIdx >= 0 && cTier >= 2 && p0.gold >= c.cost + INTEREST_STEP) {
        score = 68 + candPow * 0.35; cmd = { type: 'kiln_buy', cardIndex: i, toSideboard: true };
      }
    }
    if (score < 50) continue;

    if (p0.gold >= c.cost) {
      if (score > bestScore) { bestScore = score; bestAction = sellFirst ?? cmd; }
    } else if (policy === 'econ_pivot' && score >= 98 && botMem.kilnSellsThisVisit < 2) {
      const sellActive = weakG && guardians.length > 2 && weakG.pieces === 1 && p0.gold + (weakG.investedGold ?? PIECE_COST) >= c.cost;
      const sellSb = !sellActive ? [...ownedSideboard.values()].find((sb) => sb.entity.pieces === 1 && !sb.entity.gilded && p0.gold + (sb.entity.investedGold ?? PIECE_COST) >= c.cost) : null;
      if (sellActive && score > bestScore) { bestScore = score; bestAction = { type: 'kiln_sell_guardian', source: 'active', index: weakActive.index }; }
      else if (sellSb && score > bestScore) { bestScore = score; bestAction = { type: 'kiln_sell_guardian', source: 'sideboard', index: sellSb.index }; }
      else if (score >= 92) wantLock = true;
    } else if (score >= 92) {
      wantLock = true;
    }
  }

  if (bestAction) { if (bestAction.type === 'kiln_sell_guardian') botMem.kilnSellsThisVisit += 1; return bestAction; }
  const maxRolls = policy === 'greedy_no_roll' ? 0 : policy === 't1_rush' ? 1 : policy === 'econ_pivot' ? (tier >= 3 ? 6 : tier === 2 ? 2 : 0) : (tier >= 3 ? 4 : 2);
  const reserveAfterRoll = policy === 'econ_pivot' && tier <= 2 ? Math.max(PIECE_COST, interestFloor) : PIECE_COST;
  if (botMem.kilnRollsThisVisit < maxRolls && !wantLock && p0.gold >= rollCost + reserveAfterRoll) { botMem.kilnRollsThisVisit += 1; return { type: 'kiln_roll' }; }
  if ((p0.shards ?? 0) > 0 && !wantLock && p0.gold >= PIECE_COST) {
    const idx = tray.cards.findIndex((c) => c && !c.sold && !ownedActive.has(c.kind) && !ownedSideboard.has(c.kind));
    if (idx >= 0) return { type: 'shard_reroll', cardIndex: idx };
  }
  if (botMem.kilnLineSwapsThisVisit < (policy === 'combo_line_order' ? 4 : 1)) {
    const swapCmd = findBestLineSwap(guardians);
    if (swapCmd) { botMem.kilnLineSwapsThisVisit += 1; return swapCmd; }
  }
  if (wantLock && !tray.locked) return { type: 'kiln_toggle_lock' };
  botMem.kilnRollsThisVisit = botMem.kilnLineSwapsThisVisit = botMem.kilnSwapsThisVisit = botMem.kilnSellsThisVisit = 0;
  return { type: 'kiln_close' };
}

function assertSoakStateIntegrity(state, ctx, checkHash = true) {
  for (const p of state.players ?? []) {
    assert.ok(Number.isFinite(p.hero.x) && Number.isFinite(p.hero.y), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite hero coords (${ctx})`);
    if (p.gold !== undefined) assert.ok(Number.isFinite(p.gold), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite gold (${ctx})`);
    if (p.xp !== undefined) assert.ok(Number.isFinite(p.xp), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite xp (${ctx})`);
    for (const g of p.guardians ?? []) if (g.x !== undefined && g.y !== undefined) assert.ok(Number.isFinite(g.x) && Number.isFinite(g.y), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite guardian coords (${ctx})`);
  }
  for (const e of state.enemies ?? []) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && (e.hp === undefined || Number.isFinite(e.hp)), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite/NaN enemy field on id=${e.id} (${ctx})`);
    assert.ok(Math.abs(e.x) <= HALF_W + 120 && Math.abs(e.y) <= HALF_H + 120, `[eval-bots] BLOCKING FAIL (soak_integrity): out-of-bounds enemy id=${e.id} at (${e.x}, ${e.y}) (${ctx})`);
  }
  for (const d of state.drops ?? []) assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite drop coords on id=${d.id} (${ctx})`);
  for (const hz of state.hazards ?? []) assert.ok(Number.isFinite(hz.x) && Number.isFinite(hz.y), `[eval-bots] BLOCKING FAIL (soak_integrity): non-finite hazard coords (${ctx})`);
  if (checkHash && typeof sim.computeStateHash === 'function') assert.match(sim.computeStateHash(state), /^[0-9a-f]{8}$/, `[eval-bots] BLOCKING FAIL (soak_integrity): invalid 8-hex hash (${ctx})`);
}

function runPolicyOnSeed(policy, seed, seedIdx, extraOpts = {}) {
  const bandId = seedIdx % 2 === 0 ? 'vanguard' : 'bastion';
  const maxTicks = extraOpts.maxTicks ?? (policy === 'afk_idle' ? MAX_TICKS_AFK : policy === 'no_band_kiter' ? MAX_TICKS_NOBAND : MAX_TICKS_ACTIVE);
  let state = sim.createInitialState(seed, {
    bandId, chorusMode: 'chorus', economyMode: 'surge_interest',
    startingGuardians: policy === 'no_band_kiter' ? 0 : 2,
    bossArrivalSec: extraOpts.bossArrivalSec ?? DEFAULT_BOSS_SEC, startAtTitle: false,
  });
  if (policy === 'no_band_kiter') assert.equal((state.players?.[0] ?? state).guardians.length, 0, '[eval-bots] no_band_kiter must start with 0 guardians');

  const rng = makeBotRng(seed ^ 0x9e3779b9);
  const botMem = { kilnRollsThisVisit: 0, kilnLineSwapsThisVisit: 0, kilnSwapsThisVisit: 0, kilnSellsThisVisit: 0, fullReadySinceTick: -1, lastDecisionTick: -HUMAN_REACTION_TICKS, heldMoveX: 0, heldMoveY: 0 };
  const ekg = Array.from({ length: 6 }, () => ({ enemySum: 0, enemySamples: 0, cracks: 0, kilns: 0, lvls: 0 }));
  const guardianPicks = {}, payloadPicks = {}, enemySamples = [];
  let interestEarned = 0, lastKilnTierSeen = 0, kilnSteps = 0, levelUpSteps = 0, overlaySteps = 0, levelUps = 0, kilnVisits = 0;
  let combatTicks = 0, peakEnemies = 0, enemyCountSum = 0, peakDrops = 0, peakHazards = 0, maxSimEvents = 0, loopIter = 0;
  let enemyCountAt30s = null, enemyCountAt120s = null, enemyCountAtBoss = null, stuckPhaseReason = null, didMidSoakCheck = false;
  let prevPhase = state.phase, prevCracks = state.players?.[0]?.hero?.crackCount ?? 0;
  const maxIters = maxTicks + Math.max(2400, Math.round(maxTicks * 0.25));
  const minIdx = (st) => Math.min(5, Math.max(0, Math.floor(((st.elapsedTicks ?? st.tick) / TICK_RATE) / 60)));
  const isCanary = policy === 'afk_idle' || policy === 'no_band_kiter' || policy === 'exploit_canary';

  while (loopIter < maxIters && (state.elapsedTicks ?? state.tick) < maxTicks && state.phase !== 'lost' && state.phase !== 'victory') {
    loopIter += 1;
    const mIdx = minIdx(state);

    if (state.phase === 'level_up') {
      if (prevPhase !== 'level_up') { levelUps += 1; ekg[mIdx].lvls += 1; }
      prevPhase = 'level_up'; levelUpSteps += 1; overlaySteps += 1; botMem.lastDecisionTick = -HUMAN_REACTION_TICKS;
      if (levelUpSteps > 200) {
        const prevTick = state.tick;
        state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } }));
        if (state.phase === 'level_up' && state.tick === prevTick) { stuckPhaseReason = `stuck in level_up soft-lock at tick ${state.tick}`; break; }
        continue;
      }
      const p0 = state.players[0];
      const cmd = isCanary
        ? { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } }
        : policy === 'random_drafter'
          ? (() => {
              const ci = Math.floor(rng() * (p0.pendingLevelUp?.cards?.length || 1));
              const tIdx = Math.floor(rng() * ((p0.guardians?.length ?? 0) + 1));
              return { type: 'level_pick', cardIndex: ci, target: tIdx < (p0.guardians?.length ?? 0) ? { kind: 'guardian', slotIndex: tIdx } : { kind: 'hero' } };
            })()
          : pickArchetypeLevelUpCmd(state, policy);
      const pickedPid = cmd?.type === 'level_pick' ? p0.pendingLevelUp?.cards?.[cmd.cardIndex] : null;
      if (pickedPid) payloadPicks[pickedPid] = (payloadPicks[pickedPid] ?? 0) + 1;
      state = sim.stepSim(state, makeFrame({ draftCmd: cmd }));
      continue;
    }

    if (state.phase === 'kiln') {
      if (prevPhase !== 'kiln') { kilnVisits += 1; ekg[mIdx].kilns += 1; }
      prevPhase = 'kiln'; kilnSteps += 1; overlaySteps += 1; botMem.lastDecisionTick = -HUMAN_REACTION_TICKS;
      const p0 = state.players[0];
      if (p0.pendingKiln && p0.pendingKiln.tier > lastKilnTierSeen) { lastKilnTierSeen = p0.pendingKiln.tier; interestEarned += p0.pendingKiln.interestBonus || 0; }
      if (kilnSteps > 300) {
        const prevTick = state.tick;
        state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } }));
        if (state.phase === 'kiln' && state.tick === prevTick) { stuckPhaseReason = `stuck in kiln soft-lock at tick ${state.tick}`; break; }
        continue;
      }
      let cmd;
      if (isCanary) cmd = { type: 'kiln_close' };
      else if (policy === 'random_drafter') {
        const tray = p0.pendingKiln, aff = (tray?.cards ?? []).map((c, i) => (!c.sold && p0.gold >= c.cost ? i : -1)).filter((i) => i >= 0);
        if (aff.length && rng() < 0.75) cmd = { type: 'kiln_buy', cardIndex: aff[Math.floor(rng() * aff.length)] };
        else if (tray && botMem.kilnRollsThisVisit < 1 && p0.gold >= (tray.rollCost ?? 2) && rng() < 0.35) { botMem.kilnRollsThisVisit += 1; cmd = { type: 'kiln_roll' }; }
        else { botMem.kilnRollsThisVisit = 0; cmd = { type: 'kiln_close' }; }
      } else cmd = pickArchetypeKilnCmd(state, policy, botMem);
      if (cmd?.type === 'kiln_buy') {
        const card = p0.pendingKiln?.cards?.[cmd.cardIndex];
        if (card && !card.sold && p0.gold >= card.cost) guardianPicks[card.kind] = (guardianPicks[card.kind] ?? 0) + 1;
      }
      state = sim.stepSim(state, makeFrame({ draftCmd: cmd }));
      continue;
    }

    prevPhase = state.phase; kilnSteps = 0; levelUpSteps = 0;
    const frame = policy === 'afk_idle' ? makeFrame() : policy === 'no_band_kiter' ? computeNoBandKiterInput(state, state.tick) : policy === 'exploit_canary' ? computeExploitCanaryInput(state, state.tick) : computeSkilledCombatInput(state, state.tick, botMem);
    state = sim.stepSim(state, frame);

    if (state.phase === 'playing') {
      combatTicks += 1;
      const eCount = state.enemies?.length ?? 0, b = ekg[minIdx(state)];
      b.enemySum += eCount; b.enemySamples += 1;
      if (Array.isArray(state.simEvents)) { for (const ev of state.simEvents) if (ev.type === 'hero_crack') b.cracks += 1; }
      else { const curC = state.players?.[0]?.hero?.crackCount ?? 0; if (curC > prevCracks) b.cracks += curC - prevCracks; }
      prevCracks = state.players?.[0]?.hero?.crackCount ?? 0;

      if (eCount > peakEnemies) peakEnemies = eCount;
      enemyCountSum += eCount;
      if (combatTicks % 30 === 0) enemySamples.push(eCount);
      const secNow = (state.elapsedTicks ?? state.tick) / TICK_RATE;
      if (enemyCountAt30s === null && secNow >= 30) enemyCountAt30s = eCount;
      if (enemyCountAt120s === null && secNow >= 120) enemyCountAt120s = eCount;
      if (enemyCountAtBoss === null && state.bossSpawned) enemyCountAtBoss = eCount;
      peakDrops = Math.max(peakDrops, state.drops?.length ?? 0);
      peakHazards = Math.max(peakHazards, state.hazards?.length ?? 0);
      maxSimEvents = Math.max(maxSimEvents, state.simEvents?.length ?? 0);

      if (extraOpts.checkSoakIntegrity) {
        assertSoakStateIntegrity(state, `seed=${seed}@tick=${state.tick}`, combatTicks % 30 === 0);
        if (!didMidSoakCheck && secNow >= Math.min(300, Math.floor((extraOpts.bossArrivalSec ?? DEFAULT_BOSS_SEC) * 0.5)) && typeof sim.serializeState === 'function' && typeof sim.deserializeState === 'function') {
          didMidSoakCheck = true;
          const restored = sim.deserializeState(sim.serializeState(state));
          assert.deepStrictEqual(restored, state, `[eval-bots] BLOCKING FAIL (soak_integrity): mid-soak round-trip mismatch (seed=${seed}, tick=${state.tick})`);
          if (typeof sim.computeStateHash === 'function') assert.equal(sim.computeStateHash(restored), sim.computeStateHash(state), `[eval-bots] BLOCKING FAIL (soak_integrity): mid-soak hash mismatch (seed=${seed})`);
        }
      }
    }
  }

  let serializedKb = 0;
  if (extraOpts.checkSoakIntegrity) {
    assert.equal(stuckPhaseReason, null, `[eval-bots] BLOCKING FAIL (soak_integrity): ${stuckPhaseReason} (seed=${seed})`);
    assertSoakStateIntegrity(state, `seed=${seed}@end`, true);
    if (typeof sim.serializeState === 'function' && typeof sim.deserializeState === 'function') {
      const endJson = sim.serializeState(state);
      serializedKb = r1(Buffer.byteLength(endJson, 'utf8') / 1024);
      const endRestored = sim.deserializeState(endJson);
      assert.deepStrictEqual(endRestored, state, `[eval-bots] BLOCKING FAIL (soak_integrity): end-soak round-trip mismatch (seed=${seed}, tick=${state.tick})`);
      if (typeof sim.computeStateHash === 'function') {
        const endHash = sim.computeStateHash(state);
        assert.match(endHash, /^[0-9a-f]{8}$/, `[eval-bots] BLOCKING FAIL (soak_integrity): invalid end hash ${endHash}`);
        assert.equal(sim.computeStateHash(endRestored), endHash, `[eval-bots] BLOCKING FAIL (soak_integrity): end-soak hash mismatch (seed=${seed})`);
      }
    }
  }

  const p0 = state.players ? state.players[0] : state;
  return {
    seed, bandId, phase: state.phase, won: state.phase === 'victory', lost: state.phase === 'lost', lossCause: state.lossCause ?? null,
    survivalSec: r2((state.elapsedTicks ?? state.tick) / TICK_RATE), combatTicks, combatSec: r2(combatTicks / TICK_RATE),
    bossSpawned: Boolean(state.bossSpawned), bossDefeated: Boolean(state.bossDefeated), kills: state.totalDefeated ?? 0,
    gildFuses: p0.totalGildFused ?? 0, heavyInterrupts: p0.totalHeavyInterrupts ?? 0, combos: p0.totalCombos ?? 0,
    pivots: p0.totalPivots ?? 0, crisisKilns: state.totalCrisisKilns ?? 0, interestEarned, level: p0.level ?? 1,
    kilnTier: state.kilnTier ?? 0, levelUps, kilnVisits, overlaySteps, peakEnemies,
    avgEnemies: combatTicks > 0 ? r2(enemyCountSum / combatTicks) : 0, p95Enemies: enemySamples.length ? percentile(enemySamples, 0.95) : peakEnemies,
    enemyCountAt30s, enemyCountAt120s, enemyCountAtBoss, peakDrops, peakHazards, maxSimEvents, serializedKb, guardianPicks, payloadPicks,
    ekg: ekg.map((b) => ({ reached: b.enemySamples > 0 || b.kilns > 0 || b.lvls > 0, avgEnemies: b.enemySamples ? b.enemySum / b.enemySamples : 0, cracks: b.cracks, kilns: b.kilns, lvls: b.lvls })),
  };
}

function summarizePolicy(policy, runs) {
  const surv = runs.map((r) => r.survivalSec), avgCombatSec = mean(runs.map((r) => r.combatSec));
  const avgKilns = mean(runs.map((r) => r.kilnVisits)), avgLvls = mean(runs.map((r) => r.levelUps));
  const pct = (fn) => r1((runs.filter(fn).length / runs.length) * 100);
  const at = (k) => { const vs = runs.map((r) => r[k]).filter((v) => v !== null); return vs.length ? r1(mean(vs)) : null; };
  return {
    policy, seeds: runs.length, winRate: pct((r) => r.won), lossRate: pct((r) => r.lost),
    medianSurvivalSec: r1(median(surv)), p90SurvivalSec: r1(percentile(surv, 0.9)),
    bossArrivalRate: pct((r) => r.bossSpawned), bossKillRate: pct((r) => r.bossDefeated),
    avgKills: r1(mean(runs.map((r) => r.kills))), avgGildFuses: r2(mean(runs.map((r) => r.gildFuses))),
    avgInterrupts: r2(mean(runs.map((r) => r.heavyInterrupts))), avgCombos: r1(mean(runs.map((r) => r.combos))),
    avgPivots: r2(mean(runs.map((r) => r.pivots))), avgCrisisKilns: r2(mean(runs.map((r) => r.crisisKilns))),
    avgInterestGold: r2(mean(runs.map((r) => r.interestEarned))), avgCombatSec: r1(avgCombatSec),
    avgKilnVisits: r2(avgKilns), avgLevelUps: r2(avgLvls),
    overlayEventsPerMin: r2((avgKilns + avgLvls) / Math.max(1 / 60, avgCombatSec / 60)),
    combatToOverlayStepRatio: r1(mean(runs.map((r) => r.combatTicks)) / Math.max(1, mean(runs.map((r) => r.overlaySteps)))),
    peakEnemies: Math.max(...runs.map((r) => r.peakEnemies)), avgEnemies: r2(mean(runs.map((r) => r.avgEnemies))),
    p95Enemies: r1(mean(runs.map((r) => r.p95Enemies))),
    avgEnemiesAt30s: at('enemyCountAt30s'), avgEnemiesAt120s: at('enemyCountAt120s'), avgEnemiesAtBoss: at('enemyCountAtBoss'),
  };
}

function summarizePacingEkg(runs) {
  return Array.from({ length: 6 }, (_, m) => {
    const active = runs.filter((r) => r.ekg[m]?.reached);
    return {
      minute: m, reachedPct: Math.round((active.length / Math.max(1, runs.length)) * 100),
      enemies: r1(mean(active.map((r) => r.ekg[m].avgEnemies))), cracks: r2(mean(active.map((r) => r.ekg[m].cracks))),
      kilns: r2(mean(active.map((r) => r.ekg[m].kilns))), lvls: r2(mean(active.map((r) => r.ekg[m].lvls))),
    };
  });
}

function summarizeCatalogDiversity(strategicRuns) {
  const gC = new Map(), pC = new Map(), allC = new Map();
  for (const run of strategicRuns) {
    for (const [k, v] of Object.entries(run.guardianPicks ?? {})) { gC.set(k, (gC.get(k) ?? 0) + v); allC.set(`g:${k}`, (allC.get(`g:${k}`) ?? 0) + v); }
    for (const [k, v] of Object.entries(run.payloadPicks ?? {})) { pC.set(k, (pC.get(k) ?? 0) + v); allC.set(`p:${k}`, (allC.get(`p:${k}`) ?? 0) + v); }
  }
  const deadGuardians = GUARDIAN_ORDER.filter((k) => (gC.get(k) ?? 0) === 0);
  const deadPayloads = PAYLOAD_ORDER.filter((k) => (pC.get(k) ?? 0) === 0);
  const catalogSize = GUARDIAN_ORDER.length + PAYLOAD_ORDER.length, deadCount = deadGuardians.length + deadPayloads.length;
  return {
    buildPickEntropy: Number(normalizedEntropy(allC, catalogSize).toFixed(3)),
    guardianEntropy: Number(normalizedEntropy(gC, GUARDIAN_ORDER.length).toFixed(3)),
    payloadEntropy: Number(normalizedEntropy(pC, PAYLOAD_ORDER.length).toFixed(3)),
    deadContentFraction: catalogSize > 0 ? Number((deadCount / catalogSize).toFixed(3)) : 0,
    deadCount, catalogSize, deadGuardians, deadPayloads,
  };
}

function runEnemyStressBenchmark(targetCount) {
  let state = sim.createInitialState(990001 + targetCount, { bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: Math.max(20, SOAK_SEC), startAtTitle: false });
  for (let i = 0; i < 60 && state.phase === 'playing'; i += 1) state = sim.stepSim(state, makeFrame({ moveX: 0.6, moveY: 0.4 }));
  if (typeof sim.serializeState === 'function' && typeof sim.deserializeState === 'function') {
    const raw = JSON.parse(sim.serializeState(state));
    const template = raw.enemies[0] ?? {
      id: 1, role: 'swarmer', x: 0, y: 0, vx: 0, vy: 0, radius: 12, hp: 999, maxHp: 999, facingX: 1, facingY: 0,
      intent: 'move', actionCooldownTicks: 0, windupTicks: 0, windupMaxTicks: 0, recoverTicks: 0, targetPlayerId: null,
      targetGuardianId: null, targetX: 0, targetY: 0, attackPattern: 0, shardInterruptDropped: false, bossBreakPhase: 0,
      resinTicks: 0, emberTicks: 0, tideTicks: 0, brittleTicks: 0, seedCount: 0, seedTickCooldown: 0,
    };
    const rng = makeBotRng(0x57ae5500 + targetCount), centers = [[0, -210], [260, -140], [-260, -140], [280, 150], [-280, 150], [0, 220]];
    raw.enemies = Array.from({ length: targetCount }, (_, i) => {
      const c = centers[i % centers.length], ang = rng() * Math.PI * 2, rad = 22 + Math.sqrt(rng()) * 135, roll = rng();
      const role = roll < 0.92 ? 'swarmer' : roll < 0.98 ? 'thrower' : 'heavy';
      return {
        ...template, id: 10000 + i, role, radius: role === 'heavy' ? 25 : role === 'thrower' ? 15 : 12,
        x: Math.max(-HALF_W + 30, Math.min(HALF_W - 30, c[0] + Math.cos(ang) * rad)),
        y: Math.max(-HALF_H + 30, Math.min(HALF_H - 30, c[1] + Math.sin(ang) * rad)),
        hp: 999, maxHp: 999, intent: 'move', actionCooldownTicks: 0, windupTicks: 0, recoverTicks: 0,
      };
    });
    raw.nextEntityId = 10000 + targetCount + 16;
    state = sim.deserializeState(JSON.stringify(raw));
  }
  for (let i = 0; i < 15 && state.phase === 'playing'; i += 1) state = sim.stepSim(state, makeFrame({ moveX: Math.cos(i * 0.08), moveY: Math.sin(i * 0.08) }));
  const tickTimes = [];
  let minEnemiesDuringWindow = state.enemies?.length ?? 0;
  for (let i = 0; i < 180; i += 1) {
    if (state.phase === 'level_up') { state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'hero' } } })); continue; }
    if (state.phase === 'kiln') { state = sim.stepSim(state, makeFrame({ draftCmd: { type: 'kiln_close' } })); continue; }
    if (state.phase !== 'playing') break;
    const t0 = performance.now();
    state = sim.stepSim(state, makeFrame({ moveX: Math.cos((i + 15) * 0.05), moveY: Math.sin((i + 15) * 0.05), strike: i % 60 === 30 }));
    tickTimes.push(performance.now() - t0);
    minEnemiesDuringWindow = Math.min(minEnemiesDuringWindow, state.enemies?.length ?? 0);
  }
  const tR0 = performance.now(); if (typeof sim.getRenderState === 'function') sim.getRenderState(state);
  const renderProjMs = Number((performance.now() - tR0).toFixed(3));
  const tH0 = performance.now(); if (typeof sim.computeStateHash === 'function') sim.computeStateHash(state);
  const hashMs = Number((performance.now() - tH0).toFixed(3));
  const p95TickMs = Number(percentile(tickTimes, 0.95).toFixed(3));
  return {
    targetCount, ticksTimed: tickTimes.length, minEnemiesDuringWindow,
    p50TickMs: Number(percentile(tickTimes, 0.5).toFixed(3)), p95TickMs,
    maxTickMs: Number((tickTimes.length ? Math.max(...tickTimes) : 0).toFixed(3)),
    budgetShareOf16_67msPct: r1((p95TickMs / 16.667) * 100), renderProjMs, hashMs,
  };
}

if (!isMainThread) {
  parentPort.postMessage(workerData.jobs.map(({ policy, seed, seedIdx }) => ({ policy, seedIdx, result: runPolicyOnSeed(policy, seed, seedIdx) })));
  process.exit(0);
}

if (soakFlag) {
  const tStart = Date.now(), heapBefore = process.memoryUsage().heapUsed;
  const soakSeeds = Array.from({ length: SEED_COUNT }, (_, i) => (holdoutFlag ? 960001 + i * 137 : 810001 + i * 131));
  const soakRuns = soakSeeds.map((seed, i) => runPolicyOnSeed('econ_pivot', seed, i, { bossArrivalSec: SOAK_SEC, maxTicks: TICK_RATE * (SOAK_SEC + 95), checkSoakIntegrity: true }));
  const s = summarizePolicy('econ_pivot', soakRuns);
  const peakDrops = Math.max(...soakRuns.map((r) => r.peakDrops)), peakHazards = Math.max(...soakRuns.map((r) => r.peakHazards));
  const maxSimEvents = Math.max(...soakRuns.map((r) => r.maxSimEvents)), maxSerializedKb = Math.max(...soakRuns.map((r) => r.serializedKb));
  const stress = STRESS_COUNTS.map((n) => runEnemyStressBenchmark(n));
  const heapDeltaMb = r2((process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024)), elapsedMs = Date.now() - tStart;
  if (jsonFlag) {
    console.log(JSON.stringify({ mode: 'soak', protocolVersion: sim.SIM_PROTOCOL_VERSION, protocolHash: sim.SIM_PROTOCOL_HASH, soakSec: SOAK_SEC, seeds: SEED_COUNT, elapsedMs, heapDeltaMb, endurance: { ...s, peakDrops, peakHazards, maxSimEvents, maxSerializedKb }, stress }, null, 2));
  } else {
    console.log(`[eval-bots --soak] Endurance (${SEED_COUNT} seeds, bossArrivalSec=${SOAK_SEC}s, runtime=${elapsedMs}ms, heapDelta=${heapDeltaMb}MB)`);
    console.log(`  win=${s.winRate}%, med=${s.medianSurvivalSec}s, kills=${s.avgKills}, kilns=${s.avgKilnVisits}, lvls=${s.avgLevelUps}, ovl/min=${s.overlayEventsPerMin}, combat:ovl=${s.combatToOverlayStepRatio}:1`);
    console.log(`  enemies: avg=${s.avgEnemies}, p95=${s.p95Enemies}, peak=${s.peakEnemies} | peakDrops=${peakDrops}, peakHazards=${peakHazards}, maxSimEvents=${maxSimEvents}, maxState=${maxSerializedKb}KB`);
    for (const st of stress) console.log(`  stress N=${st.targetCount} (minAlive=${st.minEnemiesDuringWindow}, ${st.ticksTimed}t): p50=${st.p50TickMs}ms p95=${st.p95TickMs}ms max=${st.maxTickMs}ms (${st.budgetShareOf16_67msPct}% of 16.67ms) renderProj=${st.renderProjMs}ms hash=${st.hashMs}ms${st.p95TickMs > 16.667 ? ' [WARN: p95 > 16.67ms 60Hz budget]' : ''}`);
    console.log('[eval-bots --soak] BLOCKING soak_integrity checks PASSED (advisory telemetry logged above).');
  }
  process.exit(0);
}

const CORE_POLICIES = ['econ_pivot', 'random_drafter', 'afk_idle', 'no_band_kiter'];
const POLICIES = ['afk_idle', 'no_band_kiter', 'exploit_canary', 't1_rush', 'econ_pivot', 'combo_line_order', 'greedy_no_roll', 'random_drafter'];
const STRATEGIC_POLICIES = ['econ_pivot', 't1_rush', 'combo_line_order', 'greedy_no_roll'];
const SKILLED_CANARY_POLICIES = ['econ_pivot', 't1_rush', 'combo_line_order'];
const seedFamily = holdoutFlag ? 'holdout' : 'dev';
const SEEDS = Array.from({ length: SEED_COUNT }, (_, i) => (holdoutFlag ? 910001 + i * 101 : 710001 + i * 97));
const AUX_SEED_COUNT = fullFlag ? SEED_COUNT : Math.min(SEED_COUNT, 8);
const policySeeds = (p) => (CORE_POLICIES.includes(p) ? SEED_COUNT : AUX_SEED_COUNT);

const tStart = Date.now();
const rawRuns = Object.fromEntries(POLICIES.map((p) => [p, new Array(policySeeds(p))]));
const allJobs = [];
for (const policy of ['econ_pivot', 't1_rush', 'combo_line_order', 'greedy_no_roll', 'random_drafter', 'exploit_canary', 'no_band_kiter', 'afk_idle']) {
  for (let idx = 0; idx < policySeeds(policy); idx += 1) allJobs.push({ policy, seed: SEEDS[idx], seedIdx: idx });
}

const availCpus = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
const workerCount = Math.min(8, Math.max(1, availCpus), allJobs.length);
if (workerCount <= 1 || SEED_COUNT <= 4) {
  for (const job of allJobs) rawRuns[job.policy][job.seedIdx] = runPolicyOnSeed(job.policy, job.seed, job.seedIdx);
} else {
  const buckets = Array.from({ length: workerCount }, () => []);
  for (let i = 0; i < allJobs.length; i += 1) buckets[i % workerCount].push(allJobs[i]);
  const scriptFile = fileURLToPath(import.meta.url);
  await Promise.all(buckets.map((jobs) => new Promise((resolve, reject) => {
    const w = new Worker(scriptFile, { workerData: { simDistArg, seedCount: SEED_COUNT, jobs } });
    w.on('message', (batch) => { for (const item of batch) rawRuns[item.policy][item.seedIdx] = item.result; });
    w.on('error', reject);
    w.on('exit', (code) => (code !== 0 ? reject(new Error(`eval-bots worker exited with code ${code}`)) : resolve()));
  })));
}

const summaries = Object.fromEntries(POLICIES.map((p) => [p, summarizePolicy(p, rawRuns[p])]));
const elapsedMs = Date.now() - tStart;
const ep = summaries.econ_pivot, rd = summaries.random_drafter, tr = summaries.t1_rush;
const draftImpactDelta = { winRateDeltaPct: r1(ep.winRate - rd.winRate), bossKillDeltaPct: r1(ep.bossKillRate - rd.bossKillRate), medianSurvivalDeltaSec: r1(ep.medianSurvivalSec - rd.medianSurvivalSec), avgKillsDelta: r1(ep.avgKills - rd.avgKills), avgGildFusesDelta: r2(ep.avgGildFuses - rd.avgGildFuses), avgCombosDelta: r1(ep.avgCombos - rd.avgCombos) };
const pivotValueDelta = { winRateDeltaPct: r1(ep.winRate - tr.winRate), medianSurvivalDeltaSec: r1(ep.medianSurvivalSec - tr.medianSurvivalSec), avgKillsDelta: r1(ep.avgKills - tr.avgKills), avgGildFusesDelta: r2(ep.avgGildFuses - tr.avgGildFuses), avgPivotsDelta: r2(ep.avgPivots - tr.avgPivots) };
const diversity = summarizeCatalogDiversity(STRATEGIC_POLICIES.flatMap((p) => rawRuns[p]));
const pacingEkg = summarizePacingEkg(rawRuns.econ_pivot);

if (judgeSummaryFlag) {
  if (jsonFlag) {
    console.log(JSON.stringify({ seedFamily, bossArrivalSec: DEFAULT_BOSS_SEC, coreSeeds: SEED_COUNT, auxSeeds: AUX_SEED_COUNT, archetypes: summaries, draftImpactSwap: draftImpactDelta, pivotValueDelta, diversity, pacingEkg }, null, 2));
  } else {
    console.log(`## Balance Telemetry & Per-Minute Pacing EKG (${seedFamily} seeds, core=${SEED_COUNT}, aux=${AUX_SEED_COUNT}, boss=${DEFAULT_BOSS_SEC}s)\n`);
    console.log('| Archetype | Seeds | Win% | Med(s) | Boss% | Kills | Fuses | Combos | Pivots | Ovl/m |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const p of POLICIES) { const s = summaries[p]; console.log(`| ${p} | ${s.seeds} | ${s.winRate}% | ${s.medianSurvivalSec} | ${s.bossArrivalRate}% | ${s.avgKills} | ${s.avgGildFuses} | ${s.avgCombos} | ${s.avgPivots} | ${s.overlayEventsPerMin} |`); }
    console.log(`\n- **Draft-Impact Swap** (\`econ_pivot\` vs \`random_drafter\`): win ${signed(draftImpactDelta.winRateDeltaPct, '%')}, medSurvival ${signed(draftImpactDelta.medianSurvivalDeltaSec, 's')}, kills ${signed(draftImpactDelta.avgKillsDelta)}, fuses ${signed(draftImpactDelta.avgGildFusesDelta)}`);
    console.log(`- **Pivot Value Delta** (\`econ_pivot\` vs \`t1_rush\`): win ${signed(pivotValueDelta.winRateDeltaPct, '%')}, medSurvival ${signed(pivotValueDelta.medianSurvivalDeltaSec, 's')}, kills ${signed(pivotValueDelta.avgKillsDelta)}, pivots ${signed(pivotValueDelta.avgPivotsDelta)}`);
    console.log(`- **Build Pick Entropy**: ${diversity.buildPickEntropy} (guardians=${diversity.guardianEntropy}, payloads=${diversity.payloadEntropy})`);
    console.log(`- **Dead-Content Fraction**: ${(diversity.deadContentFraction * 100).toFixed(1)}% (${diversity.deadCount}/${diversity.catalogSize}; dead guardians=[${diversity.deadGuardians.join(', ')}], dead payloads=[${diversity.deadPayloads.join(', ')}])`);
    console.log('\n### Per-Minute Pacing EKG (`econ_pivot`, min 0..5)\n| Min | Reached% | Enemies | Cracks | Kilns | Lvls |\n|---:|---:|---:|---:|---:|---:|');
    for (const b of pacingEkg) console.log(`| ${b.minute} | ${b.reachedPct}% | ${b.enemies} | ${b.cracks} | ${b.kilns} | ${b.lvls} |`);
  }
} else if (jsonFlag) {
  console.log(JSON.stringify({ protocolVersion: sim.SIM_PROTOCOL_VERSION, protocolHash: sim.SIM_PROTOCOL_HASH, seedFamily, bossArrivalSec: DEFAULT_BOSS_SEC, seeds: SEED_COUNT, auxSeeds: AUX_SEED_COUNT, elapsedMs, policies: summaries, draftImpactDelta, pivotValueDelta, diversity, pacingEkg }, null, 2));
} else {
  console.log(`[eval-bots] 4-Archetype Bot Matrix (${seedFamily} seeds: core=${SEED_COUNT}, aux=${AUX_SEED_COUNT}, bossArrivalSec=${DEFAULT_BOSS_SEC}s, runtime=${elapsedMs}ms)`);
  console.log('Policy           | N  | Win%  | Loss% | Med(s) | P90(s) | Boss% | Kills | Fuses | Combos | Pivots | Int(g) | PkEn | Ovl/m');
  console.log('-----------------|----|-------|-------|--------|--------|-------|-------|-------|--------|--------|--------|------|------');
  for (const p of POLICIES) {
    const s = summaries[p];
    console.log(`${p.padEnd(16)} | ${String(s.seeds).padStart(2)} | ${String(s.winRate).padStart(5)} | ${String(s.lossRate).padStart(5)} | ${String(s.medianSurvivalSec).padStart(6)} | ${String(s.p90SurvivalSec).padStart(6)} | ${String(s.bossArrivalRate).padStart(5)} | ${String(s.avgKills).padStart(5)} | ${String(s.avgGildFuses).padStart(5)} | ${String(s.avgCombos).padStart(6)} | ${String(s.avgPivots).padStart(6)} | ${String(s.avgInterestGold).padStart(6)} | ${String(s.peakEnemies).padStart(4)} | ${String(s.overlayEventsPerMin).padStart(5)}`);
  }
  console.log(`[eval-bots] Draft-Impact Swap (econ_pivot - random_drafter): win=${signed(draftImpactDelta.winRateDeltaPct, '%')}, medSurvival=${signed(draftImpactDelta.medianSurvivalDeltaSec, 's')}, kills=${signed(draftImpactDelta.avgKillsDelta)}, fuses=${signed(draftImpactDelta.avgGildFusesDelta)}`);
  console.log(`[eval-bots] Pivot Value Delta (econ_pivot - t1_rush): win=${signed(pivotValueDelta.winRateDeltaPct, '%')}, medSurvival=${signed(pivotValueDelta.medianSurvivalDeltaSec, 's')}, pivots=${signed(pivotValueDelta.avgPivotsDelta)}`);
  console.log(`[eval-bots] Diversity: pickEntropy=${diversity.buildPickEntropy} (G=${diversity.guardianEntropy}, P=${diversity.payloadEntropy}), deadContent=${(diversity.deadContentFraction * 100).toFixed(1)}% (${diversity.deadCount}/${diversity.catalogSize})`);
  console.log(`[eval-bots] Pacing EKG (econ_pivot): ${pacingEkg.map((b) => `m${b.minute}:[en=${b.enemies},cr=${b.cracks},k=${b.kilns},lv=${b.lvls}]`).join(' ')}`);
}

// Blocking Canaries
const afkSurvivors = rawRuns.afk_idle.filter((r) => !r.lost);
assert.equal(afkSurvivors.length, 0, `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): afk_idle survived ${afkSurvivors.length}/${rawRuns.afk_idle.length} seeds (seeds: ${afkSurvivors.map((r) => r.seed).join(', ')})`);
assert.ok(summaries.afk_idle.p90SurvivalSec <= 45, `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): afk_idle p90 survival too slow (${summaries.afk_idle.p90SurvivalSec}s > 45s)`);

const noBandSurvivors = rawRuns.no_band_kiter.filter((r) => !r.lost);
assert.equal(noBandSurvivors.length, 0, `[eval-bots] BLOCKING FAIL (gameplay.structural_failure_canaries): no_band_kiter survived ${noBandSurvivors.length}/${rawRuns.no_band_kiter.length} seeds`);

const exploitWins = rawRuns.exploit_canary.filter((r) => r.bossDefeated && r.won).length;
assert.equal(exploitWins, 0, `[eval-bots] BLOCKING FAIL (gameplay.exploit_canary): passive zero-strike border-hugger defeated the Boss on ${exploitWins}/${rawRuns.exploit_canary.length} seeds`);

let bestSkilled = null;
for (const p of SKILLED_CANARY_POLICIES) {
  const runs = rawRuns[p], wins = runs.filter((r) => r.bossDefeated && r.won).length, rate = (wins / Math.max(1, runs.length)) * 100;
  if (!bestSkilled || rate > bestSkilled.rate) bestSkilled = { policy: p, wins, total: runs.length, rate };
}
assert.ok(
  bestSkilled.rate >= 20,
  `[eval-bots] BLOCKING FAIL (gameplay.positive_winnability_canary): ${bestSkilled.policy} defeated the Boss on ${bestSkilled.wins}/${bestSkilled.total} seeds (${bestSkilled.rate.toFixed(1)}% < 20% floor; medSurvival=${summaries[bestSkilled.policy].medianSurvivalSec}s, bossArrival=${summaries[bestSkilled.policy].bossArrivalRate}%)`,
);

if (!judgeSummaryFlag && !jsonFlag) {
  console.log(`[eval-bots] ALL BLOCKING CANARIES PASSED — afk_idle=0% (med ${summaries.afk_idle.medianSurvivalSec}s), no_band_kiter=0% (med ${summaries.no_band_kiter.medianSurvivalSec}s), exploit_canary=0% Boss kill, best skilled=${bestSkilled.policy} ${bestSkilled.rate.toFixed(1)}% (${bestSkilled.wins}/${bestSkilled.total} >= 20% floor).`);
}
