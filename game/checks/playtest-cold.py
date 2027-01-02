#!/usr/bin/env python3
"""Cold-Eyes Interactive Browser Playtester (protected path).

Drives the built web game strictly via visible DOM/ARIA controls and real keyboard/mouse
inputs with ZERO `window.__SUNGLAZE_RUNNER__` calls anywhere in navigation or steering.

Usage:
  python3 game/checks/playtest-cold.py [web_dist_dir] [--out <dir>] [--duration-sec 14]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageStat
from playwright.sync_api import sync_playwright

VERIFY_DIR = Path(__file__).resolve().parent
if str(VERIFY_DIR) not in sys.path:
    sys.path.insert(0, str(VERIFY_DIR))

from _harness import ConfinedStaticServer, launch_chromium  # noqa: E402

INSPECT_DIALOG_JS = """
() => {
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
  for (let i = dialogs.length - 1; i >= 0; i -= 1) {
    const d = dialogs[i];
    let cur = d;
    let vis = true;
    while (cur && cur !== document.body) {
      if (cur.hidden) { vis = false; break; }
      const st = window.getComputedStyle(cur);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) { vis = false; break; }
      cur = cur.parentElement;
    }
    const r = d.getBoundingClientRect();
    if (!vis || r.width < 10 || r.height < 10) continue;
    const headingEl = d.querySelector('h1, h2, h3');
    const heading = headingEl ? headingEl.textContent.trim().replace(/\\s+/g, ' ') : '';
    const buttons = Array.from(d.querySelectorAll('button')).map((b, idx) => {
      const br = b.getBoundingClientRect();
      const bst = window.getComputedStyle(b);
      const bvis = !b.hidden && bst.display !== 'none' && bst.visibility !== 'hidden' && br.width > 1 && br.height > 1;
      return {
        idx,
        text: (b.textContent || '').trim().replace(/\\s+/g, ' '),
        disabled: Boolean(b.disabled),
        visible: bvis,
        inCards: Boolean(b.closest('.cards-row')),
        isPrimary: b.classList.contains('btn-primary'),
      };
    }).filter((b) => b.visible);
    return { visible: true, heading, buttons };
  }
  return { visible: false, heading: '', buttons: [] };
}
"""


def save_clean_shot(page: Any, path: Path) -> int:
    page.screenshot(path=str(path))
    with Image.open(path) as im:
        im.convert("RGB").save(path, format="PNG", compress_level=9, optimize=True)
    return path.stat().st_size


def canvas_frame_hash(page: Any, label: str) -> str:
    raw = page.locator("#game-canvas").screenshot()
    with Image.open(BytesIO(raw)) as im:
        stddev = ImageStat.Stat(im.convert("RGB")).stddev
    if max(stddev) <= 1.0:
        raise RuntimeError(f"Blank/solid canvas on '{label}' (RGB stddev={[round(s, 3) for s in stddev]})")
    return hashlib.sha256(raw).hexdigest()


def click_dialog_button(page: Any, dlg: dict[str, Any], predicate: Any) -> str | None:
    enabled = [b for b in dlg.get("buttons", []) if not b.get("disabled")]
    chosen = next((b for b in enabled if predicate(b)), None) or (enabled[0] if enabled else None)
    if not chosen:
        return None
    btn_text = chosen["text"]
    vis_dialog = page.locator('[role="dialog"]:visible').last
    target = vis_dialog.locator("button:not([disabled])").filter(has_text=btn_text).first
    if target.count() > 0 and target.is_visible():
        target.click(timeout=2000)
        return btn_text
    fallback = vis_dialog.locator("button:not([disabled])").first
    if fallback.count() > 0 and fallback.is_visible():
        fallback.click(timeout=2000)
        return (fallback.text_content() or btn_text).strip()
    return None


def handle_visible_dialog(page: Any, dlg: dict[str, Any], actions: list[dict[str, Any]], t0: float) -> str:
    heading = dlg.get("heading", "")
    low = heading.lower()
    if "kiln" in low:
        bought = click_dialog_button(
            page,
            dlg,
            lambda b: b.get("inCards") and any(w in b["text"].lower() for w in ("buy", "fuse", "upgrade", "bundle", "swap")),
        )
        if bought:
            actions.append({"t": round(time.monotonic() - t0, 2), "event": "kiln_click", "button": bought})
            page.wait_for_timeout(120)
            dlg = page.evaluate(INSPECT_DIALOG_JS)
        if dlg.get("visible"):
            left = click_dialog_button(page, dlg, lambda b: "leave" in b["text"].lower() or "close" in b["text"].lower())
            if not left:
                page.keyboard.press("Escape")
                left = "Escape"
            actions.append({"t": round(time.monotonic() - t0, 2), "event": "kiln_leave", "button": left})
        return heading
    if "level" in low or "upgrade" in low:
        picked = click_dialog_button(page, dlg, lambda b: b.get("inCards") or "slot" in b["text"].lower())
        actions.append({"t": round(time.monotonic() - t0, 2), "event": "levelup_pick", "button": picked})
        return heading
    if "shattered" in low or "paused" in low:
        clicked = click_dialog_button(
            page,
            dlg,
            lambda b: "resume" in b["text"].lower() or "play again" in b["text"].lower() or b.get("isPrimary"),
        )
        actions.append({"t": round(time.monotonic() - t0, 2), "event": "dialog_action", "heading": heading, "button": clicked})
        return heading
    clicked = click_dialog_button(page, dlg, lambda b: b.get("isPrimary"))
    actions.append({"t": round(time.monotonic() - t0, 2), "event": "dialog_click", "heading": heading, "button": clicked})
    return heading


def main() -> int:
    parser = argparse.ArgumentParser(description="Cold-eyes DOM/input-only browser playtester.")
    parser.add_argument("web_dist_dir", nargs="?", default="game/apps/web/dist", help="Path to built web dist directory.")
    parser.add_argument("--out", default="/tmp/studio-raw-captures/cold-playtest", help="Output directory for PNGs + transcript.")
    parser.add_argument("--duration-sec", type=float, default=14.0, help="Real-time live combat duration in seconds.")
    args = parser.parse_args()

    dist_dir = Path(args.web_dist_dir).resolve()
    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    if not (dist_dir / "index.html").is_file():
        print(f"[playtest:cold] FAIL: missing index.html in {dist_dir}", file=sys.stderr)
        return 2

    errors: list[str] = []
    actions: list[dict[str, Any]] = []
    overlays_seen: list[str] = []
    screenshots: dict[str, int] = {}
    t0 = time.monotonic()

    try:
        with ConfinedStaticServer(dist_dir) as srv:
            with sync_playwright() as p:
                browser = launch_chromium(p)
                try:
                    page = browser.new_page(viewport={"width": 1280, "height": 800})
                    page.on("console", lambda m: errors.append(f"console.error: {m.text}") if m.type == "error" else None)
                    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
                    page.on("response", lambda r: errors.append(f"http_{r.status}: {r.url}") if r.status >= 400 else None)
                    page.on(
                        "request",
                        lambda req: errors.append(f"external_request: {req.url}")
                        if not req.url.startswith(srv.origin) and not req.url.startswith(("data:", "blob:"))
                        else None,
                    )

                    page.goto(f"{srv.origin}/", wait_until="networkidle")
                    page.locator("#game-canvas").wait_for(state="visible", timeout=5000)
                    page.wait_for_timeout(350)

                    title_dlg = page.evaluate(INSPECT_DIALOG_JS)
                    if not title_dlg.get("visible"):
                        raise RuntimeError("Title screen dialog not visible on cold load")
                    title_observed = {
                        "heading": title_dlg["heading"],
                        "buttons": [b["text"] for b in title_dlg["buttons"]],
                    }
                    actions.append({"t": round(time.monotonic() - t0, 2), "event": "title_loaded", **title_observed})
                    screenshots["cold_01_title.png"] = save_clean_shot(page, out_dir / "cold_01_title.png")

                    # Start run purely via visible Start button click (or Enter fallback)
                    started = click_dialog_button(page, title_dlg, lambda b: "start" in b["text"].lower())
                    if not started:
                        page.keyboard.press("Enter")
                        started = "Enter"
                    actions.append({"t": round(time.monotonic() - t0, 2), "event": "start_run", "control": started})
                    for _ in range(20):
                        if not page.evaluate(INSPECT_DIALOG_JS).get("visible"):
                            break
                        page.wait_for_timeout(100)
                    if page.evaluate(INSPECT_DIALOG_JS).get("visible"):
                        raise RuntimeError("Title dialog remained visible after Start action")

                    canvas_before = canvas_frame_hash(page, "combat_start")
                    combat_start = time.monotonic()
                    deadline = combat_start + max(2.0, float(args.duration_sec))
                    move_seq = [("KeyD", "KeyW"), ("KeyW", "KeyA"), ("KeyA", "KeyS"), ("KeyS", "KeyD")]
                    step_idx = 0
                    shot_combat = False
                    shot_mid = False

                    while time.monotonic() < deadline:
                        dlg = page.evaluate(INSPECT_DIALOG_JS)
                        if dlg.get("visible"):
                            if not shot_mid:
                                screenshots["cold_03_overlay_or_mid.png"] = save_clean_shot(
                                    page, out_dir / "cold_03_overlay_or_mid.png"
                                )
                                shot_mid = True
                            heading = handle_visible_dialog(page, dlg, actions, t0)
                            if heading:
                                overlays_seen.append(heading)
                            page.wait_for_timeout(160)
                            continue

                        k1, k2 = move_seq[step_idx % len(move_seq)]
                        page.keyboard.down(k1)
                        page.keyboard.down(k2)
                        page.wait_for_timeout(260)
                        page.keyboard.press("Space")
                        if step_idx % 4 == 3:
                            page.keyboard.press("KeyE")
                        page.wait_for_timeout(120)
                        page.keyboard.up(k2)
                        page.keyboard.up(k1)
                        actions.append({"t": round(time.monotonic() - t0, 2), "event": "combat_step", "keys": [k1, k2, "Space"]})
                        step_idx += 1

                        if not shot_combat and (time.monotonic() - combat_start) >= min(1.4, args.duration_sec * 0.3):
                            if not page.evaluate(INSPECT_DIALOG_JS).get("visible"):
                                screenshots["cold_02_combat.png"] = save_clean_shot(page, out_dir / "cold_02_combat.png")
                                shot_combat = True

                    # Clear any modal open right as combat timer finished so liveness & Escape pause test cleanly
                    for _ in range(3):
                        dlg = page.evaluate(INSPECT_DIALOG_JS)
                        if not dlg.get("visible"):
                            break
                        if not shot_mid:
                            screenshots["cold_03_overlay_or_mid.png"] = save_clean_shot(
                                page, out_dir / "cold_03_overlay_or_mid.png"
                            )
                            shot_mid = True
                        heading = handle_visible_dialog(page, dlg, actions, t0)
                        if heading:
                            overlays_seen.append(heading)
                        page.wait_for_timeout(160)

                    if not shot_combat:
                        screenshots["cold_02_combat.png"] = save_clean_shot(page, out_dir / "cold_02_combat.png")
                    if not shot_mid:
                        screenshots["cold_03_overlay_or_mid.png"] = save_clean_shot(
                            page, out_dir / "cold_03_overlay_or_mid.png"
                        )

                    canvas_after = canvas_frame_hash(page, "combat_end")
                    if canvas_before == canvas_after:
                        raise RuntimeError("Canvas framebuffer did not change during cold-eyes live play")

                    # Pause via Escape -> capture -> Resume via visible Resume button click
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(200)
                    pause_dlg = page.evaluate(INSPECT_DIALOG_JS)
                    if not pause_dlg.get("visible") or "pause" not in pause_dlg.get("heading", "").lower():
                        raise RuntimeError(f"Escape did not open visible Pause dialog: {pause_dlg}")
                    actions.append({"t": round(time.monotonic() - t0, 2), "event": "pause_opened", "heading": pause_dlg["heading"]})
                    screenshots["cold_04_pause.png"] = save_clean_shot(page, out_dir / "cold_04_pause.png")

                    resumed = click_dialog_button(page, pause_dlg, lambda b: "resume" in b["text"].lower())
                    if not resumed:
                        raise RuntimeError("No visible enabled Resume button in Pause dialog")
                    page.wait_for_timeout(200)
                    if page.evaluate(INSPECT_DIALOG_JS).get("visible"):
                        raise RuntimeError("Pause dialog stayed visible after clicking Resume button")
                    actions.append({"t": round(time.monotonic() - t0, 2), "event": "pause_resumed", "button": resumed})
                finally:
                    browser.close()
    except Exception as exc:
        print(f"[playtest:cold] FAIL: {exc}", file=sys.stderr)
        return 1

    if errors:
        print("[playtest:cold] FAIL runtime/network errors:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    transcript = {
        "schema_version": 1,
        "runnerUsed": False,
        "durationSec": round(time.monotonic() - t0, 2),
        "viewport": [1280, 800],
        "titleObserved": title_observed,
        "canvasLiveness": {"beforeHash": canvas_before, "afterHash": canvas_after, "changed": True},
        "overlaysEncountered": overlays_seen,
        "screenshots": screenshots,
        "errors": [],
        "actions": actions,
    }
    tx_path = out_dir / "cold_playtest_transcript.json"
    tx_path.write_text(json.dumps(transcript, indent=2) + "\n", encoding="utf-8")
    total_kb = sum(screenshots.values()) / 1024.0
    print(
        f"[playtest:cold] OK — {len(screenshots)} clean PNGs ({total_kb:.1f} KB), "
        f"{len(actions)} DOM/input actions, overlays={overlays_seen}, "
        f"canvas {canvas_before[:8]}->{canvas_after[:8]}, transcript={tx_path}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
