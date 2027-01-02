#!/usr/bin/env bash
# Pure git-plumbing remote lease manager for autonomous studio sessions.
# Uses refs/heads/round/_lock without ever modifying the working tree, index, or HEAD.
#
# Subcommands:
#   acquire <branch> [ttl_sec=2400]
#   verify <branch>
#   release <branch>
#   status
set -euo pipefail

REMOTE="${STUDIO_LOCK_REMOTE:-origin}"
LOCK_REF="refs/heads/round/_lock"
REMOTE_TRACKING_REF="refs/remotes/${REMOTE}/round/_lock"

usage() {
  cat >&2 <<'EOF'
Usage:
  acquire-lock.sh acquire <branch> [ttl_sec=2400]
  acquire-lock.sh verify <branch>
  acquire-lock.sh release <branch>
  acquire-lock.sh status
EOF
  exit 2
}

if [ "$#" -lt 1 ]; then
  usage
fi

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "[lock] ERROR: must be run inside a git repository." >&2
  exit 1
fi

CMD="$1"
shift

# Fetch live remote lock state without touching working tree or HEAD.
# Sets global OLD (commit SHA or empty) and LOCK_RAW (lock.json text or empty).
fetch_remote_lock() {
  local ls_out
  if ! ls_out="$(git ls-remote --heads "$REMOTE" "$LOCK_REF")"; then
    echo "[lock] ERROR: failed to query remote '${REMOTE}' for ${LOCK_REF}." >&2
    exit 1
  fi
  OLD="$(printf '%s\n' "$ls_out" | awk 'NR==1 {print $1}')"
  LOCK_RAW=""
  if [ -n "$OLD" ]; then
    git fetch -q "$REMOTE" "+${LOCK_REF}:${REMOTE_TRACKING_REF}"
    OLD="$(git rev-parse --verify "${REMOTE_TRACKING_REF}")"
    LOCK_RAW="$(git show "${OLD}:lock.json" 2>/dev/null || true)"
  else
    git update-ref -d "$REMOTE_TRACKING_REF" 2>/dev/null || true
  fi
}

# Parse LOCK_RAW and evaluate expiration against current UTC time.
# Prints tab-separated fields: present, active, expired, branch, session_id, started_utc, expires_utc, ttl_sec
parse_lock_fields() {
  LOCK_RAW_ENV="$LOCK_RAW" OLD_ENV="$OLD" node -e '
const oldSha = process.env.OLD_ENV || "";
const raw = process.env.LOCK_RAW_ENV || "";
if (!oldSha) {
  console.log(["false", "false", "false", "", "", "", "", ""].join("\t"));
  process.exit(0);
}
let parsed = null;
try {
  const obj = JSON.parse(raw);
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    parsed = obj;
  }
} catch {}
const branch = parsed && typeof parsed.branch === "string" ? parsed.branch : "";
const sessionId = parsed && typeof parsed.session_id === "string" ? parsed.session_id : "";
const startedUtc = parsed && typeof parsed.started_utc === "string" ? parsed.started_utc : "";
const expiresUtc = parsed && typeof parsed.expires_utc === "string" ? parsed.expires_utc : "";
const ttlSec = parsed && typeof parsed.ttl_sec === "number" && Number.isFinite(parsed.ttl_sec) ? String(parsed.ttl_sec) : "";
const expiresMs = expiresUtc ? Date.parse(expiresUtc) : NaN;
const expired = !Number.isFinite(expiresMs) || Date.now() > expiresMs;
const active = !expired;
console.log(["true", String(active), String(expired), branch, sessionId, startedUtc, expiresUtc, ttlSec].join("\t"));
'
}

resolve_session_id() {
  if [ -n "${STUDIO_SESSION_ID:-}" ]; then
    printf '%s' "$STUDIO_SESSION_ID"
    return
  fi
  local meta_path="${STUDIO_SESSION_META_PATH:-/tmp/studio-session-meta.json}"
  local from_meta=""
  if [ -f "$meta_path" ]; then
    from_meta="$(META_PATH="$meta_path" node -e '
const fs = require("node:fs");
try {
  const obj = JSON.parse(fs.readFileSync(process.env.META_PATH, "utf8"));
  if (obj && typeof obj.conversationId === "string" && obj.conversationId.trim()) {
    process.stdout.write(obj.conversationId.trim());
  }
} catch {}
' 2>/dev/null || true)"
  fi
  if [ -n "$from_meta" ]; then
    printf '%s' "$from_meta"
  else
    printf '%s-%s-%s' "${HOSTNAME:-local}" "$$" "$(date -u +%s)"
  fi
}

