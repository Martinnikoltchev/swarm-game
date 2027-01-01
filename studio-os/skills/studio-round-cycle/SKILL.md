---
name: studio-round-cycle
description: How one autonomous session runs a round from waking up to leaving a clean state for the next—including Finding/Making/Finishing gears, 2-strike rethinks, honest runtime delegation, single-path PR landing, soft rolling-archive hygiene, and standalone studio retros. Read at the start of every round.
---

# Studio Round Cycle

Treat this as judgment guidance, never a rigid checklist.

## 1. Boot, Check Live Work & See the Game
- Sync `origin/main` **and** `round/*` (`git fetch origin main '+refs/heads/round/*:refs/remotes/origin/round/*'`), inspect open PRs (`gh pr list --state open --json number,title,headRefName,baseRefName,updatedAt`), and stop immediately if `project/HALT` exists.
- Mechanically capture and record the **active reasoning model** and **`AGY_UNATTENDED` state** (`set` vs `unset`) for this session's `project/state/LOG.md` row.
- Read `project/state/LOG.md` on `origin/main` and inspect the newest `round/*` branch or open PR:
  - If an active in-progress round moved within the last ~1 hour, another session is running—exit cleanly with zero edits.
  - If a round is PR-pending or went quiet (>1–2 hours with no push), reconcile, merge, resume, or cleanly drop/close its log row before starting anything new—never open a duplicate round PR.
- **See the real game before directing:** Run the live build, inspect recent captures, and review bot/judge findings. Read `project/ROOT_ASK.md`, `project/state/ROADMAP.md`, `project/spec/GAME_DESIGN.md`, `project/spec/TECH_DEFAULTS.md`, `studio-os/PLATFORM.md`, and `project/state/DECISIONS.md`. Ask across all craft pillars: *if ten strangers saw this cold on a storefront, who would scroll past or bounce—and why?*

## 2. Choose ONE Focused Round in the Version's Gear
- **Pull toward the Active Milestone Cut (finish before opening new):** Anchor every round to `project/state/ROADMAP.md` §2's **Active Milestone Cut** and its live **`#1 Gap Blocking Graduation Right Now`** (updated from the real game after every round, never a static checklist). In `Making` versions, finish open player-facing loops and seams before starting new systems; never tangle two open `Finding` milestones in the same round.
- Match the round's shape to the active version's **Mode** in `project/state/ROADMAP.md`:
  - **Finding:** Output is an *answer*. Make fast, genuinely contrasting tries at one question, judge only that question, keep what proves out.
  - **Making:** Output is *finished pieces*. Nail one gold-standard example first, then bring the whole set to that bar together.
  - **Finishing:** **Nothing new goes in.** Play from cold first launch, fix the single worst remaining friction point, repeat.
