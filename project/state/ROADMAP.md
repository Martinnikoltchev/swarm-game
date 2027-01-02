# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Collapse graduated versions to crisp 1-line summaries as they ship so attention stays on active and upcoming horizons. Keep **one open `Finding` question per round**, and trigger a contrasting architectural rethink after **2 consecutive `"not yet"` verdicts**. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Status / Next Guess |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `studio-os/scripts/land.sh`, and report cleanly? | Cloud schedule active across `ROUND-001`–`ROUND-010` + Studio v2.1/v3.0 CI/merge/3-layer upgrades landed; awaiting Founder receipt of first post-v3.0 unattended GitHub Release + Gmail Draft (Gmail `send*` is hard-blocked under `AGY_UNATTENDED=1`; §5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Shipped pure `sim-core`, `math-det`, `game/apps/web`, trusted `studio-os/scripts/check.sh`, and deterministic Reel capture (`PR #1/#2`). |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); shipped Hero Cracks, 3 enemy roles, 2 bands, shatter/reform, and structural failure canaries (`PR #6/#7`; audio/motion `"unjudged"`). |
| **`v0.3` [Graduated `ROUND-011` — *"not confirmed by people"*]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Shipped `sim-core` v6 (`d9ea4b9d`): `2200×1400` scrolling citadel, `300s` 3-phase `Kiln-Warden`, 12-guardian T1/T2/T3 roster, `surge_interest` kept via 40-seed A/B (`40%` skilled vs `0%` random/kiter/afk, `0/3` HF4); handed visuals to `v0.4`. |
| **`v0.4` [Exited via hard guard `ROUND-016` — *"not confirmed by people"*]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | `ROUND-016` fixed 4 strict `tsc`/runtime `NaN` bugs (`ci-online.yml` recovery), cleared `HF4 0/3` (`r016_v2` beat `origin/main` in blind A/B `545865bc71d2` where `main`=`FLAG`), and hit `Player-Only="yes"` / `Intent="this is fine"` / `Market/Ref="not yet"` (`0557fd08cc05`, `16.7/16.7ms`); triggered hard exit guard routing swarm density, squad separation, multi-pose/Hero/heavy art, and south-parapet craft into `v0.5` rather than looping `ROUND-017+` pixel polish. |
| **`v0.5` [Active — `Making`]** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Next: standalone `game/checks` PR (fix dup `02`/`07` + permanent dense/Gild/Boss captures + Map 1 10–12m soak) → `v0.5` `Making` milestones: 10–12m Map 1 swarm density & pillar/prop separation, distinct `heavy` silhouette & 2–3 non-hoplite kiln-craft Heroes, multi-pose wind-up/strike feel, south parapet matching north colonnade, late/crisis `SaveEnvelope` meta-upgrades, adaptive music stems, difficulty tiers, Steam Deck polish. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode over `players: PlayerState[]`, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, interactive 30s onboarding, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, localization readiness, balance sweeps, `game/content/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Milestone Cut & Priority Stack (`v0.5` `Making` — Complete Solo Map 1 Hold-Up)

> **Active Milestone Cut (`v0.5` Making — Solo Map 1 Start-to-Finish):** `ROUND-016` hit the `v0.4` hard exit guard (`Player-Only="yes"`, `Intent="this is fine"`, `Market/Ref="not yet"`, `HF4 0/3 PASS`, `rAF 16.7/16.7ms`, 4 strict `tsc`/runtime `NaN` bugs fixed). Remaining `Market/Ref` gaps are **structural gameplay/scale/content work** rather than linear shader tweaks, so we advance into **`v0.5` (`Making`)** cleanly. Keep the full solo run playable end-to-end on every merge (`v0.5+` rule!).
> **#1 Gap Blocking Graduation Right Now *(refresh from live game/judges every round)*:** (1) **Swarm fantasy & 4-guardian spatial clarity (`sim-core`):** live frames show only `2–8` enemies at once even at `0:36`/Boss, `Tortoise`/`Owl`/`ECHO!` pile onto `Resonant Pillars`, `Crane`/`Tortoise` overlap tightly, and crabs cross over northwest amphorae/planters (`ROUND-016` blind judges `0557fd08cc05`). (2) **Visual uniqueness & 2.5D grounding (`game/` + `$0` atlases):** minor `heavy` brute reuses the `Kiln-Warden` hammer/furnace silhouette, Hero reads Greco-Roman hoplite vs. invented kiln-craft, single-pose static cutouts lack wind-up/strike poses, south parapet red strip looks flat vs. north colonnade, zoomed floor softens/smudges, and flat dark-brown diamond debris sits beneath painterly slashes. (3) **Capture/UX & `v0.5` systems:** `capture-reel.py` duplicates `02`/`07` and lacks permanent dense/Gild/Boss captures; Hot Kiln header copy stays dense, `KILN · E` omits `/ X`, `Roll 2g (X)` vs. combat `E/X` glyph ambiguity, `Q Reroll 1` omits cost/noun, Hot Kiln dashed ring uses amber-gold near merge-gold space; plus `v0.5` still needs 10–12m Map 1 arc, late/crisis `SaveEnvelope` meta-upgrades, difficulty tiers, and adaptive music stems.

Work closing the Active Milestone Cut proceeds with zero extra arbitration; drop off-stack discoveries into Section 3 (`Pending Arbitration`) so they get reprioritized at the next ~5-round retro or graduation without derailing open builds.

1. **Standalone `game/checks` Instrument Keeper PR *(land FIRST — zero `game/` edits)*:**
   - Fix duplicate `02_early_combat` = `07_widescreen_16x9` timestamps in `capture-reel.py` and permanently add deterministic **dense mid-wave**, **active `Gild-Fused`**, and **active Boss-attack telegraph** captures (replacing `ROUND-016`'s throwaway `/tmp/r016_extra_cap.py`).
   - Add `v0.5` Map 1 10–12m soak telemetry in `eval-bots.mjs` (combat-vs-pause ratio, 500–1,000 enemy budget stress, `SaveEnvelope` migration fuzzing) and clean Window/Reel artifact publishing (`0 node_modules`, never `gh release upload`).
2. **`ROUND-017` (`v0.5` Wave 1 — `sim-core` Swarm Density, 4-Guardian/Prop Separation & 10–12m Map 1 Arc):**
   - Raise edge-in escalating wave density meaningfully (so combat reads like a thrilling swarm rather than 2–8 scattered crabs) while tuning XP/Kiln cadence to hold a healthy 10–12m Map 1 solo arc and `eval-bots` win-rate separation.
   - Enforce real spatial separation around `Resonant Pillars`, perimeter ceramic props/urns (preventing crabs walking over vases and `ECHO!` burying guardians), and between active guardians (stopping `2`/`3`/`4` stacking).
3. **`ROUND-018` (`v0.5` Wave 2 — Distinct Cast Silhouettes, Multi-Pose Strikes & South Parapet Grounding):**
   - Rebuild **`heavy`** into a distinct non-Boss silhouette (e.g., ceramic siege-ram / kiln-golem distinct from `Kiln-Warden`), introduce **2–3 line-redefining non-hoplite kiln-craft Heroes**, and add directional/wind-up/strike pose frames (starting with Hero, `Kiln-Warden`, and starter band).
   - Upgrade the flat red south parapet border (`10_gild_fused_combat.png`) to match the north colonnade, sharpen zoomed terracotta flagstones, swap flat dark-brown diamond hit-debris for painterly ceramic shards, and shift Hot Kiln's amber dashed ring clearly to warm kiln-ember terracotta so bright gold reads merge-exclusive.
4. **`ROUND-019+` (`v0.5` Wave 3 — `SaveEnvelope` Meta-Upgrades, Difficulty Tiers, Adaptive Audio & UX Polish):**
   - Late/crisis-focused permanent upgrades hooked to `SaveEnvelope`, difficulty tiers raising Minute 1 heat, adaptive layered music/ambience stems, concise iconized elemental combo cues on Level-Up/Hot Kiln, `KILN · E / X` world badge parity, crisp `Q Reroll 1 (1◆)` + keyboard/gamepad keycap consistency, and thin `LV` XP bar boost.

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen trigger in `project/state/DECISIONS.md`).

- **Pending Arbitration:**
  - *From `ROUND-016` blind judges (`0557fd08cc05`):* Show actual `+35% Chorus charge` animation cue in Level-Up preview for non-damage payloads like `Quick-Kiln` (currently generic cleave vignette).
  - *From `ROUND-016` blind judges (`0557fd08cc05`):* Add faint turquoise wade ripples strictly inside water rills (verify crab near top-right rill in `10_gild_fused_combat.png` wasn't dry-tile offset) and slightly tighten `16:10` combat zoom so side kilns stay framed like `16:9`.
  - *Watch item (no machinery yet, `ROUND-015`):* `PR #31` vs `PR #32` booted 37s apart — keep pushing claim PR immediately on boot; reopen distributed-lock discussion only if a 2nd collision occurs in `ROUND-016..020`.
