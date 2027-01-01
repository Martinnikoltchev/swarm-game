#!/usr/bin/env python3
"""Deterministic invariant keyframe capture for blind evaluation & the Reel (protected path).

Strictly requires window.__SUNGLAZE_RUNNER__.freezeLoop(true) so requestAnimationFrame
can never drift ticks between captures. Captures real v0.3 moments (Launch w/ Boss silhouette,
Chorus Strike, Heavy Break-Ring, Bastion + Pillar Echo, Level-Up Live Preview, Hot Kiln Tray,
Hero 1/4 Cracks, Landed Boss HP bar, and Loss Overlay), falling back cleanly on v0.2 builds.
"""
from __future__ import annotations

import functools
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


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: capture-reel.py <web_dist_dir> <vault_json_path> [out_dir]", file=sys.stderr)
        return 2

    dist_dir = Path(sys.argv[1]).resolve()
    vault = json.loads(Path(sys.argv[2]).resolve().read_text(encoding="utf-8"))
    out_dir = Path(sys.argv[3] if len(sys.argv) > 3 else "/tmp/studio-blind-eval").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    vault_ver = vault.get("vaultVersion", 2)

    handler = functools.partial(ConfinedHandler, directory=str(dist_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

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

            has_freeze = page.evaluate("() => typeof window.__SUNGLAZE_RUNNER__.freezeLoop === 'function'")
            if not has_freeze:
                print("[capture] FAIL: runner requires freezeLoop(true).", file=sys.stderr)
                return 1
            page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(true)")

            if vault_ver < 3:
                replay = vault["replays"][0]["replay"]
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
                        print(f"[capture] FAIL monotonic tick drift: {last_tick} -> {actual_tick}", file=sys.stderr)
                        return 1
                    last_tick = actual_tick
                    page.screenshot(path=str(out_dir / filename))
                    print(f"[capture] Wrote {out_dir / filename} (tick={actual_tick}, paused={paused})")
            else:
                def save(name: str, js: str) -> None:
                    info = page.evaluate(js)
                    page.screenshot(path=str(out_dir / name))
                    print(f"[capture] Wrote {out_dir / name} ({info})")

                save("01_launch.png", "() => { const a = window.__SUNGLAZE_RUNNER__; a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 }); a.renderNow(); return 'tick=' + a.getTick(); }")
                save("02_chorus_strike.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  const f = []; for (let i = 0; i < 260; i++) f.push({ players: [{ moveX: Math.cos(i*0.04)*0.6, moveY: Math.sin(i*0.04)*0.6, strike: i === 258, togglePause: false, restart: false }] });
                  a.stepBatch(f); return 'tick=' + a.getTick();
                }""")
                save("03_heavy_breakring.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  for (let i = 0; i < 900; i++) {
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }] }]); continue; }
                    if (s.phase === 'kiln') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_close' } }] }]); continue; }
                    if (s.enemies.some(e => e.role === 'heavy' && e.intent === 'windup') && s.chorus.readyFull) { a.renderNow(); return 'heavy_windup tick=' + a.getTick(); }
                    a.stepBatch([{ players: [{ moveX: Math.cos(i*0.05)*0.55, moveY: Math.sin(i*0.05)*0.55, strike: false, togglePause: false, restart: false }] }]);
                  }
                  return 'fallback tick=' + a.getTick();
                }""")
                save("04_bastion_combat.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'bastion', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  const f = []; for (let i = 0; i < 210; i++) f.push({ players: [{ moveX: Math.cos(i*0.04)*0.6, moveY: Math.sin(i*0.04)*0.6, strike: i === 207, togglePause: false, restart: false }] });
                  a.stepBatch(f); return 'tick=' + a.getTick();
                }""")
                save("05_levelup_preview.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  for (let i = 0; i < 1800; i++) {
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') { a.setLevelUpFocus(1, 0); a.setPreviewTick(12); return 'level_up tick=' + a.getTick(); }
                    if (s.phase === 'kiln') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_close' } }] }]); continue; }
                    let mx = Math.cos(i*0.035)*0.8, my = Math.sin(i*0.035)*0.8;
                    if (s.drops.length > 0) { const d = s.drops[0], dx = d.x - s.hero.x, dy = d.y - s.hero.y, l = Math.hypot(dx, dy) || 1; mx = dx/l; my = dy/l; }
                    a.stepBatch([{ players: [{ moveX: mx, moveY: my, strike: s.chorus.readyFull, togglePause: false, restart: false }] }]);
                  }
                  return 'fallback';
                }""")
                save("06_hot_kiln_tray.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  for (let i = 0; i < 2400; i++) {
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }] }]); continue; }
                    if (s.phase === 'kiln') { a.renderNow(); return 'kiln tick=' + a.getTick(); }
                    let mx = Math.cos(i*0.04)*0.65, my = Math.sin(i*0.04)*0.65, interact = false;
                    if (s.economy.kilnHot) { const k = s.kilns[0], dx = k.x - s.hero.x, dy = k.y - s.hero.y, d = Math.hypot(dx, dy) || 1; mx = dx/d; my = dy/d; if (d < 56) interact = true; }
                    a.stepBatch([{ players: [{ moveX: mx, moveY: my, strike: s.chorus.readyFull, togglePause: false, restart: false, interact }] }]);
                  }
                  return 'fallback';
                }""")
                save("07_hero_critical.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  for (let i = 0; i < 1800; i++) {
                    const s = a.getSnapshot();
                    if (s.hero.crackCount >= 3 && s.phase === 'running') { a.renderNow(); return 'cracks=' + s.hero.crackCount; }
                    if (s.phase === 'lost') break;
                    a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false }] }]);
                  }
                  return 'fallback';
                }""")
                save("08_boss_combat.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: 20 });
                  for (let i = 0; i < 1800; i++) {
                    const s = a.getSnapshot();
                    if (s.phase === 'level_up') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'level_pick', cardIndex: 0, target: { kind: 'guardian', slotIndex: 0 } } }] }]); continue; }
                    if (s.phase === 'kiln') { a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false, draftCmd: { type: 'kiln_close' } }] }]); continue; }
                    if (s.phase === 'lost') break;
                    if (s.boss.spawned && i > 1250) { a.renderNow(); return 'boss tick=' + a.getTick(); }
                    let mx = Math.cos(i*0.035)*0.85, my = Math.sin(i*0.035)*0.85, interact = false;
                    if (s.economy.kilnHot && s.hero.crackCount >= 2) { const k = s.kilns[0], dx = k.x - s.hero.x, dy = k.y - s.hero.y, d = Math.hypot(dx, dy) || 1; mx = dx/d; my = dy/d; if (d < 56) interact = true; }
                    a.stepBatch([{ players: [{ moveX: mx, moveY: my, strike: s.chorus.readyFull, togglePause: false, restart: false, interact }] }]);
                  }
                  return 'fallback';
                }""")
                save("09_loss_overlay.png", """() => {
                  const a = window.__SUNGLAZE_RUNNER__;
                  a.setOptions({ bandId: 'vanguard', chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2 });
                  for (let i = 0; i < 1800; i++) { if (a.getPhase() === 'lost') break; a.stepBatch([{ players: [{ moveX: 0, moveY: 0, strike: false, togglePause: false, restart: false }] }]); }
                  a.renderNow(); return 'lost=' + (a.getPhase() === 'lost');
                }""")

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
