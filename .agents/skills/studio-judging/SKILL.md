---
name: studio-judging
description: Single home for directors, Product Lead, and Instrument Keeper to arrange independent game evaluation, verification cadence, and check governance; blind judges themselves do not read this file.
---

# Studio Judging & Leak-Proof Ratchet Governance

Checks prove something is broken. Playing and viewing suggest quality. Only real humans can eventually confirm fun—so always stamp un-playtested milestones **`"not confirmed by people"`**.

## 1. True Blindness, Verified Senses & Evidence-Diverse Judges
- **Verify what agents can actually sense:** Check `studio/TECH_DEFAULTS.md` for what models can truly see, hear, and play in this environment. Mark anything unsensed honestly as **`"unjudged"`** instead of guessing.
- **Keep judges blind for real:** Stage evidence outside the repository (`/tmp/studio-blind-eval/`). Start every blind judge by asking what it already knows about this game; if it knows internal details, start it differently or flag non-blind beside its verdict. Never tell judges which build is newer or how we test them.
- **Three evidence-diverse blind lenses (zero contrarian personas):**
  1. **Player-Only:** Sees ONLY the running build / clips staged outside the repo.
  2. **Intent:** Sees ONLY verbatim `studio/ROOT_ASK.md` + the running build / clips.
  3. **Reference / Market:** Sees ONLY `studio/COMPETITOR_MAP.md` + shipped genre rivals + the running build / clips.
- Judges write independently **before** reading each other. Use randomized **`Build Alpha` vs. `Build Beta`** labels for A/B comparisons. Small changes need 1 judge; major changes and version graduations use all 3. **`"This is fine"`** and **`"no clear difference"`** are complete, respected verdicts. Never collapse distinct dimensions into one scalar score.

## 2. Calibration & Behavioral Simulation
- **Calibrate judges periodically** inside `packages/verify/calibration/`:
  - *Sensitivity pair:* Known-good build vs. deliberately dulled twin (sleepy opening, flat upgrades, muted feedback, muddy telegraphs). If a judge praises the dull twin, fix the judge setup first.
  - *Placebo pair:* Identical build vs. itself—judges must return `"no clear difference"` / `"this is fine"` without inventing faults.
- **Simulate varied players, not fun:** Vary bots across independent axes—sloppy vs. sharp movement, careless vs. disciplined build decisions, Run 1 vs. progressed unlocks, Solo vs. Co-op—and run the structural failure canaries and choice-impact checks defined in `studio/GAME_DESIGN.md`.

## 3. Two-Speed Scalable Verification & Class-Before-Instance
- **Per-Round Fast Gate (minutes):** Four Hard Floors, fast deterministic Replay Vault, touched-system tests, and quick clip inspection for player-visible changes.
- **Milestone Deep Suite (version graduations / ~every 5 rounds):** Cross-engine browser replays (V8 + Chromium/WebKit/Gecko), wide behavioral bot sweeps, full-roster visual cohesion sheet, peak-crowd performance/overdraw benchmarks, Reverse-Intent Audit, and Override-Drift Audit.
- **Class-Before-Instance:** Freeze every reproduced sim defect as a compact regression replay, then ask what general blindness allowed that class of failure. Upgrade one general sensor rather than piling up narrow one-unit assertions, and retire checks that stop catching real defects.

## 4. Hard Floors, Earned Ratchets & Leak-Proof Blind Firewall
- **Four Never-Overridable Hard Floors** (block from day 1, never overridable): zero crashes/soft-locks, zero lost saves/migrations, zero determinism/sync divergence, and zero half-migrated player surfaces (multi-round replacements stay unreachable until the set is whole).
- **Earned Ratchets:** Everything else starts advisory and graduates into `studio/ratchets.json` only after catching a planted fault and aligning with blind creative judgment—always recording `why_it_exists` (in player terms), `what_makes_it_obsolete`, and **holdout seeds unseen by builders**.
- **Strict Separation of Authority:**
  - **Product Lead** is sole authority over `studio/ratchets.json` and commits the brief `studio/features/FEAT-NNN.md` (with upfront expected check shifts) *before* implementation begins.
  - **Instrument Keeper** builds and maintains bots, capture, `scripts/check.sh`, and `packages/verify/**`, never building the feature being judged and never loosening a threshold.
  - **Craft Specialists** NEVER edit `studio/features/**`, `studio/ratchets.json`, bots, `scripts/check.sh`, `scripts/land.sh`, or `packages/verify/**`.
- **Unexpected Check Trip (Zero-Prose, Zero-Metric Firewall):**
  - If an unexpected check trips, the builder emits **ONLY** the 3-field JSON stub validated against `studio/ops/ratchet_review_request.schema.json` (`{ "feature_id", "tripped_ratchet_ids", "commit_sha" }` — zero prose, zero metrics).
  - **Instrument Keeper** attaches `FEAT-NNN.md` strictly from Product Lead's pre-implementation commit, runs `origin/main` vs. `commit_sha`, attaches raw machine-generated + holdout results, and **strips branch commit messages and new code comments** so zero biasing framing leaks.
  - A **fresh Product Lead** (unexposed to the builder's thread) rules strictly from `FEAT-NNN.md` + raw results: `KEEP_RATCHET`, `REVISE_RATCHET` (landed alone on `main` first and logged to `studio/ops/ratchet_overrides.jsonl`), or `RETIRE_RATCHET`. **Fail-closed default:** on silence or ambiguity, the check stands.
- **Suspected Broken Instrument:** Run the exact check mechanically against **`origin/main`** without the feature. Fails on `origin/main` too → Instrument Keeper repairs the instrument without loosening thresholds; passes on `origin/main` → genuine regression or 3-field stub above.
- **Mechanical Gate (`scripts/land.sh`):** Mechanically rejects any branch modifying both protected gate/instrument paths and game code, and executes `origin/main`'s `scripts/check.sh` against the candidate branch (`check.sh <candidate> <base>`). Bypass `scripts/land.sh` ONLY to repair a broken check on `main`, and log why in `studio/LOG.md`.
