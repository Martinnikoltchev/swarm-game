import fs from 'node:fs';
import path from 'node:path';

/**
 * Canonical purity & determinism lint gate for game/packages/sim-core/src (protected path).
 *
 * Enforces:
 * - Regex-aware comment/string lexical scanner (never mis-strips `//` inside `/.../` regexes)
 * - Static import/export-from checks run AFTER comment stripping, allowing intra-sim-core
 *   relative imports (`./*.js`, `./*.ts`) while blocking path escapes (`../` outside src)
 *   and external/Node/browser module imports
 * - Zero nondeterministic JS APIs, wall-clock/locale/Intl/Atomics/SharedArrayBuffer/
 *   structuredClone/queueMicrotask/computed `['sort']`/disallowed `Math` references
 * - Zero stray non-.ts files inside game/packages/sim-core/src
 * - Exact parity & purity of compiled game/packages/sim-core/dist and game/apps/web/dist/vendor/sim-core
 *
 * Usage:
 *   node game/checks/lint-sim-core.mjs [candidate_repo_root] [sim_dist_dir]
 */
const args = process.argv.slice(2);
const candidateDir = args[0] ? path.resolve(args[0]) : process.cwd();
const explicitDistArg = args[1] ? path.resolve(args[1]) : null;
const trustedSimDistArg = explicitDistArg ?? path.join(candidateDir, 'game/packages/sim-core/dist');
const srcDir = path.join(candidateDir, 'game/packages/sim-core/src');

const REGEX_PREFIX_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'new',
  'yield',
  'await',
  'else',
  'do',
  'instanceof',
]);

const REGEX_PREFIX_CHARS = new Set([
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '?',
  '=',
  '!',
  '&',
  '|',
  '^',
  '~',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
]);

