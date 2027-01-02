---
name: studio-round-cycle
description: How a session runs a round from atomic lease and GitHub Issues selection through CLOVER/ELITE execution, dynamic specialist scaling, CI-gated landing, rounds.jsonl recording, and subtraction-first 5-round retros.
---

# Studio Round Cycle

Treat this as judgment guidance, never a rigid checklist.

## 1. Boot, Atomic Lease & Live Inspection
- Stop immediately if `project/HALT` exists.
- Fetch `origin/main`, `round/*`, and `explore/*`; check open PRs (`gh pr list --state open`), Studio Board Issues (`gh issue list --state open`), and latest completed `ci-online.yml` on `main` (fix red `main` CI before cosmetic work; inspect offline via `studio-os/PLATFORM.md`).
- Check the atomic lease (`bash studio-os/scripts/acquire-lock.sh status` at `refs/heads/round/_lock`, `[skip-heartbeat]`—never run rounds on `round/_lock`). If a live lease belongs to another branch, exit cleanly with zero edits.
- Check open PRs and `project/state/rounds.jsonl`: `[HOLDING-HF4]` / `[HOLDING]` PRs marked `Status: EXITED_READY_TO_RESUME` are immediately resumable on their branch (and mechanically blocked from merge until whole-surface approval removes `[HOLDING*]`). Reconcile or drop stale non-holding PRs before starting anything new.
- **Inspect the living game first:** Run the build, view recent captures, and read `project/ROOT_ASK.md`, `project/state/ROADMAP.md`, `project/spec/GAME_DESIGN.md`, `project/spec/TECH_DEFAULTS.md`, `studio-os/PLATFORM.md`, and `project/state/DECISIONS.md`.

## 2. Choose ONE Focused Round (`CLOVER` vs. `ELITE`)
- Anchor to `ROADMAP.md` §2's **Active Milestone Cut** and `#1 Gap` via GitHub Issues (`gh issue list/create/comment`). File off-stack discoveries as labeled Issues (`bug`/`idea`)—`product-lead` arbitrates (`ADOPT_NOW` naming displacement, `PARK_FOR_MILESTONE`, or `REJECT` with reopen trigger in `DECISIONS.md`).
- Match the milestone's **Mode**:
  - **`Making` (`CLOVER` Rotation):** Ship finished slices while rotating pillars (`sim`, `animation`, `art`, `ui`, `audio`, `systems`, `refactor`) so consecutive rounds never stagnate on one surface (`PILLAR_STAGNATION` alarm). Keep the full playable slice intact on every merge.
  - **`Finding` & `2-Strike Rethink` (`ELITE` 2-Branch → Crossover):** Answer one question per round. On high-uncertainty bets—or after **2 consecutive `"not yet"` verdicts**—stop linear tweaks, spawn contrasting `explore/rNNN-a` and `explore/rNNN-b` spikes, judge both blindly, and land the winner or a fused **Crossover** (pruning `explore/*`).
  - **`Finishing`:** Nothing new goes in; play cold and cut the worst friction.
- **Brief & `protocol_shift: expected`:** Link a GitHub Issue (`Fixes/Closes/Refs #<N>`) or commit a ~15-line `project/state/features/FEAT-NNN.md` naming the player-visible goal, attention cost/simplification, and **`protocol_shift: expected`** whenever simulation `protocolHash` intentionally shifts (`land.sh` refuses undeclared shifts).

## 3. Claim, Scale Dynamically & Build
- Branch `round/rNNN-<slug>` from `origin/main`, run `bash studio-os/scripts/acquire-lock.sh acquire "$BRANCH"`, push, and open one PR. Push checkpoints continuously.
- **Dynamic Scaling:** Build focused rounds directly (zero ceremonial read-only telephone roles). For multi-subsystem milestones, spawn `specialist-engineer` workers over strictly disjoint modules anchored to GitHub Issue contracts (`swarm` + `post_message` when available, or scoped `invoke_subagent` reports + Issue comments in Cloud Automations; kill swarm helpers before closing). Always run `blind-game-judge` and unbiased `product-lead` `--ratchet` rulings via isolated `invoke_subagent` calls.

