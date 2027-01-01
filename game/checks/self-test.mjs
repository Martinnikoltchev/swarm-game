import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Planted-fault self-test for the Studio v2.1 protected verification harness.
 *
 * Uses ZERO brittle hardcoded internal engine.js source line strings — injects real
 * behavioral faults via clean ESM wrapper modules and isolated /tmp clones to prove
 * every blocking gate and governance guard fails closed for the exact intended reason.
 */
const repoRoot = process.cwd();
const verifyDir = path.join(repoRoot, 'packages/verify');
const lockPath = path.join(verifyDir, 'protocol-lock.json');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-selftest-'));
let passedCount = 0;

try {
  // Baseline trusted build once for mutation/protocol/audio/browser fault injection
  const cleanBuild = path.join(tmpBase, 'clean-build');
  execFileSync('node', [path.join(verifyDir, 'build-trusted.mjs'), repoRoot, cleanBuild], {
    stdio: 'pipe',
  });

  function makeRepoClone(name) {
    const dst = path.join(tmpBase, name);
    fs.cpSync(path.join(repoRoot, 'packages/sim-core/src'), path.join(dst, 'packages/sim-core/src'), {
      recursive: true,
    });
    fs.mkdirSync(path.join(dst, 'apps/web/dist/vendor/sim-core'), { recursive: true });
    fs.cpSync(
      path.join(cleanBuild, 'sim-core/dist'),
      path.join(dst, 'apps/web/dist/vendor/sim-core'),
      { recursive: true },
    );
    return dst;
  }

  function makeWrappedSimDist(name, wrapperCode) {
    const dst = path.join(tmpBase, name);
    fs.cpSync(path.join(cleanBuild, 'sim-core/dist'), dst, { recursive: true });
    fs.renameSync(path.join(dst, 'index.js'), path.join(dst, '_real_index.js'));
    fs.writeFileSync(path.join(dst, 'index.js'), wrapperCode, 'utf8');
    return dst;
  }

  function expectFail(label, cmd, args, expectedPattern, opts = {}) {
    const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
    const combined = `${res.stderr ?? ''}\n${res.stdout ?? ''}`;
    assert.notEqual(
      res.status,
      0,
      `[self-test] FAIL: expected non-zero exit for planted fault '${label}', got 0\n${combined.slice(0, 600)}`,
    );
    assert.match(
      combined,
      expectedPattern,
      `[self-test] FAIL: '${label}' exited ${res.status} for the WRONG reason! Expected ${expectedPattern}, got:\n${combined.slice(0, 600)}`,
    );
    passedCount += 1;
    console.log(`[self-test] Caught planted fault: ${label} (exit=${res.status})`);
  }

  // =========================================================================
  // 1. lint-sim-core.mjs faults (regex //, template Math.random, ['sort'],
  //    escaping relative import, node:fs, determinism hazards, vendor tamper)
  // =========================================================================
  {
    const c = makeRepoClone('fault-template-random');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/math-det.ts'),
      '\nexport const _bad = `${Math.random()}`;\n',
    );
    expectFail(
      'template-literal Math.random()',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-regex-comment-mask');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/math-det.ts'),
      '\nexport const _re = /https:\\/\\/example\\.com/; export const _sneak = Math.random();\n',
    );
    expectFail(
      'Math.random() after regex containing //',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-bracket-sort');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/protocol.ts'),
      "\nexport const _s = ([1, 2] as any)['sort']();\n",
    );
    expectFail(
      "computed ['sort'] bypass",
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /computed sort\/locale bracket access/,
    );
  }
  {
    const c = makeRepoClone('fault-escaping-import');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/protocol.ts'),
      "\nimport { x } from '../../apps/web/src/main.js';\nexport const _x = x;\n",
    );
    expectFail(
      'escaping relative import (../ outside sim-core/src)',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed escaping import/,
    );
  }
  {
    const c = makeRepoClone('fault-node-import');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/protocol.ts'),
      "\nimport fs from 'node:fs';\nexport const _f = fs;\n",
    );
    expectFail(
      'node:fs import leak',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /disallowed non-local import 'node:fs'/,
    );
  }
  {
    const c = makeRepoClone('fault-structured-clone');
    fs.appendFileSync(
      path.join(c, 'packages/sim-core/src/protocol.ts'),
      '\nexport const _sc = (v: unknown) => structuredClone(v);\n',
    );
    expectFail(
      'structuredClone() hazard',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c],
      /structuredClone \/ queueMicrotask/,
    );
  }
  {
    const c = makeRepoClone('fault-vendor-tamper');
    fs.appendFileSync(
      path.join(c, 'apps/web/dist/vendor/sim-core/index.js'),
      '\n// tampered vendor copy\n',
    );
    expectFail(
      'tampered vendor/sim-core byte mismatch',
      'node',
      [path.join(verifyDir, 'lint-sim-core.mjs'), c, path.join(cleanBuild, 'sim-core/dist')],
      /byte mismatch vs freshly built sim-core\/dist/,
    );
  }

  // =========================================================================
  // 2. verify-replay-vault.mjs faults (state mutation, silent no-op command,
  //    protocol drift, 1-bit finalHash drift, mixed version)
  // =========================================================================
  {
    const mutDist = makeWrappedSimDist(
      'sim-mutating',
      `export * from './_real_index.js';
       import { stepSim as _origStepSim } from './_real_index.js';
       export function stepSim(state, input) {
         state.tick = state.tick;
         return _origStepSim(state, input);
       }\n`,
    );
    expectFail(
      'in-place state mutation inside stepSim (via ESM wrapper)',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), mutDist, lockPath],
      /read only property|Cannot assign to read only/i,
    );
  }
  {
    const noopDist = makeWrappedSimDist(
      'sim-silent-noop',
      `export * from './_real_index.js';
       import { stepSim as _origStepSim } from './_real_index.js';
       export function stepSim(state, input) {
         if (input && input.players && input.players[0] && input.players[0].draftCmd && input.players[0].draftCmd.type === 'kiln_sell_guardian') {
           return _origStepSim(state, { players: [{ ...input.players[0], draftCmd: null }] });
         }
         return _origStepSim(state, input);
       }\n`,
    );
    expectFail(
      'silent no-op kiln_sell_guardian DraftCommand',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), noopDist, lockPath],
      /kiln_sell_guardian|silent no-op/i,
    );
  }

  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  {
    const badLock = structuredClone(lock);
    const orig = badLock.traces[0].finalHash;
    badLock.traces[0].finalHash = (orig[0] === '0' ? '1' : '0') + orig.slice(1);
    const p = path.join(tmpBase, 'lock-drift.json');
    fs.writeFileSync(p, JSON.stringify(badLock));
    expectFail(
      '1-bit finalHash drift in protocol-lock.json',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /final hash mismatch/i,
    );
  }
  {
    const badProto = structuredClone(lock);
    badProto.protocolHash = '00000000';
    const p = path.join(tmpBase, 'lock-bad-proto.json');
    fs.writeFileSync(p, JSON.stringify(badProto));
    expectFail(
      'protocolHash drift in protocol-lock.json',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /Protocol hash changed/,
    );
  }
  {
    const mixedVer = structuredClone(lock);
    mixedVer.protocolVersion = 4;
    const p = path.join(tmpBase, 'lock-mixed-ver.json');
    fs.writeFileSync(p, JSON.stringify(mixedVer));
    expectFail(
      'mixed protocolVersion/protocolHash binding',
      'node',
      [path.join(verifyDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /Protocol version\/hash binding mismatch/,
    );
  }

  // =========================================================================
  // 3. eval-bots.mjs faults (broken structural failure canary + broken winnability)
  // =========================================================================
  {
    const immortalSim = path.join(tmpBase, 'fake-immortal-sim');
    fs.mkdirSync(immortalSim, { recursive: true });
    fs.writeFileSync(
      path.join(immortalSim, 'index.js'),
      `export const SIM_PROTOCOL_VERSION = 5;
       export const SIM_PROTOCOL_HASH = 'deadbeef';
       export const SIM_TICK_RATE = 60;
       export const SIM_ARENA_HALF_WIDTH = 520;
       export const SIM_ARENA_HALF_HEIGHT = 320;
       export const ECONOMY_RULES = { defaultBossArrivalSec: 20, maxActiveBandSize: 4 };
       export const COMBAT_CONSTANTS = { kilnInteractRadius: 64, heavyInterruptRange: 290 };
       export const detHypot = Math.hypot;
       export const detCos = Math.cos;
       export const detSin = Math.sin;
       export const createInitialState = (seed, opts = {}) => ({
         tick: 0, elapsedTicks: 0, phase: 'playing', chorusMode: 'chorus',
         lossCause: null, bossSpawned: false, bossDefeated: false, totalDefeated: 0,
         totalCrisisKilns: 0, kilnTier: 0, kilnHot: false, bossPreHeatTriggered: false,
         players: [{ hero: { x: 0, y: 0, crackCount: 0, strikeCooldownTicks: 0, payloads: [] },
           guardians: opts.startingGuardians === 0 ? [] : [{ kind: 'lion', pieces: 1, gilded: false, shattered: false, maxPayloadSlots: 1, payloads: [] }],
           chorusLitCount: 0, gold: 6, shards: 0, level: 1, pendingLevelUp: null, pendingKiln: null,
           totalGildFused: 0, totalHeavyInterrupts: 0, totalCombos: 0 }],
         enemies: [], hazards: [], drops: [], kilns: [], pillars: [],
       });
       export const stepSim = (s) => ({ ...s, tick: s.tick + 1, elapsedTicks: s.elapsedTicks + 1 });\n`,
    );
    expectFail(
      'immortal Hero breaking structural failure canary',
      'node',
      [path.join(verifyDir, 'eval-bots.mjs'), immortalSim, '--seeds=4'],
      /structural_failure_canaries.*afk_idle survived/,
    );
  }
  {
    const unwinnableSim = path.join(tmpBase, 'fake-unwinnable-sim');
    fs.mkdirSync(unwinnableSim, { recursive: true });
    fs.writeFileSync(
      path.join(unwinnableSim, 'index.js'),
      `export const SIM_PROTOCOL_VERSION = 5;
       export const SIM_PROTOCOL_HASH = 'deadbeef';
       export const SIM_TICK_RATE = 60;
       export const SIM_ARENA_HALF_WIDTH = 520;
       export const SIM_ARENA_HALF_HEIGHT = 320;
       export const ECONOMY_RULES = { defaultBossArrivalSec: 20, maxActiveBandSize: 4 };
       export const COMBAT_CONSTANTS = { kilnInteractRadius: 64, heavyInterruptRange: 290 };
       export const detHypot = Math.hypot;
       export const detCos = Math.cos;
       export const detSin = Math.sin;
       export const createInitialState = (seed, opts = {}) => ({
         tick: 0, elapsedTicks: 0, phase: 'playing', chorusMode: 'chorus',
         lossCause: null, bossSpawned: false, bossDefeated: false, totalDefeated: 0,
         totalCrisisKilns: 0, kilnTier: 0, kilnHot: false, bossPreHeatTriggered: false,
         players: [{ hero: { x: 0, y: 0, crackCount: 0, strikeCooldownTicks: 0, payloads: [] },
           guardians: opts.startingGuardians === 0 ? [] : [{ kind: 'lion', pieces: 1, gilded: false, shattered: false, maxPayloadSlots: 1, payloads: [] }],
           chorusLitCount: 0, gold: 6, shards: 0, level: 1, pendingLevelUp: null, pendingKiln: null,
           totalGildFused: 0, totalHeavyInterrupts: 0, totalCombos: 0 }],
         enemies: [], hazards: [], drops: [], kilns: [], pillars: [],
       });
       export const stepSim = (s) => ({
         ...s, tick: s.tick + 1, elapsedTicks: s.elapsedTicks + 1,
         phase: s.tick >= 10 ? 'lost' : 'playing', lossCause: s.tick >= 10 ? 'swarmer' : null,
       });\n`,
    );
    expectFail(
      'unwinnable game breaking positive winnability canary',
      'node',
      [path.join(verifyDir, 'eval-bots.mjs'), unwinnableSim, '--seeds=4'],
      /positive_winnability_canary.*defeated the Boss on 0/,
    );
  }

  // =========================================================================
  // 4. verify-audio.mjs fault (silent render / dropped Tier-3 cue)
  // =========================================================================
  {
    const badAudioDir = path.join(tmpBase, 'bad-audio');
    fs.mkdirSync(badAudioDir, { recursive: true });
    fs.writeFileSync(
      path.join(badAudioDir, 'audio-synth.js'),
      `export const DEFAULT_SAMPLE_RATE = 22050;
       export function mapSimEventsToAudioEvents(evs, t) {
         return evs.map((e, i) => ({ timeSec: t, kind: 'pickup', priority: 1, intensity: 0.5, variationSeed: i }));
       }
       export function analyzeTimelineAudio(evs, dur, sr = 22050) {
         return { peakAbs: 0, clippingRatio: 0, rmsDb: -120, lufsApprox: -120, sampleCount: Math.ceil(dur * sr), totalEvents: evs.length, renderedEvents: evs.length, droppedTotal: 0, droppedHighPriority: 1, droppedByType: {} };
       }
       export function renderTimelineToWavBytes(evs, dur, sr = 22050) {
         const n = Math.ceil(dur * sr);
         const b = new Uint8Array(44 + n * 2);
         const v = new DataView(b.buffer);
         const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
         w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
         v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
         v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true);
         v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
         return b;
       }\n`,
    );
    expectFail(
      'silent audio render caught by verify-audio.mjs',
      'node',
      [path.join(verifyDir, 'verify-audio.mjs'), badAudioDir, path.join(cleanBuild, 'sim-core/dist')],
      /Out-of-bounds peakAbs|RMS dB out of sane bounds|Tier-3 critical audio cue/,
    );
  }

  // =========================================================================
  // 5. verify-browser.py fault (planted console.error)
  // =========================================================================
  {
    const badWeb = path.join(tmpBase, 'web-console-err');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), badWeb, { recursive: true });
    fs.appendFileSync(path.join(badWeb, 'js/main.js'), "\nconsole.error('planted runtime fault');\n");
    expectFail(
      'browser console.error caught by verify-browser.py',
      'python3',
      [path.join(verifyDir, 'verify-browser.py'), badWeb, lockPath],
      /planted runtime fault|FAIL/,
    );
  }

  // =========================================================================
  // 6. scripts/land.sh isolated temp git clone tests:
  //    (a) no direct `git push ... HEAD:main` fallback
  //    (b) refuses studio/HALT presence
  //    (c) refuses studio/ROOT_ASK.md modification
  //    (d) refuses write-firewall violation (AGENTS.md + game code in same branch)
  // =========================================================================
  {
    const landSrc = fs.readFileSync(path.join(repoRoot, 'scripts/land.sh'), 'utf8');
    const landActiveLines = landSrc
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n');
    assert.ok(
      !/git\s+push[^\n]*HEAD:main/.test(landActiveLines),
      '[self-test] FAIL: scripts/land.sh must NOT contain a direct `git push ... HEAD:main` fallback!',
    );
    passedCount += 1;
    console.log('[self-test] Verified scripts/land.sh has zero direct HEAD:main push fallback.');

    const bareOrigin = path.join(tmpBase, 'origin.git');
    const localRepo = path.join(tmpBase, 'land-repo');
    const gitEnv = {
      ...process.env,
      GIT_AUTHOR_NAME: 'SelfTest',
      GIT_AUTHOR_EMAIL: 'selftest@local',
      GIT_COMMITTER_NAME: 'SelfTest',
      GIT_COMMITTER_EMAIL: 'selftest@local',
    };
    execFileSync('git', ['init', '--bare', '-b', 'main', bareOrigin], { stdio: 'pipe' });
    execFileSync('git', ['clone', bareOrigin, localRepo], { stdio: 'pipe' });
    fs.mkdirSync(path.join(localRepo, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'studio'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'apps/web/src'), { recursive: true });
    fs.copyFileSync(path.join(repoRoot, 'scripts/land.sh'), path.join(localRepo, 'scripts/land.sh'));
    fs.chmodSync(path.join(localRepo, 'scripts/land.sh'), 0o755);
    fs.writeFileSync(path.join(localRepo, 'studio/ROOT_ASK.md'), 'Founder Ask v1\n');
    fs.writeFileSync(path.join(localRepo, 'AGENTS.md'), '# Agents\n');
    fs.writeFileSync(path.join(localRepo, 'apps/web/src/main.ts'), 'export const v = 1;\n');
    execFileSync('git', ['add', '.'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['branch', '-M', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });

    // Branch 1: studio/HALT present
    execFileSync('git', ['checkout', '-b', 'round/test-halt', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, 'studio/HALT'), 'paused by founder\n');
    execFileSync('git', ['add', 'studio/HALT'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'add halt'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses studio/HALT presence',
      'bash',
      ['scripts/land.sh'],
      /studio\/HALT is present/,
      { cwd: localRepo, env: gitEnv },
    );

    // Branch 2: modified studio/ROOT_ASK.md
    execFileSync('git', ['checkout', '-b', 'round/test-root-ask', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, 'studio/ROOT_ASK.md'), 'tampered by agent\n');
    execFileSync('git', ['add', 'studio/ROOT_ASK.md'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'tamper root ask'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses studio/ROOT_ASK.md edit',
      'bash',
      ['scripts/land.sh'],
      /ROOT_ASK\.md can only be edited by the Founder/,
      { cwd: localRepo, env: gitEnv },
    );

    // Branch 3: write firewall violation (AGENTS.md + game code)
    execFileSync('git', ['checkout', '-b', 'round/test-firewall', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'AGENTS.md'), '\n# extra\n');
    fs.appendFileSync(path.join(localRepo, 'apps/web/src/main.ts'), '\nexport const v2 = 2;\n');
    execFileSync('git', ['add', 'AGENTS.md', 'apps/web/src/main.ts'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'mix protected and game'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses write-firewall violation (AGENTS.md + game code)',
      'bash',
      ['scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );
  }

  // =========================================================================
  // 7. scripts/check.sh defense-in-depth HALT & ROOT_ASK.md guards (isolated /tmp base)
  // =========================================================================
  {
    const cleanCheckBase = path.join(tmpBase, 'check-base');
    fs.mkdirSync(path.join(cleanCheckBase, 'studio'), { recursive: true });
    fs.copyFileSync(
      path.join(repoRoot, 'studio/ROOT_ASK.md'),
      path.join(cleanCheckBase, 'studio/ROOT_ASK.md'),
    );

    const haltCand = path.join(tmpBase, 'cand-halt');
    fs.mkdirSync(path.join(haltCand, 'studio'), { recursive: true });
    fs.copyFileSync(
      path.join(repoRoot, 'studio/ROOT_ASK.md'),
      path.join(haltCand, 'studio/ROOT_ASK.md'),
    );
    fs.writeFileSync(path.join(haltCand, 'studio/HALT'), 'paused\n');
    expectFail(
      'check.sh refuses studio/HALT presence',
      'bash',
      [path.join(repoRoot, 'scripts/check.sh'), haltCand, cleanCheckBase],
      /studio\/HALT is present/,
    );

    const badRoot = path.join(tmpBase, 'cand-bad-root');
    fs.mkdirSync(path.join(badRoot, 'studio'), { recursive: true });
    fs.writeFileSync(path.join(badRoot, 'studio/ROOT_ASK.md'), 'tampered founder ask\n');
    expectFail(
      'check.sh refuses modified studio/ROOT_ASK.md',
      'bash',
      [path.join(repoRoot, 'scripts/check.sh'), badRoot, cleanCheckBase],
      /ROOT_ASK\.md differs from origin\/main/,
    );
  }

  console.log(
    `[self-test] ALL ${passedCount} planted-fault checks PASSED (every gate and governance guard caught its exact intended fault).`,
  );
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
