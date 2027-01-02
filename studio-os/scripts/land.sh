#!/usr/bin/env bash
# Land a round/* branch cleanly onto main via a SINGLE audited PR merge path.
# - Refuses running from round/_lock and self-re-execs origin/main's trusted land.sh
#   before creating any worktree when the candidate copy differs.
# - Mechanically enforces project/HALT, exact immutability of project/ROOT_ASK.md,
#   the Studio v4.0 write firewall using --no-renames (including studio-os/PLATFORM.md),
#   fail-fast [HOLDING PR title refusal, remote lease verification, and explicit
#   protocol_shift: expected declaration when protocolHash changes on game PRs.
# - For game branches, runs origin/main's trusted studio-os/scripts/check.sh.
# - For standalone protected branches, runs BOTH origin/main's trusted check
#   (when origin/main itself is healthy) AND candidate studio-os/scripts/check.sh
#   + studio-os/harness/self-test-os.mjs + (when present) game/checks/self-test.mjs.
# - Waits for the candidate PR's own ci-online.yml run to pass before merging,
#   uses ONLY `gh pr create` + `gh pr merge --merge --delete-branch` (NO direct
#   push to main fallback), and releases own lease + verifies branch deletion post-merge.
set -euo pipefail

SCRIPT_PATH="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
REEXEC_TMP="${STUDIO_LAND_REEXEC_TMP:-}"
base=""

cleanup() {
  if [ -n "${base:-}" ]; then
    git worktree remove --force "$base" 2>/dev/null || true
    rm -rf "$base"
  fi
  if [ -n "${REEXEC_TMP:-}" ]; then
    rm -f "$REEXEC_TMP"
  fi
}
trap cleanup EXIT

cd "$(git rev-parse --show-toplevel)"

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" = "round/_lock" ]; then
  echo "[land] Refused: cannot run land.sh from round/_lock." >&2
  exit 1
