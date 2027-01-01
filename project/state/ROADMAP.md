# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Collapse graduated versions to crisp 1-line summaries as they ship so attention stays on active and upcoming horizons. Keep **one open `Finding` question per round**, and trigger a contrasting architectural rethink after **2 consecutive `"not yet"` verdicts**. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Status / Next Guess |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `studio-os/scripts/land.sh`, and report cleanly? | Core proofs done (`ROUND-000`–`ROUND-003`) + Studio v2.1 CI/merge upgrade landed; only first live scheduled-run `AGY_UNATTENDED` email + Founder receipt remain (§5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Shipped pure `sim-core`, `math-det`, `game/apps/web`, trusted `studio-os/scripts/check.sh`, and deterministic Reel capture (`PR #1/#2`). |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); shipped Hero Cracks, 3 enemy roles, 2 bands, shatter/reform, and structural failure canaries (`PR #6/#7`; audio/motion `"unjudged"`). |
| **`v0.3` [Open — Isolated for `ROUND-012`]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Core draft loop landed (Level-Up live preview, Hot Kiln rolling, Gild-Fusing, Lock/Sell, 3-slot Sideboard, Shards, `Resonant Stone Pillars`, `Kiln-Warden`, P0 engine/UX fixes). Stays open pending **Tier 2+ cost/rarity/synergy escalation**, **10–15 min scrolling map pacing**, real spatial re-validation of `surge_interest`, and positive skilled-bot boss kills + pivoting in `game/checks/eval-bots.mjs`. |
| **`v0.4` [Open — 2-Strike Rethink in `ROUND-011`]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **2-Strike Rule Triggered:** 3 consecutive Canvas 2D passes (`ROUND-007..009`) won local A/B (`3–0` × 3) yet scored **`0/9` commercial scroll-stop** and hit a `3/3` Hard Floor #4 partial-cast seam. Pivoting in `ROUND-011` to a clean **WebGL2 2.5D stylized shader + unified baked `$0` cast/portrait pipeline spike** behind `ArenaRenderer`/`PortraitProvider`, judged blind against `concept_sunglaze_mood.jpg` + shipped rivals. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Unified WebGL2 2.5D sunlit citadel, Hearthstone-caliber portraits, priority-mixed adaptive ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, late/crisis meta-upgrades (`SaveEnvelope`), difficulty tiers, Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode over `players: PlayerState[]`, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, interactive 30s onboarding, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, localization readiness, balance sweeps, `game/content/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Milestone Cut & Priority Stack (`ROUND-011+` — Strictly ONE Open `Finding` Question Per Round)

> **Active Milestone Cut (`v0.4` → `v0.3` Finding Graduation):** Prove SUNGLAZE stops a skeptical player scrolling in 10 real-engine seconds (`v0.4`) and delivers deep, replayable drafting & 10–15 min map pacing (`v0.3`) before scaling into full Map 1 `Making` (`v0.5`). Everything beyond proving look + core depth waits in §3.
> **#1 Gap Blocking Graduation Right Now *(refresh from live game/judges every round)*:** `v0.4` scored `0/9` commercial scroll-stop and hit a `3/3` Hard Floor #4 partial-cast seam under procedural Canvas 2D; needs a unified WebGL2 2.5D shader + cohesive cast/portrait pipeline judged blind against `concept_sunglaze_mood.jpg` + shipped rivals.

Work closing the Active Milestone Cut proceeds with zero extra arbitration; drop off-stack discoveries into Section 3 (`Pending Arbitration`) so they get reprioritized at the next ~5-round retro or graduation without derailing open builds. Never tangle `v0.4` and `v0.3` in the same round.

1. **`ROUND-011` (`v0.4` Architectural Rethink — 2-Strike Rule Triggered!):**
   - Because 3 consecutive Canvas 2D Bezier rounds scored **`0/9`** on commercial scroll-stop and hit a `3/3` Hard Floor #4 partial-cast seam, execute a clean **WebGL2 2.5D stylized cel/glaze/lighting shader + unified cast/portrait pipeline spike** behind `ArenaRenderer` and `PortraitProvider` (offline headless Chrome 158 confirmed `webgl2: true`).
   - Deliver directional Mediterranean sunlight/cast shadows, richer terracotta courtyard & turquoise canal depth, clean 16:9/16:10 framing (zero side shutters or wall-clipped VFX/telegraphs), readable Boss HP layout, and **whole-cast visual cohesion** across Hero, all 6 guardians, all enemies, kilns, pillars, and card portraits—**zero partial-cast Hard Floor #4 merge** (if `>=2/3` blind judges flag a partial replacement, hold on branch or behind a flag until unified!).
   - Judge blind against **`project/benchmarks/references/concept_sunglaze_mood.jpg` + shipped genre rivals** (never local self-A/B alone!). When advancing the Window, publish showcase artifacts via GitHub Actions or a clean-worktree orphan archive (`zero node_modules`)—**never `gh release upload`** (`uploads.github.com` is blocked in cloud VMs).
