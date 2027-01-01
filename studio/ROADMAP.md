# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`); `gh pr merge` verified. Only scheduled-run `AGY_UNATTENDED` email + `Pro` telemetry + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Merged PR #1 (`d3caf85`: pure `sim-core`, `math-det`, `apps/web`) + PR #2 (`15a76ad`: trusted `scripts/check.sh`, `12/12` self-test, 3 holdouts, `capture-reel.py`). Fresh blind Reel check returned `"yes" / "this is fine"`. |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | **Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); audio/motion `"unjudged"`.** Shipped Hero Cracks lose/restart, 2 contrasting bands (`Vanguard`: Lion/Crane, `Bastion`: Boar/Owl), 3 enemy roles (Swarmers/Throwers w/ tether + fuse/Heavies w/ break-ring), autonomous 360° combat, guardian shatter/reform, procedural ceramic SFX, both structural canaries, `freezeLoop` Reel fix, and approved `v02` vault. |
| **`v0.3` [Active — `ROUND-006` playable loop landed, final Reel verification pending]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Core loop built & live (`ROUND-006`): Level-Up 5-card Payload Slotting + live Chorus preview, Walk-to-XP/Gold/Shards, Hot Kilns (Crisis Reheat, 6-guardian pool, Gild-Fusing, 3-slot Sideboard, Gold rolling, Shard slot reroll, Chorus reorder, full-band pivot), `Resonant Stone Pillars`, Minute-0 `Kiln-Warden` Boss, `surge_interest` economy verdict, Reverse-Intent fixes + 7 blind-judge polish fixes. All 3 judges praised sunlit polarity, live preview & Hot Kiln tray, flagging entity/material art craft (`v0.4`) + active Sideboard/Shard/Gild-Fuse Reel evidence + synergy/meta-unlock readability. |
| **`v0.4`** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **#1 next craft gap flagged by all 3 `ROUND-006` blind judges:** replace bare geometric tokens and flat brown arena with sculpted sunlit glazed-ceramic beasts, `Kiln-Warden`, textured terracotta depth, rigid-jointed motion clip (10s real engine w/ shattering, Gild-Fusing, ceramic audio, 4-squad readability) judged blind against shipped rivals *before* scaling content. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **`v0.3` Final Graduation Proof (`Finding`):** Capture & blindly verify the **post-fix** active Reel showing Shard pickup + `1`-Shard surgical reroll, populated 3-slot Sideboard swap, on-field **Gild-Fused** guardian firing molten gold, post-Strike autonomy, and clear `combo`/synergy hints in UI (also surface a lightweight cross-run unlock stub only when graduating into `v0.5`).
2. **`v0.4` Sculpted Ceramic Art & 10-Second Motion Spike (`Finding` — *#1 judge-flagged gap*):** Run a timeboxed rigid-jointed 2.5D / textured sunlit ceramic visual upgrade replacing bare geometric tokens (`Lion`, `Crane`, `Boar`, `Owl`, `Ibis`, `Tortoise`, Hero, enemies, `Kiln-Warden`, terracotta bevel/grain/shadow depth) and prepare `v0.4`'s 10-second real-engine motion clip (record asset terms in `studio/ASSETS.md`).

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in motion clips.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency & unlock feedback on defeat/victory screen (`Intent` judge noted gap vs League Swarm loop).
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (`v0.2`–`ROUND-006`):** Replay-to-keyframe capture (`capture-reel.py` updated for `v0.3` beats w/ unconditional `freezeLoop`), procedural WebAudio SFX probe (audio kept `"unjudged"`), Idle-Hero & No-Band canary bots, `v03`-only vault lock + exact-reason `self-test.mjs`, GitHub Release Reel PNG attachments (`v0.3.0-preview`).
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
