# Protected Verification Harness (`packages/verify`)

Owned exclusively by **Instrument Keeper** (protected by `scripts/land.sh`'s write firewall—changes here never land in the same branch as game/app code).

## Scripts
- `build-trusted.mjs <candidate_dir> <out_dir>` — Transpiles candidate `sim-core` and `apps/web` TypeScript into an isolated temp directory using Node 22 built-in `module.stripTypeScriptTypes` (never runs candidate `scripts/build.mjs` or `package.json` hooks).
- `lint-sim-core.mjs <candidate_dir> [trusted_sim_dist]` — Hardened purity & determinism scanner preserving `${...}` template expressions, banning computed `Math[...]` / `globalThis` / `Promise` / `eval` / `Function` / `Date` / `performance` / `.sort` / `.toSorted` / dynamic `import()`, enforcing relative `./` imports only, rejecting non-`.ts` files inside `packages/sim-core/src/`, and verifying byte-equality of any pre-built `apps/web/dist/vendor/sim-core/`.
- `verify-replay-vault.mjs <trusted_sim_dist> <vault_json>` — Runs holdout unseen replays requiring `finalHash`, non-empty `checkpoints`, and exact `SIM_PROTOCOL_HASH`, deep-freezes state across every `stepSim`, validates mid-run `serializeState`/`deserializeState` round-trip continuity, verifies negative rejections, and fuzzes `NaN`/`Infinity`/`-0`/malformed frames.
- `verify-canaries.mjs <trusted_sim_dist>` — Runs structural failure canaries proving Idle-Hero + Strong Band and Skilled-Hero + No-Band both lose cleanly.
- `verify-browser.py <web_dist> <vault_json>` — Serves `web/dist` via confined stdlib `http.server` on an ephemeral port (`is_relative_to`), fails on `console.error`, `pageerror`, HTTP ≥ 400, external requests, or unchanged canvas PNG hashes, and verifies bit-exact Node V8 ↔ Chrome 158 V8 replay parity.
- `capture-reel.py <web_dist> <vault_json> [out_dir]` — Captures 10 invariant deterministic keyframes outside the repo (`/tmp/studio-blind-eval/`) for blind judging and Reel archiving (requires `freezeLoop(true)` and `v4+` vault).
- `capture-motion.py <web_dist> <vault_json> [out_dir]` — Captures read-only 10s motion contact sheet and active gameplay proof pairs outside the repo (note: `.webp` renders static in `view_file`).
- `stage-blind.py (--single <dir> | --placebo <dir> | --a <dir_a> --b <dir_b>)` — Stages neutral `frame_NN.*` images under opaque `/tmp/studio-blind-eval/<hex>/` directories with randomized `alpha`/`beta` coin flip and saves the unblinding key outside at `/tmp/studio-blind-keys/<hex>.json` (`0600`).
- `self-test.mjs` — Planted-fault test suite operating strictly on `/tmp` copies to prove every gate genuinely fails closed for the exact intended reason.
