#!/usr/bin/env bash
set -euo pipefail

echo "[setup-env] Bootstrapping Autonomous Studio VM environment..."

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

# 1. Verify core Layer 1 toolchain (stack-agnostic; log optional runtime tools if present)
for cmd in git jq; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[setup-env] ERROR: Missing required tool '$cmd'" >&2
    exit 1
  fi
done
TOOLCHAIN="git $(git --version | awk '{print $3}'), jq $(jq --version)"
if command -v node >/dev/null 2>&1; then
  TOOLCHAIN="$TOOLCHAIN, node $(node -v)"
fi
if command -v pnpm >/dev/null 2>&1; then
  TOOLCHAIN="$TOOLCHAIN, pnpm $(pnpm -v)"
fi
if command -v python3 >/dev/null 2>&1; then
  TOOLCHAIN="$TOOLCHAIN, python3 $(python3 --version | awk '{print $2}')"
fi
echo "[setup-env] Toolchain OK: $TOOLCHAIN"

# 2. Configure repo-local git identity if unset
if [ -z "$(git config user.name || true)" ]; then
  git config user.name "Autonomous Studio"
fi
if [ -z "$(git config user.email || true)" ]; then
  git config user.email "studio-bot@users.noreply.github.com"
fi

# 3. Wire GitHub CLI credential helper to active gh binary (avoid /usr/bin/gh vs /opt/antigravity/bin/gh mismatch)
if command -v gh >/dev/null 2>&1; then
  GH_BIN="$(command -v gh)"
  if "$GH_BIN" auth status >/dev/null 2>&1; then
    git config --local --unset-all credential.https://github.com.helper || true
    git config --local --add credential.https://github.com.helper ""
    git config --local --add credential.https://github.com.helper "!$GH_BIN auth git-credential"
    echo "[setup-env] GitHub CLI ($GH_BIN) authenticated and repo-local git credential helper configured."
  else
    echo "[setup-env] Note: gh not authenticated in this shell (relying on preconfigured git remote)."
  fi
fi

# 3b. Ensure single-branch cloud clones also fetch open round/* branches (prevents duplicate PRs)
if ! git config --local --get-all remote.origin.fetch 2>/dev/null | grep -Fqx '+refs/heads/round/*:refs/remotes/origin/round/*'; then
  git config --local --add remote.origin.fetch '+refs/heads/round/*:refs/remotes/origin/round/*'
  echo "[setup-env] Added origin fetch refspec for round/* branches."
fi

# 4. Bootstrap Layer 3 game workspace cleanly without stack lock-in
if [ -f "game/scripts/setup-game.sh" ]; then
  echo "[setup-env] Running Layer 3 game bootstrap (game/scripts/setup-game.sh)..."
  bash game/scripts/setup-game.sh
elif [ -f "game/package.json" ]; then
  HAS_DEPS="$(jq -r '((.dependencies // {}) | length) + ((.devDependencies // {}) | length)' game/package.json 2>/dev/null || echo 0)"
  if [ "$HAS_DEPS" -gt 0 ]; then
    if ! command -v pnpm >/dev/null 2>&1; then
      echo "[setup-env] ERROR: game/package.json declares dependencies, but 'pnpm' is not installed." >&2
      exit 1
    fi
    if [ -f "game/pnpm-lock.yaml" ]; then
      pnpm --dir game install --frozen-lockfile
    else
      pnpm --dir game install
    fi
  else
    echo "[setup-env] game/package.json has zero dependencies/devDependencies — skipping pnpm install."
  fi
else
  echo "[setup-env] No game/scripts/setup-game.sh or game/package.json yet (pre-scaffold stage) — skipping Layer 3 install."
fi

# 5. Prepare clean outside-repo directories for blind evaluations and raw captures
mkdir -p /tmp/studio-blind-eval /tmp/studio-raw-captures

echo "[setup-env] Bootstrap complete."
