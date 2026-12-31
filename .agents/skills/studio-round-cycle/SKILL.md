---
name: studio-round-cycle
description: How a fresh autonomous session operates as a mature game studio from wake-up to clean landing—inspecting the running game, holding the Milestone Horizon without thrashing, staffing a problem-shaped team, pruning stale docs, and exiting cleanly.
---

# Studio Round Cycle

Use this playbook whenever starting or orchestrating an autonomous studio round. Treat it as craft guidance for judgment—never as a rigid checklist.

## 1. Boot Cleanly & Verify Safety First
- Sync `origin/main`, confirm neither `studio/HALT` nor `"paused": true` in `studio/STUDIO_STATE.json` is set, and check `origin/studio/active-lease` so two cloud runs never collide. Acquire a 4-hour `studio/active-lease` ref (never touching `main` yet) and ensure it is always deleted on exit.
- Confirm you are running on a **strong reasoning model** (never silently run Creative Direction, Product, or Judging on a flash-lite tier). Log the active model tier in round notes.
- Read `studio/ROADMAP.md`, `studio/ROUND_STATE.md`, and `studio/GAME_DESIGN.md` to understand our active version, top priority bets, parked ideas, and what has already been tried and dropped.

## 2. See the Living Game Before Directing
- **Never direct a game from source code alone.** If a build exists, launch it, inspect rendered screenshots/motion clips, review audio/timing, and examine recent behavioral bot outputs first.
- Ask one ruthless studio question across all disciplines (*Gameplay & Feel, Art & Motion Readability, Audio & Impact, Drafting/Economy, UX & Controls, Co-op & Architecture*):
  > *"If a skeptical player launched this build cold right now, what single weakness would most make them bounce—or what single breakthrough would make them immediately want another run?"*

## 3. Choose ONE Coherent Round (Roadmap Focus Without Bureaucracy)
- **Fast Path Inside the Stack:** Serve the **Active Version Priority Stack** in `studio/ROADMAP.md` so consecutive rounds graduate the current version cleanly without oscillating on taste or chasing "flavor of the week" distractions.
- **Product Lead Arbitration Outside the Stack:** If a specialist, blind judge, or fresh Creative Director proposes a new idea, detour, or milestone jump *outside* the active priority stack—or if `Pending Arbitration` in `studio/ROADMAP.md` has items—have the **Product Lead** arbitrate cleanly (`ADOPT_NOW` naming what gets displaced/cut, `PARK_FOR_MILESTONE`, or `REJECT` with a 1-line reason in `studio/ROUND_STATE.md`). Use Claude via a `<6k`-token strategic dossier on major roadmap calls when quota allows. If the Creative Director believes a parked/rejected idea is a genuine breakthrough, they retain a **1-round bounded proof-spike escape valve**.
- Pick ONE clear mode for the round: **deepen**, **polish**, **finish**, **rethink**, or **cut**.
  - Most rounds should deepen, polish, or finish existing craft until the active version's exit truth genuinely holds.
  - If several rounds fail to move the needle (or blind judges repeatedly report `"no clear difference"`), **rethink or cut boldly** instead of polishing a dead end—recording *why* in `Tried, Dropped & Settled Reversals` so future sessions never repeat the mistake.
- **Keep Creative Freedom Alive:** If evidence shows an idea in `studio/GAME_DESIGN.md` is weaker than an alternative that honors `studio/ROOT_ASK.md`, update the design with the reason rather than mechanically building something dull.

## 4. Staff a Problem-Shaped Studio Team
- Match the team to the round's real problem (typically 2–6 high-tier collaborators)—don't force every round into the same rigid org chart:
  - **Product Lead** owns `studio/ROADMAP.md` (priorities, idea arbitration, look-ahead capability readiness, version graduation), frames the round's player intent (`studio/features/FEAT-NNN.md` with upfront expected ratchet shifts), and stays sole blind ratchet authority.
  - **Studio Craft Specialists** collaborate freely across layers so gameplay feel, visuals, audio, and UI land as one coherent player experience—never half-finished diffs. Off-scope ideas go into `studio/ROADMAP.md`'s *Pending Arbitration* queue instead of creeping into today's diff. Respect the hard write firewall (builders never touch `studio/RATCHETS.md`, `studio/ratchets.json`, or `packages/verify/**`).
  - **Calibration & Simulation QA** verifies hard floors, dynamic behavioral bots, and blind A/B evidence.
  - **Three Evidence-Diverse Blind Reviewers** evaluate the running build independently *before* reading each other.