- **2-Strike Rethink Rule:** If two consecutive rounds receive `"not yet"` graduation verdicts on the same question (even while winning internal self-A/B against last round's build), **stop linear polishing** and execute a genuinely contrasting architectural spike—or cut cleanly.
- **Fast Path vs. Product Lead Arbitration (Continuous Discovery Without Drift):** Work closing the Active Milestone Cut's priority stack skips extra arbitration. Drop unexpected gameplay, craft, or blind-judge discoveries as 1–2 line entries in `project/state/ROADMAP.md` §3 (`Pending Arbitration`) instead of derailing an in-flight multi-round build—**Product Lead** arbitrates them (`ADOPT_NOW` naming what gets displaced/cut, `PARK_FOR_MILESTONE`, or `REJECT` with reopen trigger in `project/state/DECISIONS.md`), while Creative Director keeps a **1-round bounded proof-spike escape valve** for true breakthroughs. Use cross-model strategic critique (e.g., Claude via a `<6k`-token brief) on major roadmap calls and graduations when quota allows; log honestly when unavailable and continue with the strongest available model.
- **Crisp Ephemeral Feature Briefs (`project/state/features/FEAT-NNN.md`, keyed to `ROUND-NNN`):** Before changing game behavior, commit a short brief (target ~15–30 lines, **never** a 100-line PR A/B/C checklist!) stating only: (1) player-visible goal, (2) upfront expected check/protocol shifts, and (3) what player attention any new system costs and what gets simplified or cut alongside it.
- **Multi-Round Big Jobs (`Hard Floor #4`):** Land partial pieces behind a feature flag or on a holding branch **out of players' reach** until the full visible surface is cohesive.

## 3. Claim, Delegate Honestly, Build & Push As You Go
- **Claim in the open cleanly:** Create your `round/rNNN-<slug>` branch from `origin/main`, commit an open claim row in `project/state/LOG.md` (with UTC time, branch, model + `AGY_UNATTENDED` state, and concise goal), push the branch, and open one draft PR so any fresh VM sees the active lock immediately (never force-push).
- **Push as you go:** Cloud VMs are ephemeral—commit and push checkpoints to `round/*` continuously. Note that verified platform facts (`studio-os/PLATFORM.md`) and asset provenance (`game/content/ASSETS.md`) may be updated on any round without a standalone protected PR.
- **Honest Runtime Delegation (Cloud Automations vs. Interactive `swarm`):**
  - **Cloud Automations (default):** Cloud Automations do **NOT** expose the `swarm` tool, and custom subagents (`.agents/agents/*`) are **read-only without shell or file-write tools**. The main coordinator writes files and runs shell commands while delegating read-only strategy, arbitration, code/craft review, verification audits, and blind judging to isolated `.agents/agents/*` subagents via `invoke_subagent`.
  - **Optional `swarm` mode:** Use the `swarm` tool **only** if it is explicitly available and launched in the current session (always with disjoint file ownership, and kill all workers before closing).
  - **Air-gapped blind roles:** Always invoke `blind-game-judge` and fresh blind `product-lead` ratchet rulings as separate isolated `invoke_subagent` calls—never sharing builder context or swarm boards.

## 4. Judge, Enforce Hard Floor #4, Land via Single PR Path & Record True Outcomes
- Run verification (`studio-os/scripts/check.sh`) and independent blind evaluation (`studio-judging`), then decide cleanly: **land**, **sharpen once**, or **drop**.
- **True Hard Floor #4 Merge Block:** If **`>=2/3` blind judges** flag a half-migrated or partial visible replacement, **do NOT merge it live to `main`**. Hold it on the branch or gate it behind an off-by-default flag until the entire visible set is unified.
- **Single Audited PR Merge Path (`studio-os/scripts/land.sh`):**
  - On your `round/*` branch before running `land.sh`, update only the changed lines in `project/spec/GAME_DESIGN.md`, `project/state/ROADMAP.md` (refreshing the live `#1 Gap Blocking Graduation` and dropping any new discoveries into §3), and `project/state/DECISIONS.md` (active rulings only), update `studio-os/PLATFORM.md` / `game/content/ASSETS.md` if applicable, delete completed `project/state/features/FEAT-NNN.md`, and close your `project/state/LOG.md` row cleanly (concise, signal-dense—never speculating about HTTP 403 or inventing unissued PR numbers!).
  - Run **`bash studio-os/scripts/land.sh`**, which enforces the write firewall, runs trusted gates, pushes `round/*`, opens/readies the PR with a real summary, and merges via **`gh pr merge --merge --delete-branch`** (single audited path, pruning merged branches automatically), then syncs local `main`.
  - If PR metadata or final merge details need recording after `land.sh` finishes, record real observed PR/SHA facts cleanly (never fabricate merge-path claims ahead of execution).
- **If dropping or out of time/quota:** Push WIP to `round/*`, record a concise closed/dropped row in `project/state/LOG.md` (plus an active lesson + reopen trigger in `project/state/DECISIONS.md` if an idea was disproved), and land that tiny doc-only PR cleanly (tagging pure crash/quota-only closes `[skip-heartbeat]` so empty stalls cannot mask the 28h silence alarm).

## 5. Standalone Studio Rounds (~Every 5 Rounds or When Progress Stalls)
Run a dedicated round about the studio itself (never bundled into a game PR), led by a fresh session reading `project/state/LOG.md`, `project/benchmarks/ratchet_overrides.jsonl`, `project/benchmarks/ratchets.json`, and `project/state/ROADMAP.md`'s Capability Horizon:
1. **Distance-to-Graduation & Active Roadmap Reprioritization:** Across the last 5 rounds, did we measurably shrink the `#1 Gap Blocking Graduation` on the active milestone—or just accumulate local polish while leaving the core milestone gap open? If stalled, Product Lead must descope/cut non-essential work to finish a smaller complete cut or trigger a contrasting rethink. Simultaneously sweep `project/state/ROADMAP.md` §3 (`Pending Arbitration` + `Parked`) and blind-judge discoveries to reprioritize `ROADMAP.md`, promoting genuine breakthroughs while explicitly naming what gets displaced or cut.
2. **Settle changes on loan first:** Keep an earlier studio change only if concrete evidence shows it improved outcomes; otherwise revert or delete it cleanly.
3. **Soft rolling-archive memory hygiene (no hard byte/char limits):** Archive older completed rounds from `project/state/LOG.md` into `project/state/archive/` so `LOG.md` stays a crisp rolling window (~15–20 recent rounds), retire or archive superseded rulings from `project/state/DECISIONS.md`, and confirm graduated versions in `project/state/ROADMAP.md` are 1-line summaries.
4. **Reverse-Intent Audit (outside repo):** Ask a fresh blind judge seeing only the running game + recent visible changes what the maker appears to care about; compare against `project/ROOT_ASK.md` to catch lost or invented intent.
5. **Look ahead 1–2 versions** in `project/state/ROADMAP.md` §4, and make at most one high-leverage studio improvement (preferring deletion, simplification, or a general sensor over prose), audited independently by a fresh reviewer. **Finding nothing worth changing is a good result.**
6. **Audited Full-Rebuild Protocol (only if architecture hits a structural dead end):**
   - When the 2-strike rethink proves subsystem rewrites inside `game/` cannot clear the commercial bar, obtain independent retro audit approval and tag the current state on `main` as `archive/<game>-genN-<YYYY-MM-DD>`.
   - Keep `studio-os/` and `project/` (`ROOT_ASK.md`, `GAME_DESIGN.md` behavioral invariants, `benchmarks/`, `state/`) completely intact so zero empirical lessons are lost.
   - Rebuild `game/` cleanly from scratch on a new branch against those preserved invariants and benchmarks.
