# FEAT-001 — `v0.3` Band-Building Loop: Level-Up Payloads, Hot Kilns, Gild-Fusing, Map 1 Device, Boss & Economy Finding

- **Round / Gear:** `ROUND-006` · `v0.3` (**Finding** — *"Does building the band create real tactical decisions and make runs compellingly replayable?"*)
- **Status:** Pre-implementation brief (Product Lead + Creative Director aligned). Committed **before** craft edits begin. Delete upon full landing onto `main`.
- **Expected Protocol Bump:** `SIM_PROTOCOL_VERSION`: `2` → `3` · `SIM_PROTOCOL_HASH`: `2ae0febb` → `<V3_HASH>` (computed deterministically from finalized `packages/sim-core/src/protocol.ts`).
- **Ratchet Edits Required:** **None** (`studio/ratchets.json` keeps `earned_ratchets: []`).
- **Human Confirmation Stamp:** `"not confirmed by people"` (audio & real-time motion remain `"unjudged"`).

---

## 1. Goal (What a Player Notices)

1. Defeated enemies drop **XP**, copper-bronze **Gold** coins, and (strictly from combat risk) ice-aqua prismatic **Shards** requiring Hero movement to collect.
2. **Level-Ups (Beat A)** pause into a crisp, controller-first **5-card Payload tray** with a **live looping Chorus preview** showing your actual band firing the hovered payload—slotted directly inside guardians (or 1 Hero slot / 3-slot Sideboard), with composable line-order combos and zero floor puddles.
3. **Hot Kilns (Beat B)** warm up on Surge cadence, **heat faster in a crisis** when guardians shatter or your Hero cracks, and **always turn hot before the Boss**. Ringing a hot Kiln chimes a bell, blasts the horde back, **mends every Hero crack & shattered guardian**, and opens the **5-card Guardian Piece tray** across a compact **6-guardian pool** so you can draft, expand up to 4 guardians, unlock 2nd-piece payload slots, **Gild-Fuse 3 pieces in molten gold** (exclusively reserved for merges!), spend **Gold** to roll, spend a **Shard** to surgically reroll 1 card slot, manage a **3-slot Sideboard Shelf**, reorder your **Chorus Line**, and **pivot cleanly** with refund + full payload transfer.
4. **Minute-0 Boss (`The Kiln-Warden`)** looms visibly on the northern parapet alcove from Tick 0 so every draft and save decision has a destination; **Map 1's device (`Resonant Stone Pillars`)** echoes full Chorus Strikes across the arena with zero floor puddles.
5. **Empirical Economy Finding** compares `'kiln_tier'` vs. `'surge_interest'` across 4 bot archetypes in both an abstract draft sim (`8,000` runs) and full spatial `sim-core` sweeps (`96` runs).
6. **`ROUND-005` Reverse-Intent Clarity Fixes** eliminate `BROKEN`/`BREAKS` copy ambiguity (`DEFEATED`/`INTERRUPTS`), shift Hero to unmistakable Porcelain-Ivory with dramatic **1/4 Integrity rigid-plate ceramic cracks**, and fix the pale-on-pale **`CHORUS` bar contrast** with `READY` pill.

---

## 2. Non-Goals (Out of Scope for `ROUND-006`)

- No 2.5D rigid-jointed / Three.js / WebGL / Blender look spike (parked for `ROUND-007` / `v0.4`; zero external npm deps).
- No new static asset files beyond `apps/web/index.html` and `apps/web/styles.css` (keep `build-trusted.mjs` clean).
- No online co-op netcode, meta-currency persistence, extra maps, or Hearthstone-caliber portraits yet (`v0.5`–`v0.7`).
- No trait checklists (`2/4/6`), no duplicate guardian bodies, no friendly floor puddles, and **zero molten gold trim on anything except 3-piece Gild-Fused guardians**.
- No human feel-flag buttons and zero edits to `studio/ratchets.json`, `studio/ROOT_ASK.md`, or `packages/verify/*` inside the game branch.

