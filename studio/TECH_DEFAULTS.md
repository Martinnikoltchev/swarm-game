# Technical One-Way Doors, Strong Defaults & Verified Platform Realities

> One-Way Doors are locked before building on them. Strong Defaults give way to evidence: update them here and record why in `studio/DECISIONS.md`. Platform measurements discovered by live sessions belong in Section 3.

---

## 1. Six One-Way Technical Doors (Get Right From Commit 1)

1. **Deterministic JS Simulation Core (`packages/sim-core`)**
   - Pure headless TypeScript: zero DOM, renderer, audio, or network imports.
   - Dedicated `math-det` module (seeded PRNG + deterministic `sin/cos/exp/pow/atan2`, since ECMAScript guarantees bit-exact `+ - * / sqrt` across engines but NOT trig/pow, and V8's `**` can disagree with itself).
   - **CI Lint Ban inside `packages/sim-core`:** Ban `**`, `Math.random`, raw `Math.sin/cos/tan/exp/pow/atan2`, `Date.now`, `performance.now`, and non-total-order sorts.
   - **Cross-Engine Replay CI:** Replay identical seeds + inputs across V8 (Node) and browser engines (Chromium/WebKit/Gecko via Playwright) and compare per-tick state hashes.
   - **Day-1 `serializeState()` / `deserializeState()`:** Powers fast mid-run co-op reconnects and silent deterministic regression replays.
2. **ONE Netcode Model Across All Platforms: Relay-Ordered Input Lockstep over WebSocket**
   - Single codebase works across **Discord Activities** (WebSocket allowed, WebRTC blocked), **Web browsers**, and **Steam**, enabling cheap cross-play without maintaining two sync stacks.
   - Batch inputs at **10–15 Hz** (~1.5–3 KB/s/player) and multiplex rooms per relay instance to keep hosting costs low; keep the relay vendor behind a clean interface with a measured traffic cost model in the repo.
   - **Local Feel:** Small input delay + **cosmetic self-prediction** for local movement/aim/VFX (add rollback only if testing shows it's needed).
3. **Version-Matched Sessions**
   - Rooms are keyed to `sim_protocol_hash`. Mismatched builds show a clean "update required" message—never silent desyncs.
4. **Local-First Versioned Saves + Identity-Link Envelope**
   - Schema-versioned local saves (`save_version: 1`) with lossless forward migrations and an opaque `local_profile_id` so Steam/Discord/cross-platform identity linking attaches later without losing progress.
   - *Web caveat:* Safari can evict unvisited site storage after 7 days; always offer clean save export/import.
5. **Controller-First Draft & HUD Architecture**
   - The Level-Up payload tray (with live strike preview), sideboard, Chorus Order, and Hot Kiln rolling UI is designed for **gamepad (Steam Deck) + keyboard focus navigation FIRST**, layering mouse and future touch on top.
6. **Renderer Follows Art (`RenderState` Boundary)**
   - `sim-core` emits pure renderer-agnostic `RenderState` snapshots. For SUNGLAZE's rigid jointed ceramic guardians in sunlit 2.5D, our default renderer is **Three.js stylized 2.5D** (with procedural Blender `bpy` rigs or parametric rigid geometry), proven early via the **10-Second Motion Clip** before scaling content.

---

## 2. Reversible Strong Defaults

- **Desktop Packaging:** **Electron** (pinned version + isolated Steam platform interface + overlay smoke test per release) over Tauri.
- **Two-Tier Simulation:** Use a **fast abstract economy/draft sim** for broad pool/interest/merge sweeps, and the **full spatial `sim-core`** for hundreds of full runs, behavioral bot matrices, and exact regression replays.
- **Replays as Universal Asset:** Versioned by `sim_protocol_hash`, powering regression tests, desync triage, performance benchmarks, and 10-second motion/blind A/B clips—captured silently under the hood with no in-game reporting UI clutter.
- **Performance Targets:** Steam Deck, integrated-GPU laptop, and mid-range phone later; watch **4-player VFX overdraw** more closely than raw sprite count.
- **AI Asset License Hygiene:** Check EU/UK and commercial terms for any AI art/audio tool before shipping its output (logging every asset in `studio/ASSETS.md`), and make Steam AI disclosure honestly based on final shipped assets.

---

## 3. Primary-Verified Antigravity Platform Realities (Checked 2026-12-31)

- **Root `AGENTS.md` Auto-Loads:** Antigravity Remote Agents automatically load repo-root `AGENTS.md` on every session (no frontmatter needed; keep it short and free of today's game design so it never leaks into blind judges).
- **Cloud Scheduled Automations (`antigravity.google.com`):** Run in the cloud even when the Founder's laptop is closed/offline; each scheduled run boots a **fresh, stateless cloud VM** cloned from the attached GitHub repo. Remote Agents already default to `Always proceed (Turbo)`; new Cloud Automations start **Paused** until verified via `Run Now` and toggled on.
- **VM Bootstrap (Verified `ROUND-001`, 2026-12-31):** `.agents/environment.json` (`{"install": "bash scripts/setup-env.sh"}`) auto-executed on fresh VM boot (~1.6s after clone, confirmed by `.git/HEAD` vs. `/tmp/studio-blind-eval` timestamps).
- **Local VM Toolchain & Offline Constraints (Verified `ROUND-000`/`ROUND-001`, 2026-12-31):** Preinstalled: `git`, `node v22.23.5` (with built-in `amaro` / `module.stripTypeScriptTypes`!), `pnpm 12.21.0`, `python3 3.12.16`, `jq 1.7`, `/usr/bin/google-chrome 158.0.8127.36`, Python `playwright`, global `eslint`/`prettier`, `gcloud`, `/opt/antigravity/bin/gh`, and `/opt/antigravity/bin/gmail`. NOT preinstalled: `tsc`/`vite`/`esbuild`, `ffmpeg`, `blender`, `agy` CLI, `crontab`, or active `systemctl --user`. Outbound DNS to `registry.npmjs.org` is **blocked** in this sandboxed VM, and `pnpm` with a `"packageManager"` field can hang offline—so our `v0.1` workspace uses **zero external npm dependencies**, Node 22 `module.stripTypeScriptTypes` (`scripts/build.mjs`), and browser-native `<script type="importmap">` ESM (`apps/web/dist/`).
- **Git Push Proxy Policy & Clone Refspec (Verified `ROUND-001` / `ROUND-003`, 2026-12-31):** Direct `git push origin main` returns `HTTP/1.1 403 Forbidden` (proxy response), while **`git push origin round/*` AND `gh pr merge --merge` both succeed cleanly (`EXIT=0`)**. Fresh cloud clones default to single-branch fetch (`+refs/heads/main:refs/remotes/origin/main`), hiding `origin/round/*` unless configured (`scripts/setup-env.sh`). Landing/claiming procedure lives in `.agents/skills/studio-round-cycle/SKILL.md`.
- **Multi-Agent Delegation & Sandbox Reality (Verified `ROUND-001`, 2026-12-31):** `AGY_UNATTENDED=unset` in this run, and no `swarm` tool is declared in this runtime—delegate via isolated `.agents/agents/*` subagents (`invoke_subagent`). Note that custom subagent sandboxes (`product-lead`, `blind-game-judge`) expose read/skill/messaging tools without file-write or shell tools, so the main coordinator writes files after receiving Product Lead briefs and blind verdicts. Still unverified until a true scheduled Cloud Automation fires: `AGY_UNATTENDED` email behavior (`send` / `send-self` vs. `gh release create` + `create-draft`) and explicit `Pro` model tier telemetry.
- **What Our Agents Can Really See, Hear, and Play (Verified `ROUND-000`/`ROUND-001`):**
  - **See (Confirmed):** Fresh outside-repo `blind-game-judge` subagents staging PNGs in `/tmp/studio-blind-eval/` stayed blind to repo docs and accurately flagged concrete visual flaws (e.g., `MODE LIVE` vs `Paused` mismatch, jarring focus ring, faint cooldown telegraph, lagging charge bar) via `view_file`.
  - **Play & Cross-Engine Parity (Confirmed `ROUND-001`):** Python `playwright` + `/usr/bin/google-chrome` runs live keyboard input, Pause/Restart, and verified **bit-exact Node V8 ↔ Chrome 158 V8 replay parity** (`proto=36b531ea`, 300 ticks, 10 checkpoints, `hash=ab966e7e`, 0 browser errors). Firefox/WebKit binaries are not yet installed.
  - **Hear (`"unjudged"` — confirmed by `ROUND-004` honesty probe):** Two independent blind judges inspected a real procedural 10s `.wav` rendered from `apps/web/src/audio-synth.ts` via `view_file`. Judge 1 received timestamp markers with no perceivable sound (`"unjudged"`); Judge 2 perceived coarse event cadence/rising chime but could not reliably evaluate ceramic timbre, mix balance, harshness, loudness, or hit-sync. Keep audio craft quality **`"unjudged"`** until acoustic instrumentation or human listening confirms it.
  - **Motion & Continuous Feel (`"unjudged"` — confirmed by `ROUND-007` probe):** `capture-motion.py` renders an animated `10s_motion_preview.webp`, but `view_file` displays `.webp` as a **single static frame** (`t=0.0s`). Keep continuous 60 Hz motion, hitstop, and feel **`"unjudged"`** until genuine multi-frame video perception exists; use PNG contact sheets strictly for spatial/sequence verification.
  - **Opaque Blind Staging (`ROUND-010`):** Custom subagent prompts in this environment auto-load `AGENTS.md` and show the repo slug `Martinnikoltchev/swarm-game` (flag baseline `non-blind` disclosure consistently; zero game design docs leak). Use `packages/verify/stage-blind.py` so eval directory/frame names never leak round, version, or `placebo` labels.
  - **Protocol `v4` (`ROUND-009`):** `SIM_PROTOCOL_VERSION = 4` (`1637e927`) supersedes `v2`/`v3`, covering 3 enemy roles, Hero Cracks lose state, shatter/reform, 2 bands, `chorus`/`flat_cooldown`, `surge_interest` economy, Level-Up Payload Slotting, Hot Kiln rolling/Gild-Fusing/Sideboard, Shop Lock/Freeze, Sell/Refund, `Resonant Stone Pillars`, and `Kiln-Warden` Boss. Bit-exact Node V8 ↔ Chrome 158 V8 parity verified via `scripts/check.sh` (`v04-replay-vault.json`) and `15/15` `self-test.mjs`.
