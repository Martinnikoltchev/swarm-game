# FEAT-010 — `ROUND-017`: `v0.5` Swarm Density, Solid Spatial Separation & 11m Map 1 Arc

- **Round / Milestone:** `ROUND-017` · `v0.5` (`Making` — Wave 1 of 3) · Solo Map 1 Start-to-Finish
- **Branch:** `round/r017-v05-density-separation`

## 1. Player-Visible Goal
Transform SUNGLAZE's sunlit courtyard from a sparse ~5–10 enemy skirmish into a lively, escalating *Survivors*-like swarm running a complete **11-minute Map 1 arc (`bossArrivalSec: 660`)**, with solid single-source-of-truth terrain obstacles and clean 4-guardian/Boss spacing:
- **Escalating Edge-In Swarm Density:** Calm readable Minute 0 (`18–22` cap, keeping early capture/tests safe), thrilling Minute 1 (`32–44` cap, `20–35` in-view mid-wave/Gild frames), surging mid-run (`68–105` cap with gentle ~50s mini-surges), pre-Boss crest (`120–155`), and readable Boss escort (`55–75` cap).
- **Single-Source-of-Truth `ARENA_PROPS` + Solid Kilns & Pillars:** Move decorative amphorae, planters, and braziers from renderer-only tables into `sim-core` `ARENA_PROPS` (clearing clutter out of kiln interact rings), give kilns a real solid footprint (`radius: 42`, `kilnInteractRadius: 86`), and run unified post-velocity/post-`detLerp` obstacle separation across Hero, Guardians, Enemies, spawns, and drop placement so nothing clips over vases, urns, or kiln domes.
- **Proud Non-Overlapping Squad & Boss Standoff:** Raise post-`detLerp` mutual guardian spacing (`54→72px`) and give Heavy/Boss one-way pushout (`+16/+32px` clearance) so guardians never bury inside `Kiln-Warden`'s hip.
- **11-Minute Pacing Arc & Tight World-Callout Seam:** Steep XP curve keeping ~11–14 Level-Ups (avoiding pause spam), `kilnWarmSecByTier: [45, 95, 115, 135]` + pre-Boss heat at `625s` (~5–6 big stops), `KILN · E` badge lifted *above* the kiln dome, and `ECHO!`/status callouts offset clear of guardian medallions.

## 2. Expected Check & Protocol Shifts
- Intentional `SIM_PROTOCOL_VERSION` bump `6 → 7` (new `ARENA_PROPS`, solid kiln radius `42` / `kilnInteractRadius: 86`, `defaultBossArrivalSec: 660`, XP/Kiln/wave curves) with `game/packages/sim-core/protocol-lock.json` updated atomically.
- Expect `eval-bots` (`bossArrivalSec=660`) density metrics to climb sharply (`avgEnemies` from `9.73` upward), while keeping `afk_idle=0%` (`p90 <= 45s`), `no_band_kiter=0%`, `skilled_synergy > 0%` Boss kill, positive Draft-Impact Swap, `rAF p95 < 50ms`, and `11/11` `capture-reel.py` frames passing (zero `game/checks/` edits).
- **Deferred cleanly:** Distinct `heavy`/Heroes/multi-pose/south parapet/ceramic shards/terracotta Kiln ring → `ROUND-018`; `SaveEnvelope` 7 fixes + meta-upgrades/difficulty tiers/adaptive audio/UX polish → `ROUND-019+`.

## 3. Attention Cost & Simplifications
- **Attention cost:** Denser multi-side packs and solid kilns/props demand smarter kiting lanes around courtyard cover.
- **Simplified / cut:** Deleted duplicate renderer-only `COURTYARD_PROPS` coordinate table; removed kiln-door snag props; held zero new enemy types, Boss phases, or extra mechanics; steepened XP curve so 3–4× denser kills stay crisp (~11–14 Level-Ups, zero pause bloat).
