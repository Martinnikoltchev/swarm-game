# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`); `gh pr merge` verified. Only scheduled-run `AGY_UNATTENDED` email + `Pro` telemetry + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Merged PR #1 (`d3caf85`: pure `sim-core`, `math-det`, `apps/web`) + PR #2 (`15a76ad`: trusted `scripts/check.sh`, `12/12` self-test, 3 holdouts, `capture-reel.py`). Fresh blind Reel check returned `"yes" / "this is fine"`. |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | **Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); audio/motion `"unjudged"`.** Shipped Hero Cracks lose/restart, 2 contrasting bands (`Vanguard`: Lion/Crane, `Bastion`: Boar/Owl), 3 enemy roles (Swarmers/Throwers w/ tether + fuse/Heavies w/ break-ring), autonomous 360° combat, guardian shatter/reform, procedural ceramic SFX, both structural canaries, `freezeLoop` Reel fix, and approved `v02` vault. |
| **`v0.3` [Active]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Level-Up 5-card Payload Slotting (live preview), Hot Kilns (Crisis Reheat, Guardian Pieces, Gild-Fusing, compact sideboard, Gold rolling), Map 1 device + Minute-0 Boss, empirical economy proof (Kiln-Tier Scaling vs. Surge Interest; Single-Slot Shards). |
| **`v0.4`** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | One 10-second SUNGLAZE real-engine motion clip (rigid-jointed glazed guardians, open cores, dark terracotta contrast, crimson telegraphs, shattering, Gild-Fusing, ceramic audio, 4-squad readability) judged blind against shipped rivals *before* scaling content. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **`v0.3` Drafting, Hot Kilns & Economy Finding (`Finding`):** Build deterministic **Level-Up 5-card Payload Slotting** (with live strike preview inside the guardian core, keeping the Zero-Puddle rule), **Walk-to-XP/Gold drops**, **Hot Kilns** (Crisis Reheat, Guardian Pieces, **Gild-Fusing** introducing molten gold exclusively for 3-piece ascension, compact 2–3 slot Sideboard Shelf, Gold rolling), reveal **`SHARDS`** HUD once Single-Slot Shards enter combat risk drops, add Map 1's first device + Minute-0 Boss silhouette, and empirically compare **Kiln-Tier Scaling alone vs. Surge/Kiln Interest**. Fold in `ROUND-005` Reverse-Intent Audit fixes: clarify `BROKEN` vs. `BREAKS` copy, make Hero sprite ceramic cracks unmistakable at low `INTEGRITY`, and raise `CHORUS FULL` bar contrast (while trimming redundant `FULL` badge text if cleaner). Alongside: run a timeboxed rigid-jointed 2.5D look/motion spike (logged in `studio/ASSETS.md`) preparing `v0.4`'s 10-second real-engine clip.

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in `v0.2` clips.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (`v0.2` + `ROUND-005`):** Replay-to-keyframe capture (`capture-reel.py` w/ unconditional `freezeLoop`), procedural WebAudio SFX probe (audio kept `"unjudged"`), Idle-Hero & No-Band canary bots, `v02`-only vault lock + exact-reason `self-test.mjs`.
- **Before `v0.3` graduation:** Update `capture-reel.py` to film real Chorus Strike, Heavy break-ring, Bastion, Level-Up, Hot Kiln, and Loss states (default `0/18/161` ticks missed Strike/Heavy/Bastion); **attach Reel PNGs directly to GitHub Releases** (`v0.1.0`/`v0.2.0` had `assets: []`) so long-horizon comparisons work.
- **Before `v0.4`:** Real-time motion capture (e.g., `ffmpeg` WebM/filmstrip so motion leaves `"unjudged"`), automated daylight telegraph contrast & 4-squad VFX overdraw checks, rival store-page/clip reference capture for the Window, and an initial rigid-jointed 2.5D pipeline test with license check (`studio/ASSETS.md`).
- **Before `v0.6`:** Multi-client lockstep soak harness (packet jitter, reconnect, shared-pause sync, relay bandwidth cost model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email and silence-alarm test email arrived (plus one unattended run email after activating the schedule). | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and approve AI disclosure from `studio/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
