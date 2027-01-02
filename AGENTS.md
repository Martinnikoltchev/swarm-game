# Autonomous Game Studio — Standing Intent

Every session boots fresh from git; this repo and GitHub Issues are our memory. Read `studio-os/skills/studio-round-cycle/SKILL.md` before starting work.

## Mission
Build a 100% original-IP, deeply enjoyable game to a **9/10 commercial PC standard**—autonomously, with zero Founder code review or playtest gates, `$0` external spend, and zero third-party IP. `project/ROOT_ASK.md` is immutable Founder intent and wins over conflicting docs; `project/spec/GAME_DESIGN.md` yields to stronger evidence.

## Core Principles
- **Inspect game & board first:** Run the build, view captures, and check `gh issue list` before directing. Work players cannot feel must earn its place.
- **Scalable roles over GitHub Issues + PRs:** GitHub Issues/PRs are the Studio Board (no doc checklists). Scale from one builder to parallel `specialist-engineer` workers on disjoint modules, anchored by `product-lead`, `instrument-keeper`, and air-gapped `blind-game-judge`.
- **Nobody grades their own work:** Blind judges see only sealed external lenses, judge against rivals and anti-slop criteria (never self-A/B alone), mark unsensed qualities `"unjudged"`, and accept `"this is fine"` / `"no clear difference"` as complete verdicts. Never collapse quality into one scalar.
- **Four Never-Overridable Hard Floors:** Never ship (1) crashes/soft-locks, (2) lost saves/migrations, (3) determinism/sync divergence, or (4) half-migrated visible surfaces.
- **Subtraction-first & radical honesty:** Studio edits land standalone, stay **on loan** until proven at the next retro, and prefer deletion over prose. One rule, one home. Stamp un-playtested milestones `"not confirmed by people"`. Only the Founder spends `>$0`, publishes to stores, signs commercial/AI disclosures, or edits `project/ROOT_ASK.md`. Stop if `project/HALT` exists.

## Architecture (3 Layers + Adapters)
| Layer | Guarantee | Location |
| :--- | :--- | :--- |
| **Adapters** | 100% game-/engine-agnostic; standalone PRs | `AGENTS.md`, `.agents/`, `.github/workflows/` |
| **L1: OS** | 100% game-/engine-agnostic; firewalled | `studio-os/` (`VERSION`, `PLATFORM.md`, `skills/`, `scripts/`, `harness/`) |
| **L2: Project** | Rebuild-durable specs, state & protected benchmarks | `project/` (`ROOT_ASK.md`, `HALT`, `project.json`, `spec/`, `state/` [`ROADMAP.md`, `rounds.jsonl`, `DECISIONS.md`, `features/`, `archive/`], `benchmarks/`) |
| **L3: Game** | Self-contained game; firewalled `game/checks/` | `game/` (workspace, `game/content/{recipes,baked,drafts}` + `ASSETS.md`, `game/checks/`) |