---

## 3. Mechanics & Exact Design Specs

### 3.1 Palette Discipline & Reverse-Intent Fixes
- **Hero Tier-1 Upgrade:** Porcelain-Ivory (`#f5efe2`) helm/mantle, Kiln-Slate (`#283742`) pauldrons, Sapphire (`#1d5ca3`) core, `#1f120c` outer keyline.
- **Exclusive Molten Gold:** `#ffb91f → #fff2a6` strictly reserved for **3-piece Gild-Fused guardians** and `3/3 · GILD-FUSE` chase cards. Chorus light uses warm ivory-cream (`#fffaf0` / `#f3e4bd`); Gold coin uses matte stamped copper-bronze (`#c98838` / `#7a4b14`); Shards use ice-aqua prism (`#7be3e8`).
- **Copy Disambiguation:** `DEFEATED` (enemies killed), `INTERRUPTS` (Heavy swings broken), `BAND LOST` (shattered guardians).
- **Hero Cracks (`1/4`..`3/4`):** Progressive bold `#160c08` obsidian fissures with `#fff9ed` bevels; at `3/4` (`crackCount === 3`), **rigid 3-plate fracture offset**, only 1/4 locator ring arc left, slow pulsing thin hollow coral-white alert ring (zero crimson fill), and `20×20px` split-tile SVG HUD pips with pulsing last surviving seal.
- **Chorus Bar:** Deep kiln-umber track `#3a2319`, subtle slot dividers, high-contrast ivory fill (`#f3e4bd → #fffaf0`), dark-ink `READY` pill (flat A/B twin uses same dark track with muted neutral fill + `WAIT`/`READY`).

### 3.2 Six-Guardian Starter Pool (Compact for `v0.3` Gild-Fusing)
- `lion` (Cobalt `#2265ad`, cleave arc → Gild: twin front+back whirlwind cleave)
- `crane` (Celadon `#2f9b84`, piercing lance → Gild: triple refracting lance fan)
- `boar` (Ochre `#b45c1c`, tusk-ram slam → Gild: seismic double-slam + mini-interrupt)
- `owl` (Plum `#793b7b`, feathered spread → Gild: 7-ray fan volley)
- `ibis` (Indigo `#474ea8`, sickle-wing boomerang out-and-back → Gild: twin cross-returning arcs)
- `tortoise` (Jade `#3b8c4e`, radial shell pulse, `5` maxCracks → Gild: wide resonant dome + brief stagger)
- Piece 1 = summon (`1` payload slot); Piece 2 = `+45%` dmg, `+1` maxCracks, unlocks **2nd payload slot**; Piece 3 = **Gild-Fused** molten gold (`1.4×` payload potency, transformed strike, never permanently lost). Max active band = `4`.