case "$CMD" in
  status)
    if [ "$#" -ne 0 ]; then
      usage
    fi
    fetch_remote_lock
    LOCK_RAW_ENV="$LOCK_RAW" OLD_ENV="$OLD" node -e '
const oldSha = process.env.OLD_ENV || "";
const raw = process.env.LOCK_RAW_ENV || "";
if (!oldSha) {
  console.log(JSON.stringify({
    active: false,
    present: false,
    expired: false,
    branch: null,
    session_id: null,
    started_utc: null,
    expires_utc: null,
    ttl_sec: null,
    commit: null,
  }));
  process.exit(0);
}
let parsed = null;
try {
  const obj = JSON.parse(raw);
  if (obj && typeof obj === "object" && !Array.isArray(obj)) {
    parsed = obj;
  }
} catch {}
const branch = parsed && typeof parsed.branch === "string" ? parsed.branch : null;
const session_id = parsed && typeof parsed.session_id === "string" ? parsed.session_id : null;
const started_utc = parsed && typeof parsed.started_utc === "string" ? parsed.started_utc : null;
const expires_utc = parsed && typeof parsed.expires_utc === "string" ? parsed.expires_utc : null;
const ttl_sec = parsed && typeof parsed.ttl_sec === "number" && Number.isFinite(parsed.ttl_sec) ? parsed.ttl_sec : null;
const expiresMs = expires_utc ? Date.parse(expires_utc) : NaN;
const expired = !Number.isFinite(expiresMs) || Date.now() > expiresMs;
console.log(JSON.stringify({
  active: !expired,
  present: true,
  expired,
  branch,
  session_id,
  started_utc,
  expires_utc,
  ttl_sec,
  commit: oldSha,
}));
'
    ;;

  verify)
    if [ "$#" -ne 1 ] || [ -z "$1" ]; then
      usage
    fi
    REQ_BRANCH="$1"
    fetch_remote_lock
    IFS=$'\t' read -r L_PRESENT L_ACTIVE L_EXPIRED L_BRANCH L_SESSION L_STARTED L_EXPIRES L_TTL <<< "$(parse_lock_fields)"
    if [ "$L_PRESENT" = "false" ] || [ "$L_EXPIRED" = "true" ] || [ "$L_BRANCH" = "$REQ_BRANCH" ]; then
      exit 0
    fi
    echo "[lock] Refused: active lease held by '${L_BRANCH}' until ${L_EXPIRES} (session=${L_SESSION:-unknown}; requested by '${REQ_BRANCH}')." >&2
    exit 1
    ;;

  acquire)
    if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ -z "$1" ]; then
      usage
    fi
    REQ_BRANCH="$1"
    TTL_SEC="${2:-2400}"
    if [ "$REQ_BRANCH" = "round/_lock" ]; then
      echo "[lock] Refused: cannot acquire lease for reserved ref 'round/_lock'." >&2
      exit 1
    fi
    if ! [[ "$TTL_SEC" =~ ^-?[0-9]+$ ]]; then
      echo "[lock] Refused: ttl_sec must be an integer (got '${TTL_SEC}')." >&2
      exit 1
    fi

    fetch_remote_lock
    IFS=$'\t' read -r L_PRESENT L_ACTIVE L_EXPIRED L_BRANCH L_SESSION L_STARTED L_EXPIRES L_TTL <<< "$(parse_lock_fields)"

    if [ "$L_PRESENT" = "true" ] && [ "$L_EXPIRED" = "false" ] && [ "$L_BRANCH" != "$REQ_BRANCH" ]; then
      echo "[lock] Refused: active lease held by '${L_BRANCH}' until ${L_EXPIRES} (session=${L_SESSION:-unknown}; requested by '${REQ_BRANCH}')." >&2
      exit 1
    fi

    SESSION_ID="$(resolve_session_id)"
    PAYLOAD="$(BRANCH_ENV="$REQ_BRANCH" SESSION_ENV="$SESSION_ID" TTL_ENV="$TTL_SEC" node -e '
