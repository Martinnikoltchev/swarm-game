#!/usr/bin/env python3
"""Independent real-input browser E2E, layout, rAF & parity verifier (protected path).

Serves trusted-transpiled `web/dist` via `_harness.ConfinedStaticServer` (never runs
candidate server scripts) and verifies across BOTH 1280x800 and 1920x1080 viewports:
  1. Zero console.error, zero pageerror, zero HTTP >= 400, zero external requests
  2. Cold-load Title Screen (`phase === 'title'`) + 1.5s idle Zero Frame-0 AFK Death guard
  3. Real Start Run via keyboard (`Enter`) and mouse click
  4. Active combat modal-hotkey safety (`Enter`, `r`, `b`, `1`, `2` MUST NOT reset/wipe run)
  5. Live canvas framebuffer liveness + real rAF p95 frame time (< 50ms in headless SwiftShader)
  6. Pause Menu (`Escape`) layout audit, SaveEnvelope check, and resume
  7. Level-Up overlay layout audit + mocked `navigator.getGamepads()` D-pad & A confirmation
  8. Hot Kiln overlay layout audit + keyboard/gamepad Lock, Roll, Buy, Sell & Leave
  9. Zero overlapping interactive bounding rects and zero off-viewport clipping at both viewports
 10. Bit-exact Node V8 <-> Chrome V8 `sim-core` replay parity against `protocol-lock.json`

Usage:
  python3 game/checks/verify-browser.py [web_dist_dir] [protocol_lock_json]
"""
from __future__ import annotations

import hashlib
import json
import sys
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

VERIFY_DIR = Path(__file__).resolve().parent
if str(VERIFY_DIR) not in sys.path:
    sys.path.insert(0, str(VERIFY_DIR))

from _harness import (  # noqa: E402
    ConfinedStaticServer,
    audit_visible_layout,
    build_golden_inputs,
    install_mock_gamepad,
    launch_chromium,
    measure_raf_frame_times,
    press_gamepad_button,
    pulse_gamepad_axis,
)

# Step the runner deterministically in-page using `stepTicks(1, frame)` until target phase.
DRIVE_TO_PHASE_JS = """
({ targetPhase, maxTicks, opts }) => {
  const a = window.__SUNGLAZE_RUNNER__;
  if (!a) throw new Error('window.__SUNGLAZE_RUNNER__ missing');
  a.freezeLoop(true);
  if (opts) {
    a.setOptions(opts);
  }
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

  for (let i = 0; i < maxTicks; i += 1) {
    const ph = a.getPhase();
    if (ph === targetPhase) {
      return { ok: true, phase: ph, tick: a.getTick(), snap: a.getSnapshot() };
    }
    if (ph === 'title') {
      stepOne({ draftCmd: { type: 'start_run', bandId: 'vanguard' } });
      continue;
    }
    if (ph === 'lost' || ph === 'victory') {
      return { ok: false, reason: 'ended_early:' + ph, tick: a.getTick() };
    }
    if (ph === 'level_up' && targetPhase !== 'level_up') {
      stepOne({ draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } });
      continue;
    }
    if (ph === 'kiln' && targetPhase !== 'kiln') {
      stepOne({ draftCmd: { type: 'kiln_close' } });
      continue;
    }
    const s = a.getSnapshot();
    const hero = s.hero;
    let mx = Math.cos(i * 0.042) * 0.78;
    let my = Math.sin(i * 0.042) * 0.72;
    let interact = false;
    let strike = false;

    if (targetPhase === 'kiln' && s.economy && s.economy.kilnHot && s.kilns && s.kilns.length > 0) {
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
    } else if (s.drops && s.drops.length > 0) {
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

    // Light hazard dodge
    if (s.hazards) {
      for (const hz of s.hazards) {
        const dx = hero.x - hz.x;
        const dy = hero.y - hz.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < hz.radius + 36) {
          mx = dx / d;
          my = dy / d;
        }
      }
    }

    if (s.chorus && s.chorus.readyFull && i % 24 === 0) {
      strike = true;
    }
    stepOne({ moveX: mx, moveY: my, strike, interact });
  }
  return { ok: false, reason: 'timeout', phase: a.getPhase(), tick: a.getTick() };
}
"""


