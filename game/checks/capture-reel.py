#!/usr/bin/env python3
"""Unified declarative Reel & Motion Strip capture for blind evaluation (protected path).

Consolidates keyframe capture and uniform time-sliced motion capture into ONE fast,
fail-closed script using `_harness.ConfinedStaticServer` and `freezeLoop(true)`.

Blind-judging invariants:
- ZERO burned-in headers, watermarks, timestamps, or labels on any captured PNG.
- All scenario metadata (tick, phase, stateHash, elapsedSec, enemy counts, boss/gild
  telemetry) is written ONLY to sidecar `manifest.json` (which `stage-blind.py` never
  copies into judge directories).
- Motion strip uses strictly uniform time slices (never cherry-picking best frames).
- Fails closed (non-zero exit) if any required semantic scenario fails to reach target
  state or if paired captures duplicate the exact same `(tick, stateHash)`.

Usage:
  python3 game/checks/capture-reel.py [web_dist_dir] [out_dir]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image
from playwright.sync_api import sync_playwright

VERIFY_DIR = Path(__file__).resolve().parent
if str(VERIFY_DIR) not in sys.path:
    sys.path.insert(0, str(VERIFY_DIR))

from _harness import ConfinedStaticServer, launch_chromium  # noqa: E402

DISTINCT_CAPTURE_PAIRS = (
    ("02_early_combat.png", "07_widescreen_16x9.png"),
    ("06_boss_fight.png", "11_boss_attack_telegraph.png"),
)


def assert_distinct_captures(entries: list[dict[str, Any]], require_all: bool = False) -> None:
    """Fails closed if paired captures landed on the exact same (tick, stateHash)."""
    by_file = {e.get("file"): e for e in entries if isinstance(e, dict) and e.get("file")}
    for file_a, file_b in DISTINCT_CAPTURE_PAIRS:
        a = by_file.get(file_a)
        b = by_file.get(file_b)
        if not a or not b:
            if require_all:
                raise RuntimeError(f"missing_paired_capture: expected both {file_a} and {file_b}")
            continue
        sig_a = (a.get("tick"), a.get("stateHash"))
        sig_b = (b.get("tick"), b.get("stateHash"))
        if sig_a == sig_b:
            raise RuntimeError(
                f"duplicate_capture: {file_a} and {file_b} share identical state "
                f"(tick={sig_a[0]}, stateHash={sig_a[1]})"
            )


DRIVE_SCENARIO_JS = """
({ scenario, viewHalfW = 520, viewHalfH = 310 }) => {
  const a = window.__SUNGLAZE_RUNNER__;
  if (!a) throw new Error('window.__SUNGLAZE_RUNNER__ missing');
  a.freezeLoop(true);

  const stepOne = (playerInput) => {
    const frame = {
      players: [{
        moveX: 0, moveY: 0, strike: false, togglePause: false,
        restart: false, bandSelect: 0, interact: false, startRun: false, draftCmd: null,
        ...playerInput,
      }],
    };
    if (typeof a.stepTicks === 'function') {
      a.stepTicks(1, frame);
    } else if (typeof a.stepBatch === 'function') {
      a.stepBatch([frame]);
    } else {
      throw new Error('Runner missing stepTicks/stepBatch');
    }
  };

  const renderNow = () => {
    if (typeof a.renderNow === 'function') a.renderNow();
  };

  const countInView = (s, hw = viewHalfW, hh = viewHalfH) => {
    const enemies = s.enemies || [];
    const hero = s.hero;
    if (!hero) return 0;
    let count = 0;
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (Math.abs(e.x - hero.x) <= hw && Math.abs(e.y - hero.y) <= hh) {
        count += 1;
      }
    }
    return count;
  };

  const getRoleCounts = (s) => {
    const counts = { swarmer: 0, thrower: 0, heavy: 0, boss: 0 };
    const enemies = s.enemies || [];
    for (let i = 0; i < enemies.length; i += 1) {
      const r = enemies[i].role;
      counts[r] = (counts[r] || 0) + 1;
    }
    return counts;
  };

  const meta = (extra = {}) => {
    const s = a.getSnapshot();
    const enemies = s.enemies || [];
    const bossEntity = enemies.find((e) => e.role === 'boss') || null;
    const bossHazardCount = (s.hazards || []).filter((hz) => hz.fromBoss).length;
    return {
      ok: true,
      scenario,
      phase: a.getPhase(),
      tick: a.getTick(),
      elapsedSec: s.elapsedSec,
      stateHash: a.getStateHash(),
      enemyCount: enemies.length,
      inViewEnemyCount: countInView(s),
      roleCounts: getRoleCounts(s),
      hasGildedGuardian: (s.guardians || []).some((g) => g.gilded && !g.shattered),
      bossIntent: bossEntity ? bossEntity.intent : null,
      bossWindupProgress01: bossEntity ? bossEntity.windupProgress01 : 0,
      bossHazardCount,
      bossHpRatio: s.boss ? s.boss.hpRatio : 0,
      ...extra,
    };
  };

  const steerCombat = (i, s, extra = {}) => {
    const hero = s.hero;
    let mx = Math.cos(i * 0.042) * 0.78;
    let my = Math.sin(i * 0.042) * 0.72;
    let interact = false;

    if (extra.seekKiln && s.economy && s.economy.kilnHot && s.kilns && s.kilns.length > 0) {
      let nearestK = s.kilns[0];
      let nearestD = Infinity;
      for (const cand of s.kilns) {
        const cd = Math.hypot(cand.x - hero.x, cand.y - hero.y);
        if (cd < nearestD) { nearestD = cd; nearestK = cand; }
      }
      const dx = nearestK.x - hero.x;
      const dy = nearestK.y - hero.y;
      const d = Math.hypot(dx, dy) || 1;
      mx = dx / d;
      my = dy / d;
      if (d <= 62) interact = true;
    } else if (extra.seekTarget) {
      const dx = extra.seekTarget.x - hero.x;
      const dy = extra.seekTarget.y - hero.y;
      const d = Math.hypot(dx, dy) || 1;
      mx = dx / d;
      my = dy / d;
    } else if (extra.orbitTarget) {
      const tx = extra.orbitTarget.x;
      const ty = extra.orbitTarget.y;
      const minR = extra.orbitMinR || 145;
      const maxR = extra.orbitMaxR || 185;
      const idealR = (minR + maxR) * 0.5;
      const rx = hero.x - tx;
      const ry = hero.y - ty;
      const rd = Math.hypot(rx, ry) || 1;
      const radialBias = rd < minR ? (minR - rd) / 45 : rd > maxR ? -((rd - maxR) / 45) : (idealR - rd) / 80;
      const tangSign = ((Math.floor(i / 180) % 2) === 0) ? 1 : -1;
      const txDir = (-ry / rd) * tangSign;
      const tyDir = (rx / rd) * tangSign;
      mx = (rx / rd) * radialBias * 1.4 + txDir * 0.95;
      my = (ry / rd) * radialBias * 1.4 + tyDir * 0.95;
      const nLen = Math.hypot(mx, my) || 1;
      mx /= nLen;
      my /= nLen;
    } else if (extra.seekDrops && s.drops && s.drops.length > 0) {
      let best = s.drops[0];
      let bestD = Infinity;
      for (const dr of s.drops) {
        const d = Math.hypot(dr.x - hero.x, dr.y - hero.y);
        if (d < bestD) { bestD = d; best = dr; }
      }
      const dx = best.x - hero.x;
      const dy = best.y - hero.y;
      const d = Math.hypot(dx, dy) || 1;
      mx = dx / d;
      my = dy / d;
    }

    // Simple radial + tangential pillar deflection so Hero never stalls behind a pillar
    if (s.pillars && s.pillars.length > 0) {
      const heroR = hero.radius || 18;
      for (const pil of s.pillars) {
        const px = hero.x - pil.x;
        const py = hero.y - pil.y;
        const pd = Math.hypot(px, py) || 1;
        const clearR = (pil.radius || 26) + heroR + 28;
        if (pd < clearR) {
          const dotHeading = mx * (-px / pd) + my * (-py / pd);
          if (dotHeading > -0.2) {
            const push = (clearR - pd) / clearR;
            const tangX = -py / pd;
            const tangY = px / pd;
            const side = (mx * tangX + my * tangY) >= 0 ? 1 : -1;
            mx += (px / pd) * (0.8 + push * 1.6) + tangX * side * 1.5;
            my += (py / pd) * (0.8 + push * 1.6) + tangY * side * 1.5;
            const nLen = Math.hypot(mx, my) || 1;
            mx /= nLen;
            my /= nLen;
          }
        }
      }
    }

    if (s.hazards) {
      for (const hz of s.hazards) {
        const dx = hero.x - hz.x;
        const dy = hero.y - hz.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < hz.radius + 42) {
          mx = dx / d;
          my = dy / d;
        }
      }
    }
    if (s.enemies && !extra.ignoreEnemyRepel) {
      const minBossDist = extra.bossRepelR || 120;
      const minOtherDist = extra.enemyRepelR || 85;
      for (const e of s.enemies) {
        const dx = hero.x - e.x;
        const dy = hero.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const repelR = e.role === 'boss' ? minBossDist : minOtherDist;
        if (d < repelR) {
          mx = dx / d;
          my = dy / d;
          break;
        }
      }
    }
    // Keep hero off extreme walls during wide kiting so edge-in waves stay readable in-view
    if (extra.keepAwayFromWalls && s.arena) {
      const wallMarginX = s.arena.halfWidth - 190;
      const wallMarginY = s.arena.halfHeight - 150;
      if (hero.x > wallMarginX) mx -= ((hero.x - wallMarginX) / 100) * 1.4;
      if (hero.x < -wallMarginX) mx += ((-wallMarginX - hero.x) / 100) * 1.4;
      if (hero.y > wallMarginY) my -= ((hero.y - wallMarginY) / 90) * 1.4;
      if (hero.y < -wallMarginY) my += ((-wallMarginY - hero.y) / 90) * 1.4;
      const nLen = Math.hypot(mx, my) || 1;
      mx /= nLen;
      my /= nLen;
    }
    return { moveX: mx, moveY: my, interact };
  };

  const pickLevelUpSafe = (s, preferGuardians = true) => {
    const guardians = s.guardians || [];
    if (preferGuardians) {
      for (let gi = 0; gi < guardians.length; gi += 1) {
        const g = guardians[gi];
        if ((g.payloads || []).length < g.maxPayloadSlots) {
          return { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: gi } };
        }
      }
      if (guardians.length > 0) {
        return { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 }, replacePayloadIndex: 0 };
      }
    }
    const heroPayloads = (s.hero && s.hero.payloads) || [];
    return {
      type: 'level_pick',
      cardIndex: 0,
      target: { kind: 'hero' },
      ...(heroPayloads.length >= 1 ? { replacePayloadIndex: 0 } : {}),
    };
  };

  // Explicit bossArrivalSec on every setOptions call because main.ts merges into activeOptions.
  if (scenario === 'title') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: true });
    renderNow();
    if (a.getPhase() !== 'title') return { ok: false, reason: 'expected title, got ' + a.getPhase() };
    return meta();
  }

  if (scenario === 'early_combat') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    for (let i = 0; i < 420; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_early' };
      const st = steerCombat(i, s, { seekDrops: true });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i > 180 && i % 95 === 0 });
      if (i >= 240 && s.enemies.length >= 4 && s.phase === 'playing') {
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'early_combat_target_missed' };
  }

  if (scenario === 'widescreen_combat') {
    // Drive significantly past early_combat so 07_widescreen_16x9.png shows a distinct wide courtyard state.
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    for (let i = 0; i < 2400; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_in_widescreen_combat' };
      const st = steerCombat(i, s, { seekDrops: true, keepAwayFromWalls: true });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i % 90 === 0 });
      const after = a.getSnapshot();
      if (after.phase === 'playing' && after.elapsedSec >= 18 && after.enemies.length >= 5) {
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'widescreen_combat_target_missed' };
  }

  if (scenario === 'chorus_strike') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    for (let i = 0; i < 420; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_early' };
      const st = steerCombat(i, s, {});
      const nearEnemies = s.enemies.filter((e) => Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 190).length;
      const fireStrike = i >= 120 && s.chorus && s.chorus.readyFull && nearEnemies >= 2;
      stepOne({ ...st, strike: fireStrike });
      const after = a.getSnapshot();
      if (fireStrike && after.simEvents && after.simEvents.some((ev) => ev.type === 'chorus_strike')) {
        stepOne({ moveX: st.moveX, moveY: st.moveY });
        stepOne({ moveX: st.moveX, moveY: st.moveY });
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'chorus_strike_event_missed' };
  }

  if (scenario === 'levelup_draft') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    for (let i = 0; i < 2400; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        renderNow();
        return meta();
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_before_levelup' };
      const st = steerCombat(i, s, { seekDrops: true });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i % 24 === 0 });
    }
    return { ok: false, reason: 'levelup_timeout' };
  }

  if (scenario === 'hot_kiln') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 25, startAtTitle: false });
    for (let i = 0; i < 2600; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'kiln') {
        renderNow();
        return meta();
      }
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_before_kiln' };
      const st = steerCombat(i, s, { seekKiln: true, seekDrops: true });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i % 28 === 0 });
    }
    return { ok: false, reason: 'kiln_timeout' };
  }

  if (scenario === 'boss_fight') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 20, startAtTitle: false });
    let ticksAfterBoss = 0;
    for (let i = 0; i < 3600; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        const tray = s.pendingKiln;
        const idx = tray ? tray.cards.findIndex((c) => !c.sold && s.economy.gold >= c.cost) : -1;
        if (idx >= 0) stepOne({ draftCmd: { type: 'kiln_buy', cardIndex: idx } });
        else stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_before_boss' };
      const bossEntity = s.boss && s.boss.spawned && s.enemies
        ? s.enemies.find((e) => e.role === 'boss')
        : null;
      if (s.boss && s.boss.spawned) {
        ticksAfterBoss += 1;
        const bossInView = bossEntity
          ? (Math.abs(bossEntity.x - s.hero.x) <= 440 && Math.abs(bossEntity.y - s.hero.y) <= 250)
          : false;
        if (ticksAfterBoss >= 90 && bossInView) {
          renderNow();
          return meta();
        }
      }
      const seekBoss = bossEntity && !(Math.abs(bossEntity.x - s.hero.x) <= 320 && Math.abs(bossEntity.y - s.hero.y) <= 180)
        ? { x: bossEntity.x, y: bossEntity.y }
        : null;
      const st = steerCombat(i, s, {
        seekKiln: s.hero.crackCount >= 2 && !seekBoss,
        seekTarget: seekBoss,
        seekDrops: !seekBoss,
      });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i % 26 === 0 });
    }
    return { ok: false, reason: 'boss_timeout' };
  }

  if (scenario === 'dense_midwave') {
    // Kite wide with minimal Hero-only DPS upgrades and held Strikes so real waves accumulate on screen.
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    let peakInView = 0;
    let peakTotal = 0;
    for (let i = 0; i < 7200; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, false) });
        continue;
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') {
        return {
          ok: false,
          reason: `lost_in_dense_midwave (elapsedSec=${s.elapsedSec.toFixed(1)}, peakInView=${peakInView}, peakTotal=${peakTotal})`,
        };
      }
      const inView = countInView(s);
      if (inView > peakInView) peakInView = inView;
      if ((s.enemies || []).length > peakTotal) peakTotal = s.enemies.length;
      if (s.phase === 'playing' && s.elapsedSec >= 40 && inView >= 8) {
        renderNow();
        return meta({ peakInView, peakTotal });
      }
      const emergencyStrike = s.hero.crackCount >= 3 && s.chorus && s.chorus.readyFull && i % 20 === 0;
      const st = steerCombat(i, s, {
        keepAwayFromWalls: true,
        enemyRepelR: 105,
        seekKiln: s.hero.crackCount >= 3,
      });
      stepOne({ ...st, strike: emergencyStrike });
    }
    return {
      ok: false,
      reason: `dense_midwave_timeout (peakInView=${peakInView}, peakTotal=${peakTotal})`,
    };
  }

  if (scenario === 'gild_fused_combat') {
    // Honest Hot Kiln shopping/locking/rolling loop until a real guardian reaches Gild-Fused (3 pieces).
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 600, startAtTitle: false });
    let kilnVisits = 0;
    let kilnCmdsThisVisit = 0;
    let inKilnLast = false;
    let maxPieces = 1;
    let gildedCombatTicks = 0;
    let waitingActionTicks = 0;
    let kilnRollsThisVisit = 0;

    for (let i = 0; i < 15000; i += 1) {
      const s = a.getSnapshot();
      for (const g of s.guardians || []) {
        if (g.pieces > maxPieces) maxPieces = g.pieces;
      }
      if (s.phase === 'level_up') {
        inKilnLast = false;
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        if (!inKilnLast) {
          kilnVisits += 1;
          kilnCmdsThisVisit = 0;
          kilnRollsThisVisit = 0;
          inKilnLast = true;
        }
        kilnCmdsThisVisit += 1;
        const tray = s.pendingKiln;
        if (!tray || kilnCmdsThisVisit > 20) {
          stepOne({ draftCmd: { type: 'kiln_close' } });
          continue;
        }
        const ownedByKind = new Map();
        for (const g of s.guardians || []) ownedByKind.set(g.kind, g);
        const pieceCost = (s.economy && s.economy.pieceCost) || 6;
        let bestBuyIdx = -1;
        let bestBuyScore = -Infinity;
        let wantLock = false;
        for (let ci = 0; ci < tray.cards.length; ci += 1) {
          const c = tray.cards[ci];
          if (c.sold) continue;
          const owned = ownedByKind.get(c.kind);
          if (owned && owned.pieces >= 3) continue;
          let score = 0;
          if (owned) {
            const nextPieces = Math.min(3, owned.pieces + c.pieces);
            score = nextPieces === 3 ? 160 : 110;
          } else if ((s.guardians || []).length < 4) {
            score = c.pieces === 2 ? 95 : 60;
          } else {
            continue;
          }
          if (s.economy.gold >= c.cost) {
            if (score > bestBuyScore) {
              bestBuyScore = score;
              bestBuyIdx = ci;
            }
          } else if (score >= 110) {
            wantLock = true;
          }
        }
        if (bestBuyIdx >= 0) {
          stepOne({ draftCmd: { type: 'kiln_buy', cardIndex: bestBuyIdx } });
          continue;
        }
        const maxRolls = tray.tier >= 3 ? 5 : 3;
        if (!wantLock && kilnRollsThisVisit < maxRolls && s.economy.gold >= tray.rollCost + pieceCost) {
          kilnRollsThisVisit += 1;
          stepOne({ draftCmd: { type: 'kiln_roll' } });
          continue;
        }
        if (s.economy.shards > 0 && !wantLock && s.economy.gold >= pieceCost) {
          const nonOwned = tray.cards.findIndex((c) => !c.sold && !ownedByKind.has(c.kind));
          if (nonOwned >= 0) {
            stepOne({ draftCmd: { type: 'shard_reroll', cardIndex: nonOwned } });
            continue;
          }
        }
        if (wantLock && !tray.locked) {
          stepOne({ draftCmd: { type: 'kiln_toggle_lock' } });
          continue;
        }
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      inKilnLast = false;
      if (s.phase === 'lost') {
        return {
          ok: false,
          reason: `lost_before_gild_fuse (elapsedSec=${s.elapsedSec.toFixed(1)}, kilnVisits=${kilnVisits}, maxPieces=${maxPieces}, gold=${s.economy.gold}, defeated=${s.hud.totalDefeated})`,
        };
      }
      const hasGildedStanding = (s.guardians || []).some((g) => g.gilded && !g.shattered);
      if (hasGildedStanding) {
        gildedCombatTicks += 1;
        const inView = countInView(s);
        if (gildedCombatTicks >= 10 && inView >= 2) {
          const events = s.simEvents || [];
          const hasActionEvent = events.some(
            (ev) => ev.type === 'chorus_strike' || (ev.type === 'guardian_attack' && ev.gilded === true),
          );
          if (hasActionEvent || waitingActionTicks >= 90) {
            renderNow();
            return meta({ kilnVisits, maxPieces, gildedCombatTicks });
          }
          waitingActionTicks += 1;
        }
      }
      const st = steerCombat(i, s, {
        seekKiln: s.economy && s.economy.kilnHot && (s.economy.gold >= 6 || s.hero.crackCount >= 2 || (s.guardians || []).some((g) => g.shattered)),
        seekDrops: true,
        keepAwayFromWalls: true,
      });
      const fireStrike = s.chorus && s.chorus.readyFull && (
        (hasGildedStanding && gildedCombatTicks >= 10 && countInView(s) >= 2) ||
        i % 34 === 0
      );
      stepOne({ ...st, strike: fireStrike });
    }
    const endSnap = a.getSnapshot();
    return {
      ok: false,
      reason: `gild_fused_timeout (kilnVisits=${kilnVisits}, maxPieces=${maxPieces}, gold=${endSnap.economy.gold}, defeated=${endSnap.hud.totalDefeated})`,
    };
  }

  if (scenario === 'boss_attack_telegraph') {
    // Hold 145..185px from the Boss and suppress Chorus Strikes during windup so its crimson telegraph cone renders cleanly.
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 20, startAtTitle: false });
    let lastBossIntent = null;
    let maxWindupSeen = 0;
    for (let i = 0; i < 4800; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'kiln') {
        const tray = s.pendingKiln;
        const idx = tray ? tray.cards.findIndex((c) => !c.sold && s.economy.gold >= c.cost) : -1;
        if (idx >= 0) stepOne({ draftCmd: { type: 'kiln_buy', cardIndex: idx } });
        else stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'lost') {
        return {
          ok: false,
          reason: `lost_before_boss_telegraph (elapsedSec=${s.elapsedSec.toFixed(1)}, lastBossIntent=${lastBossIntent}, maxWindup=${maxWindupSeen.toFixed(2)})`,
        };
      }
      const bossEntity = s.boss && s.boss.spawned && s.enemies
        ? s.enemies.find((e) => e.role === 'boss')
        : null;
      if (bossEntity) {
        lastBossIntent = bossEntity.intent;
        if (bossEntity.intent === 'windup' && bossEntity.windupProgress01 > maxWindupSeen) {
          maxWindupSeen = bossEntity.windupProgress01;
        }
        const bossInView =
          Math.abs(bossEntity.x - s.hero.x) <= 440 && Math.abs(bossEntity.y - s.hero.y) <= 250;
        const slamTargetInView =
          Math.abs(bossEntity.targetX - s.hero.x) <= 520 && Math.abs(bossEntity.targetY - s.hero.y) <= 310;
        if (
          s.phase === 'playing' &&
          bossEntity.intent === 'windup' &&
          bossEntity.windupProgress01 >= 0.50 &&
          bossEntity.windupProgress01 <= 0.82 &&
          bossInView &&
          slamTargetInView
        ) {
          renderNow();
          return meta();
        }
      }
      const bossWinding = bossEntity && bossEntity.intent === 'windup';
      const st = steerCombat(i, s, {
        seekKiln: !bossEntity && s.hero.crackCount >= 2,
        orbitTarget: bossEntity ? { x: bossEntity.x, y: bossEntity.y } : null,
        orbitMinR: 145,
        orbitMaxR: 185,
        bossRepelR: 128,
        seekDrops: !bossEntity,
      });
      const fireStrike = !bossWinding && !bossEntity && s.chorus && s.chorus.readyFull && i % 30 === 0;
      stepOne({ ...st, strike: fireStrike });
    }
    return {
      ok: false,
      reason: `boss_telegraph_timeout (lastBossIntent=${lastBossIntent}, maxWindup=${maxWindupSeen.toFixed(2)})`,
    };
  }

  return { ok: false, reason: 'unknown_scenario:' + scenario };
}
"""


def capture_uniform_motion_strip(page: Any, out_dir: Path) -> dict[str, Any]:
    """Captures 6 strictly uniform 1.0s-spaced combat frames into a clean 2x3 contact sheet.

    Zero cherry-picking, zero burned-in headers/text overlays.
    """
    page.evaluate(
        """() => {
          const a = window.__SUNGLAZE_RUNNER__;
          a.freezeLoop(true);
          a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
          return { tick: a.getTick() };
        }"""
    )

    slice_ticks = [30, 90, 150, 210, 270, 330]  # 0.5s, 1.5s, 2.5s, 3.5s, 4.5s, 5.5s
    slice_records: list[dict[str, Any]] = []
    frames: list[Image.Image] = []
    tmp_dir = out_dir / ".motion_tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)

    try:
        current_t = 0
        for idx, target_t in enumerate(slice_ticks):
            delta = target_t - current_t
            info = page.evaluate(
                """({ startTick, steps }) => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  const stepOne = (inp) => {
                    const f = {
                      players: [{
                        moveX: 0, moveY: 0, strike: false, togglePause: false,
                        restart: false, bandSelect: 0, interact: false, startRun: false, draftCmd: null,
                        ...inp,
                      }],
                    };
                    if (typeof a.stepTicks === 'function') a.stepTicks(1, f);
                    else a.stepBatch([f]);
                  };
                  for (let k = 0; k < steps; k += 1) {
                    const i = startTick + k;
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') {
                      stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
                      continue;
                    }
                    if (s.phase === 'kiln') {
                      stepOne({ draftCmd: { type: 'kiln_close' } });
                      continue;
                    }
                    if (s.phase === 'lost') return { ok: false, reason: 'lost_in_motion_strip', tick: a.getTick() };
                    const mx = Math.cos(i * 0.045) * 0.8;
                    const my = Math.sin(i * 0.045) * 0.7;
                    stepOne({ moveX: mx, moveY: my, strike: s.chorus && s.chorus.readyFull && i % 60 === 30 });
                  }
                  if (typeof a.renderNow === 'function') a.renderNow();
                  const snap = a.getSnapshot();
                  return { ok: true, tick: a.getTick(), elapsedSec: snap.elapsedSec, stateHash: a.getStateHash() };
                }""",
                {"startTick": current_t, "steps": delta},
            )
            if not info.get("ok"):
                raise RuntimeError(f"Uniform motion strip failed at slice {idx}: {info}")
            current_t = target_t
            slice_path = tmp_dir / f"s_{idx}.png"
            page.screenshot(path=str(slice_path))
            with Image.open(slice_path) as im:
                frames.append(im.convert("RGB").copy())
            slice_records.append(info)

        # Assemble clean 2x3 uniform contact sheet (zero text, zero headers — thin 4px neutral border only)
        # 480x300 (16:10) keeps sheet crisp (1456x612) and safely under the 2 MiB per-file archive cap.
        cell_w, cell_h = 480, 300
        gutter = 4
        cols, rows = 3, 2
        sheet_w = cols * cell_w + (cols + 1) * gutter
        sheet_h = rows * cell_h + (rows + 1) * gutter
        sheet = Image.new("RGB", (sheet_w, sheet_h), (24, 24, 26))

        for idx, frame in enumerate(frames):
            resized = frame.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            c = idx % cols
            r = idx // cols
            x = gutter + c * (cell_w + gutter)
            y = gutter + r * (cell_h + gutter)
            sheet.paste(resized, (x, y))

        out_path = out_dir / "08_motion_strip.png"
        sheet.save(out_path, format="PNG", compress_level=9)
        print(f"[capture] Wrote {out_path} (6 uniform 1.0s slices, zero burned-in headers)")
        return {
            "file": "08_motion_strip.png",
            "scenario": "uniform_motion_strip",
            "viewport": [1280, 800],
            "grid": [cols, rows],
            "slices": slice_records,
        }
    finally:
        for child in tmp_dir.glob("*"):
            child.unlink(missing_ok=True)
        tmp_dir.rmdir()


def attach_capture_error_listeners(page: Any, errors: list[str], tag: str) -> None:
    page.on(
        "console",
        lambda msg: errors.append(f"[{tag}] console.error: {msg.text}")
        if msg.type == "error"
        else None,
    )
    page.on("pageerror", lambda err: errors.append(f"[{tag}] pageerror: {err}"))
    page.on(
        "response",
        lambda res: errors.append(f"[{tag}] http_{res.status}: {res.url}")
        if res.status >= 400
        else None,
    )


def main() -> int:
    if len(sys.argv) > 3 or any(arg in ("-h", "--help") for arg in sys.argv[1:]):
        print("Usage: capture-reel.py [web_dist_dir] [out_dir]", file=sys.stderr)
        return 2 if len(sys.argv) > 3 else 0

    dist_dir = Path(sys.argv[1] if len(sys.argv) >= 2 else "game/apps/web/dist").resolve()
    out_dir = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/studio-raw-captures/reel").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    scenarios_1280 = [
        ("01_title.png", "title"),
        ("02_early_combat.png", "early_combat"),
        ("03_chorus_strike.png", "chorus_strike"),
        ("04_levelup_draft.png", "levelup_draft"),
        ("05_hot_kiln.png", "hot_kiln"),
        ("06_boss_fight.png", "boss_fight"),
        ("09_dense_midwave.png", "dense_midwave"),
        ("10_gild_fused_combat.png", "gild_fused_combat"),
        ("11_boss_attack_telegraph.png", "boss_attack_telegraph"),
    ]

    manifest_entries: list[dict[str, Any]] = []
    errors: list[str] = []
    protocol_hash = None

    try:
        with ConfinedStaticServer(dist_dir) as srv:
            with sync_playwright() as p:
                browser = launch_chromium(p)
                try:
                    # 1280x800 captures + uniform motion strip
                    page = browser.new_page(viewport={"width": 1280, "height": 800})
                    attach_capture_error_listeners(page, errors, "1280x800")
                    page.goto(f"{srv.origin}/", wait_until="networkidle")
                    page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                    page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")
                    protocol_hash = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getProtocolHash()")

                    for filename, scenario in scenarios_1280:
                        info = page.evaluate(DRIVE_SCENARIO_JS, {"scenario": scenario, "viewHalfW": 520, "viewHalfH": 310})
                        if not info.get("ok"):
                            raise RuntimeError(f"Required scenario '{scenario}' failed: {info}")
                        page.screenshot(path=str(out_dir / filename))
                        manifest_entries.append({"file": filename, "viewport": [1280, 800], **info})
                        print(
                            f"[capture] Wrote {out_dir / filename} "
                            f"(phase={info['phase']}, tick={info['tick']}, enemies={info.get('enemyCount')}/{info.get('inViewEnemyCount')} in-view)"
                        )

                    motion_entry = capture_uniform_motion_strip(page, out_dir)
                    manifest_entries.append(motion_entry)
                    page.close()

                    # 1920x1080 widescreen capture (distinct timestamp from 02_early_combat)
                    wide_page = browser.new_page(viewport={"width": 1920, "height": 1080})
                    attach_capture_error_listeners(wide_page, errors, "1920x1080")
                    wide_page.goto(f"{srv.origin}/", wait_until="networkidle")
                    wide_page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                    wide_page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")
                    wide_info = wide_page.evaluate(
                        DRIVE_SCENARIO_JS,
                        {"scenario": "widescreen_combat", "viewHalfW": 780, "viewHalfH": 430},
                    )
                    if not wide_info.get("ok"):
                        raise RuntimeError(f"Required scenario 'widescreen_combat' failed: {wide_info}")
                    wide_path = out_dir / "07_widescreen_16x9.png"
                    wide_page.screenshot(path=str(wide_path))
                    with Image.open(wide_path) as im:
                        im.convert("RGB").save(wide_path, format="PNG", compress_level=9)
                    manifest_entries.append({"file": "07_widescreen_16x9.png", "viewport": [1920, 1080], **wide_info})
                    print(
                        f"[capture] Wrote {out_dir / '07_widescreen_16x9.png'} "
                        f"(phase={wide_info['phase']}, tick={wide_info['tick']}, enemies={wide_info.get('enemyCount')}/{wide_info.get('inViewEnemyCount')} in-view)"
                    )
                    wide_page.close()

                    assert_distinct_captures(manifest_entries, require_all=True)
                finally:
                    browser.close()
    except Exception as exc:
        print(f"[capture] FAIL: {exc}", file=sys.stderr)
        return 1

    if errors:
        print("[capture] FAIL runtime/network errors detected during capture:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    manifest = {
        "schema_version": 2,
        "protocolHash": protocol_hash,
        "burnedInHeaders": False,
        "captures": manifest_entries,
    }
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"[capture] OK — {len(manifest_entries)} clean PNGs + sidecar {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