2. **`ROUND-012` (`v0.3` Real Depth & Balance Graduation):**
   - Deliver genuine **Tier 2+ cost/rarity/synergy escalation** (expanding beyond flat `6g` Tier 1 pools), **10–15 min scrolling bounded map pacing** (breaking out of the tiny 2.25-min static box with smooth camera + off-screen Kiln/threat cues), and clean non-overloaded Kiln/draft UX (fixing remaining copy/terminology friction and early menu-pause cadence).
   - Re-validate `surge_interest` economy strictly in full spatial `game/checks/eval-bots.mjs` (retiring the disproved abstract tautology), proving **positive skilled-bot boss kills**, **meaningful build pivoting**, healthy combat-vs-pause ratio, and sharp novice-vs-skilled separation.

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
  - Real-input E2E (`keyboard`, `mouse`, mocked `gamepad`), `1280×800`/`1920×1080` overlap/clipping checks, and live `rAF` frame-time p95/p99 in `game/checks/verify-browser.py`.
  - Unified multi-tier spatial bot matrix (`game/checks/eval-bots.mjs`) covering structural failure canaries + **positive skilled-bot winnability canary** + pacing/entropy telemetry.
  - Deterministic acoustic DSP telemetry over the live voice-capped mixer + declarative fail-closed scenario capture (zero burned-in judge headers) + Sensitivity & Placebo judge calibration (`game/checks/calibration/`) + opaque `studio-os/harness/stage-blind.py` (*on loan* until `ROUND-015`).
  - Online GitHub Actions CI (`.github/workflows/ci-online.yml` → `game/checks/ci-online.sh`) enforcing genuine **`tsc --noEmit`** and **Node V8 ↔ Playwright WebKit ↔ Playwright Firefox** cross-engine determinism parity, plus `-- game/ ':!game/checks'` in `studio-heartbeat-alarm.yml`.
- **Before `v0.4` graduation:** Add a clean Window/Reel artifact publisher (GitHub Actions artifact or clean-worktree orphan archive with strict zero-`node_modules` check, respecting the `uploads.github.com` block), automated daylight telegraph contrast / colorblind legibility checks, and checked-in rival/mood reference calibration frames.
- **Before `v0.5`:** 10–15 min scrolling Map 1 soak telemetry in `game/checks/eval-bots.mjs` (combat-vs-pause ratio, 500–1,000 enemy frame-budget stress, save-schema migration fuzzing).
- **Before `v0.6`:** Multi-client WebSocket lockstep soak harness (packet jitter, mid-run reconnect snapshots, shared-pause sync, 4P VFX overdraw budget, relay bandwidth model).

## 5. Only the Founder Can Do

Ask early enough for lead times; **nothing else stops or waits for these.**

| Needed For | What Only the Founder Can Do | Status |
| :--- | :--- | :--- |
| Now (`v0.0`) | Confirm the `ROUND-000` boot email, silence-alarm test email, and first live unattended scheduled-run email arrived after activating the Cloud Automation schedule. | Test emails sent (`ROUND-000`); awaiting cloud schedule activation |
| Optional Infra Boost (`v0.4–v0.8`) | If desired later: allowlist `registry.npmjs.org` / asset tooling in VM, or switch repo visibility / GitHub Pro if hard GitHub-side required branch checks are ever wanted (not blocking today thanks to `.github/workflows/ci-online.yml` + WebGL2). | Optional — studio proceeds smoothly at `$0` |
| Online Co-op (`v0.6+`) | Approve any paid relay hosting if traffic outgrows `$0` free tiers (otherwise stay strictly `$0`). | Not yet needed |
| Store Page (once `v0.4–v0.5` look is proven) | Finalize commercial title; set up Steamworks partner account, ID/bank/tax (~30-day review + 21-day store wait), fee, and attest to commercial licenses & Steam AI disclosure from `game/content/ASSETS.md`. | Not yet needed |
| Commercial Release (`v1.0`) | Press the public Steam release button. | Not yet needed |