fi
if [[ "$CURRENT_BRANCH" != round/* ]]; then
  echo "[land] Refused: run land.sh from a round/* branch (currently on '$CURRENT_BRANCH')." >&2
  exit 1
fi

if [ -n "$(git status --porcelain)" ]; then
  echo "[land] Refused: commit all working-tree changes before landing." >&2
  exit 1
fi

git fetch -q origin main

# Trusted self-re-exec BEFORE git worktree add: always execute origin/main's land.sh when present and different.
if [ "${STUDIO_LAND_REEXEC:-0}" != "1" ] && git cat-file -e origin/main:studio-os/scripts/land.sh 2>/dev/null; then
  tmp_land="$(mktemp)"
  git show origin/main:studio-os/scripts/land.sh > "$tmp_land"
  if ! cmp -s "$SCRIPT_PATH" "$tmp_land"; then
    STUDIO_LAND_REEXEC=1 STUDIO_LAND_REEXEC_TMP="$tmp_land" exec bash "$tmp_land" "$@"
  fi
  rm -f "$tmp_land"
fi
unset STUDIO_LAND_REEXEC STUDIO_LAND_REEXEC_TMP

BASE_SHA="$(git rev-parse origin/main)"

base="$(mktemp -d)"
git worktree add -q --detach "$base" origin/main

# Fail-fast (a): Founder HALT guard
if [ -f "$base/project/HALT" ] || [ -f "project/HALT" ]; then
  echo "[land] Refused: project/HALT is present." >&2
  exit 1
fi

git merge -q --no-edit origin/main || {
  echo "[land] Merge conflict with origin/main. Resolve cleanly and re-run." >&2
  exit 1
}

# Fail-fast (a): Verify project/ROOT_ASK.md is strictly untouched by autonomous round/* branches
cmp -s project/ROOT_ASK.md "$base/project/ROOT_ASK.md" || {
  echo "[land] Refused: project/ROOT_ASK.md can only be edited by the Founder." >&2
  exit 1
}

# Fail-fast (b): Mechanically enforce the Studio v4.0 write firewall (with --no-renames to close rename bypasses):
# Protected OS (including studio-os/PLATFORM.md), benchmark, adapter, and check paths cannot be modified
# in the same branch as game code.
CHANGED_FILES="$(git diff --no-renames --name-only origin/main...HEAD)"
TOUCHED_PROTECTED=0
TOUCHED_CHECKS=0
TOUCHED_GAME=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  case "$f" in
    README.md|game/README.md|game/content/ASSETS.md) ;;
    game/checks/*|studio-os/scripts/*|studio-os/harness/*)
      TOUCHED_PROTECTED=1
      TOUCHED_CHECKS=1
      ;;
    studio-os/*|AGENTS.md|.agents/*|.github/*|.gitignore|project/benchmarks/*|project/project.json)
      TOUCHED_PROTECTED=1
      ;;
    project/*) ;;
    *)
      TOUCHED_GAME=1
      ;;
  esac
done <<< "$CHANGED_FILES"

if [ "$TOUCHED_PROTECTED" -eq 1 ] && [ "$TOUCHED_GAME" -eq 1 ]; then
  echo "[land] Refused: write firewall violation—protected governance/benchmark/check files (studio-os/**, AGENTS.md, .agents/**, .github/**, .gitignore, project/benchmarks/**, project/project.json, game/checks/**) must land in their own standalone branch, never alongside game code." >&2
  exit 1
fi

# Fail-fast (c): Refuse landing if an existing open PR for this branch carries a [HOLDING tag
if command -v gh >/dev/null 2>&1; then
  PRE_PR_JSON="$(gh pr list --head "$CURRENT_BRANCH" --state open --json title,url,baseRefName,isDraft 2>/dev/null || true)"
  if [ -n "$PRE_PR_JSON" ]; then
    PRE_PR_TITLE="$(jq -r 'if type == "array" then (.[0].title // "") else (.title // "") end' <<< "$PRE_PR_JSON" 2>/dev/null || true)"
    if [ -n "$PRE_PR_TITLE" ] && grep -qi '\[HOLDING' <<< "$PRE_PR_TITLE"; then
      echo "[land] Refused: PR title contains [HOLDING ('$PRE_PR_TITLE'). Clear holding status before landing." >&2
      exit 1
    fi
  fi
fi

# Fail-fast (d): Verify remote lease is not held by a different active branch
LOCK_SCRIPT=""
if [ -f "$base/studio-os/scripts/acquire-lock.sh" ]; then
  LOCK_SCRIPT="$base/studio-os/scripts/acquire-lock.sh"
elif [ -f "studio-os/scripts/acquire-lock.sh" ]; then
  LOCK_SCRIPT="studio-os/scripts/acquire-lock.sh"
fi
if [ -n "$LOCK_SCRIPT" ]; then
  bash "$LOCK_SCRIPT" verify "$CURRENT_BRANCH" || {
    echo "[land] Refused: foreign active lease prevents landing '$CURRENT_BRANCH'." >&2
    exit 1
  }
fi

# Fail-fast (e): Protocol-shift brief check on game PRs modifying a protocol-lock.json protocolHash
if [ "$TOUCHED_GAME" -eq 1 ]; then
  SHIFTED_LOCKS=()
  while IFS= read -r f; do
    [ -z "$f" ] && continue
    case "$f" in
      game/*/protocol-lock.json|game/protocol-lock.json)
        if [ -f "$base/$f" ]; then
          BASE_PROTO_HASH="$(jq -r '.protocolHash // ""' "$base/$f" 2>/dev/null || true)"
          CAND_PROTO_HASH=""
          if [ -f "$f" ]; then
            CAND_PROTO_HASH="$(jq -r '.protocolHash // ""' "$f" 2>/dev/null || true)"
          fi
          if [ -n "$BASE_PROTO_HASH" ] && [ "$BASE_PROTO_HASH" != "$CAND_PROTO_HASH" ]; then
            SHIFTED_LOCKS+=("${f}:${BASE_PROTO_HASH}->${CAND_PROTO_HASH}")
          fi
        fi
        ;;
    esac
  done <<< "$CHANGED_FILES"

  if [ "${#SHIFTED_LOCKS[@]}" -gt 0 ]; then
    PROTOCOL_SHIFT_DECLARED=0
    for feat_file in project/state/features/FEAT-*.md; do
      if [ -f "$feat_file" ] && grep -Eqi 'protocol_shift:[[:space:]]*expected' "$feat_file"; then
        PROTOCOL_SHIFT_DECLARED=1
        break
      fi
    done

    if [ "$PROTOCOL_SHIFT_DECLARED" -eq 0 ]; then
      FEAT_PATCH="$(git log origin/main..HEAD -p -- project/state/features/ 2>/dev/null || true)"
      if [ -n "$FEAT_PATCH" ] && grep -Eqi 'protocol_shift:[[:space:]]*expected' <<< "$FEAT_PATCH"; then
        PROTOCOL_SHIFT_DECLARED=1
      fi
    fi

    if [ "$PROTOCOL_SHIFT_DECLARED" -eq 0 ] && command -v gh >/dev/null 2>&1; then
      COMMIT_MSGS="$(git log origin/main..HEAD --format='%B' 2>/dev/null || true)"
      ISSUE_NUMS="$(grep -Eoi '(fix(es|ed)?|close[sd]?|refs?|resolves?)[[:space:]:]*#[0-9]+' <<< "$COMMIT_MSGS" | grep -Eo '[0-9]+' | sort -u || true)"
      while IFS= read -r inum || [ -n "$inum" ]; do
        [ -z "$inum" ] && continue
        ISSUE_RAW="$(gh issue view "$inum" --json body 2>/dev/null || true)"
        if [ -n "$ISSUE_RAW" ]; then
          ISSUE_BODY="$(jq -r '.body // ""' <<< "$ISSUE_RAW" 2>/dev/null || printf '%s\n' "$ISSUE_RAW")"
          if [ -n "$ISSUE_BODY" ] && grep -Eqi 'protocol_shift:[[:space:]]*expected' <<< "$ISSUE_BODY"; then
            PROTOCOL_SHIFT_DECLARED=1
            break
          fi
        fi
      done <<< "$ISSUE_NUMS"
    fi

    if [ "$PROTOCOL_SHIFT_DECLARED" -eq 0 ]; then
      echo "[land] Refused: protocolHash changed without protocol_shift: expected declaration (${SHIFTED_LOCKS[*]})." >&2
      exit 1
    fi
  fi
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

# Single audited PR merge path (NEVER directly push to main)
if ! command -v gh >/dev/null 2>&1; then
  echo "[land] Refused: gh CLI unavailable for audited PR merge." >&2
  exit 1
fi

# Fail-soft visibility check: warn loudly if latest completed online CI on main is red (never blocks fix PRs)
CI_MAIN_JSON="$(gh run list --branch main --workflow ci-online.yml --status completed --limit 1 --json databaseId,conclusion,url,headSha 2>/dev/null || true)"
if [ -n "$CI_MAIN_JSON" ]; then
  CI_MAIN_CONCLUSION="$(jq -r 'if type == "array" then (.[0].conclusion // "") else (.conclusion // "") end' <<< "$CI_MAIN_JSON" 2>/dev/null || true)"
  case "$CI_MAIN_CONCLUSION" in
    failure|timed_out|startup_failure)
      CI_MAIN_ID="$(jq -r 'if type == "array" then (.[0].databaseId // "") else (.databaseId // "") end' <<< "$CI_MAIN_JSON" 2>/dev/null || true)"
      CI_MAIN_URL="$(jq -r 'if type == "array" then (.[0].url // "") else (.url // "") end' <<< "$CI_MAIN_JSON" 2>/dev/null || true)"
      CI_MAIN_SHA="$(jq -r 'if type == "array" then ((.[0].headSha // "")[0:7]) else ((.headSha // "")[0:7]) end' <<< "$CI_MAIN_JSON" 2>/dev/null || true)"
      echo "[land] WARNING: latest completed online CI on main ended '${CI_MAIN_CONCLUSION}' (run ${CI_MAIN_ID:-?}, commit ${CI_MAIN_SHA:-?}: ${CI_MAIN_URL:-no-url})." >&2
      if [ -n "$CI_MAIN_ID" ]; then
        echo "[land]          Inspect annotations offline via: gh run view ${CI_MAIN_ID} --json jobs --jq '.jobs[] | select(.conclusion==\"failure\" or .conclusion==\"timed_out\" or .conclusion==\"startup_failure\") | .databaseId' | while IFS= read -r jid || [ -n \"\$jid\" ]; do [ -n \"\$jid\" ] && gh api \"repos/:owner/:repo/check-runs/\$jid/annotations\"; done" >&2
      fi
      ;;
  esac
