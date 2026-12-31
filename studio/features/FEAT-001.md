# FEAT-001 — v0.1 Deterministic Simulation Core & Minimal Sunlit Web Runner

- **Round:** `ROUND-001` · **Branch:** `round/r001-v01-sim-core`
- **Version / Mode:** `v0.1` (`Making`) — *not confirmed by people*
- **Owner:** Product Lead (pre-implementation brief; delete on landing per `studio-round-cycle`)
- **Version Question (`studio/ROADMAP.md`):** *Can we deterministically run, replay, film, and inspect any session from commit one?*

---

## 1. What a Player Sees, Feels & Pays Attention To

Launching `apps/web` presents a crisp, playable, sunlit foundation slice anchored to `studio/ROOT_ASK.md` and `studio/GAME_DESIGN.md`—never dark or melancholy:

- **Sunlit Kiln-Craft Arena:** Warm daylight over a **darker kiln-baked terracotta / weathered limestone floor** (low visual noise, zero friendly persistent floor puddles) so foreground silhouettes and crimson danger rings pop cleanly.
- **Hero & 2 Starting Guardians:** A clearly distinguishable Hero plus two Guardians maintaining **360° perimeter coverage**, with a readable **Charging Chorus Light** sweeping down the line so the core spatial silhouette and charge signal are immediately legible in screenshots and headless clips.
- **Test Threats & Actions:** Simple edge-in **perimeter test swarmers** and **crimson danger-ring telegraph dummies** exercising collision, spacing, and ground-telegraph contrast, alongside a responsive **Strike** trigger, **pause**, and **instant restart**.
- **Controller-First Input:** Keyboard **and** gamepad control from day one with no mouse-only dead ends and zero in-game feel-flag buttons.
- **Diagnostic Replay Readout (`v0.1` runner only):** Compact live replay record/playback controls and current state-hash readout so determinism, playback, and cross-engine verification work directly against the running app. *(Development-stage runner surface only; later player-facing UI removes raw hash/replay chrome per `studio/TECH_DEFAULTS.md`.)*

**Attention Cost:** Minimal—move, observe the charge light, trigger Strike, pause/restart. Zero drafting trays, tooltip walls, or shop UI enter `v0.1`.

**Simplified / Retired Alongside This:** Cleanly retire and replace `packages/sim-core/smoke.test.mjs` (the `v0.0` Mulberry32 stub) with compiled `packages/sim-core` determinism, serialization, and replay tests so no duplicate stub remains beside the real core.

---

## 2. Scope Discipline & Explicit Non-Goals

Keep this round tightly focused on deterministic foundations and a bare sunlit playable slice:

- **In Scope:** Pure headless TypeScript `packages/sim-core` (`math-det`, purity lint bans, versioning, serialization, hashing, replay execution, `RenderState`), compiled workspace tests replacing `smoke.test.mjs`, and minimal sunlit `apps/web` runner consuming `RenderState` (rendering choice stays decoupled from `sim-core` for later Three.js stylized 2.5D migration).
- **Out of Scope (Do Not Pull Forward):**
  - **`v0.2`:** Hero Cracks lose-state balance, Thrower/Heavy AI and shatter-swing interrupt tuning, XP/Gold pickup pacing, Idle-Hero/No-Band canary tuning, and WebAudio feel/capture (audio remains **`"unjudged"`** until `v0.2`).
  - **`v0.3`:** Level-Up 5-card payload slotting & live preview, Hot Kilns, Crisis Reheat, Guardian Pieces & Gild-Fusing, Sideboard Shelf, Gold/Shard economy, Map 1 device, Minute-0 Boss.
  - **`v0.4`:** Final rigged Blender/3D SUNGLAZE visuals, open translucent glaze-cores, Hearthstone-caliber portraits, VFX overdraw polish, and the 10-second motion clip vs. rivals.
  - **`v0.5+`:** Full solo Map 1 content, persistent `save_version: 1` meta-save UI, WebSocket lockstep server (`v0.6`), multi-map demo (`v0.7`), Electron/Steamworks (`v0.8`).
