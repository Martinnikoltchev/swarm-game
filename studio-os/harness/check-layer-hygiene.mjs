#!/usr/bin/env node
/**
 * Layer 1 purity, nested agent-doc guard, and asset/reference provenance check.
 * Zero external npm dependencies.
 *
 * Usage:
 *   node studio-os/harness/check-layer-hygiene.mjs [candidate_dir]
 */
import fs from 'node:fs';
import path from 'node:path';

const candidateDir = path.resolve(process.argv[2] || '.');

const BINARY_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.bmp',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.wav',
  '.mp3',
  '.ogg',
  '.mp4',
  '.webm',
  '.zip',
  '.gz',
  '.tar',
  '.pdf',
  '.glb',
  '.gltf',
  '.bin',
]);

// Constructed without embedding contiguous forbidden substrings in Layer 1 itself.
const LEGACY_STACK_PATHS = [
  ['packages', 'sim-core'].join('/'),
  ['apps', 'web'].join('/'),
];

const errors = [];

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

function walkFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '__pycache__') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasBoundedToken(text, token) {
  const re = new RegExp(`(?:^|[\\s\`'"(/\\\\\\[|])${escapeRegex(token)}(?:$|[\\s\`'"\\)\\],;:|.])`);
  return re.test(text);
}

function isMentioned(ledgerText, relFromRepo, relFromDir, baseName, opts = {}) {
  if (!ledgerText) return false;
  const { requireRelativePath = false, requireRepoPath = false } = opts;
  if (ledgerText.includes(relFromRepo)) {
    return true;
  }
  if (requireRepoPath) {
    return false;
  }
  if (relFromDir !== baseName && hasBoundedToken(ledgerText, relFromDir)) {
    return true;
  }
  if (requireRelativePath) {
    return false;
  }
  return hasBoundedToken(ledgerText, baseName);
}

// 1. Read project/project.json for forbid_in_os terms (if present)
let forbidTerms = [];
const projectJsonPath = path.join(candidateDir, 'project', 'project.json');
if (fs.existsSync(projectJsonPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(projectJsonPath, 'utf8'));
    if (parsed.forbid_in_os !== undefined) {
      if (!Array.isArray(parsed.forbid_in_os)) {
        errors.push('[hygiene] project/project.json: forbid_in_os must be an array of strings.');
      } else {
        for (const item of parsed.forbid_in_os) {
          if (typeof item === 'string' && item.trim().length > 0) {
            forbidTerms.push(item.trim());
          }
        }
      }
    }
  } catch (err) {
    errors.push(`[hygiene] Failed to parse project/project.json: ${err.message}`);
  }
}

// 2. Scan Layer 1 & root adapter text files for forbidden project terms and legacy stack paths
const osFiles = [];
const rootAgents = path.join(candidateDir, 'AGENTS.md');
if (fs.existsSync(rootAgents) && fs.statSync(rootAgents).isFile()) {
  osFiles.push(rootAgents);
}
for (const topDir of ['.agents', '.github', 'studio-os']) {
  walkFiles(path.join(candidateDir, topDir), osFiles);
}

for (const filePath of osFiles) {
  const buf = fs.readFileSync(filePath);
  if (isBinaryFile(filePath, buf)) continue;
  const rel = toPosix(path.relative(candidateDir, filePath));
  const lines = buf.toString('utf8').split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const lineLower = lines[i].toLowerCase();
    for (const term of forbidTerms) {
      if (lineLower.includes(term.toLowerCase())) {
        errors.push(
          `[hygiene] Forbidden project term '${term}' leaked into Layer 1 / adapter file ${rel}:${i + 1}`,
        );
      }
    }
    for (const legacy of LEGACY_STACK_PATHS) {
      if (lineLower.includes(legacy.toLowerCase())) {
        errors.push(
          `[hygiene] Legacy stack-coupled path '${legacy}' leaked into Layer 1 / adapter file ${rel}:${i + 1}`,
        );
      }
    }
  }
}

