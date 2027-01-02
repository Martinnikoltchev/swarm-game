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

## 4. `[HOLDING-HF4]` Handoff Status (`EXITED_READY_TO_RESUME` — `PR #30`)
- **Completed & Verified (`check.sh` 8/8 PASS, `rAF med=33.3ms p95=33.4ms`, `0` sim/protocol changes):**
  - 6 baked WebP atlases (`741.2 KiB` total) + `atlases.json` + `game/content/recipes/build_atlases.py` + `game/content/ASSETS.md` provenance.
  - Zero-dep `SunlitWebGL2Renderer` (`webgl2-renderer.ts`) + `BakedPortraitProvider` (`baked-assets.ts`); deleted `art-entities.ts` & `art-textures.ts`.
  - Pooled GPU-composited DOM diegetic layer (`#hud-diegetic-layer`), single `STREAM_DRAW` uploads, `mediump` shaders, `stepTicks` phase-transition render sync.
  - Sunlit limestone/terracotta dual-scale causeways, recessed jade-turquoise moat clear of Boss/Hero combat axis, beveled ceramic-bronze modal buttons, unstretched `#preview-canvas` w/ layered bloom VFX, bronze foot pips, shattered shard plinth + reform timer, suppressed duplicate `KILN 24m` chevrons, clean `SFX ON` / Hot Kiln / combo copy.
  - Wave 1 blind A/B (`00d36cdaba11`): decisively beat `r011_canvas2d`.
  - Wave 2 fresh 3-lens blind eval (`9890863f141e`): `Reference/Market=PASS` HF4, `Player-Only=FLAG`, `Intent=FLAG` (**`2/3` HF4 -> merge blocked**; scroll-stop `0/3` `not yet`).
- **Remaining Seams to Clear Before Merging Live (`DO NOT MERGE UNTIL UNIFIED`):**
  1. **Barren northern boss courtyard & floor depth (`02`, `06`, `07`):** Break remaining repeated bricks outside the mosaic with varied masonry/inlays/cracks/kiln-yard props/perimeter walls & arches/sun-dappled shadows framing the Boss courtyard and 16:9 flanks.
  2. **Water canal grounding & kiln honesty:** Keep enemies/caster off water strips (visual curb/splash/nav), keep Title corner kilns clear of canal corners (`01_title`), de-duplicate the 4 identical kiln stamps (flip/variant/pot layout), and **remove the pale/yellow floor dais halo under COLD dark kilns (`02`, `07`)**.
  3. **VFX & pickup craft bar:** Replace glossy teal sphere `drop_xp` orbs with crisp faceted ceramic/aqua shard sprites w/ solid ground contact shadows, sharpen inked cel-shaded melee crescent slashes (less Gaussian blur) & non-square shards, and boost `HOLD THE TERRACE` banner contrast.
  4. **Minor UI/copy polish & framing:** `05_hot_kiln` show/explain Shard single-card reroll button & style `→`/`←` buttons + `X` keycap badge in `04_levelup_draft`; `04_levelup_draft` clarify `"Payload"` / `"prior guardian shape"` / unintroduced `Ember`/`Tide`; avoid top-edge clipping of northern caster/pillars; refine `KILN · E` dot legend & Hero/Boss ceramic IP harmony (optional art upgrade).
  5. Re-run `check.sh` 8/8 + fresh 3-lens blind eval (`<2/3` HF4 required before `land.sh`; consider capturing peak late-run 3–4 guardian / Gild-Fused / Boss attack showcase if supported).
