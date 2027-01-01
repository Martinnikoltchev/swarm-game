# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Questions stay open across later versions because new work can spoil an earlier win. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Guess at How |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`); `gh pr merge` verified. Only scheduled-run `AGY_UNATTENDED` email + `Pro` telemetry + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Merged PR #1 (`d3caf85`: pure `sim-core`, `math-det`, `apps/web`) + PR #2 (`15a76ad`: trusted `scripts/check.sh`, `12/12` self-test, 3 holdouts, `capture-reel.py`). Fresh blind Reel check returned `"yes" / "this is fine"`. |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | **Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); audio/motion `"unjudged"`.** Shipped Hero Cracks lose/restart, 2 contrasting bands (`Vanguard`: Lion/Crane, `Bastion`: Boar/Owl), 3 enemy roles (Swarmers/Throwers w/ tether + fuse/Heavies w/ break-ring), autonomous 360° combat, guardian shatter/reform, procedural ceramic SFX, both structural canaries, `freezeLoop` Reel fix, and approved `v02` vault. |
| **`v0.3` [Open — `ROUND-008` all 9 proofs captured; `1 yes` / `2 not yet`, Shop Lock/Freeze reopened]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | All active proofs captured (PR #16): `Shard` surgical reroll, affordable `16g` `Buy 6g` Hot Kiln, `Sideboard Swap` (`Tortoise <-> Crane`), `Mount → Combo` (`combo_flash_kiln`), active Gild-Fused `guardian_cleave` ×2, post-Strike 360° split. `Player-Only` returned `"yes"`; `Intent` & `Ref/Market` returned `"not yet"` converging on **Shop Lock/Freeze (`2/3` reopen trigger hit)**, **Sell/Refund affordance**, **`3. Open` vs. bench deploy clarity**, **explicit `Mount`/`Swap` target selector**, **equipped payload tag on `(SWAP)`**, **interest pips**, **`Tier 2` progression hint**, and **explosive `combo_flash_kiln` payoff**. (`1 Slot` verb collision fixed → `↻ ◆1`.) |
| **`v0.4` [Active — `ROUND-008` won blind A/B `3–0` unanimously; scroll-stop `"not yet"`]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **`3–0` unanimous blind A/B win** (`ROUND-008` full-bleed courtyard w/ turquoise aqueduct moat + 3/4 dark-inked miniatures + layered painterly VFX + espresso/bronze chrome > `ROUND-007`). `Three.js + bpy` reopen trigger **NOT met** (`1/3` cited single-box ceiling; `2/3` confirmed fixable 2D/2.5D craft!). All 3 converged on **denser enemy waves + opening title hook**, **richer Boss/`Heavy`/payload illustrations + less-cute faces**, **combat aftermath/props**, and **floating callouts (`BREAK!`, `FLASH-KILN!`)**. Glass streaks, `/` ripples & subtext contrast fixed post-eval. Audio & continuous video motion remain `"unjudged"`. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Full SUNGLAZE art, Hearthstone-caliber portraits, ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades, difficulty tiers, controller/Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, first-launch teaching, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, balance sweeps, `studio/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Version Priority Stack (Top Bets Only)

Work inside this stack proceeds with zero extra arbitration; off-stack ideas enter Section 3 first.

1. **`v0.3` Closing UX & `proto 3 → 4` (`Finding` — *`ROUND-008` reopen trigger met*):**
   - Add **Shop Lock/Freeze**, **Sell/Refund button**, clean **`3. Open` vs. benched guardian deploy**, explicit **`Mount`/`Swap` target selector**, **equipped payload tags on `(SWAP)`**, **`+1g/5g` interest bracket pips**, **`Tier 2` progression cue**, plain-language combo tags, and **explosive `combo_flash_kiln` payoff** (via strict 3-PR `v03 → v04` dual-vault handoff).
2. **`v0.4` Scroll-Stop Escalation (`Finding`):**
   - Upgrade remaining weak silhouettes (**`Kiln-Warden` Boss**, **`Heavy`**, mature less-cute `Lion`/`Owl`/`Boar`/`Hero` faces, bespoke **illustrated payload enamel icons**), boost **wave density + dramatic opening title hook**, add **fading combat aftermath** (scorch decals/shards/drifting petals/embers) and **diegetic floating callouts** (`BREAK!`, `INTERRUPT!`, `FLASH-KILN!`), and differentiate `Live Preview` deltas (`Echo` ghost arc, `Quick-Kiln` tempo).
3. **`ROUND-010` Standalone Studio Retro** (scheduled ~every 5 rounds; settle `ROUND-005` on-loan `self-test.mjs` exact-reason assertions + run Reverse-Intent Audit).

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (explicitly naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen condition in `studio/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Promoted (`ROUND-009` Active Stack):** *Brotato*-style **Shop Lock/Freeze** toggle — reopened after `2/3` `ROUND-008` judges flagged missing hold-a-piece lever beside the `+1g/5g` interest economy.
- **Parked (`v0.2` fallback):** Aim-rally band movement test—only if 360° autonomy feels detached in motion clips.
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency & unlock feedback on defeat/victory screen (`Intent` judge noted gap vs League Swarm loop).
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (`v0.2`–`ROUND-008`):** Replay-to-keyframe capture (`capture-reel.py` v0.3 beats w/ unconditional `freezeLoop`), upgraded `capture-motion.py` (PR #16: 16-frame 10s contact sheet + all 9 proofs including affordable kiln, shelf swap, mount→combo, active gilded attack, peak VFX frame), procedural WebAudio SFX probe (`"unjudged"`), Idle-Hero & No-Band canary bots, `v03`-only vault lock + exact-reason `self-test.mjs`.
- **Before `v0.4` graduation:** **Notes from `ROUND-007`/`ROUND-008`:** (1) `view_file` renders `.webp` as a **static single frame** — keep continuous motion `"unjudged"` unless true multi-frame video perception verifies motion. (2) Ensure `capture-motion.py`'s `peakVfxFrame` picks a **distinct** tick from `gildFusedCombat` (e.g., dense late wave or Boss clash). (3) Queue automated daylight telegraph contrast & 4-squad VFX overdraw checks, rival store-page/clip reference capture for the Window, and attach real Reel PNGs to GitHub Releases.
- **Before `v0.6`:** Multi-client lockstep soak harness (packet jitter, reconnect, shared-pause sync, relay bandwidth cost model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email and silence-alarm test email arrived (plus one unattended run email after activating the schedule). | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and approve AI disclosure from `studio/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