// 3. Forbid any nested AGENTS.md or GEMINI.md inside project/** or game/**
for (const scopedDir of ['project', 'game']) {
  const files = walkFiles(path.join(candidateDir, scopedDir));
  for (const filePath of files) {
    const baseUpper = path.basename(filePath).toUpperCase();
    if (baseUpper === 'AGENTS.MD' || baseUpper === 'GEMINI.MD') {
      const rel = toPosix(path.relative(candidateDir, filePath));
      errors.push(
        `[hygiene] Disallowed nested agent instruction file in ${scopedDir}/: ${rel} (keep agent instructions strictly at root / studio-os/)`,
      );
    }
  }
}

// 4. Verify provenance for game/content/baked/**, game/apps/*/assets/**, and project/benchmarks/references/**
const assetsMdPath = path.join(candidateDir, 'game', 'content', 'ASSETS.md');
const assetsMdText = fs.existsSync(assetsMdPath) ? fs.readFileSync(assetsMdPath, 'utf8') : '';

const assetIgnored = new Set(['.gitkeep', 'README.md', 'ASSETS.md']);
const trackedAssets = [];

const bakedDir = path.join(candidateDir, 'game', 'content', 'baked');
if (fs.existsSync(bakedDir) && fs.statSync(bakedDir).isDirectory()) {
  for (const filePath of walkFiles(bakedDir)) {
    const baseName = path.basename(filePath);
    if (assetIgnored.has(baseName)) continue;
    trackedAssets.push({
      baseName,
      relFromRepo: toPosix(path.relative(candidateDir, filePath)),
      relFromDir: toPosix(path.relative(bakedDir, filePath)),
      kind: 'baked asset',
    });
  }
}

const appsDir = path.join(candidateDir, 'game', 'apps');
if (fs.existsSync(appsDir) && fs.statSync(appsDir).isDirectory()) {
  const appEntries = fs.readdirSync(appsDir, { withFileTypes: true });
  appEntries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of appEntries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const appAssetsDir = path.join(appsDir, entry.name, 'assets');
    if (!fs.existsSync(appAssetsDir) || !fs.statSync(appAssetsDir).isDirectory()) continue;
    for (const filePath of walkFiles(appAssetsDir)) {
      const baseName = path.basename(filePath);
      if (assetIgnored.has(baseName)) continue;
      trackedAssets.push({
        baseName,
        relFromRepo: toPosix(path.relative(candidateDir, filePath)),
        relFromDir: toPosix(path.relative(appAssetsDir, filePath)),
        kind: 'app asset',
      });
    }
  }
}

const assetBaseCounts = new Map();
const assetRelDirCounts = new Map();
for (const item of trackedAssets) {
  assetBaseCounts.set(item.baseName, (assetBaseCounts.get(item.baseName) || 0) + 1);
  assetRelDirCounts.set(item.relFromDir, (assetRelDirCounts.get(item.relFromDir) || 0) + 1);
}

for (const item of trackedAssets) {
  const requireRelativePath = (assetBaseCounts.get(item.baseName) || 0) > 1;
  const requireRepoPath = (assetRelDirCounts.get(item.relFromDir) || 0) > 1;
  if (!isMentioned(assetsMdText, item.relFromRepo, item.relFromDir, item.baseName, { requireRelativePath, requireRepoPath })) {
    errors.push(
      `[hygiene] Unlogged ${item.kind} '${item.relFromRepo}' must be documented in game/content/ASSETS.md`,
    );
  }
}

