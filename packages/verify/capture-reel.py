#!/usr/bin/env python3
"""Deterministic invariant keyframe capture for blind evaluation & the Reel (protected path).

Uses an isolated stdlib static server on an ephemeral port and deterministic replay steps.
For v0.2+ (protocolHash != legacy v01 '36b531ea'), strictly requires window.__SUNGLAZE_RUNNER__.freezeLoop(true)
so requestAnimationFrame can never drift ticks backward between captures.
"""
from __future__ import annotations

import functools
import http.server
import json
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

LEGACY_V01_HASH = "36b531ea"


class ConfinedHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass

    def translate_path(self, path: str) -> str:
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean == "/":
            clean = "/index.html"
        root = Path(self.directory).resolve()
        candidate = (root / clean.lstrip("/")).resolve()
        if not candidate.is_relative_to(root):
            return str(root / "__FORBIDDEN__")
        return str(candidate)


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: capture-reel.py <web_dist_dir> <vault_json_path> [out_dir]", file=sys.stderr)
        return 2

    dist_dir = Path(sys.argv[1]).resolve()
    vault = json.loads(Path(sys.argv[2]).resolve().read_text(encoding="utf-8"))
    out_dir = Path(sys.argv[3] if len(sys.argv) > 3 else "/tmp/studio-blind-eval").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    replay = vault["replays"][0]["replay"] if len(vault["replays"]) > 0 else None
    if replay is None:
        print("[capture] Vault contains zero replays.", file=sys.stderr)
        return 1

    handler = functools.partial(ConfinedHandler, directory=str(dist_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                headless=True,
                args=["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.goto(f"http://127.0.0.1:{port}/", wait_until="networkidle")
            page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")

            proto = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getProtocolHash()")
            has_freeze = page.evaluate("() => typeof window.__SUNGLAZE_RUNNER__.freezeLoop === 'function'")
            if proto != LEGACY_V01_HASH and not has_freeze:
                print(
                    f"[capture] FAIL: protocol {proto} requires freezeLoop(true) to prevent monotonic tick drift.",
                    file=sys.stderr,
                )
                return 1
            if has_freeze:
                page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(true)")

            frames = [
                ("01_launch.png", 0, False),
                ("02_strike.png", 18, False),
                ("03_midrun.png", 180, False),
                ("04_paused.png", 180, True),
            ]
            last_tick = -1
            for filename, ticks, paused in frames:
                actual_tick = page.evaluate(
                    """({ inputs, paused }) => {
                      const api = window.__SUNGLAZE_RUNNER__;
                      api.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: true }] }]);
                      if (inputs.length > 0) api.stepBatch(inputs);
                      if (paused) api.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: true, restart: false }] }]);
                      api.renderNow();
                      return api.getTick();
                    }""",
                    {"inputs": replay["inputs"][:ticks], "paused": paused},
                )
                if actual_tick < last_tick:
                    print(f"[capture] FAIL monotonic tick drift: {last_tick} -> {actual_tick} on {filename}", file=sys.stderr)
                    return 1
                last_tick = actual_tick
                page.screenshot(path=str(out_dir / filename))
                print(f"[capture] Wrote {out_dir / filename} (tick={actual_tick}, paused={paused})")

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
