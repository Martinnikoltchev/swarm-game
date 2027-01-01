# FEAT-005 — v0.3 Closing UX, v0.4 Scroll-Stop Escalation & Protocol v4 Handoff

- **Round / Status:** `ROUND-009` · Pre-implementation brief (commit before craft or instrument edits)
- **Active Versions & Mode:** `v0.3` (`Finding` — closing UX + `Lock/Freeze` reopen) & `v0.4` (`Finding` — scroll-stop escalation)
- **Owner:** Product Lead (`studio/ROADMAP.md` §2 Active Version Priority Stack)
- **North Star Check (`studio/ROOT_ASK.md`):** Deepens TFT-style save-vs-spend decisions (interest + surgical Shard reroll + Lock/Freeze + Sell/Refund), keeps Minute 1 genuinely threatening (never sleepy), and elevates sunlit *Hearthstone*/*League*-neutral craft—100% original IP, `$0` external spend, zero human playtest buttons, zero scalar scores.

---

## 1. Goal in Player Terms (What a Player Will Notice)

1. **Closing the `v0.3` Hot Kiln Decision Loop**
   - **Shop Lock/Freeze (`0g`, Hot Kiln only):** Players can freeze the 5-card Hot Kiln tray beside the `+1g/5g` interest economy so they can bank Gold for interest without losing a chase guardian piece. Freezing persists across `kiln_close` → next Hot Kiln open; buying a piece preserves the remaining unbought locked cards (marking the bought slot empty/sold rather than wiping the tray); explicit **Roll (`2g`)** unlocks and deals 5 fresh cards. Never locks Level-Up payload trays.
   - **Sell/Refund (Active or Reserve Guardians):** Players can sell an unwanted active or sideboard guardian to pivot or reach an interest bracket. Refunds `pieces * pieceCost` (matching the existing full-band pivot refund in `engine.ts` so there is no hidden sell tax). **Hard invariant:** Blocked on the **last active guardian** (`activeCount <= 1`; reserve sideboard guardians are always sellable). All held payloads transfer cleanly (empty sideboard slot → active guardian with open slot → surviving active guardian overflow) with zero silent loss.
   - **Clearer Draft Copy & Targeting:**
     - Active Chorus Line `3. Open` reads **"Deploy new guardian"** (not `"Buy unowned piece"`).
     - Sideboard Shelf offers **explicit inline target pickers** for **Mount** (any active guardian or Hero) and **Swap** (any active guardian slot `1..N`), removing hardcoded slot-0 / last-slot UI fallbacks (`sim-core` `DraftCommand` already supports arbitrary `target` and `activeSlotIndex`).
     - Level-Up holder buttons show equipped payload names when full (e.g., `(SWAP: Resin)`).
     - Hot Kiln displays **interest threshold pips** (`5g / 10g / 15g / 20g`) beside Gold plus a **subtle Tier 2+ progression cue** (e.g., `"Tier 2+ · more gold & hotter waves"` and/or next Kiln warmth / Boss countdown readout).
     - Payload cards use **plain-language effect + pair hints** instead of terse cryptic tokens like `"SLOW · +EMBER"`.
   - **Unmistakable Elemental & Combat Payoffs:** Explosive multi-layer `combo_flash_kiln` burst (plus crisper `combo_steam`, `combo_brittle`, `seed_pop` VFX) and fast-clearing **diegetic floating callouts** (`BREAK!`, `INTERRUPT!`, `FLASH-KILN!`, `STEAM!`, `BRITTLE!`, `GILD-FUSED!`, `ECHO!`).

2. **Escalating `v0.4` Scroll-Stop Craft (`$0` Zero-Dep Canvas 2D — `Three.js + bpy` NOT triggered)**
   - **Imposing `Heavy` & `Kiln-Warden` (Parapet + Field):** Overhaul away from dark flat bell/pentagon blobs and neon-pink outlines into riveted cast-iron & cracked-basalt furnace golems with domed crests, layered shoulder pauldrons, arched magma ribs, real flanged warhammers, and curling chimney smoke plumes. Keep enemy danger rings crisp crimson on the arena floor.
   - **Mature *Hearthstone*-Caliber Portraits, Beasts & Enamel Payloads:** Re-sculpt 3/4 guardian silhouettes and matching card portraits (`Lion` away from googly pufferfish face, `Boar` away from smooth pebble dome, sharper `Owl`/`Hero` poise), and replace placeholder payload shapes (`Resin` flat beige square, `Break-Wedge` tiny triangle, `Split-Arc` parentheses) with bespoke painted-enamel illustrations.
   - **Arena Life, Encounter Density & Opening Hook:**
     - Noticeably fuller opening wave at `tick 0` and steadier early wave pressure so the courtyard feels immediately alive without insta-killing cold players or breaking `01_launch` legibility.
     - Inlaid courtyard ceramic mosaic corner/border accents framing the terracotta flagstones.
     - **Fading combat aftermath decals** (scorch marks, cracked terracotta dust, drifting sunlit olive petals) rendered purely deterministically in the presentation layer, strictly **under** enemy crimson danger rings (honoring the Zero-Puddle Floor Rule—zero persistent puddles).
     - Non-blocking **diegetic opening title/wave hook** fading across `tick 0..150` (clear on `01_launch` at `tick=0`, gone well before `02_chorus_strike` at `tick=260`) without hiding Hero, starting band, parapet Boss, or opening enemies.
     - **Differentiated Live Preview deltas** on Level-Up (`Echo` ghost arc, `Quick-Kiln` tempo indicator, combo preview pop).

---

## 2. Scope Boundaries, Attention Cost & What We Simplify/Cut

- **Player attention cost:** Adding **Lock/Freeze**, **Sell/Refund**, and inline **`Mount`/`Swap` target buttons** increases controls inside the Hot Kiln modal. All interactive controls stay controller-first (`TECH_DEFAULTS.md` Door #5: keyboard/gamepad focusable alongside mouse).
- **Simplify / Cut alongside (prevent accretion):**
  - Cut cryptic abbreviated payload tags (`SLOW · +EMBER`, `BURN · +RESIN`) in favor of plain-language effect + pair text.
  - Cut misleading `"Buy unowned piece"` copy on `3. Open`.
  - Cut flat neon-pink enemy outlines and geometric placeholder payload glyphs (replace outright—never stack trim).
  - Cut hardcoded slot-0 / last-slot Sideboard buttons in favor of explicit target selection.
  - **Do NOT** add Lock/Freeze to Level-Up trays, **do NOT** add new persistent floor decals/puddles, and **do NOT** add sell-confirmation popups if a clear disabled state (on the last active guardian) + crisp `Sell +Xg` readout handles safety cleanly.
- **Cosmetic-only layering rule:** Floating callouts, scorch decals, dust, olive petals, chimney smoke, and `Live Preview` helper overlays derive deterministically from `RenderState` + `tick` inside `apps/web`—zero `Math.random()`, zero `sim-core` bloat for pure visuals.

---

## 3. Upfront Expected Check & Protocol Shifts (`proto 3 → 4`, 3-PR Write Firewall)

Because Shop Lock/Freeze, Sell/Refund, and opening/wave density tuning change `packages/sim-core` rules and state schema, `SIM_PROTOCOL_VERSION` intentionally bumps **`3 → 4`** (`state=v3` → `state=v4` in `packages/sim-core/src/protocol.ts`, plus updated `SIM_PROTOCOL_HASH`, replacing `edfd608c`).

Any new persistent `SimState` fields (e.g., `kilnLocked`, saved/locked tray slots) **must** be wired through `cloneState`, `serializeState`, `deserializeState` (with strict validation), `computeStateHash`, and `RenderState` so mid-run round-trips and Node↔Chrome parity remain bit-exact.

**Strict write-firewall PR sequence (`scripts/land.sh`):**
1. **PR A — Protected Instruments & Dual-Vault (`packages/verify/**`, `scripts/check.sh` only; zero game code edits):**
   - Accept BOTH approved pairs in `scripts/check.sh`:
     - `(3, 'edfd608c')` → `v03-replay-vault.json` (keeps `origin/main` green while `PR A` lands)
     - `(4, '<v04-hash>')` → `v04-replay-vault.json` (fresh unseen holdout seeds generated strictly from the finalized `PR B` `sim-core` dist; never read into `PR B` game code)
   - Update `packages/verify/capture-motion.py` to:
     - **Separate `peakVfxFrame` from `gildFusedCombat`** (must pick a distinct tick from `gildFusedCombat.tick`, preferring dense wave / Boss / `heavy_interrupt` / `combo_*` clash).
     - **Prove the new `v0.3` UX flows** on `v4+` vaults (gracefully gated on `vaultVersion >= 4` so `PR A` stays clean against `v03`): **Lock/Freeze** persisted across `kiln_close` → reopen (and buy preserving remaining locked cards), **Sell/Refund** (including last-active-guardian block or reserve sell + payload preservation), and **explicit non-default `Mount`/`Swap` target selection**.
   - Keep `packages/verify/self-test.mjs` on `v03-replay-vault.json` / `state=v3` in PR A (since `origin/main` is still `v03` during PR A).
2. **PR B — Game Branch (`packages/sim-core/**`, `apps/web/**`, `studio/docs`, `studio/LOG.md` only; zero protected path edits):**
   - Land all `FEAT-005` `sim-core` + `apps/web` changes with `SIM_PROTOCOL_VERSION = 4` / `state=v4`, matching `<v04-hash>`.
   - Extend `packages/sim-core` unit tests to cover Lock/Freeze across close/buy/roll, Sell/Refund + last-active block + lossless payload transfer, and `serializeState`/`deserializeState` round-trips with locked tray state.
   - `scripts/land.sh` runs `origin/main`'s dual-vault `scripts/check.sh` against PR B, binding `v04-replay-vault.json`.
3. **PR C — Retire `v03` Vault (`packages/verify/**`, `scripts/check.sh` only; zero game code edits):**
   - Delete `packages/verify/holdouts/v03-replay-vault.json` and remove the `v === 3` branch from `scripts/check.sh`.
   - Require `vaultVersion >= 4` in `capture-reel.py` and `capture-motion.py` (drop `v03` compatibility branches).
   - Update `packages/verify/self-test.mjs` to `v04-replay-vault.json` and `replaceExact(..., 'state=v4', ...)` and confirm **15/15 exact-reason planted-fault checks PASSED** on `v04`.

*(Expected shifts: intentional `v03` vault hash mismatch is handled solely by the dual-vault `PR A → PR B → PR C` handoff. Any **unexpected** check failure emits ONLY the 3-field JSON stub matching `studio/ops/ratchet_review_request.schema.json`.)*

---

## 4. Non-Negotiable Hard Floors (`studio/ratchets.json`)

1. **`hard_floor.zero_crashes_or_softlocks`:** Selling cannot remove the last active guardian; locking/rolling/buying locked slots cannot hang or deal invalid `null` purchases; empty/full sideboard states cannot deadlock Level-Up or Hot Kiln exit.
2. **`hard_floor.lossless_saves_and_migrations`:** Selling or swapping guardians preserves 100% of held payloads (sideboard / open guardian slot / overflow); `serializeState` / `deserializeState` cleanly round-trips locked tray state and rejects malformed payloads.
3. **`hard_floor.bit_exact_determinism_and_sync`:** All new `sim-core` rules and commands stay pure (`lint-sim-core.mjs` clean), deep-freeze immutable, and bit-exact across Node V8 and Chrome V8 on `v04` holdout replays.
4. **`hard_floor.zero_half_migrated_player_surfaces`:** Unified espresso/bronze chrome across Lock/Freeze, Sell/Refund, target pickers, interest pips, and Tier 2 cue; zero mixed old/new portrait, enemy outline, or payload-icon styles shipped mid-replacement.

---

## 5. Calibration, Canary & Blind Evaluation Expectations

- **Structural Canaries (`verify-canaries.mjs`, unchanged gates):**
  - `Idle-Hero + Strong Band` (`vanguard` & `bastion`) **MUST** still lose cleanly well within `90s`.
  - `Skilled-Hero + No Band` **MUST** still lose cleanly well within `120s`.
- **Advisory Economy Check (`scripts/economy-sweep.mjs`):** Re-run after wave-density + `Sell/Refund` + `Lock/Freeze` tuning to verify `surge_interest` still preserves real save-vs-spend tension (neither `greedy_saver` nor `early_roller` trivializing the other or early waves; report raw dimension metrics, never one scalar score).
- **Reel & Motion Proof Gate (`capture-reel.py` + `capture-motion.py`):** All 10 Reel beats hit exact target states (including `01_launch` w/ opening hook + fuller wave, `05_levelup_preview` w/ `(SWAP: ...)` + differentiated preview, `06_hot_kiln_tray` w/ Lock/Freeze + Sell/Refund + interest pips + Tier 2 cue, `08_boss_combat` w/ new `Kiln-Warden`), plus distinct `peakVfxFrame` vs `gildFusedCombat` ticks and new `v0.3` Lock/Sell/Target proofs.
- **Blind 3-Lens Evaluation (outside repo in `/tmp/studio-blind-eval/`, randomized `Build Alpha` vs `Build Beta` against `ROUND-008`):** `Player-Only`, `Intent` (`ROOT_ASK.md` verbatim), and `Reference/Market` (`COMPETITOR_MAP.md`). Evaluate **`v0.3` graduation** and **`v0.4` scroll-stop** independently; keep `"this is fine"` / `"no clear difference"` / `"not yet"` respected verbatim.
- **Sensory Honesty:** Keep audio craft and continuous 60 Hz video motion/hitstop explicitly stamped **`"unjudged"`** (animated `.webp` remains static single-frame in `view_file`), and stamp milestones **`"not confirmed by people"`**.

---

## 6. Out-of-Scope Deferrals

- **`Three.js + bpy` oblique 2.5D migration:** *NOT triggered* (`1/3` judges in `ROUND-008`; `2/3` confirmed fixable 2D/2.5D craft). Reopen only if `ROUND-009` polish still stalls on depth or larger multi-room scrolling maps are added.
- **Cross-run meta-currency / unlock screen (`v0.5`)**, **Diver / flanking enemy role (`v0.5`)**, **2–4P online co-op lockstep (`v0.6`)**, **curated run pools (`v0.7`)**, and **Maps 2–4**.
- **Automated daylight telegraph contrast / 4-squad overdraw benchmarks & GitHub Release PNG attachments** (`ROADMAP.md` §4 Capability Horizon — separate Instrument Keeper pass before `v0.4` graduation).
- **`ROUND-010` Standalone Studio Retro** (settle `ROUND-005` on-loan `self-test.mjs` exact-reason assertions + Reverse-Intent Audit). Do **not** bundle studio-process edits into `FEAT-005`.
