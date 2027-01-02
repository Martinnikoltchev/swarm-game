#!/usr/bin/env node
/**
 * Structured ledger writer for project/state/rounds.jsonl.
 * Zero external npm dependencies.
 *
 * Usage:
 *   node studio-os/harness/record-round.mjs --json '{"round_id":...}' [--allow-dup]
 *   node studio-os/harness/record-round.mjs --file payload.json [--allow-dup]
 *   echo '{"round_id":...}' | node studio-os/harness/record-round.mjs [--allow-dup]
 *
 * Optional flags:
 *   --repo <dir>          Repository root (default: cwd)
 *   --out <path>          Explicit target JSONL path (default: <repo>/project/state/rounds.jsonl)
 *   --session-meta <path> Override session metadata path (default: /tmp/studio-session-meta.json)
 *   --allow-dup           Allow appending an identical (round_id, status, sha) entry
 */
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_MODES = new Set(['Finding', 'Making', 'Finishing', 'Retro', 'Checks']);
const ALLOWED_PILLARS = new Set([
  'sim',
  'animation',
  'art',
  'ui',
  'audio',
  'systems',
  'checks',
  'refactor',
  'studio',
]);
const ALLOWED_STATUSES = new Set(['landed', 'holding', 'dropped', 'open']);
const ON_LOAN_REQUIRED_KEYS = ['id', 'hypothesis', 'target_metric', 'settle_by_round', 'status'];