const refsDir = path.join(candidateDir, 'project', 'benchmarks', 'references');
if (fs.existsSync(refsDir) && fs.statSync(refsDir).isDirectory()) {
  const refsReadmePath = path.join(refsDir, 'README.md');
  const refsReadmeText = fs.existsSync(refsReadmePath)
    ? fs.readFileSync(refsReadmePath, 'utf8')
    : '';
  const refsIgnored = new Set(['.gitkeep', 'README.md']);
  const refEntries = [];
  for (const filePath of walkFiles(refsDir)) {
    const baseName = path.basename(filePath);
    if (refsIgnored.has(baseName)) continue;
    refEntries.push({
      baseName,
      relFromRepo: toPosix(path.relative(candidateDir, filePath)),
      relFromDir: toPosix(path.relative(refsDir, filePath)),
    });
  }
  const refBaseCounts = new Map();
  for (const item of refEntries) {
    refBaseCounts.set(item.baseName, (refBaseCounts.get(item.baseName) || 0) + 1);
  }
  for (const item of refEntries) {
    const requireRelativePath = (refBaseCounts.get(item.baseName) || 0) > 1;
    const loggedInRefs = isMentioned(refsReadmeText, item.relFromRepo, item.relFromDir, item.baseName, { requireRelativePath });
    const loggedInAssets = isMentioned(assetsMdText, item.relFromRepo, item.relFromDir, item.baseName, { requireRelativePath });
    if (!loggedInRefs && !loggedInAssets) {
      errors.push(
        `[hygiene] Unlogged benchmark reference '${item.relFromRepo}' must be documented in project/benchmarks/references/README.md (or game/content/ASSETS.md)`,
      );
    }
  }
}

// 5. Validate project/state/rounds.jsonl (if present)
const roundsJsonlPath = path.join(candidateDir, 'project', 'state', 'rounds.jsonl');
if (fs.existsSync(roundsJsonlPath)) {
  if (!fs.statSync(roundsJsonlPath).isFile()) {
    errors.push('[hygiene] project/state/rounds.jsonl must be a regular file.');
  } else {
    const rawLines = fs.readFileSync(roundsJsonlPath, 'utf8').split(/\r?\n/);
    for (let i = 0; i < rawLines.length; i += 1) {
      const line = rawLines[i].trim();
      if (!line) continue;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch (err) {
        errors.push(`[hygiene] project/state/rounds.jsonl:${i + 1}: invalid JSON (${err.message})`);
        continue;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        errors.push(`[hygiene] project/state/rounds.jsonl:${i + 1}: each line must be a JSON object`);
        continue;
      }
      if (typeof parsed.round_id !== 'string' || parsed.round_id.trim().length === 0) {
        errors.push(`[hygiene] project/state/rounds.jsonl:${i + 1}: missing non-empty string 'round_id'`);
      }
      if (typeof parsed.status !== 'string' || parsed.status.trim().length === 0) {
        errors.push(`[hygiene] project/state/rounds.jsonl:${i + 1}: missing non-empty string 'status'`);
      }
    }
  }
}

