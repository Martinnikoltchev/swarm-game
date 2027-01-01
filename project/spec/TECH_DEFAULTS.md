# Technical One-Way Doors, Strong Defaults & Verified Platform Realities

> One-Way Doors are locked before building on them. Strong Defaults give way to evidence: update them here and record why in `studio/DECISIONS.md`. Verified runtime and platform measurements live in Section 3 so no session repeats an already-discovered trap.

---

## 1. Six One-Way Technical Doors (Get Right From Commit 1)

1. **Deterministic JS Simulation Core (`packages/sim-core`)**
   - Pure headless TypeScript: zero DOM, renderer, audio, or network imports.
   - Dedicated `math-det` module (seeded PRNG + deterministic `sin/cos/exp/pow/atan2`, since ECMAScript guarantees bit-exact `+ - * / sqrt` across engines but NOT trig/pow, and V8's `**` can disagree with itself).
   - **Unified Purity Lint (`packages/verify/lint-sim-core.mjs`):** Bans `**`, `Math.random`, raw transcendentals, `Date`/`performance`, non-total-order sorts (`.sort`/`.toSorted`/computed `['sort']`), `globalThis`, `crypto`, `Intl`, `structuredClone`, `queueMicrotask`, and non-relative imports inside `packages/sim-core/src/`.
   - **Authoritative State vs. Cosmetic `SimEvents`:** Keep cosmetic FX (particles, hex colors, screen shake, hit flash) strictly out of `SimState` and `computeStateHash()`. Emit typed authoritative `SimEvents` each tick so visual/audio polish never breaks determinism or replay hashes.
   - **Auto-Computed `SIM_PROTOCOL_HASH`:** Compute `SIM_PROTOCOL_HASH` deterministically from canonical JSON of `SIM_PROTOCOL_VERSION`, catalogs, and balance constants so any balance edit automatically invalidates stale locks—never hand-typed descriptor strings.
   - **Scale-Ready Core & Lossless Snapshots:** Use deterministic fixed-cell spatial hashing and zero-alloc `O(N)` targeting for 500–1,000 enemies, and keep `deserializeState(serializeState(state))` passing `assert.deepStrictEqual(restored, state)`.
   - **Real Static Typechecking & Cross-Engine Parity:** Enforce strict `tsc --noEmit` (`tsconfig.base.json`) and bit-exact **Node V8 ↔ WebKit ↔ Firefox** replay parity in `.github/workflows/ci-online.yml`, alongside offline Node V8 ↔ Chrome 158 V8 parity in `scripts/check.sh`.
2. **ONE Netcode Model Across All Platforms: Relay-Ordered Input Lockstep over WebSocket**
   - Single codebase works across **Discord Activities** (WebSocket allowed, WebRTC blocked), **Web browsers**, and **Steam**, enabling cheap cross-play without maintaining two sync stacks.
   - Model `players: PlayerState[]` + `localPlayerId` + per-entity `ownerPlayerId` early (solo = 1-element array `[player0]`) so co-op does not require rewriting Heroes, Maps, or Draft state later.
   - Batch inputs at **10–15 Hz** (~1.5–3 KB/s/player) and multiplex rooms per relay instance; keep local feel snappy via small input delay + **cosmetic self-prediction** (adding rollback only if testing shows it is needed).
3. **Version-Matched Sessions**
   - Rooms are keyed to auto-computed `SIM_PROTOCOL_HASH`. Mismatched builds show a clean "update required" message—never silent desyncs.
4. **Local-First Versioned Saves + Identity-Link Envelope**
   - Schema-versioned local saves (`SaveEnvelope { save_version: 1, local_profile_id, ... }`) with lossless forward migrations and JSON export/import (Safari can evict unvisited site storage after 7 days), allowing future Steam/Discord identity linking without progress loss.
5. **Controller-First Draft & HUD Architecture**
   - Level-Up payload trays, Hot Kiln rolling, Sideboard management, Chorus reordering, and Title/Pause/End screens use a real **2D focus-zone state machine** supporting **gamepad (Steam Deck) + keyboard + mouse** equally, with modal-gated hotkeys (no accidental mid-run wipe keys), verified via real-input E2E in `verify-browser.py`.
6. **Renderer Follows Art (`RenderState` Boundary)**
   - `sim-core` emits pure renderer-agnostic `RenderState` + `SimEvents`, consumed behind clean **`ArenaRenderer`** and **`PortraitProvider`** interfaces so `apps/web` never couples gameplay/UI to one graphics backend.
   - Default renderer: **zero-dep WebGL2 2.5D stylized cel/glaze/lighting shaders + baked `$0` sprite/portrait atlases** (retiring both 20,000-LOC procedural Canvas 2D Bezier monoliths and unverified offline npm `Three.js` assumptions). Verified offline today in headless Chrome 158 (`webgl2: true`, `webgl1: false`), and judged blind against external mood/rival references before scaling content.

---

## 2. Reversible Strong Defaults

- **Desktop Packaging:** **Electron** (pinned version + isolated Steam platform interface + overlay smoke test per release, deferred until `v0.7`) over Tauri.
- **Full Spatial Multi-Tier Bot Matrix (`packages/verify/eval-bots.mjs`):** Evaluate economy, difficulty, and pacing directly on full spatial `sim-core` across skill tiers (`afk_idle`, `no_band_kiter`, `casual_novice`, `skilled_synergy` positive winnability canary, `adversarial_exploiter`)—never rely on hardcoded abstract approximations.
- **Protocol-Invariant Verification + Compact `protocol-lock.json`:** Generate deterministic replays on the fly covering every player command with semantic state-mutation assertions + `deepStrictEqual` round-trips, paired with a `~2 KB` `packages/verify/protocol-lock.json` (version, hash, seed hashes)—eliminating multi-MB JSON replay vaults and 3-PR dual-vault ceremony.
- **Performance Targets:** Steam Deck, integrated-GPU laptop, and mid-range phone later; watch **500–1,000 enemy spatial scaling** and **4-player VFX overdraw** via WebGL2 instancing and live `rAF` frame-time p95/p99 sensors.
- **AI Asset License Hygiene:** Log every shipped or reference visual/audio/font asset immediately in `studio/ASSETS.md` with exact source/tool/terms. Commercial licensing (including EU/UK) and Steam AI-disclosure attestation belong **strictly to the Founder**.

---

## 3. Primary-Verified Platform Realities (Updated 2027-01-01 — Studio v2.1)

- **Root `AGENTS.md` Auto-Loads:** Antigravity Remote Agents automatically load repo-root `AGENTS.md` and show the repo slug on every session. Keep `AGENTS.md` and `.agents/**` **100% game-agnostic** so zero game-specific design leaks into blind judges; record baseline auto-loaded context honestly on judge verdicts.
- **Cloud Scheduled Automations & VM Bootstrap:** Scheduled runs boot a **fresh, stateless cloud VM** cloned from GitHub even when the Founder's laptop is closed. `.agents/environment.json` (`{"install": "bash scripts/setup-env.sh"}`) auto-runs on boot (~1.6s) and configures multi-branch fetch (`main` + `round/*`). Automations start **Paused** until verified via `Run Now` and toggled on.
- **Offline Cloud VM DNS vs. Online GitHub Actions CI (`.github/workflows/ci-online.yml`):**
  - Preinstalled in cloud VMs: `git`, `node v22` (with built-in `module.stripTypeScriptTypes`), `pnpm`, `python3 3.12`, `jq`, `/usr/bin/google-chrome 158`, Python `playwright` (Chrome only), `gh`, `gmail`.
  - **Blocked / absent in offline cloud VMs:** Outbound DNS blocks **`registry.npmjs.org`** (`tsc`, `three`), **`blender`**, **`ffmpeg`**, and rival store pages; `pnpm` with a `packageManager` field can hang offline. Local workspace therefore stays **zero external npm dependencies** (`scripts/build.mjs` + browser `<script type="importmap">`).
  - **Online CI solution:** Real **`tsc --noEmit`** (against `packages/sim-core/tsconfig.json` and `apps/web/tsconfig.json` extending `tsconfig.base.json`) and **true Node V8 ↔ Playwright WebKit ↔ Playwright Firefox cross-engine determinism parity** run online in **`.github/workflows/ci-online.yml`** (~1–2 min/PR, well under GitHub Free's 2,000 free min/month).
- **`uploads.github.com` Blocked in Cloud VMs:** Outbound `uploads.github.com` is DNS/HTTP-401 blocked inside cloud VMs. **Never attempt `gh release upload` from cloud VMs** (it fails and leaves GitHub Releases with `assets: []`). Store Window/Reel images and runnable archives via **GitHub Actions workflow artifacts** or a **clean-worktree orphan archive branch that strictly verifies zero `node_modules` / untracked junk**, linking cleanly from the tagged Release notes.
- **Headless Chrome 158 WebGL Capabilities:** Probed live in the cloud VM: headless Chrome 158 reports **`webgl2: true`, `webgl1: false`** (software WebGL2 works offline out of the box; WebGL1 contexts return `null`). Always target WebGL2.
- **Private GitHub Free Tier & Single Audited PR Merge Path:** Private repos on GitHub Free block branch protection and rulesets (`HTTP 403`), and Antigravity's outbound git proxy returns `HTTP 403` on direct `git push origin main`. Therefore `scripts/land.sh` uses **one single audited PR merge path** (`gh pr merge --merge --delete-branch`) after all trusted checks pass—never bypassing PRs via direct `HEAD:main` pushes and always pruning merged `round/*` branches.
- **Cloud Automation Delegation & Subagent Sandbox Boundaries:** Cloud Automations do **NOT** expose the `swarm` tool, and custom subagents (`.agents/agents/*`) are **read-only without shell or file-write tools**. The main coordinator writes files and runs shell commands while delegating read-only strategy, arbitration, review, and blind judging to isolated `.agents/agents/*` subagents (use `swarm` only if explicitly available in an interactive session). Mechanically record active `model` and `AGY_UNATTENDED` state in every round (`studio/LOG.md`). Unattended `AGY_UNATTENDED` email delivery remains unverified until the first live scheduled run confirms receipt.
- **What Agents Can Really Sense (Objective Telemetry vs. `"unjudged"` Feel):**
  - **See (Confirmed):** Blind judges viewing neutral PNGs staged via `packages/verify/stage-blind.py` (data-bytes-only copies, zero burned-in headers) accurately spot visual, layout, and cohesion flaws. Always include external benchmarks (`studio/references/concept_sunglaze_mood.jpg` + shipped rivals) rather than self-A/B alone.
  - **Play & Layout (Confirmed):** Playwright + Chrome 158 drives real keyboard, mouse, and mocked gamepad E2E across `1280×800` & `1920×1080`, verifies zero overlap/clipping and live `rAF` frame pacing, and confirms Node V8 ↔ Chrome V8 parity (with WebKit/Firefox in `ci-online.yml`).
  - **Hear (`"unjudged"` subjectively):** `view_file` audio perception on `.wav` files is unreliable across models. Run deterministic acoustic DSP telemetry (peak, clipping %, LUFS/RMS, voice drops over the live voice-capped mixer) as an objective sanity gate while keeping subjective ceramic timbre/music/mix feel **`"unjudged"`** until genuine audio sensing or human listening confirms it.
  - **Continuous 60 Hz Motion (`"unjudged"` subjectively):** `view_file` displays animated `.webp` as a single static frame (`t=0.0s`). Track live `rAF` p95/p99 and uniform un-cherry-picked contact sheets objectively while keeping continuous 60 Hz motion/hitstop feel **`"unjudged"`** until multi-frame video perception exists.
