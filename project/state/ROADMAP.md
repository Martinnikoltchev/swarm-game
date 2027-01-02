# Studio Roadmap & Idea Arbitration

> Owned by **Product Lead**. A version graduates when fresh outsiders who didn't set the goal agree its player question is answered as well as an autonomous studio can answer it—not when a feature checklist is ticked. Collapse graduated versions to crisp 1-line summaries as they ship so attention stays on active and upcoming horizons. Keep **one open `Finding` question per round**, and trigger a contrasting architectural rethink after **2 consecutive `"not yet"` verdicts**. Mark un-playtested versions `"not confirmed by people"`; commercial Steam release (`v1.0`) waits for the Founder.

## 1. Release Arc (`v0.0` → `v1.0` Steam)

| Version | Mode | The Player Question (Graduation Bar) | Current Status / Next Guess |
| :--- | :--- | :--- | :--- |
| **`v0.0` [Ops tail open]** | Finding | Can an unattended cloud session build, capture, blindly judge, land via `studio-os/scripts/land.sh`, and report cleanly? | Cloud schedule active across `ROUND-001`–`ROUND-010` + Studio v2.1/v3.0 CI/merge/3-layer upgrades landed; awaiting Founder receipt of first post-v3.0 unattended GitHub Release + Gmail Draft (Gmail `send*` is hard-blocked under `AGY_UNATTENDED=1`; §5). |
| **`v0.1` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Making | Can we deterministically run, replay, film, and inspect any session from commit one? | Shipped pure `sim-core`, `math-det`, `game/apps/web`, trusted `studio-os/scripts/check.sh`, and deterministic Reel capture (`PR #1/#2`). |
| **`v0.2` [Graduated `2027-01-01` — *"not confirmed by people"*]** | Finding | Is leading a band and waiting for the Charging Chorus Light genuinely exciting in plain shapes + rough audio—beating the same game without it? | Answered visually (`2–0` blind A/B `chorus` > `flat_cooldown`); shipped Hero Cracks, 3 enemy roles, 2 bands, shatter/reform, and structural failure canaries (`PR #6/#7`; audio/motion `"unjudged"`). |
| **`v0.3` [Mechanically graduated `ROUND-011` — *"not confirmed by people"*]** | Finding | Does building the band create real tactical decisions and make runs compellingly replayable? | Shipped `sim-core` v6 (`d9ea4b9d`): `2200×1400` scrolling sunlit citadel (4 kilns, 4 pillars, clamped camera, off-screen `KILN`/`WARDEN` chevrons), `300s` pre-Boss arc + armored 3-phase `Kiln-Warden` (`580` HP, `0.75×`/`1.35×`, break summons/volleys), 12-guardian T1/T2/T3 roster w/ distinct 5-card offers & glaze VFX, `L1 XP=22`, `rerolls` FocusNav fix, `backdrop-filter` removal (`66.7→16.7ms` overlay rAF). `eval-bots` (`20` seeds): `skilled_synergy=40%` (`60%` Boss%, `324.2s` med) vs `random_drafter=0%` (`84.5s` med, Draft-Impact Swap `+40% / +239.7s / +779.8 kills / +2.3 fuses`), `no_band_kiter=0% (41.3s)`, `afk_idle=0% (11.4s)`. 40-seed economy A/B kept **`surge_interest`**. Blind judges: **`0/3` HF4**, visual bar `"not yet"` -> handing directly to `v0.4` WebGL2 (`ROUND-012`). |
| **`v0.4` [Open — `ROUND-013` landed, `ROUND-014` finishing polish]** | Finding | Would a skeptical player stop scrolling for ten real-engine seconds of this game? | **`ROUND-013` fused `PR #30` (`a825848`) + `atlas_decor.webp` + WebGL2-bake/Skia-2D 60 FPS hybrid (`1.22 MiB`, `rAF med=16.7ms p95=33.3ms`, `proto 6` untouched, *"not confirmed by people"*):** Unlabelled A/B **`beta` (`r013_wave1`) decisively beat `r012_origin_main`**; **`HF4 1/3 FLAG`** (`Player-Only=PASS`, `Intent=PASS`, `Ref/Market=FLAG`); **`scroll-stop` rose to `1 yes / 1 this is fine / 1 not yet`**. Next (`ROUND-014`): remove flat octagonal kiln pads, bevel Boss teal ring, fix `d-reform` plume overlap, upgrade `drop_gold`/tether/chrome craft, and capture peak combat/Boss-attack spectacle. |
| **`v0.5`** | Making | Does a complete solo Map 1 hold up start-to-finish with distinct builds, real difficulty, and zero rough seams? | Unified WebGL2 2.5D sunlit citadel, Hearthstone-caliber portraits, priority-mixed adaptive ceramic soundscape, 2–3 line-redefining Heroes, ~12–15 starter guardians, 10–12m Map 1 arc, late/crisis meta-upgrades (`SaveEnvelope`), difficulty tiers, Steam Deck UI. |
| **`v0.6`** | Making | Does 2–4P online co-op feel snappy, readable, and worth another run with friends? | Unified WebSocket lockstep netcode over `players: PlayerState[]`, shared Level-Up & Kiln pauses, slow-friend spectator countdown, Strike-to-Revive, 5-tier friend dimming, newest-player upgrade parity. |
| **`v0.7`** | Making | Does the multi-map demo slice deliver genuine build variety and clear cold-launch onboarding? | Maps 2–3 with unique devices & bosses, ~20–25 guardians via curated active pools, 4–5 Heroes, interactive 30s onboarding, Steam Deck performance pass. |
| **`v0.8`** | Making | Is there full commercial depth across maps, bosses, and Steam packaging with nothing dragging? | Map 4, full boss roster, Electron + Steamworks integration, localization readiness, balance sweeps, `game/content/ASSETS.md` license & AI-disclosure audit. |
| **`v0.9`** | Finishing | **Nothing new goes in.** If ten strangers bought this cold on Steam, who would bounce and why? | Cold-launch full-run critiques, long-horizon Reel comparisons, eliminating every worst remaining friction point. |
| **`v1.0`** | Release | Ready for Founder signoff and commercial Steam launch? | Founder reviews Window/release notes and presses the store button (mobile evaluated only after Steam traction). |

