---
name: studio-blind-evaluation
description: How the studio evaluates whether a build actually got better without the Founder—judge calibration, randomized blind A/B tests, three evidence-diverse independent reviewers, behavioral player bots, and Reverse-Intent Audits.
---

# Studio Blind Evaluation & Calibration

Automated scores can climb while real fun drops. Use these principles so our evaluations catch real flaws and honest improvements without degenerating into self-praise or contrarian nitpicking.

## 1. Calibrate Judges Before Trusting Them
- Maintain paired calibration cases inside `packages/verify/calibration/`:
  - **Sensitivity pair:** A known-good build against a deliberately dulled twin (sleepy opening, flat stat cards, muted hit feedback, muddy telegraphs). If a judge praises the dull twin, fix the judge setup before relying on it.
  - **Placebo pair:** Build A against an identical Build A. Judges must reliably return `"no clear difference"` or `"this is fine"` rather than inventing defects on cue.

## 2. Three Evidence-Diverse Blind Reviewers (No Contrarian Personas)
- Never roleplay a contrarian—contrarians fabricate slick-sounding objections that hurt good designs. Instead, isolate **evidence** across three fresh reviewers who write to `studio/ops/reviews/round-NNN/` **before reading each other**:
  1. **Player-Only Judge (Outside the Repo):** Inspects *only* the running build / captured clips staged in `/tmp/studio-blind-eval/` with zero access to `AGENTS.md`, design docs, or diffs. Evaluates cold clarity, feel, readability, audio punch, and boredom/frustration.
  2. **Intent Judge:** Inspects *only* verbatim `studio/ROOT_ASK.md` + the running build / clips. Spots quiet drift away from the Founder's vision.
  3. **Reference / Market Judge:** Inspects *only* `studio/COMPETITOR_MAP.md` + real shipped reference games + the running build / clips. Holds an honest commercial Steam bar.
- **`"This is fine"`** and **`"no clear difference"`** are complete, respected verdicts.
- Never collapse findings into a single scalar score; keep distinct quality dimensions visible side by side so strong FPS never hides dull combat.

## 3. Randomized Blind A/B Comparisons
- When testing feel, art/motion, audio, or UI changes, capture standardized gameplay clips/runs from `origin/main` and the candidate branch, randomly label them **`Build Alpha`** and **`Build Beta`** (hiding which is newer), and ask judges which plays/reads better—or whether there is **`"no clear difference"`**.

## 4. Behavioral Player Simulation (Not Rigid Matrices)
- Vary simulated players naturally along independent human axes: **quick hands** (sloppy dodging ↔ crisp kiting), **smart drafting** (random picks ↔ disciplined Kiln/Gold timing, Chorus ordering, and Gild-Fuse hunting), and **unlock depth** (fresh Run 1 ↔ experienced meta) across Solo and Co-op.
- Always test structural sanity with:
  - **Idle-Hero Canary:** Strong band + idle Hero must lose (Minute 1 stays alive; dodging matters).
  - **No-Band Canary:** Skilled dodging Hero + no drafted band must lose (building the squad matters).
  - **Draft-Impact Swap:** Careful drafter vs. random drafter must materially diverge (otherwise the draft is decoration).
- Bots catch structural failure; they never prove fun. Always stamp un-playtested milestones **`"not confirmed by people"`**.

## 5. Periodic Reverse-Intent Audit (Anti-Drift Compass)
- Roughly every 5 landed rounds, stage only the running game + recent player-visible changes outside the repo for a fresh auditor with zero docs and ask: *"Without seeing any documents, what does the creator of this game clearly care most about, and what feels neglected or accidental?"*
- Compare the answer against `studio/ROOT_ASK.md`: missing priorities are **lost intent**; unasked-for obsessions are **invented intent**.
