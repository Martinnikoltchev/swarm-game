# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Active]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Prove runner/model tier, agent sensory limits, real blindness, 3-field ratchet firewall, silence alarm, and email delivery (see below). |
| **`v0.1` [Next]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Pure deterministic TypeScript `packages/sim-core` (`math-det`), exact replays, clip/Reel capture, minimal web runner, `scripts/check.sh`. |
| **`v0.2`** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | Hero Cracks lose state + instant restart, 2 contrasting bands, Swarmers/Throwers/Heavies (shatter-swing interrupts), Idle-Hero & No-Band canaries. Alongside it: an early rigid-jointed look/motion spike. |
| **`v0.3`** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Level-Up 5-card Payload Slotting (live preview), Hot Kilns (Crisis Reheat, Guardian Pieces, Gild-Fusing, compact sideboard, Gold rolling), Map 1 device + Minute-0 Boss, empirical economy proof (Kiln-Tier Scaling vs. Surge Interest; Single-Slot Shards). |
| **`v0.4`** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | One 10-second SUNGLAZE real-engine motion clip (rigid-jointed glazed guardians, open cores, dark terracotta contrast, crimson telegraphs, shattering, Gild-Fusing, ceramic audio, 4-squad readability) judged blind against shipped rivals *before* scaling content. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **Finish `v0.1` verification harness (`ROUND-002`, standalone protected branch) & keep `v0.0` cloud-schedule checks tracked:** `ROUND-001` built and verified zero-dependency deterministic TypeScript `packages/sim-core` (`math-det`, purity lint bans, `SIM_PROTOCOL_HASH`, `serializeState`/`deserializeState`, `RenderState`, replay engine, 6/6 tests) and the sunlit `apps/web` runner with bit-exact Node↔Chrome parity (`36b531ea`/`ab966e7e`) and blind Player-Only visual review (`"this is fine"` after sharpen). Because `scripts/land.sh`'s write firewall separates protected instruments from game code, **`scripts/check.sh` and `packages/verify/*`** (purity gate, holdout Replay Vault, cross-engine Chrome check, headless clip capture) land separately in **`ROUND-002`** on a stacked protected branch owned by `instrument-keeper`. Remaining non-Founder `v0.0` runtime items (logged in `studio/TECH_DEFAULTS.md`): `AGY_UNATTENDED` email path, explicit scheduled `Pro` model telemetry, and proxy HTTP 403 on direct `git push origin main` (`round/*` + PR path working).
2. **Prepare `v0.2` instruments one step ahead:** Once `ROUND-002` lands `scripts/check.sh` + `packages/verify/*` and fresh outsiders graduate `v0.1`, Instrument Keeper stands up headless clip/Reel capture, rough WebAudio capture (to probe whether audio can move off `"unjudged"`), and Idle-Hero / No-Band canary bots.

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in `v0.2` clips.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Before `v0.2`:** Replay-to-clip & Reel capture, rough WebAudio SFX harness, Idle-Hero & No-Band canary bots, and an initial rigid-jointed 2.5D pipeline test with license check (`studio/ASSETS.md`).
- **Before `v0.4`:** Automated daylight telegraph contrast & 4-squad VFX overdraw checks, plus rival store-page/clip reference capture for the Window.
- **Before `v0.6`:** Multi-client lockstep soak harness (packet jitter, reconnect, shared-pause sync, relay bandwidth cost model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email and silence-alarm test email arrived (plus one unattended run email after activating the schedule). | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and approve AI disclosure from `studio/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