fi

git push -u -q origin "$CURRENT_BRANCH" || {
  echo "[land] Refused: failed to push branch '$CURRENT_BRANCH' to origin." >&2
  exit 1
}

OPEN_PR_RAW="$(gh pr list --head "$CURRENT_BRANCH" --state open --json title,url,baseRefName,isDraft 2>/dev/null || true)"
OPEN_PR=""
if [ -n "$OPEN_PR_RAW" ]; then
  OPEN_PR="$(jq -c 'if type == "array" then (.[0] // empty) else (if (.url // "") != "" then . else empty end) end' <<< "$OPEN_PR_RAW" 2>/dev/null || true)"
fi

if [ -n "$OPEN_PR" ]; then
  PR_TITLE="$(jq -r '.title // ""' <<< "$OPEN_PR")"
  if [ -n "$PR_TITLE" ] && grep -qi '\[HOLDING' <<< "$PR_TITLE"; then
    echo "[land] Refused: PR title contains [HOLDING ('$PR_TITLE'). Clear holding status before landing." >&2
    exit 1
  fi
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

HEAD_SHA="$(git rev-parse HEAD)"

# Wait for candidate PR's own ci-online.yml run against HEAD_SHA before merging
if [ "${STUDIO_SKIP_ONLINE_CI_WAIT:-0}" != "1" ] && [ -f "$base/.github/workflows/ci-online.yml" ]; then
  CI_TIMEOUT="${STUDIO_ONLINE_CI_TIMEOUT:-360}"
  CI_POLL_SEC="${STUDIO_ONLINE_CI_POLL_SEC:-5}"
  CI_APPEAR_GRACE="${STUDIO_ONLINE_CI_APPEAR_GRACE:-60}"
  CI_START_TS="$(date -u +%s)"
  CI_SEEN_RUN=0
  RUN_ID=""
  RUN_STATUS=""

  while true; do
    CI_RUN_JSON="$(gh run list --workflow ci-online.yml --commit "$HEAD_SHA" --event pull_request --limit 5 --json databaseId,status,conclusion,url 2>/dev/null || true)"
    RUN_OBJ=""
    if [ -n "$CI_RUN_JSON" ]; then
      RUN_OBJ="$(jq -c 'if type == "array" then (.[0] // empty) else (if (.status // .conclusion // .databaseId) then . else empty end) end' <<< "$CI_RUN_JSON" 2>/dev/null || true)"
    fi
    if [ -z "$RUN_OBJ" ]; then
      CI_RUN_JSON="$(gh run list --workflow ci-online.yml --commit "$HEAD_SHA" --limit 5 --json databaseId,status,conclusion,url 2>/dev/null || true)"
      if [ -n "$CI_RUN_JSON" ]; then
        RUN_OBJ="$(jq -c 'if type == "array" then (.[0] // empty) else (if (.status // .conclusion // .databaseId) then . else empty end) end' <<< "$CI_RUN_JSON" 2>/dev/null || true)"
      fi
    fi

    NOW_TS="$(date -u +%s)"
    ELAPSED=$((NOW_TS - CI_START_TS))

    if [ -n "$RUN_OBJ" ]; then
      CI_SEEN_RUN=1
      RUN_ID="$(jq -r '.databaseId // ""' <<< "$RUN_OBJ" 2>/dev/null || true)"
      RUN_STATUS="$(jq -r '.status // ""' <<< "$RUN_OBJ" 2>/dev/null || true)"
      RUN_CONCLUSION="$(jq -r '.conclusion // ""' <<< "$RUN_OBJ" 2>/dev/null || true)"
      RUN_URL="$(jq -r '.url // ""' <<< "$RUN_OBJ" 2>/dev/null || true)"

      if [ "$RUN_STATUS" = "completed" ]; then
        if [ "$RUN_CONCLUSION" = "success" ]; then
          echo "[land] Candidate PR online CI passed (run ${RUN_ID:-?}: ${RUN_URL:-ok})."
          break
        else
          echo "[land] Refused: candidate PR online CI failed (conclusion=${RUN_CONCLUSION:-unknown}, run=${RUN_ID:-?}, url=${RUN_URL:-no-url})." >&2
          if [ -n "$RUN_ID" ]; then
            JOBS_RAW="$(gh run view "$RUN_ID" --json jobs 2>/dev/null || true)"
            FAILED_JOBS="$(jq -r '(.jobs // [])[] | select(.conclusion=="failure" or .conclusion=="timed_out" or .conclusion=="startup_failure" or .conclusion=="cancelled" or .conclusion=="action_required") | .databaseId // empty' <<< "$JOBS_RAW" 2>/dev/null || true)"
            while IFS= read -r jid || [ -n "$jid" ]; do
              [ -z "$jid" ] && continue
              echo "[land] --- Annotations for failed job ${jid} ---" >&2
              gh api "repos/:owner/:repo/check-runs/${jid}/annotations" >&2 2>/dev/null || true
            done <<< "$FAILED_JOBS"
          fi
          exit 1
        fi
      fi
    else
      if [ "$CI_SEEN_RUN" -eq 0 ] && [ "$ELAPSED" -ge "$CI_APPEAR_GRACE" ]; then
        echo "[land] Refused: candidate PR online CI (ci-online.yml) for commit ${HEAD_SHA:0:7} never appeared within ${CI_APPEAR_GRACE}s (PR left open: $PR_URL)." >&2
        exit 1
      fi
    fi

    if [ "$ELAPSED" -ge "$CI_TIMEOUT" ]; then
      echo "[land] Refused: candidate PR online CI timed out after ${CI_TIMEOUT}s (run=${RUN_ID:-none}, status=${RUN_STATUS:-none}, PR left open: $PR_URL)." >&2
      exit 1
    fi

    sleep "$CI_POLL_SEC"
  done
