#!/usr/bin/env bash
# Land a round/* branch cleanly onto main.
# - Mechanically enforces studio/HALT, exact immutability of studio/ROOT_ASK.md,
#   and the write firewall (a branch cannot modify protected gate/instrument files
#   alongside game code—ratchet/instrument changes must land alone first).
# - Runs origin/main's scripts/check.sh with both paths: check.sh <candidate_dir> <origin_main_base_dir>.
# - Syncs local main after pushing; never force-pushes.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$CURRENT_BRANCH" != round/* ]]; then
  echo "[land] Refused: run land.sh from a round/* branch (currently on '$CURRENT_BRANCH')." >&2
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "[land] Refused: commit all working-tree changes before landing." >&2
  exit 1
fi

git fetch -q origin main

base="$(mktemp -d)"
cleanup() {
  git worktree remove --force "$base" 2>/dev/null || true
  rm -rf "$base"
}
trap cleanup EXIT

git worktree add -q --detach "$base" origin/main

if [ -f "$base/studio/HALT" ] || [ -f "studio/HALT" ]; then
  echo "[land] Refused: studio/HALT is present." >&2
  exit 1
fi

git merge -q --no-edit origin/main || {
  echo "[land] Merge conflict with origin/main. Resolve cleanly and re-run." >&2
  exit 1
}

# Verify studio/ROOT_ASK.md is strictly untouched by autonomous round/* branches (only Founder edits it)
cmp -s studio/ROOT_ASK.md "$base/studio/ROOT_ASK.md" || {
  echo "[land] Refused: studio/ROOT_ASK.md can only be edited by the Founder." >&2
  exit 1
}

# Mechanically enforce the write firewall:
# Protected gate/instrument paths cannot be modified in the same branch as game/app code.
CHANGED_FILES="$(git diff --name-only origin/main...HEAD)"
TOUCHED_PROTECTED=0
TOUCHED_NON_GOVERNANCE=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    studio/ratchets.json|studio/ops/ratchet_review_request.schema.json|scripts/land.sh|scripts/check.sh|packages/verify/*)
      TOUCHED_PROTECTED=1
      ;;
    studio/LOG.md|studio/DECISIONS.md|studio/ROADMAP.md|studio/TECH_DEFAULTS.md|studio/ops/ratchet_overrides.jsonl)
      ;;
    *)
      TOUCHED_NON_GOVERNANCE=1
      ;;
  esac
done <<< "$CHANGED_FILES"

if [ "$TOUCHED_PROTECTED" -eq 1 ] && [ "$TOUCHED_NON_GOVERNANCE" -eq 1 ]; then
  echo "[land] Refused: write firewall violation—protected gate/instrument files (ratchets, check.sh, land.sh, packages/verify/) must land in their own standalone branch, never alongside game code." >&2
  exit 1
fi

# Run checks from origin/main worktree against this candidate branch ($1 = candidate, $2 = origin/main base)
if [ -f "$base/scripts/check.sh" ]; then
  bash "$base/scripts/check.sh" "$PWD" "$base" || {
    echo "[land] Refused by checks on origin/main." >&2
    exit 1
  }
else
  echo "[land] Note: origin/main has no scripts/check.sh yet (pre-scaffold stage)."
fi

git push -q origin HEAD:main
git branch -f main HEAD
echo "[land] Landed $CURRENT_BRANCH cleanly onto main."
