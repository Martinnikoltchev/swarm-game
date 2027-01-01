import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Planted-fault self-test for the Layer 3 game verification suite (`game/checks/`).
 *
 * Uses ZERO brittle hardcoded internal engine.js source line strings — injects real
 * behavioral faults via clean ESM wrapper modules and isolated /tmp clones to prove
 * every game gate fails closed for the exact intended reason.
 *
 * (Layer 1 OS `land.sh`/`check.sh`/hygiene tests live in `studio-os/harness/self-test-os.mjs`.)
 */
const checksDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(checksDir, '../..');
const lockPath = path.join(repoRoot, 'game/packages/sim-core/protocol-lock.json');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-game-selftest-'));
let passedCount = 0;

try {
  // Baseline trusted build once for mutation/protocol/audio/browser fault injection
  const cleanBuild = path.join(tmpBase, 'clean-build');
  execFileSync('node', [path.join(checksDir, 'build-trusted.mjs'), repoRoot, cleanBuild], {
    stdio: 'pipe',
  });

  // Verify bit-exact parity between game/scripts/build.mjs and game/checks/build-trusted.mjs
  execFileSync('node', [path.join(repoRoot, 'game/scripts/build.mjs')], {
    cwd: repoRoot,
    stdio: 'pipe',
  });
  function collectJsRelPaths(rootDir, currentDir = rootDir) {
    const out = [];
    if (!fs.existsSync(currentDir)) return out;
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const full = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectJsRelPaths(rootDir, full));
      } else if (entry.isFile() && entry.name.endsWith('.js')) {
        out.push(path.relative(rootDir, full).replaceAll('\\', '/'));
      }
    }
    return out.sort();
  }

  for (const [label, dirA, dirB] of [
    [
      'sim-core/dist',
      path.join(cleanBuild, 'sim-core/dist'),
      path.join(repoRoot, 'game/packages/sim-core/dist'),
    ],
    [
      'web/dist/js',
      path.join(cleanBuild, 'web/dist/js'),
      path.join(repoRoot, 'game/apps/web/dist/js'),
    ],
  ]) {
    const filesA = collectJsRelPaths(dirA);
    const filesB = collectJsRelPaths(dirB);
    assert.deepStrictEqual(filesB, filesA, `[self-test] build parity file list mismatch in ${label}`);
    for (const f of filesA) {
      const bufA = fs.readFileSync(path.join(dirA, f));
      const bufB = fs.readFileSync(path.join(dirB, f));
      assert.ok(
        bufA.equals(bufB),
        `[self-test] build.mjs vs build-trusted.mjs byte drift in ${label}/${f}`,
      );
    }
  }
  passedCount += 1;
  console.log('[self-test] Verified recursive bit-exact build.mjs <-> build-trusted.mjs sourceUrl parity.');

  function makeRepoClone(name) {
    const dst = path.join(tmpBase, name);
    fs.cpSync(
      path.join(repoRoot, 'game/packages/sim-core/src'),
      path.join(dst, 'game/packages/sim-core/src'),
      { recursive: true },
    );
    fs.mkdirSync(path.join(dst, 'game/apps/web/dist/vendor/sim-core'), { recursive: true });
    fs.cpSync(
      path.join(cleanBuild, 'sim-core/dist'),
      path.join(dst, 'game/apps/web/dist/vendor/sim-core'),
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
      path.join(c, 'game/packages/sim-core/src/math-det.ts'),
      '\nexport const _bad = `${Math.random()}`;\n',
    );
    expectFail(
      'template-literal Math.random()',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-nested-template-mask');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/math-det.ts'),
      '\nexport const _nested = `${`x`}`; export const _sneak2 = Math.random();\n',
    );
    expectFail(
      'nested template `${`x`}` followed by Math.random()',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-regex-comment-mask');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/math-det.ts'),
      '\nexport const _re = /https:\\/\\/example\\.com/; export const _sneak = Math.random();\n',
    );
    expectFail(
      'Math.random() after regex containing //',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /disallowed Math reference/,
    );
  }
  {
    const c = makeRepoClone('fault-bracket-sort');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/protocol.ts'),
      "\nexport const _s = ([1, 2] as any)['sort']();\n",
    );
    expectFail(
      "computed ['sort'] bypass",
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /computed sort\/locale bracket access/,
    );
  }
  {
    const c = makeRepoClone('fault-escaping-import');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/protocol.ts'),
      "\nimport { x } from '../../../apps/web/src/main.js';\nexport const _x = x;\n",
    );
    expectFail(
      'escaping relative import (../ outside sim-core/src)',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /disallowed escaping import/,
    );
  }
  {
    const c = makeRepoClone('fault-node-import');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/protocol.ts'),
      "\nimport fs from 'node:fs';\nexport const _f = fs;\n",
    );
    expectFail(
      'node:fs import leak',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /disallowed non-local import 'node:fs'/,
    );
  }
  {
    const c = makeRepoClone('fault-structured-clone');
    fs.appendFileSync(
      path.join(c, 'game/packages/sim-core/src/protocol.ts'),
      '\nexport const _sc = (v: unknown) => structuredClone(v);\n',
    );
    expectFail(
      'structuredClone() hazard',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c],
      /structuredClone \/ queueMicrotask/,
    );
  }
  {
    const c = makeRepoClone('fault-vendor-tamper');
    fs.appendFileSync(
      path.join(c, 'game/apps/web/dist/vendor/sim-core/index.js'),
      '\n// tampered vendor copy\n',
    );
    expectFail(
      'tampered vendor/sim-core byte mismatch',
      'node',
      [path.join(checksDir, 'lint-sim-core.mjs'), c, path.join(cleanBuild, 'sim-core/dist')],
      /byte mismatch vs freshly built sim-core\/dist/,
    );
  }

  // =========================================================================
  // 2. verify-replay-vault.mjs faults (state mutation, silent no-op command,
  //    1-bit finalHash drift, protocolHash drift, dropped golden trace,
  //    shortened tick length, mixed version)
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
      [path.join(checksDir, 'verify-replay-vault.mjs'), mutDist, lockPath],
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
      [path.join(checksDir, 'verify-replay-vault.mjs'), noopDist, lockPath],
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
      [path.join(checksDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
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
      [path.join(checksDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /Protocol hash changed/,
    );
  }
  {
    const droppedTrace = structuredClone(lock);
    droppedTrace.traces = droppedTrace.traces.filter((t) => t.name !== '2p_coop');
    const p = path.join(tmpBase, 'lock-dropped-trace.json');
    fs.writeFileSync(p, JSON.stringify(droppedTrace));
    expectFail(
      'dropped golden trace in protocol-lock.json',
      'node',
      [path.join(checksDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /Missing required golden trace '2p_coop'/,
    );
  }
  {
    const shortTrace = structuredClone(lock);
    shortTrace.traces[0].ticks = 120;
    const p = path.join(tmpBase, 'lock-short-trace.json');
    fs.writeFileSync(p, JSON.stringify(shortTrace));
    expectFail(
      'shortened golden trace tick length in protocol-lock.json',
      'node',
      [path.join(checksDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
      /invalid tick length/,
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
      [path.join(checksDir, 'verify-replay-vault.mjs'), path.join(cleanBuild, 'sim-core/dist'), p],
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
      [path.join(checksDir, 'eval-bots.mjs'), immortalSim, '--seeds=4'],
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
      [path.join(checksDir, 'eval-bots.mjs'), unwinnableSim, '--seeds=4'],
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
      [path.join(checksDir, 'verify-audio.mjs'), badAudioDir, path.join(cleanBuild, 'sim-core/dist')],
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
      [path.join(checksDir, 'verify-browser.py'), badWeb, lockPath],
      /planted runtime fault|FAIL/,
    );
  }

  // =========================================================================
  // 6. check-asset-bloat.mjs faults (> 2 MiB binary in baked/ AND web/assets/)
  // =========================================================================
  for (const [label, relTarget] of [
    ['oversized binary in game/content/baked/', 'game/content/baked/bloat.bin'],
    ['oversized binary in game/apps/web/assets/', 'game/apps/web/assets/bloat.bin'],
  ]) {
    const bloatRepo = path.join(tmpBase, `bloat-${path.basename(path.dirname(relTarget))}`);
    const fullTarget = path.join(bloatRepo, relTarget);
    fs.mkdirSync(path.dirname(fullTarget), { recursive: true });
    fs.writeFileSync(fullTarget, Buffer.alloc(2 * 1024 * 1024 + 1024));
    expectFail(
      label,
      'node',
      [path.join(checksDir, 'check-asset-bloat.mjs'), bloatRepo, repoRoot],
      /exceeds 2 MiB asset limit/,
    );
  }

  console.log(
    `[self-test] ALL ${passedCount} planted-fault game checks PASSED (every gate caught its exact intended fault).`,
  );
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
