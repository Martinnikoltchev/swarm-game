# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`); `gh pr merge` verified. Only scheduled-run `AGY_UNATTENDED` email + `Pro` telemetry + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Merged PR #1 (`d3caf85`: pure `sim-core`, `math-det`, `apps/web`) + PR #2 (`15a76ad`: trusted `scripts/check.sh`, `12/12` self-test, 3 holdouts, `capture-reel.py`). Fresh blind Reel check returned `"yes" / "this is fine"`. |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | **Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); audio/motion `"unjudged"`.** Shipped Hero Cracks lose/restart, 2 contrasting bands (`Vanguard`: Lion/Crane, `Bastion`: Boar/Owl), 3 enemy roles (Swarmers/Throwers w/ tether + fuse/Heavies w/ break-ring), autonomous 360° combat, guardian shatter/reform, procedural ceramic SFX, both structural canaries, `freezeLoop` Reel fix, and approved `v02` vault. |
| **`v0.3` [Open — `ROUND-007` active proof built, judges returned `"not yet"` on remaining UI/proof gaps]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Core loop built & verified (`ROUND-006`/`ROUND-007`): surgical `1`-Shard reroll, populated Sideboard (`Mount → Lion`), `SYNERGY · SHELF`, `3`-pip meters, `PAIR`, `surge_interest` economy note, post-Strike 360° split, `Kiln-Warden` Boss. Judges returned `"not yet"` pending **guardian-on-shelf swap proof**, **post-mount socket & on-field combo reaction proof**, **active Gild-Fused attack burst**, and **shop freeze/stats clarity**. |
| **`v0.4` [Active — `ROUND-007` sculpted ceramic spike won blind A/B `3–0`, scroll-stop `"not yet"`]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **3–0 blind A/B win** (`ROUND-007` sculpted ceramic beasts/portraits/terracotta/olive-cisterns > `ROUND-006` geometric tokens). All 3 judges still said `"not yet"` on scroll-stop, converging on **#1 flat vector attack VFX**, **#2 full-bleed sunlit limestone courtyard (remove empty tan margins + SaaS pill HUD)**, **#3 grounded shaded sprites (drop die-cut white token rims + bolder `Kiln-Warden` scale)**, and **#4 denser wave drama**. Continuous motion/audio remain `"unjudged"`. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **`v0.4` Scroll-Stop Visual Leap — VFX, Full-Bleed Sunlit Courtyard & Grounded Sprites (`Finding` — *#1 judge-convergent gap*):**
   - Replace flat Canvas vector attack arcs/lances/spikes with **layered kiln-craft VFX** (ember trails, glaze sparks, scorch/crack bursts, unmistakable molten-gold Gild-Fused attack spectacle).
   - Expand courtyard to **full-bleed high-key sunlit limestone/sandstone** (no dead tan outer margins, perimeter colonnades/water rims framing edge spawns, bolder `Kiln-Warden` & `Heavy` silhouettes, drop harsh white sticker outlines in favor of crisp rim-light + grounded shadows) and restyle SaaS pill HUD/control bar into tactile ceramic/bronze game chrome.
   - Re-evaluate whether Canvas 2D suffices or whether `Three.js` 2.5D oblique projection is justified.
2. **`v0.3` Complete Graduation Proof (`Finding`):** Capture & blindly verify the 4 missing end-to-end moments (`guardian-on-shelf Swap`, `post-mount socket + on-field combo burst`, `active Gild-Fused guardian attacking enemies`, and `full-shop gold purchase decision` + card role/stat clarity & optional lock/freeze evaluation).

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in motion clips.
- **Parked (`v0.4`/`v0.5`):** Optional *Brotato*-style shop lock/freeze toggle if Kiln gold tension benefits from holding a `2/3` chase piece across visits.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency & unlock feedback on defeat/victory screen (`Intent` judge noted gap vs League Swarm loop).
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (`v0.2`–`ROUND-007`):** Replay-to-keyframe capture (`capture-reel.py` v0.3 beats w/ unconditional `freezeLoop`), additive `capture-motion.py` (16-frame 10s contact-sheet PNG + WebP + 4 active `v0.3` proofs), procedural WebAudio SFX probe (`"unjudged"`), Idle-Hero & No-Band canary bots, `v03`-only vault lock + exact-reason `self-test.mjs`.
- **Before `v0.4` graduation:** **Note from `ROUND-007`:** `view_file` renders `.webp` as a **static single frame** — keep continuous motion `"unjudged"` unless `ffmpeg`/true multi-frame video inspection or denser PNG sequences verify motion. Also queue: automated daylight telegraph contrast & 4-squad VFX overdraw checks, rival store-page/clip reference capture for the Window, and attach real Reel PNGs to GitHub Releases.
- **Before `v0.6`:** Multi-client lockstep soak harness (packet jitter, reconnect, shared-pause sync, relay bandwidth cost model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email and silence-alarm test email arrived (plus one unattended run email after activating the schedule). | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and approve AI disclosure from `studio/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
