#!/usr/bin/env python3
"""Additive 10-second real-engine motion, v0.3 graduation & v0.4 VFX proof capturer (protected path).

Runs strictly read-only through window.__SUNGLAZE_RUNNER__ using real deterministic player inputs
(zero state mutation, zero simulation cheats). Generates outside the repository:
  - 10s_motion_strip.png (4x4 chronological contact sheet across 600 ticks = 10.0s @ 60 Hz)
  - 10s_motion_preview.webp (animated WebP clip for human/release preview; static in view_file)
  - proof_v03_shard_reroll_lvl.png (side-by-side before/after proving 1-slot surgical reroll)
  - proof_v03_hot_kiln_affordable.png (populated Hot Kiln captured WHILE gold >= pieceCost)
  - proof_v03_hot_kiln_populated.png (copy of affordable tray for backwards compatibility)
  - proof_v03_sideboard_swap.png (before/after proving reserve guardian Swap onto Chorus Line)
  - proof_v03_mount_and_combo.png (before/after proving sideboard mount -> on-field combo burst)
  - proof_v03_gild_fused_combat.png (active Gild-Fused guardian ATTACK burst vs live enemies)
  - proof_v03_post_strike_autonomy.png (guardians covering distinct 360° lanes post-Strike)
  - proof_v04_peak_vfx.png (highest-spectacle live combat frame w/ layered bursts & threats)
  - motion_proof_summary.json (exact ticks, cards, achieved/missed flags)
"""
from __future__ import annotations

import functools
import http.server
import io
import json
import math
import sys
import threading
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ACTIVE_GUARDIAN_ATTACK_BURSTS = {
    "guardian_cleave",
    "guardian_lance",
    "guardian_ram",
    "guardian_volley",
    "guardian_boomerang",
    "guardian_pulse",
}

COMBO_BURSTS = {
    "combo_flash_kiln",
    "combo_steam",
    "combo_brittle",
}

COMBO_PAIRS = {
    "resin_coat": ("kiln_ember",),
    "kiln_ember": ("resin_coat", "tide_surge"),
    "tide_surge": ("kiln_ember",),
}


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
        draw.rectangle([ox + 6, oy + 6, ox + 138, oy + 26], fill=(32, 18, 12))
        draw.text((ox + 12, oy + 10), label, fill=(255, 246, 224))
    return sheet


def make_before_after(
    before_img: Image.Image,
    after_img: Image.Image,
    header: str,
    left_label: str = "BEFORE (1+ Shard)",
    right_label: str = "AFTER (Slot #3 Reroll)",
) -> Image.Image:
    w, h = 640, 400
    b = before_img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    a = after_img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (w * 2 + 12, h + 38), (44, 26, 18))
    draw = ImageDraw.Draw(canvas)
    draw.text((14, 11), header, fill=(255, 246, 224))
    canvas.paste(b, (0, 38))
    canvas.paste(a, (w + 12, 38))
    left_w = max(150, len(left_label) * 7 + 18)
    right_w = max(160, len(right_label) * 7 + 18)
    draw.rectangle([8, 46, 8 + left_w, 68], fill=(32, 18, 12))
    draw.text((15, 51), left_label, fill=(255, 246, 224))
    draw.rectangle([w + 20, 46, w + 20 + right_w, 68], fill=(24, 74, 92))
    draw.text((w + 27, 51), right_label, fill=(232, 255, 255))
    return canvas


def score_vfx_frame(s: dict) -> float:
    bursts = s.get("bursts", [])
    if not bursts or s.get("phase") != "running":
        return -1.0
    score = 0.0
    attack_count = 0
    for b in bursts:
        kind = b.get("kind", "")
        alpha = b.get("alpha01", 0.0)
        if alpha < 0.28:
            continue
        if kind in ACTIVE_GUARDIAN_ATTACK_BURSTS:
            score += 4.0 + (4.5 if b.get("gilded") else 0.0) + (0.0 if b.get("isAuto") else 2.5)
            attack_count += 1
        elif kind in COMBO_BURSTS:
            score += 7.0
        elif kind == "heavy_interrupt":
            score += 9.0
        elif kind in ("hero_strike", "pillar_echo", "heavy_slam"):
            score += 3.5
        elif kind == "shard_shatter":
            score += 2.0
        else:
            score += 0.6
    if attack_count == 0:
        return -1.0
    enemies = s.get("enemies", [])
    score += min(12, len(enemies)) * 0.7
    if any(e["role"] == "boss" for e in enemies):
        score += 5.0
    if any(e["role"] == "heavy" for e in enemies):
        score += 3.0
    if s.get("hazards"):
        score += 2.0
    return score