- **Parked (`v0.5`):** Bespoke illustrated `SUNGLAZE` title lockup artwork (wait until commercial title settles toward Store Page / `v0.8`).
- **Parked (`v0.5`):** Active elemental-synergy HUD chips once full 10–12m Map 1 build depth lands.
- **Parked (`v0.5`):** Richer southern courtyard apron dressing & Title `Bastion` (`Boar · Owl`) miniature portrait preview (`ROUND-015` Reverse-Intent Audit).
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency, unlock tree & post-run build breakdown hooked to `SaveEnvelope`.
- **Parked (`v0.5`):** Risk-reward payload trade-offs & negative quirks (*Brotato*-style) once Tier 2+ pool & archetype tags land.
- **Parked (`v0.5`):** Adaptive layered music/ambience stems (exploration → swarm escalation → boss → warm muffled Kiln theme).
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (Studio v2.1 Reset → Studio v3.0 3-Layer Separation → `ROUND-015` Retro):**
  - Protocol-invariant `game/checks/verify-replay-vault.mjs` (on-the-fly semantic command replays + `deepStrictEqual` round-trips) + `~2 KB` `game/packages/sim-core/protocol-lock.json` (killing 3-PR multi-MB dual-vault ceremony).
  - Real-input E2E (`keyboard`, `mouse`, mocked `gamepad`), `1280×800`/`1920×1080` overlap/clipping checks, and live `rAF` frame-time p95 `< 50ms` in `game/checks/verify-browser.py`.
  - Unified multi-tier spatial bot matrix (`game/checks/eval-bots.mjs`) covering structural failure canaries + **positive skilled-bot winnability canary** + `random_drafter` Draft-Impact Swap telemetry.
  - Deterministic acoustic DSP telemetry over the live voice-capped mixer + declarative fail-closed scenario capture (zero burned-in judge headers) + Sensitivity & Placebo judge calibration (`game/checks/calibration/`) + opaque `studio-os/harness/stage-blind.py` (**settled `KEEP` in `ROUND-015`**).
  - Online GitHub Actions CI (`.github/workflows/ci-online.yml` → `game/checks/ci-online.sh`) enforcing genuine **`tsc --noEmit`** and **Node V8 ↔ Playwright WebKit ↔ Playwright Firefox** cross-engine determinism parity, plus `-- game/ ':!game/checks'` in `studio-heartbeat-alarm.yml`, and non-blocking red-CI visibility in `studio-os/scripts/land.sh` + `studio-round-cycle` §1 (`ROUND-015`).
