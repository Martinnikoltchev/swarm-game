---
name: studio-round-cycle
description: How one autonomous session runs a round from waking up to leaving a clean state for the next—including Finding/Making/Finishing gears, working in the open on studio/LOG.md, Product Lead arbitration, multi-round big jobs, and standalone studio retros. Read at the start of every round.
---

# Studio Round Cycle

Treat this as judgment guidance, never a rigid checklist.

## 1. Boot, Check Live Work & See the Game
- Sync `origin/main` **and** `round/*` (`git fetch origin main '+refs/heads/round/*:refs/remotes/origin/round/*'`), check open PRs (`gh pr list --state open --json number,title,headRefName,baseRefName,updatedAt`), and stop immediately if `studio/HALT` exists. Confirm a strong reasoning model is active and log which model ran.
- Read the tail of `studio/LOG.md` on `origin/main` **and** inspect the newest `round/*` branch / open PR (since `main`'s log lags behind open PRs whenever direct `main` push returns HTTP 403):
  - If an active in-progress round moved within the last ~1 hour, another session is active—leave cleanly with zero edits.
  - If a round is finished/PR-pending or went quiet (>1–2 hours with no push), reconcile, merge, resume, or cleanly drop/close its log row before starting anything new—never spawn a duplicate round PR.
- **See the real game before directing:** Watch the Reel (if any), play today's build, and review recent bot/judge findings. Read `studio/ROOT_ASK.md`, `studio/ROADMAP.md`, `studio/GAME_DESIGN.md`, and `studio/DECISIONS.md`. Ask across all craft pillars: *if ten strangers bought this cold on Steam, who would say no—and why?*

## 2. Choose ONE Round in the Version's Gear
- Match the round's shape to the active version's **Mode** in `studio/ROADMAP.md`:
  - **Finding:** Output is an *answer*. Make a few cheap, fast tries at the same question, judge only the question, keep the best.
  - **Making:** Output is *finished pieces*. Get one gold-standard example truly right first, then match the rest to it in batches.
  - **Finishing:** **Nothing new goes in.** Play from cold first launch, fix the single worst moment, repeat.
- **Fast Path vs. Product Lead Arbitration:** Work inside `studio/ROADMAP.md`'s Active Version Priority Stack skips *roadmap arbitration* (still write a brief pre-implementation `studio/features/FEAT-NNN.md` whenever changing game behavior so check expectations and IDs are anchored before coding). Any off-stack idea, detour, milestone jump, or `Pending Arbitration` item routes through **Product Lead arbitration** (`ADOPT_NOW` naming what gets displaced/cut, `PARK_FOR_MILESTONE`, or `REJECT` with reopen trigger in `studio/DECISIONS.md`). Creative Director keeps a **1-round bounded proof-spike escape valve** for potential breakthroughs. Use Claude via a `<6k`-token strategic brief on major roadmap/feature calls when quota allows; carry on seamlessly with the strongest Gemini when quota is out.
- **Multi-Round Big Jobs:** A large replacement or content pack may span rounds. Keep its brief in `studio/features/FEAT-NNN.md` until finished, land whole pieces behind a gate **out of players' reach** (judged against our gold-standard example), and switch the full set on only when complete.
- If several honest tries at the same problem yield `"no clear difference"`, rethink or cut cleanly rather than polishing a dead end.

## 3. Claim in the Open, Branch, Build & Push As You Go
- **Claim in the open FIRST, then branch:** Push one tiny commit to `main` (subject tagged `[skip-heartbeat]` so a dead claim cannot fool the silence alarm) adding your open row to `studio/LOG.md`: round, UTC time, `round/*` branch, and what you are trying. If the push is refused as a race, fetch and look again—never force-push. If direct `main` push is blocked by proxy HTTP 403, claim by pushing your `round/*` branch with the open `studio/LOG.md` row and opening one draft/active PR so other fresh VMs see the lock immediately.
- **Push as you go:** Cloud VMs can vanish at any moment; commit and push checkpoints to `round/*` continuously. Commit Product Lead's pre-implementation `studio/features/FEAT-NNN.md` before craft edits begin.
- **Staff a problem-shaped team** (typically 2–6 strong collaborators from `.agents/agents/`): Product Lead (feature brief + upfront expected check shifts), Craft Specialists (crossing code/art/audio/UI freely), Instrument Keeper (capture, bots, checks, blind staging), and Blind Judges.
- **Multi-agent execution (`swarm` + isolated `invoke_subagent`):**
  - **Collaborative multi-track rounds (explicit `swarm` instruction):** Whenever a round benefits from parallel specialists coordinating live across independent files/tracks (e.g., sim + art/audio + UI + instruments), you are **explicitly instructed to call the `swarm` tool** (`title`, `add` with default `workspace: "inherit"` and clear disjoint file ownership, `post_message`, `read_board`, `swarm_wait`, and `kill` all workers before closing the round). For small single-track rounds—or if `swarm` is unavailable—delegate directly via `.agents/agents/*` custom subagents (`invoke_subagent`).
  - **Air-gapped blind roles (NEVER on the swarm board):** Because swarm briefs and board messages are public to every swarm member, always invoke **blind judges** (`blind-game-judge` / `research`) and **fresh blind `product-lead` ratchet rulings** as separate isolated `invoke_subagent` calls—never as swarm workers.

## 4. Judge, Update Docs, Land Atomically & Close Cleanly
- Have the work judged independently (`studio-judging`), then decide cleanly: **land**, **sharpen once**, or **drop**.
- **If landing (`improved & landed`):** On your `round/*` branch **before** running `land.sh`, update only the changed lines in `studio/GAME_DESIGN.md`, `studio/ROADMAP.md`, and `studio/DECISIONS.md`, delete completed `studio/features/FEAT-NNN.md`, and close your `studio/LOG.md` row—then commit and run **`bash scripts/land.sh`** so code, docs, and the closed log land atomically in one gated push (which also syncs local `main`). If direct `git push origin main` returns proxy HTTP 403 *after* all `land.sh` checks pass, push `round/*`, open/update one PR (`gh pr create`), and merge via **`gh pr merge --merge`** (never `--admin` or squashing protected + game branches together), then fast-forward local `main`.
- **If dropping or out of time/quota:** Push any WIP on `round/*`, then fast-forward `main` (`git fetch origin main && git checkout main && git merge --ff-only origin/main`), close your `studio/LOG.md` row (plus a lesson in `studio/DECISIONS.md` if an idea was disproved), and push `main` (or merge a tiny doc-only PR if `main` push returns HTTP 403; tag pure crash/quota-only closes `[skip-heartbeat]` so repeated empty stalls cannot mask the 28h silence alarm).

## 5. Standalone Studio Rounds (Every ~5 Rounds or When Progress Stalls)
Run a dedicated round about the studio itself (never bundled into a game commit), led by a fresh session reading `studio/LOG.md`, `studio/ops/ratchet_overrides.jsonl`, and `studio/ROADMAP.md`'s Capability Horizon:
1. Are more rounds ending in builds blind judges preferred—and are fewer dying, thrashing, or loosening the same checks?
2. **Settle changes on loan first:** Keep an earlier studio change only if you can point to what it concretely improved; otherwise revert or delete it cleanly.
3. **Reverse-Intent Audit (outside repo):** Ask a fresh blind agent seeing only the running game + recent visible changes what its maker cares about; compare with `studio/ROOT_ASK.md` to spot lost or invented intent.
4. **Look ahead 1–2 versions:** Ask what upcoming milestones need that we cannot yet build or sense.
5. Make at most one high-leverage studio improvement (preferring deletion, consolidation, or a small script over adding prose), judged independently by a fresh reviewer who didn't write it. **Finding nothing worth changing is a good result.**