const nowMs = Date.now();
const ttlSec = Number.parseInt(process.env.TTL_ENV, 10);
const payload = {
  branch: process.env.BRANCH_ENV,
  session_id: process.env.SESSION_ENV,
  started_utc: new Date(nowMs).toISOString(),
  expires_utc: new Date(nowMs + ttlSec * 1000).toISOString(),
  ttl_sec: ttlSec,
};
process.stdout.write(JSON.stringify(payload));
')"

    EXPIRES_UTC="$(PAYLOAD_ENV="$PAYLOAD" node -e 'process.stdout.write(JSON.parse(process.env.PAYLOAD_ENV).expires_utc)')"

    BLOB_SHA="$(printf '%s\n' "$PAYLOAD" | git hash-object -w --stdin)"
    TREE_SHA="$(printf '100644 blob %s\tlock.json\n' "$BLOB_SHA" | git mktree)"

    AUTHOR_NAME="${GIT_AUTHOR_NAME:-$(git config user.name 2>/dev/null || echo 'Studio OS Lock')}"
    AUTHOR_EMAIL="${GIT_AUTHOR_EMAIL:-$(git config user.email 2>/dev/null || echo 'studio-lock@local')}"
    COMMITTER_NAME="${GIT_COMMITTER_NAME:-$AUTHOR_NAME}"
    COMMITTER_EMAIL="${GIT_COMMITTER_EMAIL:-$AUTHOR_EMAIL}"

    COMMIT_MSG="[skip-heartbeat] studio-lock: ${REQ_BRANCH} (ttl=${TTL_SEC}s, expires=${EXPIRES_UTC})"
    NEW="$(
      printf '%s\n' "$COMMIT_MSG" | \
      GIT_AUTHOR_NAME="$AUTHOR_NAME" \
      GIT_AUTHOR_EMAIL="$AUTHOR_EMAIL" \
      GIT_COMMITTER_NAME="$COMMITTER_NAME" \
      GIT_COMMITTER_EMAIL="$COMMITTER_EMAIL" \
      git commit-tree "$TREE_SHA"
    )"

    if [ -z "$OLD" ]; then
      if ! git push -q "$REMOTE" "${NEW}:${LOCK_REF}"; then
        echo "[lock] Refused: failed to create remote lease ${LOCK_REF} (concurrent acquisition race)." >&2
        exit 1
      fi
    else
      if ! git push -q --force-with-lease="${LOCK_REF}:${OLD}" "$REMOTE" "${NEW}:${LOCK_REF}"; then
        echo "[lock] Refused: CAS push failed for ${LOCK_REF} (remote lock changed concurrently)." >&2
        exit 1
      fi
    fi

    git update-ref "$REMOTE_TRACKING_REF" "$NEW" 2>/dev/null || true
    printf '%s\n' "$PAYLOAD"
    ;;

  release)
    if [ "$#" -ne 1 ] || [ -z "$1" ]; then
      usage
    fi
    REQ_BRANCH="$1"
    fetch_remote_lock
    if [ -z "$OLD" ]; then
      exit 0
    fi
    IFS=$'\t' read -r L_PRESENT L_ACTIVE L_EXPIRED L_BRANCH L_SESSION L_STARTED L_EXPIRES L_TTL <<< "$(parse_lock_fields)"
    if [ "$L_BRANCH" != "$REQ_BRANCH" ]; then
      echo "[lock] Refused: lease is owned by '${L_BRANCH}', cannot release on behalf of '${REQ_BRANCH}'." >&2
      exit 1
    fi
    if ! git push -q --force-with-lease="${LOCK_REF}:${OLD}" "$REMOTE" ":${LOCK_REF}"; then
      echo "[lock] Refused: CAS release failed for ${LOCK_REF} (remote lock changed concurrently)." >&2
      exit 1
    fi
    git update-ref -d "$REMOTE_TRACKING_REF" 2>/dev/null || true
    ;;

  *)
    usage
    ;;
esac
