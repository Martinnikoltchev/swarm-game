---
name: studio-judging
description: Single home for directors, Product Lead, and Instrument Keeper to arrange independent game evaluation, protocol-invariant verification, real-input E2E, playable bot matrices, acoustic DSP telemetry, calibration, and check governance; blind judges do not read this file.
---

# Studio Judging & Leak-Proof Ratchet Governance

Checks prove something is broken. Playing and viewing suggest quality. Only real humans can eventually confirm fun—so always stamp un-playtested milestones **`"not confirmed by people"`**.

## 1. True Blindness, External Reference Benchmarks & Verified Senses
- **Verify what agents can actually sense:** Check `studio/TECH_DEFAULTS.md` §3 for verified sensory capabilities. Mark unsensed subjective qualities (such as subjective audio feel or continuous 60 Hz motion feel when tools only inspect static stills) honestly as **`"unjudged"`** instead of guessing.
- **Keep judges genuinely blind:** Stage captures outside the repository via `packages/verify/stage-blind.py` (data-bytes-only copies, opaque `/tmp/studio-blind-eval/<hex>/` directories, randomized `alpha`/`beta` coin flips). **Never burn feature names, version labels, or proof headers into judge PNGs**—keep all labels strictly in external sidecar JSON. Ask every judge to declare any environment context it already sees (such as auto-loaded `AGENTS.md` / repo slug) beside its verdict.
- **Always judge against external benchmarks (break the self-A/B local-optimum trap):** Internal `Build Alpha` vs. `Build Beta` comparisons (`Round N` vs. `Round N-1`) measure local delta only and can celebrate monotonic improvement inside a weak visual or design basin. For every visual, UX, or graduation judgment, include **external reference benchmarks**—our checked-in mood target (`studio/references/`) and real shipped genre rivals (`studio/COMPETITOR_MAP.md`)—so judges evaluate genuine commercial appeal, not just incremental self-wins.
- **Three evidence-diverse blind lenses (zero contrarian personas):**
  1. **Player-Only:** Sees ONLY staged captures/clips outside the repo.
  2. **Intent:** Sees ONLY verbatim `studio/ROOT_ASK.md` + staged captures/clips.
  3. **Reference / Market:** Sees ONLY `studio/COMPETITOR_MAP.md` + checked-in mood/rival references + staged captures/clips.
- Judges write independently **before** reading each other. Small changes need 1 judge; major changes and version graduations use all 3. **`"This is fine"`** and **`"no clear difference"`** are complete, respected verdicts. Never collapse distinct dimensions into one scalar score. If **`>=2/3` blind judges** flag a Hard Floor #4 partial replacement, merging live is blocked until the surface is unified.

## 2. Calibration, Playable Bot Matrices & Objective Sensory Telemetry
- **Maintain real calibration pairs** inside `packages/verify/calibration/` (staged through `stage-blind.py`):
  - *Sensitivity pair:* Known-good build vs. deliberately dulled twin (muted feedback, muddy telegraphs, flatter contrast/pacing). If a judge praises or cannot distinguish the dull twin, repair the judge setup first.
  - *Placebo pair:* Identical build vs. itself—judges must return `"no clear difference"` / `"this is fine"` without inventing faults.
- **Multi-Tier Playable Bot Matrix (`packages/verify/eval-bots.mjs`):** Run full spatial simulation sweeps across varied player profiles—never hardcoded abstract shortcuts:
  - *Structural failure canaries:* Idle/stand-still player with a strong squad MUST lose; skilled dodger with no squad MUST lose.
  - *Positive winnability canary:* A skilled, synergistic build MUST clear the primary boss/objective at a non-zero rate (preventing silent impossible-balance regressions).
  - *Pacing & decision telemetry:* Novice vs. skilled survival curves, combat-vs-modal-pause ratio, build pick entropy, pivot rate, and adversarial exploit checks.
- **Real-Input Browser E2E & Live Layout/Frame Sensors (`packages/verify/verify-browser.py`):** Exercise genuine `keyboard`, `mouse`, and mocked `gamepad` inputs across combat, draft/shop overlays, pause, and restart at multiple viewports (`1280×800` and `1920×1080`). Assert zero console/page errors, zero overlapping interactive controls, zero off-viewport clipping, and live `rAF` frame-time p95/p99 stability.
- **Deterministic Acoustic DSP Telemetry:** Measure rendered audio over the **same voice-capped mixer used live** (finite PCM, true peak, clipping %, LUFS/RMS, voice-drop counts, event-to-audio triggers) as an objective sanity gate while keeping subjective sound/music feel `"unjudged"` until genuinely heard.
- **Fail-Closed Declarative Capture:** Prefer compact, event-driven scenario captures with uniform un-cherry-picked time slices (failing non-zero if any required state is missed) over fragile multi-thousand-tick bot choreography or peak-frame cherry-picking.

