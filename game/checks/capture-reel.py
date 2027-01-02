#!/usr/bin/env python3
"""Unified declarative Reel, 20 Hz Micro-Feel Burst & MP4 Flow capture (protected path).

Consolidates 13 keyframe/overlay captures, a 20 Hz event-triggered Micro-Feel Burst Strip,
and an optional Chrome-native deterministic MP4 flow clip into ONE fast, fail-closed script
using `_harness.ConfinedStaticServer` and `freezeLoop(true)`.

Blind-judging invariants:
- ZERO burned-in headers, watermarks, timestamps, or labels on any captured PNG.
- All scenario metadata (tick, phase, stateHash, elapsedSec, enemy counts, boss/gild
  telemetry, burstOffsets, triggerTick) is written ONLY to sidecar `manifest.json`
  (which `stage-blind.py` never copies into judge directories).
- Fails closed (non-zero exit) if any required semantic scenario fails to reach target
  state or if paired captures duplicate the exact same `(tick, stateHash)`.
- All PNGs are re-encoded cleanly with PIL `compress_level=9, optimize=True`.

Usage:
  python3 game/checks/capture-reel.py [web_dist_dir] [out_dir]
  python3 game/checks/capture-reel.py --dist <dir> --out <dir> [--seed-set dev|holdout] [--mp4]
"""
from __future__ import annotations

import argparse
import base64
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

BURST_OFFSETS = [-3, 0, 3, 6, 10, 15]

SEED_SET_CONFIGS: dict[str, dict[str, Any]] = {
    "dev": {
        "seed": 20261231,
        "defaultBand": "vanguard",
        "angleOffset": 0.0,
        "extraTicks": 0,
    },
    "holdout": {
        "seed": 91042077,
        "defaultBand": "bastion",
        "angleOffset": 0.65,
        "extraTicks": 18,
    },
}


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


def compress_png(path: Path) -> int:
    """Re-saves a captured PNG cleanly as RGB with PIL compress_level=9, optimize=True."""
    with Image.open(path) as im:
        rgb = im.convert("RGB")
        rgb.save(path, format="PNG", compress_level=9, optimize=True)
        size = path.stat().st_size
        # Keep generous headroom under publish-reel's 2 MiB per-file archive limit on noisy 1080p frames
        if size > 1_950_000:
            rgb.point(lambda x: x & 0xFE).save(path, format="PNG", compress_level=9, optimize=True)
            size = path.stat().st_size
    return size


