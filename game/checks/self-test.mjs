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

  // =========================================================================
  // 7. verify-replay-vault.mjs SaveEnvelope fuzz & idempotence faults
  // =========================================================================
  {
    const badSaveFuzz = makeWrappedSimDist(
      'sim-save-nan',
      `export * from './_real_index.js';
       import { migrateSave as _origMigrateSave } from './_real_index.js';
       export function migrateSave(raw, seed) {
         const out = _origMigrateSave(raw, seed);
         if (raw === null) return { ...out, metaCurrency: NaN };
         return out;
       }\n`,
    );
    expectFail(
      'migrateSave NaN metaCurrency on null input',
      'node',
      [path.join(checksDir, 'verify-replay-vault.mjs'), badSaveFuzz, lockPath],
      /\[semantic:save:fuzz/,
    );
  }
  {
    const nonIdempSave = makeWrappedSimDist(
      'sim-save-non-idempotent',
      `export * from './_real_index.js';
       import { migrateSave as _origMigrateSave } from './_real_index.js';
       export function migrateSave(raw, seed) {
         const out = _origMigrateSave(raw, seed);
         if (raw && typeof raw === 'object' && raw.save_version === 1) {
           return { ...out, metaCurrency: out.metaCurrency + 1 };
         }
         return out;
       }\n`,
    );
    expectFail(
      'non-idempotent migrateSave incrementing metaCurrency',
      'node',
      [path.join(checksDir, 'verify-replay-vault.mjs'), nonIdempSave, lockPath],
      /\[semantic:save:idempotence/,
    );
  }

  // =========================================================================
  // 8. eval-bots.mjs --soak integrity faults (NaN enemy + stuck kiln soft-lock)
  // =========================================================================
  {
    const nanSoakSim = path.join(tmpBase, 'fake-nan-soak-sim');
    fs.mkdirSync(nanSoakSim, { recursive: true });
    fs.writeFileSync(
      path.join(nanSoakSim, 'index.js'),
      `export const SIM_PROTOCOL_VERSION = 6;
       export const SIM_PROTOCOL_HASH = 'deadbeef';
       export const SIM_TICK_RATE = 60;
       export const SIM_ARENA_HALF_WIDTH = 1100;
       export const SIM_ARENA_HALF_HEIGHT = 700;
       export const ECONOMY_RULES = { defaultBossArrivalSec: 20, maxActiveBandSize: 4, pieceCost: 6 };
       export const COMBAT_CONSTANTS = { kilnInteractRadius: 64, heavyInterruptRange: 290 };
       export const detHypot = Math.hypot;
       export const detCos = Math.cos;
       export const detSin = Math.sin;
       export const createInitialState = () => ({
         tick: 0, elapsedTicks: 0, phase: 'playing', chorusMode: 'chorus',
         lossCause: null, bossSpawned: false, bossDefeated: false, totalDefeated: 0,
         totalCrisisKilns: 0, kilnTier: 0, kilnHot: false, bossPreHeatTriggered: false,
         players: [{ hero: { x: 0, y: 0, crackCount: 0, strikeCooldownTicks: 0, payloads: [] },
           guardians: [{ kind: 'lion', pieces: 1, gilded: false, shattered: false, maxPayloadSlots: 1, payloads: [] }],
           chorusLitCount: 0, gold: 6, shards: 0, level: 1, pendingLevelUp: null, pendingKiln: null,
           totalGildFused: 0, totalHeavyInterrupts: 0, totalCombos: 0 }],
         enemies: [{ id: 1, role: 'swarmer', x: 10, y: 10, hp: 2, maxHp: 2, radius: 12 }],
         hazards: [], drops: [], kilns: [], pillars: [], simEvents: [],
       });
       export const stepSim = (s) => ({
         ...s, tick: s.tick + 1, elapsedTicks: s.elapsedTicks + 1,
         enemies: [{ id: 1, role: 'swarmer', x: NaN, y: 10, hp: 2, maxHp: 2, radius: 12 }],
       });\n`,
    );
    expectFail(
      'NaN enemy coordinate caught by eval-bots --soak',
      'node',
      [path.join(checksDir, 'eval-bots.mjs'), nanSoakSim, '--soak', '--soak-sec=2', '--stress-counts=50', '--seeds=1'],
      /soak_integrity.*non-finite\/NaN/i,
    );
  }
  {
    const stuckKilnSim = path.join(tmpBase, 'fake-stuck-kiln-sim');
    fs.mkdirSync(stuckKilnSim, { recursive: true });
    fs.writeFileSync(
      path.join(stuckKilnSim, 'index.js'),
      `export const SIM_PROTOCOL_VERSION = 6;
       export const SIM_PROTOCOL_HASH = 'deadbeef';
       export const SIM_TICK_RATE = 60;
       export const SIM_ARENA_HALF_WIDTH = 1100;
       export const SIM_ARENA_HALF_HEIGHT = 700;
       export const ECONOMY_RULES = { defaultBossArrivalSec: 20, maxActiveBandSize: 4, pieceCost: 6 };
       export const COMBAT_CONSTANTS = { kilnInteractRadius: 64, heavyInterruptRange: 290 };
       export const detHypot = Math.hypot;
       export const detCos = Math.cos;
       export const detSin = Math.sin;
       export const createInitialState = () => ({
         tick: 0, elapsedTicks: 0, phase: 'kiln', chorusMode: 'chorus',
         lossCause: null, bossSpawned: false, bossDefeated: false, totalDefeated: 0,
         totalCrisisKilns: 0, kilnTier: 0, kilnHot: true, bossPreHeatTriggered: false,
         players: [{ hero: { x: 0, y: 0, crackCount: 0, strikeCooldownTicks: 0, payloads: [] },
           guardians: [{ kind: 'lion', pieces: 1, gilded: false, shattered: false, maxPayloadSlots: 1, payloads: [] }],
           chorusLitCount: 0, gold: 0, shards: 0, level: 1, pendingLevelUp: null,
           pendingKiln: { tier: 1, cards: [], locked: false, rollCost: 2, interestBonus: 0 },
           totalGildFused: 0, totalHeavyInterrupts: 0, totalCombos: 0 }],
         enemies: [], hazards: [], drops: [], kilns: [], pillars: [], simEvents: [],
       });
       export const stepSim = (s) => s;\n`,
    );
    expectFail(
      'stuck kiln soft-lock caught by eval-bots --soak',
      'node',
      [path.join(checksDir, 'eval-bots.mjs'), stuckKilnSim, '--soak', '--soak-sec=2', '--stress-counts=50', '--seeds=1'],
      /soak_integrity.*stuck in kiln soft-lock/i,
    );
  }

  // =========================================================================
  // 9. capture-reel.py fail-closed & duplicate-capture distinctness guard
  // =========================================================================
  {
    const noEnemyWeb = path.join(tmpBase, 'web-no-enemies');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), noEnemyWeb, { recursive: true });
    const mainJsPath = path.join(noEnemyWeb, 'js/main.js');
    const origMain = fs.readFileSync(mainJsPath, 'utf8');
    const patchedMain = origMain.replace(
      'getSnapshot: () => getRenderState(state),',
      'getSnapshot: () => ({ ...getRenderState(state), enemies: [] }),',
    );
    assert.notEqual(patchedMain, origMain, '[self-test] failed to patch getSnapshot in web-no-enemies');
    fs.writeFileSync(mainJsPath, patchedMain, 'utf8');
    expectFail(
      'empty enemy list fails capture-reel.py early_combat cleanly',
      'python3',
      [path.join(checksDir, 'capture-reel.py'), noEnemyWeb, path.join(tmpBase, 'cap-empty')],
      /Required scenario 'early_combat' failed.*early_combat_target_missed/,
    );
  }
  {
    expectFail(
      'assert_distinct_captures rejects duplicate 02/07 timestamps',
      'python3',
      [
        '-c',
        `import importlib.util; s = importlib.util.spec_from_file_location("cr", ${JSON.stringify(path.join(checksDir, 'capture-reel.py'))}); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); m.assert_distinct_captures([{"file": "02_early_combat.png", "tick": 241, "stateHash": "aaaaaaaa"}, {"file": "07_widescreen_16x9.png", "tick": 241, "stateHash": "aaaaaaaa"}])`,
      ],
      /duplicate_capture.*02_early_combat\.png.*07_widescreen_16x9\.png/,
    );
    expectFail(
      'assert_distinct_captures rejects duplicate 06/11 timestamps',
      'python3',
      [
        '-c',
        `import importlib.util; s = importlib.util.spec_from_file_location("cr", ${JSON.stringify(path.join(checksDir, 'capture-reel.py'))}); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); m.assert_distinct_captures([{"file": "06_boss_fight.png", "tick": 1387, "stateHash": "bbbbbbbb"}, {"file": "11_boss_attack_telegraph.png", "tick": 1387, "stateHash": "bbbbbbbb"}])`,
      ],
      /duplicate_capture.*06_boss_fight\.png.*11_boss_attack_telegraph\.png/,
    );
  }

  // =========================================================================
  // 10. publish-reel.py strict archive guards + positive dry-run smoke
  // =========================================================================
  {
    const validPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    const makeReelDir = (name, manifestOverride = null) => {
      const dir = path.join(tmpBase, name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '01_title.png'), validPng);
      const manifest = manifestOverride ?? {
        schema_version: 2,
        burnedInHeaders: false,
        captures: [{ file: '01_title.png' }],
      };
      if (manifest !== 'OMIT') {
        fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
      }
      return dir;
    };

    const nmDir = makeReelDir('reel-node-modules');
    fs.mkdirSync(path.join(nmDir, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(nmDir, 'node_modules/x.png'), validPng);
    expectFail(
      'publish-reel.py rejects node_modules/',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), nmDir, '--tag', 'v0.5.0-test'],
      /forbidden path segment 'node_modules'/i,
    );

    const extDir = makeReelDir('reel-bad-ext');
    fs.writeFileSync(path.join(extDir, 'junk.js'), 'console.log(1);\n');
    expectFail(
      'publish-reel.py rejects disallowed .js extension',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), extDir, '--tag', 'v0.5.0-test'],
      /forbidden extension/i,
    );

    const symDir = makeReelDir('reel-symlink');
    fs.symlinkSync(path.join(symDir, '01_title.png'), path.join(symDir, 'link.png'));
    expectFail(
      'publish-reel.py rejects symlink',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), symDir, '--tag', 'v0.5.0-test'],
      /symlink refused/i,
    );

    const hdrDir = makeReelDir('reel-burned-hdr', {
      schema_version: 2,
      burnedInHeaders: true,
      captures: [{ file: '01_title.png' }],
    });
    expectFail(
      'publish-reel.py rejects burnedInHeaders: true',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), hdrDir, '--tag', 'v0.5.0-test'],
      /burnedInHeaders/i,
    );

    const noManifestDir = makeReelDir('reel-no-manifest', 'OMIT');
    expectFail(
      'publish-reel.py rejects missing manifest.json',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), noManifestDir, '--tag', 'v0.5.0-test'],
      /missing manifest\.json/i,
    );

    const goodDir = makeReelDir('reel-valid');
    for (const badBranch of ['main', 'round/foo']) {
      expectFail(
        `publish-reel.py rejects branch '${badBranch}'`,
        'python3',
        [path.join(checksDir, 'publish-reel.py'), goodDir, '--tag', 'v0.5.0-test', '--branch', badBranch],
        /refused branch/i,
      );
    }

    const bloatPngDir = makeReelDir('reel-bloat-png');
    fs.writeFileSync(path.join(bloatPngDir, '01_title.png'), Buffer.alloc(2 * 1024 * 1024 + 512));
    expectFail(
      'publish-reel.py rejects > 2 MiB PNG',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), bloatPngDir, '--tag', 'v0.5.0-test'],
      /exceeds 2 MiB/i,
    );

    const fakePngDir = makeReelDir('reel-fake-png');
    fs.writeFileSync(path.join(fakePngDir, '01_title.png'), Buffer.from('not-a-png'));
    expectFail(
      'publish-reel.py rejects invalid PNG magic bytes',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), fakePngDir, '--tag', 'v0.5.0-test'],
      /invalid PNG/i,
    );

    // Positive dry-run smoke test against scratch git repo
    const scratchRepo = path.join(tmpBase, 'reel-scratch-repo');
    fs.mkdirSync(scratchRepo, { recursive: true });
    execFileSync('git', ['init', '-b', 'main'], { cwd: scratchRepo, stdio: 'pipe' });
    const dryRes = spawnSync(
      'python3',
      [path.join(checksDir, 'publish-reel.py'), goodDir, '--tag', 'v0.5.0-smoke', '--repo', scratchRepo],
      { encoding: 'utf8' },
    );
    assert.equal(dryRes.status, 0, `[self-test] publish-reel.py dry-run failed: ${dryRes.stderr}`);
    assert.match(dryRes.stdout, /DRY RUN/, '[self-test] publish-reel.py did not default to DRY RUN');
    const refsRes = spawnSync('git', ['branch', '--list'], { cwd: scratchRepo, encoding: 'utf8' });
    assert.equal(refsRes.stdout.trim(), '', '[self-test] publish-reel.py dry-run mutated git refs');
    passedCount += 1;
    console.log('[self-test] Verified publish-reel.py default DRY RUN leaves scratch repo untouched.');

    // Symlinked reel_dir itself must be refused BEFORE .resolve()
    const symReelDir = path.join(tmpBase, 'reel-dir-symlink');
    fs.symlinkSync(goodDir, symReelDir);
    expectFail(
      'publish-reel.py rejects symlinked reel_dir',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), symReelDir, '--tag', 'v0.5.0-test'],
      /symlink refused at reel_dir/i,
    );

    // Scratch repo --apply + no-replace refusal check
    execFileSync('git', ['config', 'user.email', 'selftest@local'], { cwd: scratchRepo, stdio: 'pipe' });
    execFileSync('git', ['config', 'user.name', 'selftest'], { cwd: scratchRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(scratchRepo, 'README.md'), 'init\n');
    execFileSync('git', ['add', 'README.md'], { cwd: scratchRepo, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: scratchRepo, stdio: 'pipe' });
    const applyRes = spawnSync(
      'python3',
      [path.join(checksDir, 'publish-reel.py'), goodDir, '--tag', 'v0.5.0-smoke', '--repo', scratchRepo, '--apply'],
      { encoding: 'utf8' },
    );
    assert.equal(applyRes.status, 0, `[self-test] publish-reel.py --apply failed: ${applyRes.stderr}`);
    passedCount += 1;
    console.log('[self-test] Verified publish-reel.py --apply creates clean orphan archive commit.');

    expectFail(
      'publish-reel.py refuses overwriting existing tag without --replace',
      'python3',
      [path.join(checksDir, 'publish-reel.py'), goodDir, '--tag', 'v0.5.0-smoke', '--repo', scratchRepo, '--apply'],
      /already exists.*--replace/i,
    );
  }

  // =========================================================================
  // 11. Studio v4.0 Truthful Sensors (HF4a cohorts, pre-limiter audio overload,
  //     eval-bots >=20% floor & --judge-summary, verify-browser OfflineAudio &
  //     GameContract, playtest-cold purity/smoke, calibrate-judges non-nested CSS)
  // =========================================================================
  {
    const simDist = path.join(cleanBuild, 'sim-core/dist');
    const makeBakedClone = (name) => {
      const dst = path.join(tmpBase, name);
      fs.mkdirSync(path.join(dst, 'game/content/baked'), { recursive: true });
      fs.cpSync(path.join(repoRoot, 'game/content/baked'), path.join(dst, 'game/content/baked'), { recursive: true });
      return dst;
    };

    const missingFrameRepo = makeBakedClone('hf4a-missing-frame');
    const mfPath = path.join(missingFrameRepo, 'game/content/baked/atlases.json');
    const mfJson = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
    delete mfJson.frames.lion;
    fs.writeFileSync(mfPath, JSON.stringify(mfJson));
    expectFail(
      'check-asset-cohorts.mjs catches missing guardian frame (HF4a)',
      'node',
      [path.join(checksDir, 'check-asset-cohorts.mjs'), missingFrameRepo, simDist],
      /HF4a: missing guardian frame 'lion'/,
    );

    const mixedFmtRepo = makeBakedClone('hf4a-mixed-format');
    const mxPath = path.join(mixedFmtRepo, 'game/content/baked/atlases.json');
    const mxJson = JSON.parse(fs.readFileSync(mxPath, 'utf8'));
    fs.writeFileSync(path.join(mixedFmtRepo, 'game/content/baked/alt.png'), Buffer.from('fake-png-bytes'));
    mxJson.textures.extra_png = 'assets/alt.png';
    fs.writeFileSync(mxPath, JSON.stringify(mxJson));
    expectFail(
      'check-asset-cohorts.mjs catches mixed texture formats (HF4a)',
      'node',
      [path.join(checksDir, 'check-asset-cohorts.mjs'), mixedFmtRepo, simDist],
      /HF4a: mixed image formats/,
    );

    const missingFileRepo = makeBakedClone('hf4a-missing-tex');
    fs.unlinkSync(path.join(missingFileRepo, 'game/content/baked/sprite_boss.webp'));
    expectFail(
      'check-asset-cohorts.mjs catches missing baked texture file (HF4a)',
      'node',
      [path.join(checksDir, 'check-asset-cohorts.mjs'), missingFileRepo, simDist],
      /HF4a:.*missing file.*sprite_boss\.webp/,
    );
  }
  {
    const overloadAudioDir = path.join(tmpBase, 'overload-audio');
    fs.mkdirSync(overloadAudioDir, { recursive: true });
    fs.writeFileSync(
      path.join(overloadAudioDir, 'audio-synth.js'),
      `export const DEFAULT_SAMPLE_RATE = 22050;
       export function mapSimEventsToAudioEvents(evs, t) {
         return evs.map((e, i) => ({ timeSec: t, kind: 'pickup', priority: 1, intensity: 0.5, variationSeed: i }));
       }
       export function analyzeTimelineAudio(evs, dur, sr = 22050) {
         return { peakAbs: 0.5, rawPeakAbs: 1.9, clippingRatio: 0, rawOverloadRatio: 0.05, rmsDb: -18, lufsApprox: -19, sampleCount: Math.ceil(dur * sr), totalEvents: evs.length, renderedEvents: evs.length, droppedTotal: 0, droppedHighPriority: 0, droppedByType: {} };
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
         for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i * 0.1) * 0.5 * 32767), true);
         return b;
       }\n`,
    );
    expectFail(
      'verify-audio.mjs catches pre-limiter rawOverloadRatio >= 1% even with 0% post-limiter clipping',
      'node',
      [path.join(checksDir, 'verify-audio.mjs'), overloadAudioDir, path.join(cleanBuild, 'sim-core/dist')],
      /Pre-limiter overload ratio >= 1%/,
    );
  }
  {
    // 10% skilled win rate (1/10) must fail the new >= 20% positive_winnability_canary floor!
    // Also test exploit_canary catches a zero-strike border-hugger defeating the Boss.
    const makeTargetedSim = (dirName, winExpr) => {
      const dir = path.join(tmpBase, dirName);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, 'index.js'),
        `export const SIM_PROTOCOL_VERSION = 6;
         export const SIM_PROTOCOL_HASH = 'deadbeef';
         export const SIM_TICK_RATE = 60;
         export const SIM_ARENA_HALF_WIDTH = 520;
         export const SIM_ARENA_HALF_HEIGHT = 320;
         export const ECONOMY_RULES = { defaultBossArrivalSec: 20, maxActiveBandSize: 4, pieceCost: 6 };
         export const COMBAT_CONSTANTS = { kilnInteractRadius: 64, heavyInterruptRange: 290 };
         export const GUARDIAN_ORDER = ['lion'];
         export const PAYLOAD_ORDER = ['resin_coat'];
         export const detHypot = Math.hypot;
         export const detCos = Math.cos;
         export const detSin = Math.sin;
         export const createInitialState = (seed, opts = {}) => ({
           seed, tick: 0, elapsedTicks: 0, phase: 'playing', chorusMode: 'chorus',
           lossCause: null, bossSpawned: false, bossDefeated: false, totalDefeated: 0,
           totalCrisisKilns: 0, kilnTier: 0, kilnHot: false, bossPreHeatTriggered: false,
           players: [{ hero: { x: 0, y: 0, crackCount: 0, strikeCooldownTicks: 0, payloads: [] },
             guardians: opts.startingGuardians === 0 ? [] : [{ kind: 'lion', pieces: 1, gilded: false, shattered: false, maxPayloadSlots: 1, payloads: [] }],
             chorusLitCount: 1, gold: 6, shards: 0, level: 1, pendingLevelUp: null, pendingKiln: null,
             totalGildFused: 0, totalHeavyInterrupts: 0, totalCombos: 0 }],
           enemies: [], hazards: [], drops: [], kilns: [], pillars: [],
         });
         export const stepSim = (s, inp) => {
           const t = s.tick + 1;
           const p = inp?.players?.[0];
           const moved = Boolean(s._moved || (p && (p.moveX !== 0 || p.moveY !== 0)));
           const struck = Boolean(s._struck || (p && p.strike === true));
           const isNoBand = s.players[0].guardians.length === 0;
           const isFirstSeed = s.seed === 710001;
           if (t >= 40) {
             const won = ${winExpr};
             return { ...s, tick: t, elapsedTicks: t, _moved: moved, _struck: struck, phase: won ? 'victory' : 'lost', bossSpawned: won, bossDefeated: won, lossCause: won ? null : 'swarmer' };
           }
           return { ...s, tick: t, elapsedTicks: t, _moved: moved, _struck: struck };
         };\n`,
      );
      return dir;
    };

    const exploitSim = makeTargetedSim('fake-exploit-sim', '!isNoBand && isFirstSeed && moved && !struck');
    expectFail(
      'eval-bots.mjs exploit_canary catches passive zero-strike border-hugger win',
      'node',
      [path.join(checksDir, 'eval-bots.mjs'), exploitSim, '--seeds=4'],
      /gameplay\.exploit_canary.*border-hugger defeated the Boss/,
    );

    const lowWinSim = makeTargetedSim('fake-low-win-sim', '!isNoBand && isFirstSeed && struck');
    expectFail(
      'eval-bots.mjs rejects 10% skilled win rate under new >= 20% floor',
      'node',
      [path.join(checksDir, 'eval-bots.mjs'), lowWinSim, '--seeds=10', '--full'],
      /positive_winnability_canary.*defeated the Boss on 1\/10/,
    );

    const judgeRes = spawnSync(
      'node',
      [path.join(checksDir, 'eval-bots.mjs'), path.join(cleanBuild, 'sim-core/dist'), '--holdout-seeds', '--judge-summary', '--seeds=4'],
      { encoding: 'utf8' },
    );
    assert.equal(judgeRes.status, 0, `[self-test] eval-bots --holdout-seeds --judge-summary failed: ${judgeRes.stderr}`);
    assert.match(judgeRes.stdout, /Build Pick Entropy/i, '[self-test] --judge-summary missing Build Pick Entropy');
    assert.match(judgeRes.stdout, /Dead-Content Fraction/i, '[self-test] --judge-summary missing Dead-Content Fraction');
    assert.match(judgeRes.stdout, /Pacing EKG/i, '[self-test] --judge-summary missing Per-Minute Pacing EKG');
    passedCount += 1;
    console.log('[self-test] Verified eval-bots.mjs --holdout-seeds --judge-summary emits sanitized EKG & entropy metrics.');
  }
  {
    const badAudioWeb = path.join(tmpBase, 'web-bad-offline-audio');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), badAudioWeb, { recursive: true });
    const mainJs = path.join(badAudioWeb, 'js/main.js');
    const orig = fs.readFileSync(mainJs, 'utf8');
    const patched = orig.replace(
      'return renderOfflineTestMix(list, dur);',
      'return Promise.resolve({ sampleRate: 22050, sampleCount: 1000, peakAbs: 0, clippingRatio: 0.25, rmsDb: -120, nonFiniteCount: 0, renderedEvents: 5, droppedTotal: 0, droppedHighPriority: 0, usedCompressor: false });',
    );
    assert.notEqual(patched, orig, '[self-test] failed to patch renderOfflineAudioMix');
    fs.writeFileSync(mainJs, patched);
    expectFail(
      'verify-browser.py catches broken live OfflineAudioContext render',
      'python3',
      [path.join(checksDir, 'verify-browser.py'), badAudioWeb, lockPath],
      /OfflineAudioContext usedCompressor expected True/,
    );
  }
  {
    const badContractWeb = path.join(tmpBase, 'web-bad-contract');
    fs.cpSync(path.join(cleanBuild, 'web/dist'), badContractWeb, { recursive: true });
    const mainJs = path.join(badContractWeb, 'js/main.js');
    const orig = fs.readFileSync(mainJs, 'utf8');
    const patched = orig.replace('guardianOrder: [...GUARDIAN_ORDER],', 'guardianOrder: [],');
    assert.notEqual(patched, orig, '[self-test] failed to patch getGameContract');
    fs.writeFileSync(mainJs, patched);
    expectFail(
      'verify-browser.py catches broken getGameContract() guardianOrder',
      'python3',
      [path.join(checksDir, 'verify-browser.py'), badContractWeb, lockPath],
      /getGameContract|guardianOrder/i,
    );
  }
  {
    // Cold-eyes playtester purity (zero __SUNGLAZE_RUNNER__ in executable code) + live smoke test
    const coldSrc = fs.readFileSync(path.join(checksDir, 'playtest-cold.py'), 'utf8');
    const strippedCold = coldSrc
      .replace(/^#![^\n]*\n/, '')
      .replace(/^\s*"""[\s\S]*?"""/m, '')
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');
    assert.ok(
      !strippedCold.includes('__SUNGLAZE_RUNNER__'),
      '[self-test] playtest-cold.py must NOT reference window.__SUNGLAZE_RUNNER__ in executable code!',
    );
    const coldOut = path.join(tmpBase, 'cold-out');
    const coldRes = spawnSync(
      'python3',
      [path.join(checksDir, 'playtest-cold.py'), path.join(cleanBuild, 'web/dist'), '--out', coldOut, '--duration-sec', '4'],
      { encoding: 'utf8' },
    );
    assert.equal(coldRes.status, 0, `[self-test] playtest-cold.py smoke failed: ${coldRes.stderr}\n${coldRes.stdout}`);
    assert.ok(fs.existsSync(path.join(coldOut, 'cold_playtest_transcript.json')), '[self-test] missing cold_playtest_transcript.json');
    passedCount += 1;
    console.log('[self-test] Verified playtest-cold.py purity (zero runner hooks) and live DOM/input smoke run.');
  }
  {
    // calibrate-judges.py non-nested CSS check + audio modality smoke (all 3 modes: sensitivity, placebo, jitter)
    const calSrc = fs.readFileSync(path.join(checksDir, 'calibration/calibrate-judges.py'), 'utf8');
    const tagMatch = calSrc.match(/DEGRADED_STYLE_TAG\s*=\s*\(([\s\S]*?)\)/);
    assert.ok(tagMatch, '[self-test] missing DEGRADED_STYLE_TAG in calibrate-judges.py');
    assert.ok(
      !/html\s*,|body\s*,/.test(tagMatch[1]),
      '[self-test] calibrate-judges.py DEGRADED_STYLE_TAG must NOT compound filter on html/body!',
    );
    const calRes = spawnSync(
      'python3',
      [path.join(checksDir, 'calibration/calibrate-judges.py'), path.join(cleanBuild, 'web/dist'), '--mode', 'all', '--modality', 'audio'],
      { encoding: 'utf8' },
    );
    assert.equal(calRes.status, 0, `[self-test] calibrate-judges.py --mode all --modality audio failed: ${calRes.stderr}`);
    const parsed = JSON.parse(calRes.stdout);
    assert.ok(parsed.pairs?.sensitivity && parsed.pairs?.placebo && parsed.pairs?.jitter, '[self-test] calibrate-judges missing sensitivity/placebo/jitter pairs');
    passedCount += 1;
    console.log('[self-test] Verified calibrate-judges.py non-nested CSS & audio modality (sensitivity + placebo + jitter).');
  }

  console.log(
    `[self-test] ALL ${passedCount} planted-fault game checks PASSED (every gate caught its exact intended fault).`,
  );
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
