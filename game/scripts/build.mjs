import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHECK_ONLY = process.argv.includes('--check-only');

function collectFiles(dir, ext) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, ext));
    } else if (entry.isFile() && entry.name.endsWith(ext)) {
      results.push(full);
    }
  }
  return results.sort();
}

function resetDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function transpileDir(srcDir, outDir, sourcePrefix) {
  const files = collectFiles(srcDir, '.ts');
  for (const file of files) {
    const rel = path.relative(srcDir, file);
    const source = fs.readFileSync(file, 'utf8');
    // Node 22 built-in erasable TypeScript stripping preserves exact line numbers.
    // Layout-invariant package-relative sourceUrl ensures bit-exact parity with build-trusted.mjs.
    const sourceUrl = `${sourcePrefix}/${rel.replaceAll('\\', '/')}`;
    const js = stripTypeScriptTypes(source, { mode: 'strip', sourceUrl });
    if (!CHECK_ONLY) {
      const dest = path.join(outDir, rel.replace(/\.ts$/, '.js'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, js, 'utf8');
    }
  }
  return files.length;
}

function copyAssetTree(srcDir, destDir) {
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === '.gitkeep') continue;
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyAssetTree(src, dest);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      copied += 1;
    }
  }
  return copied;
}

const simSrc = path.join(ROOT, 'packages/sim-core/src');
const simDist = path.join(ROOT, 'packages/sim-core/dist');
const webRoot = path.join(ROOT, 'apps/web');
const webSrc = path.join(webRoot, 'src');
const webDist = path.join(webRoot, 'dist');
const bakedAssetsSrc = path.join(ROOT, 'content/baked');

if (!CHECK_ONLY) {
  resetDir(simDist);
  resetDir(webDist);
}

const simCount = transpileDir(simSrc, simDist, 'sim-core/src');
const webCount = transpileDir(webSrc, path.join(webDist, 'js'), 'web/src');

if (!CHECK_ONLY) {
  // Stage pure browser-native ESM vendor copy of sim-core (zero bundler needed).
  const vendorSim = path.join(webDist, 'vendor/sim-core');
  fs.mkdirSync(vendorSim, { recursive: true });
  for (const file of collectFiles(simDist, '.js')) {
    const rel = path.relative(simDist, file);
    const dest = path.join(vendorSim, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
  }
  fs.copyFileSync(path.join(webRoot, 'index.html'), path.join(webDist, 'index.html'));
  fs.copyFileSync(path.join(webRoot, 'styles.css'), path.join(webDist, 'styles.css'));

  // Copy optional static web assets and baked game content (excluding .gitkeep) into web/dist/assets.
  const webAssetsDest = path.join(webDist, 'assets');
  copyAssetTree(path.join(webRoot, 'assets'), webAssetsDest);
  copyAssetTree(bakedAssetsSrc, webAssetsDest);
}

const modeLabel = CHECK_ONLY ? 'Syntax/strip check' : 'Built';
console.log(`[build] ${modeLabel} OK — sim-core: ${simCount} TS files, web: ${webCount} TS files.`);