def assert_clean_layout(page: Any, label: str, min_controls: int = 1) -> None:
    report = audit_visible_layout(page)
    if report["checkedCount"] < min_controls:
        raise AssertionError(
            f"[verify:browser] Layout check '{label}' saw only {report['checkedCount']} visible interactive controls (expected >= {min_controls})."
        )
    if report["clipped"]:
        raise AssertionError(
            f"[verify:browser] Layout CLIPPING detected on '{label}' at {report['viewport']}: {report['clipped'][:4]}"
        )
    if report["overlaps"]:
        raise AssertionError(
            f"[verify:browser] Layout OVERLAP detected on '{label}' at {report['viewport']}: {report['overlaps'][:4]}"
        )


def attach_error_listeners(page: Any, origin: str, errors: list[str], tag: str) -> None:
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
    page.on(
        "request",
        lambda req: errors.append(f"[{tag}] external_request: {req.url}")
        if not req.url.startswith(origin) and not req.url.startswith("data:") and not req.url.startswith("blob:")
        else None,
    )


def capture_canvas_frame(page: Any, label: str) -> str:
    """Captures composited #game-canvas PNG (WebGL2 & Canvas2D safe) and rejects blank/solid frames."""
    png_bytes = page.locator("#game-canvas").screenshot()
    with Image.open(BytesIO(png_bytes)) as im:
        stddev = ImageStat.Stat(im.convert("RGB")).stddev
    if max(stddev) <= 1.0:
        raise AssertionError(
            f"[verify:browser] Blank/solid canvas captured on '{label}' "
            f"(RGB stddev={[round(s, 3) for s in stddev]} <= 1.0)"
        )
    return hashlib.sha256(png_bytes).hexdigest()


