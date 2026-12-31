#!/usr/bin/env node
/**
 * Static determinism & isolation lint guard for packages/sim-core/src.
 * Strips comments and string literals before scanning so documentation mentions
 * do not cause false positives.
 */
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_PATTERNS = [
  { id: 'exponent-operator', regex: /\*\*/, reason: 'Use detPowInt() instead of ** (V8 ** can vary).' },
  { id: 'math-random', regex: /\bMath\.random\b/, reason: 'Use createRng(seed) instead of Math.random.' },
  {
    id: 'math-transcendental',
    regex: /\bMath\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|exp|pow|log|log2|log10|cbrt|hypot)\b/,
    reason: 'Use math-det helpers instead of nondeterministic Math.* trig/transcendental calls.',
  },
  { id: 'wall-clock', regex: /\b(Date\.now|performance\.now|new\s+Date)\b/, reason: 'Sim must advance strictly by fixed tick count.' },
  { id: 'bare-sort', regex: /\.sort\s*\(\s*\)/, reason: 'Always supply an explicit total-order comparator to .sort().' },
  {
    id: 'io-or-dom-leak',
    regex: /\b(window|document|globalThis\.window|HTMLCanvasElement|CanvasRenderingContext2D|AudioContext|WebSocket|localStorage|requestAnimationFrame|fetch)\b/,
    reason: 'sim-core must have zero DOM, renderer, audio, or network dependencies.',
  },
  { id: 'node-import', regex: /from\s+['"]node:/, reason: 'sim-core must stay engine-agnostic (no node: imports).' },
];

export function stripCommentsAndStrings(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];
    // Line comment
    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') i += 1;
      continue;
    }
    // Block comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    // Quoted strings (keep node: import strings checkable by leaving import lines intact)
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      let lit = ch;
      i += 1;
      while (i < n && source[i] !== quote) {
        if (source[i] === '\\') {
          lit += source[i] + (source[i + 1] ?? '');
          i += 2;
          continue;
        }
        if (source[i] === '\n') lit += '\n';
        else lit += source[i];
        i += 1;
      }
      lit += quote;
      i += 1;
      // Preserve import specifiers so node: imports are caught.
      if (lit.includes('node:')) {
        out += lit;
      } else {
        out += quote + ' ' + quote;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function scanSource(source, fileLabel) {
  const cleaned = stripCommentsAndStrings(source);
  const violations = [];
  const lines = cleaned.split('\n');
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push({
          file: fileLabel,
          line: idx + 1,
          rule: rule.id,
          reason: rule.reason,
          snippet: line.trim(),
        });
      }
    }
  }
  return violations;
}

function collectTsFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectTsFiles(full));
    else if (entry.name.endsWith('.ts')) files.push(full);
  }
  return files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const targetDir = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '../src'));
  const files = collectTsFiles(targetDir);
  const allViolations = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    allViolations.push(...scanSource(src, path.relative(process.cwd(), f)));
  }
  if (allViolations.length > 0) {
    console.error(`[lint-det] FAILED: ${allViolations.length} determinism/isolation violation(s):`);
    for (const v of allViolations) {
      console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.reason} -> ${v.snippet}`);
    }
    process.exit(1);
  }
  console.log(`[lint-det] OK: scanned ${files.length} source files under ${path.relative(process.cwd(), targetDir)}.`);
}
