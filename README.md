# SUNGLAZE *(Working Title)* — Autonomous Game Studio (v3.0)

A bright, kinetic **1–4P Survivors-like × Auto-Battler** built end-to-end by a self-building autonomous game studio under a zero-external-dependency local workspace (`$0` external spend, zero third-party IP).

> **Honesty badge:** All milestones remain **`not confirmed by people`** until real human players test them, and subjective audio/continuous 60 Hz motion feel remain **`unjudged`** by static-image tools (guarded objectively by acoustic DSP and live `rAF` telemetry).

---

## 3-Layer Studio v3.0 Architecture

| Layer / Path | Role |
| :--- | :--- |
| **Root Adapters** (`AGENTS.md`, `.agents/`, `.github/workflows/`) | Thin, 100% game- and engine-agnostic platform adapters pointing into `studio-os/`: standing intent, read-only role definitions, environment/skills registration, thin online CI (`ci-online.yml`), and silence/drift heartbeat alarm (`studio-heartbeat-alarm.yml`). |
| **Layer 1 — `studio-os/`** | **100% game- and engine-agnostic** portable Studio OS (`VERSION`, appendable `PLATFORM.md`, round/judging/window/craft `skills/`, `scripts/{setup-env,check,land}.sh`, `harness/{stage-blind.py,check-layer-hygiene.mjs,self-test-os.mjs}`, `schemas/`). |
| **Layer 2 — `project/`** | **100% rebuild-durable** game identity, intent, specs, memory & firewalled benchmarks: `ROOT_ASK.md` (Founder-only), `HALT`, `project.json`, `spec/{GAME_DESIGN,TECH_DEFAULTS}.md`, `state/{ROADMAP,LOG,DECISIONS}.md` + `features/` + `archive/`, and protected `benchmarks/{COMPETITOR_MAP.md,ratchets.json,ratchet_overrides.jsonl,references/}`. |
| **Layer 3 — `game/`** | **Self-contained, rebuildable** SUNGLAZE workspace: pure deterministic TS `game/packages/sim-core/` (+ co-located `protocol-lock.json`), browser-native ESM client `game/apps/web/`, asset pipeline `game/content/{recipes,baked,drafts}` + `ASSETS.md`, local helpers `game/scripts/{build,serve-web}.mjs`, and **firewalled `game/checks/`** (trusted build, purity lint, semantic replay gate, multi-tier bot matrix, real-input browser E2E, acoustic DSP check, calibration pairs, `check-game.sh`, `ci-online.sh`, `parity-cross-engine.mjs`, `self-test.mjs`). |

---

## Commands

```bash
# Build sim-core + web client (Node 22 built-in TS stripping; offline, zero npm deps)
pnpm --dir game run build

# Run sim-core unit tests
pnpm --dir game test

# Run deterministic purity lint
pnpm --dir game run lint:sim

# Serve game/apps/web/dist locally for browser play/inspection
pnpm --dir game run serve

# Run full trusted verification gate (Layer 1 hygiene + Layer 3 game checks)
bash studio-os/scripts/check.sh . .

# Run Layer 1 hygiene check & OS planted-fault self-tests
node studio-os/harness/check-layer-hygiene.mjs .
node studio-os/harness/self-test-os.mjs

# Run multi-tier spatial bot evaluation directly
node game/checks/eval-bots.mjs game/packages/sim-core/dist

# Run game verification planted-fault self-test
node game/checks/self-test.mjs

# Land a committed round/* branch via the single audited PR merge path (gh pr merge --merge --delete-branch)
bash studio-os/scripts/land.sh
```

> **Online-only checks:** Cloud VMs block outbound `registry.npmjs.org` and `uploads.github.com`. Strict `tsc --noEmit` and WebKit/Firefox cross-engine determinism parity execute automatically in GitHub Actions via `.github/workflows/ci-online.yml` (delegating to `game/checks/ci-online.sh`) on every PR and `main` push.