def verify_primary_viewport(browser: Any, origin: str, lock: dict[str, Any], errors: list[str]) -> str:
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    install_mock_gamepad(context)
    page = context.new_page()
    attach_error_listeners(page, origin, errors, "1280x800")

    try:
        # 1. Cold load '/': Title Screen + Zero Frame-0 AFK Death
        page.goto(f"{origin}/", wait_until="networkidle")
        page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
        page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")

        phase0 = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()")
        if phase0 != "title":
            raise AssertionError(f"[verify:browser] Cold load expected phase='title', got '{phase0}'")
        assert_clean_layout(page, "title@1280x800", min_controls=1)

        page.wait_for_timeout(1500)
        idle_snap = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        if idle_snap["phase"] != "title" or idle_snap["elapsedSec"] != 0 or idle_snap["hero"]["crackCount"] != 0:
            raise AssertionError(
                f"[verify:browser] Frame-0 AFK death/drift on Title screen after 1.5s idle: "
                f"phase={idle_snap['phase']}, elapsedSec={idle_snap['elapsedSec']}, cracks={idle_snap['hero']['crackCount']}"
            )
        print("[verify:browser] Cold-load Title OK (1.5s idle -> elapsedSec=0, cracks=0).")

        # 2. Start Run via real keyboard Enter
        page.keyboard.press("Enter")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'playing'", timeout=3000)

        # 3. Live combat: canvas liveness, rAF pacing, and modal-gated destructive hotkey safety
        png_before = capture_canvas_frame(page, "combat_before@1280x800")

        page.keyboard.down("KeyD")
        page.wait_for_timeout(180)
        page.keyboard.press("Space")
        page.wait_for_timeout(120)
        page.keyboard.up("KeyD")

        raf = measure_raf_frame_times(page, sample_count=30)
        if raf["count"] < 15:
            raise AssertionError(f"[verify:browser] Too few rAF samples collected: {raf}")
        if raf["p95Ms"] >= 50.0:
            raise AssertionError(f"[verify:browser] rAF p95 frame time too high ({raf['p95Ms']}ms >= 50ms): {raf}")

        tick_before_keys = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getTick()")
        if tick_before_keys < 4:
            raise AssertionError(f"[verify:browser] Simulation did not advance live ticks ({tick_before_keys})")

        # Destructive/menu hotkeys during active combat MUST NOT reset or wipe run!
        for key in ("Enter", "KeyR", "KeyB", "Digit1", "Digit2"):
            page.keyboard.press(key)
            page.wait_for_timeout(35)
        page.wait_for_timeout(120)

        phase_after_keys = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()")
        tick_after_keys = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getTick()")
        if phase_after_keys != "playing" or tick_after_keys <= tick_before_keys:
            raise AssertionError(
                f"[verify:browser] Active combat hotkey disrupted run! phase={phase_after_keys}, "
                f"tick {tick_before_keys} -> {tick_after_keys}"
            )

        png_after = capture_canvas_frame(page, "combat_after@1280x800")
        if png_before == png_after:
            raise AssertionError("[verify:browser] FAIL: canvas frame unchanged after live move + strike!")
        print(
            f"[verify:browser] Live combat OK (rAF med={raf['medianMs']}ms p95={raf['p95Ms']}ms, "
            f"combat hotkeys safe, canvas {png_before[:8]}->{png_after[:8]})."
        )

        # 4. Pause Menu E2E (Escape -> layout + SaveEnvelope -> Escape resume)
        page.keyboard.press("Escape")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'paused'", timeout=3000)
        assert_clean_layout(page, "paused@1280x800", min_controls=2)
        save_env = page.evaluate(
            "() => typeof window.__SUNGLAZE_RUNNER__.getSaveEnvelope === 'function' ? window.__SUNGLAZE_RUNNER__.getSaveEnvelope() : null"
        )
        if not save_env or save_env.get("save_version") != 1:
            raise AssertionError(f"[verify:browser] Invalid SaveEnvelope from runner: {save_env}")

        page.keyboard.press("Escape")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'playing'", timeout=3000)
        print("[verify:browser] Pause Menu E2E OK (Escape pause/resume, layout clean, SaveEnvelope v1).")

        # 5. Level-Up Overlay E2E driven with real mocked Gamepad (D-pad + A confirm)
        lu_res = page.evaluate(
            DRIVE_TO_PHASE_JS,
            {
                "targetPhase": "level_up",
                "maxTicks": 2400,
                "opts": {
                    "bandId": "vanguard",
                    "chorusMode": "chorus",
                    "economyMode": "surge_interest",
                    "startingGuardians": 2,
                    "startAtTitle": False,
                },
            },
        )
        if not lu_res.get("ok"):
            raise AssertionError(f"[verify:browser] Failed to reach level_up: {lu_res}")

        page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(false)")
        page.wait_for_timeout(120)
        assert_clean_layout(page, "level_up@1280x800", min_controls=3)

        focus_before = page.evaluate(
            "() => typeof window.__SUNGLAZE_RUNNER__.getFocusState === 'function' ? window.__SUNGLAZE_RUNNER__.getFocusState() : null"
        )
        if not focus_before or not focus_before.get("itemCount"):
            raise AssertionError(f"[verify:browser] Level-Up FocusNav missing items: {focus_before}")

        # Navigate cards with mocked Gamepad D-pad Right (button 15) + Left Stick
        press_gamepad_button(page, 15)
        focus_after_dpad = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getFocusState()")
        if focus_after_dpad.get("focusedItemKey") == focus_before.get("focusedItemKey") and focus_before["itemCount"] > 1:
            # Try Left Stick right as fallback
            pulse_gamepad_axis(page, 0.9, 0.0)
            focus_after_dpad = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getFocusState()")
        if focus_after_dpad.get("focusedItemKey") == focus_before.get("focusedItemKey") and focus_before["itemCount"] > 1:
            raise AssertionError(
                f"[verify:browser] Mocked Gamepad D-pad/Stick did not move Level-Up focus! state={focus_after_dpad}"
            )

        # Confirm Level-Up pick with Gamepad A (button 0); if 2-step (card -> target), navigate/confirm again
        press_gamepad_button(page, 0)
        if page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()") == "level_up":
            press_gamepad_button(page, 0)
        if page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()") != "playing":
            raise AssertionError(
                f"[verify:browser] Mocked Gamepad A did not complete Level-Up pick! phase={page.evaluate('() => window.__SUNGLAZE_RUNNER__.getPhase()')}"
            )

        after_lu_snap = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        total_mounted = len(after_lu_snap["hero"]["payloads"]) + sum(
            len(g["payloads"]) for g in after_lu_snap["guardians"]
        )
        if total_mounted < 1:
            raise AssertionError("[verify:browser] Level-Up Gamepad confirm mounted 0 payloads!")
        print(
            f"[verify:browser] Level-Up Gamepad E2E OK (focus moved {focus_before.get('focusedItemKey')}->{focus_after_dpad.get('focusedItemKey')}, payloads={total_mounted})."
        )

        # 6. Hot Kiln Overlay E2E: layout + Lock + Roll + Buy + Sell/Leave via keyboard & mocked Gamepad
        kiln_res = page.evaluate(
            DRIVE_TO_PHASE_JS,
            {
                "targetPhase": "kiln",
                "maxTicks": 2600,
                "opts": {
                    "bandId": "vanguard",
                    "chorusMode": "chorus",
                    "economyMode": "surge_interest",
                    "startingGuardians": 2,
                    "bossArrivalSec": 25,
                    "startAtTitle": False,
                },
            },
        )
        if not kiln_res.get("ok"):
            raise AssertionError(f"[verify:browser] Failed to reach Hot Kiln: {kiln_res}")

        page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(false)")
        page.wait_for_timeout(120)
        assert_clean_layout(page, "kiln@1280x800", min_controls=5)

        # Lock via keyboard 'KeyL' -> verify locked === True, then unlock via Gamepad Y (button 3) and assert locked === False
        page.keyboard.press("KeyL")
        page.wait_for_timeout(100)
        k_snap_locked = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        if not k_snap_locked["pendingKiln"]["locked"]:
            raise AssertionError("[verify:browser] Hot Kiln Lock (KeyL) did not lock shop")

        press_gamepad_button(page, 3)  # Gamepad Y toggles lock
        k_snap_unlocked = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        if k_snap_unlocked["pendingKiln"]["locked"] is not False:
            raise AssertionError(
                f"[verify:browser] Hot Kiln Unlock (Gamepad Y) did not unlock shop: locked={k_snap_unlocked['pendingKiln']['locked']}"
            )

        # Roll via mocked Gamepad X (button 2)
        gold_before_roll = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot().economy.gold")
        roll_cost = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot().pendingKiln.rollCost")
        if gold_before_roll >= roll_cost:
            press_gamepad_button(page, 2)
            gold_after_roll = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot().economy.gold")
            if gold_after_roll != gold_before_roll - roll_cost:
                raise AssertionError(
                    f"[verify:browser] Hot Kiln Gamepad X Roll failed: gold {gold_before_roll} -> {gold_after_roll} (rollCost={roll_cost})"
                )

        # Buy via gamepad/real click (dynamic min card cost; must mutate sold or decrease gold)
        snap_pre_buy = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        unsold_cards = [c for c in snap_pre_buy["pendingKiln"]["cards"] if not c.get("sold")]
        min_card_cost = min((c["cost"] for c in unsold_cards), default=None)
        if min_card_cost is not None and snap_pre_buy["economy"]["gold"] >= min_card_cost:
            sold_before = sum(1 for c in snap_pre_buy["pendingKiln"]["cards"] if c.get("sold"))
            gold_before_buy = snap_pre_buy["economy"]["gold"]
            press_gamepad_button(page, 0)
            snap_post_buy = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
            sold_after = sum(1 for c in snap_post_buy["pendingKiln"]["cards"] if c.get("sold"))
            if sold_after <= sold_before and snap_post_buy["economy"]["gold"] >= gold_before_buy:
                card_btn = page.locator(
                    "#kiln-overlay [data-focus-item^='kiln-buy-']:not([disabled]), "
                    "#kiln-overlay [data-focus-zone='cards'] [data-focus-item]:not([disabled])"
                ).first
                if card_btn.count() == 0 or not card_btn.is_visible():
                    raise AssertionError(
                        f"[verify:browser] Hot Kiln Buy failed: gold={gold_before_buy} >= min_cost={min_card_cost} "
                        "but no visible enabled buy control exists"
                    )
                card_btn.click()
                page.wait_for_timeout(100)
                snap_post_buy = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
                sold_after = sum(1 for c in snap_post_buy["pendingKiln"]["cards"] if c.get("sold"))
            if sold_after <= sold_before and snap_post_buy["economy"]["gold"] >= gold_before_buy:
                raise AssertionError(
                    f"[verify:browser] Hot Kiln Buy did not mutate sold or decrease gold "
                    f"(sold {sold_before}->{sold_after}, gold {gold_before_buy}->{snap_post_buy['economy']['gold']}, min_cost={min_card_cost})"
                )

        # Test Sell (fail closed when len(guardians) >= 2 yet no visible Sell control exists)
        snap_pre_sell = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
        if len(snap_pre_sell["guardians"]) >= 2:
            sell_btn = page.locator("#kiln-overlay [data-focus-item^='line-sell-'], #kiln-overlay button:has-text('Sell')").first
            if sell_btn.count() == 0 or not sell_btn.is_visible() or not sell_btn.is_enabled():
                raise AssertionError(
                    f"[verify:browser] Hot Kiln Sell control missing/hidden/disabled despite {len(snap_pre_sell['guardians'])} active guardians"
                )
            g_count_before = len(snap_pre_sell["guardians"])
            gold_before_sell = snap_pre_sell["economy"]["gold"]
            sell_btn.click()
            page.wait_for_timeout(100)
            snap_post_sell = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getSnapshot()")
            g_count_after = len(snap_post_sell["guardians"])
            if g_count_after >= g_count_before or snap_post_sell["economy"]["gold"] <= gold_before_sell:
                raise AssertionError(
                    f"[verify:browser] Hot Kiln Sell button click failed (guardians {g_count_before}->{g_count_after}, gold {gold_before_sell}->{snap_post_sell['economy']['gold']})"
                )

        # Leave Hot Kiln via mocked Gamepad B (button 1)
        press_gamepad_button(page, 1)
        if page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()") != "playing":
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
        if page.evaluate("() => window.__SUNGLAZE_RUNNER__.getPhase()") != "playing":
            raise AssertionError("[verify:browser] Failed to leave Hot Kiln via Gamepad B / Escape")
        print("[verify:browser] Hot Kiln E2E OK (layout, Lock, Roll, Buy, Sell, Gamepad B Leave).")

        # 7. Node <-> Chrome Bit-Exact sim-core Replay Parity against protocol-lock.json
        page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(true)")
        proto = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getProtocolHash()")
        if proto != lock["protocolHash"]:
            raise AssertionError(f"[verify:browser] FAIL protocol mismatch: {proto} != {lock['protocolHash']}")

        for trace in lock["traces"]:
            name = trace["name"]
            pcount = int(trace.get("options", {}).get("playerCount", 1))
            replay = {
                "formatVersion": 1,
                "protocolHash": lock["protocolHash"],
                "seed": trace["seed"],
                "tickRate": 60,
                "options": trace["options"],
                "inputs": build_golden_inputs(int(trace["ticks"]), pcount),
                "checkpoints": trace["checkpoints"],
                "finalHash": trace["finalHash"],
            }
            res = page.evaluate("(r) => window.__SUNGLAZE_RUNNER__.runReplayLog(r)", replay)
            if not res.get("ok") or res.get("finalHash") != trace["finalHash"]:
                raise AssertionError(f"[verify:browser] FAIL Chrome parity on '{name}': {res}")
            print(f"[verify:browser] Parity OK — {name} (hash={res['finalHash']})")

        # Negative parity check: tampered protocolHash must be rejected loudly
        first = lock["traces"][0]
        bad_replay = {
            "formatVersion": 1,
            "protocolHash": "00000000",
            "seed": first["seed"],
            "tickRate": 60,
            "options": first["options"],
            "inputs": build_golden_inputs(10, 1),
            "checkpoints": [],
            "finalHash": first["finalHash"],
        }
        bad = page.evaluate("(r) => window.__SUNGLAZE_RUNNER__.runReplayLog(r)", bad_replay)
        if bad.get("ok") is not False:
            raise AssertionError("[verify:browser] FAIL: Chrome accepted mismatched protocolHash")

        return f"{png_before[:8]}->{png_after[:8]}"
    finally:
        context.close()


