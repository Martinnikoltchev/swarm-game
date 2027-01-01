#!/usr/bin/env bash
# Land a round/* branch cleanly onto main via a SINGLE audited PR merge path.
# - Mechanically enforces project/HALT, exact immutability of project/ROOT_ASK.md,
#   and the Studio v3.0 write firewall using --no-renames (protected OS, benchmark,
#   adapter, and check paths must land in their own standalone branch, never alongside
#   game code).
# - For game branches, runs origin/main's trusted studio-os/scripts/check.sh.
# - For standalone protected branches, runs BOTH origin/main's trusted check
#   (when origin/main itself is healthy) AND candidate studio-os/scripts/check.sh
#   + studio-os/harness/self-test-os.mjs + (when present) game/checks/self-test.mjs.
# - Uses ONLY `gh pr create` + `gh pr merge --merge --delete-branch` (NO direct
#   `git push origin HEAD:main` fallback). Fails closed if PR merge fails.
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
BASE_SHA="$(git rev-parse origin/main)"

base="$(mktemp -d)"
cleanup() {
  git worktree remove --force "$base" 2>/dev/null || true
  rm -rf "$base"
}
trap cleanup EXIT

git worktree add -q --detach "$base" origin/main

if [ -f "$base/project/HALT" ] || [ -f "project/HALT" ]; then
  echo "[land] Refused: project/HALT is present." >&2
  exit 1
fi

git merge -q --no-edit origin/main || {
  echo "[land] Merge conflict with origin/main. Resolve cleanly and re-run." >&2
  exit 1
}

# Verify project/ROOT_ASK.md is strictly untouched by autonomous round/* branches (only Founder edits it)
cmp -s project/ROOT_ASK.md "$base/project/ROOT_ASK.md" || {
  echo "[land] Refused: project/ROOT_ASK.md can only be edited by the Founder." >&2
  exit 1
}

# Mechanically enforce the Studio v3.0 write firewall (with --no-renames to close rename bypasses):
# Protected OS, benchmark, adapter, and check paths cannot be modified in the same branch as game code.
CHANGED_FILES="$(git diff --no-renames --name-only origin/main...HEAD)"
TOUCHED_PROTECTED=0
TOUCHED_CHECKS=0
TOUCHED_GAME=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    studio-os/PLATFORM.md|README.md|game/README.md|game/content/ASSETS.md) ;;
    game/checks/*|studio-os/scripts/*|studio-os/harness/*)
      TOUCHED_PROTECTED=1
      TOUCHED_CHECKS=1
      ;;
    studio-os/*|AGENTS.md|.agents/*|.github/*|project/benchmarks/*|project/project.json)
      TOUCHED_PROTECTED=1
      ;;
    project/*) ;;
    *)
      TOUCHED_GAME=1
      ;;
  esac
done <<< "$CHANGED_FILES"

if [ "$TOUCHED_PROTECTED" -eq 1 ] && [ "$TOUCHED_GAME" -eq 1 ]; then
  echo "[land] Refused: write firewall violation—protected governance/benchmark/check files (studio-os/** except PLATFORM.md, AGENTS.md, .agents/**, .github/**, project/benchmarks/**, project/project.json, game/checks/**) must land in their own standalone branch, never alongside game code." >&2
  exit 1
fi

# Run verification gates
if [ "$TOUCHED_PROTECTED" -eq 1 ]; then
  echo "[land] Protected branch detected: validating against origin/main AND candidate self-verification."
  if [ -f "$base/studio-os/scripts/check.sh" ]; then
    if ! bash "$base/studio-os/scripts/check.sh" "$PWD" "$base"; then
      if [ "$TOUCHED_CHECKS" -eq 1 ] && ! bash "$base/studio-os/scripts/check.sh" "$base" "$base"; then
        echo "[land] Note: origin/main's check.sh is broken on origin/main itself; proceeding to enforce candidate check.sh + self-tests." >&2
      else
        echo "[land] Refused by checks on origin/main." >&2
        exit 1
      fi
    fi
  fi

  if [ -f "studio-os/scripts/check.sh" ]; then
    bash studio-os/scripts/check.sh "$PWD" "$PWD" || {
      echo "[land] Refused: candidate's own studio-os/scripts/check.sh failed." >&2
      exit 1
    }
  else
    echo "[land] Refused: protected branch is missing studio-os/scripts/check.sh." >&2
    exit 1
  fi

  if [ -f "studio-os/harness/self-test-os.mjs" ]; then
    node studio-os/harness/self-test-os.mjs || {
      echo "[land] Refused: candidate's studio-os/harness/self-test-os.mjs failed." >&2
      exit 1
    }
  else
    echo "[land] Refused: protected branch is missing studio-os/harness/self-test-os.mjs." >&2
    exit 1
  fi

  if [ -f "game/checks/self-test.mjs" ]; then
    node game/checks/self-test.mjs || {
      echo "[land] Refused: candidate's game/checks/self-test.mjs failed." >&2
      exit 1
    }
  fi
else
  if [ -f "$base/studio-os/scripts/check.sh" ]; then
    bash "$base/studio-os/scripts/check.sh" "$PWD" "$base" || {
      echo "[land] Refused by checks on origin/main." >&2
      exit 1
    }
  else
    echo "[land] Note: origin/main has no studio-os/scripts/check.sh yet (pre-scaffold stage)."
  fi
fi

# Single audited PR merge path (NEVER directly push HEAD:main)
if ! command -v gh >/dev/null 2>&1; then
  echo "[land] Refused: gh CLI unavailable for audited PR merge." >&2
  exit 1
fi

git push -u -q origin "$CURRENT_BRANCH" || {
  echo "[land] Refused: failed to push branch '$CURRENT_BRANCH' to origin." >&2
  exit 1
}

OPEN_PR="$(gh pr list --head "$CURRENT_BRANCH" --state open --json url,baseRefName,isDraft --jq '.[0] // empty')"
if [ -n "$OPEN_PR" ]; then
  PR_BASE="$(jq -r '.baseRefName' <<< "$OPEN_PR")"
  PR_URL="$(jq -r '.url' <<< "$OPEN_PR")"
  PR_DRAFT="$(jq -r '.isDraft' <<< "$OPEN_PR")"
  if [ "$PR_BASE" != "main" ]; then
    echo "[land] Refused: open PR $PR_URL targets '$PR_BASE', not 'main'. Retarget it first." >&2
    exit 1
  fi
  if [ "$PR_DRAFT" = "true" ]; then
    gh pr ready "$PR_URL"
  fi
else
  PR_URL="$(gh pr create --base main --head "$CURRENT_BRANCH" --fill)"
fi

git fetch -q origin main
if [ "$(git rev-parse origin/main)" != "$BASE_SHA" ]; then
  echo "[land] Refused: origin/main moved after gates ran ($BASE_SHA -> $(git rev-parse origin/main)). Re-run land.sh (PR left open: $PR_URL)." >&2
  exit 1
fi

gh pr merge "$PR_URL" --merge --delete-branch --match-head-commit "$(git rev-parse HEAD)" || {
  echo "[land] Refused: audited PR merge failed cleanly (PR left open: $PR_URL)." >&2
  exit 1
}

git fetch -q origin main
if [ "$(git rev-parse --abbrev-ref HEAD)" = "main" ]; then
  git merge --ff-only -q origin/main
else
  git branch -f main origin/main
fi
echo "[land] Landed $CURRENT_BRANCH cleanly onto main via audited PR: $PR_URL"