def main() -> int:
    if len(sys.argv) < 3:
        print("Usage: capture-motion.py <web_dist_dir> <vault_json_path> [out_dir]", file=sys.stderr)
        return 2

    dist_dir = Path(sys.argv[1]).resolve()
    vault = json.loads(Path(sys.argv[2]).resolve().read_text(encoding="utf-8"))
    out_dir = Path(sys.argv[3] if len(sys.argv) > 3 else "/tmp/studio-blind-eval").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    vault_ver = vault.get("vaultVersion", 2)
    if vault_ver < 4:
        print(f"[motion] FAIL: retired vaultVersion={vault_ver}; v4+ vault required.", file=sys.stderr)
        return 1

    handler = functools.partial(ConfinedHandler, directory=str(dist_dir))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    summary: dict[str, object] = {
        "outDir": str(out_dir),
        "shardReroll": {"captured": False},
        "hotKilnAffordable": {"captured": False},
        "hotKilnPopulated": {"captured": False},
        "sideboardSwap": {"captured": False},
        "mountAndCombo": {"captured": False},
        "gildFusedCombat": {"captured": False},
        "postStrikeAutonomy": {"captured": False},
        "peakVfxFrame": {"captured": False, "score": -1.0},
        "lockFreeze": {"captured": False},
        "sellAndTargets": {"captured": False},
        "motionStrip": {"captured": False, "frameCount": 0, "durationSec": 10.0},
    }

    vfx_candidates: list[tuple[float, int, Image.Image, dict]] = []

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

            def maybe_record_peak_vfx(s: dict, pass_name: str) -> None:
                sc = score_vfx_frame(s)
                if sc <= 0:
                    return
                if len(vfx_candidates) >= 8 and sc <= vfx_candidates[-1][0]:
                    return
                if any(abs(c[1] - s["tick"]) < 12 and c[0] >= sc for c in vfx_candidates):
                    return
                page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                info = {
                    "captured": True,
                    "pass": pass_name,
                    "tick": s["tick"],
                    "score": round(sc, 2),
                    "enemies": len(s["enemies"]),
                    "bursts": [
                        {"kind": b["kind"], "gilded": b["gilded"], "isAuto": b["isAuto"]}
                        for b in s["bursts"]
                        if b["alpha01"] >= 0.25
                    ],
                }
                vfx_candidates[:] = [c for c in vfx_candidates if abs(c[1] - s["tick"]) >= 12]
                vfx_candidates.append((sc, s["tick"], snap_image(), info))
                vfx_candidates.sort(key=lambda c: c[0], reverse=True)
                del vfx_candidates[8:]

            def nav_vec(s: dict, i: int, seek_kiln: bool) -> tuple[float, float, bool]:
                hx, hy = s["hero"]["x"], s["hero"]["y"]
                for hz in s["hazards"]:
                    dx, dy = hx - hz["x"], hy - hz["y"]
                    d = (dx * dx + dy * dy) ** 0.5
                    if d < hz["radius"] + 28:
                        if d < 1:
                            return (1.0, 0.0, False)
                        return (dx / d, dy / d, False)
                if (seek_kiln or s["hero"]["crackCount"] >= 2) and s["economy"]["kilnHot"]:
                    best = min(
                        s["kilns"],
                        key=lambda k: (k["x"] - hx) ** 2 + (k["y"] - hy) ** 2,
                    )
                    dx, dy = best["x"] - hx, best["y"] - hy
                    d = (dx * dx + dy * dy) ** 0.5 or 1.0
                    return (dx / d, dy / d, d < 58)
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
                ang = i * 0.032
                tx, ty = math.cos(ang) * 210, math.sin(ang * 0.8) * 125
                dx, dy = tx - hx, ty - hy
                d = (dx * dx + dy * dy) ** 0.5 or 1.0
                return (dx / d, dy / d, False)

            def pick_combo_aware_level_up(s: dict, sideboard_puts: int, allow_shelf: bool) -> tuple[dict, bool]:
                cards = s["pendingLevelUp"]["cards"]
                active_payloads = [p for g in s["guardians"] for p in g["payloads"]] + list(s["hero"]["payloads"])
                shelf_payloads = [sl["payloadId"] for sl in s["sideboard"] if sl["kind"] == "payload"]
                empty_sb = next((idx for idx, slot in enumerate(s["sideboard"]) if slot["kind"] == "empty"), -1)
                # Prefer picking a combo primer (resin_coat/kiln_ember/tide_surge) to mount onto g[0] or stash partner!
                partner_idx = next(
                    (
                        idx
                        for idx, cid in enumerate(cards)
                        if any(cid in COMBO_PAIRS.get(ap, ()) for ap in active_payloads)
                    ),
                    -1,
                )
                if partner_idx >= 0 and allow_shelf and empty_sb >= 0 and not shelf_payloads:
                    return (
                        {"type": "level_pick", "cardIndex": partner_idx, "target": {"kind": "sideboard", "sideboardIndex": empty_sb}},
                        True,
                    )
                primer_idx = next((idx for idx, cid in enumerate(cards) if cid in COMBO_PAIRS), -1)
                chosen_idx = partner_idx if partner_idx >= 0 else (primer_idx if primer_idx >= 0 else 0)
                if not active_payloads and primer_idx >= 0:
                    return (
                        {"type": "level_pick", "cardIndex": chosen_idx, "target": {"kind": "guardian", "slotIndex": 0}},
                        False,
                    )
                if allow_shelf and empty_sb >= 0 and sideboard_puts < 2:
                    return (
                        {"type": "level_pick", "cardIndex": chosen_idx, "target": {"kind": "sideboard", "sideboardIndex": empty_sb}},
                        True,
                    )
                target_slot = 0
                if len(s["guardians"]) >= 2 and len(s["guardians"][0]["payloads"]) >= s["guardians"][0]["maxPayloadSlots"]:
                    target_slot = 1
                return (
                    {"type": "level_pick", "cardIndex": chosen_idx, "target": {"kind": "guardian", "slotIndex": target_slot}},
                    False,
                )

            # -----------------------------------------------------------------
            # PASS 1: Continuous 10-second motion clip (600 real ticks @ 60 Hz)
            # -----------------------------------------------------------------
            s = reset(boss_sec=75, band="vanguard")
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
            capture_ticks_webp = set(range(0, 600, 20))
            start_tick = s["tick"]

            for j in range(600):
                if s["phase"] == "level_up":
                    s = step(0, 0, draft_cmd={"type": "level_pick", "cardIndex": 0, "target": {"kind": "guardian", "slotIndex": 0}})
                elif s["phase"] == "kiln":
                    s = step(0, 0, draft_cmd={"type": "kiln_close"})
                elif s["phase"] == "lost":
                    s = reset(boss_sec=75, band="vanguard")
                else:
                    mx, my, inter = nav_vec(s, 180 + j, seek_kiln=False)
                    windup = any(e["role"] == "heavy" and e["intent"] == "windup" for e in s["enemies"])
                    should_strike = bool(s["chorus"]["readyFull"] and (windup or j % 35 == 0))
                    s = step(mx, my, strike=should_strike, interact=inter)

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

                maybe_record_peak_vfx(s, "motion_10s")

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
            # PASS 2: Real-play draft run capturing ALL 4 missing v0.3 proofs:
            #   (a) Affordable Hot Kiln tray (Buy 6g enabled + populated shelf)
            #   (b) Reserve guardian Swap (before/after sideboard_swap_guardian)
            #   (c) Sideboard payload Mount -> on-field elemental Combo burst
            #   (d) Active Gild-Fused guardian ATTACK burst (NOT gild_fuse ring)
            # -----------------------------------------------------------------
            s = reset(boss_sec=130, band="vanguard")
            reroll_done = False
            kiln_affordable_saved = False
            swap_saved = False
            lock_state = "idle"  # idle -> locked_bought -> done
            lock_before_img: Image.Image | None = None
            lock_after_buy_img: Image.Image | None = None
            locked_expected_cards: list = []
            sell_targets_saved = False
            mount_kiln_img: Image.Image | None = None
            mounted_payload_label = ""
            mounted_target_label = ""
            mount_tick = -1
            combo_saved = False
            gild_attack_saved = False
            shard_ever_seen = 0
            sideboard_puts = 0

            for i in range(11000):
                if s["economy"]["shards"] > shard_ever_seen:
                    shard_ever_seen = s["economy"]["shards"]

                v4_done = True if vault_ver < 4 else (lock_state == "done" and sell_targets_saved)
                all_done = (
                    reroll_done
                    and kiln_affordable_saved
                    and swap_saved
                    and combo_saved
                    and gild_attack_saved
                    and v4_done
                )
                if all_done:
                    break

                if s["phase"] in ("lost", "victory"):
                    # Fresh deterministic seed retry via switching band only if still missing core proofs
                    if lock_state == "locked_bought":
                        lock_state = "idle"
                        lock_before_img = None
                        lock_after_buy_img = None
                        locked_expected_cards = []
                    s = reset(boss_sec=130, band="bastion" if i > 5000 else "vanguard")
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

                    cmd, stashed = pick_combo_aware_level_up(s, sideboard_puts, allow_shelf=not combo_saved)
                    if stashed:
                        sideboard_puts += 1
                    s = step(0, 0, draft_cmd=cmd)
                    continue

                if s["phase"] == "kiln" and s["pendingKiln"]:
                    gold = s["economy"]["gold"]
                    pcost = s["economy"]["pieceCost"]
                    rcost = s["economy"]["rollCost"]
                    filled_sb = sum(1 for sl in s["sideboard"] if sl["kind"] != "empty")

                    # (a) Capture AFFORDABLE full-shop Hot Kiln tray FIRST (before spending down!)
                    if not kiln_affordable_saved and gold >= pcost and filled_sb >= 1:
                        page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                        img = snap_image()
                        img.save(out_dir / "proof_v03_hot_kiln_affordable.png")
                        img.save(out_dir / "proof_v03_hot_kiln_populated.png")
                        info = {
                            "captured": True,
                            "tick": s["tick"],
                            "tier": s["pendingKiln"]["tier"],
                            "gold": gold,
                            "pieceCost": pcost,
                            "buyEnabled": gold >= pcost,
                            "shards": s["economy"]["shards"],
                            "filledSideboard": filled_sb,
                            "sideboard": [sl["kind"] for sl in s["sideboard"]],
                            "cards": list(s["pendingKiln"]["cards"]),
                        }
                        summary["hotKilnAffordable"] = info
                        summary["hotKilnPopulated"] = info
                        kiln_affordable_saved = True

                    # (b) Real reserve-guardian Swap proof using valid kiln_buy(toSideboard: True) -> sideboard_swap_guardian
                    if kiln_affordable_saved and not swap_saved and s["economy"]["gold"] >= pcost:
                        owned_kinds = {g["kind"] for g in s["guardians"]}
                        for sl in s["sideboard"]:
                            if sl["kind"] == "guardian":
                                owned_kinds.add(sl["guardian"]["kind"])
                        empty_sb = next((idx for idx, sl in enumerate(s["sideboard"]) if sl["kind"] == "empty"), -1)
                        unowned_idx = next(
                            (idx for idx, k in enumerate(s["pendingKiln"]["cards"]) if k is not None and k not in owned_kinds),
                            -1,
                        )
                        if empty_sb >= 0 and unowned_idx >= 0 and s["guardians"]:
                            bought_kind = s["pendingKiln"]["cards"][unowned_idx]
                            s = step(0, 0, draft_cmd={"type": "kiln_buy", "cardIndex": unowned_idx, "toSideboard": True})
                            if s["sideboard"][empty_sb]["kind"] == "guardian":
                                active_slot = len(s["guardians"]) - 1
                                displaced_kind = s["guardians"][active_slot]["kind"]
                                page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                                before_swap_img = snap_image()
                                s = step(
                                    0,
                                    0,
                                    draft_cmd={
                                        "type": "sideboard_swap_guardian",
                                        "sideboardIndex": empty_sb,
                                        "activeSlotIndex": active_slot,
                                    },
                                )
                                page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                                after_swap_img = snap_image()
                                make_before_after(
                                    before_swap_img,
                                    after_swap_img,
                                    f"Sideboard Swap  |  Reserve {bought_kind} <-> Active #{active_slot + 1} {displaced_kind}",
                                    left_label=f"BEFORE (Shelf: {bought_kind})",
                                    right_label=f"AFTER (Line #{active_slot + 1}: {bought_kind})",
                                ).save(out_dir / "proof_v03_sideboard_swap.png")
                                summary["sideboardSwap"] = {
                                    "captured": True,
                                    "tick": s["tick"],
                                    "broughtIn": bought_kind,
                                    "displacedToShelf": displaced_kind,
                                    "activeSlotIndex": active_slot,
                                    "sideboardIndex": empty_sb,
                                    "lineAfter": [g["kind"] for g in s["guardians"]],
                                    "shelfKindAfter": s["sideboard"][empty_sb]["kind"],
                                }
                                swap_saved = True

                    # (b2) v4 Sell/Refund & inline Sideboard targets proof (sell reserve guardian after swap!)
                    if vault_ver >= 4 and swap_saved and not sell_targets_saved:
                        sb_guard_idx = next((idx for idx, sl in enumerate(s["sideboard"]) if sl["kind"] == "guardian"), -1)
                        if sb_guard_idx >= 0:
                            sold_kind = s["sideboard"][sb_guard_idx]["guardian"]["kind"]
                            gold_before = s["economy"]["gold"]
                            page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                            before_sell_img = snap_image()
                            s = step(
                                0,
                                0,
                                draft_cmd={
                                    "type": "kiln_sell_guardian",
                                    "source": "sideboard",
                                    "index": sb_guard_idx,
                                },
                            )
                            gold_after = s["economy"]["gold"]
                            page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                            after_sell_img = snap_image()
                            make_before_after(
                                before_sell_img,
                                after_sell_img,
                                f"Sell/Refund & Targets  |  Sold reserve {sold_kind}: {gold_before}g -> {gold_after}g",
                                left_label=f"BEFORE ({gold_before}g, Shelf: {sold_kind})",
                                right_label=f"AFTER ({gold_after}g, +{gold_after - gold_before}g)",
                            ).save(out_dir / "proof_v03_sell_and_targets.png")
                            summary["sellAndTargets"] = {
                                "captured": bool(gold_after > gold_before),
                                "tick": s["tick"],
                                "soldKind": sold_kind,
                                "goldBefore": gold_before,
                                "goldAfter": gold_after,
                                "refund": gold_after - gold_before,
                                "canSellActive": s["economy"].get("canSellActive"),
                            }
                            sell_targets_saved = True

                    # (c) Real Sideboard payload mount onto a standing guardian (preferring elemental combo match!)
                    if mount_kiln_img is None and s["guardians"]:
                        active_payloads = [p for g in s["guardians"] for p in g["payloads"]]
                        sb_match = next(
                            (
                                idx
                                for idx, sl in enumerate(s["sideboard"])
                                if sl["kind"] == "payload"
                                and any(sl["payloadId"] in COMBO_PAIRS.get(ap, ()) for ap in active_payloads)
                            ),
                            -1,
                        )
                        sb_any = next((idx for idx, sl in enumerate(s["sideboard"]) if sl["kind"] == "payload"), -1)
                        mount_idx = sb_match if sb_match >= 0 else sb_any
                        if mount_idx >= 0 and kiln_affordable_saved:
                            mounted_payload_label = s["sideboard"][mount_idx]["payloadId"]
                            target_slot = 0
                            if len(s["guardians"]) >= 2 and len(s["guardians"][0]["payloads"]) >= s["guardians"][0]["maxPayloadSlots"]:
                                target_slot = 1
                            mounted_target_label = s["guardians"][target_slot]["kind"]
                            s = step(
                                0,
                                0,
                                draft_cmd={
                                    "type": "sideboard_mount_payload",
                                    "sideboardIndex": mount_idx,
                                    "target": {"kind": "guardian", "slotIndex": target_slot},
                                },
                            )
                            page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                            mount_kiln_img = snap_image()
                            mount_tick = s["tick"]

                    # (c2) v4 Lock/Freeze verification across two Kiln visits:
                    # Visit 1: Lock -> Buy 1 slot -> verify 4 unbought + Sold slot -> close WITHOUT rolling.
                    # Visit 2: Verify exact 4 unbought cards persisted (unlocked/sold slot refilled on reopen)!
                    if vault_ver >= 4 and lock_state == "locked_bought" and s["pendingKiln"]:
                        reopened_cards = list(s["pendingKiln"]["cards"])
                        page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                        reopened_img = snap_image()
                        kept_match = all(
                            exp is None or reopened_cards[idx] == exp
                            for idx, exp in enumerate(locked_expected_cards)
                            if idx < len(reopened_cards)
                        )
                        make_before_after(
                            lock_after_buy_img if lock_after_buy_img is not None else reopened_img,
                            reopened_img,
                            f"Shop Lock Persistence  |  4 Unbought Kept={kept_match}",
                            left_label="VISIT 1 (Locked + Bought 1)",
                            right_label="VISIT 2 (Reopened: 4 Kept)",
                        ).save(out_dir / "proof_v03_lock_freeze.png")
                        summary["lockFreeze"] = {
                            "captured": bool(kept_match),
                            "tick": s["tick"],
                            "lockedExpectedCards": locked_expected_cards,
                            "reopenedCards": reopened_cards,
                            "keptUnboughtCardsMatch": kept_match,
                            "stillLockedOnReopen": s["pendingKiln"].get("locked", False),
                        }
                        # Unlock after proof so normal gild chase can proceed
                        if s["pendingKiln"].get("locked"):
                            s = step(0, 0, draft_cmd={"type": "kiln_toggle_lock"})
                        lock_state = "done"

                    if vault_ver >= 4 and kiln_affordable_saved and sell_targets_saved and lock_state == "idle" and s["pendingKiln"]:
                        cards_now = list(s["pendingKiln"]["cards"])
                        non_null = [idx for idx, c in enumerate(cards_now) if c is not None]
                        if len(non_null) >= 4 and s["economy"]["gold"] >= pcost:
                            page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                            lock_before_img = snap_image()
                            if not s["pendingKiln"].get("locked"):
                                s = step(0, 0, draft_cmd={"type": "kiln_toggle_lock"})
                            buy_idx = non_null[0]
                            s = step(0, 0, draft_cmd={"type": "kiln_buy", "cardIndex": buy_idx, "toSideboard": False})
                            locked_expected_cards = list(s["pendingKiln"]["cards"]) if s["pendingKiln"] else []
                            page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                            lock_after_buy_img = snap_image()
                            lock_state = "locked_bought"
                            s = step(0, 0, draft_cmd={"type": "kiln_close"})
                            continue

                    # (d) Chase 3-piece Gild-Fuse naturally with remaining earned Gold (skip while locked_bought!)
                    if lock_state != "locked_bought":
                        for _act in range(10):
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
                            valid_indices = [idx for idx, c in enumerate(cards) if c is not None]
                            if gold >= pcost and valid_indices:
                                ranked = sorted(
                                    valid_indices,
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
                                    continue
                            if gold >= pcost + rcost:
                                s = step(0, 0, draft_cmd={"type": "kiln_roll"})
                                continue
                            break

                    s = step(0, 0, draft_cmd={"type": "kiln_close"})
                    continue

                # Running combat
                has_gilded = any(g["gilded"] and not g["shattered"] for g in s["guardians"])
                need_v4_kiln = vault_ver >= 4 and (lock_state != "done" or not sell_targets_saved)
                need_kiln = (not kiln_affordable_saved) or (not swap_saved) or (mount_kiln_img is None) or (not has_gilded) or need_v4_kiln
                mx, my, inter = nav_vec(s, i, seek_kiln=need_kiln)
                windup = any(e["role"] == "heavy" and e["intent"] == "windup" for e in s["enemies"])
                should_strike = bool(s["chorus"]["readyFull"] and (windup or has_gilded or mount_kiln_img is not None or i % 24 == 0))
                s = step(mx, my, strike=should_strike, interact=inter)

                maybe_record_peak_vfx(s, "draft_run")

                # Active Gild-Fused guardian ATTACK burst vs live enemies (strictly NOT gild_fuse birth ring!)
                if has_gilded and not gild_attack_saved and s["enemies"]:
                    gild_attacks = [
                        b for b in s["bursts"]
                        if b["gilded"] and b["kind"] in ACTIVE_GUARDIAN_ATTACK_BURSTS and b["alpha01"] >= 0.35
                    ]
                    if gild_attacks:
                        page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                        snap_image().save(out_dir / "proof_v03_gild_fused_combat.png")
                        summary["gildFusedCombat"] = {
                            "captured": True,
                            "tick": s["tick"],
                            "gildedGuardians": [g["kind"] for g in s["guardians"] if g["gilded"]],
                            "gildedAttackBursts": [b["kind"] for b in gild_attacks],
                            "enemiesOnScreen": len(s["enemies"]),
                        }
                        gild_attack_saved = True

                # Post-mount elemental combo reaction burst!
                if mount_kiln_img is not None and not combo_saved:
                    combos = [b for b in s["bursts"] if b["kind"] in COMBO_BURSTS and b["alpha01"] >= 0.3]
                    if combos:
                        page.evaluate("() => window.__SUNGLAZE_RUNNER__.renderNow()")
                        combo_img = snap_image()
                        make_before_after(
                            mount_kiln_img,
                            combo_img,
                            f"Mount -> Combo  |  {mounted_payload_label} -> {mounted_target_label}  |  Burst: {combos[0]['kind']}",
                            left_label=f"MOUNTED ({mounted_payload_label})",
                            right_label=f"COMBO ({combos[0]['kind']})",
                        ).save(out_dir / "proof_v03_mount_and_combo.png")
                        summary["mountAndCombo"] = {
                            "captured": True,
                            "mountTick": mount_tick,
                            "comboTick": s["tick"],
                            "mountedPayload": mounted_payload_label,
                            "targetGuardian": mounted_target_label,
                            "comboBursts": [b["kind"] for b in combos],
                        }
                        combo_saved = True

            # Save fallback mount snapshot if mount happened without hitting combo window in 9500 ticks
            if mount_kiln_img is not None and not combo_saved:
                mount_kiln_img.save(out_dir / "proof_v03_mount_and_combo.png")
                summary["mountAndCombo"] = {
                    "captured": False,
                    "mountCapturedOnly": True,
                    "mountTick": mount_tick,
                    "mountedPayload": mounted_payload_label,
                    "targetGuardian": mounted_target_label,
                }

            gild_tick = summary["gildFusedCombat"].get("tick") if isinstance(summary["gildFusedCombat"], dict) else None
            chosen_vfx = next((c for c in vfx_candidates if c[1] != gild_tick), None)
            if chosen_vfx is None and vfx_candidates:
                chosen_vfx = vfx_candidates[0]
            if chosen_vfx is not None:
                chosen_vfx[2].save(out_dir / "proof_v04_peak_vfx.png")
                summary["peakVfxFrame"] = chosen_vfx[3]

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
