#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function rewriteRelativeTsImports(code) {
  return code
    .replace(/(from\s+['"]\.[^'"]+)\.ts(['"])/g, '$1.js$2')
    .replace(/(import\s+['"]\.[^'"]+)\.ts(['"])/g, '$1.js$2');
}

function buildPackageTs(srcDir, outDir) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const entries = fs.readdirSync(srcDir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );

  let builtCount = 0;
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    if (entry.isDirectory()) {
      builtCount += buildPackageTs(srcPath, path.join(outDir, entry.name));
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) {
      continue;
    }
    const tsSource = fs.readFileSync(srcPath, 'utf8');
    const stripped = stripTypeScriptTypes(tsSource, {
      mode: 'strip',
      sourceUrl: srcPath,
    });
    const jsSource = rewriteRelativeTsImports(stripped);
    const outPath = path.join(outDir, entry.name.replace(/\.ts$/, '.js'));
    fs.writeFileSync(outPath, jsSource, 'utf8');
    builtCount += 1;
  }
  return builtCount;
}

const simSrc = path.join(REPO_ROOT, 'packages/sim-core/src');
const simDist = path.join(REPO_ROOT, 'packages/sim-core/dist');
const webSrc = path.join(REPO_ROOT, 'packages/web/src');
const webDist = path.join(REPO_ROOT, 'packages/web/dist');
const webSimCopy = path.join(webDist, 'sim-core');

const simCount = buildPackageTs(simSrc, simDist);
const webCount = buildPackageTs(webSrc, webDist);

// Copy pure sim-core JS output into web dist so static HTTP serving works with zero bundler/symlinks.
fs.cpSync(simDist, webSimCopy, { recursive: true });

// Rewrite @sunglaze/sim-core bare imports in web dist to local relative path for browser ES modules.
for (const entry of fs.readdirSync(webDist, { withFileTypes: true })) {
  if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
  const fullPath = path.join(webDist, entry.name);
  const src = fs.readFileSync(fullPath, 'utf8');
  const rewritten = src.replace(/(['"])@sunglaze\/sim-core\1/g, "'./sim-core/index.js'");
  if (rewritten !== src) {
    fs.writeFileSync(fullPath, rewritten, 'utf8');
  }
}

console.log(`[build] Built ${simCount} sim-core modules and ${webCount} web modules cleanly (zero external deps).`);
