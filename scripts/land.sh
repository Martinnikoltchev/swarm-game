#!/usr/bin/env bash
# Land a round/* branch cleanly onto main via a SINGLE audited PR merge path.
# - Mechanically enforces studio/HALT, exact immutability of studio/ROOT_ASK.md,
#   and the expanded write firewall (protected governance/gate/instrument files
#   must land in their own standalone branch, never alongside game/app code).
# - For game branches, runs origin/main's trusted scripts/check.sh.
# - For standalone protected branches, runs BOTH origin/main's trusted check
#   (when origin/main itself is healthy) AND the candidate's own scripts/check.sh
#   + packages/verify/self-test.mjs before allowing merge.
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

# Mechanically enforce the expanded write firewall:
# Protected governance/gate/instrument paths cannot be modified in the same branch as game/app code.
CHANGED_FILES="$(git diff --name-only origin/main...HEAD)"
TOUCHED_PROTECTED=0
TOUCHED_INSTRUMENT_CODE=0
TOUCHED_NON_GOVERNANCE=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    scripts/land.sh|scripts/check.sh|packages/verify/*)
      TOUCHED_PROTECTED=1
      TOUCHED_INSTRUMENT_CODE=1
      ;;
    AGENTS.md|.agents/*|.github/*|studio/ratchets.json|studio/ops/ratchet_review_request.schema.json|studio/ops/ratchet_overrides.jsonl)
      TOUCHED_PROTECTED=1
      ;;
    studio/LOG.md|studio/DECISIONS.md|studio/ROADMAP.md|studio/TECH_DEFAULTS.md|studio/GAME_DESIGN.md|studio/ASSETS.md|studio/COMPETITOR_MAP.md|studio/rounds/*|studio/evals/*|studio/archive/*|README.md)
      ;;
    *)
      TOUCHED_NON_GOVERNANCE=1
      ;;
  esac
done <<< "$CHANGED_FILES"

if [ "$TOUCHED_PROTECTED" -eq 1 ] && [ "$TOUCHED_NON_GOVERNANCE" -eq 1 ]; then
  echo "[land] Refused: write firewall violation—protected governance/gate/instrument files (AGENTS.md, .agents/**, .github/**, ratchets, ratchet overrides/schema, check.sh, land.sh, packages/verify/**) must land in their own standalone branch, never alongside game/app code." >&2
  exit 1
fi

# Run verification gates
if [ "$TOUCHED_PROTECTED" -eq 1 ]; then
  echo "[land] Protected branch detected: validating against origin/main AND candidate self-verification."
  if [ -f "$base/scripts/check.sh" ]; then
    if ! bash "$base/scripts/check.sh" "$PWD" "$base"; then
      if [ "$TOUCHED_INSTRUMENT_CODE" -eq 1 ] && ! bash "$base/scripts/check.sh" "$base" "$base"; then
        echo "[land] Note: origin/main's check.sh is broken on origin/main itself; proceeding to enforce candidate check.sh + self-test.mjs." >&2
      else
        echo "[land] Refused by checks on origin/main." >&2
        exit 1
      fi
    fi
  fi

  if [ -f "scripts/check.sh" ]; then
    bash scripts/check.sh "$PWD" "$PWD" || {
      echo "[land] Refused: candidate's own scripts/check.sh failed." >&2
      exit 1
    }
  else
    echo "[land] Refused: protected branch is missing scripts/check.sh." >&2
    exit 1
  fi

  if [ -f "packages/verify/self-test.mjs" ]; then
    node packages/verify/self-test.mjs || {
      echo "[land] Refused: candidate's packages/verify/self-test.mjs failed." >&2
      exit 1
    }
  else
    echo "[land] Refused: protected branch is missing packages/verify/self-test.mjs." >&2
    exit 1
  fi
else
  if [ -f "$base/scripts/check.sh" ]; then
    bash "$base/scripts/check.sh" "$PWD" "$base" || {
      echo "[land] Refused by checks on origin/main." >&2
      exit 1
    }
  else
    echo "[land] Note: origin/main has no scripts/check.sh yet (pre-scaffold stage)."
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
git branch -f main origin/main
echo "[land] Landed $CURRENT_BRANCH cleanly onto main via audited PR: $PR_URL"
