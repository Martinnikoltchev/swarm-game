#!/usr/bin/env python3
"""Build cohesive SUNGLAZE baked WebP sprite/tile/icon atlases from raw source sheets.

Usage:
  python3 game/content/recipes/build_atlases.py <raw_source_dir> <out_baked_dir>

Raw source sheets are kept strictly outside git (e.g. game/content/drafts/ or artifact dir).
This script slices each grid cell, removes flat white background via border flood-fill
(preserving internal white ceramic accents!), applies edge decontamination + soft AA feather,
auto-crops tightly with padding, packs crisp RGBA WebP atlases (< 2 MiB each), and emits
`atlases.json` with normalized UV rects and ground-anchor metadata.
"""
from __future__ import annotations

import collections
import glob
import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageEnhance, ImageFilter


def find_latest(raw_dir: Path, prefix: str) -> Path:
    matches = sorted(raw_dir.glob(f"{prefix}*.jpg")) + sorted(raw_dir.glob(f"{prefix}*.png"))
    if not matches:
        raise FileNotFoundError(f"Missing source sheet matching '{prefix}*' in {raw_dir}")
    return matches[-1]


def remove_white_bg_floodfill(
    img: Image.Image,
    *,
    bg_lum: int = 236,
    bg_sat: int = 24,
    soft_lum: int = 205,
    soft_sat: int = 34,
    clear_enclosed_bg: bool = False,
    min_enclosed_area: int = 120,
) -> Image.Image:
    """BFS border flood-fill removing white background while keeping internal white accents."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_hard_bg(r: int, g: int, b: int) -> bool:
        mx = r if r >= g and r >= b else (g if g >= b else b)
        mn = r if r <= g and r <= b else (g if g <= b else b)
        lum = (r * 299 + g * 587 + b * 114) // 1000
        return lum >= bg_lum and (mx - mn) <= bg_sat

    def is_soft_bg(r: int, g: int, b: int) -> bool:
        mx = r if r >= g and r >= b else (g if g >= b else b)
        mn = r if r <= g and r <= b else (g if g <= b else b)
        lum = (r * 299 + g * 587 + b * 114) // 1000
        return lum >= soft_lum and (mx - mn) <= soft_sat

    visited = bytearray(w * h)
    q: collections.deque[tuple[int, int]] = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x, y))

    while q:
        x, y = q.popleft()
        if x > 0:
            idx = y * w + (x - 1)
            if not visited[idx]:
                r, g, b, _ = px[x - 1, y]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x - 1, y))
        if x + 1 < w:
            idx = y * w + (x + 1)
            if not visited[idx]:
                r, g, b, _ = px[x + 1, y]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x + 1, y))
        if y > 0:
            idx = (y - 1) * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y - 1]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x, y - 1))
        if y + 1 < h:
            idx = (y + 1) * w + x
            if not visited[idx]:
                r, g, b, _ = px[x, y + 1]
                if is_hard_bg(r, g, b):
                    visited[idx] = 1
                    q.append((x, y + 1))

    # Optional: clear large trapped white gaps (e.g. between legs/wings/spear/censer chain)
    if clear_enclosed_bg:
        seen_enc = bytearray(w * h)
        for y in range(h):
            for x in range(w):
                idx = y * w + x
                if visited[idx] or seen_enc[idx]:
                    continue
                r, g, b, _ = px[x, y]
                if not (r >= 247 and g >= 247 and b >= 247):
                    continue
                comp: list[tuple[int, int]] = []
                cq: collections.deque[tuple[int, int]] = collections.deque([(x, y)])
                seen_enc[idx] = 1
                while cq:
                    cx, cy = cq.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not visited[nidx] and not seen_enc[nidx]:
                                nr, ng, nb, _ = px[nx, ny]
                                if nr >= 244 and ng >= 244 and nb >= 244:
                                    seen_enc[nidx] = 1
                                    cq.append((nx, ny))
                if len(comp) >= min_enclosed_area:
                    for cx, cy in comp:
                        visited[cy * w + cx] = 1

    # Zero out background pixels
    for y in range(h):
        row = y * w
        for x in range(w):
            if visited[row + x]:
                px[x, y] = (0, 0, 0, 0)

    # 2-pass edge anti-halo decontamination against background white
    for pass_idx in range(2):
        updates: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(h):
            row = y * w
            for x in range(w):
                if visited[row + x]:
                    continue
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                adj_bg = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        adj_bg = True
                        break
                if adj_bg and is_soft_bg(r, g, b):
                    lum = (r * 299 + g * 587 + b * 114) // 1000
                    # Smoothly fade light neutral fringe pixels and darken toward ink contour
                    t = max(0.0, min(1.0, (244 - lum) / 40.0))
                    new_a = int(a * (t * 0.45 if pass_idx == 0 else t * 0.72))
                    if new_a < 28:
                        updates.append((x, y, (0, 0, 0, 0)))
                    else:
                        # Un-blend against white background gently
                        af = new_a / 255.0
                        nr = max(0, min(255, int((r - 255 * (1.0 - af)) / max(0.35, af))))
                        ng = max(0, min(255, int((g - 255 * (1.0 - af)) / max(0.35, af))))
                        nb = max(0, min(255, int((b - 255 * (1.0 - af)) / max(0.35, af))))
                        updates.append((x, y, (nr, ng, nb, new_a)))
        for x, y, val in updates:
            px[x, y] = val

    return rgba


def crop_and_fit(rgba: Image.Image, target_w: int, target_h: int, pad: int = 8, bottom_align: bool = True) -> tuple[Image.Image, dict[str, float]]:
    bbox = rgba.getbbox()
    if not bbox:
        raise ValueError("Sprite cutout is completely empty!")
    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    inner_w = max(1, target_w - pad * 2)
    inner_h = max(1, target_h - pad * 2)
    scale = min(inner_w / cw, inner_h / ch)
    nw = max(1, round(cw * scale))
    nh = max(1, round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = (target_h - pad - nh) if bottom_align else (target_h - nh) // 2
    out.paste(resized, (ox, oy), resized)

    # Normalized anchor inside the packed cell
    anchor_x = 0.5
    anchor_y = (oy + nh * 0.92) / target_h if bottom_align else 0.5
    return out, {
        "anchorX": round(anchor_x, 4),
        "anchorY": round(anchor_y, 4),
        "contentW": round(nw / target_w, 4),
        "contentH": round(nh / target_h, 4),
        "aspect": round(nw / max(1, nh), 4),
    }


def make_seamless_tile(img: Image.Image, size: int, dark_mult: float = 1.0, sat_mult: float = 1.0, warm_bias: tuple[float, float, float] = (1.0, 1.0, 1.0)) -> Image.Image:
    sq = img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    if sat_mult != 1.0:
        sq = ImageEnhance.Color(sq).enhance(sat_mult)
    if dark_mult != 1.0 or warm_bias != (1.0, 1.0, 1.0):
        px = sq.load()
        wr, wg, wb = warm_bias
        for y in range(size):
            for x in range(size):
                r, g, b = px[x, y]
                px[x, y] = (
                    max(0, min(255, int(r * dark_mult * wr))),
                    max(0, min(255, int(g * dark_mult * wg))),
                    max(0, min(255, int(b * dark_mult * wb))),
                )
    return sq


def pack_grid_atlas(
    items: list[tuple[str, Image.Image, dict[str, float]]],
    cols: int,
    rows: int,
    cell_w: int,
    cell_h: int,
    atlas_file: str,
) -> tuple[Image.Image, dict[str, Any]]:
    atlas_w = cols * cell_w
    atlas_h = rows * cell_h
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames: dict[str, Any] = {}
    for idx, (name, tile, meta) in enumerate(items):
        c = idx % cols
        r = idx // cols
        x0 = c * cell_w
        y0 = r * cell_h
        atlas.paste(tile, (x0, y0), tile)
        frames[name] = {
            "atlas": atlas_file,
            "u0": round(x0 / atlas_w, 6),
            "v0": round(y0 / atlas_h, 6),
            "u1": round((x0 + cell_w) / atlas_w, 6),
            "v1": round((y0 + cell_h) / atlas_h, 6),
            "px": [x0, y0, cell_w, cell_h],
            **meta,
        }
    return atlas, frames


def extract_grid(sheet: Image.Image, cols: int, rows: int, trim_px: int = 8) -> list[Image.Image]:
    w, h = sheet.size
    cw = w / cols
    ch = h / rows
    out = []
    for r in range(rows):
        for c in range(cols):
            x0 = max(0, int(round(c * cw)) + trim_px)
            y0 = max(0, int(round(r * ch)) + trim_px)
            x1 = min(w, int(round((c + 1) * cw)) - trim_px)
            y1 = min(h, int(round((r + 1) * ch)) - trim_px)
            out.append(sheet.crop((x0, y0, x1, y1)))
    return out


def remove_outer_icon_bg(img: Image.Image) -> Image.Image:
    """Clean white outside rounded-square painted ability medallions."""
    return remove_white_bg_floodfill(img, bg_lum=238, bg_sat=22, soft_lum=208, soft_sat=30, clear_enclosed_bg=False)


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage: build_atlases.py <raw_source_dir> <out_baked_dir>", file=sys.stderr)
        return 2
    raw_dir = Path(sys.argv[1]).resolve()
    out_dir = Path(sys.argv[2]).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Floor textures (1024x1024 RGB WebP — low-noise darker terracotta + muted cooler limestone)
    terra_src = Image.open(find_latest(raw_dir, "terracotta_floor_tile"))
    terra_tile = make_seamless_tile(terra_src, 1024, dark_mult=0.78, sat_mult=0.90, warm_bias=(1.03, 0.96, 0.91))
    terra_path = out_dir / "terracotta_floor.webp"
    terra_tile.save(terra_path, format="WEBP", quality=86, method=6)

    lime_src = Image.open(find_latest(raw_dir, "limestone_apron_tile"))
    lime_tile = make_seamless_tile(lime_src, 1024, dark_mult=0.84, sat_mult=0.80, warm_bias=(0.99, 0.98, 0.96))
    lime_path = out_dir / "limestone_apron.webp"
    lime_tile.save(lime_path, format="WEBP", quality=84, method=6)

    # 2. Guardians Atlas (12 guardians packed in 4x3 grid @ 256x256 = 1024x768)
    g1_sheet = Image.open(find_latest(raw_dir, "guardians_batch_1"))
    g2_sheet = Image.open(find_latest(raw_dir, "guardians_batch_2"))
    g1_names = ["lion", "crane", "boar", "owl", "ibis", "tortoise"]
    g2_names = ["ram", "falcon", "cobra", "stag", "bull", "griffin"]
    guardian_items: list[tuple[str, Image.Image, dict[str, float]]] = []

    for name, cell in zip(g1_names, extract_grid(g1_sheet, 3, 2, trim_px=6)):
        cut = remove_white_bg_floodfill(cell, bg_lum=236, bg_sat=24, clear_enclosed_bg=True, min_enclosed_area=180)
        tile, meta = crop_and_fit(cut, 256, 256, pad=10, bottom_align=True)
        guardian_items.append((name, tile, meta))
    for name, cell in zip(g2_names, extract_grid(g2_sheet, 3, 2, trim_px=6)):
        cut = remove_white_bg_floodfill(cell, bg_lum=236, bg_sat=24, clear_enclosed_bg=True, min_enclosed_area=180)
        tile, meta = crop_and_fit(cut, 256, 256, pad=10, bottom_align=True)
        guardian_items.append((name, tile, meta))

    g_atlas, g_frames = pack_grid_atlas(guardian_items, 4, 3, 256, 256, "assets/atlas_guardians.webp")
    g_path = out_dir / "atlas_guardians.webp"
    g_atlas.save(g_path, format="WEBP", quality=89, method=6)

    # 3. Actors & World Props Atlas (4x3 grid @ 256x256 = 1024x768)
    he_sheet = Image.open(find_latest(raw_dir, "hero_enemies_sheet"))
    he_names = ["hero", "swarmer", "thrower", "heavy"]
    pr_sheet = Image.open(find_latest(raw_dir, "props_env_sheet"))
    pr_names = ["kiln_cold", "kiln_hot", "pillar", "cypress"]
    dp_sheet = Image.open(find_latest(raw_dir, "drops_plaza_sheet"))
    dp_names = ["drop_xp", "drop_gold", "drop_shard", "plaza_mosaic"]
    boss_src = Image.open(find_latest(raw_dir, "boss_kiln_warden"))

    actor_items: list[tuple[str, Image.Image, dict[str, float]]] = []
    for name, cell in zip(he_names, extract_grid(he_sheet, 2, 2, trim_px=6)):
        cut = remove_white_bg_floodfill(cell, bg_lum=234, bg_sat=26, clear_enclosed_bg=True, min_enclosed_area=120)
        tile, meta = crop_and_fit(cut, 256, 256, pad=8, bottom_align=True)
        actor_items.append((name, tile, meta))

    for name, cell in zip(pr_names, extract_grid(pr_sheet, 2, 2, trim_px=6)):
        cut = remove_white_bg_floodfill(cell, bg_lum=234, bg_sat=26, clear_enclosed_bg=True, min_enclosed_area=200)
        tile, meta = crop_and_fit(cut, 256, 256, pad=8, bottom_align=True)
        actor_items.append((name, tile, meta))

    for name, cell in zip(dp_names, extract_grid(dp_sheet, 2, 2, trim_px=8)):
        is_xp = name == "drop_xp"
        cut = remove_white_bg_floodfill(
            cell,
            bg_lum=240 if is_xp else 234,
            bg_sat=18 if is_xp else 24,
            soft_lum=216 if is_xp else 206,
            clear_enclosed_bg=False,
        )
        tile, meta = crop_and_fit(cut, 256, 256, pad=10, bottom_align=False)
        actor_items.append((name, tile, meta))

    # Boss in dedicated crisp 512x512 RGBA sprite (massive centerpiece presence!)
    boss_cut = remove_white_bg_floodfill(boss_src, bg_lum=224, bg_sat=28, soft_lum=194, soft_sat=36, clear_enclosed_bg=True, min_enclosed_area=140)
    boss_tile, boss_meta = crop_and_fit(boss_cut, 512, 512, pad=12, bottom_align=True)
    boss_path = out_dir / "sprite_boss.webp"
    boss_tile.save(boss_path, format="WEBP", quality=90, method=6)

    a_atlas, a_frames = pack_grid_atlas(actor_items, 4, 3, 256, 256, "assets/atlas_actors.webp")
    a_path = out_dir / "atlas_actors.webp"
    a_atlas.save(a_path, format="WEBP", quality=89, method=6)

    # 4. Payload Medallion Icons Atlas (4x2 grid @ 192x192 = 768x384)
    pay_sheet = Image.open(find_latest(raw_dir, "payload_icons_sheet"))
    pay_names = [
        "crescendo_echo",
        "breaker_wedge",
        "seeded_burst",
        "tempo_spark",
        "twin_arc",
        "resin_coat",
        "kiln_ember",
        "tide_surge",
    ]
    pay_items: list[tuple[str, Image.Image, dict[str, float]]] = []
    for name, cell in zip(pay_names, extract_grid(pay_sheet, 4, 2, trim_px=4)):
        cut = remove_outer_icon_bg(cell)
        tile, meta = crop_and_fit(cut, 192, 192, pad=4, bottom_align=False)
        pay_items.append((name, tile, meta))
    p_atlas, p_frames = pack_grid_atlas(pay_items, 4, 2, 192, 192, "assets/atlas_payloads.webp")
    p_path = out_dir / "atlas_payloads.webp"
    p_atlas.save(p_path, format="WEBP", quality=90, method=6)

    manifest = {
        "schema_version": 1,
        "textures": {
            "terracotta_floor": "assets/terracotta_floor.webp",
            "limestone_apron": "assets/limestone_apron.webp",
            "atlas_guardians": "assets/atlas_guardians.webp",
            "atlas_actors": "assets/atlas_actors.webp",
            "sprite_boss": "assets/sprite_boss.webp",
            "atlas_payloads": "assets/atlas_payloads.webp",
        },
        "frames": {
            **g_frames,
            **a_frames,
            "boss": {
                "atlas": "assets/sprite_boss.webp",
                "u0": 0.0,
                "v0": 0.0,
                "u1": 1.0,
                "v1": 1.0,
                "px": [0, 0, 512, 512],
                **boss_meta,
            },
            **p_frames,
        },
    }
    manifest_path = out_dir / "atlases.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Save visual QA composite preview onto dark terracotta inside /tmp (NOT baked dir)
    qa_sheet = Image.new("RGB", (1024, 960), (118, 70, 48))
    qa_sheet.paste(g_atlas, (0, 0), g_atlas)
    qa_sheet.paste(a_atlas.resize((768, 576), Image.Resampling.LANCZOS), (0, 384), a_atlas.resize((768, 576), Image.Resampling.LANCZOS))
    qa_boss = boss_tile.resize((256, 256), Image.Resampling.LANCZOS)
    qa_sheet.paste(qa_boss, (768, 384), qa_boss)
    qa_pay = p_atlas.resize((512, 256), Image.Resampling.LANCZOS)
    qa_sheet.paste(qa_pay, (512, 680), qa_pay)
    qa_path = Path("/tmp/r012_atlas_qa.png")
    qa_sheet.save(qa_path)

    total = 0
    for f in sorted(out_dir.iterdir()):
        if f.is_file() and f.name != ".gitkeep":
            sz = f.stat().st_size
            total += sz
            print(f"[atlas] {f.name}: {sz / 1024:.1f} KiB")
    print(f"[atlas] TOTAL baked: {total / 1024:.1f} KiB ({total / (1024*1024):.2f} MiB) | QA: {qa_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
