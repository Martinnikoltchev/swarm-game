#!/usr/bin/env bash
# Protected verification gate invoked by scripts/land.sh:
#   bash "$base/scripts/check.sh" "$candidate_dir" "$base_dir"
#
# Never executes candidate scripts/build.mjs, scripts/serve-web.mjs, or package.json scripts.
# Everything runs using trusted tooling from "$base_dir" inside an isolated /tmp workspace.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "[check] Usage: check.sh <candidate_dir> <base_dir>" >&2
  exit 2
fi

CANDIDATE_DIR="$(cd "$1" && pwd)"
BASE_DIR="$(cd "$2" && pwd)"
VERIFY_DIR="$BASE_DIR/packages/verify"

echo "[check] Running trusted gate from base=$BASE_DIR against candidate=$CANDIDATE_DIR"

# 1. Defense-in-depth Hard Floor guards
if [ -f "$CANDIDATE_DIR/studio/HALT" ] || [ -f "$BASE_DIR/studio/HALT" ]; then
  echo "[check] REFUSED: studio/HALT is present." >&2
  exit 1
fi

cmp -s "$CANDIDATE_DIR/studio/ROOT_ASK.md" "$BASE_DIR/studio/ROOT_ASK.md" || {
  echo "[check] REFUSED: studio/ROOT_ASK.md differs from origin/main (Founder-only)." >&2
  exit 1
}

# 2. Isolated trusted build via base/packages/verify/build-trusted.mjs
TMP_OUT="$(mktemp -d)"
trap 'rm -rf "$TMP_OUT"' EXIT

node "$VERIFY_DIR/build-trusted.mjs" "$CANDIDATE_DIR" "$TMP_OUT"

# 3. Canonical purity/determinism lint + vendor byte-equality check
node "$VERIFY_DIR/lint-sim-core.mjs" "$CANDIDATE_DIR" "$TMP_OUT/sim-core/dist"

# 4. Candidate unit tests executed against trusted-transpiled dist
if [ -d "$TMP_OUT/sim-core/tests" ]; then
  node --test "$TMP_OUT/sim-core/tests/"*.test.mjs
fi

# 5. Strictly bind trusted-side vault by exact (protocolVersion, protocolHash) pair.
# Temporary v01/v02 bridge approved by Product Lead (FEAT-002); retire v01 vault in ROUND-005.
SELECTED_VAULT="$(node --input-type=module -e "
  import { pathToFileURL } from 'node:url';
  import path from 'node:path';
  const sim = await import(pathToFileURL(path.resolve(process.argv[1], 'index.js')).href);
  const v = sim.SIM_PROTOCOL_VERSION;
  const h = sim.SIM_PROTOCOL_HASH;
  if (v === 1 && h === '36b531ea') {
    console.log('v01-replay-vault.json');
  } else if (v === 2 && h === '2ae0febb') {
    console.log('v02-replay-vault.json');
  } else {
    console.error('[check] REFUSED: unapproved (protocolVersion, protocolHash) pair: v' + v + ' / ' + h);
    process.exit(1);
  }
" "$TMP_OUT/sim-core/dist")"

VAULT_PATH="$VERIFY_DIR/holdouts/$SELECTED_VAULT"
echo "[check] Selected trusted holdout vault: $SELECTED_VAULT"

# 6. Independent holdout Replay Vault, deep-freeze mutation, round-trip & fuzz gate
node "$VERIFY_DIR/verify-replay-vault.mjs" "$TMP_OUT/sim-core/dist" "$VAULT_PATH"

# 7. Structural failure canaries (mandatory for v0.2+)
if [ "$SELECTED_VAULT" = "v02-replay-vault.json" ]; then
  node "$VERIFY_DIR/verify-canaries.mjs" "$TMP_OUT/sim-core/dist"
fi

# 8. Independent headless Chrome cross-engine parity, liveness & zero-error gate
python3 "$VERIFY_DIR/verify-browser.py" "$TMP_OUT/web/dist" "$VAULT_PATH"

echo "[check] ALL TRUSTED GATES PASSED."
