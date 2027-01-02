# Studio Roadmap & Capability Horizon

> Owned by **Product Lead**. Versions graduate when fresh blind outsiders agree the player question is answered. All shipped versions remain **"not confirmed by people"** until humans play. Live tasks, bugs, refactors & parked ideas live on **GitHub Issues** (`gh issue list`).

## 1. Release Arc (`v0.0` -> `v1.0` Steam)
| Ver | Mode | Player Question | Status |
| :--- | :--- | :--- | :--- |
| `v0.0` | Finding | Cloud sessions build, judge blindly, land & report? | **Ops verified** (`R001..016`, live email `R015`, dynamic `AGY_UNATTENDED`, v4.0 `round/_lock` & CI-gated `land.sh`). |
| `v0.1` | Making | Deterministically run, replay, film & inspect? | **Graduated:** pure `sim-core`, `math-det`, web client, checks, Reel (`PR #1/#2`). |
| `v0.2` | Finding | Does Charging Chorus Light beat flat cooldown? | **Graduated:** 2-0 blind A/B, Hero Cracks, 3 enemies, shatter/reform (`PR #6/#7`). |
| `v0.3` | Finding | Does band-building create tactical depth? | **Graduated `R011`:** `2200x1400` map, 3-phase `Kiln-Warden`, 12 guardians, `surge_interest` (`PR #29`). |
| `v0.4` | Finding | Stop scrolling for 10 real-engine sec? | **Exited `R016`:** `HF4 0/3`, hybrid WebGL2/Skia cast; structural gaps -> `v0.5` (`PR #34`). |
| **`v0.5`** | **Making** | Does solo Map 1 hold up end-to-end? | **Active:** open `PR #36` (density/separation/11m arc) + Issues `#37`-`#41`. |
| `v0.6` | Making | Snappy, readable 2-4P online co-op? | WS lockstep (`players[]`), shared pauses, Strike-to-Revive, 5-tier dimming, newest-player parity. |
| `v0.7` | Making | Multi-map demo variety & onboarding? | Maps 2-3 + bosses, 4-5 Heroes, ~20-25 guardians via curated pools (`#42`), 30s onboarding, Steam Deck. |
| `v0.8` | Making | Commercial depth & Steam packaging? | Map 4, full bosses, Electron + Steamworks, localization, `ASSETS.md` audit. |
| `v0.9` | Finishing | **Nothing new.** Cold-launch critiques. | Long-horizon BT Window comparisons; cut worst friction. |
| `v1.0` | Release | Ready for Founder signoff & Steam? | Founder reviews release notes and publishes. |

## 2. Active Milestone Cut (`v0.5` `Making`) & Studio Board
- **#1 Gap Blocking Graduation:** Swarm density, prop/4-guardian separation & 11m arc (`PR #36`); multi-pose animation, distinct `heavy` & 2-3 non-hoplite Heroes (`#37`); 7 `save.ts` fixes, late/crisis meta-upgrades & difficulty tiers (`#38`); adaptive audio & UI/controls polish (`#39`).
- **Studio Board (`gh issue list --state open`):** `#37` Wave 2 animation/art/Heroes · `#38` Wave 3 `save.ts`/meta/tiers · `#39` Wave 3 audio/UI · `#40` `[Refactor]` split `webgl2-renderer.ts` & `main.ts` · `#41` `v0.5` Parked (Diver, quirks, synergy HUD, south apron) · `#42` `v0.7` Parked (curated pools).

## 3. Capability Horizon - 5 Player Experience Layers *(invest only in weakest)*
1. **Stability & Contracts:** Pure sim, strict `tsc`, V8/WebKit/Firefox parity, `SaveEnvelope` fuzz, `getGameContract()`, `HF4a` cohorts. *(Strong)*
2. **Still Craft:** 11+ frame Reel, both-orders staging, `[data-hud-box]`, external benchmarks. *(Strong)*
3. **Motion & Audio Juice:** *Weakest layer* -> 20 Hz strike burst, Chrome `.mp4` (1 fps), live `OfflineAudioContext` + pre-limiter DSP, `VoirDire` jitter calibration.
4. **Interactive Play & Pacing:** Contract-driven 4-archetype + exploit-canary bots (`>=20%` skilled, Pacing EKG), cold-eyes `playtest-cold.py`, `--soak` 1,000-mob budget. *(Pre-`v0.6`: WS soak.)*
5. **Commercial Hook:** `ANTI_SLOP.md` `N-Spike`, anchored BT Window (`archive/reels`), Meta-Eval Bench (`project/benchmarks/meta_cases/`).

## 4. Only the Founder Can Do
- **Store (`v0.7-0.8`):** Final title; Steamworks partner/tax/fee; rights & Steam AI disclosure (`game/content/ASSETS.md`).
- **Co-op (`v0.6+`):** Paid relay hosting only if traffic outgrows `$0` tiers.
- **Release (`v1.0`):** Press Steam publish (major releases send self-contained HTML emails; zero reply expected).
