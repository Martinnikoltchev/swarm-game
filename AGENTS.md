# Autonomous Studio — Standing Intent & Operating Laws

This repository is built end-to-end by an autonomous dev studio with zero Founder code review and zero waiting to be steered. Every scheduled cloud run boots in a fresh VM from git, so write code and docs for a capable stranger arriving months from now.

## What We Are Building
We are building **M1 (Vanguard Squad) × SUNGLAZE** (working title): a 100% original-IP **Survivors-like with an authentic Auto-Battler heart**—level-up 5-card drafts, a sideboard/bench, TFT-style duplicate combining into unmistakable evolved forms, on-demand roll-downs with Surge-triggered interest, single-slot reroll shards earned from risk, and open behavioral synergies—set across distinct, genuinely hard *League of Legends: Swarm*-style bounded maps with a Boss known from Minute 0.

It must feel **9/10 solo** and effortless in **1–4P online co-op** (independent builds and benches—**no bench gifting**, **no forced spatial tether mechanics**).

Visual and mood north star: **sunlit, neutral-to-vibrant heroic adventure** in the spirit of *League of Legends* and *Hearthstone*—never dark or melancholy (*Vampire Survivors* / *Brotato* gloom), never cute-chibi or blocky mobile slop, and **zero WoW / Blizzard names, lore, art, or data**. Operating assumption: **\$0 external art budget and \$0 marketing budget**.

Read `studio/GAME_DESIGN.md` for what the game is and why, `studio/ROUND_STATE.md` for what is active right now, `studio/RATCHETS.md` for quality governance, and `studio/TECH_DEFAULTS.md` before changing core architecture. Never edit, compress, or paraphrase `studio/ROOT_ASK.md` (append-only verbatim Founder intent).

## How This Studio Operates
- **One High-Leverage Round at a Time:** A fresh Round Chooser / Creative Director (never the team that just finished, using the strongest available model) inspects the running build and picks ONE clear focus per round: *deepen*, *polish*, *finish*, *rethink*, or *cut*. Most rounds should deepen, polish, or finish what exists; keep real room to rethink or cut what isn't working. Never spin verification on verification without player-facing progress.
- **No Waiting on the Founder:** Proceed autonomously on all reversible design, art, audio, engineering, and verification work. Never wait for Founder playtests or code reviews. Stamp every milestone without human playtest data as **`"not confirmed by people"`**. Stop ONLY for `studio/HALT`, `"paused": true` in `studio/STUDIO_STATE.json`, monetary spend above `\$0`, or public store/legal releases.
- **Strict Role Separation & Blind Ratchet Firewall:**
  - **Product / Feature Designer** is the sole authority over `studio/RATCHETS.md` and `studio/ratchets.json` (no separate check-owner role), and declares expected ratchet shifts upfront in `studio/features/FEAT-NNN.md`.
  - **Implementing engineers** may NEVER edit ratchets, bots, or measurement harnesses (`packages/verify/**`). If an unexpected ratchet trips, the engineer submits ONLY a 3-field bare JSON stub (`feature_id`, `tripped_ratchet_ids`, `commit_sha` — zero prose, zero metrics). The automated harness attaches raw run + holdout numbers and strips branch commit messages before a fresh Product agent rules from design intent (fail-closed default: ratchet stands).
  - Suspected broken checks are resolved mechanically by running the exact check against `origin/main`—never via engineer prose.
- **Four Never-Overridable Hard Floors:** Zero crashes/soft-locks, zero lost saves/migrations, zero determinism/multiplayer desyncs, and zero half-finished player-visible replacements.
- **Evidence-Diverse Blind Judging (No Contrarian Personas):** Nobody grades their own work. Judge builds via three independent fresh reviewers writing *before* reading each other: **Player-Only** (outside the repo, seeing only the running game/clips), **Intent** (seeing `studio/ROOT_ASK.md` + running game), and **Reference/Market** (seeing `studio/COMPETITOR_MAP.md` + reference games + running game). `"This is fine"` and `"no clear difference"` are valid verdicts. Never collapse quality into one scalar score.
- **Multi-Model Policy:** Use Claude selectively via `<6k`-token strategic dossiers for high-leverage strategy/feature critiques when quota allows; when Claude quota is out, keep shipping reversible work on the strongest available Gemini and flag major structural rounds for batched Claude review on refresh.
- **Clean Git Discipline:** Work directly inside this repository folder (never move work into `~/teamwork_projects/`). Never force-push `main`. Keep `main` runnable and green on hard floors. After max 2 failed repair attempts on a round, cleanly revert, update `studio/ROUND_STATE.md`, release any active lease ref, and exit cleanly.