- **IP & Visual Guardrails (`studio/DECISIONS.md`):** Zero WoW/Blizzard IP, zero generic Greek temple columns, zero use of the word "kintsugi", white glaze strictly as trim, no mundane gold unit trim (reserve molten gold for future Gild-Fusing; the Chorus charge reads as a luminous charge light). Any non-procedural asset added must be recorded immediately in `studio/ASSETS.md`.

---

## 3. Public Contracts (`packages/sim-core`)

`packages/sim-core` stays pure headless TypeScript with **zero DOM, renderer, audio, or network imports** and deterministic ECMAScript-portable execution across JS engines:

- **`SIM_PROTOCOL_HASH`:** Deterministic protocol/version identifier representing simulation rules, math, input encoding, and state schema. Embedded in replays (and future lockstep rooms) so mismatched builds reject loudly rather than silently desyncing.
- **`math-det`:** Dedicated deterministic math module providing a seeded PRNG (replacing the `v0.0` stub) and portable deterministic `sin`, `cos`, `exp`, `pow`, and `atan2` (avoiding engine-divergent native math). Paired with static purity lint bans inside `packages/sim-core` prohibiting `**`, `Math.random`, raw `Math.sin`/`cos`/`tan`/`exp`/`pow`/`atan2`, `Date.now`, `performance.now`, and non-total-order sorts.
- **`SimInputFrame`:** Canonical per-tick input snapshot (movement intent, Strike trigger, pause/restart control intents; slot-extensible for future co-op without adding networking now) shared identically across keyboard, gamepad, tests, and replays.
- **`SimState`:** Complete authoritative simulation state (tick, PRNG state, run/pause status, Hero, 2 starting Guardians & Chorus charge line, perimeter test swarmers, crimson telegraph dummies, minimal counters) free of renderer/DOM references or nondeterministic values.
- **`RenderState`:** Pure, renderer-agnostic snapshot projected from `SimState` carrying everything needed to draw the sunlit arena, entities, Chorus charge indicator, and crimson danger rings—preserving the one-way boundary before `v0.4` rendering scales.
- **`ReplayLog`:** Versioned, JSON-serializable replay envelope carrying `SIM_PROTOCOL_HASH`, initial seed, ordered `SimInputFrame` stream, and optional verification checkpoints/final hash. Rejects version mismatches explicitly.
- **`stepSim`:** Pure fixed-timestep transition advancing `SimState` from a `SimInputFrame` with zero wall-clock reads, zero unseeded randomness, and no hidden mutation leaks across snapshots.
- **`computeStateHash`:** Canonical deterministic digest over `SimState` for per-tick cross-engine comparison (V8 Node vs. Chromium/WebKit/Gecko) and regression replay checks.
- **`serializeState`:** Lossless deterministic serialization of `SimState` (including exact PRNG state and tick) supporting replay checkpoints and future mid-run co-op reconnects.
- **`deserializeState`:** Strict inverse of `serializeState` validating structure and protocol compatibility; invalid or mismatched payloads fail loudly, and round-tripped state continues producing bit-exact subsequent `stepSim` hashes.
- **`runReplay`:** Pure headless executor running a `ReplayLog` through `stepSim`, rejecting `SIM_PROTOCOL_HASH` mismatches cleanly and returning deterministic replay results (final state/hash plus verification status for tooling and `apps/web` playback).

---

## 4. Upfront Expected Check Shifts & Write Firewall

Active `studio/ratchets.json` currently has **zero `earned_ratchets`** (`[]`). Only the four never-overridable Hard Floors apply:

| Check ID | Expected Status / Shift | Notes |
| :--- | :--- | :--- |
| `hard_floor.zero_crashes_or_softlocks` | **Hold (pass)** | Clean build/run in Node and browser; pause/restart safe; malformed/mismatched replays fail cleanly without crashing. |
| `hard_floor.lossless_saves_and_migrations` | **Hold (contract-level)** | `save_version: 1` persistent meta-saves are deferred until progression exists; `serializeState`/`deserializeState` and `ReplayLog` enforce lossless round-trips and strict protocol checks. |
| `hard_floor.bit_exact_determinism_and_sync` | **Strengthen / newly exercised** | Upgrades from `v0.0`'s single-file PRNG smoke stub to full fixed-step sim, `math-det`, purity lint bans, hashing, serialization round-trips, and replay playback. Cross-engine browser matrix lands in `ROUND-002`. |
| `hard_floor.zero_half_migrated_player_surfaces` | **Hold (pass)** | `packages/sim-core/smoke.test.mjs` is retired cleanly in favor of compiled tests; `apps/web` presents one coherent sunlit surface. |

