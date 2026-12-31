import fs from 'node:fs';
import path from 'node:path';

/**
 * Canonical purity & determinism lint gate for packages/sim-core/src (protected path).
 * Closes common bypasses: template-literal expressions, computed bracket access,
 * globalThis/self/eval/Function/Proxy/Reflect/crypto/Intl/WebAssembly/Promise,
 * extra non-portable Math methods, dynamic import(), non-relative imports,
 * stray JS/MJS files in src/, and tampered apps/web/dist/vendor/sim-core copies.
 */
const args = process.argv.slice(2);
const candidateDir = args[0] ? path.resolve(args[0]) : process.cwd();
const trustedSimDistArg = args[1] ? path.resolve(args[1]) : null;
const srcDir = path.join(candidateDir, 'packages/sim-core/src');

const BANNED_RULES = [
  { name: 'exponentiation operator (**)', regex: /\*\*/ },
  { name: 'Math.random', regex: /\bMath\s*\.\s*random\b/ },
  {
    name: 'non-portable Math transcendental',
    regex: /\bMath\s*\.\s*(?:sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|pow|log|log2|log10|log1p|cbrt|hypot|fround)\b/,
  },
  {
    name: 'computed Math property access',
    regex: /\bMath\s*\[/,
  },
  {
    name: 'wall-clock / Date / performance',
    regex: /\b(?:Date\b|performance\b)/,
  },
  {
    name: 'unsafe sort (.sort / .toSorted)',
    regex: /\.(?:sort|toSorted)\s*\(/,
  },
  {
    name: 'dynamic import()',
    regex: /\bimport\s*\(/,
  },
  {
    name: 'DOM / global / dynamic-code / nondeterministic API',
    regex: /\b(?:window|document|navigator|localStorage|sessionStorage|AudioContext|WebSocket|requestAnimationFrame|setTimeout|setInterval|fetch|globalThis|self|eval|Function|Proxy|Reflect|crypto|Intl|WebAssembly|Promise|process|Buffer|require)\b/,
  },
];

/**
 * Character-level scanner preserving code inside `${...}` template expressions
 * while masking comments and static string/template text.
 */
function stripCommentsPreserveExpressions(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  const templateBraceStack = [];

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      while (i < len && source[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    // Block comment
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < len) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    // Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ' ';
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          out += source[i + 1] === '\n' ? '\n' : '  ';
          i += 2;
          continue;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < len) {
        out += ' ';
        i += 1;
      }
      continue;
    }
    // Template literal start
    if (ch === '`') {
      out += ' ';
      i += 1;
      while (i < len && source[i] !== '`') {
        if (source[i] === '\\' && i + 1 < len) {
          out += '  ';
          i += 2;
          continue;
        }
        if (source[i] === '$' && source[i + 1] === '{') {
          templateBraceStack.push(0);
          out += '  ';
          i += 2;
          break;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < len && source[i] === '`') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    // Track nested braces inside active `${...}` expression
    if (templateBraceStack.length > 0) {
      if (ch === '{') {
        templateBraceStack[templateBraceStack.length - 1] += 1;
      } else if (ch === '}') {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          out += ' ';
          i += 1;
          // Resume template literal body
          while (i < len && source[i] !== '`') {
            if (source[i] === '\\' && i + 1 < len) {
              out += '  ';
              i += 2;
              continue;
            }
            if (source[i] === '$' && source[i + 1] === '{') {
              templateBraceStack.push(0);
              out += '  ';
              i += 2;
              break;
            }
            out += source[i] === '\n' ? '\n' : ' ';
            i += 1;
          }
          if (i < len && source[i] === '`') {
            out += ' ';
            i += 1;
          }
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] -= 1;
      }
    }

    out += ch;
    i += 1;
  }
  return out;
}

function collectAllFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAllFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

const violations = [];
if (!fs.existsSync(srcDir)) {
  console.error(`[verify:lint] Missing sim-core source dir: ${srcDir}`);
  process.exit(1);
}

const allSrcFiles = collectAllFiles(srcDir);
const tsFiles = [];
for (const file of allSrcFiles) {
  const rel = path.relative(candidateDir, file);
  if (file.endsWith('.ts')) {
    tsFiles.push(file);
  } else {
    violations.push(`${rel}: disallowed non-.ts file inside packages/sim-core/src/`);
  }
}

const STATIC_IMPORT_RE = /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;

for (const file of tsFiles) {
  const rel = path.relative(candidateDir, file);
  const raw = fs.readFileSync(file, 'utf8');

  // Allowlist relative `./` imports only (blocks node:, http:, external packages, ../ escapes).
  let m;
  STATIC_IMPORT_RE.lastIndex = 0;
  while ((m = STATIC_IMPORT_RE.exec(raw)) !== null) {
    const spec = m[1];
    if (!spec.startsWith('./') || spec.includes('..')) {
      violations.push(`${rel}: disallowed non-local import '${spec}' (must start with './' inside sim-core/src)`);
    }
  }

  // Also flag computed string literal access targeting Math['...'] or globalThis['...']
  const stripped = stripCommentsPreserveExpressions(raw);
  const lines = stripped.split('\n');
  lines.forEach((line, idx) => {
    for (const rule of BANNED_RULES) {
      if (rule.regex.test(line)) {
        violations.push(`${rel}:${idx + 1} banned ${rule.name}`);
      }
    }
  });
}

// Verify vendor copy in candidate apps/web/dist/vendor/sim-core (if present) matches trusted dist byte-for-byte.
const candidateVendor = path.join(candidateDir, 'apps/web/dist/vendor/sim-core');
if (trustedSimDistArg && fs.existsSync(candidateVendor) && fs.existsSync(trustedSimDistArg)) {
  const trustedFiles = collectAllFiles(trustedSimDistArg).filter((f) => f.endsWith('.js'));
  const vendorFiles = collectAllFiles(candidateVendor).filter((f) => f.endsWith('.js'));
  const trustedRel = trustedFiles.map((f) => path.relative(trustedSimDistArg, f));
  const vendorRel = vendorFiles.map((f) => path.relative(candidateVendor, f));

  if (JSON.stringify(trustedRel) !== JSON.stringify(vendorRel)) {
    violations.push(`apps/web/dist/vendor/sim-core file list mismatch vs freshly built sim-core/dist`);
  } else {
    for (const rel of trustedRel) {
      const a = fs.readFileSync(path.join(trustedSimDistArg, rel));
      const b = fs.readFileSync(path.join(candidateVendor, rel));
      if (!a.equals(b)) {
        violations.push(`apps/web/dist/vendor/sim-core/${rel}: byte mismatch vs freshly built sim-core/dist/${rel}`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('[verify:lint] Purity/determinism violations detected:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[verify:lint] OK — ${tsFiles.length} sim-core TS files clean (allowlisted ./ imports only).`);