DRIVE_SCENARIO_JS = """
({ scenario, viewHalfW = 520, viewHalfH = 310, seed = 20261231, defaultBand = 'vanguard', angleOffset = 0, extraTicks = 0, tickOffset = 0 }) => {
  const a = window.__SUNGLAZE_RUNNER__;
  if (!a) throw new Error('window.__SUNGLAZE_RUNNER__ missing');
  a.freezeLoop(true);

  let ticksSinceRender = 0;
  const renderNow = () => {
    if (typeof a.renderNow === 'function') a.renderNow();
    ticksSinceRender = 0;
  };

  const setSeedAndOptions = (opts) => {
    if (typeof seed === 'number' && seed > 0 && seed !== 20261231 && typeof a.loadAndPlayReplay === 'function') {
      a.loadAndPlayReplay({
        formatVersion: 1,
        protocolHash: a.getProtocolHash(),
        seed,
        tickRate: 60,
        options: opts,
        inputs: [],
        checkpoints: [],
      });
    }
    a.setOptions(opts);
    ticksSinceRender = 0;
  };

  const stepOne = (playerInput, forceRender = false) => {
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
    ticksSinceRender += 1;
    // Never let dtTicks exceed 24 so camera smoothing never hard-snaps under freezeLoop(true).
    if (forceRender || ticksSinceRender >= 24) {
      renderNow();
    }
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
      bandId: s.bandId,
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
    let mx = Math.cos(i * 0.042 + angleOffset) * 0.78;
    let my = Math.sin(i * 0.042 + angleOffset) * 0.72;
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

    if (s.hazards && !extra.ignoreHazardDodge) {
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

  // Smooth 25-tick camera & renderer warmup right after setOptions on combat scenarios
  const warmupCombat = (ticks = 25, steerOpts = {}) => {
    for (let w = 0; w < ticks; w += 1) {
      const s = a.getSnapshot();
      if (s.phase !== 'playing') break;
      const st = steerCombat(w, s, steerOpts);
      stepOne(st, true);
    }
  };

  const stepJitterOffset = (steerOpts = {}) => {
    for (let jt = 0; jt < tickOffset; jt += 1) {
      const s = a.getSnapshot();
      if (s.phase !== 'playing') break;
      const st = steerCombat(a.getTick(), s, steerOpts);
      stepOne(st, true);
    }
  };

  if (scenario === 'title') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: true });
    renderNow();
    if (a.getPhase() !== 'title') return { ok: false, reason: 'expected title, got ' + a.getPhase() };
    return meta();
  }

  if (scenario === 'early_combat') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    const targetTick = 240 + extraTicks;
    for (let i = 25; i < 480 + extraTicks; i += 1) {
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
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i > 180 && i % 95 === 0 }, i >= targetTick - 5);
      const after = a.getSnapshot();
      if (i >= targetTick && after.enemies.length >= 4 && after.phase === 'playing') {
        stepJitterOffset({ seekDrops: true });
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'early_combat_target_missed' };
  }

  if (scenario === 'widescreen_combat') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, { seekDrops: true, keepAwayFromWalls: true });
    const minSec = 18 + (extraTicks / 60);
    for (let i = 25; i < 2400; i += 1) {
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
      if (after.phase === 'playing' && after.elapsedSec >= minSec && after.enemies.length >= 5) {
        stepJitterOffset({ seekDrops: true, keepAwayFromWalls: true });
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'widescreen_combat_target_missed' };
  }

  if (scenario === 'chorus_strike') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, {});
    const minI = 120 + extraTicks;
    for (let i = 25; i < 520 + extraTicks; i += 1) {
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
      const nearEnemies = s.enemies.filter((e) => Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 195).length;
      const fireStrike = i >= minI && s.chorus && s.chorus.readyFull && nearEnemies >= 2;
      stepOne({ ...st, strike: fireStrike }, fireStrike);
      const after = a.getSnapshot();
      if (fireStrike && after.simEvents && after.simEvents.some((ev) => ev.type === 'chorus_strike')) {
        for (let k = 0; k < 2 + tickOffset; k += 1) {
          if (a.getPhase() !== 'playing') break;
          stepOne({ moveX: st.moveX, moveY: st.moveY }, true);
        }
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'chorus_strike_event_missed' };
  }

  if (scenario === 'levelup_draft') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    for (let i = 25; i < 2400; i += 1) {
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
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 25, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    for (let i = 25; i < 2600; i += 1) {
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
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 20, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    let ticksAfterBoss = 0;
    for (let i = 25; i < 3600; i += 1) {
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
        if (ticksAfterBoss >= 90 + extraTicks && bossInView) {
          stepJitterOffset({ seekTarget: bossEntity ? { x: bossEntity.x, y: bossEntity.y } : null });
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
    // Honest midwave combat: real guardian upgrades and real Chorus Strikes while kiting wide.
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, { keepAwayFromWalls: true });
    let peakInView = 0;
    let peakTotal = 0;
    const minSec = 40 + (extraTicks / 60);
    for (let i = 25; i < 8400; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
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
      if (s.phase === 'playing' && s.elapsedSec >= minSec && inView >= 8) {
        stepJitterOffset({ keepAwayFromWalls: true, enemyRepelR: 100 });
        renderNow();
        return meta({ peakInView, peakTotal });
      }
      const nearEnemies = (s.enemies || []).filter((e) => Math.hypot(e.x - s.hero.x, e.y - s.hero.y) < 230).length;
      const realisticStrike = Boolean(
        s.chorus && s.chorus.readyFull && (
          (s.hero.crackCount >= 2 && i % 20 === 0) ||
          (nearEnemies >= 2 && i % 44 === 0)
        )
      );
      const st = steerCombat(i, s, {
        keepAwayFromWalls: true,
        enemyRepelR: 100,
        seekKiln: s.hero.crackCount >= 3,
      });
      stepOne({ ...st, strike: realisticStrike });
    }
    return {
      ok: false,
      reason: `dense_midwave_timeout (peakInView=${peakInView}, peakTotal=${peakTotal})`,
    };
  }

  if (scenario === 'gild_fused_combat') {
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 600, startAtTitle: false });
    warmupCombat(25, { seekDrops: true, keepAwayFromWalls: true });
    let kilnVisits = 0;
    let kilnCmdsThisVisit = 0;
    let inKilnLast = false;
    let maxPieces = 1;
    let gildedCombatTicks = 0;
    let waitingActionTicks = 0;
    let kilnRollsThisVisit = 0;

    for (let i = 25; i < 16000; i += 1) {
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
            stepJitterOffset({ seekDrops: true, keepAwayFromWalls: true });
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
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 20, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    let lastBossIntent = null;
    let maxWindupSeen = 0;
    for (let i = 25; i < 4800; i += 1) {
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
          stepJitterOffset({ orbitTarget: { x: bossEntity.x, y: bossEntity.y }, orbitMinR: 145, orbitMaxR: 185 });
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

  if (scenario === 'bastion_sideboard') {
    // Bastion band in Hot Kiln with >= 1 guardian explicitly stored in the Reserve Shelf (Sideboard).
    setSeedAndOptions({ bandId: 'bastion', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 25, startAtTitle: false });
    warmupCombat(25, { seekDrops: true });
    for (let i = 25; i < 3200; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'kiln' && s.pendingKiln) {
        const hasSbGuardian = (s.sideboard || []).some((sl) => sl.kind === 'guardian');
        if (hasSbGuardian) {
          renderNow();
          return meta({
            sideboardGuardians: (s.sideboard || []).filter((sl) => sl.kind === 'guardian').map((sl) => sl.guardian.kind),
          });
        }
        const ownedKinds = new Set((s.guardians || []).map((g) => g.kind));
        const unownedIdx = s.pendingKiln.cards.findIndex(
          (c) => !c.sold && !ownedKinds.has(c.kind) && s.economy.gold >= c.cost,
        );
        if (unownedIdx >= 0) {
          stepOne({ draftCmd: { type: 'kiln_buy', cardIndex: unownedIdx, toSideboard: true } }, true);
          const after = a.getSnapshot();
          if (after.phase === 'kiln' && (after.sideboard || []).some((sl) => sl.kind === 'guardian')) {
            renderNow();
            return meta({
              sideboardGuardians: (after.sideboard || []).filter((sl) => sl.kind === 'guardian').map((sl) => sl.guardian.kind),
            });
          }
          continue;
        }
        if (s.economy.gold >= s.pendingKiln.rollCost + 6) {
          stepOne({ draftCmd: { type: 'kiln_roll' } }, true);
          continue;
        }
        // Not enough gold or no unowned card on this visit: leave and earn more gold
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, true) });
        continue;
      }
      if (s.phase === 'lost') return { ok: false, reason: 'lost_before_bastion_sideboard' };
      const st = steerCombat(i, s, { seekKiln: s.economy && s.economy.gold >= 6, seekDrops: true });
      stepOne({ ...st, strike: s.chorus && s.chorus.readyFull && i % 28 === 0 });
    }
    return { ok: false, reason: 'bastion_sideboard_timeout' };
  }

  if (scenario === 'hero_lost') {
    // Real defeat screen: drive Hero directly into nearby enemies/swarmers without dodging until phase === 'lost'.
    setSeedAndOptions({ bandId: defaultBand, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false });
    warmupCombat(25, { ignoreEnemyRepel: true, ignoreHazardDodge: true });
    for (let i = 25; i < 6000; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'lost') {
        renderNow();
        return meta({ lossCause: s.hud ? s.hud.lossCause : null });
      }
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: pickLevelUpSafe(s, false) });
        continue;
      }
      if (s.phase === 'kiln') {
        stepOne({ draftCmd: { type: 'kiln_close' } });
        continue;
      }
      let target = null;
      let bestD = Infinity;
      for (const e of s.enemies || []) {
        const d = Math.hypot(e.x - s.hero.x, e.y - s.hero.y);
        const weight = e.role === 'swarmer' ? d * 0.85 : d;
        if (weight < bestD) { bestD = weight; target = e; }
      }
      const st = steerCombat(i, s, {
        seekTarget: target ? { x: target.x, y: target.y } : null,
        ignoreEnemyRepel: true,
        ignoreHazardDodge: true,
      });
      stepOne({ moveX: st.moveX, moveY: st.moveY, strike: false, interact: false });
    }
    return { ok: false, reason: 'hero_lost_timeout' };
  }

  return { ok: false, reason: 'unknown_scenario:' + scenario };
}
"""


