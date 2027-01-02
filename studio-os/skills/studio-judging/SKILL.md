---
name: studio-judging
description: Single home for sealed blind staging, Two-Pass Q-Floor/N-Spike judging, decoupled HF4a/HF4b, 5-layer self-calibrating sensory probes, contract-driven verification, and unbiased --ratchet rulings; blind judges never read this file.
---

# Studio Judging & Self-Expanding Verification

Checks prove breakage. Blind viewing and interactive probes suggest quality. Only real humans confirm fun—stamp un-playtested milestones **`"not confirmed by people"`**.

## 1. Sealed Staging, Both-Orders & Cross-Fitting
- **Stage via `studio-os/harness/stage-blind.py`:** Fail-closed on missing `PIL` and unshared filenames (`--allow-unshared` opt-in); writes opaque copies to `/tmp/studio-blind-eval/<hex>/` with randomized `alpha`/`beta` flips, supporting images plus magic-byte-verified `.mp4` (`clip_01.mp4`) and `.wav` (`audio_01.wav`). Never burn feature/version headers into media.
- **Receipts & Order-Flip Protection:** Pass `--dispatch` (`--head-sha`, `--seed-set dev|holdout`) for immutable lens templates + `/tmp/studio-eval-receipts/receipts.jsonl`. Pass **`--both-orders`** on high-stakes A/B and differential `HF4b` checks to catch order-flip noise.
- **Cross-Fitted Acceptance:** Tune on `dev` seeds; accept graduations and major balance/visual cuts on unseen `holdout` seeds (`--seed-set holdout` / `--holdout-seeds`).
- **Three Evidence-Diverse Lenses (No Contrarians):** (1) **Player-Only** (sealed media + sanitized telemetry EKG), (2) **Intent** (verbatim `project/ROOT_ASK.md` + media), (3) **Reference / Market** (`COMPETITOR_MAP.md` + `ANTI_SLOP.md` + `references/` + storefront standards + media—never self-A/B alone). Small changes use 1 judge; major cuts/graduations use all 3 independently. `"This is fine"` and `"no clear difference"` are complete verdicts; never collapse to one scalar.

## 2. Two-Pass Judging (`Q-Floor` / `N-Spike`) & Decoupled `HF4`
Judges list raw observations first (**Observation-First**), then separate floors from hooks:
- **Pass 1 — `Q-Floor` + Decoupled `HF4`:**
  - **`HF4a` (Mechanical Cohort Parity):** Automated `game/checks/` gate verifying every active catalog entity/item/enemy exists in runtime asset manifests with uniform format.
  - **`HF4b` (Differential Surface-Scoped Critique):**
    - `BLOCKER_REGRESSION` — contrastive regression vs. `origin/main` in both orders (`--both-orders`); blocks merge ONLY when render/UI/asset paths changed (`>=2/3` on 3-judge panels).
    - `COHESION_SEAM` — pre-existing/cross-asset debt; opens a GitHub Issue and blocks Window/graduation, never unrelated gameplay PRs.
    - `POLISH_NOTE` — advisory refinement routed to a GitHub Issue.
- **Pass 2 — `N-Spike` (Commercial Hook vs. `ANTI_SLOP.md`):** Name the concrete **5-second scroll-stop hook** (or `NONE`), call out cliché pull, and critique pacing telemetry EKG (dead content, pick entropy, build divergence).

## 3. Five Experience Layers & Self-Calibrating Sensory Probes
Invest verification effort only in the weakest of `ROADMAP.md` §3's **5 Player Experience Layers** (Stability/Contracts, Still Craft, Motion & Audio Juice, Interactive Play & Pacing, Commercial Hook):
- **Contract-Driven Verification ($O(1)$ Scaling):** Read live entity/item/map/screen rosters from `getGameContract()` instead of hardcoded verifier lists.
- **Multi-Modality & Interactive Sensors (`game/checks/README.md`):** 20 Hz strike burst strip + Chrome `.mp4` macro flow (1 fps in `view_file`), live Chrome `OfflineAudioContext` + falsifiable pre-limiter DSP, SwiftShader stall guards decoupled from target PC GPU craft, contract-driven multi-archetype + exploit-canary bots (`--judge-summary` Pacing EKG; idle/no-progression/exploit must lose, skilled clears primary objective at a healthy floor), and a **cold-eyes interactive browser playtester** driving real UI/inputs with zero test-hook steering.
- **Self-Calibrating Sensory Probes:** Run Sensitivity, Placebo, and `VoirDire` jitter calibration (`--mode sensitivity|placebo|jitter --modality still|burst|mp4|audio`) through `stage-blind.py`. A modality graduates from `"unjudged"` ONLY when blind judges pass sensitivity AND return `"no clear difference"` on placebo and jitter.
- **Class-Before-Instance:** On escaped defects, upgrade one general sensor, index OS/judge ground truth in `project/benchmarks/meta_cases/cases.json`, and prune redundant checks.

## 4. Two-Speed Verification, Write Firewall & `--ratchet` Rulings
- **Protocol-Invariant Verification:** On-the-fly semantic replays + co-located `protocol-lock.json` inside `game/` (upfront `protocol_shift: expected` required in brief/Issue when `protocolHash` shifts).
- **Local (`check.sh`) & Online (`ci-online.yml`) Gates:** Local runs Hard Floors, `check-layer-hygiene.mjs`, and `game/checks/check-game.sh`; online runs the policy gate, `self-test-os.mjs`, and `game/checks/ci-online.sh` (strict typecheck + cross-browser parity). `land.sh` refuses merge until candidate `ci-online.yml` is green.
- **Write Firewall:** Protected paths (`studio-os/**` incl. `PLATFORM.md`, `project/benchmarks/**`, `project/project.json`, `game/checks/**`, `AGENTS.md`, `.agents/**`, `.github/**`, `.gitignore`) never mix with `game/` edits (`--no-renames`). Protected PRs must pass candidate `check.sh`, `self-test-os.mjs`, and `game/checks/self-test.mjs`.
- **Unbiased Tripped-Check Ruling (`--ratchet`):** Never loosen checks in a game PR. Stage raw evidence via `python3 studio-os/harness/stage-blind.py --ratchet --tripped <ids> --sha <hex> --feat <brief_or_issue> --main-out <file> --cand-out <file>` (strict bare-ID/hex validation, zero builder prose) for a fresh blind `product-lead` ruling (`KEEP_CHECK`, `REVISE_CHECK`, `RETIRE_CHECK`; fail-closed on ambiguity), recorded in `rounds.jsonl` `ratchet_rulings[]`. If a check also fails on `origin/main`, fix the instrument standalone without loosening bars.