- **Before `v0.4` graduation:** Add a clean Window/Reel artifact publisher (GitHub Actions artifact or clean-worktree orphan archive with strict zero-`node_modules` check, respecting the `uploads.github.com` block), automated daylight telegraph contrast / colorblind legibility checks, and checked-in rival/mood reference calibration frames.
- **Before `v0.5`:** 10–15 min scrolling Map 1 soak telemetry in `game/checks/eval-bots.mjs` (combat-vs-pause ratio, 500–1,000 enemy frame-budget stress, save-schema migration fuzzing).
- **Before `v0.6`:** Multi-client WebSocket lockstep soak harness (packet jitter, mid-run reconnect snapshots, shared-pause sync, 4P VFX overdraw budget, relay bandwidth model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email, silence-alarm test email, and receipt of the first post-v3.0 unattended GitHub Release + Gmail Draft (Gmail `send*` is hard-blocked under `AGY_UNATTENDED=1`). | Cloud schedule active across `ROUND-001`–`ROUND-010`; awaiting Founder receipt of first post-v3.0 unattended GitHub Release + Gmail Draft |
| Optional Infra Boost (`v0.4–v0.8`) | If desired later: allowlist `registry.npmjs.org` / asset tooling in VM, or switch repo visibility / GitHub Pro if hard GitHub-side required branch checks are ever wanted (not blocking today thanks to `.github/workflows/ci-online.yml` + WebGL2). | Optional — studio proceeds smoothly at `$0` |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and attest to commercial licenses & Steam AI disclosure from `game/content/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
