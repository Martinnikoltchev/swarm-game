#!/usr/bin/env python3
"""Independent headless Chrome verifier (protected path).

Serves trusted-transpiled `web/dist` using stdlib http.server on an ephemeral port
with strict Path.resolve().is_relative_to() confinement (never runs candidate server scripts).
Verifies:
- Zero console.error, zero pageerror, zero HTTP >= 400, zero external requests
- Bit-exact Node V8 vs Chrome V8 parity on every fixture in the provided replay vault
- Canvas actually updates PNG bytes after deterministic move + strike input
- Negative protocol mismatch rejected loudly without unhandled errors
"""
from __future__ import annotations

import functools
import hashlib
import http.server
import json
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright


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

    def do_GET(self) -> None:
        target = Path(self.translate_path(self.path))
        if target.name == "__FORBIDDEN__":
            self.send_error(403, "Forbidden")
            return
        super().do_GET()


def start_ephemeral_server(dist_dir: Path):
    handler = functools.partial(ConfinedHandler, directory=str(dist_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd, port


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: verify-browser.py <web_dist_dir> <vault_json_path>", file=sys.stderr)
        return 2

    dist_dir = Path(sys.argv[1]).resolve()
    vault_path = Path(sys.argv[2]).resolve()
    vault = json.loads(vault_path.read_text(encoding="utf-8"))

    httpd, port = start_ephemeral_server(dist_dir)
    origin = f"http://127.0.0.1:{port}"
    errors: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                headless=True,
                args=["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
            )
            page = browser.new_page(viewport={"width": 1280, "height": 800})
            page.on(
                "console",
                lambda msg: errors.append(f"console.error: {msg.text}")
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on(
                "response",
                lambda res: errors.append(f"http_{res.status}: {res.url}")
                if res.status >= 400
                else None,
            )
            page.on(
                "request",
                lambda req: errors.append(f"external_request: {req.url}")
                if not req.url.startswith(origin) and not req.url.startswith("data:")
                else None,
            )

            page.goto(f"{origin}/", wait_until="networkidle")
            page.wait_for_function("() => Boolean(window.__SUNGLAZE_RUNNER__)")

            # 1. Cross-engine parity check against every holdout replay fixture
            proto = page.evaluate("() => window.__SUNGLAZE_RUNNER__.getProtocolHash()")
            if proto != vault["protocolHash"]:
                print(f"[verify:browser] FAIL protocol mismatch: {proto} != {vault['protocolHash']}", file=sys.stderr)
                return 1

            for entry in vault["replays"]:
                name = entry["name"]
                replay = entry["replay"]
                res = page.evaluate("(r) => window.__SUNGLAZE_RUNNER__.runReplayLog(r)", replay)
                if not res.get("ok") or res.get("finalHash") != replay["finalHash"]:
                    print(f"[verify:browser] FAIL parity on '{name}': {res}", file=sys.stderr)
                    return 1
                print(f"[verify:browser] Parity OK — {name} (hash={res['finalHash']})")

            # 2. Negative check: protocol mismatch rejected loudly
            bad = page.evaluate(
                "(r) => window.__SUNGLAZE_RUNNER__.runReplayLog({ ...r, protocolHash: '00000000' })",
                vault["replays"][0]["replay"],
            )
            if bad.get("ok") is not False:
                print("[verify:browser] FAIL: browser accepted mismatched protocolHash", file=sys.stderr)
                return 1

            # 3. Canvas liveness check (raw <canvas> framebuffer must change after deterministic move + strike,
            # immune to floating DOM HUD bars or timers overlaid on a full-bleed canvas)
            page.evaluate(
                "() => { window.__SUNGLAZE_RUNNER__.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: true }] }]); }"
            )
            png_before = hashlib.sha256(
                page.evaluate("() => document.getElementById('game-canvas').toDataURL('image/png')").encode("ascii")
            ).hexdigest()

            sample_inputs = vault["replays"][1]["replay"]["inputs"][:24] if len(vault["replays"]) > 1 else vault["replays"][0]["replay"]["inputs"][:24]
            page.evaluate(
                "(inputs) => { window.__SUNGLAZE_RUNNER__.stepBatch(inputs); window.__SUNGLAZE_RUNNER__.renderNow(); }",
                sample_inputs,
            )
            png_after = hashlib.sha256(
                page.evaluate("() => document.getElementById('game-canvas').toDataURL('image/png')").encode("ascii")
            ).hexdigest()

            if png_before == png_after:
                print("[verify:browser] FAIL: canvas frame unchanged after deterministic move + strike!", file=sys.stderr)
                return 1

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    if errors:
        print("[verify:browser] FAIL runtime errors detected:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"[verify:browser] OK — 0 errors, canvas alive ({png_before[:8]} -> {png_after[:8]}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
