# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Collapse graduated versions to crisp 1-line summaries as they ship so attention stays on active and upcoming horizons. Keep **one open `Finding` question per round**, and trigger a contrasting architectural rethink after **2 consecutive `"not yet"` verdicts**. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Status / Next Guess |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `studio-os/scripts/land.sh`, and report cleanly? | Cloud schedule active across `ROUND-001`–`ROUND-010` + Studio v2.1/v3.0 CI/merge/3-layer upgrades landed; awaiting Founder receipt of first post-v3.0 unattended GitHub Release + Gmail Draft (Gmail `send*` is hard-blocked under `AGY_UNATTENDED=1`; §5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Shipped pure `sim-core`, `math-det`, `game/apps/web`, trusted `studio-os/scripts/check.sh`, and deterministic Reel capture (`PR #1/#2`). |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); shipped Hero Cracks, 3 enemy roles, 2 bands, shatter/reform, and structural failure canaries (`PR #6/#7`; audio/motion `"unjudged"`). |
| **`v0.3` [Open — Active for `ROUND-011`]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Core draft loop + Studio v2.1 (`sim-core` v5 `10g` 2-piece Forged Bundles, `1g` Tier 3+ rolls, fixed stipend/interest/UI copy) landed; live `eval-bots` (150ms realistic human cadence) is `skilled_synergy=100% (20/20)` / `random_drafter=50% (10/20)` with Boss melting in ~6.1s (`141.1s`). Open for `ROUND-011`: extend the Boss encounter well beyond ~6–7s, add distinct Tier 2+ guardian/synergy escalation beyond the flat 6-guardian roster, ship 10–15 min scrolling bounded map + smooth camera + off-screen Kiln/Boss cues, fix early L1 XP pause cadence (`L1 XP=8` vs. 10 opening swarmers), and spatially validate `surge_interest` vs. `kiln_tier` while preserving strong skilled-vs-random Draft-Impact Swap separation. |
| **`v0.4` [Open — 2-Strike Rethink in `ROUND-012`]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **2-Strike Rule Triggered:** 3 consecutive Canvas 2D passes (`ROUND-007..009`) won local A/B (`3–0` × 3) yet scored **`0/9` commercial scroll-stop** and hit a `3/3` Hard Floor #4 partial-cast seam. Pivoting in `ROUND-012` (building ONCE on top of `ROUND-011`'s real scrolling camera & Tier 2+ roster) to a unified **WebGL2 2.5D stylized shader + baked `$0` cast/portrait pipeline** behind `ArenaRenderer`/`PortraitProvider`, preserving already-shipped 16:9 apron framing, inner-arena VFX clipping, and Boss HP bar clearance, judged blind against `concept_sunglaze_mood.jpg` (with caveats) + textual `COMPETITOR_MAP.md` + general commercial storefront standards. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Unified WebGL2 2.5D sunlit citadel, Hearthstone-caliber portraits, priority-mixed adaptive ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades (`SaveEnvelope`), difficulty tiers, Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode over `players: PlayerState[]`, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, interactive 30s onboarding, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, localization readiness, balance sweeps, `game/content/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Milestone Cut & Priority Stack (`ROUND-011+` — Strictly ONE Open `Finding` Question Per Round)

> **Active Milestone Cut (`v0.3` → `v0.4` Finding Graduation):** Prove SUNGLAZE delivers real drafting depth, bot/build separation, and 10–15 min scrolling map pacing (`v0.3`, `ROUND-011`) FIRST, so the `v0.4` WebGL2 2.5D stylized art rethink (`ROUND-012`) builds ONCE on top of the real scrolling camera & Tier 2+ roster with zero throwaway rework—before scaling into full Map 1 `Making` (`v0.5`). Everything beyond proving core depth + scroll-stop look waits in §3.
> **#1 Gap Blocking Graduation Right Now *(refresh from live game/judges every round)*:** `v0.3` still runs in a compressed static `1040×640` box with a ~6.1s Boss melt (`eval-bots` 150ms cadence: `skilled_synergy=100%`, `random_drafter=50%`), a flat 6-guardian roster, and early L1 XP pause friction (`L1 XP=8` vs. 10 opening swarmers); immediately after `v0.3`, `v0.4` must break Canvas 2D's `0/9` commercial scroll-stop & `3/3` Hard Floor #4 partial-cast ceiling via WebGL2 2.5D.

Work closing the Active Milestone Cut proceeds with zero extra arbitration; drop off-stack discoveries into Section 3 (`Pending Arbitration`) so they get reprioritized at the next ~5-round retro or graduation without derailing open builds. Never tangle `v0.3` and `v0.4` in the same round.

1. **`ROUND-011` (`v0.3` Real Depth, 10–15m Scrolling Map & Bot/Draft Separation Graduation):**
   - **Honest `HEAD` (`sim-core` v5) baseline:** Tier 2+ `10g` 2-piece Forged Bundles, Tier 3+ `1g` Kiln rolls, and `ROUND-010`'s stipend/interest/`+EMBER`/`BREAK!`/`LOCKED` UI copy fixes **already shipped** in Studio v2.1; live `eval-bots` (150ms realistic human cadence) runs `skilled_synergy=100% (20/20)` / `random_drafter=50% (10/20)` (`+50%` Draft-Impact Swap), with Boss still melting in ~6.1s (`141.1s`).
   - **Close the real open `v0.3` gaps:**
     - Preserve or widen `skilled_synergy` vs. `random_drafter` separation (Draft-Impact Swap) on the real 10–15m pacing so intentional drafting decisively outperforms blind picking.
     - Extend the Boss encounter well beyond ~6–7s so telegraphed phases and Chorus timing actually matter.
     - Add distinct **Tier 2+ guardian/synergy escalation** beyond the flat 6-guardian roster.
     - Ship the **10–15 min scrolling bounded map** with smooth camera tracking and clear off-screen Kiln/Boss cues (breaking out of the compressed static `1040×640` box).
     - Fix early L1 XP pause cadence (`L1 XP=8` vs. 10 opening swarmers) so Minute 1 feels kinetic rather than menu-interrupted.
     - Spatially validate `surge_interest` vs. `kiln_tier` strictly inside `game/checks/eval-bots.mjs` (retiring the disproved abstract sweep).
