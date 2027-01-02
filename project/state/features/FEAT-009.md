# FEAT-009 — `ROUND-016`: `v0.4` Final Bounded Scroll-Stop Shot & Red-CI Fix

- **Active Version / Gear:** `v0.4` (`Finding` — final bounded shot with hard exit guard)
- **Branch / Protocol:** `round/r016-v04-final-shot` · **`sim-core` `proto 6` (`d9ea4b9d`) untouched** · Zero `game/checks/` edits

## 1. Player-Visible Goal
1. **Restore broken runtime motion/feedback & green `ci-online.yml` (P0):** Fix the 4 strict `tsc --noEmit` errors in `game/apps/web/src/webgl2-renderer.ts` (`vx`/`vy` -> `NaN` run bob, `invulnTicks` -> dead hit blink, `reformTicksRemaining` -> `NaN` `stroke-dashoffset` hiding the shattered Lion's `1` reform progress arc in `06_boss_fight.png`).
2. **Eliminate visible `HF4` south-exit seam, grounding seams & value blending (P1):** Replace blurry pale-teal south-exit streaks with brick-segmented turquoise border matching the inner sanctuary; drop flat tan octagonal kiln pads; lighten/cool stone key subtly toward `concept_sunglaze_mood.jpg` while keeping crimson rings crisp; shift ash-clay beetles & censer throwers cooler/crisper against terracotta; break mirrored north corner amphora/planter twins; bevel Boss court teal ring & ease its lower tangent; distinguish minor `heavy` golem silhouettes from the `Kiln-Warden` Boss.
3. **Unify kiln-craft UI chrome, Level-Up clarity & controller parity (P2):** Frame Level-Up payload icons in sunlit ceramic medallions matching guardian portraits & match preview floor tile to the courtyard; replace flat blue buttons and dashed wireframe slots with beveled ceramic/bronze chrome; fix cross-modal gamepad `X` collision (`Hot Kiln` / `Roll` / `Reroll 1`); dim unaffordable `◆ 0` shard reroll chips; fix owned `2/3 · +SLOT` label (`Upgrade 6g` / `Fuse +Slot 6g`), `Resin` orphan wrap, and interest pip readout accuracy; offset `1` reform medallion clear of Hero plume; warm-scrim top frieze behind Boss/HUD strip; auto-fade combat bottom keybind bar after ~4s.
4. **Kinetic VFX polish & repeatable atlas recipe (P3):** Smooth/re-bake grainy `drop_gold` coin; replace rigid straight Chorus tether lines with soft pulsing curved arcs; reconcile `build_atlases.py` / `patch_r012_polish.py` notes where touched.

## 2. Upfront Expected Check / Protocol Shifts
- **Zero** `sim-core` or `protocol-lock.json` shifts; **zero** `game/checks/` edits.
- `.github/workflows/ci-online.yml` expected to flip from **RED (8 runs)** to **GREEN** (`tsc --noEmit` + Node V8 ↔ WebKit ↔ Firefox parity).
- Check `verify-browser.py` layout/focus selectors and keyboard/gamepad E2E after `X` button label & chrome changes (preserving all existing DOM IDs/test contracts).

## 3. Attention Cost & What Gets Simplified / Cut
- **Saves attention:** Auto-fading bottom keybind bar after ~4s combat, dimmed `◆ 0` chips, clearer `Upgrade`/`Fuse +Slot` labels, and consistent cross-modal gamepad bindings reduce HUD noise and misreads.
- **Explicitly OUT of `ROUND-016`:** Title lockup artwork, Hero silhouette rebuild, synergy HUD chips, ornate braided tethers, and any `sim-core` / `proto` changes.
- **Exit guard:** If fresh blind judges (with upgraded neutral spectacle frames including dense mid-wave, active `Gild-Fused`, and active Boss attack) still return `Ref/Market = "not yet"` while `HF4 0/3` and `ci-online.yml` is GREEN, exit `v0.4` linear pixel polish cleanly into `v0.5`.
