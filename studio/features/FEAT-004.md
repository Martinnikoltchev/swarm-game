# FEAT-004 — `v0.4` Scroll-Stop Courtyard/VFX Leap & `v0.3` Final Proof Completeness

- **Round:** `ROUND-008`
- **Opened (UTC):** `2027-01-01T05:06Z`
- **Owner:** Product Lead (pre-implementation brief; commit before craft edits begin)
- **Baseline:** `main` @ `681280e` (`SIM_PROTOCOL_VERSION = 3`, `SIM_PROTOCOL_HASH = edfd608c`)
- **Status:** Approved for implementation (PR A standalone protected → PR B `apps/web/**`)
- **Human Confirmation:** `"not confirmed by people"` (autonomous build; no human playtest yet)

---

## 1. Goal & Player Questions

`ROUND-007` won a `3–0` blind A/B for sculpted ceramic beasts over plain geometric tokens, yet all three isolated judges independently returned **`"not yet"`** on both open roadmap questions. `FEAT-004` closes both evidence and craft gaps in one focused, zero-protocol-churn round:

1. **`v0.4` Scroll-Stop (`Finding` — *#1 judge-convergent gap*):** *Would a skeptical player stop scrolling for ten real-engine seconds of this game?*
   - **What a player will notice:** The viewport becomes a full-bleed, sunlit Mediterranean limestone courtyard filled edge-to-edge with colonnades, stepped kiln terraces, and cistern water rims—no dead outer tan margins and no web-app pill header/footer wrapping a boxed canvas. Attacks stop looking like flat Canvas strokes and erupt as layered kiln-craft spectacle (ember trails, glaze sparks, ceramic fracture/scorch bursts, unmistakable molten-gold Gild-Fused attacks). Grounded, rim-lit 3/4 miniature beasts, Hero, Kilns, Pillars, and boldened `Heavy`/`Kiln-Warden` silhouettes lose their harsh white die-cut sticker outlines and Y-sort naturally for true 2.5D depth.
2. **`v0.3` Graduation Completeness (`Finding`):** *Does building the band create real tactical decisions and make runs compellingly replayable?*
   - **What a player will notice:** Players can clearly weigh an **affordable** Hot Kiln purchase (`Buy 6g` enabled with legible attack shape/role, slot payoff, and interest context), swap a reserve guardian off the Sideboard Shelf, mount a shelved payload and trigger its on-field elemental combo burst, and see an already Gild-Fused guardian actively unleash molten-gold attacks in combat.

**Alignment with `studio/ROOT_ASK.md`:** Delivers sunlit, heroic *Hearthstone*/*League*-neutral craft (never dark/melancholy, never cute/blocky, zero WoW IP), keeps `$0` external spend and zero AI-image licensing debt, and honors **complete replacement** over half-migrated surfaces (Hard Floor #4).

---

## 2. Explicit Scope, Write-Firewall Split & Product Lead Rulings

To satisfy `scripts/land.sh`'s write firewall with zero `sim-core` churn, `ROUND-008` ships in **two ordered PRs**:

### PR A — Standalone Protected Instrument Upgrade (`packages/verify/capture-motion.py` only; land alone first)
Fix real blind-eval gaps found in `ROUND-007` using strictly read-only `window.__SUNGLAZE_RUNNER__` calls and real deterministic player inputs (zero state mutation, zero sim cheats, zero edits to `scripts/check.sh`, `studio/ratchets.json`, or holdout vaults):
1. **Affordable Full-Shop Hot Kiln Capture:** Stop overwriting `proof_v03_hot_kiln_populated.png` *after* spending down gold to `4g`. Capture the populated Hot Kiln tray **before** the Gild-Fuse spend-down while `gold >= pieceCost` (`Buy 6g` enabled), alongside clear upgrade/piece/interest cues.
2. **Guardian-on-Shelf Swap Proof:** Drive a real `sideboard_swap_guardian` command and capture a before/after proof showing a reserve guardian moving from the Sideboard Shelf onto the Active Chorus Line (and vice versa).
3. **Post-Mount Socket + On-Field Combo Reaction Proof:** Replace the `sideboard_mount_payload` `pass` no-op with a real mount onto a standing guardian, return to combat, and capture an active on-field elemental combo reaction burst (`combo_flash_kiln`, `combo_steam`, or `combo_brittle`) triggered by that mounted synergy.
4. **Active Gild-Fused Attack Burst Proof:** Stop matching `gild_fuse` (the birth ring) in `gildFusedCombat`. Filter strictly to active attack bursts (`guardian_cleave`, `guardian_lance`, `guardian_ram`, `guardian_volley`, `guardian_boomerang`, `guardian_pulse`) where `gilded === true` during live combat against enemies.
5. **`v0.4` Layered VFX Peak-Burst Frame:** Capture a dedicated full-frame action shot during a dense Chorus strike/crowd clash (ideally with Heavy/Boss presence and active elemental/gilded bursts) so blind judges can inspect layered VFX readability, crimson danger-ring layering, and Y-sorted depth under pressure—plus structured achieved/missed flags in `motion_proof_summary.json`.

### PR B — Zero-`sim-core` Visual, VFX & Diegetic Chrome Overhaul (`apps/web/**` + `studio/ASSETS.md` if new procedural module added)
1. **Layered Kiln-Craft VFX (`apps/web/src/renderer.ts`, optional procedural VFX helper logged in `studio/ASSETS.md`):** Replace flat stroke/arc/triangle bursts with layered ember trails, glaze sparks, fracture/scorch flashes, kinetic slash ribbons, and distinct per-guardian elemental identities. Reserve molten gold strictly for 3-piece Gild-Fused guardians and their attacks. Keep every friendly effect **strictly beneath** top-layer crimson Thrower/Boss danger rings (`Zero-Puddle` + `5-Tier Hierarchy`).
2. **Full-Bleed Sunlit Limestone Courtyard (`apps/web/index.html`, `apps/web/styles.css`, `apps/web/src/art-textures.ts`, `apps/web/src/renderer.ts`):** Remove the `.shell` outer gutter and oversized canvas framing pads that created empty tan margins around the arena. Fill the full viewport edge-to-edge with sunlit limestone walkways, perimeter colonnades, stepped kiln terraces, and cistern water rims framing edge spawns while preserving the darker kiln-baked terracotta combat floor so units and crimson telegraphs pop.
3. **Tactile Ceramic/Bronze Game Chrome (`apps/web/index.html`, `apps/web/styles.css`, `apps/web/src/main.ts`):** Replace the SaaS-style rounded white header/footer pill bars with compact, grounded glazed-ceramic and patinated-bronze HUD chrome integrated cleanly over the full-bleed courtyard. Migrate **all** player-facing surfaces together—combat HUD, control strip, Beat A Level-Up overlay + terracotta live preview, Beat B Hot Kiln tray, Pause, Lost, and Victory modals—so zero old white pills linger.
4. **Grounded 3/4 Miniature Sprites & Y-Sorted 2.5D Depth (`apps/web/src/art-entities.ts`, `apps/web/src/renderer.ts`):** Drop harsh white die-cut sticker outlines on ground entities in favor of crisp warm rim-lighting, directional glaze speculars, and soft contact shadows anchored to the flagstones. Scale up and sharpen silhouettes of the `Heavy` juggernaut and `Kiln-Warden` Boss so encounter drama reads immediately. Y-sort `kilns`, `pillars`, `enemies`, `guardians`, and `hero` consistently by ground foot position while keeping Chorus badges and crimson hazards clearly on top.
5. **Shop Card Role & Stat Clarity (`apps/web/src/main.ts`, `apps/web/styles.css`):** Expose clear, scannable guardian attack shape, combat role, and piece-tier payoff (`1/3` summon, `2/3` `+Slot`, `3/3` `Gild-Fused`) on affordable Kiln cards using existing catalog metadata—zero `sim-core` edits.

### Simplification, Cuts & Player Attention Cost
- **Retired outright (not layered underneath):** Empty outer tan viewport margins/gutters, SaaS header/footer pill boxes, harsh white die-cut entity sticker strokes, and flat single-stroke burst renderers.
- **Player attention cost:** **Net negative.** Zero new verbs, currencies, or controls enter the run. Removing boxed borders and SaaS bars frees screen real estate for threats and builds, while clearer card role/payoff cues shorten Hot Kiln reading time.

### Product Lead Ruling — Optional Shop Lock/Freeze (`studio/ROADMAP.md` §3)
- **Verdict: `PARK_FOR_MILESTONE` (`v0.5`; reopenable after `ROUND-008` proof).**
- **Why:** Adding shop lock/freeze requires editing `packages/sim-core/**`, bumping `SIM_PROTOCOL_VERSION` `3 → 4`, and executing a 3-PR dual-vault transition. That would derail `ROUND-008`'s `#1` priority (`v0.4` scroll-stop visual leap) and confound the `ROUND-008` vs. `ROUND-007` A/B comparison. Moreover, blind judges have not yet inspected an **affordable** Hot Kiln tray under `surge_interest` (because `ROUND-007` captured `4g` / disabled `Buy 6g`).
- **What reopens it:** If `ROUND-008` blind judges inspecting the affordable `Buy 6g` Kiln tray still flag missing hold-a-`2/3`-chase-piece tension across visits, schedule a dedicated `proto 3 → 4` round.

### Explicitly Out of Scope
- Any edits to `packages/sim-core/**`, `SIM_PROTOCOL_VERSION`, `SIM_PROTOCOL_HASH`, `studio/ratchets.json`, `scripts/check.sh`, `scripts/land.sh`, or holdout vaults.
- Installing npm dependencies, `Three.js`, `blender`, or `ffmpeg` (offline VM blocks `registry.npmjs.org`; zero-dep `$0` constraint stands).
- Any external or AI-generated images/audio.

---

## 3. Upfront Expected Check Shifts

- **Protocol & Vault Lock (Zero Shift):** `SIM_PROTOCOL_VERSION` **must remain `3`** and `SIM_PROTOCOL_HASH` **must remain `edfd608c`**. `v03-replay-vault.json` stays untouched in `scripts/check.sh`.
- **Trusted Gate (`scripts/check.sh` — Zero Regressions Allowed):** `studio/ROOT_ASK.md` byte-equality, absence of `studio/HALT`, `build-trusted.mjs`, `lint-sim-core.mjs`, all `sim-core` unit tests, `verify-replay-vault.mjs` (all `v03` holdouts, deep-freeze, round-trip, fuzz), `verify-canaries.mjs` (Idle-Hero + `vanguard`/`bastion` and Skilled-Hero + No-Band), and `verify-browser.py` (bit-exact Node V8 ↔ Chrome 158 V8 parity, negative protocol mismatch rejection, canvas liveness, zero `console.error`/`pageerror`/`HTTP >= 400`/external requests) must all pass unchanged.
- **Ratchets (`studio/ratchets.json`):** **No edits expected.** No new blocking numeric ratchets are added before human play confirmation.
- **Hard Floor #4 (`hard_floor.zero_half_migrated_player_surfaces`):** Enforced visually across every captured screen in PR B—**no** white die-cut sticker outlines lingering on entities, **no** SaaS header/footer pill boxes or dead tan margin gutters lingering beside the full-bleed courtyard, and **no** un-migrated modal chrome (Level-Up, Hot Kiln, Pause, Lost, Victory must read as one cohesive ceramic/bronze family).
- **Cosmetic Determinism & Bounded Overdraw:** Any transient VFX particles/ember trails live purely in `apps/web` and **never** mutate `SimState`, `RenderState`, or replay hashes. Bound particle/glow counts cleanly so peak crowds remain crisp on integrated GPUs / future Steam Deck budgets (automated 4-squad overdraw sensing stays queued in `studio/ROADMAP.md` §4).

---

## 4. Independent Blind Evaluation Plan

Stage neutral, unlabelled PNGs outside the repository (`/tmp/studio-blind-eval/`) with **randomized `Build Alpha` vs. `Build Beta`** labels comparing `ROUND-008` candidate against `ROUND-007` (`681280e`)—stripping commit messages, PR descriptions, feature IDs, and newer/older clues. Judges write independently **before** reading each other.

**Three isolated evidence-diverse blind judges (zero contrarian personas):**
1. **Player-Only:** Sees only neutral screenshots, contact sheet, and proof images.
2. **Intent:** Sees only verbatim `studio/ROOT_ASK.md` + the staged neutral captures.
3. **Reference / Market:** Sees only `studio/COMPETITOR_MAP.md` + the staged neutral captures (comparing stop-scroll pull against shipped genre peers).

**Distinct Verdict Dimensions (never collapsed into one scalar score):**
- **Randomized A/B (`Build Alpha` vs. `Build Beta`):** Preference across courtyard combat, peak VFX/Gild-Fused burst, Level-Up, and Hot Kiln surfaces (`"no clear difference"` and `"this is fine"` are complete, respected verdicts).
- **`v0.3` Graduation Call (`"yes"` / `"not yet"` + why):** Specifically evaluates the 4 newly captured end-to-end proofs (`guardian-on-shelf Swap`, `post-mount socket + on-field combo burst`, `active Gild-Fused attack`, and `affordable Buy 6g shop decision + card role/stat clarity`), plus whether `surge_interest` tension now holds without shop lock/freeze.
- **`v0.4` Scroll-Stop Call (`"yes"` / `"not yet"` + why):** Honest assessment of whether a skeptical player would stop scrolling based on the full-bleed sunlit courtyard, layered kiln-craft VFX, grounded 3/4 miniatures, ceramic/bronze chrome, and encounter drama.
- **Hard Floor #4 Surface Cohesion Check:** Confirm zero leftover white sticker rims, empty outer tan gutters, or mixed SaaS pills across combat and modals.

**Mandatory Honesty & Sensory Limits:**
- **Audio craft quality:** Explicitly **`"unjudged"`** (confirmed by `ROUND-004` `.wav` honesty probe).
- **Continuous real-time motion, hit-stop, easing & frame pacing:** Explicitly **`"unjudged"`** (`view_file` renders `.webp` as a single static frame, confirmed `ROUND-007`; the 16-frame PNG contact sheet verifies spatial/sequence progression only, not fluid 60 Hz feel).
- **Human confirmation:** Remains **`"not confirmed by people"`**.

---

## 5. Checkable Reopen Trigger — `Three.js + bpy` Oblique 2.5D

Per `studio/DECISIONS.md` (`ROUND-007`), `SUNGLAZE` stays on the `$0` zero-dependency procedural Canvas 2D renderer for `ROUND-008`, with a crisp exit door if 2D hits its ceiling:

- **Reopen `Three.js + bpy` Oblique 2.5D immediately after `ROUND-008` if EITHER holds** (on a clean, fully migrated build with zero Hard Floor #4 leftovers):
  1. **2 or more of the 3 isolated blind judges** return **`"not yet"`** on `v0.4` scroll-stop specifically attributing the shortfall to **flat 2D spatial depth, lighting/perspective limits, or cutout-miniature ceiling** (rather than fixable layout, copy, contrast, or VFX-density issues); **OR**
  2. `ROUND-008` fails to clearly beat `ROUND-007` (`681280e`) on the randomized blind A/B for live combat screens (tie / `"no clear difference"` or preference for `ROUND-007`).
- **If triggered:** Record a fresh Product Lead decision in `studio/DECISIONS.md` comparing (a) a zero-npm-dependency `$0` custom WebGL2 oblique 2.5D renderer vs. (b) sanctioning offline vendoring of `Three.js` + `blender` (note: adding any npm/pnpm dep also triggers removing `pnpm-lock.yaml` from `.gitignore` per `DECISIONS.md`).
- **If scroll-stop passes** (or only minor polish issues remain): Stay on procedural Canvas 2D, formally update the default renderer note in `studio/TECH_DEFAULTS.md` §1.6 + `studio/DECISIONS.md`, advance the Window, and prepare `v0.5` Map 1 making.
