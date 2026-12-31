# FEAT-001 — Deterministic Simulation Core & Minimal Playable Runner (`ROUND-001`)

> **Status:** Pre-implementation brief (ephemeral; delete on landing once `ROUND-001` lands, moving any durable rulings to `studio/DECISIONS.md` / `studio/TECH_DEFAULTS.md` / `studio/ROADMAP.md`).
> **Branch:** `round/r001-sim-core-and-runner` · **Base:** `main` (`405f061`, `ROUND-000`) · **Build Stamp:** `"not confirmed by people"` · **Audio:** `"unjudged"`
> **Roadmap Slot:** Active Version Priority Stack #1 (`v0.1` — *Making*)

## 1. Product Lead Ruling: `v0.0` Stays Pending While `v0.1` Opens in Parallel

`v0.0` does **not** graduate in `ROUND-001`. Its player question asks whether an *unattended cloud session* can build, capture, blindly judge, land via `scripts/land.sh`, and report cleanly—yet this boot session surfaced three unverified unattended realities: `AGY_UNATTENDED=unset`, no `swarm` tool declared (custom subagents via `invoke_subagent` only), and HTTP 403 on direct `git push origin main` (while `round/*` push succeeded). Graduation also requires a fresh outsider verdict rather than self-certification.

Per `studio/ROOT_ASK.md` (no waiting on Founder gates to keep building), **`v0.1` opens in parallel** right now while `v0.0` remains marked **`Pending Unattended Gate`** until one live unattended scheduled run confirms email delivery/fallback, `main` landing/PR mechanics, and a fresh outsider check.

## 2. What a Player (and Future Sessions) Will Notice

Until now, the repository only contained a 36-line PRNG script (`packages/sim-core/smoke.test.mjs`) with nothing to move, play, or film. After `ROUND-001`, anyone opening the web build meets a bright, responsive, self-contained **first playable slice**:

- You steer a sunlit ceramic Hero across a darker kiln-baked terracotta floor (WASD, arrow keys, or gamepad), surrounded by **two autonomous starter guardians** holding 360° perimeter coverage.
- Basic **Swarmers** push in from the edges toward your Hero, giving immediate spatial pressure from the opening seconds.
- A visible **Charging Chorus light** runs down your two-guardian line; pressing **Strike** unleashes your Hero's blow plus whichever guardians the light has reached, firing from their own perimeter lanes rather than dogpiling cleared ground.
- Taking hits visibly adds **Hero Cracks** leading to a clear lose state and **instant restart**—making a full start-to-finish test run playable, replayable, and filmable.
- Under the hood, future sessions gain a **trustworthy deterministic foundation**: identical seeds and inputs replay identically, serialize cleanly with schema/protocol versioning, and stream pure `RenderState` snapshots that keep simulation decoupled from rendering.

## 3. Scope Boundaries (In `ROUND-001` vs. Deferred)

