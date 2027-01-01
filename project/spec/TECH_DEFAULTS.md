# Technical One-Way Doors, Strong Defaults & Verified Platform Realities

> One-Way Doors are locked before building on them. Strong Defaults give way to evidence: update them here and record why in `project/state/DECISIONS.md`. Verified runtime and platform realities live in Layer 1 at `studio-os/PLATFORM.md` so no session repeats an already-discovered trap.

---

## 1. Six One-Way Technical Doors (Get Right From Commit 1)

1. **Deterministic JS Simulation Core (`game/packages/sim-core`)**
   - Pure headless TypeScript: zero DOM, renderer, audio, or network imports.
   - Dedicated `math-det` module (seeded PRNG + deterministic `sin/cos/exp/pow/atan2`, since ECMAScript guarantees bit-exact `+ - * / sqrt` across engines but NOT trig/pow, and V8's `**` can disagree with itself).
   - **Unified Purity Lint (`game/checks/lint-sim-core.mjs`):** Bans `**`, `Math.random`, raw transcendentals, `Date`/`performance`, non-total-order sorts (`.sort`/`.toSorted`/computed `['sort']`), `globalThis`, `crypto`, `Intl`, `structuredClone`, `queueMicrotask`, and non-relative imports inside `game/packages/sim-core/src/`.
   - **Authoritative State vs. Cosmetic `SimEvents`:** Keep cosmetic FX (particles, hex colors, screen shake, hit flash) strictly out of `SimState` and `computeStateHash()`. Emit typed authoritative `SimEvents` each tick so visual/audio polish never breaks determinism or replay hashes.
   - **Auto-Computed `SIM_PROTOCOL_HASH`:** Compute `SIM_PROTOCOL_HASH` deterministically from canonical JSON of `SIM_PROTOCOL_VERSION`, catalogs, and balance constants so any balance edit automatically invalidates stale locks—never hand-typed descriptor strings.
   - **Scale-Ready Core & Lossless Snapshots:** Use deterministic fixed-cell spatial hashing and zero-alloc `O(N)` targeting for 500–1,000 enemies, and keep `deserializeState(serializeState(state))` passing `assert.deepStrictEqual(restored, state)`.
   - **Real Static Typechecking & Cross-Engine Parity:** Enforce strict `tsc --noEmit` (`game/tsconfig.base.json`) and bit-exact **Node V8 ↔ WebKit ↔ Firefox** replay parity in `.github/workflows/ci-online.yml` (via `game/checks/ci-online.sh`), alongside offline Node V8 ↔ Chrome 158 V8 parity in `studio-os/scripts/check.sh` (`game/checks/check-game.sh`).
2. **ONE Netcode Model Across All Platforms: Relay-Ordered Input Lockstep over WebSocket**
   - Single codebase works across **Discord Activities** (WebSocket allowed, WebRTC blocked), **Web browsers**, and **Steam**, enabling cheap cross-play without maintaining two sync stacks.
   - Model `players: PlayerState[]` + `localPlayerId` + per-entity `ownerPlayerId` early (solo = 1-element array `[player0]`) so co-op does not require rewriting Heroes, Maps, or Draft state later.
   - Batch inputs at **10–15 Hz** (~1.5–3 KB/s/player) and multiplex rooms per relay instance; keep local feel snappy via small input delay + **cosmetic self-prediction** (adding rollback only if testing shows it is needed).
3. **Version-Matched Sessions**
   - Rooms are keyed to auto-computed `SIM_PROTOCOL_HASH`. Mismatched builds show a clean "update required" message—never silent desyncs.
4. **Local-First Versioned Saves + Identity-Link Envelope**
   - Schema-versioned local saves (`SaveEnvelope { save_version: 1, local_profile_id, ... }`) with lossless forward migrations and JSON export/import (Safari can evict unvisited site storage after 7 days), allowing future Steam/Discord identity linking without progress loss.
5. **Controller-First Draft & HUD Architecture**
   - Level-Up payload trays, Hot Kiln rolling, Sideboard management, Chorus reordering, and Title/Pause/End screens use a real **2D focus-zone state machine** supporting **gamepad (Steam Deck) + keyboard + mouse** equally, with modal-gated hotkeys (no accidental mid-run wipe keys), verified via real-input E2E in `game/checks/verify-browser.py`.
6. **Renderer Follows Art (`RenderState` Boundary)**
   - `sim-core` emits pure renderer-agnostic `RenderState` + `SimEvents`, consumed behind clean **`ArenaRenderer`** and **`PortraitProvider`** interfaces so `game/apps/web` never couples gameplay/UI to one graphics backend.
   - Default renderer: **zero-dep WebGL2 2.5D stylized cel/glaze/lighting shaders + baked `$0` sprite/portrait atlases** (retiring both 20,000-LOC procedural Canvas 2D Bezier monoliths and unverified offline npm `Three.js` assumptions). Verified offline today in headless Chrome 158 (`webgl2: true`, `webgl1: false`), and judged blind against external mood/rival references before scaling content.

---

## 2. Reversible Strong Defaults

- **Desktop Packaging:** **Electron** (pinned version + isolated Steam platform interface + overlay smoke test per release, deferred until `v0.7`) over Tauri.
- **Full Spatial Multi-Tier Bot Matrix (`game/checks/eval-bots.mjs`):** Evaluate economy, difficulty, and pacing directly on full spatial `sim-core` across skill tiers (`afk_idle`, `no_band_kiter`, `casual_novice`, `skilled_synergy` positive winnability canary, `random_drafter` Draft-Impact Swap control)—never rely on hardcoded abstract approximations.
- **Protocol-Invariant Verification + Compact `protocol-lock.json`:** Generate deterministic replays on the fly covering every player command with semantic state-mutation assertions + `deepStrictEqual` round-trips, paired with a `~2 KB` `game/packages/sim-core/protocol-lock.json` (co-located with sim rules for atomic updates while protected `game/checks/verify-replay-vault.mjs` enforces complete golden traces and exact hashes)—eliminating multi-MB JSON replay vaults and 3-PR dual-vault ceremony.
- **Performance Targets:** Steam Deck, integrated-GPU laptop, and mid-range phone later; watch **500–1,000 enemy spatial scaling** and **4-player VFX overdraw** via WebGL2 instancing and live `rAF` frame-time p95/p99 sensors.
- **AI Asset License Hygiene:** Keep generators in `game/content/recipes/`, shipped baked assets in `game/content/baked/`, scratch tries in gitignored `game/content/drafts/`, and log every shipped or reference visual/audio/font asset immediately in `game/content/ASSETS.md` with exact source/tool/terms. Commercial licensing (including EU/UK) and Steam AI-disclosure attestation belong **strictly to the Founder**.

---

## 3. Verified Platform Realities

Primary-verified cloud VM, browser, CI, and sensory realities moved to Layer 1 at **`studio-os/PLATFORM.md`** so they stay 100% reusable across games and appendable on any round without a standalone protected PR. Read `studio-os/PLATFORM.md` before assuming offline tooling, WebGL, GitHub release upload, or agent sensory capabilities.
