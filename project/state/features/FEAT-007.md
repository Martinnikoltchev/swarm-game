# FEAT-007 — `v0.4` WebGL2 2.5D Sunlit Art Rethink & Unified Cast/UI Polish (`ROUND-012`)

- **Round:** `ROUND-012` (`v0.4` Finding — 2-Strike Rethink)
- **Active Milestone Cut:** `project/state/ROADMAP.md` §2 — stop scrolling in 10 real-engine seconds vs. `concept_sunglaze_mood.jpg` (with caveats) & `COMPETITOR_MAP.md`.

## 1. Player-Visible Goal
Replace the flat Canvas 2D Bezier/brick prototype across **100% of the visible surface** (`Hard Floor #4` whole-cast cohesion — zero partial replacements) with a zero-dep **WebGL2 2.5D stylized lighting/material/VFX renderer** (`ArenaRenderer` + `PortraitProvider`) backed by cohesive **`$0` baked painterly Mediterranean kiln-craft sprite, tile, prop, and portrait atlases** under `game/content/baked/`:
- **Environment:** Sunlit darker terracotta & weathered limestone flagstones (GPU Sobel normal/bump relief + directional warm key sunlight + cool shadow grade), recessed animated turquoise aqueduct canals with caustic ripples & stone coping, arched canal crossings, and raised Mediterranean parapet eaves/cypress/amphorae outside hitboxes.
- **Whole Cast & Props:** Cohesive painterly Hero (heroic kiln-warden, zero chibi), all 12 Guardians (rich unique glazes, white accent trim, molten gold outline shader strictly reserved for Gild-Fused), all 4 Enemies (`swarmer`, `thrower`, `heavy`, monumental furnace `Kiln-Warden` Boss), Cold/Hot Kilns, Resonant Pillars, Drops, and all 8 Payload Icons + live Level-Up Chorus Preview.
- **4 `ROUND-011` Framing & UI Fixes:** (a) screen-space `SUNGLAZE` intro banner offset clear of center combat, (b) gentle Boss camera framing bias + tighter Boss HP bar so `Kiln-Warden` never clips behind top HUD on arrival, (c) seamless WebGL2 apron eliminating the `16:9` lower-right pale strip, and (d) cohesive Title showcase framing (no flat brown box hiding the live arena/pillars), concise Hot Kiln header copy, reconciled `SFX ON` audio labels, `Slot → [Holder]` buttons, and zero mundane gold outside Gild-Fused (accessible amber/ivory focus ring).

## 2. Upfront Expected Check / Protocol Shifts
- **Zero simulation or protocol changes:** `game/packages/sim-core/**` and `protocol-lock.json` (`proto 6`, `d9ea4b9d`) remain 100% untouched.
- **Assets & Provenance:** Baked PNG/WebP atlases under `game/content/baked/` (each well under `check-asset-bloat.mjs`'s `2.00 MiB` cap, zero symlinks), slicing/processing recipe in `game/content/recipes/build_atlases.py`, raw scratch sheets outside git (`game/content/drafts/` or `/tmp`), and complete entries logged in `game/content/ASSETS.md`.
- **Expected checks:** `studio-os/scripts/check.sh` 8/8 gates pass, including `verify-browser.py` WebGL2 composited canvas capture + `rAF` p95 `< 50ms` in headless SwiftShader Chrome 158; 3-lens blind eval staged via `stage-blind.py` against `concept_sunglaze_mood.jpg` & `COMPETITOR_MAP.md` (`0/3` HF4 partial-cast flags required to merge live).

## 3. Player Attention Cost & What Gets Simplified / Cut
- **Simplifies / retires:** Pure Canvas 2D Bezier entity/brick rendering (`art-entities.ts` / `art-textures.ts` retired from active path — kept only if needed or removed cleanly once WebGL2 + baked atlases replace every surface); cuts wordy Hot Kiln header instructions and duplicate intro/HUD clutter.
- **Attention cost:** Zero new mechanics or menus; same 2-beat Level-Up/Hot Kiln controls and `FocusNav` zones.