const COMPUTED_BRACKET_RULES = [
  {
    name: "computed sort/locale bracket access (['sort'] / ['toSorted'] / ['localeCompare'] / ['toLocaleString'])",
    regex: /\[\s*['"`](?:sort|toSorted|localeCompare|toLocaleString)['"`]\s*\]/,
  },
  {
    name: "computed Math method access (['random'] / transcendentals)",
    regex: /\[\s*['"`](?:random|sin|cos|tan|asin|acos|atan|atan2|exp|log|log2|log10|pow|cbrt|hypot|sinh|cosh|tanh|expm1|log1p)['"`]\s*\]/,
  },
];

const GENERAL_BANNED_RULES = [
  { name: 'exponentiation operator (**)', regex: /\*\*/ },
  {
    name: 'wall-clock / Date / performance',
    regex: /\b(?:Date|performance)\b/,
  },
  {
    name: 'unsafe sort / locale method (.sort / .toSorted / .toLocaleString / .localeCompare)',
    regex: /\.(?:sort|toSorted|toLocaleString|localeCompare)\s*\(/,
  },
  {
    name: 'nondeterministic structuredClone / queueMicrotask',
    regex: /\b(?:structuredClone|queueMicrotask)\s*\(/,
  },
  {
    name: 'shared-memory / concurrency / locale API (Atomics / SharedArrayBuffer / Intl)',
    regex: /\b(?:Atomics|SharedArrayBuffer|Intl)\b/,
  },
  {
    name: 'dynamic import()',
    regex: /\bimport\s*\(/,
  },
  {
    name: 'DOM / global / dynamic-code / nondeterministic API',
    regex: /\b(?:window|document|navigator|localStorage|sessionStorage|AudioContext|WebSocket|requestAnimationFrame|setTimeout|setInterval|fetch|globalThis|self|eval|Function|Proxy|Reflect|crypto|WebAssembly|Promise|process|Buffer|require)\b/,
  },
];

const MATH_ANY_RULE = {
  name: 'disallowed Math reference outside math-det.ts (use deterministic helpers from ./math-det.js)',
  regex: /\bMath\b/,
};

const MATH_DET_RULE = {
  name: 'disallowed Math reference (only Math.imul / Math.sqrt / Math.floor allowed in math-det.ts)',
  regex: /\bMath\b(?!\s*\.\s*(?:imul|sqrt|floor)\b)/,
};

function isIdentStart(ch) {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === '$'
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
}

/**
 * Attempts to scan a JavaScript regex literal starting at `start` (where `source[start] === '/'`).
 * Returns the index immediately after the regex literal + flags, or -1 if it cannot be a valid regex.
 */
function tryScanRegexLiteral(source, start) {
  const len = source.length;
  let i = start + 1;
  let inCharClass = false;
  while (i < len) {
    const ch = source[i];
    if (ch === '\n' || ch === '\r') {
      return -1;
    }
    if (ch === '\\') {
      if (i + 1 >= len || source[i + 1] === '\n' || source[i + 1] === '\r') {
        return -1;
      }
      i += 2;
      continue;
    }
    if (ch === '[') {
      inCharClass = true;
      i += 1;
      continue;
    }
    if (ch === ']' && inCharClass) {
      inCharClass = false;
      i += 1;
      continue;
    }
    if (ch === '/' && !inCharClass) {
      i += 1;
      while (i < len && /[a-zA-Z]/.test(source[i])) {
        i += 1;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

/**
 * Single-pass lexical scanner returning two newline-aligned projections:
 * - `noCommentsOrRegex`: comments and regex literals replaced by spaces; strings preserved.
 *   Used for static import/export checks and computed-bracket checks (`['sort']`).
 * - `codeOnly`: comments, regex literals, quoted strings, and static template text replaced
 *   by spaces while preserving `${...}` template expressions.
 *   Used for identifier/operator determinism bans.
 */
function scanSource(source) {
  let noCommentsOrRegex = '';
  let codeOnly = '';
  let i = 0;
  const len = source.length;
  const templateBraceStack = [];
  let canStartRegex = true;

  const pushBoth = (ch) => {
    noCommentsOrRegex += ch;
    codeOnly += ch;
  };

  const maskRange = (start, end, maskBoth) => {
    for (let k = start; k < end; k += 1) {
      const c = source[k];
      const masked = c === '\n' ? '\n' : ' ';
      noCommentsOrRegex += maskBoth ? masked : c;
      codeOnly += masked;
    }
  };

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    // 1. Single-line comment
    if (ch === '/' && next === '/') {
      const start = i;
      while (i < len && source[i] !== '\n') {
        i += 1;
      }
      maskRange(start, i, true);
      continue;
    }

    // 2. Block comment
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        i += 1;
      }
      if (i < len) i += 2;
      maskRange(start, i, true);
      continue;
    }

    // 3. Regex literal (when `/` can begin an expression operand)
    if (ch === '/' && canStartRegex) {
      const end = tryScanRegexLiteral(source, i);
      if (end > i) {
        maskRange(i, end, true);
        i = end;
        canStartRegex = false;
        continue;
      }
    }

    // 4. Single or double quoted string
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const start = i;
      i += 1;
      while (i < len && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        i += 1;
      }
      if (i < len) i += 1;
      maskRange(start, i, false);
      canStartRegex = false;
      continue;
    }

    // 5. Template literal start
    if (ch === '`') {
      const start = i;
      i += 1;
      while (i < len && source[i] !== '`') {
        if (source[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (source[i] === '$' && source[i + 1] === '{') {
          maskRange(start, i + 2, false);
          templateBraceStack.push(0);
          i += 2;
          canStartRegex = true;
          break;
        }
        i += 1;
      }
      if (templateBraceStack.length === 0 || (i < len && source[i] === '`')) {
        if (i < len && source[i] === '`') i += 1;
        maskRange(start, i, false);
        canStartRegex = false;
      }
      continue;
    }

    // 6. Track nested braces inside active `${...}` expression
    if (templateBraceStack.length > 0) {
      if (ch === '{') {
        templateBraceStack[templateBraceStack.length - 1] += 1;
        pushBoth(ch);
        i += 1;
        canStartRegex = true;
        continue;
      }
      if (ch === '}') {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          const resumeStart = i;
          i += 1;
          let hitNextExpr = false;
          while (i < len && source[i] !== '`') {
            if (source[i] === '\\' && i + 1 < len) {
              i += 2;
              continue;
            }
            if (source[i] === '$' && source[i + 1] === '{') {
              maskRange(resumeStart, i + 2, false);
              templateBraceStack.push(0);
              i += 2;
              canStartRegex = true;
              hitNextExpr = true;
              break;
            }
            i += 1;
          }
          if (!hitNextExpr) {
            if (i < len && source[i] === '`') i += 1;
            maskRange(resumeStart, i, false);
            canStartRegex = false;
          }
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] -= 1;
        pushBoth(ch);
        i += 1;
        canStartRegex = false;
        continue;
      }
    }

    // 7. Identifier / keyword token (updates regex context)
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < len && isIdentPart(source[i])) {
        i += 1;
      }
      const word = source.slice(start, i);
      noCommentsOrRegex += word;
      codeOnly += word;
      canStartRegex = REGEX_PREFIX_KEYWORDS.has(word);
      continue;
    }

    // 8. Number literal
    if (ch >= '0' && ch <= '9') {
      const start = i;
      i += 1;
      while (i < len && (isIdentPart(source[i]) || source[i] === '.')) {
        i += 1;
      }
      const num = source.slice(start, i);
      noCommentsOrRegex += num;
      codeOnly += num;
      canStartRegex = false;
      continue;
    }

    // 9. Whitespace preserves previous token context
    if (isSpace(ch)) {
      pushBoth(ch);
      i += 1;
      continue;
    }

    // 10. Operators / punctuation
    if (ch === '=' && next === '>') {
      pushBoth('=');
      pushBoth('>');
      i += 2;
      canStartRegex = true;
      continue;
    }
    if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      pushBoth(ch);
      pushBoth(next);
      i += 2;
      canStartRegex = false;
      continue;
    }

    pushBoth(ch);
    i += 1;
    if (REGEX_PREFIX_CHARS.has(ch)) {
      canStartRegex = true;
    } else if (ch === ')' || ch === ']' || ch === '}' || ch === '.') {
      canStartRegex = false;
    } else if (ch === '/') {
      canStartRegex = true;
    }
  }

  return { noCommentsOrRegex, codeOnly };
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

const SIDE_EFFECT_IMPORT_RE = /\bimport\s+['"]([^'"]+)['"]/g;
const FROM_IMPORT_EXPORT_RE =
  /\b(?:import|export)\s+(?:type\s+)?(?:[^;'"`]*?)\bfrom\s*['"]([^'"]+)['"]/g;

function extractStaticImportSpecifiers(noCommentsOrRegex) {
  const specs = [];
  for (const re of [SIDE_EFFECT_IMPORT_RE, FROM_IMPORT_EXPORT_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(noCommentsOrRegex)) !== null) {
      specs.push(m[1]);
    }
  }
  return specs;
}

function isInsideRoot(rootDir, targetPath) {
  const rel = path.relative(rootDir, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function lintModuleFile(file, rootDir, displayRel, checkTsTargetExists) {
  const fileViolations = [];
  const raw = fs.readFileSync(file, 'utf8');
  const { noCommentsOrRegex, codeOnly } = scanSource(raw);
  const baseName = path.basename(file);
  const isMathDet = baseName === 'math-det.ts' || baseName === 'math-det.js';

  // 1. Static import/export checks AFTER comment & regex stripping
  const specs = extractStaticImportSpecifiers(noCommentsOrRegex);
  for (const spec of specs) {
    if (!spec.startsWith('./') && !spec.startsWith('../')) {
      fileViolations.push(
        `${displayRel}: disallowed non-local import '${spec}' (must be relative inside sim-core/src)`,
      );
      continue;
    }
    if (!/\.(?:js|ts)$/.test(spec)) {
      fileViolations.push(
        `${displayRel}: disallowed import specifier '${spec}' (must end with .js or .ts)`,
      );
      continue;
    }
    const resolved = path.resolve(path.dirname(file), spec);
    if (!isInsideRoot(rootDir, resolved)) {
      fileViolations.push(
        `${displayRel}: disallowed escaping import '${spec}' (escapes ${path.basename(rootDir)})`,
      );
      continue;
    }
    if (checkTsTargetExists) {
      const tsCandidate = resolved.replace(/\.js$/, '.ts');
      if (!fs.existsSync(tsCandidate)) {
        fileViolations.push(
          `${displayRel}: broken intra-sim-core import '${spec}' (missing ${path.relative(rootDir, tsCandidate)})`,
        );
      }
    }
  }

  // 2. Computed bracket checks on comment/regex-stripped code (preserving bracket string keys)
  const rawCodeLines = noCommentsOrRegex.split('\n');
  rawCodeLines.forEach((line, idx) => {
    for (const rule of COMPUTED_BRACKET_RULES) {
      if (rule.regex.test(line)) {
        fileViolations.push(`${displayRel}:${idx + 1} banned ${rule.name}`);
      }
    }
  });

  // 3. Identifier/operator determinism checks on comment/regex/string-stripped code (preserving ${...})
  const mathRule = isMathDet ? MATH_DET_RULE : MATH_ANY_RULE;
  const codeLines = codeOnly.split('\n');
  codeLines.forEach((line, idx) => {
    if (mathRule.regex.test(line)) {
      fileViolations.push(`${displayRel}:${idx + 1} banned ${mathRule.name}`);
    }
    for (const rule of GENERAL_BANNED_RULES) {
      if (rule.regex.test(line)) {
        fileViolations.push(`${displayRel}:${idx + 1} banned ${rule.name}`);
      }
    }
  });

  return fileViolations;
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
    violations.push(`${rel}: disallowed non-.ts file inside game/packages/sim-core/src/`);
  }
}

for (const file of tsFiles) {
  const rel = path.relative(candidateDir, file);
  violations.push(...lintModuleFile(file, srcDir, rel, true));
}

// Verify compiled sim-core/dist purity & 1-to-1 file mapping (if present)
let distFilesCount = 0;
if (trustedSimDistArg && fs.existsSync(trustedSimDistArg)) {
  const distAll = collectAllFiles(trustedSimDistArg);
  const distJs = [];
  for (const file of distAll) {
    const rel = path.relative(trustedSimDistArg, file);
    if (file.endsWith('.js')) {
      distJs.push(file);
    } else {
      violations.push(`sim-core/dist/${rel}: disallowed non-.js artifact inside sim-core/dist`);
    }
  }
  distFilesCount = distJs.length;

  const expectedRel = tsFiles.map((f) => path.relative(srcDir, f).replace(/\.ts$/, '.js'));
  const actualRel = distJs.map((f) => path.relative(trustedSimDistArg, f));
  if (JSON.stringify(expectedRel) !== JSON.stringify(actualRel)) {
    violations.push(
      `sim-core/dist file list mismatch vs game/packages/sim-core/src (expected ${expectedRel.length}, found ${actualRel.length})`,
    );
  }
  for (const file of distJs) {
    const rel = `sim-core/dist/${path.relative(trustedSimDistArg, file)}`;
    violations.push(...lintModuleFile(file, trustedSimDistArg, rel, false));
  }
}

function verifyByteParity(targetDir, targetLabel) {
  if (!trustedSimDistArg || !fs.existsSync(targetDir) || !fs.existsSync(trustedSimDistArg)) {
    return;
  }
  if (path.resolve(targetDir) === path.resolve(trustedSimDistArg)) {
    return;
  }
  const trustedFiles = collectAllFiles(trustedSimDistArg).filter((f) => f.endsWith('.js'));
  const targetFiles = collectAllFiles(targetDir).filter((f) => f.endsWith('.js'));
  const trustedRel = trustedFiles.map((f) => path.relative(trustedSimDistArg, f));
  const targetRel = targetFiles.map((f) => path.relative(targetDir, f));

  if (JSON.stringify(trustedRel) !== JSON.stringify(targetRel)) {
    violations.push(`${targetLabel} file list mismatch vs freshly built sim-core/dist`);
  } else {
    for (const rel of trustedRel) {
      const a = fs.readFileSync(path.join(trustedSimDistArg, rel));
      const b = fs.readFileSync(path.join(targetDir, rel));
      if (!a.equals(b)) {
        violations.push(
          `${targetLabel}/${rel}: byte mismatch vs freshly built sim-core/dist/${rel}`,
        );
      }
    }
  }
}

// Verify candidate dist and browser vendor copies (when present) match trusted sim-core/dist byte-for-byte
verifyByteParity(
  path.join(candidateDir, 'game/packages/sim-core/dist'),
  'game/packages/sim-core/dist',
);
verifyByteParity(
  path.join(candidateDir, 'game/apps/web/dist/vendor/sim-core'),
  'game/apps/web/dist/vendor/sim-core',
);

if (violations.length > 0) {
  console.error('[verify:lint] Purity/determinism violations detected:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `[verify:lint] OK — ${tsFiles.length} sim-core TS files` +
    (distFilesCount > 0 ? ` + ${distFilesCount} dist JS files` : '') +
    ' clean (strict intra-core imports & zero determinism hazards).',
);
