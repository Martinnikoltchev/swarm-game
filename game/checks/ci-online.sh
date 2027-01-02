#!/usr/bin/env bash
# Online CI entrypoint invoked by .github/workflows/ci-online.yml from repo root.
# 1. Strict TypeScript inheritance check + tsc --noEmit on sim-core and web
# 2. Build, purity lint, unit tests, protocol-lock replay suite, bot matrix, DSP audio gate
# 3. Isolated Playwright WebKit + Firefox install & cross-engine determinism parity check
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

# Step 1: Verify strict tsconfig.base.json inheritance (via path.resolve) + tsc --noEmit
node -e '
  const fs = require("node:fs");
  const path = require("node:path");
  const expectedBase = path.resolve("game/tsconfig.base.json");
  const base = JSON.parse(fs.readFileSync(expectedBase, "utf8"));
  if (!base.compilerOptions || base.compilerOptions.strict !== true) {
    throw new Error("game/tsconfig.base.json must keep compilerOptions.strict === true");
  }
  for (const cfg of ["game/packages/sim-core/tsconfig.json", "game/apps/web/tsconfig.json"]) {
    const cfgPath = path.resolve(cfg);
    const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
    if (typeof parsed.extends !== "string" || parsed.extends.length === 0) {
      throw new Error(`${cfg} must extend game/tsconfig.base.json`);
    }
    const rawExtends = parsed.extends.endsWith(".json") ? parsed.extends : `${parsed.extends}.json`;
    const resolvedExtends = path.resolve(path.dirname(cfgPath), rawExtends);
    if (resolvedExtends !== expectedBase) {
      throw new Error(`${cfg} extends "${parsed.extends}" (resolved ${resolvedExtends}), expected ${expectedBase}`);
    }
  }
  console.log("[ci:tsc] Verified game/tsconfig.base.json strict inheritance.");
'
npx --yes --package=typescript@5.7 -- tsc --version
npx --yes --package=typescript@5.7 -- tsc --noEmit -p game/packages/sim-core/tsconfig.json
npx --yes --package=typescript@5.7 -- tsc --noEmit -p game/apps/web/tsconfig.json

# Step 2: Build, purity lint, unit tests, replay/protocol lock, bot matrix, DSP audio, bloat & HF4a cohort gates
node game/scripts/build.mjs
node game/checks/lint-sim-core.mjs . game/packages/sim-core/dist
node --test game/packages/sim-core/tests/*.test.mjs
node game/checks/verify-replay-vault.mjs game/packages/sim-core/dist game/packages/sim-core/protocol-lock.json
node game/checks/eval-bots.mjs game/packages/sim-core/dist
node game/checks/verify-audio.mjs game/apps/web/dist/js game/packages/sim-core/dist
node game/checks/check-asset-bloat.mjs . .
node game/checks/check-asset-cohorts.mjs . game/packages/sim-core/dist

# Step 3: Install isolated Playwright WebKit & Firefox outside workspace and run cross-engine parity
mkdir -p /tmp/ci-pw
printf '{"private":true}\n' > /tmp/ci-pw/package.json
npm --prefix /tmp/ci-pw install --no-save --no-audit --no-fund playwright@1
/tmp/ci-pw/node_modules/.bin/playwright install --with-deps webkit firefox
node game/checks/parity-cross-engine.mjs game/packages/sim-core/dist game/apps/web/dist