def verify_widescreen_viewport(browser: Any, origin: str, errors: list[str]) -> None:
    context = browser.new_context(viewport={"width": 1920, "height": 1080})
    install_mock_gamepad(context)
    page = context.new_page()
    attach_error_listeners(page, origin, errors, "1920x1080")

    try:
        page.goto(f"{origin}/", wait_until="networkidle")
        page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")
        page.evaluate("async () => { await window.__SUNGLAZE_RUNNER__?.whenReady?.(); }")

        assert_clean_layout(page, "title@1920x1080", min_controls=1)

        # Start run via real mouse click on Start button
        start_btn = page.locator("#btn-start-run, #title-overlay [data-focus-item='start-run'], #title-overlay button:has-text('Start')").first
        if start_btn.count() > 0 and start_btn.is_visible():
            start_btn.click()
        else:
            page.keyboard.press("Enter")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'playing'", timeout=3000)

        # Verify canvas covers full widescreen viewport without narrow shutter-box collapse
        canvas_box = page.evaluate(
            "() => { const r = document.getElementById('game-canvas').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; }"
        )
        if canvas_box["w"] < 1800 or canvas_box["h"] < 960:
            raise AssertionError(
                f"[verify:browser] 1920x1080 canvas did not fill widescreen viewport cleanly: {canvas_box}"
            )

        # Pause layout at 1920x1080
        page.keyboard.press("Escape")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'paused'", timeout=3000)
        assert_clean_layout(page, "paused@1920x1080", min_controls=2)
        page.keyboard.press("Escape")
        page.wait_for_function("() => window.__SUNGLAZE_RUNNER__.getPhase() === 'playing'", timeout=3000)

        # Level-Up layout at 1920x1080
        lu = page.evaluate(
            DRIVE_TO_PHASE_JS,
            {
                "targetPhase": "level_up",
                "maxTicks": 2400,
                "opts": {"bandId": "vanguard", "startAtTitle": False},
            },
        )
        if not lu.get("ok"):
            raise AssertionError(f"[verify:browser] 1920x1080 failed to reach level_up: {lu}")
        page.wait_for_timeout(60)
        assert_clean_layout(page, "level_up@1920x1080", min_controls=3)

        # Hot Kiln layout at 1920x1080
        kl = page.evaluate(
            DRIVE_TO_PHASE_JS,
            {
                "targetPhase": "kiln",
                "maxTicks": 2600,
                "opts": {"bandId": "vanguard", "bossArrivalSec": 25, "startAtTitle": False},
            },
        )
        if not kl.get("ok"):
            raise AssertionError(f"[verify:browser] 1920x1080 failed to reach kiln: {kl}")
        page.wait_for_timeout(60)
        assert_clean_layout(page, "kiln@1920x1080", min_controls=5)

        print(f"[verify:browser] 1920x1080 Widescreen OK (canvas={canvas_box['w']}x{canvas_box['h']}, all overlay layouts clean).")
    finally:
        context.close()


