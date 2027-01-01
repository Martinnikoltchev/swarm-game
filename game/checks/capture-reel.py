#!/usr/bin/env python3
"""Unified declarative Reel & Motion Strip capture for blind evaluation (protected path).

Consolidates keyframe capture and uniform time-sliced motion capture into ONE fast (<30s),
fail-closed script using `_harness.ConfinedStaticServer` and `freezeLoop(true)`.

Blind-judging invariants:
- ZERO burned-in headers, watermarks, timestamps, or labels on any captured PNG.
- All scenario metadata (tick, phase, stateHash, elapsedSec) is written ONLY to sidecar
  `manifest.json` (which `stage-blind.py` never copies into judge directories).
- Motion strip uses strictly uniform time slices (never cherry-picking best frames).
- Fails closed (non-zero exit) if any required semantic scenario fails to reach target state.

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


DRIVE_SCENARIO_JS = """
({ scenario }) => {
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

  const meta = () => {
    const s = a.getSnapshot();
    return {
      ok: true,
      scenario,
      phase: a.getPhase(),
      tick: a.getTick(),
      elapsedSec: s.elapsedSec,
      stateHash: a.getStateHash(),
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
        if (d < hz.radius + 40) {
          mx = dx / d;
          my = dy / d;
        }
      }
    }
    if (s.enemies && !extra.ignoreEnemyRepel) {
      for (const e of s.enemies) {
        const dx = hero.x - e.x;
        const dy = hero.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const repelR = e.role === 'boss' ? 120 : 85;
        if (d < repelR) {
          mx = dx / d;
          my = dy / d;
          break;
        }
      }
    }
    return { moveX: mx, moveY: my, interact };
  };

  if (scenario === 'title') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, startAtTitle: true });
    renderNow();
    if (a.getPhase() !== 'title') return { ok: false, reason: 'expected title, got ' + a.getPhase() };
    return meta();
  }

  if (scenario === 'early_combat' || scenario === 'widescreen_combat') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, startAtTitle: false });
    for (let i = 0; i < 420; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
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

  if (scenario === 'chorus_strike') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, startAtTitle: false });
    for (let i = 0; i < 420; i += 1) {
      const s = a.getSnapshot();
      if (s.phase === 'level_up') {
        stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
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
        // Step 2 more ticks so strike wave VFX expands cleanly on screen
        stepOne({ moveX: st.moveX, moveY: st.moveY });
        stepOne({ moveX: st.moveX, moveY: st.moveY });
        renderNow();
        return meta();
      }
    }
    return { ok: false, reason: 'chorus_strike_event_missed' };
  }

  if (scenario === 'levelup_draft') {
    a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, startAtTitle: false });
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
        stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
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
        stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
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

  return { ok: false, reason: 'unknown_scenario:' + scenario };
}
"""


def capture_uniform_motion_strip(page: Any, out_dir: Path) -> dict[str, Any]:
    """Captures 6 strictly uniform 1.0s-spaced combat frames into a clean 2x3 contact sheet.

    Zero cherry-picking, zero burned-in headers/text overlays.
    """
    init_meta = page.evaluate(
        """() => {
          const a = window.__SUNGLAZE_RUNNER__;
          a.freezeLoop(true);
          a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 135, startAtTitle: false });
          return { tick: a.getTick() };
        }"""
    )
    _ = init_meta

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
        cell_w, cell_h = 640, 400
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
        sheet.save(out_path, format="PNG")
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
                        info = page.evaluate(DRIVE_SCENARIO_JS, {"scenario": scenario})
                        if not info.get("ok"):
                            raise RuntimeError(f"Required scenario '{scenario}' failed: {info}")
                        page.screenshot(path=str(out_dir / filename))
                        manifest_entries.append({"file": filename, "viewport": [1280, 800], **info})
                        print(f"[capture] Wrote {out_dir / filename} (phase={info['phase']}, tick={info['tick']})")

                    motion_entry = capture_uniform_motion_strip(page, out_dir)
                    manifest_entries.append(motion_entry)
                    page.close()

                    # 1920x1080 widescreen capture
                    wide_page = browser.new_page(viewport={"width": 1920, "height": 1080})
                    attach_capture_error_listeners(wide_page, errors, "1920x1080")
                    wide_page.goto(f"{srv.origin}/", wait_until="networkidle")
                    wide_page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
                    wide_page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")
                    wide_info = wide_page.evaluate(DRIVE_SCENARIO_JS, {"scenario": "widescreen_combat"})
                    if not wide_info.get("ok"):
                        raise RuntimeError(f"Required scenario 'widescreen_combat' failed: {wide_info}")
                    wide_page.screenshot(path=str(out_dir / "07_widescreen_16x9.png"))
                    manifest_entries.append({"file": "07_widescreen_16x9.png", "viewport": [1920, 1080], **wide_info})
                    print(f"[capture] Wrote {out_dir / '07_widescreen_16x9.png'} (phase={wide_info['phase']}, tick={wide_info['tick']})")
                    wide_page.close()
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