- **Expected `studio/ratchets.json` changes:** **None** (no ratchet loosening, revision, or retirement). Any unexpected trip must follow the zero-prose, zero-metric 3-field stub defined in `studio/ops/ratchet_review_request.schema.json`.
- **Write Firewall Split (`ROUND-001` vs. `ROUND-002`):**
  - `scripts/land.sh` forbids modifying protected gate/instrument files alongside game/app code. `ROUND-001` MUST **NOT** touch `scripts/check.sh`, `scripts/land.sh`, `packages/verify/*`, `studio/ratchets.json`, or `studio/ops/ratchet_review_request.schema.json`.
  - **`scripts/check.sh` and `packages/verify/*`** (purity lint gate, compiled replay/determinism suite, Replay Vault, cross-engine checks, headless clip capture) MUST land separately in **`ROUND-002`** on a **stacked protected branch owned by `instrument-keeper`**. *(Note: `studio/ROADMAP.md` line 25 still groups `scripts/check.sh` with `ROUND-001`; reconcile that line when updating `ROADMAP.md`.)*

---

## 5. Verification & Completion Intent

- Compiled `packages/sim-core` enforces purity lint bans, passes deterministic replay, `serializeState`/`deserializeState` round-trip, and `SIM_PROTOCOL_HASH` mismatch-rejection tests with `smoke.test.mjs` removed.
- `apps/web` builds and plays smoothly in headless Chrome/Playwright over sunlit terracotta with Hero, 2 perimeter Guardians, visible Charging Chorus Light indicator, test swarmers, crisp crimson danger-ring dummies, Strike, pause/instant restart, keyboard + gamepad input, and working live replay record/playback/hash readout.
- Outside-repo blind visual inspection confirms sunlit neutral-vibrant mood (not dark/melancholy) and clean Hero/Band/enemy/danger-ring separation; audio stays explicitly **`"unjudged"`**.
- Keep this brief on the branch while open and delete it on landing per `studio-round-cycle`.

---

## 6. `v0.0` Gate Status & Open Runtime Caveats

Non-Founder `v0.0` checks are **partially verified — do not falsely stamp `v0.0` fully graduated yet**:

- **Confirmed (`ROUND-000`):** `scripts/land.sh` write firewall and `studio/ROOT_ASK.md` lock, 3-field ratchet review schema, blind outside-repo vision judging via `view_file`, `packages/sim-core/smoke.test.mjs`, silence alarm dispatch, and interactive Gmail delivery.
- **Confirmed (`ROUND-001` boot):** `.agents/environment.json` auto-boot confirmed by timestamps.
- **Still Unverified / Blocked (Non-Founder):**
  1. **`AGY_UNATTENDED=unset`** in this run — unattended email delivery (`send` / `send-self` vs. `gh release create` + `create-draft` under `AGY_UNATTENDED`) remains unverified.
  2. **Direct `git push origin main` returned proxy HTTP 403** while `round/*` push succeeds — autonomous direct landing to `main` via `scripts/land.sh` is currently blocked/unverified in this runtime (investigate or establish a sanctioned PR merge path; never bypass protections).
  3. **`swarm` tool absent** in this runtime — parallel swarm-board workers are unavailable here; isolated `.agents/agents/*` subagent delegation serves as the fallback per `studio-round-cycle`.
  4. **Scheduled `Pro` model tier** was not separately confirmed in telemetry provided to this brief — verify and log in `studio/TECH_DEFAULTS.md` once observed.
- **Founder-Only (Non-Blocking per `studio/ROADMAP.md` §5):** Confirm arrival of `ROUND-000` boot email, silence-alarm test email, and one unattended run email after activating the cloud schedule.

**Sequencing Ruling:** Proceed with `ROUND-001` on `round/r001-v01-sim-core`—deterministic core and web runner work do not depend on `AGY_UNATTENDED` email or `swarm`—while keeping `v0.0`'s open runtime checks visibly flagged until resolved.
