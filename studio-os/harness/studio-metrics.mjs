#!/usr/bin/env node
/**
 * Zero-dependency Studio OS macro-telemetry & automatic alarm calculator.
 * Reads project/state/rounds.jsonl (if present), live git metadata (never scanning round/_lock),
 * and stack-agnostic workspace file sizes / LOC.
 *
 * Usage:
 *   node studio-os/harness/studio-metrics.mjs [repo_dir] [--json] [--quiet]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.bmp',
  '.woff', '.woff2', '.ttf', '.otf',
  '.wav', '.mp3', '.ogg', '.mp4', '.webm',
  '.zip', '.gz', '.tar', '.pdf', '.glb', '.gltf', '.bin', '.wasm', '.pyc',
]);

const EXCLUDED_GAME_DIRS = new Set([
  '.git', 'node_modules', '__pycache__', 'dist', 'build', 'baked',
  'target', '.next', '.cache', 'out', 'vendor',
]);

const EXCLUDED_GAME_FILES = new Set([
  '.gitkeep',
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'Cargo.lock',
  'poetry.lock',
  'protocol-lock.json',
]);

const NON_CODE_EXTS = new Set(['.md', '.lock', '.map']);

const NON_GAME_PILLARS = new Set(['checks', 'refactor', 'studio']);
const NON_GAME_MODES = new Set(['Retro', 'Checks']);

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function isBinaryFile(filePath, buf) {
  if (BINARY_EXTS.has(path.extname(filePath).toLowerCase())) {
    return true;
  }
  const sampleLen = Math.min(buf.length, 8192);
  for (let i = 0; i < sampleLen; i += 1) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function countLines(buf) {
  if (buf.length === 0) return 0;
  let lines = 0;
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] === 10) lines += 1;
  }
  if (buf[buf.length - 1] !== 10) lines += 1;
  return lines;
}

function walkSourceFiles(dirPath, opts, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  let stat;
  try {
    stat = fs.lstatSync(dirPath);
  } catch {
    return out;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) return out;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (opts.skipDirs.has(entry.name)) continue;
      walkSourceFiles(path.join(dirPath, entry.name), opts, out);
    } else if (entry.isFile()) {
      if (EXCLUDED_GAME_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (NON_CODE_EXTS.has(ext) || BINARY_EXTS.has(ext)) continue;
      out.push(path.join(dirPath, entry.name));
    }
  }
  return out;
}

function parseRoundNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.trunc(val);
  }
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 10);
  }
  const match = trimmed.match(/^(?:round[-_]?|r)0*(\d+)$/i);
  if (match) {
    return Number.parseInt(match[1], 10);
  }
  return null;
}

function safeGit(repoDir, args) {
  try {
    return execFileSync('git', args, {
      cwd: repoDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function normalizeOnLoan(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object');
  if (typeof raw === 'object') return [raw];
  return [];
}

function parseArgs(argv) {
  let repoDir = process.cwd();
  let jsonFlag = false;
  let quietFlag = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      jsonFlag = true;
    } else if (arg === '--quiet' || arg === '-q') {
      quietFlag = true;
    } else if (!arg.startsWith('-')) {
      repoDir = path.resolve(arg);
    }
  }
  return { repoDir, jsonFlag, quietFlag };
}

function computeMetrics(repoDir) {
  // 1. Boot kernel size: AGENTS.md + studio-os/PLATFORM.md + project/state/ROADMAP.md
  const bootFiles = [
    'AGENTS.md',
    path.join('studio-os', 'PLATFORM.md'),
    path.join('project', 'state', 'ROADMAP.md'),
  ];
  let bootKernelBytes = 0;
  const bootKernelBreakdown = {};
  for (const rel of bootFiles) {
    const full = path.join(repoDir, rel);
    let bytes = 0;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      bytes = fs.statSync(full).size;
    }
    bootKernelBytes += bytes;
    bootKernelBreakdown[toPosix(rel)] = bytes;
  }
  const bootKernelKb = Number((bootKernelBytes / 1024).toFixed(2));

  // 2. Stack-agnostic checks LOC vs game source LOC + max game file
  const checksDir = path.join(repoDir, 'game', 'checks');
  const gameDir = path.join(repoDir, 'game');

  const checkFiles = walkSourceFiles(checksDir, {
    skipDirs: new Set(['.git', 'node_modules', '__pycache__']),
  });
  let checksLoc = 0;
  for (const filePath of checkFiles) {
    const buf = fs.readFileSync(filePath);
    if (isBinaryFile(filePath, buf)) continue;
    checksLoc += countLines(buf);
  }

  const gameSkipDirs = new Set([...EXCLUDED_GAME_DIRS, 'checks']);
  const gameFiles = walkSourceFiles(gameDir, { skipDirs: gameSkipDirs });
  let gameLoc = 0;
  let maxGameFile = { path: null, loc: 0 };
  for (const filePath of gameFiles) {
    const buf = fs.readFileSync(filePath);
    if (isBinaryFile(filePath, buf)) continue;
    const loc = countLines(buf);
    gameLoc += loc;
    const rel = toPosix(path.relative(repoDir, filePath));
    if (loc > maxGameFile.loc || (loc === maxGameFile.loc && maxGameFile.path !== null && rel < maxGameFile.path)) {
      maxGameFile = { path: rel, loc };
    }
  }

  const checksToGameLocRatio = gameLoc > 0 ? Number((checksLoc / gameLoc).toFixed(4)) : 0;

  // 3. Parse project/state/rounds.jsonl (if present)
  const roundsPath = path.join(repoDir, 'project', 'state', 'rounds.jsonl');
  const allRounds = [];
  let roundsParseErrors = 0;
  if (fs.existsSync(roundsPath) && fs.statSync(roundsPath).isFile()) {
    const rawLines = fs.readFileSync(roundsPath, 'utf8').split(/\r?\n/);
    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          allRounds.push(parsed);
        } else {
          roundsParseErrors += 1;
        }
      } catch {
        roundsParseErrors += 1;
      }
    }
  }

  // Track latest numeric round and full on_loan lifecycle across rounds.jsonl
  let latestRoundNum = null;
  const loanMap = new Map();
  for (const entry of allRounds) {
    const rNum = parseRoundNumber(entry.round_id);
    if (rNum !== null && (latestRoundNum === null || rNum > latestRoundNum)) {
      latestRoundNum = rNum;
    }
    for (const item of normalizeOnLoan(entry.on_loan)) {
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : null;
      if (!id) continue;
      const prev = loanMap.get(id) || {};
      loanMap.set(id, {
        ...prev,
        ...item,
        id,
        last_seen_round: entry.round_id ?? prev.last_seen_round ?? null,
      });
    }
  }

  const activeOnLoan = [];
  const overdueOnLoan = [];
  for (const loan of loanMap.values()) {
    const status = typeof loan.status === 'string' ? loan.status.trim().toLowerCase() : 'active';
    if (status === 'active' || status === 'open' || status === 'overdue') {
      activeOnLoan.push(loan);
      const settleNum = parseRoundNumber(loan.settle_by_round);
      const isOverdue =
        status === 'overdue' ||
        (latestRoundNum !== null && settleNum !== null && latestRoundNum > settleNum);
      if (isOverdue) {
        overdueOnLoan.push(loan);
      }
    }
  }

  const rolling5Entries = allRounds.slice(-5);
  let nonGameCount = 0;
  const pillarMix = {};
  let ratchetRulingsCount = 0;
  let frictionCount = 0;

  for (const entry of rolling5Entries) {
    const pillar = typeof entry.pillar === 'string' ? entry.pillar.trim() : '';
    const mode = typeof entry.mode === 'string' ? entry.mode.trim() : '';
    if (NON_GAME_PILLARS.has(pillar) || NON_GAME_MODES.has(mode)) {
      nonGameCount += 1;
    }
    if (pillar) {
      pillarMix[pillar] = (pillarMix[pillar] || 0) + 1;
    }
    if (Array.isArray(entry.ratchet_rulings)) {
      ratchetRulingsCount += entry.ratchet_rulings.length;
    }
    if (Array.isArray(entry.friction_reports)) {
      frictionCount += entry.friction_reports.length;
    }
  }

  let consecutiveSamePillar = 0;
  if (rolling5Entries.length > 0) {
    const lastPillar =
      typeof rolling5Entries[rolling5Entries.length - 1].pillar === 'string'
        ? rolling5Entries[rolling5Entries.length - 1].pillar.trim()
        : '';
    if (lastPillar) {
      for (let i = rolling5Entries.length - 1; i >= 0; i -= 1) {
        const p = typeof rolling5Entries[i].pillar === 'string' ? rolling5Entries[i].pillar.trim() : '';
        if (p === lastPillar) {
          consecutiveSamePillar += 1;
        } else {
          break;
        }
      }
    }
  }

  const nonGameRoundRatio =
    rolling5Entries.length > 0 ? Number((nonGameCount / rolling5Entries.length).toFixed(2)) : 0;

  // 4. Live git metadata (fail-soft, explicitly never scanning round/_lock)
  const branch = safeGit(repoDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const headSha = safeGit(repoDir, ['rev-parse', '--short', 'HEAD']);
  const rawRoundRefs = safeGit(repoDir, [
    'for-each-ref',
    '--format=%(refname:short)',
    'refs/heads/round',
    'refs/remotes/origin/round',
  ]);
  const activeRoundBranches = rawRoundRefs
    ? rawRoundRefs
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter((r) => r.length > 0 && r !== 'round/_lock' && r !== 'origin/round/_lock' && !r.endsWith('/round/_lock'))
    : [];

  // 5. Compute alarms
  const alarms = [];
  if (bootKernelKb > 12) {
    alarms.push('BOOT_BLOAT');
  }
  if (checksToGameLocRatio > 0.7) {
    alarms.push('HARNESS_BLOAT');
  }
  if (maxGameFile.loc > 2000) {
    alarms.push('MONOLITH');
  }
  if (consecutiveSamePillar >= 2) {
    alarms.push('PILLAR_STAGNATION');
  }
  if (overdueOnLoan.length > 0) {
    alarms.push('OVERDUE_LOAN');
  }

  return {
    boot_kernel_kb: bootKernelKb,
    boot_kernel_bytes: bootKernelBytes,
    boot_kernel_breakdown: bootKernelBreakdown,
    checks_loc: checksLoc,
    game_loc: gameLoc,
    checks_to_game_loc_ratio: checksToGameLocRatio,
    max_game_file: maxGameFile,
    total_rounds_logged: allRounds.length,
    rounds_parse_errors: roundsParseErrors,
    rolling_5: {
      window_size: rolling5Entries.length,
      non_game_round_ratio: nonGameRoundRatio,
      pillar_mix: pillarMix,
      consecutive_same_pillar: consecutiveSamePillar,
      active_on_loan: activeOnLoan,
      overdue_on_loan: overdueOnLoan,
      ratchet_rulings_count: ratchetRulingsCount,
      friction_count: frictionCount,
    },
    git: {
      branch: branch === 'round/_lock' ? null : branch,
      head_sha: headSha,
      active_round_branches: activeRoundBranches,
    },
    alarms,
  };
}

const { repoDir, jsonFlag, quietFlag } = parseArgs(process.argv.slice(2));
const metrics = computeMetrics(repoDir);

if (jsonFlag) {
  console.log(JSON.stringify(metrics, null, 2));
} else if (!quietFlag) {
  const maxDesc = metrics.max_game_file.path
    ? `${metrics.max_game_file.path} (${metrics.max_game_file.loc} LOC)`
    : 'none';
  const alarmDesc = metrics.alarms.length > 0 ? metrics.alarms.join(', ') : 'NONE';
  console.log(
    `[studio-metrics] boot_kernel=${metrics.boot_kernel_kb} KB | checks/game=${metrics.checks_to_game_loc_ratio} (${metrics.checks_loc}/${metrics.game_loc} LOC) | max_file=${maxDesc}`,
  );
  console.log(
    `[studio-metrics] rolling_5 (n=${metrics.rolling_5.window_size}): non_game=${metrics.rolling_5.non_game_round_ratio} | streak=${metrics.rolling_5.consecutive_same_pillar} | on_loan=${metrics.rolling_5.active_on_loan.length} (overdue=${metrics.rolling_5.overdue_on_loan.length}) | ratchet_rulings=${metrics.rolling_5.ratchet_rulings_count} | friction=${metrics.rolling_5.friction_count}`,
  );
  console.log(`[studio-metrics] alarms: ${alarmDesc}`);
}
