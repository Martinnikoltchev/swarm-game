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
- **VM Bootstrap:** Commit `.agents/environment.json` (`{"install": "bash scripts/setup-env.sh"}`) so every fresh cloud VM installs dependencies reproducibly.
- **Local VM Toolchain (Verified `ROUND-000` / `ROUND-001`, 2026-12-31):** Preinstalled: `git`, `node v22`, `pnpm 12`, `python3`, `jq`, `/usr/bin/google-chrome`, Python `playwright`, `gcloud`, `/opt/antigravity/bin/gh`, and `/opt/antigravity/bin/gmail` (with `send`, `send-with-attachment`, `send-self`, `create-draft`). NOT preinstalled out of the box: `ffmpeg`, `blender` (installable via `sudo apt-get` in `scripts/setup-env.sh` ahead of `v0.2`/`v0.4`), `agy` CLI, `crontab`, or active `systemctl --user`. Continuity lives at **Antigravity Cloud Scheduled Automations** (set model explicitly to **Pro**—default is Flash!) + **GitHub Actions daily 24h Silence & 7d Game Drift Alarm**.
- **Environment Bootstrap, Git Push & Multi-Agent Reality (Verified `ROUND-001`, 2026-12-31):**
  - `.agents/environment.json` auto-runs `bash scripts/setup-env.sh` on fresh VM boot (confirmed by pre-populated `.git/config` credential helper lines). Re-running the original `setup-env.sh` failed with exit 5 because `git config --local credential.https://github.com.helper ""` cannot overwrite multi-value entries (fixed to `--unset-all` before setting).
  - `AGY_UNATTENDED=unset` and `CI=unset` in this session (first scheduled Cloud Automation run still needed to confirm `AGY_UNATTENDED` email behavior via `send` / `send-self` vs. `gh release create` + `create-draft`).
  - No `swarm` tool is declared in this Remote Agent session (even though `studio-round-cycle` documents it for environments where present); multi-agent delegation runs via `.agents/agents/*` custom subagents (`invoke_subagent`), keeping blind judges and fresh blind ratchet rulings isolated. Note: `product-lead` / `blind-game-judge` subagents are read-only (no write/shell tools), so the coordinator commits their drafted `FEAT-NNN.md` and stages outside-repo files before invoking them.
  - Direct `git push origin main` returned `HTTP 403` in this VM session (`protected: false` on GitHub), while `git push origin HEAD:refs/heads/round/*` succeeded cleanly. Read-only `research` subagent runs sandboxed with zero network; keep `git push`, `gh`, and `gmail` in the main coordinator.
  - `registry.npmjs.org` is unreachable from this cloud VM (DNS resolution failed in `ROUND-001`). Do not add uncached npm dependencies that break offline `setup-env.sh`. `node v22.23.5` natively runs erasable TypeScript and ships `node:module.stripTypeScriptTypes`, powering our zero-dependency `scripts/build.mjs` + `node --test` pipeline (cross-engine V8 ↔ headless Chromium parity verified in `ROUND-001`).
- **What Our Agents Can Really See, Hear, and Play (Verified `ROUND-000`):**
  - **See (Confirmed):** Fresh outside-repo `research` subagents staging images in `/tmp/studio-blind-eval/` stayed genuinely blind to repo docs and accurately described lighting, palette, silhouettes, ground contrast, and telegraphs via `view_file`.
  - **Play (Confirmed Available):** Built-in `browser` subagent + `/usr/bin/google-chrome` + Playwright can run and inspect live web builds (`v0.1` proves interactive headless gameplay capture).
  - **Hear (`"unjudged"` until `v0.2` probe):** `view_file` supports audio files in docs, but perceptual audio quality/mix balance has NOT been empirically verified yet—mark audio feel **`"unjudged"`** until `v0.2` tests real `.wav` capture + judge verification!