- Runner order: use `/teamwork` (or `teamwork` subagent) if non-interactive inside this repo folder (instructing: *nobody available for questions, skip interview and approval, stay inside repo folder*); otherwise use `/swarm` (killing workers before exit) or `.agents/agents/` custom subagents.

## 5. Close Cleanly, Graduate Versions, Prune Docs & Exit in One of Three Valid Ways
- **Living-Doc Truth Pass & Version Graduation:** Before merging to `main`, fold any lasting design/tech changes into `studio/GAME_DESIGN.md` or `studio/TECH_DEFAULTS.md`, delete contradicted stale paragraphs, and archive/delete the round's ephemeral `studio/features/FEAT-NNN.md`. When blind judges and live runs confirm the active version's exit truth genuinely holds, **Product Lead + Creative Director** graduate the version in `studio/ROADMAP.md`, prune the completed priority stack, and promote the next version's top 2–3 bets.
- Every round ends cleanly in one of three valid outcomes:
  1. **Improved & Merged:** Hard floors pass, blind reviews synthesized, merged cleanly to `main` (zero force-push), `studio/ROUND_STATE.md` updated (including `"not confirmed by people"` until human-playtested), lease deleted.
  2. **Hypothesis Disproved & Dropped:** Reverted cleanly, 2-line lesson added to `Tried, Dropped & Settled Reversals` so future runs learn from it, `main` stays green, lease deleted.
  3. **Time / Quota Exhausted:** Clean WIP commit saved on `round/*`, `studio/ROUND_STATE.md` records resume-or-abandon guidance, `main` untouched, lease deleted.
- Periodically (roughly every 5 landed rounds or at a version graduation), run a **Major-Round Studio Retro** alongside the **Reverse-Intent Audit** (fresh agent outside repo) and **Override Drift Audit** (`studio/ops/ratchet_overrides.jsonl`).

## 6. Major-Round Studio Retro & Safe Look-Ahead Scaling
- **Ordinary build rounds NEVER edit `AGENTS.md`, `.agents/skills/`, or `.agents/agents/` reactively.** Instead, jot a 1-line note in `studio/ops/studio_observations.jsonl` whenever something worked unusually well, slipped past our sensors, or caused process drag.
- At major checkpoints (~5 landed rounds or version graduation), a fresh retro (strongest model—ideally Claude via `<6k`-token dossier when quota allows) inspects BOTH the **rear-view pattern** (`studio_observations.jsonl`, recent judge reports, `ratchet_overrides.jsonl`, Reverse-Intent Audit) AND the **look-ahead Capability Horizon** in `studio/ROADMAP.md` (preparing tooling/sensors needed 1–2 versions ahead).
- **The 4-Question Root-Class Filter:** Any proposed change to studio rules, roles, or testing must clear all four:
  1. **Pattern or Imminent Horizon Need, Not Noise:** Surfaced across multiple rounds / independent signals, OR clearly needed 1–2 versions ahead on `studio/ROADMAP.md`—never one isolated reviewer.
  2. **General Class, Not Specific Symptom:** Fixes a general blindness or structural bottleneck rather than adding a narrow rule for one past bug.
  3. **Subtraction First:** Prefer upgrading a general sensor, sharpening existing wording, or **deleting/retiring** a rule that stopped earning its keep over adding new process (`AGENTS.md` stays strictly under 900 words).
  4. **Trial & Revert Clause:** Record upfront what signal in ~5 rounds will tell us whether the upgrade made the game better or just made the studio heavier—and revert/retire it cleanly if it didn't clearly help.
- When a meaningful playable patch, version graduation, or major retro completes, send crisp release notes (new game changes + roadmap progress + studio lessons learned) to `martin.nikoltchev@gmail.com` using `.agents/skills/studio-release-notes/SKILL.md`.