## 2. Active Milestone Cut & Priority Stack (`ROUND-014+` — Strictly ONE Open `Finding` Question Per Round)

> **Active Milestone Cut (`v0.4` Finding Graduation):** `ROUND-013` shipped the hybrid WebGL2-bake/Skia-2D 60 FPS engine (`rAF med=16.7ms p95=33.3ms`, `1.22 MiB`, `proto 6` untouched), winning unlabelled A/B over `PR #30` (`HF4 1/3`, `scroll-stop: 1 yes / 1 this is fine / 1 not yet`). Now knock out **`ROUND-014`'s crisp unanimous polish seams** to push `v0.4` across commercial scroll-stop graduation before `v0.5` Map 1 `Making`.
> **#1 Gap Blocking Graduation Right Now *(refresh from live game/judges every round)*:** All 3 `ROUND-013` blind judges (`2537bd14b72e`) praised the sunlit terracotta/turquoise palette, Boss archway vista, ceramic Hero/guardians, and painted VFX, yet converged on: (1) **flat untextured octagonal tan kiln base pads** (`3/3` — replace with soft shadow ground-blending like `PR #30`!), (2) **smooth flat teal Boss court ring, warm-tinted static props & quieter/sparse mid-wave + idle Boss staging** (plus stippled `drop_gold` coin, thin 1px white tether beams, and cyan `d-reform` ring overlapping Hero helmet plume in `06_boss_fight.png`), and (3) **tactile ceramic/bronze UI chrome & plain-language onboarding** (replace HTML-like flat blue modal buttons/dashed wireframe slots, clarify `CHORUS 0/2`, pillars, `[+]`/`[g]`, `Strike/Auto`, unpriced `→ Shelf`, `Flash-Kiln`, and `X / X` pad hints).

Work closing the Active Milestone Cut proceeds with zero extra arbitration; drop off-stack discoveries into Section 3 (`Pending Arbitration`) so they get reprioritized at the next ~5-round retro or graduation without derailing open builds.

1. **`ROUND-014` (`v0.4` Unanimous Blind Polish & Peak-Spectacle Proof — Closing `v0.4`):**
   - **Ground blending & boss ring craft:** Remove the hard-edged flat octagonal tan kiln pads (`COURTYARD_BAKE_FRAG` lines 298–313) in favor of soft stone-matched shadow/soot grounding; give the Boss court's smooth teal circle beveled mosaic tile joints & coping depth matching the recessed canals; warm-tint the pale-grey braziers slightly to harmonize with terracotta.
   - **Boss staging, HUD clarity & secondary VFX:** Offset/relocate the shattered guardian `d-reform` ring so it never overlaps the Hero's plume (`06_boss_fight.png`), smooth/re-bake the stippled `drop_gold` coin sheen, add subtle braided luminous glow to white Chorus tethers, and adjust `capture-reel.py`? (wait: keep `game/checks/` firewalled — only in a standalone protected PR if capturing a later Boss-attack / Gild-Fused frame!).
   - **Tactile UI chrome & copy polish:** Restyle flat blue modal buttons (`Buy 6g`, `Slot → Lion`) and dashed wireframe bench slots into warmer beveled ceramic/bronze PC game chrome matching the painted portraits; tighten empty cream card space; simplify early L2/Tier 1 jargon (`CHORUS` tooltip/label, unpriced `→ Shelf`, `Flash-Kiln` combos, `X/X` duplicate glyph).
   - **Window publishing note:** No automated Window/Reel publisher script exists yet; when advancing the Window, publish showcase artifacts via a manual clean-worktree orphan archive branch strictly verifying zero `node_modules`—**never `gh release upload`** (`uploads.github.com` is blocked in cloud VMs).
   - **Retro reminder:** Remember `ROUND-015` is the ~5-round studio retro settling `stage-blind.py` (*on loan* since `ROUND-010`) and archiving older `LOG.md` rows if approaching 15–20 rounds. Also reconcile `build_atlases.py` with `patch_r012_polish.py` / Wave 11 packing helpers if future full atlas rebuilds run.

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
