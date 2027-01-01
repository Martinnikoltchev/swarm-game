#!/usr/bin/env bash
set -euo pipefail

echo "[setup-env] Bootstrapping Autonomous Studio VM environment..."

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

# 1. Verify core toolchain
for cmd in git node pnpm python3 jq; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[setup-env] ERROR: Missing required tool '$cmd'" >&2
    exit 1
  fi
done
echo "[setup-env] Toolchain OK: node $(node -v), pnpm $(pnpm -v), git $(git --version | awk '{print $3}')"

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

# 4. Install Layer 3 game workspace JS/TS dependencies when game/package.json exists
if [ -f "game/package.json" ]; then
  if [ -f "game/pnpm-lock.yaml" ]; then
    pnpm --dir game install --frozen-lockfile
  else
    pnpm --dir game install
  fi

  # 5. Ensure Playwright Chromium is installed when playwright is present in game/
  if pnpm --dir game exec playwright --version >/dev/null 2>&1; then
    echo "[setup-env] Ensuring Playwright Chromium browser binary is installed..."
    pnpm --dir game exec playwright install chromium --with-deps >/dev/null 2>&1 || pnpm --dir game exec playwright install chromium
  fi
else
  echo "[setup-env] No game/package.json yet (pre-scaffold stage) — skipping pnpm install."
fi

# 6. Prepare clean outside-repo directory for blind Player-Only evaluations
mkdir -p /tmp/studio-blind-eval

echo "[setup-env] Bootstrap complete."