## 4. Judge, Record & Land (`record-round.mjs` + `land.sh`)
- Run `studio-os/scripts/check.sh` and `studio-judging`. Decide cleanly: **land**, **sharpen once** (with fresh blind re-check), or **drop**.
- **Decoupled `HF4`:** `HF4a` cohort parity blocks in `check.sh`; differential `HF4b` (`BLOCKER_REGRESSION` vs. `origin/main` in both orders) blocks merge only on render/UI/asset diffs, while pre-existing `COHESION_SEAM` logs an Issue and blocks Window/graduation without stalling unrelated gameplay PRs. If blocked or out of time mid-migration, title PR `[HOLDING-HF4]` with `Status: EXITED_READY_TO_RESUME` and `DO NOT MERGE UNTIL UNIFIED`.
- Update only changed lines in `GAME_DESIGN.md`, `ROADMAP.md`, `DECISIONS.md`, and `ASSETS.md`, remove completed `FEAT-NNN.md`, and append a validated record to `project/state/rounds.jsonl` via `node studio-os/harness/record-round.mjs`.
- Run **`bash studio-os/scripts/land.sh`**: self-re-execs `origin/main`'s `land.sh`, verifies the lease, enforces the `--no-renames` firewall (protecting `studio-os/**` incl. `PLATFORM.md`), refuses `[HOLDING*]` and undeclared `protocolHash` shifts, runs trusted `check.sh` (+ OS/game self-tests on protected PRs), pushes, **waits for green candidate PR `ci-online.yml`** (dumping offline annotations and aborting on failure), merges via `gh pr merge --merge --delete-branch`, releases `round/_lock`, prunes stray remote branches, and syncs `main`.
- On drops/quota stops, log `status: "dropped"` in `rounds.jsonl` (tagging empty closes `[skip-heartbeat]`).

## 5. Subtraction-First 5-Round Retros
Standalone protected PR (~every 5 rounds or on stall) from a fresh session:
1. **Macro Telemetry:** Run `node studio-os/harness/studio-metrics.mjs` (`BOOT_BLOAT`, `HARNESS_BLOAT`, `MONOLITH`, `PILLAR_STAGNATION`, `OVERDUE_LOAN`) and review `rounds.jsonl` `ratchet_rulings[]` + `friction_reports[]`.
2. **Settle On-Loan & Dreaming Reconciliation:** Keep `on_loan` edits only on evidence (else delete); reconcile `ROADMAP.md`, `DECISIONS.md`, and GitHub Issues against real git/PR state.
3. **Behavior-Preserving Refactor Equilibrium:** On `MONOLITH` (`>2,000 LOC` game file), prioritize a behavior-preserving decomposition Issue (`pillar/refactor`).
4. **Frozen Meta-Eval Bench & Reverse-Intent Audit:** Validate judge/sensor/OS proposals against `project/benchmarks/meta_cases/cases.json` and run a fresh Reverse-Intent Audit vs. `project/ROOT_ASK.md`.
5. **Macro-Only Editor-Swap:** Make at most one high-leverage change (preferring deletion or a weakest-layer sensor over prose), audited by a fresh `blind-game-judge`. Finding nothing to add is a win.
6. **BT Window, Archive & Release Email:** Run anchored BT Window (`studio-window`), archive Reel to `archive/reels`, tag Release, and deliver the self-contained HTML email.
- **Full-Rebuild Protocol:** Subsystem rewrites inside `game/` land via `land.sh`; full `game/` + `game/checks/` wipes require retro approval, `archive/<game>-genN-<date>` tag, preserving `studio-os/` + `project/`, and Founder-directed cutover.