## 3. Protocol-Invariant Two-Speed Verification (Zero Dual-Vault Tax)
- **Kill multi-PR dual-vault ceremony:** Separate **protocol-invariant checks** from **protocol locking**:
  - `verify-replay-vault.mjs` generates deterministic replays on the fly covering every player command, asserting **semantic post-conditions** (commands actually mutated state—catching silent no-ops), deep-freeze immutability, fuzz resilience, and lossless `assert.deepStrictEqual(restored, state)` save/state round-trips.
  - A compact **`~2 KB` `packages/verify/protocol-lock.json`** locks `{ protocolVersion, protocolHash, seedHashes }` against unintentional drift (eliminating multi-MB JSON replay vaults and 3-PR vault-retirement dances).
- **Per-Round Local Gate (`scripts/check.sh`, fast offline):** Hard Floors, trusted isolated build, unified purity lint (`lint-sim-core.mjs`), candidate unit tests, protocol-invariant + `protocol-lock.json` replay gate, multi-tier bot matrix (`eval-bots.mjs`), real-input browser E2E + Node↔Chrome parity (`verify-browser.py`), and acoustic DSP sanity.
- **Online CI Gate (`.github/workflows/ci-online.yml`, every PR & `main` push):** Genuine strict **`tsc --noEmit`** across workspace tsconfigs + full sim checks + **true cross-engine determinism parity** running the same deterministic replay across **Node V8, Playwright WebKit, and Playwright Firefox**.
- **Milestone Deep Suite (graduations / ~every 5 rounds):** Calibration refresh, wide behavioral/soak sweeps, full-cast visual cohesion sheet against external references, Reverse-Intent Audit, and Override-Drift Audit.
- **Class-Before-Instance:** When a real defect escapes, ask what general blindness allowed that class of failure, upgrade one general sensor, and retire redundant checks.

## 4. Hard Floors, Earned Ratchets & Honest Write-Firewall Governance
- **Four Never-Overridable Hard Floors** (registered in `studio/ratchets.json`, never overridable): zero crashes/soft-locks, zero lost saves/migrations, zero determinism/sync divergence, and zero half-migrated player surfaces.
- **Earned Ratchets:** Active blocking gates live transparently in `studio/ratchets.json` with `why_it_exists`, `enforced_by`, and `what_makes_it_obsolete`—earning blocking status only after catching planted faults and aligning with blind evaluation (remaining tagged `"not confirmed by people"` until real human play).
- **Separation of Authority & Write Firewall (`scripts/land.sh`):**
  - Protected gate, calibration, governance, and instrument paths (`scripts/check.sh`, `scripts/land.sh`, `packages/verify/**`, `studio/ratchets.json`, `studio/ops/**`, `AGENTS.md`, `.agents/**`, `.github/**`) NEVER land in the same branch as game code.
  - Whenever a standalone protected PR edits `scripts/check.sh` or `packages/verify/**`, **`land.sh` must test the candidate `check.sh` + `packages/verify/self-test.mjs`** before merging so broken instruments cannot land on `main`.
  - **Unexpected Ratchet Trip:** If an unexpected ratchet trips on a game branch, submit ONLY the 3-field stub validated against `studio/ops/ratchet_review_request.schema.json` (`{ "feature_id", "tripped_ratchet_ids", "commit_sha" }` — zero builder prose or metrics). Attach Product Lead's pre-implementation `FEAT-NNN.md` and raw `origin/main` vs. candidate machine outputs (stripping commit messages/comments) for a fresh blind `product-lead` ruling (`KEEP_RATCHET`, `REVISE_RATCHET` logged in `studio/ops/ratchet_overrides.jsonl`, or `RETIRE_RATCHET`; fail-closed on ambiguity). Do not fabricate ceremonial override entries when no ratchet was unexpectedly tripped.
  - **Suspected Broken Instrument:** Run the check mechanically against `origin/main` without the feature. Fails on `origin/main` too → repair the instrument standalone without loosening thresholds; passes on `origin/main` → genuine regression or 3-field stub above.