fi

# Wait up to ~20s for GitHub to finish computing PR mergeability against HEAD_SHA
PR_READY_POLL=0
while [ "$PR_READY_POLL" -lt 11 ]; do
  PR_VIEW_JSON="$(gh pr view "$PR_URL" --json mergeable,headRefOid 2>/dev/null || true)"
  if [ -n "$PR_VIEW_JSON" ]; then
    PR_MERGEABLE="$(jq -r '.mergeable // "UNKNOWN"' <<< "$PR_VIEW_JSON" 2>/dev/null || echo "UNKNOWN")"
    PR_HEAD_OID="$(jq -r '.headRefOid // ""' <<< "$PR_VIEW_JSON" 2>/dev/null || echo "")"
    if [ "$PR_HEAD_OID" = "$HEAD_SHA" ] && [ "$PR_MERGEABLE" != "UNKNOWN" ] && [ -n "$PR_MERGEABLE" ]; then
      if [ "$PR_MERGEABLE" = "CONFLICTING" ]; then
        echo "[land] Refused: PR $PR_URL reports mergeable=CONFLICTING against main. Merge origin/main cleanly and re-run." >&2
        exit 1
      fi
      break
    fi
  fi
  PR_READY_POLL=$((PR_READY_POLL + 1))
  if [ "$PR_READY_POLL" -lt 11 ]; then
    sleep 2
  fi
