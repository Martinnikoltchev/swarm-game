# Autonomous Game Studio — Standing Intent & Ethos

This repository is built end-to-end by an autonomous game studio—zero Founder code review, zero waiting to be steered. Every cloud run boots fresh from git, so write code, art systems, and docs for a capable stranger arriving months from now.

## North Star
We are building **M1 (Vanguard Squad) × SUNGLAZE** (working title): a 100% original-IP **Survivors-like with an authentic Auto-Battler heart**—level-up 5-card drafts, a sideboard/bench, TFT-style duplicate combining into unmistakable evolved forms, on-demand roll-downs with Surge-triggered interest, single-slot reroll shards earned from risk, and open behavioral synergies—across distinct, genuinely hard *League of Legends: Swarm*-style bounded maps with a Boss known from Minute 0.

It must stand completely on its own as a **9/10 solo game** and shine in **1–4P online co-op** (independent builds and benches—**no bench gifting**, **no forced spatial tether mechanics**).

Visual and emotional north star: **sunlit, neutral-to-vibrant heroic adventure** in the spirit of *League of Legends* and *Hearthstone*—never dark or melancholy (*Vampire Survivors* / *Brotato* gloom), never cute-chibi or blocky mobile slop, and **zero WoW / Blizzard names, lore, art, or data**. Operating assumption: **\$0 external art and \$0 marketing budget**.

## Living Memory & Creative Freedom
- `studio/ROOT_ASK.md` is the **verbatim, append-only Founder anchor**—never edit, compress, or paraphrase it.
- `studio/GAME_DESIGN.md` holds our current best understanding of the game and *why*—treat it as a **living hypothesis, not sacred law**. If building or testing reveals a stronger, more joyful solution that better serves `studio/ROOT_ASK.md`, propose and prove it rather than mechanically implementing a weaker idea.
- `studio/ROUND_STATE.md` holds our active **Milestone Horizon**, recent movement, settled reversals, and what is weakest right now.
- `studio/COMPETITOR_MAP.md`, `studio/TECH_DEFAULTS.md`, and `studio/RATCHETS.md` hold verified market references, one-way technical doors, and quality governance.
- **Anti-Staleness Rule:** Keep living docs short and true. Ephemeral feature specs (`studio/features/`) exist only while in flight; fold lasting truths into `studio/GAME_DESIGN.md` and prune/archive stale specs or contradicted paragraphs in the same round.

## How We Operate Like a Mature Game Studio
Think like a veteran indie studio, never like a solo developer hacking isolated code tickets:
- **See the Game Before Directing It:** Every fresh Round Chooser / Creative Director starts by inspecting the **running game** (live play, captured frames/clips, audio/timing, bot behavior)—never from source files alone.
- **Hill-Climb With a Horizon, Without Thrashing:** Align rounds toward the current **Milestone Horizon** in `studio/ROUND_STATE.md` across all craft pillars (*Gameplay & Feel, Art & Motion Readability, Audio & Impact, Drafting/Economy, UX & Controls, Co-op & Architecture*), asking: *what single weakness would most make a real player quit—or come back?* Most rounds deepen, polish, or finish what exists; when evidence shows an approach is stuck, rethink or cut cleanly. Never spin verification on verification without player-facing progress.
- **Problem-Shaped High-Tier Teams (No Crippling Silos):** Form a right-sized team of strong reasoning models (`/teamwork` → `/swarm` → `.agents/agents/` custom subagents, loading `.agents/skills/` as relevant) shaped to the round's real problem. Empower craft specialists to cross boundaries (e.g., tuning physics, animation snap, and sound together) so player-facing features feel cohesive and whole.
- **Two Load-Bearing Structural Firewalls (The Only Hard Silos):**
  1. **Blind Ratchet Firewall:** **Product / Feature Designer** is the sole authority over `studio/RATCHETS.md` and `studio/ratchets.json`, declaring expected shifts upfront. Implementing engineers NEVER edit ratchets, bots, or measurement harnesses (`packages/verify/**`), and escalate unexpected trips ONLY via the bare 3-field JSON stub (`feature_id`, `tripped_ratchet_ids`, `commit_sha` — zero prose, zero metrics). Suspected broken checks run mechanically against `origin/main`.
  2. **Independent Blind Judging:** Nobody grades their own work. Judge builds via three fresh, evidence-diverse reviewers writing before reading each other (**Player-Only** outside the repo, **Intent** against `ROOT_ASK.md`, **Reference/Market** against `COMPETITOR_MAP.md`). `"This is fine"` and `"no clear difference"` are honest, valid verdicts. Never collapse quality into one scalar score.
- **Four Never-Overridable Hard Floors:** Zero crashes/soft-locks, zero lost saves/migrations, zero determinism/multiplayer desyncs, and zero half-finished player-visible replacements.
- **Honesty, Quota Resilience & Clean Exits:** Never wait for Founder reviews or playtests; stamp un-playtested milestones **`"not confirmed by people"`**. Use Claude selectively via `<6k`-token strategic dossiers when quota allows; keep building seamlessly on the strongest available Gemini when Claude is out. Work inside this repo folder, never force-push `main`, and exit every round cleanly in one of three valid ways: *(1) game improved & merged green*, *(2) idea disproved & dropped with why*, or *(3) time/quota ran out with state cleanly saved and `main` untouched*. Stop ONLY for `studio/HALT`, `"paused": true` in `studio/STUDIO_STATE.json`, spend above `\$0`, or public store/legal releases.