2. **`ROUND-012` (`v0.4` Architectural Rethink — 2-Strike WebGL2 2.5D + Unified Cast/Portraits):**
   - Built ONCE on top of `ROUND-011`'s real scrolling camera & expanded Tier 2+ roster (zero throwaway rework). Because 3 consecutive Canvas 2D Bezier rounds scored **`0/9`** on commercial scroll-stop and hit a `3/3` Hard Floor #4 partial-cast seam, execute a clean **WebGL2 2.5D stylized cel/glaze/lighting shader + unified `$0` baked cast/portrait pipeline** behind `ArenaRenderer` and `PortraitProvider` (offline headless Chrome 158 confirmed `webgl2: true`).
   - Deliver directional Mediterranean sunlight/cast shadows, richer terracotta courtyard & turquoise canal depth, and **whole-cast visual cohesion** across Hero, the full guardian roster, all enemies, kilns, pillars, and card portraits—**zero partial-cast Hard Floor #4 merge** (if `>=2/3` blind judges flag a partial replacement or quota expires mid-cast, hold via `[HOLDING-HF4]` or an off-by-default flag until unified!). **Preserve already-shipped Canvas 2D invariants in WebGL2** (do not treat them as unfixed bugs): seamless 16:9/16:10 apron framing, inner-arena VFX/telegraph clipping, and clear screen-space Boss HP bar clearance.
   - Judge blind against **`project/benchmarks/references/concept_sunglaze_mood.jpg` (observing its caveats in `references/README.md`) + textual `project/benchmarks/COMPETITOR_MAP.md` + general commercial storefront standards** (never local self-A/B alone; note that zero shipped-rival PNGs are checked in and offline cloud VMs cannot fetch external Steam store images).
   - **Window publishing note:** No automated Window/Reel publisher script exists yet; when advancing the Window, publish showcase artifacts via a manual clean-worktree orphan archive branch strictly verifying zero `node_modules`—**never `gh release upload`** (`uploads.github.com` is blocked in cloud VMs).

## 3. Ideas Waiting (Product Lead Arbitration Queue)

Any specialist, judge, or retro drops off-stack ideas here (1–2 lines) rather than derailing today's round. **Product Lead** arbitrates as `ADOPT_NOW` (naming what is displaced/cut), `PARK_FOR_MILESTONE`, or `REJECT` (recorded with reopen trigger in `project/state/DECISIONS.md`).

- **Pending Arbitration:** *(Empty)*
- **Parked (`v0.5`):** Diver / flanking enemy role once Swarmers, Throwers, and Heavies sing on Map 1.
- **Parked (`v0.5`):** Cross-run meta-currency, unlock tree & post-run build breakdown hooked to `SaveEnvelope`.
- **Parked (`v0.5`):** Risk-reward payload trade-offs & negative quirks (*Brotato*-style) once Tier 2+ pool & archetype tags land.
- **Parked (`v0.5`):** Adaptive layered music/ambience stems (exploration → swarm escalation → boss → warm muffled Kiln theme).
- **Parked (`v0.7`):** Curated active run pools as roster passes ~16–20 guardians so permanent unlocks never dilute Gild-Fusing odds.

## 4. Studio Capability Horizon (Prepare 1–2 Versions Ahead)

Steered by Product Lead and built by **Instrument Keeper** right before a milestone needs it—never premature empty factories, never mid-sprint scrambling:

- **Completed (Studio v2.1 Reset → Studio v3.0 3-Layer Separation):**
  - Protocol-invariant `game/checks/verify-replay-vault.mjs` (on-the-fly semantic command replays + `deepStrictEqual` round-trips) + `~2 KB` `game/packages/sim-core/protocol-lock.json` (killing 3-PR multi-MB dual-vault ceremony).
  - Real-input E2E (`keyboard`, `mouse`, mocked `gamepad`), `1280×800`/`1920×1080` overlap/clipping checks, and live `rAF` frame-time p95 `< 50ms` in `game/checks/verify-browser.py`.
  - Unified multi-tier spatial bot matrix (`game/checks/eval-bots.mjs`) covering structural failure canaries + **positive skilled-bot winnability canary** + `random_drafter` Draft-Impact Swap telemetry.
  - Deterministic acoustic DSP telemetry over the live voice-capped mixer + declarative fail-closed scenario capture (zero burned-in judge headers) + Sensitivity & Placebo judge calibration (`game/checks/calibration/`) + opaque `studio-os/harness/stage-blind.py` (*on loan* until `ROUND-015`).
  - Online GitHub Actions CI (`.github/workflows/ci-online.yml` → `game/checks/ci-online.sh`) enforcing genuine **`tsc --noEmit`** and **Node V8 ↔ Playwright WebKit ↔ Playwright Firefox** cross-engine determinism parity, plus `-- game/ ':!game/checks'` in `studio-heartbeat-alarm.yml`.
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