def capture_micro_feel_burst_strip(
    page: Any,
    out_dir: Path,
    seed_cfg: dict[str, Any],
    tick_offset: int = 0,
) -> dict[str, Any]:
    """Captures a 20 Hz event-triggered Micro-Feel Burst Strip across an intentional Chorus Strike.

    6 crisp frames at `t0-3, t0, t0+3, t0+6, t0+10, t0+15` ticks into a clean 2x3 contact sheet
    with zero burned-in headers and PIL compress_level=9.
    """
    tmp_dir = out_dir / ".motion_tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    seed = int(seed_cfg["seed"])
    band = str(seed_cfg["defaultBand"])
    angle_offset = float(seed_cfg["angleOffset"])
    extra_ticks = int(seed_cfg["extraTicks"])

    try:
        for attempt in range(3):
            min_trigger_i = 130 + extra_ticks + tick_offset + attempt * 95
            prep = page.evaluate(
                """({ seed, band, angleOffset, minTriggerI }) => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.freezeLoop(true);
                  const opts = {
                    bandId: band, chorusMode: 'chorus', economyMode: 'surge_interest',
                    startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false,
                  };
                  if (seed !== 20261231 && typeof a.loadAndPlayReplay === 'function') {
                    a.loadAndPlayReplay({
                      formatVersion: 1, protocolHash: a.getProtocolHash(), seed,
                      tickRate: 60, options: opts, inputs: [], checkpoints: [],
                    });
                  }
                  a.setOptions(opts);

                  const stepOne = (inp, doRender = false) => {
                    const f = {
                      players: [{
                        moveX: 0, moveY: 0, strike: false, togglePause: false,
                        restart: false, bandSelect: 0, interact: false, startRun: false, draftCmd: null,
                        ...inp,
                      }],
                    };
                    if (typeof a.stepTicks === 'function') a.stepTicks(1, f);
                    else a.stepBatch([f]);
                    if (doRender && typeof a.renderNow === 'function') a.renderNow();
                  };

                  // 25-tick smooth camera/stride warmup
                  for (let w = 0; w < 25; w += 1) {
                    const mx = Math.cos(w * 0.042 + angleOffset) * 0.80;
                    const my = Math.sin(w * 0.042 + angleOffset) * 0.72;
                    stepOne({ moveX: mx, moveY: my }, true);
                  }

                  for (let i = 25; i < 900; i += 1) {
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') {
                      stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }, true);
                      continue;
                    }
                    if (s.phase === 'kiln') {
                      stepOne({ draftCmd: { type: 'kiln_close' } }, true);
                      continue;
                    }
                    if (s.phase === 'lost') return { ok: false, reason: 'lost_before_burst', tick: a.getTick() };

                    const nearCount = (s.enemies || []).filter(
                      (e) => Math.hypot(e.x - s.hero.x, e.y - s.hero.y) <= 195
                    ).length;
                    const xpGap = s.economy ? (s.economy.nextLevelXp - s.economy.xp) : 99;
                    const mx = Math.cos(i * 0.045 + angleOffset) * 0.84;
                    const my = Math.sin(i * 0.045 + angleOffset) * 0.74;

                    if (
                      i >= minTriggerI &&
                      s.phase === 'playing' &&
                      s.chorus &&
                      s.chorus.readyFull &&
                      nearCount >= (i > 340 ? 1 : 2) &&
                      (xpGap >= 2 || i > 320)
                    ) {
                      if (typeof a.renderNow === 'function') a.renderNow();
                      const snap = a.getSnapshot();
                      return {
                        ok: true,
                        preTick: a.getTick(),
                        triggerTick: a.getTick() + 3,
                        elapsedSec: snap.elapsedSec,
                        stateHash: a.getStateHash(),
                        strideX: mx,
                        strideY: my,
                        nearCount,
                      };
                    }

                    // Render every 16 ticks, and every tick within 30 ticks of the trigger window
                    const smooth = (i >= minTriggerI - 30) || (i % 16 === 0);
                    const keepReady = i >= minTriggerI - 24;
                    stepOne({ moveX: mx, moveY: my, strike: !keepReady && s.chorus && s.chorus.readyFull && i % 95 === 0 }, smooth);
                  }
                  return { ok: false, reason: 'burst_trigger_window_missed', tick: a.getTick() };
                }""",
                {
                    "seed": seed,
                    "band": band,
                    "angleOffset": angle_offset,
                    "minTriggerI": min_trigger_i,
                },
            )
            if not prep.get("ok"):
                raise RuntimeError(f"20 Hz burst strip prep failed: {prep}")

            trigger_tick = int(prep["triggerTick"])
            stride_x = float(prep["strideX"])
            stride_y = float(prep["strideY"])

            frames: list[Image.Image] = []
            slice_records: list[dict[str, Any]] = []
            interrupted = False

            # Capture Frame 0 (offset = -3, tick = t0 - 3)
            p0 = tmp_dir / "s_0.png"
            page.screenshot(path=str(p0))
            with Image.open(p0) as im:
                frames.append(im.convert("RGB").copy())
            slice_records.append(
                {
                    "offset": BURST_OFFSETS[0],
                    "tick": int(prep["preTick"]),
                    "elapsedSec": prep["elapsedSec"],
                    "stateHash": prep["stateHash"],
                    "chorusStrikeEvent": False,
                }
            )

            prev_off = BURST_OFFSETS[0]
            strike_confirmed = False
            for idx, off in enumerate(BURST_OFFSETS[1:], start=1):
                steps = off - prev_off
                fire_on_last = off == 0
                info = page.evaluate(
                    """({ steps, fireOnLast, strideX, strideY }) => {
                      const a = window.__SUNGLAZE_RUNNER__;
                      let sawStrike = false;
                      for (let k = 0; k < steps; k += 1) {
                        const isLast = k === steps - 1;
                        const s = a.getSnapshot();
                        if (s.phase !== 'playing') {
                          return { ok: false, interrupted: true, phase: s.phase, tick: a.getTick() };
                        }
                        const f = {
                          players: [{
                            moveX: strideX, moveY: strideY, strike: Boolean(fireOnLast && isLast),
                            togglePause: false, restart: false, bandSelect: 0, interact: false,
                            startRun: false, draftCmd: null,
                          }],
                        };
                        if (typeof a.stepTicks === 'function') a.stepTicks(1, f);
                        else a.stepBatch([f]);
                        const after = a.getSnapshot();
                        if (after.simEvents && after.simEvents.some((ev) => ev.type === 'chorus_strike')) {
                          sawStrike = true;
                        }
                        if (typeof a.renderNow === 'function') a.renderNow();
                      }
                      const snap = a.getSnapshot();
                      return {
                        ok: snap.phase === 'playing',
                        interrupted: snap.phase !== 'playing',
                        phase: snap.phase,
                        tick: a.getTick(),
                        elapsedSec: snap.elapsedSec,
                        stateHash: a.getStateHash(),
                        chorusStrikeEvent: sawStrike,
                      };
                    }""",
                    {
                        "steps": steps,
                        "fireOnLast": fire_on_last,
                        "strideX": stride_x,
                        "strideY": stride_y,
                    },
                )
                if not info.get("ok"):
                    interrupted = True
                    break
                if fire_on_last and info.get("chorusStrikeEvent"):
                    strike_confirmed = True
                prev_off = off
                sp = tmp_dir / f"s_{idx}.png"
                page.screenshot(path=str(sp))
                with Image.open(sp) as im:
                    frames.append(im.convert("RGB").copy())
                slice_records.append(
                    {
                        "offset": off,
                        "tick": int(info["tick"]),
                        "elapsedSec": info["elapsedSec"],
                        "stateHash": info["stateHash"],
                        "chorusStrikeEvent": bool(info.get("chorusStrikeEvent")),
                    }
                )

            if not interrupted and strike_confirmed and len(frames) == len(BURST_OFFSETS):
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
                    sheet.paste(resized, (gutter + c * (cell_w + gutter), gutter + r * (cell_h + gutter)))
                out_path = out_dir / "08_motion_strip.png"
                sheet.save(out_path, format="PNG", compress_level=9, optimize=True)
                kb = out_path.stat().st_size / 1024.0
                print(
                    f"[capture] Wrote {out_path} (20 Hz Micro-Feel Burst @ t0={trigger_tick}, "
                    f"offsets={BURST_OFFSETS}, {kb:.1f} KB, zero burned-in headers)"
                )
                return {
                    "file": "08_motion_strip.png",
                    "scenario": "micro_feel_burst_strip",
                    "viewport": [1280, 800],
                    "grid": [cols, rows],
                    "burstOffsets": list(BURST_OFFSETS),
                    "triggerTick": trigger_tick,
                    "slices": slice_records,
                }

        raise RuntimeError("20 Hz Micro-Feel Burst Strip failed after 3 attempts (interrupted or chorus_strike not confirmed)")
    finally:
        for child in tmp_dir.glob("*"):
            child.unlink(missing_ok=True)
        tmp_dir.rmdir()


