import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Planted-fault self-test for the protected verification harness.
 * Copies the repo into throwaway /tmp directories (zero mutations to workspace)
 * and confirms every gate fails closed with non-zero exit when given real defects.
 */
const repoRoot = process.cwd();
const verifyDir = path.join(repoRoot, 'packages/verify');
const vaultPath = path.join(verifyDir, 'holdouts/v04-replay-vault.json');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-selftest-'));
try {
  // Baseline trusted build once for mutation/vault/browser fault injection
  const cleanBuild = path.join(tmpBase, 'clean-build');
  execFileSync('node', [path.join(verifyDir, 'build-trusted.mjs'), repoRoot, cleanBuild], { stdio: 'pipe' });

  function makeRepoClone(name) {
    const dst = path.join(tmpBase, name);
    fs.cpSync(path.join(repoRoot, 'packages/sim-core/src'), path.join(dst, 'packages/sim-core/src'), { recursive: true });
    fs.mkdirSync(path.join(dst, 'apps/web/dist/vendor/sim-core'), { recursive: true });
    fs.cpSync(path.join(cleanBuild, 'sim-core/dist'), path.join(dst, 'apps/web/dist/vendor/sim-core'), { recursive: true });
    return dst;
  }

  function replaceExact(src, target, replacement, label) {
    assert.ok(src.includes(target), `[self-test] Fault-injection target missing for '${label}': ${target}`);
    const out = src.replace(target, replacement);
    assert.notEqual(out, src, `[self-test] Fault-injection was a no-op for '${label}'`);
    return out;
  }

  function expectFail(label, cmd, args, expectedPattern) {
    const res = spawnSync(cmd, args, { encoding: 'utf8' });
    const combined = `${res.stderr ?? ''}\n${res.stdout ?? ''}`;
    assert.notEqual(res.status, 0, `[self-test] FAIL: expected non-zero exit for planted fault '${label}', got 0`);
    assert.match(
      combined,
      expectedPattern,
      `[self-test] FAIL: '${label}' exited ${res.status} for the WRONG reason! Expected ${expectedPattern}, got:\n${combined.slice(0, 600)}`,
    );
    console.log(`[self-test] Caught planted fault: ${label} (exit=${res.status}, matched ${expectedPattern})`);
  }

  // 1. Template-literal Math.random() bypass
  {
    const c = makeRepoClone('fault-template-random');
    fs.appendFileSync(path.join(c, 'packages/sim-core/src/math-det.ts'), '\nexport const _bad = `${Math.random()}`;\n');
    expectFail(
      'template-literal Math.random()',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }

  // 2. globalThis / node:fs / computed Math['random'] / stray .js file
  {
    const c = makeRepoClone('fault-globalthis');
    fs.appendFileSync(path.join(c, 'packages/sim-core/src/math-det.ts'), '\nexport const _g = (globalThis as any).x;\n');
    expectFail(
      'globalThis leak',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /global \/ dynamic-code \/ nondeterministic API/,
    );
  }
  {
    const c = makeRepoClone('fault-node-import');
    fs.appendFileSync(path.join(c, 'packages/sim-core/src/protocol.ts'), "\nimport fs from 'node:fs';\nexport const _f = fs;\n");
    expectFail(
      'node:fs import leak',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed non-local import 'node:fs'/,
    );
  }
  {
    const c = makeRepoClone('fault-computed-math');
    fs.appendFileSync(path.join(c, 'packages/sim-core/src/math-det.ts'), "\nexport const _m = (Math as any)['random']();\n");
    expectFail(
      "computed Math['random']()",
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-stray-js');
    fs.writeFileSync(path.join(c, 'packages/sim-core/src/sneaky.js'), 'export const x = 1;\n');
    expectFail(
      'stray .js file in sim-core/src',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed non-\.ts file/,
    );
  }

  // 3. Tampered vendor/sim-core copy
  {
    const c = makeRepoClone('fault-vendor-tamper');
    fs.appendFileSync(path.join(c, 'apps/web/dist/vendor/sim-core/index.js'), '\n// tampered\n');
    expectFail(
      'tampered vendor/sim-core byte mismatch',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c, path.join(cleanBuild, 'sim-core/dist')],
      /byte mismatch vs freshly built sim-core\/dist/,
    );
  }

  // 4. 1-bit hash drift & missing finalHash in holdout vault
  const vault = JSON.parse(fs.readFileSync(vaultPath, 'utf8'));
  {
    const badVault = structuredClone(vault);
    const orig = badVault.replays[0].replay.finalHash;
    const flipped = (orig[0] === '0' ? '1' : '0') + orig.slice(1);
    badVault.replays[0].replay.finalHash = flipped;
    const p = path.join(tmpBase, 'vault-drift.json');
    fs.writeFileSync(p, JSON.stringify(badVault));
    expectFail(
      '1-bit finalHash drift',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /final hash mismatch/i,
    );
  }
  {
    const badVault = structuredClone(vault);
    delete badVault.replays[0].replay.finalHash;
    const p = path.join(tmpBase, 'vault-nofinal.json');
    fs.writeFileSync(p, JSON.stringify(badVault));
    expectFail(
      'missing finalHash',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /missing required finalHash/,
    );
  }

  // 5. State mutation leak inside stepSim
  {
    const mutDist = path.join(tmpBase, 'mut-dist');
    fs.cpSync(path.join(cleanBuild, 'sim-core/dist'), mutDist, { recursive: true });
    const engPath = path.join(mutDist, 'engine.js');
    const engOrig = fs.readFileSync(engPath, 'utf8');
    const eng = replaceExact(
      engOrig,
      'const next = cloneState(state);',
      'state.tick += 0; const next = cloneState(state);',
      'in-place state mutation',
    );
    fs.writeFileSync(engPath, eng);
    expectFail(
      'in-place state mutation inside stepSim',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), mutDist, vaultPath],
      /read only property|Cannot assign to read only/i,
    );
  }

  // 6. Browser console.error and frozen canvas
  {
    const badWeb = path.join(tmpBase, 'web-console-err');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), badWeb, { recursive: true });
    const mainJs = path.join(badWeb, 'js/main.js');
    fs.appendFileSync(mainJs, "\nconsole.error('planted runtime fault');\n");
    expectFail(
      'browser console.error',
      'python3',
      [path.join(verifyDir, 'verify-browser.py'), badWeb, vaultPath],
      /planted runtime fault/,
    );
  }
  {
    const frozenWeb = path.join(tmpBase, 'web-frozen');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), frozenWeb, { recursive: true });
    const rendJs = path.join(frozenWeb, 'js/renderer.js');
    const orig = fs.readFileSync(rendJs, 'utf8');
    const mutated = orig.replace(/render\s*\(\s*state\s*\)\s*\{/, 'render(state) { if (this._drew) return; this._drew = true;');
    assert.notEqual(mutated, orig, 'self-test fault injection did not match render() signature');
    fs.writeFileSync(rendJs, mutated);
    expectFail(
      'frozen canvas (unchanged PNG bytes)',
      'python3',
      [path.join(verifyDir, 'verify-browser.py'), frozenWeb, vaultPath],
      /canvas frame unchanged/,
    );
  }

  // 7. Modified ROOT_ASK.md rejected by check.sh
  {
    const badRoot = path.join(tmpBase, 'cand-bad-root');
    fs.mkdirSync(path.join(badRoot, 'studio'), { recursive: true });
    fs.writeFileSync(path.join(badRoot, 'studio/ROOT_ASK.md'), 'tampered founder ask\n');
    expectFail(
      'modified studio/ROOT_ASK.md',
      'bash',
      [path.join(repoRoot, 'scripts/check.sh'), badRoot, repoRoot],
      /ROOT_ASK\.md differs from origin\/main/,
    );
  }

  // 8. Mixed protocolVersion <-> protocolHash binding rejected by verify-replay-vault.mjs
  {
    const mixedVault = structuredClone(vault);
    mixedVault.vaultVersion = 3; // v04 hash paired with v3 version!
    const p = path.join(tmpBase, 'vault-mixed-version.json');
    fs.writeFileSync(p, JSON.stringify(mixedVault));
    expectFail(
      'mixed protocolVersion/protocolHash binding',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /Protocol version\/hash binding mismatch/,
    );
  }

  // 9. Unknown protocolHash rejected by check.sh
  {
    const badProtoCand = path.join(tmpBase, 'cand-unknown-proto');
    fs.cpSync(path.join(repoRoot, 'packages/sim-core'), path.join(badProtoCand, 'packages/sim-core'), { recursive: true });
    fs.cpSync(path.join(repoRoot, 'apps'), path.join(badProtoCand, 'apps'), { recursive: true });
    fs.rmSync(path.join(badProtoCand, 'apps/web/dist'), { recursive: true, force: true });
    fs.mkdirSync(path.join(badProtoCand, 'studio'), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, 'studio/ROOT_ASK.md'), path.join(badProtoCand, 'studio/ROOT_ASK.md'));
    const protoFile = path.join(badProtoCand, 'packages/sim-core/src/protocol.ts');
    const protoOrig = fs.readFileSync(protoFile, 'utf8');
    fs.writeFileSync(protoFile, replaceExact(protoOrig, 'state=v4', 'state=rogue', 'unknown protocolHash'));
    expectFail(
      'unknown protocolHash in check.sh',
      'bash',
      [path.join(repoRoot, 'scripts/check.sh'), badProtoCand, repoRoot],
      /unapproved \(protocolVersion, protocolHash\) pair/,
    );
  }

  // 10. Surviving canary (no loss state) rejected by verify-canaries.mjs
  {
    const fakeSim = path.join(tmpBase, 'fake-immortal-sim');
    fs.mkdirSync(fakeSim, { recursive: true });
    fs.writeFileSync(
      path.join(fakeSim, 'index.js'),
      `export const detHypot = Math.hypot;
       export const createInitialState = (seed, opts = {}) => ({ phase: 'running', lossCause: null, hero: { x: 0, y: 0 }, enemies: [], hazards: [], guardians: opts.startingGuardians === 0 ? [] : [{}, {}] });
       export const stepSim = (s) => s;\n`,
    );
    expectFail(
      'immortal Hero surviving canary',
      'node',
      [path.join(verifyDir, 'verify-canaries.mjs'), fakeSim],
      /survived .* without losing/,
    );
  }

  console.log('[self-test] ALL 15 planted-fault checks PASSED (every defect caught for the exact intended reason).');
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