function fail(msg) {
  console.error(`[record-round] ERROR: ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = {
    jsonStr: null,
    filePath: null,
    repoDir: process.cwd(),
    outPath: null,
    sessionMetaPath: process.env.STUDIO_SESSION_META_PATH || '/tmp/studio-session-meta.json',
    allowDup: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      if (i + 1 >= argv.length) fail('--json requires a JSON string argument');
      opts.jsonStr = argv[++i];
    } else if (arg === '--file') {
      if (i + 1 >= argv.length) fail('--file requires a file path argument');
      opts.filePath = path.resolve(argv[++i]);
    } else if (arg === '--repo') {
      if (i + 1 >= argv.length) fail('--repo requires a directory argument');
      opts.repoDir = path.resolve(argv[++i]);
    } else if (arg === '--out') {
      if (i + 1 >= argv.length) fail('--out requires a file path argument');
      opts.outPath = path.resolve(argv[++i]);
    } else if (arg === '--session-meta') {
      if (i + 1 >= argv.length) fail('--session-meta requires a file path argument');
      opts.sessionMetaPath = path.resolve(argv[++i]);
    } else if (arg === '--allow-dup') {
      opts.allowDup = true;
    } else {
      fail(`unknown argument: ${arg}`);
    }
  }
  if (opts.jsonStr !== null && opts.filePath !== null) {
    fail('specify only one of --json or --file');
  }
  return opts;
}

function readRawInput(opts) {
  if (opts.jsonStr !== null) {
    return opts.jsonStr;
  }
  if (opts.filePath !== null) {
    if (!fs.existsSync(opts.filePath)) {
      fail(`input file not found: ${opts.filePath}`);
    }
    return fs.readFileSync(opts.filePath, 'utf8');
  }
  if (process.stdin.isTTY) {
    fail('no input provided (use --json <str>, --file <path>, or pipe JSON to stdin)');
  }
  return fs.readFileSync(0, 'utf8');
}

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function requireNonEmptyString(obj, field) {
  const val = obj[field];
  if (typeof val !== 'string' || val.trim().length === 0) {
    fail(`required field '${field}' must be a non-empty string`);
  }
  return val.trim();
}

function validateOnLoanItem(item, label) {
  if (!isPlainObject(item)) {
    fail(`${label} must be an object with keys: ${ON_LOAN_REQUIRED_KEYS.join(', ')}`);
  }
  for (const key of ON_LOAN_REQUIRED_KEYS) {
    const val = item[key];
    if (key === 'settle_by_round') {
      const ok =
        (typeof val === 'string' && val.trim().length > 0) ||
        (typeof val === 'number' && Number.isFinite(val));
      if (!ok) {
        fail(`${label}.${key} must be a non-empty string or finite number`);
      }
    } else if (typeof val !== 'string' || val.trim().length === 0) {
      fail(`${label}.${key} must be a non-empty string`);
    }
  }
}

function readSessionMeta(metaPath) {
  try {
    if (!fs.existsSync(metaPath)) return null;
    const raw = fs.readFileSync(metaPath, 'utf8');
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeSha(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const rawInput = readRawInput(opts).trim();
  if (!rawInput) {
    fail('empty JSON input');
  }

  let input;
  try {
    input = JSON.parse(rawInput);
  } catch (err) {
    fail(`invalid JSON input: ${err.message}`);
  }
  if (!isPlainObject(input)) {
    fail('input JSON must be a top-level object');
  }

  const roundId = requireNonEmptyString(input, 'round_id');
  const branch = requireNonEmptyString(input, 'branch');
  const milestone = requireNonEmptyString(input, 'milestone');
  const mode = requireNonEmptyString(input, 'mode');
  const pillar = requireNonEmptyString(input, 'pillar');
  const status = requireNonEmptyString(input, 'status');
  const summary = requireNonEmptyString(input, 'summary');

  if (!ALLOWED_MODES.has(mode)) {
    fail(`invalid mode '${mode}' (allowed: ${[...ALLOWED_MODES].join('|')})`);
  }
  if (!ALLOWED_PILLARS.has(pillar)) {
    fail(`invalid pillar '${pillar}' (allowed: ${[...ALLOWED_PILLARS].join('|')})`);
  }
  if (!ALLOWED_STATUSES.has(status)) {
    fail(`invalid status '${status}' (allowed: ${[...ALLOWED_STATUSES].join('|')})`);
  }

  if (input.on_loan !== undefined && input.on_loan !== null) {
    if (Array.isArray(input.on_loan)) {
      input.on_loan.forEach((item, idx) => validateOnLoanItem(item, `on_loan[${idx}]`));
    } else {
      validateOnLoanItem(input.on_loan, 'on_loan');
    }
  }
  if (input.ratchet_rulings !== undefined && input.ratchet_rulings !== null && !Array.isArray(input.ratchet_rulings)) {
    fail("optional field 'ratchet_rulings' must be an array");
  }
  if (
    input.friction_reports !== undefined &&
    input.friction_reports !== null &&
    !Array.isArray(input.friction_reports)
  ) {
    fail("optional field 'friction_reports' must be an array");
  }
  if (input.env !== undefined && input.env !== null && !isPlainObject(input.env)) {
    fail("optional field 'env' must be an object");
  }

  const sessionMeta = readSessionMeta(opts.sessionMetaPath);
  const metaModel =
    sessionMeta && typeof (sessionMeta.modelName ?? sessionMeta.model) === 'string'
      ? (sessionMeta.modelName ?? sessionMeta.model)
      : null;
  const metaConvId =
    sessionMeta && typeof (sessionMeta.conversationId ?? sessionMeta.conversation_id) === 'string'
      ? (sessionMeta.conversationId ?? sessionMeta.conversation_id)
      : null;

  const rawUnattended = process.env.AGY_UNATTENDED;
  const unattendedState = rawUnattended !== undefined && rawUnattended !== '' ? rawUnattended : 'unset';
  const isUnattended =
    unattendedState !== 'unset' && unattendedState !== '0' && unattendedState.toLowerCase() !== 'false';

  const existingEnv = isPlainObject(input.env) ? input.env : {};
  const mergedEnv = {
    ...existingEnv,
    model: existingEnv.model ?? metaModel ?? (isUnattended ? 'unattended' : 'unknown'),
    conversation_id: existingEnv.conversation_id ?? metaConvId ?? null,
    agy_unattended: existingEnv.agy_unattended ?? unattendedState,
  };

  const nowUtc = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const record = {
    ...input,
    round_id: roundId,
    recorded_utc:
      typeof input.recorded_utc === 'string' && input.recorded_utc.trim().length > 0
        ? input.recorded_utc.trim()
        : nowUtc,
    branch,
    milestone,
    mode,
    pillar,
    status,
    summary,
    env: mergedEnv,
  };

  // Preserve optional fields explicitly if supplied
  if (input.pr !== undefined) record.pr = input.pr;
  if (input.sha !== undefined) record.sha = input.sha;
  if (input.judges !== undefined) record.judges = input.judges;
  if (input.on_loan !== undefined) record.on_loan = input.on_loan;
  if (input.ratchet_rulings !== undefined) record.ratchet_rulings = input.ratchet_rulings;
  if (input.friction_reports !== undefined) record.friction_reports = input.friction_reports;

  const targetPath = opts.outPath || path.join(opts.repoDir, 'project', 'state', 'rounds.jsonl');
  const targetSha = normalizeSha(record.sha);

  let needsLeadingNewline = false;
  if (fs.existsSync(targetPath)) {
    const existingText = fs.readFileSync(targetPath, 'utf8');
    if (existingText.length > 0 && !existingText.endsWith('\n')) {
      needsLeadingNewline = true;
    }
    const lines = existingText.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch (err) {
        fail(`existing ledger ${targetPath}:${i + 1} is corrupt JSON: ${err.message}`);
      }
      if (!isPlainObject(parsed)) {
        fail(`existing ledger ${targetPath}:${i + 1} is not a JSON object`);
      }
      if (!opts.allowDup) {
        const sameId = parsed.round_id === record.round_id;
        const sameStatus = parsed.status === record.status;
        const sameSha = normalizeSha(parsed.sha) === targetSha;
        if (sameId && sameStatus && sameSha) {
          fail(
            `duplicate entry for (round_id=${record.round_id}, status=${record.status}, sha=${targetSha ?? 'null'}); pass --allow-dup to override`,
          );
        }
      }
    }
  } else {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const serialized = JSON.stringify(record);
  // Sanity check round-trip single-line integrity
  if (serialized.includes('\n') || serialized.includes('\r')) {
    fail('serialized record unexpectedly contained raw newline');
  }
  JSON.parse(serialized);

  const prefix = needsLeadingNewline ? '\n' : '';
  fs.appendFileSync(targetPath, `${prefix}${serialized}\n`, 'utf8');
  console.log(
    `[record-round] Appended ${record.round_id} (${record.mode}/${record.pillar}, status=${record.status}) to ${targetPath}`,
  );
}

main();
