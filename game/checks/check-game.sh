#!/usr/bin/env bash
# Protected Layer 3 game verification gate invoked by studio-os/scripts/check.sh:
#   bash "$base_dir/game/checks/check-game.sh" "$candidate_dir" "$base_dir"
#
# Runs all 9 game-specific trusted gates strictly from "$base_dir/game/checks"
# inside an isolated /tmp build directory while validating the candidate's
# game/packages/sim-core/protocol-lock.json. Never executes candidate build/serve
# scripts or package.json hooks.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "[check:game] Usage: check-game.sh <candidate_dir> <base_dir>" >&2
  exit 2
fi

CANDIDATE_DIR="$(cd "$1" && pwd)"
BASE_DIR="$(cd "$2" && pwd)"
CHECKS_DIR="$BASE_DIR/game/checks"
LOCK_PATH="$CANDIDATE_DIR/game/packages/sim-core/protocol-lock.json"

echo "[check:game] Running trusted game gates from base=$BASE_DIR against candidate=$CANDIDATE_DIR"

if [ ! -f "$LOCK_PATH" ]; then
  echo "[check:game] REFUSED: missing candidate protocol lock at $LOCK_PATH" >&2
  exit 1
fi

TMP_OUT="$(mktemp -d)"
trap 'rm -rf "$TMP_OUT"' EXIT

# 1. Isolated trusted TypeScript transpile & asset staging
node "$CHECKS_DIR/build-trusted.mjs" "$CANDIDATE_DIR" "$TMP_OUT"

# 2. Canonical purity/determinism lint + dist & vendor byte-equality check
node "$CHECKS_DIR/lint-sim-core.mjs" "$CANDIDATE_DIR" "$TMP_OUT/sim-core/dist"

# 3. Candidate unit tests executed against trusted-transpiled dist
shopt -s nullglob
TEST_FILES=("$TMP_OUT/sim-core/tests/"*.test.mjs)
if [ "${#TEST_FILES[@]}" -eq 0 ]; then
  echo "[check:game] REFUSED: no sim-core unit tests found under $TMP_OUT/sim-core/tests" >&2
  exit 1
fi
node --test "${TEST_FILES[@]}"

# 4. Protocol-invariant semantic replay suite + hardened candidate protocol-lock.json gate
node "$CHECKS_DIR/verify-replay-vault.mjs" "$TMP_OUT/sim-core/dist" "$LOCK_PATH"

# 5. Multi-tier playable bot matrix (structural failure canaries + positive winnability canary)
node "$CHECKS_DIR/eval-bots.mjs" "$TMP_OUT/sim-core/dist"

# 6. Deterministic acoustic DSP mix sanity gate over shared live voice-capped mixer
node "$CHECKS_DIR/verify-audio.mjs" "$TMP_OUT/web/dist/js" "$TMP_OUT/sim-core/dist"

# 7. Independent headless Chrome real-input E2E, multi-viewport layout, rAF & Node<->Chrome parity gate
python3 "$CHECKS_DIR/verify-browser.py" "$TMP_OUT/web/dist" "$LOCK_PATH"

# 8. 100-round asset bloat guard: fail if any binary under game/content/baked/ or game/apps/web/assets/ exceeds 2 MiB (unless allowlisted)
node "$CHECKS_DIR/check-asset-bloat.mjs" "$CANDIDATE_DIR" "$BASE_DIR"

# 9. Mechanical HF4a asset cohort completeness & uniform format parity gate
node "$CHECKS_DIR/check-asset-cohorts.mjs" "$CANDIDATE_DIR" "$TMP_OUT/sim-core/dist"

echo "[check:game] ALL 9 TRUSTED GAME GATES PASSED."
