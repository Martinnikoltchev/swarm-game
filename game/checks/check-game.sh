#!/usr/bin/env bash
# Protected Layer 3 game verification gate invoked by studio-os/scripts/check.sh:
#   bash "$base_dir/game/checks/check-game.sh" "$candidate_dir" "$base_dir"
#
# Runs all 8 game-specific trusted gates strictly from "$base_dir/game/checks"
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

# 8. 100-round asset bloat guard: fail if any tracked binary under game/content/baked/ exceeds 2 MiB (unless allowlisted)
CANDIDATE_DIR="$CANDIDATE_DIR" BASE_DIR="$BASE_DIR" node <<'EOF'
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const candidateDir = path.resolve(process.env.CANDIDATE_DIR);
const baseDir = path.resolve(process.env.BASE_DIR);
const bakedDir = path.join(candidateDir, 'game/content/baked');
const maxBytes = 2 * 1024 * 1024; // 2 MiB

const allowlistPath = path.join(baseDir, 'game/checks/baked-size-allowlist.txt');
const allowlist = new Set();
if (fs.existsSync(allowlistPath)) {
  for (const rawLine of fs.readFileSync(allowlistPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    allowlist.add(line.replaceAll('\\', '/'));
  }
}

const relPaths = new Set();
let usedGit = false;
try {
  const inside = execFileSync('git', ['-C', candidateDir, 'rev-parse', '--is-inside-work-tree'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  if (inside === 'true') {
    usedGit = true;
    for (const gitArgs of [
      ['-C', candidateDir, 'ls-files', '-z', '--', 'game/content/baked'],
      ['-C', candidateDir, 'ls-files', '-z', '--others', '--exclude-standard', '--', 'game/content/baked'],
    ]) {
      const out = execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      for (const entry of out.split('\0')) {
        if (entry) relPaths.add(entry);
      }
    }
  }
} catch {
  usedGit = false;
}

if (!usedGit && fs.existsSync(bakedDir)) {
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else relPaths.add(path.relative(candidateDir, full).replaceAll('\\', '/'));
    }
  };
  walk(bakedDir);
}

const violations = [];
let checkedCount = 0;
for (const repoRel of [...relPaths].sort()) {
  if (path.basename(repoRel) === '.gitkeep') continue;
  const fullPath = path.join(candidateDir, repoRel);
  if (!fs.existsSync(fullPath)) continue;
  const st = fs.lstatSync(fullPath);
  if (st.isSymbolicLink()) {
    violations.push(`${repoRel}: symlinks are forbidden inside game/content/baked/`);
    continue;
  }
  if (!st.isFile()) continue;
  checkedCount += 1;
  const bakedRel = path.relative(bakedDir, fullPath).replaceAll('\\', '/');
  if (st.size > maxBytes && !allowlist.has(bakedRel) && !allowlist.has(repoRel)) {
    const mib = (st.size / (1024 * 1024)).toFixed(2);
    violations.push(`${repoRel}: ${mib} MiB (${st.size} bytes) exceeds 2 MiB baked-asset limit`);
  }
}

if (violations.length > 0) {
  console.error('[check:game] REFUSED (100-round asset bloat guard):');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(`[check:game] Asset bloat guard OK (${checkedCount} baked asset(s) checked, max 2.00 MiB).`);
EOF

echo "[check:game] ALL 8 TRUSTED GAME GATES PASSED."
