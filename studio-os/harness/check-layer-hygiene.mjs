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

if (errors.length > 0) {
  for (const msg of errors) {
    console.error(msg);
  }
  process.exit(1);
}

console.log(
  `[hygiene] PASS — Layer 1/adapter purity (${osFiles.length} files), no nested AGENTS/GEMINI.md, and asset/reference provenance verified.`,
);
