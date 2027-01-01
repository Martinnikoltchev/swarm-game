# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`); `gh pr merge` verified. Only scheduled-run `AGY_UNATTENDED` email + `Pro` telemetry + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Merged PR #1 (`d3caf85`: pure `sim-core`, `math-det`, `apps/web`) + PR #2 (`15a76ad`: trusted `scripts/check.sh`, `12/12` self-test, 3 holdouts, `capture-reel.py`). Fresh blind Reel check returned `"yes" / "this is fine"`. |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | **Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); audio/motion `"unjudged"`.** Shipped Hero Cracks lose/restart, 2 contrasting bands (`Vanguard`: Lion/Crane, `Bastion`: Boar/Owl), 3 enemy roles (Swarmers/Throwers w/ tether + fuse/Heavies w/ break-ring), autonomous 360° combat, guardian shatter/reform, procedural ceramic SFX, both structural canaries, `freezeLoop` Reel fix, and approved `v02` vault. |
| **`v0.3` [Open — `ROUND-009` Lock/Sell/Targets landed (`proto 4`); `1 yes` / `2 not yet`]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Shop **Lock/Freeze (`L`)**, full-gold **Sell/Refund**, explicit multi-target **Sideboard `Mount`/`Swap`**, **`Deploy new guardian`**, **4 interest pips**, **`Tier 2+` stipend/wave cue**, plain-language payload tags + combo hints, and distinct **`FLASH-KILN!`/`STEAM!`/`BRITTLE!`/`INTERRUPT!`** callouts all shipped & proved (`PR #18/#19/#17`). **`Intent` returned `"yes"`** (core loop); **`Player-Only` & `Ref/Market` returned `"not yet"`** citing: flat `6g` 6-guardian pool unchanged at Tier 2 (no rarity/cost escalation or shared trait web yet), tight 3-guardian Active Line / 4-button Sideboard scaling, `Split-Arc` copy saying `"Adds extra rays to Owl"` when Owl isn't owned, `LOCKED` badge on freshly refilled slot, orphaned single-word wraps, and identical `Resin`/`Tide` static preview frame. *(Confirm `PAIR · 6g` + `SYNERGY · <GUARDIAN>` glow parity.)* |
| **`v0.4` [Open — `ROUND-009` won blind A/B `3–0` unanimously; scroll-stop `0 yes` / `3 not yet`]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **`3–0` unanimous blind A/B win** (`ROUND-009` sculpted `Kiln-Warden`/`Heavy`, angular `Lion`/`Owl`, painted-enamel payload glyphs, opening hook, `FLASH-KILN!` peak VFX, staggered callouts > `ROUND-008`). **`Three.js + bpy` trigger NOT met** (`Ref/Market` explicitly confirmed 2D/2.5D is *not* the blocker). **Hard Floor #4 whole-cast seam flagged by `3/3` judges:** upgrading `Lion`/`Owl`/`Heavy`/`Kiln-Warden`/payloads exposed simpler/cuter `Hero`/`Ibis`/`Tortoise`/`Boar`/beetles/huts/flat brick yard/moat/identical bushes. Next art pass must unify the **entire cast + richer arena landmarks/lighting/swarm pressure** together, clamp windup/cleave arcs inside walls, and revisit spatial swarm leash. Audio & continuous 60 Hz motion remain `"unjudged"`. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **`v0.4` Whole-Cast Art Cohesion & Scroll-Stop (`Finding` — *Hard Floor #4 seam flagged by 3/3 judges*):**
   - Bring **`Hero`, `Ibis`, `Tortoise`, `Boar`, beetles, beehive kilns, pillars, courtyard bricks, moat caustics/foam, corner flora/props, and lighting shafts** up to the exact same mature sculpted ceramic/enamel bar as `Lion`/`Owl`/`Heavy`/`Kiln-Warden` together; **clamp telegraphs/cleave arcs inside arena walls** (`02`/`03` bottom-edge clip); fix **Boss horn / `KILN-WARDEN 100%` bar overlap** (`08`); investigate **`09_loss_overlay` missing pedestals / kiln ring shift** & kiln glow color language (`07` yellow vs `10` red); visibly differentiate `Live Preview` payload deltas and fix misleading **`RESIN SLOW · +EMBER`** preview badge (`05`); add low-HP vignette (`07`); evaluate looser spatial swarm leash & denser 10s opening drama.
