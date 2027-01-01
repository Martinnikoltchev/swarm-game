# FEAT-003 — `v0.3` Final Graduation Proof & `v0.4` Sculpted Ceramic Art / 10-Second Motion Spike

- **Round:** `ROUND-007` · **Status:** Pre-implementation brief (Product Lead)
- **Active Versions & Mode:** `v0.3` (`Finding` — final graduation proof) + `v0.4` (`Finding` — #1 judge-flagged art/motion spike)
- **North Star Anchor:** `studio/ROOT_ASK.md` (Entries 1–4: sunlit Hearthstone/League-neutral craft, zero dark/chibi/blocky look, zero WoW, `$0` spend, zero human alpha testing, zero partial art migrations).
- **Hard Constraint:** Zero `packages/sim-core` edits, zero `SIM_PROTOCOL` changes (`SIM_PROTOCOL_VERSION = 3`, `SIM_PROTOCOL_HASH = 'edfd608c'`), zero `package.json` dependencies, zero edits to `apps/web/src/audio-synth.ts`.

## 1. What a Player Will Notice

### A. Sculpted Sunlit Glazed-Ceramic Art (Complete Visible Set — Hard Floor #4)
Every bare geometric token and flat brown floor surface in `apps/web/` is replaced together using deterministic procedural TypeScript Canvas 2D (`$0`, zero external or AI-generated image assets):
- **All 6 Guardians (on-field AND card/HUD portraits via `drawGuardianPortrait`):** Sculpted rigid-jointed ceramic beasts—`Lion`, `Crane`, `Boar`, `Owl`, `Ibis`, and `Tortoise`—with kiln-glaze specular highlights, bevel shading, grounded contact shadows, directional facing/recoil/idle articulation, visible open payload sockets, and **molten-gold outline/crest exclusivity reserved strictly for 3-piece Gild-Fused guardians**. White ceramic remains trim-only.
- **Hero:** Articulated Porcelain-Ivory kiln-warden hero with unmistakable Tier-1 contrast, grounded shadow, expressive motion silhouette, and progressive ceramic crack plates matching integrity state.
- **Enemies & Boss (distinct matte dark silhouettes vs. glazed player band):** Sculpted matte-stone/charcoal `Swarmer`, `Thrower` (tether + fuse), and `Heavy` (armored silhouette + break-ring), plus a formidable sculpted horned `Kiln-Warden` boss matching its Minute-0 parapet preview and live HP bar.
- **Terracotta Courtyard & Map Devices:** Low-noise kiln-baked terracotta and weathered limestone tiles, subtle surface grain, stepped rim/parapet bevels, warm sunlit directional key-light + contact shadows, sculpted `Kilns` (cold vs. glowing hot state + clear door signifiers), and sculpted `Resonant Stone Pillars`. **Zero-Puddle Floor Rule holds strictly:** no friendly floor decals or noisy textures obscuring crimson danger rings.

### B. Clearer Read-Only Synergy / Combo Hints in UI
Using strictly existing exported `GUARDIAN_CATALOG`, `PAYLOAD_CATALOG`, and `RenderState` fields (no new simulation rules or trait ladders), clarify existing elemental/line-order synergies and slot relationships in the Level-Up 5-card tray, Hot Kiln tray, and HUD badges so players spot combos (e.g., open slot fit, order synergy, Gild-Fuse progress) at a glance without tooltip walls.

### C. `v0.3` Missing Proof & `v0.4` 10-Second Real-Engine Motion Artifact (PR A Instrument)
New additive script `packages/verify/capture-motion.py` produces outside the repo (`/tmp/studio-blind-eval/`):
1. Four previously uncaptured `v0.3` proof PNGs: (a) active **Shard pickup + `1`-Shard surgical reroll** (4 other cards unchanged), (b) **populated 3-slot Sideboard swap**, (c) **on-field Gild-Fused guardian firing molten gold**, and (d) **post-Strike 360° band autonomy** (no AoE target-dogpiling onto cleared ground).
2. A **10-second real-engine motion clip** (16-frame ordered filmstrip/contact-sheet PNG + animated WebP/GIF when encoding tooling is available in the VM) spanning movement, Chorus charge light traveling down the line, Strike impact, shatter/reform, and/or Gild-Fuse/Heavy break action.

## 2. Player Attention Cost & What We Simplify / Cut / Defer

- **Attention Cost Budget:**
  - *Visual complexity:* Higher per-entity material detail MUST **decrease** scan time, not add visual noise. Maintain strict 5-tier figure-ground separation (1. Hero → 2. My Band + Chorus light → 3. [reserved for Friends] → 4. Matte Enemies + top-layer crimson danger rings → 5. Low-noise terracotta floor).
  - *UI copy:* Synergy badges are crisp icon + short-label tags only (no paragraphs, no modal footer clutter, no new resource counters).
- **Explicitly Simplified / Deferred / Cut (Do NOT Build in `ROUND-007`):**
  - No cross-run meta-currency or defeat-screen unlock stub (parked for `v0.5`; avoids half-migrated surface).
  - No new guardians (stay at 6), no new payloads (stay at 8), no new Heroes, no Map 2, no Diver enemy (parked for `v0.5`/`v0.7`).
  - No co-op netcode or 4-squad stress scenes yet (note honestly: 4-squad readability remains open for `v0.4`→`v0.6`).
  - No `Three.js` / `blender` install or npm dependencies (`registry.npmjs.org` blocked offline). Log Canvas 2D as the `v0.4` Finding spike in `studio/DECISIONS.md`; reopen `Three.js + bpy` only if the spike fails visual scrutiny.
  - No gameplay/economy/balance tuning in `packages/sim-core`.

## 3. Upfront Expected Check Shifts

| Surface / Gate | Expected Shift |
| :--- | :--- |
| `packages/sim-core/**` | **ZERO edits.** |
| `SIM_PROTOCOL_VERSION` / `SIM_PROTOCOL_HASH` | **ZERO shift** (`v3` / `edfd608c`). |
| `studio/ratchets.json` | **ZERO edits** (`earned_ratchets: []`; all 4 Hard Floors hold). |
| `scripts/check.sh`, `scripts/land.sh` | **ZERO edits.** |
| `packages/verify/holdouts/v03-replay-vault.json` | **ZERO edits.** |
| `packages/verify/verify-browser.py` & `capture-reel.py` | **Unchanged & must stay green.** PR B preserves `window.__SUNGLAZE_RUNNER__` API (`freezeLoop`, `stepBatch`, `getSnapshot`, `renderNow`, preview/focus hooks). |
| `apps/web/src/audio-synth.ts` | **ZERO edits.** Audio remains `"unjudged"`. |
| `packages/verify/capture-motion.py` (PR A only) | **Additive new file.** Pure capture script; never alters `check.sh` pass/fail behavior or existing holdouts. |
| Visual / Liveness checks (`verify-browser.py`) | Expect **non-identical PNG bytes** (intentionally richer canvas art) and **0 console errors / 0 page errors / 0 external requests / identical replay state hashes** (Node V8 ↔ Chrome 158 V8 bit-exact parity preserved). |
| Build compatibility (`build-trusted.mjs`) | New `.ts` files under `apps/web/src/` must use strip-safe TS (`mode: 'strip'`, no `enum`/parameter properties/`namespace`) with `.js` relative imports. No static image/font files added under `apps/web/`. |

*If any `check.sh` gate unexpectedly fails, stop and emit ONLY the 3-field JSON stub (`studio/ops/ratchet_review_request.schema.json`)—never loosen thresholds or touch protected files from PR B.*

## 4. Separate Evaluation Bars (No Scalar Scores)

Keep every milestone verdict **`"not confirmed by people"`**. Evaluate **`v0.3`** and **`v0.4`** as two distinct questions via isolated outside-repo blind judges (`/tmp/studio-blind-eval/`, neutral filenames):

### A. `v0.3` Graduation Bar (`studio/ROADMAP.md` §1)
*Question:* **"Does building the band create real tactical decisions and make runs compellingly replayable?"**
- Blind judges inspect the 4 new `v0.3` proof PNGs alongside the existing `v0.3` Reel moments (Shard pickup + 1-Shard surgical reroll leaving other 4 slots intact; populated 3-slot Sideboard swap; on-field Gild-Fused molten-gold guardian firing; post-Strike 360° autonomy; legible UI combo hints).
- Passes when fresh blind judges (`Player-Only`, `Intent`, `Reference/Market`) agree the tactical drafting loop is answered as well as an autonomous studio can answer it (**no major unanswered evidence gaps**). `"Not yet"` returns a crisp reason and keeps `v0.3` open.
- **Note on `v0.4` art:** Judges evaluate *tactical decisions & replayability* independently of whether the visual overhaul finishes the scroll-stop bar.

### B. `v0.4` Art & Motion Spike Bar (`studio/ROADMAP.md` §1)
*Question:* **"Would a skeptical player stop scrolling for ten real-engine seconds of this game?"**
- Blind judges review the sculpted sunlit arena stills + 16-frame 10s motion contact sheet (and animated WebP/GIF **only if verified as truly animated via `view_file`**; otherwise declare continuous motion/hit-feel `"unjudged"`).
- **Audio:** Explicitly **`"unjudged"`** (no acoustic verification in this round).
- **4-Squad Readability & Rival Footage:** Explicitly declare **`"unjudged"`** for 4P squad scenes (not yet built) and live rival video comparisons if offline DNS blocks real rival store clips (reference `studio/COMPETITOR_MAP.md` honestly without fabricating clip comparisons).
- **Complete Set Check (Hard Floor #4):** Verify zero leftover geometric placeholders mixed with sculpted entities across field units, portraits, Boss, Pillars, Kilns, and floor.
- **Art/IP Check:** Confirm sunlit neutral-vibrant mood (not dark/melancholy, not chibi/blocky, zero WoW), clear crimson danger rings over terracotta, molten gold reserved exclusively for 3-piece Gild-Fusing, and `studio/ASSETS.md` updated for procedural Canvas 2D (`$0`, zero AI-image-disclosure ambiguity; `concept_sunglaze_mood.jpg` remains non-shipping reference).

*Note:* If `v0.4` spike lands cleanly in craft quality yet judges still say `"not yet"` to stopping-to-scroll (e.g., silhouette fidelity, animation weight, or missing rival footage/4-squad proof), **keep `v0.4` open** and iterate rather than prematurely graduating.

## 5. Write-Firewall PR Split & Cleanup Plan

1. **PR A — `round/r007-motion-and-proof-instruments` (Protected-Only Branch):**
   - **Allowed paths:** `packages/verify/capture-motion.py` (only!).
   - **Forbidden paths:** `studio/features/*`, `studio/ASSETS.md`, `apps/web/*`, `packages/sim-core/*`, `scripts/check.sh`, `studio/ratchets.json`, `packages/verify/holdouts/v03-replay-vault.json`.
   - **Land via:** `bash scripts/land.sh` (verify against `origin/main`, PR merge if direct `main` push returns HTTP 403).
2. **PR B — `round/r007-v04-ceramic-art` (Game + Docs Branch):**
   - **Commit 1 (Pre-Implementation):** Add `studio/features/FEAT-003.md` verbatim **before** editing `apps/web/*`.
   - **Craft Commits:** `apps/web/*` complete sculpted ceramic set + read-only UI combo/synergy badges (`audio-synth.ts` and `window.__SUNGLAZE_RUNNER__` untouched) + `studio/ASSETS.md` provenance ledger entry (`100% original procedural TypeScript Canvas 2D code — $0, zero external/AI images`).
   - **Final Landing Commit (after blind judging):** Update changed lines in `studio/ROADMAP.md`, `studio/GAME_DESIGN.md` (if visual notes update), `studio/DECISIONS.md` (log Canvas 2D `v0.4` spike + any `v0.3` graduation / `v0.4` verdict), close `ROUND-007` in `studio/LOG.md`, **and delete completed `studio/features/FEAT-003.md`** (if `v0.4` continues across rounds as a multi-round job, keep `FEAT-003.md` pruned or supersede with `FEAT-004.md` cleanly).
   - **Verification & Attachments:** Capture proof PNGs + 10s motion contact sheet/animation via `capture-motion.py` + `capture-reel.py`, stage neutral copies outside the repo (`/tmp/studio-blind-eval/`), run isolated blind judges, attach Reel PNGs + clip to the GitHub Release if `v0.3` graduates (and draft/send Founder release notes per `studio-window` §4).
   - **Land via:** `bash scripts/land.sh` (PR B lands strictly after PR A merges to `main`).
