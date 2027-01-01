import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * 100-Round Binary Asset Bloat Guard (protected path).
 *
 * Fails closed if any tracked or untracked non-ignored file under
 * `game/content/baked/` or `game/apps/web/assets/` is a symlink or exceeds
 * 2 MiB (unless explicitly allowlisted in `$BASE_DIR/game/checks/baked-size-allowlist.txt`).
 *
 * Invoked by both `game/checks/check-game.sh` (Gate #8) and `game/checks/ci-online.sh`.
 *
 * Usage:
 *   node game/checks/check-asset-bloat.mjs [candidate_dir] [base_dir]
 */
const args = process.argv.slice(2);
if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: node game/checks/check-asset-bloat.mjs [candidate_dir] [base_dir]');
  process.exit(0);
}
if (args.length > 2) {
  console.error('Usage: node game/checks/check-asset-bloat.mjs [candidate_dir] [base_dir]');
  process.exit(2);
}

const candidateDir = path.resolve(args[0] ?? '.');
const baseDir = path.resolve(args[1] ?? candidateDir);
const maxBytes = 2 * 1024 * 1024; // 2 MiB
const assetRootRels = ['game/content/baked', 'game/apps/web/assets'];
const assetRoots = assetRootRels.map((rel) => ({
  rel,
  abs: path.join(candidateDir, rel),
}));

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
      ['-C', candidateDir, 'ls-files', '-z', '--', ...assetRootRels],
      ['-C', candidateDir, 'ls-files', '-z', '--others', '--exclude-standard', '--', ...assetRootRels],
    ]) {
      const out = execFileSync('git', gitArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      for (const entry of out.split('\0')) {
        if (entry) relPaths.add(entry.replaceAll('\\', '/'));
      }
    }
  }
} catch {
  usedGit = false;
}

if (!usedGit) {
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else relPaths.add(path.relative(candidateDir, full).replaceAll('\\', '/'));
    }
  };
  for (const root of assetRoots) {
    if (fs.existsSync(root.abs)) walk(root.abs);
  }
}

const violations = [];
let checkedCount = 0;
for (const repoRel of [...relPaths].sort()) {
  if (path.basename(repoRel) === '.gitkeep') continue;
  const fullPath = path.join(candidateDir, repoRel);
  if (!fs.existsSync(fullPath)) continue;
  const st = fs.lstatSync(fullPath);
  const matchingRoot = assetRoots.find((r) => repoRel === r.rel || repoRel.startsWith(`${r.rel}/`));
  const rootLabel = matchingRoot ? `${matchingRoot.rel}/` : 'asset directory';
  if (st.isSymbolicLink()) {
    violations.push(`${repoRel}: symlinks are forbidden inside ${rootLabel}`);
    continue;
  }
  if (!st.isFile()) continue;
  checkedCount += 1;
  const subRel = matchingRoot
    ? path.relative(matchingRoot.abs, fullPath).replaceAll('\\', '/')
    : repoRel;
  if (st.size > maxBytes && !allowlist.has(subRel) && !allowlist.has(repoRel)) {
    const mib = (st.size / (1024 * 1024)).toFixed(2);
    violations.push(`${repoRel}: ${mib} MiB (${st.size} bytes) exceeds 2 MiB asset limit`);
  }
}

if (violations.length > 0) {
  console.error('[check:game] REFUSED (100-round asset bloat guard):');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(
  `[check:game] Asset bloat guard OK (${checkedCount} asset(s) checked across game/content/baked & game/apps/web/assets, max 2.00 MiB).`,
);
