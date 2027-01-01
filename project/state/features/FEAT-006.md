# FEAT-006 — `v0.3` Real Depth, Scrolling Map & Economy Validation (`ROUND-011`)

## 1. Player-Visible Goal (`v0.3` Finding Graduation)
Answer one question: *"Does building the band create real tactical decisions and make runs compellingly replayable?"* (Strictly `v0.3` — **zero `v0.4` WebGL2 scope**; Canvas 2D remains behind `ArenaRenderer` / `PortraitProvider`, keeping `game/checks/*` untouched.)
- **Scrolling bounded sunlit citadel (`2200×1400`):** Expand from the static `1040×640` box (`halfWidth: 1100, halfHeight: 700`), 4 symmetrical Hot Kilns `(±520, ±310)` & 4 Resonant Pillars `(±240, ±150)`, viewport-ring wave spawning, smooth clamped camera tracking, and diegetic edge chevrons for off-screen Hot Kilns and the active Boss.
- **5:00 pre-Boss arc & armored 3-phase Kiln-Warden:** `defaultBossArrivalSec: 300` (`defaultBossPreHeatSec: 275`; `v0.5` expands Map 1 toward 10–12m), `bossMaxHp: 720`, `0.75×` armored / `1.35×` staggered vulnerability (making full-Chorus interrupts decisive), escalating ring volleys & wave summons at `66%`/`33%`, and `ARMORED`/`EXPOSED!` Boss bar readout.
- **Tier 2+ guardian roster (`6 → 12` beasts) & distinct Kiln rolls:** Add 4 Tier-2 (`ram`, `falcon`, `cobra`, `stag`) and 2 Tier-3 (`bull`, `griffin`) glazed-ceramic beasts unlocking at Kiln T2/T3+, reusing the 6 attack primitives with distinct passive rules, full sculpted 3/4 art + portraits (`Hard Floor #4` cohesive bar; cut cleanly to 10 if any sculpt feels uneven), glaze-driven VFX burst colors, and no duplicate guardian offers when pool permits (`>= 5`).
- **Kinetic Minute 1 (`L1 XP = 22`):** Opening pack (`8` swarmers + `1` thrower) and raised XP thresholds move L2 draft from `0:06` to `~0:20–0:26` while staying safely under `40s` check budgets; add mild wave HP scaling past `150s`.

## 2. Upfront Expected Check / Protocol Shifts
- Intentional **`SIM_PROTOCOL_VERSION: 5 → 6`** bump with atomic `game/packages/sim-core/protocol-lock.json` refresh via `verify-replay-vault.mjs --update-lock`.
- Zero edits to `game/checks/*`: `verify-browser.py` (`40s` L2, `43.3s` kiln at `bossArrivalSec: 25`), `capture-reel.py` (`60s` boss at `bossArrivalSec: 20`), `verify-audio.mjs` (`bossArrivalSec: 20`), `verify-replay-vault.mjs` (`hp=1` boss kill, `GUARDIAN_ORDER`), and `eval-bots.mjs` (dynamic arena/boss constants) remain fully compatible.
- Spatial economy validation via uncommitted scratch `/tmp/eval-economy-ab.mjs` (40 seeds: `surge_interest` vs `kiln_tier` + `saver_interest` vs `greedy_spender` sub-policies). Pre-registered rule: keep `surge_interest` default only if Draft-Impact Swap holds/improves and saver vs spender diverges cleanly; otherwise switch default or tighten interest cap.

## 3. Attention Cost & Cuts / Simplifications
- **Attention cost:** Tier badges (`T2`/`T3`), Boss `ARMORED`/`EXPOSED!` tag, and off-screen chevrons only when relevant (cold kilns stay silent).
- **Explicitly cut / deferred:** Zero WebGL2 (`ROUND-012`), zero Divers (`v0.5`), zero new `GuardianAttackShape` primitives, zero new `KilnOfferCard` serialized fields, zero new Payloads (keep 8), zero corner minimap box, and zero `600s` filler before `v0.5`.
