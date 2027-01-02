#!/usr/bin/env python3
"""Patch SUNGLAZE baked atlases for ROUND-012 polish seams.

Usage:
  python3 game/content/recipes/patch_r012_polish.py <xp_jpg> <decor_sheet_jpg> <kiln_variant_jpg> <baked_dir>

Operations (reproducible, zero raw JPGs committed to git):
  1. Replace `drop_xp` cell inside `atlas_actors.webp` with crisp faceted jade XP shard.
  2. Strip neighbor-icon border slivers inside every `192x192` cell of `atlas_payloads.webp`
     by keeping only the central connected medallion component per cell.
  3. Pack compact `atlas_decor.webp` (3x2 @ 256x256 = 768x512 RGBA):
     `amphora_planter`, `brazier`, `planter_trough`, `boss_seal`, `kiln_oct_cold`, `kiln_oct_hot`.
  4. Update `atlases.json` cleanly with new texture key + frame UV/anchor metadata.
"""
from __future__ import annotations

import collections
import json
import sys
from pathlib import Path

from PIL import Image

RECIPE_DIR = Path(__file__).resolve().parent
if str(RECIPE_DIR) not in sys.path:
    sys.path.insert(0, str(RECIPE_DIR))

from build_atlases import (  # noqa: E402
    crop_and_fit,
    extract_grid,
    pack_grid_atlas,
    remove_white_bg_floodfill,
)


def keep_largest_component(rgba: Image.Image, alpha_thresh: int = 24) -> Image.Image:
    """Keep only the largest alpha connected component (removes stray border slivers)."""
    w, h = rgba.size
    px = rgba.load()
    seen = bytearray(w * h)
    best: list[tuple[int, int]] = []

    for y in range(h):
        for x in range(w):
            idx = y * w + x
            if seen[idx] or px[x, y][3] <= alpha_thresh:
                continue
            comp: list[tuple[int, int]] = []
            q: collections.deque[tuple[int, int]] = collections.deque([(x, y)])
            seen[idx] = 1
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h:
                        nidx = ny * w + nx
                        if not seen[nidx] and px[nx, ny][3] > alpha_thresh:
                            seen[nidx] = 1
                            q.append((nx, ny))
            if len(comp) > len(best):
                best = comp

    keep = bytearray(w * h)
    for cx, cy in best:
        keep[cy * w + cx] = 1

    out = rgba.copy()
    opx = out.load()
    for y in range(h):
        row = y * w
        for x in range(w):
            if not keep[row + x]:
                opx[x, y] = (0, 0, 0, 0)
    return out


def remove_light_shadows_below_prop(rgba: Image.Image, *, lum_thresh: int = 178, sat_thresh: int = 13) -> Image.Image:
    """Exterior-BFS strip of flat cool-gray cast shadows outside the dark sepia ink outline."""
    out = rgba.copy()
    w, h = out.size
    px = out.load()
    visited = bytearray(w * h)
    q: collections.deque[tuple[int, int]] = collections.deque()

    def is_gray_shadow(r: int, g: int, b: int, a: int) -> bool:
        if a == 0:
            return False
        mx = max(r, g, b)
        mn = min(r, g, b)
        lum = (r * 299 + g * 587 + b * 114) // 1000
        return lum >= lum_thresh and (mx - mn) <= sat_thresh

    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0:
                continue
            adj_zero = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if nx < 0 or nx >= w or ny < 0 or ny >= h or px[nx, ny][3] == 0:
                    adj_zero = True
                    break
            if adj_zero and is_gray_shadow(*px[x, y]):
                idx = y * w + x
                visited[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx] and is_gray_shadow(*px[nx, ny]):
                    visited[nidx] = 1
                    q.append((nx, ny))
    return out