done

MERGED=0
RETRY_DELAYS=(0 2 5 10)
TOTAL_ATTEMPTS="${#RETRY_DELAYS[@]}"
for idx in "${!RETRY_DELAYS[@]}"; do
  DELAY="${RETRY_DELAYS[$idx]}"
  ATTEMPT=$((idx + 1))
  if [ "$DELAY" -gt 0 ]; then
    echo "[land] Transient PR merge error; retrying in ${DELAY}s (attempt ${ATTEMPT}/${TOTAL_ATTEMPTS})..." >&2
    sleep "$DELAY"
  fi

  git fetch -q origin main
  if [ "$(git rev-parse origin/main)" != "$BASE_SHA" ]; then
    echo "[land] Refused: origin/main moved after gates ran ($BASE_SHA -> $(git rev-parse origin/main)). Re-run land.sh (PR left open: $PR_URL)." >&2
    exit 1
  fi

  if gh pr merge "$PR_URL" --merge --delete-branch --match-head-commit "$HEAD_SHA"; then
    MERGED=1
    break
  fi
done

if [ "$MERGED" -ne 1 ]; then
  echo "[land] Refused: audited PR merge failed cleanly after ${TOTAL_ATTEMPTS} attempts (PR left open: $PR_URL)." >&2
  exit 1
fi

# Post-merge cleanup: release own lease and verify remote round/* branch deletion
if [ -n "$LOCK_SCRIPT" ]; then
  bash "$LOCK_SCRIPT" release "$CURRENT_BRANCH" 2>/dev/null || true
elif [ -f "studio-os/scripts/acquire-lock.sh" ]; then
  bash studio-os/scripts/acquire-lock.sh release "$CURRENT_BRANCH" 2>/dev/null || true
fi

if [ -n "$(git ls-remote --heads origin "$CURRENT_BRANCH" 2>/dev/null || true)" ]; then
  git push -q origin --delete "$CURRENT_BRANCH" 2>/dev/null || true
fi

git fetch -q origin main
if [ "$(git rev-parse --abbrev-ref HEAD)" = "main" ]; then
  git merge --ff-only -q origin/main
else
  git branch -f main origin/main
fi
echo "[land] Landed $CURRENT_BRANCH cleanly onto main via audited PR: $PR_URL"