### 3.3 Drops, Level-Up (Beat A), Hot Kilns (Beat B), Pillars & Boss
- **Walk-to-pickup (`r = 72`):** XP beads, copper-bronze Gold (`swarmer` 35% `1g`, `thrower` `2g`, `heavy` `5g`, boss break `8g`), ice-aqua Shards strictly from combat risk (`heavy` kill `+1`, `heavy` interrupt `+1` max once per Heavy, `boss` carapace breaks at `66%`/`33%` `+1` each). `SHARDS` HUD visible from Tick 0.
- **Beat A (`phase = 'level_up'`):** 5 distinct cards from 8 payloads (`crescendo_echo`, `breaker_wedge`, `seeded_burst`, `tempo_spark`, `twin_arc`, `resin_coat`, `kiln_ember`, `tide_surge`), body-only elemental combos (`Flash-Kiln`, `Steam Crack`, `Brittle Glaze`), target selector (guardians / hero / sideboard), 1-Shard surgical slot reroll, **live looping Chorus preview `<canvas>`**, controller-first navigation.
- **Beat B (`phase = 'kiln'`):** 3 triangular kilns (`(-320,-165)`, `(320,-165)`, `(0,210)`), shared `kilnHeat01`, warm schedule `22s → 38s → 48s`, Crisis Reheat (`+0.30` shatter, `+0.38` Hero crack), guaranteed pre-Boss heat (`115s`), enter via `E`/`F`/`X` or `0.45s` dwell. Bell pushback + mend ALL Hero cracks & shattered guardians. 5 Guardian Piece cards (`4g` buy, `2g` full roll, `1` Shard single-slot reroll), **3-slot unified Sideboard Shelf**, **Chorus Line reordering**, zero-friction full-band pivot (`4 × replaced.pieces` refund + `100%` payload transfer incl. `OVERFLOW`).
- **Map 1 Device (`Resonant Stone Pillars`):** 2 solid pillars at `(-170, 0)` and `(170, 0)` (`r=26`). Full Chorus Strike within `140px` echoes a crisp ivory `r=155` shockwave (`2.5s` cooldown).
- **Minute-0 Boss (`The Kiln-Warden`):** Looms visibly on North parapet alcove from Tick 0; pre-heat `115s`, descends `135s` (overridable via `bossArrivalSec`), telegraphed slam ring + interruptible sweep arc, `66%`/`33%` carapace Shard breaks, `phase = 'victory'` on defeat.

### 3.4 Compatibility & Determinism Rules
- Optional additive `PlayerSlotInput` fields (`interact`, `draftCmd`) so `v2`-shaped canary inputs keep working verbatim.
- Keep `const next = cloneState(state);` in `stepSim` and `public render(state: RenderState): void {` in `renderer.ts` for `self-test.mjs` compatibility.
- Strict `deserializeState` validation & `computeStateHash` coverage across every new `SimState` field.
- Zero-dep pure TypeScript (`no enum`, no parameter properties, `det*` math only in `sim-core/src/`).

---

## 4. Economy Experiment Plan (`'kiln_tier'` vs. `'surge_interest'`)
- **Mode A `'kiln_tier'`:** Flat Kiln stipends `+4/+6/+8/+10g`, zero interest.
- **Mode B `'surge_interest'`:** Stipends `+2/+3/+4/+5g` + `+1g` per `5g` unspent (cap `+5g` at `25g`).
- **4 Archetypes:** `greedy_saver`, `early_roller`, `crisis_roller`, `pivoter`.
- **Sweeps (`scripts/economy-sweep.mjs`):** `1,000 × 2 × 4 = 8,000` abstract runs + `12 × 2 × 4 = 96` full spatial `sim-core` runs. Report independent metrics (`gildFuseRate`, `bossKillRate`, `medianSurvivalSec`, `meanHeroCracksTaken`, `crisisKilnTriggerRate`, `shardSpendRate`, `sideboardUtilizationRate`, `pivotSuccessRate`) — never collapse to one scalar.

---

## 5. Protocol `v3` Write-Firewall Landing Sequence
- **PR A (`round/r006-v03-instruments`, protected paths ONLY, lands FIRST):** Approve `{v02, v03}` in `scripts/check.sh`, add unseen `packages/verify/holdouts/v03-replay-vault.json`, update `capture-reel.py` (10 invariant `v0.3` moments w/ `freezeLoop(true)`), update `verify-canaries.mjs` to handle accidental `level_up` by slotting `'hero'` only (never buying guardians).
- **PR B (`round/r006-v03-drafting`, game + docs):** Land via `scripts/land.sh` against PR A's `origin/main` after blind 3-lens judging, economy sweep settlement, doc updates, and deleting `studio/features/FEAT-001.md`.
- **PR C (`round/r006-retire-v02`, protected cleanup right after PR B):** Retire `v02-replay-vault.json`, drop `v === 2` from `check.sh`, update `self-test.mjs` for `v3` (`15/15` green).