def capture_flow_clip_mp4(
    page: Any,
    out_dir: Path,
    seed_cfg: dict[str, Any],
    tick_offset: int = 0,
) -> dict[str, Any]:
    """Records a ~3s deterministic macro flow clip via Chrome native MediaRecorder('video/mp4') + captureStream(0)."""
    res = page.evaluate(
        """async ({ seed, band, angleOffset, extraTicks, tickOffset }) => {
          const a = window.__SUNGLAZE_RUNNER__;
          const canvas = document.getElementById('game-canvas');
          if (!a || !canvas) throw new Error('Missing runner or #game-canvas');
          if (typeof MediaRecorder === 'undefined') throw new Error('MediaRecorder unavailable');

          const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'];
          const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m));
          if (!mimeType) throw new Error('Browser does not support native video/mp4 MediaRecorder');

          a.freezeLoop(true);
          const opts = {
            bandId: band, chorusMode: 'chorus', economyMode: 'surge_interest',
            startingGuardians: 2, bossArrivalSec: 300, startAtTitle: false,
          };
          if (seed !== 20261231 && typeof a.loadAndPlayReplay === 'function') {
            a.loadAndPlayReplay({
              formatVersion: 1, protocolHash: a.getProtocolHash(), seed,
              tickRate: 60, options: opts, inputs: [], checkpoints: [],
            });
          }
          a.setOptions(opts);

          const stepOne = (inp, doRender = false) => {
            const f = {
              players: [{
                moveX: 0, moveY: 0, strike: false, togglePause: false,
                restart: false, bandSelect: 0, interact: false, startRun: false, draftCmd: null,
                ...inp,
              }],
            };
            if (typeof a.stepTicks === 'function') a.stepTicks(1, f);
            else a.stepBatch([f]);
            if (doRender && typeof a.renderNow === 'function') a.renderNow();
          };

          // 25-tick smooth camera warmup + advance to active wave before starting MP4 capture
          const preTicks = 120 + extraTicks + tickOffset;
          for (let i = 0; i < preTicks; i += 1) {
            const s = a.getSnapshot();
            if (s.phase === 'level_up') {
              stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }, true);
              continue;
            }
            if (s.phase === 'kiln') {
              stepOne({ draftCmd: { type: 'kiln_close' } }, true);
              continue;
            }
            const mx = Math.cos(i * 0.042 + angleOffset) * 0.78;
            const my = Math.sin(i * 0.042 + angleOffset) * 0.72;
            const doRender = i < 25 || i >= preTicks - 25 || i % 16 === 0;
            stepOne({ moveX: mx, moveY: my }, doRender);
          }

          const stream = canvas.captureStream(0);
          const track = stream.getVideoTracks()[0];
          if (!track || typeof track.requestFrame !== 'function') {
            throw new Error('canvas.captureStream(0) video track missing requestFrame()');
          }

          const chunks = [];
          const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_000_000 });
          const done = new Promise((resolve, reject) => {
            rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
            rec.onerror = (ev) => reject(ev.error || new Error('MediaRecorder error'));
            rec.onstop = () => resolve();
          });

          const startTick = a.getTick();
          const totalFrames = 90; // 90 frames @ 30fps (2 sim ticks/frame = 180 ticks = 3.0s)
          const ticksPerFrame = 2;
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

          rec.start();
          if (typeof a.renderNow === 'function') a.renderNow();
          track.requestFrame();

          for (let fr = 0; fr < totalFrames; fr += 1) {
            for (let t = 0; t < ticksPerFrame; t += 1) {
              const s = a.getSnapshot();
              if (s.phase === 'level_up') {
                stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }, false);
                continue;
              }
              if (s.phase === 'kiln') {
                stepOne({ draftCmd: { type: 'kiln_close' } }, false);
                continue;
              }
              if (s.phase === 'lost') break;
              const ti = a.getTick();
              const mx = Math.cos(ti * 0.042 + angleOffset) * 0.80;
              const my = Math.sin(ti * 0.042 + angleOffset) * 0.72;
              const fireStrike = Boolean(s.chorus && s.chorus.readyFull && (fr === 28 || fr === 68));
              stepOne({ moveX: mx, moveY: my, strike: fireStrike }, false);
            }
            if (typeof a.renderNow === 'function') a.renderNow();
            track.requestFrame();
            await sleep(33);
          }

          const endTick = a.getTick();
          rec.stop();
          await done;
          track.stop();

          const blob = new Blob(chunks, { type: mimeType });
          const buf = new Uint8Array(await blob.arrayBuffer());
          let bin = '';
          const step = 0x8000;
          for (let i = 0; i < buf.length; i += step) {
            bin += String.fromCharCode(...buf.subarray(i, i + step));
          }
          return {
            mimeType,
            bytesBase64: btoa(bin),
            byteLength: buf.length,
            frames: totalFrames,
            startTick,
            endTick,
            durationSec: Number(((endTick - startTick) / 60).toFixed(2)),
          };
        }""",
        {
            "seed": int(seed_cfg["seed"]),
            "band": str(seed_cfg["defaultBand"]),
            "angleOffset": float(seed_cfg["angleOffset"]),
            "extraTicks": int(seed_cfg["extraTicks"]),
            "tickOffset": int(tick_offset),
        },
    )

    raw = base64.b64decode(res["bytesBase64"])
    if len(raw) < 4096 or raw[4:8] != b"ftyp":
        raise RuntimeError(
            f"Captured flow_clip.mp4 invalid (bytes={len(raw)}, magic={raw[4:8]!r}, mime={res.get('mimeType')})"
        )
    mp4_path = out_dir / "flow_clip.mp4"
    mp4_path.write_bytes(raw)
    print(
        f"[capture] Wrote {mp4_path} ({len(raw) / 1024.0:.1f} KB, "
        f"{res['frames']} frames, ticks {res['startTick']}..{res['endTick']}, {res['mimeType']})"
    )
    return {
        "file": "flow_clip.mp4",
        "mimeType": res["mimeType"],
        "bytes": len(raw),
        "frames": res["frames"],
        "startTick": res["startTick"],
        "endTick": res["endTick"],
        "durationSec": res["durationSec"],
    }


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


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Capture 13-PNG blind-judging Reel, 20 Hz Micro-Feel Burst Strip, and optional MP4 flow clip."
    )
    parser.add_argument("pos_dist", nargs="?", default=None, help="Positional web_dist_dir (backwards-compatible).")
    parser.add_argument("pos_out", nargs="?", default=None, help="Positional out_dir (backwards-compatible).")
    parser.add_argument("--dist", dest="opt_dist", default=None, help="Path to built game/apps/web/dist directory.")
    parser.add_argument("--out", dest="opt_out", default=None, help="Output directory for captured PNGs + manifest.")
    parser.add_argument(
        "--seed-set",
        choices=("dev", "holdout"),
        default="dev",
        help="Deterministic capture variant: dev (default) or holdout.",
    )
    parser.add_argument(
        "--mp4",
        action="store_true",
        help="Also capture a ~3s deterministic macro flow clip to <out_dir>/flow_clip.mp4.",
    )
    parser.add_argument(
        "--tick-offset",
        type=int,
        default=0,
        help="Optional harmless tick offset for VoirDire jitter calibration (default: 0).",
    )
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args(sys.argv[1:])
    dist_arg = args.opt_dist or args.pos_dist or "game/apps/web/dist"
    out_arg = args.opt_out or args.pos_out or "/tmp/studio-raw-captures/reel"

    dist_dir = Path(dist_arg).resolve()
    out_dir = Path(out_arg).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    seed_cfg = SEED_SET_CONFIGS[args.seed_set]
    tick_offset = max(0, int(args.tick_offset))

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
        ("12_bastion_sideboard.png", "bastion_sideboard"),
        ("13_hero_lost.png", "hero_lost"),
    ]

    manifest_entries: list[dict[str, Any]] = []
    errors: list[str] = []
    protocol_hash = None
    flow_clip_meta: dict[str, Any] | None = None

    try:
        with ConfinedStaticServer(dist_dir) as srv:
            with sync_playwright() as p:
                browser = launch_chromium(p)
                try:
                    # 1280x800 captures + 20 Hz Micro-Feel Burst Strip (+ optional MP4 clip)
                    page = browser.new_page(viewport={"width": 1280, "height": 800})
                    attach_capture_error_listeners(page, errors, "1280x800")
                    page.goto(f"{srv.origin}/", wait_until="networkidle")
                    page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                    page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")
                    protocol_hash = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getProtocolHash()")

                    for filename, scenario in scenarios_1280:
                        info = page.evaluate(
                            DRIVE_SCENARIO_JS,
                            {
                                "scenario": scenario,
                                "viewHalfW": 520,
                                "viewHalfH": 310,
                                "seed": seed_cfg["seed"],
                                "defaultBand": seed_cfg["defaultBand"],
                                "angleOffset": seed_cfg["angleOffset"],
                                "extraTicks": seed_cfg["extraTicks"],
                                "tickOffset": tick_offset,
                            },
                        )
                        if not info.get("ok"):
                            raise RuntimeError(f"Required scenario '{scenario}' failed: {info}")
                        out_path = out_dir / filename
                        page.screenshot(path=str(out_path))
                        size_bytes = compress_png(out_path)
                        manifest_entries.append({"file": filename, "viewport": [1280, 800], **info})
                        print(
                            f"[capture] Wrote {out_path} ({size_bytes / 1024.0:.1f} KB, "
                            f"phase={info['phase']}, tick={info['tick']}, "
                            f"enemies={info.get('enemyCount')}/{info.get('inViewEnemyCount')} in-view)"
                        )

                    motion_entry = capture_micro_feel_burst_strip(page, out_dir, seed_cfg, tick_offset=tick_offset)
                    manifest_entries.append(motion_entry)

                    if args.mp4:
                        flow_clip_meta = capture_flow_clip_mp4(page, out_dir, seed_cfg, tick_offset=tick_offset)

                    page.close()

                    # 1920x1080 widescreen capture (distinct timestamp from 02_early_combat)
                    wide_page = browser.new_page(viewport={"width": 1920, "height": 1080})
                    attach_capture_error_listeners(wide_page, errors, "1920x1080")
                    wide_page.goto(f"{srv.origin}/", wait_until="networkidle")
                    wide_page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                    wide_page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")
                    wide_info = wide_page.evaluate(
                        DRIVE_SCENARIO_JS,
                        {
                            "scenario": "widescreen_combat",
                            "viewHalfW": 780,
                            "viewHalfH": 430,
                            "seed": seed_cfg["seed"],
                            "defaultBand": seed_cfg["defaultBand"],
                            "angleOffset": seed_cfg["angleOffset"],
                            "extraTicks": seed_cfg["extraTicks"],
                            "tickOffset": tick_offset,
                        },
                    )
                    if not wide_info.get("ok"):
                        raise RuntimeError(f"Required scenario 'widescreen_combat' failed: {wide_info}")
                    wide_path = out_dir / "07_widescreen_16x9.png"
                    wide_page.screenshot(path=str(wide_path))
                    wide_size = compress_png(wide_path)
                    manifest_entries.append({"file": "07_widescreen_16x9.png", "viewport": [1920, 1080], **wide_info})
                    print(
                        f"[capture] Wrote {wide_path} ({wide_size / 1024.0:.1f} KB, "
                        f"phase={wide_info['phase']}, tick={wide_info['tick']}, "
                        f"enemies={wide_info.get('enemyCount')}/{wide_info.get('inViewEnemyCount')} in-view)"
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

    manifest_entries.sort(key=lambda e: str(e.get("file", "")))
    manifest: dict[str, Any] = {
        "schema_version": 2,
        "protocolHash": protocol_hash,
        "seedSet": args.seed_set,
        "seed": seed_cfg["seed"],
        "tickOffset": tick_offset,
        "burnedInHeaders": False,
        "captures": manifest_entries,
    }
    if flow_clip_meta is not None:
        manifest["flowClip"] = flow_clip_meta
    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    total_png_bytes = sum((out_dir / str(e["file"])).stat().st_size for e in manifest_entries)
    print(
        f"[capture] OK — {len(manifest_entries)} clean PNGs ({total_png_bytes / (1024 * 1024):.2f} MiB, "
        f"seedSet={args.seed_set}) + sidecar {manifest_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