// 6. Validate .agents/hooks.json (if present) against Antigravity hooks.md schema
const hooksJsonPath = path.join(candidateDir, '.agents', 'hooks.json');
if (fs.existsSync(hooksJsonPath)) {
  const FLAT_HOOK_EVENTS = new Set(['SessionStart', 'PreInvocation', 'PostInvocation', 'Stop']);
  const GROUPED_HOOK_EVENTS = new Set(['PreToolUse', 'PostToolUse']);
  const VALID_HOOK_EVENTS = new Set([...FLAT_HOOK_EVENTS, ...GROUPED_HOOK_EVENTS]);

  function tokenizeCommand(cmd) {
    const tokens = [];
    const re = /"([^"]+)"|'([^']+)'|(\S+)/g;
    let m;
    while ((m = re.exec(cmd)) !== null) {
      tokens.push(m[1] ?? m[2] ?? m[3]);
    }
    return tokens;
  }

  function validateHandler(handler, ctx, hooksDir) {
    if (!handler || typeof handler !== 'object' || Array.isArray(handler)) {
      errors.push(`[hygiene] .agents/hooks.json (${ctx}): handler must be a JSON object`);
      return;
    }
    if (handler.type !== undefined && handler.type !== 'command') {
      errors.push(`[hygiene] .agents/hooks.json (${ctx}): unsupported handler type '${handler.type}' (only 'command' supported)`);
    }
    if (handler.timeout !== undefined && (typeof handler.timeout !== 'number' || !Number.isFinite(handler.timeout) || handler.timeout <= 0)) {
      errors.push(`[hygiene] .agents/hooks.json (${ctx}): handler timeout must be a positive number`);
    }
    if (typeof handler.command !== 'string' || handler.command.trim().length === 0) {
      errors.push(`[hygiene] .agents/hooks.json (${ctx}): handler must specify a non-empty 'command' string`);
      return;
    }
    const tokens = tokenizeCommand(handler.command);
    for (let idx = 0; idx < tokens.length; idx += 1) {
      const tok = tokens[idx];
      if (tok.startsWith('../') || (idx === 0 && tok.startsWith('./'))) {
        const resolved = path.resolve(hooksDir, tok);
        if (!fs.existsSync(resolved)) {
          errors.push(
            `[hygiene] .agents/hooks.json (${ctx}): command script target '${tok}' does not exist (resolved from .agents/ to '${toPosix(path.relative(candidateDir, resolved))}')`,
          );
        }
      }
    }
  }

  try {
    const parsedHooks = JSON.parse(fs.readFileSync(hooksJsonPath, 'utf8'));
    const hooksDir = path.dirname(hooksJsonPath);
    if (!parsedHooks || typeof parsedHooks !== 'object' || Array.isArray(parsedHooks)) {
      errors.push('[hygiene] .agents/hooks.json: top-level value must be a JSON object mapping hook names to configs');
    } else {
      for (const [hookName, hookCfg] of Object.entries(parsedHooks)) {
        if (VALID_HOOK_EVENTS.has(hookName) && Array.isArray(hookCfg)) {
          errors.push(
            `[hygiene] .agents/hooks.json: top-level key '${hookName}' must be wrapped in a named hook object (e.g. {"studio-guard": {"${hookName}": [...]}})`,
          );
          continue;
        }
        if (!hookCfg || typeof hookCfg !== 'object' || Array.isArray(hookCfg)) {
          errors.push(`[hygiene] .agents/hooks.json (${hookName}): named hook config must be a JSON object`);
          continue;
        }
        let eventCount = 0;
        for (const [key, val] of Object.entries(hookCfg)) {
          if (key === 'enabled') {
            if (typeof val !== 'boolean') {
              errors.push(`[hygiene] .agents/hooks.json (${hookName}.enabled): must be a boolean`);
            }
            continue;
          }
          if (!VALID_HOOK_EVENTS.has(key)) {
            errors.push(
              `[hygiene] .agents/hooks.json (${hookName}.${key}): unknown hook event key (allowed: ${[...VALID_HOOK_EVENTS].join(', ')})`,
            );
            continue;
          }
          eventCount += 1;
          if (!Array.isArray(val)) {
            errors.push(`[hygiene] .agents/hooks.json (${hookName}.${key}): event value must be an array`);
            continue;
          }
          if (FLAT_HOOK_EVENTS.has(key)) {
            val.forEach((handler, idx) => validateHandler(handler, `${hookName}.${key}[${idx}]`, hooksDir));
          } else {
            val.forEach((group, gIdx) => {
              const gCtx = `${hookName}.${key}[${gIdx}]`;
              if (!group || typeof group !== 'object' || Array.isArray(group)) {
                errors.push(`[hygiene] .agents/hooks.json (${gCtx}): matcher group must be an object with 'hooks' array`);
                return;
              }
              if (group.matcher !== undefined && typeof group.matcher !== 'string') {
                errors.push(`[hygiene] .agents/hooks.json (${gCtx}.matcher): must be a string`);
              }
              if (!Array.isArray(group.hooks)) {
                errors.push(`[hygiene] .agents/hooks.json (${gCtx}.hooks): must be an array of handler objects`);
                return;
              }
              group.hooks.forEach((handler, hIdx) => validateHandler(handler, `${gCtx}.hooks[${hIdx}]`, hooksDir));
            });
          }
        }
        if (eventCount === 0) {
          errors.push(`[hygiene] .agents/hooks.json (${hookName}): named hook config must declare at least one valid hook event`);
        }
      }
    }
  } catch (err) {
    errors.push(`[hygiene] Failed to parse .agents/hooks.json: ${err.message}`);
  }
}

if (errors.length > 0) {
  for (const msg of errors) {
    console.error(msg);
  }
  process.exit(1);
}

console.log(
  `[hygiene] PASS — Layer 1/adapter purity (${osFiles.length} files), no nested AGENTS/GEMINI.md, schema/hooks, and asset/reference provenance verified.`,
);
