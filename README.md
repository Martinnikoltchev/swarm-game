# SUNGLAZE *(Working Title)* — Autonomous Game Studio (v2.1)

A bright, kinetic **1–4P Survivors-like × Auto-Battler** built end-to-end by a self-building autonomous game studio under a zero-external-dependency local workspace (`$0` external spend, zero third-party IP).

> **Honesty badge:** All milestones remain **`not confirmed by people`** until real human players test them, and subjective audio/continuous 60 Hz motion feel remain **`unjudged`** by static-image tools (guarded objectively by acoustic DSP and live `rAF` telemetry).

---

## Repository Architecture

| Path | Role |
| :--- | :--- |
| `packages/sim-core/` | Pure, deterministic, headless TypeScript simulation core (`math-det`, spatial hashing, `SimEvents`, auto-computed `SIM_PROTOCOL_HASH`, multiplayer-ready `PlayerState[]`, versioned `SaveEnvelope`, unit tests). |
| `apps/web/` | Browser-native ESM client (`<script type="importmap">`), controller-first 2D focus UI, `ArenaRenderer` / `PortraitProvider` boundary (moving to WebGL2 2.5D stylized shaders + `$0` baked atlases), and priority-mixed procedural WebAudio. |
| `packages/verify/` | Protected verification harness owned by Instrument Keeper: trusted isolated transpile, unified purity lint (`lint-sim-core.mjs`), protocol-invariant semantic replays + `~2 KB` `protocol-lock.json`, multi-tier spatial bot matrix (`eval-bots.mjs`), real-input E2E & layout/frame browser gate (`verify-browser.py`), acoustic DSP check, opaque blind staging (`stage-blind.py`), calibration pairs (`calibration/`), and exact-reason `self-test.mjs`. |
| `scripts/` | Local build (`build.mjs`), dev server (`serve-web.mjs`), fresh VM bootstrap (`setup-env.sh`), trusted gate (`check.sh`), and single-path audited PR landing (`land.sh`). |
| `studio/` | Living studio memory: verbatim Founder intent (`ROOT_ASK.md`, immutable), design (`GAME_DESIGN.md`), roadmap (`ROADMAP.md`), verified platform truths (`TECH_DEFAULTS.md`), active rulings (`DECISIONS.md`), rolling round history (`LOG.md` + `archive/`), asset provenance (`ASSETS.md`), competitor benchmarks (`COMPETITOR_MAP.md`), and registered blocking gates (`ratchets.json`). |
| `.agents/` & `AGENTS.md` | 100% game-agnostic studio standing intent, round/judging/window/craft skills, and read-only role definitions. |
| `.github/workflows/` | `ci-online.yml` (strict `tsc --noEmit` + sim/bot gates + **Node V8 ↔ Playwright WebKit ↔ Playwright Firefox** cross-engine parity) and `studio-heartbeat-alarm.yml` (28h silence & 7d game-progress drift alarm). |

---

## Commands

```bash
# Build sim-core + apps/web using Node 22 built-in TypeScript stripping (offline, zero npm deps)
pnpm run build

# Run sim-core unit tests
pnpm test

# Run deterministic purity lint
pnpm run lint:sim

# Serve apps/web locally for browser play/inspection
pnpm run serve

# Run full trusted verification gate (hard floors, purity lint, semantic replays + protocol-lock,
# multi-tier bot matrix w/ positive winnability canary, real-input browser E2E, acoustic DSP sanity)
bash scripts/check.sh . .

# Run multi-tier spatial bot evaluation directly
node packages/verify/eval-bots.mjs packages/sim-core/dist

# Run planted-fault verification self-test (proves every gate fails closed for the exact intended reason)
node packages/verify/self-test.mjs

# Land a committed round/* branch via the single audited PR merge path (gh pr merge --merge --delete-branch)
bash scripts/land.sh
```

> **Online-only checks:** Cloud VMs block outbound `registry.npmjs.org` and `uploads.github.com`. Strict `tsc --noEmit` and WebKit/Firefox cross-engine determinism parity execute automatically in GitHub Actions via `.github/workflows/ci-online.yml` on every PR and `main` push.
