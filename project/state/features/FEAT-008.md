# FEAT-008 — `ROUND-013`: `v0.4` Scroll-Stop Lighting, Whole-Cast Harmony, Hero Slash & Diegetic Token Polish

- **Round:** `ROUND-013` (`round/r013-v04-scrollstop-polish`)
- **Milestone / Mode:** `v0.4` (`Finding` — "Would a skeptical player stop scrolling for ten real-engine seconds of this game?")
- **Current Baseline:** `ROUND-012` (`PR #30`, `proto 6 d9ea4b9d`) cleared **HF4 (`1/3 FLAG`)** and scored **`scroll-stop 1/3`** (`Player-Only=yes`, `Intent=not yet`, `Ref/Market=not yet`).

## 1. Player-Visible Goal
Close the remaining `v0.4` scroll-stop craft gaps without regenerating a single mismatched enemy sprite (`Hard Floor #4`) and without touching `sim-core` `proto 6`:
- **Sunlit Mediterranean Courtyard & Framing:** Stronger diagonal upper-left golden sunlight vs. cool blue-violet architectural shadows, vibrant `boss_sanctuary_seal` matching central mosaic clarity (removing `northCourtBox` overlap line), raised sunlit/shadowed stone threshold lips at walkway↔turquoise-inlay crossings, and right-sized `north_archway` tiling (`580px` × 5 segments) so arches, blue columns, and bougainvillea frame the Boss fight cleanly. Also pull the Title camera gently back so all 4 kilns breathe cleanly around the bottom dock.
- **Whole-Cast Shader Harmony & Gold-Rule VFX Parity:** Lift crushed charcoal ink on actors/enemies/Boss toward warm umber-slate with cool-crevice / warm-bounce harmonization (zero extra texture taps, zero 8-tap enemy outline bloat; static props fast path preserved). Fix the Hero slash gold-rule violation across **all 3 surfaces** (live WebGL2, `renderPreview`, `vfx-system.ts`) to crisp porcelain ivory-cobalt (`gold` strictly for 3-piece Gild-Fuses), and thicken/contrast painted guardian lances/slashes/muzzle bursts so early combat pops at thumbnail scale.
- **Ceramic World Tokens & Unambiguous Hot Kiln Copy:** Glaze-colored ceramic-bronze `d-pip` `(1–4)` tokens, labeled ceramic-bronze `d-reform` ring showing the reforming slot numeral (`1–4`), crisp `MEND`/`BUY` badges on `KILN · E`, and tighter Hot Kiln micro-copy (`Warden in 0:15`, `Interest +2g`, `No Upgrade`, `Strike = Chorus · Auto = Passive`, `Q` shard-reroll footer hint, higher-contrast `↻ 1` buttons).

## 2. Upfront Expected Check / Protocol Shifts
- **Zero `sim-core` or `protocol-lock.json` changes** (`proto 6 d9ea4b9d` untouched).
- **Zero `game/checks/**` or `studio-os/**` edits** (strict write firewall).
- All 8 `studio-os/scripts/check.sh` gates stay green; `rAF` stays well under `< 50ms p95` (zero extra fragment taps in courtyard blit or sprite batch).

## 3. Player Attention Cost & Simplification
- **Attention cost:** **Lower.** Clarifies reforming guardian identity, interest threshold math, Warden countdown, and Hero vs. Gild-Fuse color coding without adding a single new system or button.
- **Removed/simplified:** Eliminated cryptic `[+]`/`[g]` world badge letters, unlabeled cyan reform circle, muted `boss_sanctuary_seal` tint, muddy `north_archway` tint, and misleading gold Hero slash.
