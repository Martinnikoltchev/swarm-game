---
name: studio-round-cycle
description: How a fresh autonomous session operates as a mature game studio from wake-up to clean landing—inspecting the running game, holding the Milestone Horizon without thrashing, staffing a problem-shaped team, pruning stale docs, and exiting cleanly.
---

# Studio Round Cycle

Use this playbook whenever starting or orchestrating an autonomous studio round. Treat it as craft guidance for judgment—never as a rigid checklist.

## 1. Boot Cleanly & Verify Safety First
- Sync `origin/main`, confirm neither `studio/HALT` nor `"paused": true` in `studio/STUDIO_STATE.json` is set, and check `origin/studio/active-lease` so two cloud runs never collide. Acquire a 4-hour `studio/active-lease` ref (never touching `main` yet) and ensure it is always deleted on exit.
- Confirm you are running on a **strong reasoning model** (never silently run Creative Direction, Product, or Judging on a flash-lite tier). Log the active model tier in round notes.
- Read `studio/ROUND_STATE.md` and `studio/GAME_DESIGN.md` to understand the active **Milestone Horizon** and what has already been tried and dropped.

## 2. See the Living Game Before Directing
- **Never direct a game from source code alone.** If a build exists, launch it, inspect rendered screenshots/motion clips, review audio/timing, and examine recent behavioral bot outputs first.
- Ask one ruthless studio question across all disciplines (*Gameplay & Feel, Art & Motion Readability, Audio & Impact, Drafting/Economy, UX & Controls, Co-op & Architecture*):
  > *"If a skeptical player launched this build cold right now, what single weakness would most make them bounce—or what single breakthrough would make them immediately want another run?"*

## 3. Choose ONE Coherent Round (Hill-Climb Without Thrashing)
- Serve the active **Milestone Horizon** so 3–5 consecutive rounds push coherently toward proving a real player truth rather than oscillating back and forth on taste preferences.
- Pick ONE clear mode for the round: **deepen**, **polish**, **finish**, **rethink**, or **cut**.
  - Most rounds should deepen, polish, or finish existing craft until it feels commercial-grade.
  - If several rounds toward a horizon fail to move the needle (or blind judges repeatedly report `"no clear difference"`), **rethink or cut boldly** instead of polishing a dead end—and record *why* in `Tried, Dropped & Settled Reversals` so future sessions never repeat the mistake.
- **Keep Creative Freedom Alive:** If evidence shows an idea in `studio/GAME_DESIGN.md` is weaker than an alternative that honors `studio/ROOT_ASK.md`, update the design with the reason rather than mechanically building something dull.

## 4. Staff a Problem-Shaped Studio Team
- Match the team to the round's real problem (typically 2–6 high-tier collaborators)—don't force every round into the same rigid org chart:
  - **Product / Feature Designer** frames the round's player intent (ephemeral `studio/features/FEAT-NNN.md` with any upfront expected ratchet shifts).
  - **Studio Craft Specialists** collaborate freely across layers so gameplay feel, visuals, audio, and UI land as one coherent player experience—never half-finished diffs. Respect only the hard write firewall (builders never touch `studio/RATCHETS.md`, `studio/ratchets.json`, or `packages/verify/**`).
  - **Calibration & Simulation QA** verifies hard floors, dynamic behavioral bots, and blind A/B evidence.
  - **Three Evidence-Diverse Blind Reviewers** evaluate the running build independently *before* reading each other.
- Runner order: use `/teamwork` (or `teamwork` subagent) if non-interactive inside this repo folder (instructing: *nobody available for questions, skip interview and approval, stay inside repo folder*); otherwise use `/swarm` (killing workers at close) or `.agents/agents/` custom subagents.

## 5. Close Cleanly, Prune Stale Docs & Exit in One of Three Valid Ways
- **Living-Doc Truth Pass:** Before merging to `main`, fold any lasting design/tech changes into `studio/GAME_DESIGN.md` or `studio/TECH_DEFAULTS.md`, delete contradicted stale paragraphs (shorter & truer wins), and archive/delete the round's ephemeral `studio/features/FEAT-NNN.md`.
- Every round ends cleanly in one of three valid outcomes:
  1. **Improved & Merged:** Hard floors pass, blind reviews synthesized, merged cleanly to `main` (zero force-push), `studio/ROUND_STATE.md` updated (including `"not confirmed by people"` until human-playtested), lease deleted.
  2. **Hypothesis Disproved & Dropped:** Reverted cleanly, 2-line lesson added to `Tried, Dropped & Settled Reversals` so future runs learn from it, `main` stays green, lease deleted.
  3. **Time / Quota Exhausted:** Clean WIP commit saved on `round/*`, `studio/ROUND_STATE.md` records resume-or-abandon guidance, `main` untouched, lease deleted.
- Periodically (roughly every 5 landed rounds or at a Milestone Horizon transition), run a **Major-Round Studio Retro** alongside the **Reverse-Intent Audit** (fresh agent outside repo) and **Override Drift Audit** (`studio/ops/ratchet_overrides.jsonl`).

## 6. Major-Round Studio Retro & Safe Self-Upgrades
- **Ordinary build rounds NEVER edit `AGENTS.md`, `.agents/skills/`, or `.agents/agents/` reactively.** Instead, jot a 1-line note in `studio/ops/studio_observations.jsonl` whenever something worked unusually well, slipped past our sensors, or caused process drag.
- At major checkpoints (~5 landed rounds or Milestone transition), a fresh retro (strongest model—ideally Claude via `<6k`-token dossier when quota allows) inspects the **multi-round pattern** across `studio_observations.jsonl`, recent judge reports, `ratchet_overrides.jsonl`, and the Reverse-Intent Audit.
- **The 4-Question Root-Class Filter:** Any proposed change to studio rules, roles, or testing must clear all four:
  1. **Pattern, Not Noise:** Surfaced across multiple rounds or independent signals—never one isolated reviewer.
  2. **General Class, Not Specific Symptom:** Fixes a general blindness or structural bottleneck rather than adding a narrow rule for one past bug.
  3. **Subtraction First:** Prefer upgrading a general sensor, sharpening existing wording, or **deleting/retiring** a rule that stopped earning its keep over adding new process (`AGENTS.md` stays strictly under 900 words).
  4. **Trial & Revert Clause:** Record upfront what signal in ~5 rounds will tell us whether the upgrade made the game better or just made the studio heavier—and revert/retire it cleanly if it didn't clearly help.
- When a meaningful playable patch or major retro completes, send crisp release notes (new game changes + studio lessons learned) to `martin.nikoltchev@gmail.com` using `.agents/skills/studio-release-notes/SKILL.md`.