**In `ROUND-001`:**
- **Verified Runtime Facts & Idempotent Bootstrap:** Record exact boot facts in `studio/TECH_DEFAULTS.md` (`.agents/environment.json` auto-ran `scripts/setup-env.sh` leaving duplicate `credential.https://github.com.helper` entries in `.git/config`, causing re-runs to exit 5; `AGY_UNATTENDED=unset`; no `swarm` tool—`invoke_subagent` used; direct `git push origin main` returned HTTP 403 while `git push origin HEAD:refs/heads/round/*` succeeded—verify landing/PR path at land time). Fix `scripts/setup-env.sh` idempotency (`--unset-all` or equivalent before setting helper; note `setup-env.sh` is outside `scripts/land.sh`'s protected firewall).
- **Bare Deterministic TypeScript `packages/sim-core`:**
  - `math-det` module (Mulberry32 PRNG + deterministic `sin`/`cos`/`pow`/`exp`/`atan2` approximations; zero `**` or raw nondeterministic `Math.*` calls).
  - Static lint ban script enforcing no forbidden nondeterministic APIs inside `packages/sim-core/src` (`**`, `Math.random`, raw `Math.sin`/`cos`/`tan`/`exp`/`pow`/`atan2`, `Date.now`, `performance.now`, non-total-order sorts).
  - `serializeState()` / `deserializeState()` carrying `save_version` and `sim_protocol_hash`.
  - Exact replay record/verify runner keyed by `sim_protocol_hash`.
  - Pure, renderer-agnostic `RenderState` snapshot emitter (zero DOM, renderer, audio, or network imports).
- **Minimal Playable `packages/web` Canvas2D Runner:**
  - Disposable `v0.1` view layer strictly consuming `RenderState` (never inventing sim outcomes).
  - Sunlit Mediterranean terracotta palette baseline (darker baked terracotta floor, crisp crimson threat cues, saturated glaze silhouettes, white as accent trim only, **no mundane gold**—gold stays reserved for future 3-piece Gild-Fusing; Charging Chorus light renders pale ivory-amber glint rather than gilded merge trim).
  - Complete minimal loop: WASD/arrow/gamepad movement, Charging Chorus Strike, 2 starter guardians, edge-in Swarmers, Hero Cracks lose state, and instant restart. Zero external assets (`$0` procedural shapes/system fonts).

**Explicitly Out of Scope (Respecting `scripts/land.sh` Write Firewall & Version Order):**
- **`scripts/check.sh`, `scripts/land.sh`, `studio/ratchets.json`, `studio/ops/ratchet_review_request.schema.json`, and `packages/verify/*` are PROTECTED.** Do NOT touch them in `ROUND-001`. Standalone `ROUND-002` (Instrument Keeper) owns `scripts/check.sh`, cross-engine browser replay CI (Playwright Chromium/WebKit/Gecko), headless clip/Reel capture, rough WebAudio `"unjudged"` probe, and Idle-Hero / No-Band canary bots.
- **Deferred to `v0.2`:** Throwers, Heavies (with shatter-swing interrupts), 2 contrasting bands, guardian shatter/reform polish, sound design, and blind A/B testing of whether the Charging Chorus Light beats a plain cooldown.
- **Deferred to `v0.3–v0.6`:** Level-Up 5-card payloads, Hot Kilns, Gold/Shards/Sideboard, Gild-Fusing, Three.js 2.5D + rigid-jointed Blender/parametric pipeline, co-op WebSocket lockstep, permanent upgrades, and meta-save UI.

## 4. Upfront Expected Check Shifts & Hard-Floor Posture

`studio/ratchets.json` (`schema_version: 1`) currently defines **only the 4 never-overridable hard floors** and **`0` earned ratchets**. `ROUND-001` expects **zero ratchet relaxations** and makes **zero edits** to `studio/ratchets.json`.

- **`hard_floor.bit_exact_determinism_and_sync`:** Directly exercised—identical seeds and recorded inputs must yield identical per-tick hashes, pass static nondeterminism lint bans, and round-trip cleanly across `serializeState()` / `deserializeState()`.
- **`hard_floor.zero_crashes_or_softlocks`:** Runner and sim must survive extended ticks, edge spawns, damage/loss, and repeated instant restarts with zero runtime errors or frozen input states.
- **`hard_floor.lossless_saves_and_migrations`:** State serialization establishes `save_version` and `sim_protocol_hash` cleanly from commit 1 (full persistent meta-save UI arrives later).
- **`hard_floor.zero_half_migrated_player_surfaces`:** Ship one coherent minimal loop with zero broken controls, placeholder shop/menu buttons, or dead HUD labels.

*(If `scripts/land.sh`'s `git push -q origin HEAD:main` fails with HTTP 403 at land time, do NOT bypass or edit `scripts/land.sh` inside `ROUND-001`—document the verified push/PR constraint cleanly and escalate any `scripts/land.sh` change as its own standalone branch.)*

## 5. Player Attention Budget & What Gets Cut / Simplified

- **Attention Cost:** Minimal and immediate—move, read the charging light across your two guardians, press Strike, avoid Swarmers / Hero Cracks, restart. No tooltips, trait charts, currencies, or menus to learn yet.
- **Keep It Lean (Cut Alongside):**
  - **Absorb & delete `packages/sim-core/smoke.test.mjs`:** Fold its Mulberry32 determinism check into `packages/sim-core`'s real test suite so no stale boot probe remains.
  - **No premature 3D or engine bloat:** Canvas2D is intentionally disposable to prove the `RenderState` seam before `v0.4`'s stylized 2.5D commitment.
  - **No fake "feel" buttons or dead UI chrome:** Nothing rendered implies features that do not exist yet.
  - **No unverified audio claims:** If no audio plays, report audio honestly as `"unjudged"`; no silent placeholder audio scaffolding until `ROUND-002` / `v0.2`.

## 6. Acceptance Questions (Evaluate Without Brittle Checklists)

1. **Determinism & Replay Integrity:** Given identical seeds and recorded inputs, does `packages/sim-core` produce bit-exact matching per-tick hashes across repeated runs and after mid-run `serializeState()` → `deserializeState()`, while rejecting forbidden nondeterministic APIs via static lint?
2. **Boundary Cleanliness:** Can `packages/sim-core` compile and run headlessly with zero DOM, renderer, audio, or network imports, and does `packages/web` strictly consume `RenderState` snapshots?
3. **Playable Coherence & First Glance:** From cold launch in a browser, can a player immediately move (keyboard and gamepad), see themselves against the terracotta floor, read their two guardians and the Charging Chorus light, fight edge-in Swarmers, take readable Hero Cracks to a lose state, and restart instantly with zero half-built surfaces?
4. **Runtime Honesty & Firewall Cleanliness:** Does `studio/TECH_DEFAULTS.md` record the verified boot/push/`AGY_UNATTENDED`/`swarm` facts, does `scripts/setup-env.sh` run idempotently twice in a row without exit 5, and does the branch leave all protected gate/instrument paths untouched?
