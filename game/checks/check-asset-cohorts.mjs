import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Mechanical HF4a Asset Cohort Completeness & Format Parity Gate (protected path).
 * Verifies every active catalog entity (GUARDIAN_ORDER, PAYLOAD_ORDER, hero, 4 enemy roles)
 * has valid `[sx, sy, sw, sh]` frames in `game/content/baked/atlases.json`, resolves to a
 * non-empty baked file, and uses one uniform image format across `manifest.textures`.
 * Usage: node game/checks/check-asset-cohorts.mjs [candidate_dir] [sim_dist_dir]
 */
const args = process.argv.slice(2);
if (args.includes('-h') || args.includes('--help')) {
  console.log('Usage: node game/checks/check-asset-cohorts.mjs [candidate_dir] [sim_dist_dir]');
  process.exit(0);
}
if (args.length > 2) {
  console.error('Usage: node game/checks/check-asset-cohorts.mjs [candidate_dir] [sim_dist_dir]');
  process.exit(2);
}

const candidateDir = path.resolve(args[0] ?? '.');
const simDistDir = path.resolve(args[1] ?? path.join(candidateDir, 'game/packages/sim-core/dist'));
const bakedDir = path.join(candidateDir, 'game/content/baked');
const manifestPath = path.join(bakedDir, 'atlases.json');
const VALID_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg', '.avif', '.ktx2']);
const ENEMY_ROLES = ['swarmer', 'thrower', 'heavy', 'boss'];

const fail = (lines) => {
  console.error(`[check:cohorts] HF4a FAILED (${lines.length} violation(s)):`);
  for (const line of lines) console.error(`[check:cohorts] HF4a: ${line}`);
  process.exit(1);
};

const simEntry = path.join(simDistDir, 'index.js');
if (!fs.existsSync(simEntry)) fail([`missing sim-core entry at ${simEntry}`]);
const sim = await import(pathToFileURL(simEntry).href);
if (!Array.isArray(sim.GUARDIAN_ORDER) || !sim.GUARDIAN_ORDER.length) fail(['GUARDIAN_ORDER missing or empty']);
if (!Array.isArray(sim.PAYLOAD_ORDER) || !sim.PAYLOAD_ORDER.length) fail(['PAYLOAD_ORDER missing or empty']);
if (!fs.existsSync(manifestPath)) fail([`missing atlas manifest at ${manifestPath}`]);

let manifest;
try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (err) { fail([`invalid JSON in ${manifestPath}: ${err.message}`]); }
const { textures, frames } = manifest ?? {};
if (!textures || typeof textures !== 'object' || Array.isArray(textures) || !Object.keys(textures).length) fail(['atlases.json missing non-empty manifest.textures']);
if (!frames || typeof frames !== 'object' || Array.isArray(frames) || !Object.keys(frames).length) fail(['atlases.json missing non-empty manifest.frames']);

const violations = [];
const extBuckets = new Map();
const verifiedRefs = new Set();

for (const [texKey, texRef] of Object.entries(textures)) {
  if (typeof texRef !== 'string' || !texRef.trim()) { violations.push(`texture '${texKey}' has empty path`); continue; }
  const relFile = texRef.replace(/^\.?\//, '').replace(/^assets\//, '');
  const fullPath = path.resolve(bakedDir, relFile);
  const relFromBaked = path.relative(bakedDir, fullPath);
  if (relFromBaked.startsWith('..') || path.isAbsolute(relFromBaked)) { violations.push(`texture '${texKey}' ('${texRef}') escapes game/content/baked/`); continue; }
  const ext = path.extname(relFile).toLowerCase();
  if (!VALID_EXTS.has(ext)) violations.push(`texture '${texKey}' ('${texRef}') has unbaked/unsupported format '${ext || '(none)'}'`);
  else extBuckets.set(ext, [...(extBuckets.get(ext) ?? []), texKey]);
  if (!fs.existsSync(fullPath)) { violations.push(`texture '${texKey}' ('${texRef}') missing file game/content/baked/${relFile}`); continue; }
  const st = fs.lstatSync(fullPath);
  if (st.isSymbolicLink() || !st.isFile() || st.size <= 0) { violations.push(`texture '${texKey}' ('${texRef}') must be a non-empty regular file`); continue; }
  verifiedRefs.add(texRef);
  verifiedRefs.add(texKey);
}

if (extBuckets.size > 1) {
  const detail = [...extBuckets.entries()].map(([ext, keys]) => `${ext}: [${keys.join(', ')}]`).join('; ');
  violations.push(`mixed image formats across manifest.textures (${detail})`);
}

const required = [
  ...sim.GUARDIAN_ORDER.map((id) => ['guardian', id]),
  ...sim.PAYLOAD_ORDER.map((id) => ['payload', id]),
  ['hero', 'hero'],
  ...ENEMY_ROLES.map((id) => ['enemy', id]),
];

for (const [cohort, id] of required) {
  const frame = frames[id];
  if (!frame || typeof frame !== 'object') { violations.push(`missing ${cohort} frame '${id}' in manifest.frames`); continue; }
  const px = frame.px;
  if (!Array.isArray(px) || px.length !== 4 || !px.every((n) => typeof n === 'number' && Number.isFinite(n)) || px[0] < 0 || px[1] < 0 || px[2] <= 0 || px[3] <= 0) {
    violations.push(`${cohort} frame '${id}' has invalid px rect ${JSON.stringify(px)}`);
  }
  const ref = frame.atlas ?? frame.texture;
  if (typeof ref !== 'string' || !ref || !verifiedRefs.has(ref)) {
    violations.push(`${cohort} frame '${id}' references missing or unverified texture '${ref ?? '(none)'}'`);
  }
}

if (violations.length > 0) fail(violations);
const fmt = [...extBuckets.keys()][0] ?? 'unknown';
console.log(`[check:cohorts] HF4a OK — ${required.length} frames verified (${sim.GUARDIAN_ORDER.length} guardians, ${sim.PAYLOAD_ORDER.length} payloads, hero, ${ENEMY_ROLES.length} enemies) across ${Object.keys(textures).length} uniform ${fmt} textures.`);