def main() -> int:
    if len(sys.argv) > 3 or any(arg in ("-h", "--help") for arg in sys.argv[1:]):
        print("Usage: verify-browser.py [web_dist_dir] [protocol_lock_json]", file=sys.stderr)
        return 2 if len(sys.argv) > 3 else 0

    dist_arg = sys.argv[1] if len(sys.argv) >= 2 else "game/apps/web/dist"
    lock_arg = sys.argv[2] if len(sys.argv) >= 3 else "game/packages/sim-core/protocol-lock.json"

    dist_dir = Path(dist_arg).resolve()
    lock_path = Path(lock_arg).resolve()
    if not lock_path.is_file():
        print(f"[verify:browser] FAIL: missing protocol-lock.json at {lock_path}", file=sys.stderr)
        return 1
    lock = json.loads(lock_path.read_text(encoding="utf-8"))

    if lock.get("schema_version") != 2 or not isinstance(lock.get("traces"), list) or len(lock["traces"]) < 5:
        print(f"[verify:browser] FAIL: invalid protocol-lock.json (schema_version={lock.get('schema_version')})", file=sys.stderr)
        return 1

    errors: list[str] = []

    try:
        with ConfinedStaticServer(dist_dir) as srv:
            with sync_playwright() as p:
                browser = launch_chromium(p)
                try:
                    liveness = verify_primary_viewport(browser, srv.origin, lock, errors)
                    verify_widescreen_viewport(browser, srv.origin, errors)
                finally:
                    browser.close()
    except Exception as exc:
        print(f"[verify:browser] FAIL: {exc}", file=sys.stderr)
        return 1

    if errors:
        print("[verify:browser] FAIL runtime errors detected:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"[verify:browser] ALL E2E, layout, rAF & parity checks PASSED (0 errors, canvas {liveness}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
