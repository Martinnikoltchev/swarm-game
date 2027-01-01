#!/usr/bin/env bash
# Protected Layer 1 verification entrypoint invoked by studio-os/scripts/land.sh:
#   bash "$base/studio-os/scripts/check.sh" "$candidate_dir" "$base_dir"
#
# Runs defense-in-depth Founder hard floors, Layer 1 hygiene & provenance checks,
# and delegates to Layer 3 protected game checks ($base_dir/game/checks/check-game.sh)
# when scaffolded.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "[check] Usage: check.sh <candidate_dir> <base_dir>" >&2
  exit 2
fi

CANDIDATE_DIR="$(cd "$1" && pwd)"
BASE_DIR="$(cd "$2" && pwd)"

echo "[check] Running Studio OS v3.0 trusted gate from base=$BASE_DIR against candidate=$CANDIDATE_DIR"

# 1. Defense-in-depth Founder Hard Floor guards
if [ -f "$CANDIDATE_DIR/project/HALT" ] || [ -f "$BASE_DIR/project/HALT" ]; then
  echo "[check] REFUSED: project/HALT is present." >&2
  exit 1
fi

cmp -s "$CANDIDATE_DIR/project/ROOT_ASK.md" "$BASE_DIR/project/ROOT_ASK.md" || {
  echo "[check] REFUSED: project/ROOT_ASK.md differs from origin/main (Founder-only)." >&2
  exit 1
}

# 2. Layer 1 purity, nested agent-doc guard, and asset/reference provenance check
node "$BASE_DIR/studio-os/harness/check-layer-hygiene.mjs" "$CANDIDATE_DIR"

# 3. Delegate to Layer 3 protected game checks when scaffolded
if [ -f "$BASE_DIR/game/checks/check-game.sh" ]; then
  bash "$BASE_DIR/game/checks/check-game.sh" "$CANDIDATE_DIR" "$BASE_DIR"
else
  echo "[check] Pre-scaffold mode: no game/checks/check-game.sh present yet."
fi

echo "[check] ALL TRUSTED GATES PASSED."
