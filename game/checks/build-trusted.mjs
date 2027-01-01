import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

/**
 * Trusted zero-dependency TypeScript transpiler owned by Instrument Keeper (protected path).
 * Builds a candidate workspace into an isolated output directory without executing any
 * candidate build/serve scripts or package.json hooks.
 */
const [, , candidateArg, outArg] = process.argv;
if (!candidateArg || !outArg) {
  console.error('Usage: node build-trusted.mjs <candidate_dir> <out_dir>');
  process.exit(2);
}

const candidateDir = path.resolve(candidateArg);
const outDir = path.resolve(outArg);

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

function transpileDir(srcDir, destDir, sourcePrefix) {
  const files = collectFiles(srcDir, '.ts');
  if (files.length === 0) {
    throw new Error(`No TypeScript source files found in ${srcDir}`);
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of files) {
    const rel = path.relative(srcDir, file);
    const source = fs.readFileSync(file, 'utf8');
    // Layout-invariant package-relative sourceUrl ensures bit-exact parity with game/scripts/build.mjs.
    const sourceUrl = `${sourcePrefix}/${rel.replaceAll('\\', '/')}`;
    const js = stripTypeScriptTypes(source, { mode: 'strip', sourceUrl });
    const dest = path.join(destDir, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js, 'utf8');
  }
  return files.length;
}

function copyAssetTreeTrusted(srcDir, destDir) {
  if (!fs.existsSync(srcDir) || !fs.statSync(srcDir).isDirectory()) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === '.gitkeep') continue;
    const src = path.join(srcDir, entry.name);
    if (entry.isSymbolicLink()) {
      throw new Error(`Refusing symlink in static asset directory: ${src}`);
    }
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copied += copyAssetTreeTrusted(src, dest);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      copied += 1;
    }
  }
  return copied;
}

fs.rmSync(outDir, { recursive: true, force: true });
const simSrc = path.join(candidateDir, 'game/packages/sim-core/src');
const simDist = path.join(outDir, 'sim-core/dist');
const webRoot = path.join(candidateDir, 'game/apps/web');
const webSrc = path.join(webRoot, 'src');
const webDist = path.join(outDir, 'web/dist');
const bakedAssetsSrc = path.join(candidateDir, 'game/content/baked');

const simCount = transpileDir(simSrc, simDist, 'sim-core/src');
const webCount = transpileDir(webSrc, path.join(webDist, 'js'), 'web/src');

// Stage trusted browser ESM vendor copy of all compiled sim-core modules
const vendorSim = path.join(webDist, 'vendor/sim-core');
fs.mkdirSync(vendorSim, { recursive: true });
for (const file of collectFiles(simDist, '.js')) {
  const rel = path.relative(simDist, file);
  const dest = path.join(vendorSim, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(file, dest);
}

for (const asset of ['index.html', 'styles.css']) {
  const src = path.join(webRoot, asset);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required web asset: ${src}`);
  }
  fs.copyFileSync(src, path.join(webDist, asset));
}

// Copy optional static web assets and baked game content (excluding .gitkeep) into web/dist/assets
const webAssetsDest = path.join(webDist, 'assets');
copyAssetTreeTrusted(path.join(webRoot, 'assets'), webAssetsDest);
copyAssetTreeTrusted(bakedAssetsSrc, webAssetsDest);

// Copy sim-core unit tests into isolated outDir pointing at trusted ../dist/index.js
const simTestsSrc = path.join(candidateDir, 'game/packages/sim-core/tests');
if (fs.existsSync(simTestsSrc)) {
  const simTestsDst = path.join(outDir, 'sim-core/tests');
  fs.mkdirSync(simTestsDst, { recursive: true });
  for (const file of collectFiles(simTestsSrc, '.mjs')) {
    const rel = path.relative(simTestsSrc, file);
    const dest = path.join(simTestsDst, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
  }
}

console.log(`[verify:build] Trusted transpile OK — sim-core: ${simCount} TS, web: ${webCount} TS.`);
