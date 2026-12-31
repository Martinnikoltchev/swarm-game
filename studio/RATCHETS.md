# Quality Governance, Calibration & Leak-Proof Ratchets

> Checks prove something is broken; they cannot prove a game is fun. Never collapse quality into one scalar score, never invent pre-play numeric blocking laws, and stamp every milestone without real human playtesting as **`"not confirmed by people"`**.

---

## 1. How We Judge Quality Without the Founder

### Calibrate Judges First
Before trusting any AI judge or simulation report, test the judges on **known pairs**:
- **Sensitivity pair:** A known-good build vs. a deliberately dull twin (harmless opening, flat stat cards, muted hit feedback, washed-out telegraphs). If a judge praises the dull copy, fix the judge before using it.
- **Placebo pair:** Build A vs. identical Build A. Judges must be able to return **`"no clear difference"`** and **`"this is fine"`** without inventing complaints.

### Three Evidence-Diverse Blind Reviewers (No Contrarian Personas)
After a round builds, three fresh reviewers inspect **different evidence slices** and write their reports to `studio/ops/reviews/round-NNN/` **before reading each other**:
1. **Player-Only Judge (Outside the Repo):** Staged in `/tmp/studio-blind-eval/` with zero access to `AGENTS.md`, design docs, or code diffs—sees *only* the running build / gameplay clips. Asks: *is this clear, punchy, and fun cold?*
2. **Intent Judge:** Sees *only* verbatim `studio/ROOT_ASK.md` + the running build / clips. Catches slow drift away from the Founder's vision.
3. **Reference / Market Judge:** Sees *only* `studio/COMPETITOR_MAP.md` + shipped rivals (*League Swarm*, *AutoBeast Survivors*, *Blood of Rome*, *Centuria Arena*, *Brotato*, *The Spell Brigade*, *Hearthstone* impact/portraits) + the running build / clips. Enforces the real commercial bar.

For feel, audio, readability, and UX changes, compare `origin/main` vs. candidate **blind** as randomized `Build Alpha` vs. `Build Beta`, explicitly allowing `"no clear difference"`.

### Simulating Players Like People
Vary bot behavior dynamically along independent axes—**quick hands** (sloppy dodging ↔ sharp kiting), **smart drafting** (random picks ↔ disciplined Kiln/Gold timing, Chorus Order, and Gild-Fuse chasing), and **unlock depth** (fresh Run 1 ↔ experienced meta)—across Solo and 2P–4P co-op. Always run two structural canaries:
- **Idle / Stand-Still Canary:** A hero who stands still (even with a strong band) MUST lose early—proving Minute 1 is alive and dodging matters.
- **No-Band Canary:** A sharp-dodging hero who never drafts MUST lose—proving squad-building and merging matter.
- **Draft-Impact Swap:** Swap a careful drafter for a random drafter; if outcomes barely move, the draft is decoration.

---

## 2. Quality Dimensions & Graduation Lifecycle

We track every way we can lose a player—**at the first 10-second clip, in the first 3 minutes, at the end of a run, on the 10th run, and with friends**—spanning determinism/netcode, frame-time & 4P VFX overdraw, cross-cutting completeness across art/audio/UI/controls, alive opening & Surge difficulty curves, daylight telegraph readability, economy/interest/merge health, Chorus Strike order diversity, co-op parity, onboarding clarity, and meta-progression momentum.

- **Four Never-Overridable Hard Floors (Block from Day 1 — Never Eligible for Override):**
  1. **Crashes & Soft-Locks** (unhandled errors, stalled spawners, room freezes).
  2. **Lost Saves** (failed forward schema migrations or dropped progression).
  3. **Player Desyncs** (cross-engine determinism mismatch or lockstep divergence).
  4. **Half-Finished Player-Visible Replacements** (missing textures, fallback primitives, unwired audio/copy/controls, or partial art migrations).
  *(Plus the **Regression Replay Vault**: every reproduced sim defect stays frozen as a deterministic replay test.)*
