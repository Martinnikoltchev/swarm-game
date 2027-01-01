import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, '../src');

const BANNED_RULES = [
  { name: 'exponentiation operator (**)', regex: /\*\*/ },
  { name: 'Math.random', regex: /\bMath\s*\.\s*random\b/ },
  { name: 'Math.sin', regex: /\bMath\s*\.\s*sin\b/ },
  { name: 'Math.cos', regex: /\bMath\s*\.\s*cos\b/ },
  { name: 'Math.tan', regex: /\bMath\s*\.\s*tan\b/ },
  { name: 'Math.asin', regex: /\bMath\s*\.\s*asin\b/ },
  { name: 'Math.acos', regex: /\bMath\s*\.\s*acos\b/ },
  { name: 'Math.atan', regex: /\bMath\s*\.\s*atan\b/ },
  { name: 'Math.atan2', regex: /\bMath\s*\.\s*atan2\b/ },
  { name: 'Math.exp', regex: /\bMath\s*\.\s*exp\b/ },
  { name: 'Math.pow', regex: /\bMath\s*\.\s*pow\b/ },
  { name: 'Math.log', regex: /\bMath\s*\.\s*log\b/ },
  { name: 'Date.now / new Date', regex: /\b(?:Date\s*\.\s*now|new\s+Date)\b/ },
  { name: 'performance.now', regex: /\bperformance\s*\.\s*now\b/ },
  { name: 'Array.prototype.sort', regex: /\.sort\s*\(/ },
  { name: 'DOM/browser globals', regex: /\b(?:window|document|navigator|localStorage|AudioContext|WebSocket|requestAnimationFrame|setTimeout|setInterval|fetch)\b/ },
  { name: 'Node built-in import', regex: /['"]node:/ },
];

function stripCommentsAndStrings(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .replace(/\/\/.*$/gm, (match) => ' '.repeat(match.length))
    .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, (match) => {
      if (match.includes('node:')) return match;
      return match.replace(/[^\n]/g, ' ');
    });
}

function collectTsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = collectTsFiles(SRC_DIR);
const violations = [];

for (const file of files) {
  const raw = fs.readFileSync(file, 'utf8');
  const sanitized = stripCommentsAndStrings(raw);
  const lines = sanitized.split('\n');
  lines.forEach((line, idx) => {
    for (const rule of BANNED_RULES) {
      if (rule.regex.test(line)) {
        violations.push(`${path.relative(process.cwd(), file)}:${idx + 1} banned ${rule.name}`);
      }
    }
  });
}

if (violations.length > 0) {
  console.error('[lint:sim] Purity/determinism violations detected:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`[lint:sim] OK — ${files.length} source files clean.`);