2. **`v0.3` Scaling Depth, Terminology & Pacing Clarity (`Finding` — *run isolated from `v0.4` where practical so rounds stop tangling both*):**
   - Expand Hot Kiln **Tier 2+ differentiation** (beyond stipend bump — tiered costs/rarities/unlocks or shared guardian trait/family links across an expanded roster toward `~12`), fix 3–4 guardian Active Line / Sideboard button scaling, clarify `LOCKED` ribbon on freshly refilled slots, fix `Split-Arc` narrow text & orphan wraps (`Brittle`/`Steam`), restore/confirm `PAIR · 6g` + `SYNERGY · <GUARDIAN>` badges, and fold **`ROUND-010` Reverse-Intent catches**: reconcile **`+1g Interest` text vs 2 lit gold diamonds at `10g`**, add per-card shard-reroll keybind hint on Hot Kiln (`06`), untangle overloaded **`"Band"`** wording (`B Band` preset switch mid-combat vs roster vs `BAND LOST`), trim non-kiln jargon (`Payload`/`Holder`/`Sideboard`/`Interrupts`), and pace early pauses (`0:08` Level-Up / `0:18` full shop) so combat leads first.

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback / `v0.4` test):** Looser spatial swarm leash / aim-rally check (`Intent` noted 360° *targeting* works while *positions* hug Hero closely).
- **Parked (`v0.5`):** Cold-launch title/settings front door & Pause audio/controls menu (`ROUND-010` Reverse-Intent Audit flagged `01_launch` dropping straight into `0:00` and `10_paused` lacking mute/controls).
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency & unlock feedback on defeat/victory screen (`Intent` judge noted gap vs League Swarm loop).
- **Parked (`v0.5`):** Risk-reward payload trade-offs & negative quirks (*Brotato*-style) once Tier 2+ pool & archetype tags land.
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (`v0.2`–`ROUND-010`):** Replay-to-keyframe capture (`capture-reel.py` v0.3/v0.4 beats w/ unconditional `freezeLoop` + `03_heavy_breakring` evasion), `capture-motion.py` (distinct `peakVfxFrame` tick `1377` vs `gildFusedCombat` `2085`, `lockFreeze` two-visit persistence proof, `sellAndTargets` `+6g` refund proof, `sideboardSwap`, `mountAndCombo`, `shardReroll`, `hotKilnAffordable`, `postStrikeAutonomy`, 16-frame 10s contact sheet), procedural WebAudio SFX probe (`"unjudged"`), Idle-Hero & No-Band canary bots, `v04` holdout vault (`PROTO 4 1637e927`) + exact-reason `self-test.mjs` (`KEEP` settled `ROUND-010`), opaque blind staging (`stage-blind.py`, *on loan* until `ROUND-015`).
- **Before `v0.4` graduation:** (1) `view_file` renders `.webp` as a **static single frame** — keep continuous motion `"unjudged"` unless true multi-frame video perception verifies motion. (2) **Window Release catch-up:** `v0.4.0-preview` (`ROUND-007`) lags two `3–0` wins (`ROUND-008`/`009`) and all 4 GitHub Releases have **`assets: []`** — attach real Reel PNGs + runnable build zip when advancing the Window! (3) Queue automated daylight telegraph contrast & 4-squad VFX overdraw checks, rival store-page/clip reference capture, and a `capture-reel.py` state showing `SYNERGY · <GUARDIAN>` / `PAIR · 6g` + `4`-guardian layout stress view.
- **Before `v0.5`:** Full 15-min Map 1 pacing soak bot measuring combat-vs-modal-pause ratio (guards against early shop-wall fatigue flagged in `ROUND-010` Reverse-Intent Audit).
- **Before `v0.6`:** Multi-client lockstep soak harness (packet jitter, reconnect, shared-pause sync, relay bandwidth cost model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email and silence-alarm test email arrived (plus one unattended run email after activating the schedule). | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and approve AI disclosure from `studio/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
