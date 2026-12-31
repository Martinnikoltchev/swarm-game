# Studio Round State (Single Living Baton)

## Active Version & Round
- **Active Version:** `v0.0` → immediately opening `v0.1` (`Stage 0`) — see `studio/ROADMAP.md` for full Release Arc, Priority Stack, Idea Arbitration Queue, and Capability Horizon.
- **Round:** `ROUND-000` (Studio Autonomy & Model-Tier Smoke Test)
- **Focus:** `finish`
- **What we are trying & why:** Before building `v0.1` (`Stage 0`), verify on a tiny harmless deliverable (`packages/sim-core/smoke.test.mjs`) that: (1) fresh cloud VMs auto-load `AGENTS.md`, discover `.agents/skills/` and `.agents/agents/`, and run `scripts/setup-env.sh`; (2) Cloud Scheduled Automation boots on a high-tier model and runs cleanly non-interactively via `/teamwork` (or cleanly locks `/swarm` fallback if `/teamwork` prompts or leaves the repo); (3) blind Player-Only judge isolation stays clean; (4) the 3-field Blind Ratchet Firewall + `origin/main` baseline repro work mechanically; (5) the 24h GitHub Silence Alarm emails `Martinnikoltchev` on forced failure; and (6) release-note delivery to `martin.nikoltchev@gmail.com` works via `gmail` (or cleanly falls back to GitHub Release + draft if `AGY_UNATTENDED` blocks direct send).
- **Status:** `ready_for_round_000_smoke_test`

## Last Movement
- **Timestamp (UTC):** `2026-12-31T16:45:00Z`
- **Human Confirmation Status:** `not confirmed by people` (initial design, roadmap, and autonomous studio architecture live on `main`; zero playable game code yet)
- **Last Milestone:** Initialized clean-room studio repository on `main` (`AGENTS.md`, `studio/ROOT_ASK.md`, `studio/GAME_DESIGN.md`, `studio/ROADMAP.md`, `studio/RATCHETS.md`, `studio/COMPETITOR_MAP.md`, `studio/TECH_DEFAULTS.md`, `.agents/` roles & skills, and 24h silence alarm).

## Tried, Dropped & Settled Reversals
- **Dark gothic/noir visual directions:** Dropped—too gloomy/melancholy; sunlit League/Hearthstone adventure (*SUNGLAZE*) is locked.
- **Parallel multi-setup prototypes & Founder playtest wait-gates:** Dropped—single evolving build with zero Founder-in-the-loop gates and silent background replay capture (no in-game feedback button UI).
- **Forced hero-target unit dogpiling:** Dropped—in a 360° swarm, dragging guardians onto ground cleared by the Hero's AoE wastes swings and collapses flanks; replaced with 360° role autonomy + **Charging Chorus Light** (focusing Heavy interrupts in range without abandoning perimeter defense).
- **Spammy anywhere-shop pauses & bolted-on TFT trait checklists:** Dropped—replaced by ~3–4 dramatic **Hot Kilns** (with Crisis Reheat) and composable payloads slotted inside guardians.
- **Co-op bench gifting, forced spatial co-op tethers, contrarian reviewer personas, premature pre-play numeric CI bands, and tool-crippled worker silos:** All dropped.

## Weakest Right Now
Zero runnable game code exists yet, and the cloud automation loop has not yet passed `ROUND-000` live on `Martinnikoltchev/swarm-game`. Once `ROUND-000` is green, the #1 risk shifts immediately to **Stage 1 combat feel** (proving the Charging Chorus Light, Hero Cracks, and Heavy shatter-swing interrupts feel genuinely thrilling in plain shapes and rough sound).