- **Everything Else Starts as a Diagnostic:** Informs judgment without blocking early iteration. A diagnostic graduates to a blocking ratchet in `studio/ratchets.json` only after catching planted regressions and aligning with creative judgment, carrying `why_it_exists` (in player terms), `what_makes_it_obsolete`, and **holdout seeds** unseen by builders.

---

## 3. Leak-Proof Blind Ratchet-Review Protocol

**Product Lead** is the sole authority over `studio/RATCHETS.md` and `studio/ratchets.json`. Implementing engineers can NEVER edit ratchets, bots, or `packages/verify/**`.

1. **Upfront Declaration:** Before coding starts, Product Lead declares in `studio/features/FEAT-NNN.md` which existing ratchets the feature is meant to shift.
2. **Zero-Prose, Zero-Metric Escalation:** If an unexpected ratchet trips, the implementing engineer submits **ONLY** a schema-validated 3-field stub (`studio/ops/ratchet_review_request.schema.json`, `additionalProperties: false`):
   ```json
   {
     "feature_id": "FEAT-001",
     "tripped_ratchet_ids": ["combat.idle_canary_survival_cap"],
     "commit_sha": "abcdef1"
   }
   ```
   The **automated QA harness** attaches raw run + holdout numbers and **strips branch commit messages and new comments** so zero biasing prose can leak through.
3. **Fresh Unbiased Product Ruling:** A fresh Product Lead agent (zero access to the implementer's thread) rules strictly from `FEAT-NNN.md` + raw test output: `KEEP_RATCHET`, `REVISE_RATCHET` (landed in Product Lead's own reviewed commit citing why the old check is obsolete, logged to `studio/ops/ratchet_overrides.jsonl`), or `RETIRE_RATCHET`. **Fail-closed default:** on silence or ambiguity, the ratchet stands.
4. **Suspected Broken Checks (Mechanical Baseline Reproduction):** If a check appears broken, run it mechanically against **`origin/main`** (without the feature). Fails on `origin/main` → confirmed harness bug (QA fixes without loosening any threshold); passes on `origin/main` → genuine ratchet trip.
5. **Periodic Audits (Every ~5 Rounds):**
   - **Override Drift Audit:** Fresh eyes inspect `studio/ops/ratchet_overrides.jsonl` + `git log -p studio/ratchets.json` together to catch slow loosening of the same quality bar.
   - **Reverse-Intent Audit:** A fresh agent *outside the repo* sees only the running game + recent visible changes and infers what the creator cares about—surfacing both **lost intent** and **invented intent**.

---

## 4. Scaling Testing & Studio Sensors Without Bloat

As the game grows from a bare sim into 4 maps, 25+ guardians, audio, and 4P co-op, verification must scale *coverage* without slowing every round or accumulating brittle one-off checks:

- **Two-Speed Verification Cadence:**
  - *Per-Round Fast Gate (minutes):* The 4 Hard Floors, fast headless deterministic Replay Vault, targeted tests for touched systems, and quick visual/clip checks for player-visible changes.
  - *Major-Milestone Deep Suite (version graduations / ~every 5 rounds):* Full cross-engine browser replays (Node + Chromium/WebKit/Gecko), wide behavioral bot sweeps across maps and co-op counts, full-roster visual cohesion contact sheet, 4P overdraw/perf benchmarks, and the 3-judge + Reverse-Intent + Override-Drift audits.
- **Class-Before-Instance Rule:** When a bug or blind spot slips past us, save the compact regression replay—then ask: *"What general blindness allowed this entire class of failure?"* Prefer upgrading a **general sensor** (e.g., universal stuck-entity detection, telegraph contrast measurement, audio clipping/silence detection, content-schema completeness) over piling up narrow one-unit assertions.
- **Look-Ahead, Pull-Based Capability Scaling:** Steered via `studio/ROADMAP.md`'s *Studio Capability Horizon*, prepare heavier sensors **1–2 versions ahead** of when an upcoming milestone needs them (clip/SFX capture ahead of `v0.2`; contrast & 4-squad overdraw checks ahead of `v0.4`; multi-client jitter/reconnect & relay-bandwidth measurement ahead of `v0.6`)—never building premature empty factories, and retiring any check that stops catching real defects.
