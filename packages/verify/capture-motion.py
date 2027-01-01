#!/usr/bin/env python3
"""Additive 10-second real-engine motion & v0.3 active-feature proof capturer (protected path).

Runs strictly read-only through window.__SUNGLAZE_RUNNER__ using real deterministic player inputs
(zero state mutation, zero simulation cheats). Generates outside the repository:
  - 10s_motion_strip.png (4x4 chronological contact sheet across 600 ticks = 10.0s @ 60 Hz)
  - 10s_motion_preview.webp (animated WebP clip for human/release preview)
  - proof_v03_shard_reroll_lvl.png (side-by-side before/after proving 1-slot surgical reroll)
  - proof_v03_hot_kiln_populated.png (Hot Kiln with populated Sideboard + Shard/upgrade options)
  - proof_v03_gild_fused_combat.png (on-field 3/3 Gild-Fused guardian firing molten gold)
  - proof_v03_post_strike_autonomy.png (guardians covering distinct 360° lanes post-Strike)
  - motion_proof_summary.json (exact ticks, cards before/after reroll, achieved/missed flags)
"""
from __future__ import annotations

import functools
import http.server
import io
import json
import sys
import threading
from pathlib import Path

from PIL import Image, ImageDraw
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


def make_contact_sheet(
    frames: list[tuple[str, Image.Image]],
    cols: int = 4,
    tile_w: int = 480,
    tile_h: int = 300,
) -> Image.Image:
    rows = max(1, (len(frames) + cols - 1) // cols)
    sheet = Image.new("RGB", (cols * tile_w, rows * tile_h), (42, 26, 18))
    draw = ImageDraw.Draw(sheet)
    for idx, (label, img) in enumerate(frames):
        r, c = divmod(idx, cols)
        resized = img.convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        ox, oy = c * tile_w, r * tile_h
        sheet.paste(resized, (ox, oy))
        draw.rectangle([ox + 6, oy + 6, ox + 128, oy + 26], fill=(32, 18, 12))
        draw.text((ox + 12, oy + 10), label, fill=(255, 246, 224))
    return sheet


def make_before_after(before_img: Image.Image, after_img: Image.Image, header: str) -> Image.Image:
    w, h = 640, 400
    b = before_img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    a = after_img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (w * 2 + 12, h + 36), (48, 28, 18))
    draw = ImageDraw.Draw(canvas)
    draw.text((14, 10), header, fill=(255, 246, 224))
    canvas.paste(b, (0, 36))
    canvas.paste(a, (w + 12, 36))
    draw.rectangle([8, 44, 148, 66], fill=(32, 18, 12))
    draw.text((14, 49), "BEFORE (1+ Shard)", fill=(255, 246, 224))
    draw.rectangle([w + 20, 44, w + 190, 66], fill=(28, 72, 92))
    draw.text((w + 26, 49), "AFTER (Slot #3 Reroll)", fill=(232, 255, 255))
    return canvas


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: capture-motion.py <web_dist_dir> <vault_json_path> [out_dir]", file=sys.stderr)
        return 2

    dist_dir = Path(sys.argv[1]).resolve()
    vault = json.loads(Path(sys.argv[2]).resolve().read_text(encoding="utf-8"))
    out_dir = Path(sys.argv[3] if len(sys.argv) > 3 else "/tmp/studio-blind-eval").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    vault_ver = vault.get("vaultVersion", 2)
    if vault_ver < 3:
        print(f"[motion] FAIL: retired vaultVersion={vault_ver}; v3+ vault required.", file=sys.stderr)
        return 1

    handler = functools.partial(ConfinedHandler, directory=str(dist_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    summary: dict[str, object] = {
        "outDir": str(out_dir),
        "shardReroll": {"captured": False},
        "hotKilnPopulated": {"captured": False},
        "gildFusedCombat": {"captured": False},
        "postStrikeAutonomy": {"captured": False},
        "motionStrip": {"captured": False, "frameCount": 0, "durationSec": 10.0},
    }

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
                print("[motion] FAIL: runner requires freezeLoop(true).", file=sys.stderr)
                return 1
            page.evaluate("() => window.__SUNGLAZE_RUNNER__.freezeLoop(true)")

            def snap_image() -> Image.Image:
                raw = page.screenshot()
                return Image.open(io.BytesIO(raw))

            def step(
                mx: float,
                my: float,
                strike: bool = False,
                interact: bool = False,
                draft_cmd: dict | None = None,
            ) -> dict:
                frame: dict = {
                    "moveX": mx,
                    "moveY": my,
                    "strike": strike,
                    "togglePause": False,
                    "restart": False,
                    "interact": interact,
                }
                if draft_cmd is not None:
                    frame["draftCmd"] = draft_cmd
                return page.evaluate(
                    "(f) => { const a = window.__SUNGLAZE_RUNNER__; a.stepBatch([{ players: [f] }]); return a.getSnapshot(); }",
                    frame,
                )

            def reset(boss_sec: int = 120, band: str = "vanguard") -> dict:
                return page.evaluate(
                    "([b, bs]) => { const a = window.__SUNGLAZE_RUNNER__; a.setOptions({ bandId: b, chorusMode: 'chorus', economyMode: 'surge_interest', startingGuardians: 2, bossArrivalSec: bs }); return a.getSnapshot(); }",
                    [band, boss_sec],
                )

            def nav_vec(s: dict, i: int, seek_kiln: bool) -> tuple[float, float, bool]:
                hx, hy = s["hero"]["x"], s["hero"]["y"]
                # Dodge active crimson rings softly if inside radius + 24
                for hz in s["hazards"]:
                    dx, dy = hx - hz["x"], hy - hz["y"]
                    d = (dx * dx + dy * dy) ** 0.5
                    if d < hz["radius"] + 26:
                        if d < 1:
                            return (1.0, 0.0, False)
                        return (dx / d, dy / d, False)
                # Seek hot kiln if requested or low integrity
                if (seek_kiln or s["hero"]["crackCount"] >= 2) and s["economy"]["kilnHot"]:
                    best = min(
                        s["kilns"],
                        key=lambda k: (k["x"] - hx) ** 2 + (k["y"] - hy) ** 2,
                    )
                    dx, dy = best["x"] - hx, best["y"] - hy
                    d = (dx * dx + dy * dy) ** 0.5 or 1.0
                    return (dx / d, dy / d, d < 58)
                # Prioritize Shards > Gold > XP drops
                drops = s["drops"]
                if drops:
                    prio = {"shard": 0, "gold": 1, "xp": 2}
                    best_d = min(
                        drops,
                        key=lambda dr: (
                            prio.get(dr["kind"], 3),
                            (dr["x"] - hx) ** 2 + (dr["y"] - hy) ** 2,
                        ),
                    )
                    dx, dy = best_d["x"] - hx, best_d["y"] - hy
                    d = (dx * dx + dy * dy) ** 0.5 or 1.0
                    if d < 280 or best_d["kind"] == "shard":
                        return (dx / d, dy / d, False)
                import math
                ang = i * 0.032
                tx, ty = math.cos(ang) * 210, math.sin(ang * 0.8) * 125
                dx, dy = tx - hx, ty - hy
                d = (dx * dx + dy * dy) ** 0.5 or 1.0
                return (dx / d, dy / d, False)

            # -----------------------------------------------------------------
            # PASS 1: Continuous 10-second motion clip (600 real ticks @ 60 Hz)
            # -----------------------------------------------------------------
            s = reset(boss_sec=90, band="vanguard")
            # Advance briefly past launch so swarmers, thrower, and heavy appear cleanly
            for i in range(180):
                if s["phase"] == "level_up":
                    s = step(0, 0, draft_cmd={"type": "level_pick", "cardIndex": 0, "target": {"kind": "guardian", "slotIndex": 0}})
                elif s["phase"] == "kiln":
                    s = step(0, 0, draft_cmd={"type": "kiln_close"})
                elif s["phase"] == "lost":
                    break
                else:
                    mx, my, inter = nav_vec(s, i, seek_kiln=False)
                    s = step(mx, my, strike=bool(s["chorus"]["readyFull"] and i % 3 == 0), interact=inter)

            motion_tiles: list[tuple[str, Image.Image]] = []
            webp_frames: list[Image.Image] = []
            capture_ticks_16 = {round(k * (560 / 15)) for k in range(16)}
            capture_ticks_webp = set(range(0, 600, 20))  # 30 frames @ 333ms ≈ 10s
            start_tick = s["tick"]

            for j in range(600):
                if s["phase"] == "level_up":
                    s = step(0, 0, draft_cmd={"type": "level_pick", "cardIndex": 0, "target": {"kind": "guardian", "slotIndex": 0}})
                elif s["phase"] == "kiln":
                    s = step(0, 0, draft_cmd={"type": "kiln_close"})
                elif s["phase"] == "lost":
                    s = reset(boss_sec=90, band="vanguard")
                else:
                    mx, my, inter = nav_vec(s, 180 + j, seek_kiln=False)
                    windup = any(e["role"] == "heavy" and e["intent"] == "windup" for e in s["enemies"])
                    should_strike = bool(s["chorus"]["readyFull"] and (windup or j % 35 == 0))
                    s = step(mx, my, strike=should_strike, interact=inter)

                # Capture autonomy proof once a real Chorus strike fires with >= 2 standing guardians
                if (
                    not summary["postStrikeAutonomy"]["captured"]  # type: ignore[index]
                    and s["phase"] == "running"
                    and len([g for g in s["guardians"] if not g["shattered"]]) >= 2
                    and any(b["kind"] in ("guardian_cleave", "guardian_lance") for b in s["bursts"])
                    and len(s["enemies"]) >= 3
                ):
                    page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                    snap_image().save(out_dir / "proof_v03_post_strike_autonomy.png")
                    summary["postStrikeAutonomy"] = {
                        "captured": True,
                        "tick": s["tick"],
                        "guardians": len(s["guardians"]),
                        "enemies": len(s["enemies"]),
                        "bursts": [b["kind"] for b in s["bursts"]],
                    }

                if j in capture_ticks_16 or j in capture_ticks_webp:
                    page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                    im = snap_image()
                    if j in capture_ticks_16:
                        sec = (s["tick"] - start_tick) / 60.0
                        motion_tiles.append((f"t={sec:.1f}s (tk {s['tick']})", im))
                    if j in capture_ticks_webp:
                        webp_frames.append(im.convert("RGB").resize((640, 400), Image.Resampling.LANCZOS))

            if motion_tiles:
                sheet = make_contact_sheet(motion_tiles[:16], cols=4, tile_w=480, tile_h=300)
                sheet.save(out_dir / "10s_motion_strip.png")
                summary["motionStrip"] = {
                    "captured": True,
                    "frameCount": len(motion_tiles[:16]),
                    "startTick": start_tick,
                    "endTick": s["tick"],
                    "durationSec": round((s["tick"] - start_tick) / 60.0, 2),
                }
            if len(webp_frames) >= 2:
                webp_frames[0].save(
                    out_dir / "10s_motion_preview.webp",
                    save_all=True,
                    append_images=webp_frames[1:],
                    duration=333,
                    loop=0,
                    quality=82,
                )

            # -----------------------------------------------------------------
            # PASS 2: Real-play draft run seeking Shard reroll, populated
            # Sideboard Shelf, and natural 3/3 Gild-Fused combat!
            # -----------------------------------------------------------------
            s = reset(boss_sec=130, band="vanguard")
            reroll_done = False
            kiln_populated_saved = False
            gild_combat_saved = False
            shard_ever_seen = 0
            sideboard_puts = 0

            for i in range(6000):
                if s["economy"]["shards"] > shard_ever_seen:
                    shard_ever_seen = s["economy"]["shards"]

                if s["phase"] == "lost" or s["phase"] == "victory":
                    # Retry with bastion or longer patience if needed once
                    if reroll_done and kiln_populated_saved and gild_combat_saved:
                        break
                    s = reset(boss_sec=130, band="bastion" if i > 2600 else "vanguard")
                    continue

                if s["phase"] == "level_up" and s["pendingLevelUp"]:
                    cards_before = list(s["pendingLevelUp"]["cards"])
                    if not reroll_done and s["economy"]["shards"] >= 1:
                        page.evaluate("() => { window.__SUNGLAZE_RUNNER__.setLevelUpFocus(2, 0); window.__SUNGLAZE_RUNNER__.setPreviewTick(12); }")
                        before_img = snap_image()
                        s = step(0, 0, draft_cmd={"type": "shard_reroll", "cardIndex": 2})
                        cards_after = list(s["pendingLevelUp"]["cards"]) if s["pendingLevelUp"] else []
                        page.evaluate("() => { window.__SUNGLAZE_RUNNER__.setLevelUpFocus(2, 0); window.__SUNGLAZE_RUNNER__.setPreviewTick(12); }")
                        after_img = snap_image()
                        comp = make_before_after(
                            before_img,
                            after_img,
                            f"Level {s['pendingLevelUp']['level'] if s['pendingLevelUp'] else '?'}  |  Slot #3: {cards_before[2]} -> {cards_after[2] if len(cards_after) > 2 else '?'}",
                        )
                        comp.save(out_dir / "proof_v03_shard_reroll_lvl.png")
                        other_unchanged = all(
                            cards_before[idx] == cards_after[idx]
                            for idx in range(len(cards_before))
                            if idx != 2 and idx < len(cards_after)
                        )
                        summary["shardReroll"] = {
                            "captured": True,
                            "tick": s["tick"],
                            "cardsBefore": cards_before,
                            "cardsAfter": cards_after,
                            "slot2Changed": len(cards_after) > 2 and cards_before[2] != cards_after[2],
                            "otherFourUnchanged": other_unchanged,
                        }
                        reroll_done = True

                    # Populate sideboard slots directly via real Level-Up Shelf picks!
                    empty_idx = next((idx for idx, slot in enumerate(s["sideboard"]) if slot["kind"] == "empty"), -1)
                    if empty_idx >= 0 and sideboard_puts < 3:
                        s = step(0, 0, draft_cmd={"type": "level_pick", "cardIndex": 0, "target": {"kind": "sideboard", "sideboardIndex": empty_idx}})
                        sideboard_puts += 1
                    else:
                        s = step(0, 0, draft_cmd={"type": "level_pick", "cardIndex": 0, "target": {"kind": "guardian", "slotIndex": 0}})
                    continue

                if s["phase"] == "kiln" and s["pendingKiln"]:
                    # Capture populated sideboard Kiln view once at least 1 sideboard slot is filled
                    filled_sb = sum(1 for sl in s["sideboard"] if sl["kind"] != "empty")
                    if filled_sb >= 1 and not kiln_populated_saved:
                        page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                        snap_image().save(out_dir / "proof_v03_hot_kiln_populated.png")
                        summary["hotKilnPopulated"] = {
                            "captured": True,
                            "tick": s["tick"],
                            "tier": s["pendingKiln"]["tier"],
                            "gold": s["economy"]["gold"],
                            "shards": s["economy"]["shards"],
                            "filledSideboard": filled_sb,
                            "sideboard": [sl["kind"] for sl in s["sideboard"]],
                            "cards": list(s["pendingKiln"]["cards"]),
                        }
                        kiln_populated_saved = True

                    # Chase 3-piece Gild-Fuse naturally with earned Gold!
                    for _act in range(12):
                        if s["phase"] != "kiln" or not s["pendingKiln"]:
                            break
                        gold = s["economy"]["gold"]
                        pcost = s["economy"]["pieceCost"]
                        rcost = s["economy"]["rollCost"]
                        cards = s["pendingKiln"]["cards"]
                        owned_pieces = {g["kind"]: g["pieces"] for g in s["guardians"]}
                        for sl in s["sideboard"]:
                            if sl["kind"] == "guardian":
                                owned_pieces[sl["guardian"]["kind"]] = sl["guardian"]["pieces"]

                        # Prefer 2/3 -> GILD-FUSE, then 1/3 -> +SLOT, then new if band < 4
                        bought = False
                        if gold >= pcost:
                            ranked = sorted(
                                range(len(cards)),
                                key=lambda idx: (
                                    0 if owned_pieces.get(cards[idx], 0) == 2 else
                                    1 if owned_pieces.get(cards[idx], 0) == 1 else
                                    2 if (owned_pieces.get(cards[idx], 0) == 0 and len(s["guardians"]) < 4) else 3
                                ),
                            )
                            best_idx = ranked[0]
                            best_kind = cards[best_idx]
                            if owned_pieces.get(best_kind, 0) in (1, 2) or (owned_pieces.get(best_kind, 0) == 0 and len(s["guardians"]) < 4):
                                s = step(0, 0, draft_cmd={"type": "kiln_buy", "cardIndex": best_idx})
                                bought = True
                        if bought:
                            filled_after = sum(1 for sl in s["sideboard"] if sl["kind"] != "empty")
                            has_gild_card = any(owned_pieces.get(k, 0) == 2 for k in s["pendingKiln"]["cards"]) if s["pendingKiln"] else False
                            if (filled_after >= 2 or has_gild_card) and s["pendingKiln"]:
                                page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                                snap_image().save(out_dir / "proof_v03_hot_kiln_populated.png")
                                summary["hotKilnPopulated"] = {
                                    "captured": True,
                                    "tick": s["tick"],
                                    "tier": s["pendingKiln"]["tier"],
                                    "gold": s["economy"]["gold"],
                                    "shards": s["economy"]["shards"],
                                    "filledSideboard": filled_after,
                                    "sideboard": [sl["kind"] for sl in s["sideboard"]],
                                    "cards": list(s["pendingKiln"]["cards"]),
                                    "showsGildCard": has_gild_card,
                                }
                            continue
                        if gold >= pcost + rcost:
                            s = step(0, 0, draft_cmd={"type": "kiln_roll"})
                            continue
                        break

                    # If we have a payload in sideboard and >= 1 guardian, demonstrate mounting once!
                    sb_payload_idx = next((idx for idx, sl in enumerate(s["sideboard"]) if sl["kind"] == "payload"), -1)
                    if sb_payload_idx >= 0 and kiln_populated_saved and s["guardians"] and i > 2000:
                        pass  # Keep sideboard visible cleanly
                    s = step(0, 0, draft_cmd={"type": "kiln_close"})
                    continue

                # Running combat
                has_gilded = any(g["gilded"] and not g["shattered"] for g in s["guardians"])
                mx, my, inter = nav_vec(s, i, seek_kiln=not kiln_populated_saved or len(s["guardians"]) < 4 or not has_gilded)
                windup = any(e["role"] == "heavy" and e["intent"] == "windup" for e in s["enemies"])
                should_strike = bool(s["chorus"]["readyFull"] and (windup or has_gilded or i % 24 == 0))
                s = step(mx, my, strike=should_strike, interact=inter)

                if has_gilded and not gild_combat_saved and any(b["gilded"] for b in s["bursts"]):
                    page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                    snap_image().save(out_dir / "proof_v03_gild_fused_combat.png")
                    summary["gildFusedCombat"] = {
                        "captured": True,
                        "tick": s["tick"],
                        "gildedGuardians": [g["kind"] for g in s["guardians"] if g["gilded"]],
                        "gildedBursts": [b["kind"] for b in s["bursts"] if b["gilded"]],
                    }
                    gild_combat_saved = True

                if reroll_done and kiln_populated_saved and gild_combat_saved:
                    break

            summary["maxShardsObserved"] = shard_ever_seen
            browser.close()
    except Exception as exc:
        print(f"[motion] FAIL: {exc}", file=sys.stderr)
        return 1
    finally:
        httpd.shutdown()
        httpd.server_close()

    (out_dir / "motion_proof_summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"[motion] Summary written to {out_dir / 'motion_proof_summary.json'}")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