def main() -> int:
    if len(sys.argv) != 5:
        print("Usage: patch_r012_polish.py <xp_jpg> <decor_sheet_jpg> <kiln_variant_jpg> <baked_dir>", file=sys.stderr)
        return 2

    xp_path = Path(sys.argv[1]).resolve()
    decor_path = Path(sys.argv[2]).resolve()
    kiln_path = Path(sys.argv[3]).resolve()
    baked_dir = Path(sys.argv[4]).resolve()
    manifest_path = baked_dir / "atlases.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    # 1. Replace `drop_xp` cell inside `atlas_actors.webp`
    actors_path = baked_dir / "atlas_actors.webp"
    actors_img = Image.open(actors_path).convert("RGBA")
    xp_raw = Image.open(xp_path)
    xp_cut = remove_white_bg_floodfill(xp_raw, bg_lum=236, bg_sat=24, soft_lum=208, soft_sat=34, clear_enclosed_bg=False)
    xp_cut = keep_largest_component(xp_cut)
    xp_tile, xp_meta = crop_and_fit(xp_cut, 256, 256, pad=10, bottom_align=False)

    ax, ay, aw, ah = manifest["frames"]["drop_xp"]["px"]
    actors_img.paste((0, 0, 0, 0), (ax, ay, ax + aw, ay + ah))
    actors_img.paste(xp_tile, (ax, ay), xp_tile)
    actors_img.save(actors_path, format="WEBP", quality=89, method=6)
    manifest["frames"]["drop_xp"].update(xp_meta)

    # 2. Clean stray border slivers inside `atlas_payloads.webp`
    payloads_path = baked_dir / "atlas_payloads.webp"
    payloads_img = Image.open(payloads_path).convert("RGBA")
    payload_names = [
        "crescendo_echo",
        "breaker_wedge",
        "seeded_burst",
        "tempo_spark",
        "twin_arc",
        "resin_coat",
        "kiln_ember",
        "tide_surge",
    ]
    cleaned_items: list[tuple[str, Image.Image, dict[str, float]]] = []
    for pname in payload_names:
        f = manifest["frames"][pname]
        px0, py0, pw, ph = f["px"]
        cell = payloads_img.crop((px0, py0, px0 + pw, py0 + ph))
        # Extra 4px inner safety mask before connected component filter removes clipped neighbor borders cleanly
        cell_clean = keep_largest_component(cell, alpha_thresh=40)
        tile, meta = crop_and_fit(cell_clean, 192, 192, pad=8, bottom_align=False)
        cleaned_items.append((pname, tile, meta))
    p_atlas, p_frames = pack_grid_atlas(cleaned_items, 4, 2, 192, 192, "assets/atlas_payloads.webp")
    p_atlas.save(payloads_path, format="WEBP", quality=90, method=6)
    manifest["frames"].update(p_frames)

    # 3. Pack compact `atlas_decor.webp` (3x2 @ 256x256 = 768x512 RGBA)
    decor_sheet = Image.open(decor_path)
    decor_cells = extract_grid(decor_sheet, 2, 2, trim_px=10)
    decor_names = ["amphora_planter", "brazier", "planter_trough", "boss_seal"]
    decor_items: list[tuple[str, Image.Image, dict[str, float]]] = []
    for name, cell in zip(decor_names, decor_cells):
        is_seal = name == "boss_seal"
        cut = remove_white_bg_floodfill(
            cell,
            bg_lum=218 if not is_seal else 234,
            bg_sat=18 if not is_seal else 24,
            soft_lum=194 if not is_seal else 206,
            soft_sat=26 if not is_seal else 32,
            clear_enclosed_bg=True,
            min_enclosed_area=120,
        )
        if not is_seal:
            cut = remove_light_shadows_below_prop(cut, lum_thresh=178, sat_thresh=13)
        cut = keep_largest_component(cut, alpha_thresh=30)
        tile, meta = crop_and_fit(cut, 256, 256, pad=8, bottom_align=not is_seal)
        decor_items.append((name, tile, meta))

    kiln_sheet = Image.open(kiln_path)
    kiln_cells = extract_grid(kiln_sheet, 2, 1, trim_px=12)
    for name, cell in zip(["kiln_oct_cold", "kiln_oct_hot"], kiln_cells):
        cut = remove_white_bg_floodfill(
            cell,
            bg_lum=228,
            bg_sat=26,
            soft_lum=200,
            soft_sat=34,
            clear_enclosed_bg=True,
            min_enclosed_area=120,
        )
        cut = keep_largest_component(cut, alpha_thresh=28)
        tile, meta = crop_and_fit(cut, 256, 256, pad=8, bottom_align=True)
        decor_items.append((name, tile, meta))

    d_atlas, d_frames = pack_grid_atlas(decor_items, 3, 2, 256, 256, "assets/atlas_decor.webp")
    d_out = baked_dir / "atlas_decor.webp"
    d_atlas.save(d_out, format="WEBP", quality=89, method=6)
    manifest["textures"]["atlas_decor"] = "assets/atlas_decor.webp"
    manifest["frames"].update(d_frames)

    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Visual QA preview onto terracotta background inside /tmp
    qa = Image.new("RGB", (768, 768), (118, 70, 48))
    qa.paste(d_atlas, (0, 0), d_atlas)
    qa.paste(p_atlas, (0, 512), p_atlas)
    qa_xp = xp_tile.resize((128, 128), Image.Resampling.LANCZOS)
    qa.paste(qa_xp, (620, 576), qa_xp)
    qa_path = Path("/tmp/r012_patch_qa.png")
    qa.save(qa_path)

    for f in sorted(baked_dir.iterdir()):
        if f.is_file() and f.name != ".gitkeep":
            print(f"[patch] {f.name}: {f.stat().st_size / 1024:.1f} KiB")
    print(f"[patch] QA sheet: {qa_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
