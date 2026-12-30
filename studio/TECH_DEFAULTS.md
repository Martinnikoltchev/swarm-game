# Technical One-Way Doors, Strong Defaults & Verified VM Realities

> One-Way Doors are locked before building on them. Strong Defaults can be overridden with evidence in `DECISION_LOG.md`.

---

## 1. Six One-Way Technical Doors (Get Right Day 1)

1. **Deterministic JS Simulation Core (`packages/sim-core`)**
   - Pure headless TypeScript: zero DOM, renderer, audio, or network imports.
   - Dedicated `math-det` module (seeded PRNG + deterministic `sin/cos/exp/pow/atan2` approximations, since ECMAScript guarantees bit-exact `+ - * / sqrt` across engines but NOT trig/pow, and V8's `**` can even vary internally).
   - **CI Lint Ban inside `packages/sim-core`:** Ban `**`, `Math.random`, raw `Math.sin/cos/tan/exp/pow/atan2`, `Date.now`, `performance.now`, and non-total-order sorts.
   - **Cross-Engine Replay CI:** Replay identical seeds + inputs across V8 (Node) and browser engines (Chromium/WebKit/Gecko via Playwright) and compare per-tick state hashes.
   - **Day-1 `serializeState()` / `deserializeState()`:** Keeps mid-run co-op reconnects fast and powers silent headless regression replays.
2. **ONE Netcode Model Across All Platforms: Relay-Ordered Input Lockstep over WebSocket**
   - Single codebase works identically across **Discord Activities** (WebSocket allowed, WebRTC blocked), **Web browsers**, and **Steam**—enabling cheap cross-play without maintaining two sync stacks.
   - Batch inputs at **10–15 Hz** (~1.5–3 KB/s/player) and multiplex rooms per relay instance to keep hosting costs minimal; keep relay vendor behind an interface with a live measured cost model in the repo.
   - **Local Feel:** Small adaptive input delay + **cosmetic self-prediction** for local movement/aim/VFX (add rollback only if playtests demand it).
3. **Version-Matched Sessions**
   - Rooms are keyed to `sim_protocol_hash` (build hash). Mismatched clients receive a clean "update required" message—never silent desyncs.
4. **Local-First Versioned Saves + Identity-Link Envelope**
   - Versioned local save schema (`save_version: 1`) with lossless forward migrations and an opaque `local_profile_id` so Steam/Discord/cross-platform account linking attaches cleanly later.
   - *Web caveat:* Safari can purge unvisited site storage after 7 days; always offer clean save export/import alongside local storage.
5. **Controller-First Draft & HUD Architecture**
   - The 5-card draft, bench, merge, and roll-down UI is the heart of the game. Design full **gamepad (Steam Deck) + keyboard focus navigation FIRST**, layering mouse and future touch on top.
6. **Renderer Follows Art (`RenderState` Boundary)**
   - `sim-core` emits pure, renderer-agnostic `RenderState` snapshots. Choose **Three.js (stylized 2.5D)** vs. **PixiJS v8 (2D graphic-cel)** based on the chosen IP & art pipeline—never lock renderer before art.

---

## 2. Reversible Strong Defaults

- **Desktop Packaging:** **Electron** (pinned version + isolated Steam platform interface + overlay smoke test per release) over Tauri (avoids Linux WebKitGTK/NVIDIA & WebView2 Steam Overlay pitfalls).
- **Two-Tier Simulation:** Use a **fast abstract economy/draft sim** (`10k+` runs in seconds) for broad shop/interest/pool sweeps, and the **full spatial `sim-core`** for hundreds of full runs, difficulty matrices, and exact regression replays.
- **Replays as Universal Asset:** Versioned by `sim_protocol_hash`, powering defect regression tests, desync triage, performance benchmarks, and clip/trailer capture—captured silently under the hood (zero F9 UI clutter).
- **Performance Budgets:** Track against real reference targets (Steam Deck, integrated-GPU laptop, mid-range phone later); watch **4-player VFX overdraw** more closely than raw sprite counts.

---

## 3. Empirically Verified Remote Devbox Reality (Checked 2026-12-30)

- **Present:** `git`, `node` (`v22.23.5`), `pnpm` (`12.21.0`), `python3` (`3.12.16`), `gcloud`, `/opt/antigravity/bin/gh` (GitHub plugin not yet connected). Connected plugins: `gdrive`, `gmail`, `google-cloud-agy-remote-beta`.
- **Absent in this VM:** `agy` CLI is **not installed**; `crontab` is **not installed**; `systemctl --user` has no active user bus; **the remote VM pauses/hibernates when the conversation is idle**.
- **Continuity Implication:** Never rely on local VM cron or in-VM self-spawning scripts. Durable autonomy across sessions requires:
  1. **Now (Sprints 0–2 through Playtest 1):** Bounded **3–5 wave `/goal` + `/swarm` Sprints** flushing clean state to git + `studio/ops/NEXT_SPRINT_BRIEF.md`.
  2. **Once Playtest 1 validates feel:** Activate Antigravity's platform-managed **`/teamwork` sentinel** (which runs outside the hibernating VM via platform cron to start/restart orchestrators) and/or external `$0` GitHub Actions nightly verification + optional Desktop Scheduled Automation.
- **Kill-Switch:** Every wave checks `studio/HALT` and `studio/STUDIO_STATE.json` (`paused: true`) before acting.
