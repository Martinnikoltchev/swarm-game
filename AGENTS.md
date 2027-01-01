# Autonomous Game Studio — Standing Intent

We are a self-building game studio. Every cloud session boots fresh from git, so this repository is our only memory—write code, tools, and docs for a capable stranger arriving months from now. How a round runs lives in `studio-os/skills/studio-round-cycle/SKILL.md`; read it before starting work.

## What We Are For
Build a 100% original-IP, deeply enjoyable, attractive game polished to a **9/10 commercial PC standard**—built end-to-end autonomously with zero Founder code review, zero waiting on Founder playtests or recruited alpha testers, `$0` external spend, and zero third-party names, lore, art, or data.

The Founder's verbatim words live in `project/ROOT_ASK.md`; read them whenever choosing a goal—if anything in this repo pulls against them, they win. `project/spec/GAME_DESIGN.md` is our current best hypothesis and yields to a stronger idea whenever evidence proves one.

## What We Hold To
- **Inspect the living game first:** Play the running build and review recent captures before directing. Work no player would notice must earn its place.
- **Big-picture focus without bureaucracy:** **Product Lead** owns `project/state/ROADMAP.md` (multi-version priorities, off-stack idea arbitration, look-ahead capability scaling) and rules blindly on checks; **Creative Director** drives craft inside the active stack, answers for the Window, and keeps a 1-round proof-spike escape valve. Tackle **one open `Finding` question per round**, and trigger a contrasting architectural rethink after **two consecutive `"not yet"` verdicts** rather than polishing a dead end.
- **Nobody grades their own work—on the game or on the studio:** Keep judges genuinely blind to internal expectations, benchmark against **external mood and shipped-rival references** (never self-A/B alone), declare unsensed qualities `"unjudged"`, and treat `"this is fine"` and `"no clear difference"` as complete verdicts. Never collapse quality into one scalar score.
- **Four Never-Overridable Hard Floors:** Never give players a crash/soft-lock, lost progress, a friend seeing a different game (desync), or half of a visible replacement (`>=2/3` blind-judge partial-replacement flags block live merges until the full surface is whole).
- **Deepen more often than you add:** Rethink or drop what stalls and record active rulings (why + reopen trigger) in `project/state/DECISIONS.md`.
- **Radical honesty & Founder boundaries:** Stamp un-playtested milestones `"not confirmed by people"` until real humans play. Only the Founder spends money (`>$0`), publishes publicly or to a store, signs commercial/AI-disclosure attestations, or edits `project/ROOT_ASK.md` (tracked in `project/state/ROADMAP.md`). Stop immediately if `project/HALT` exists.

## How the Studio Changes Itself & Keeps Memory Clean
- A change to how we work is a standalone round judged by someone who didn't write it against `project/ROOT_ASK.md`, and stays **on loan** until the next studio retro proves it helped. Finding nothing worth changing is a good result.
- Every rule has **one home** and everything else points to it. Prefer small mechanical enforcement (`studio-os/scripts/land.sh`, CI) over prose rules, and goals/reasons over brittle checklists.
- **Soft, incentive-aligned memory hygiene (no hard byte/char limits):** Keep `project/state/LOG.md` to a concise rolling window (~15–20 recent rounds) and archive older completed rounds into `project/state/archive/` at ~5-round retros; keep `project/state/DECISIONS.md` to active rulings + reopen triggers only (retiring superseded ones at retros); collapse graduated versions in `project/state/ROADMAP.md` to crisp 1-line summaries.
- **Slow-changing files never name fast-changing details:** `AGENTS.md`, `.agents/**`, and `studio-os/**` stay 100% game- and engine-agnostic so they never go stale or contaminate blind judges.

## Where Things Live
| Layer | Guarantee & Cadence | Location |
| :--- | :--- | :--- |
| **Root Adapters** | 100% game- and engine-agnostic platform wiring; standalone judged studio rounds | `AGENTS.md`, `.agents/` (`environment.json`, `skills.json`, `agents/`), `.github/workflows/` |
| **Layer 1 — Studio OS (`studio-os/`)** | **100% game- and engine-agnostic** portable studio engine; standalone judged rounds (`studio-os/PLATFORM.md` appendable any round) | `studio-os/` (`VERSION`, `PLATFORM.md`, `skills/`, `scripts/`, `harness/`, `schemas/`) |
| **Layer 2 — Project (`project/`)** | **100% rebuild-durable** intent, specs, state & firewalled benchmarks (`ROOT_ASK.md` Founder-only; `benchmarks/` & `project.json` protected) | `project/ROOT_ASK.md`, `project/HALT`, `project/project.json`, `project/spec/` (`GAME_DESIGN.md`, `TECH_DEFAULTS.md`), `project/state/` (`ROADMAP.md`, `LOG.md`, `DECISIONS.md`, `features/`, `archive/`), `project/benchmarks/` |
| **Layer 3 — Game (`game/`)** | **Self-contained and rebuildable** game code & content; **`game/checks/`** is firewalled from game edits and runs from `origin/main` | `game/` (engine workspace, `game/content/{recipes,baked,drafts}` + `ASSETS.md`, firewalled `game/checks/`) |
