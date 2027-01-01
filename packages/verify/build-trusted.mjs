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

function transpileDir(srcDir, destDir) {
  const files = collectFiles(srcDir, '.ts');
  if (files.length === 0) {
    throw new Error(`No TypeScript source files found in ${srcDir}`);
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of files) {
    const rel = path.relative(srcDir, file);
    const source = fs.readFileSync(file, 'utf8');
    const sourceUrl = path.relative(candidateDir, file).replaceAll('\\', '/');
    const js = stripTypeScriptTypes(source, { mode: 'strip', sourceUrl });
    const dest = path.join(destDir, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, js, 'utf8');
  }
  return files.length;
}

fs.rmSync(outDir, { recursive: true, force: true });
const simSrc = path.join(candidateDir, 'packages/sim-core/src');
const simDist = path.join(outDir, 'sim-core/dist');
const webRoot = path.join(candidateDir, 'apps/web');
const webSrc = path.join(webRoot, 'src');
const webDist = path.join(outDir, 'web/dist');

const simCount = transpileDir(simSrc, simDist);
const webCount = transpileDir(webSrc, path.join(webDist, 'js'));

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

// Copy any optional static assets under apps/web/assets if present
const webAssetsSrc = path.join(webRoot, 'assets');
if (fs.existsSync(webAssetsSrc) && fs.statSync(webAssetsSrc).isDirectory()) {
  fs.cpSync(webAssetsSrc, path.join(webDist, 'assets'), { recursive: true });
}

// Copy sim-core unit tests into isolated outDir pointing at trusted ../dist/index.js
const simTestsSrc = path.join(candidateDir, 'packages/sim-core/tests');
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
