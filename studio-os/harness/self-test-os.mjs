#!/usr/bin/env node
/**
 * Standalone planted-fault self-test suite for Layer 1 Studio OS (v4.0).
 * Zero external npm dependencies; runs strictly inside isolated /tmp dirs.
 *
 * Proves:
 *  1. check-layer-hygiene.mjs passes on the live repo and catches:
 *     - forbidden project term leaked into studio-os/
 *     - legacy stack-coupled game path leaked into studio-os/
 *     - nested AGENTS.md inside project/ or GEMINI.md inside game/
 *     - unlogged binary assets/references & duplicate-basename masking
 *     - malformed project/state/rounds.jsonl and invalid .agents/hooks.json / missing ../ targets
 *  2. stage-blind.py enforces:
 *     - opaque staging, label stripping, 0600 keys, and PNG tEXt stripping
 *     - fail-closed missing Pillow (PIL) for image modes
 *     - fail-closed unshared filenames (with --allow-unshared opt-in)
 *     - .mp4 (ftyp) and .wav (RIFF/WAVE) media staging + corrupt magic-byte rejection
 *     - --both-orders deterministic opposite-order dual staging
 *     - --dispatch immutable neutral lens prompt + receipts.jsonl logging
 *     - --ratchet unbiased packet staging + strict ID/SHA regex rejection
 *     - --bt-rank deterministic Bradley-Terry rankings + 95% bootstrap CIs
 *  3. studio-metrics.mjs and record-round.mjs:
 *     - live metrics exit 0 (--json/--quiet), all 5 alarm codes, ignoring round/_lock
 *     - ledger validation, session meta auto-population, duplicate guard + --allow-dup
 *  4. hook-guard.mjs:
 *     - SessionStart metadata persistence, PreToolUse raw `gh pr merge` deny vs land.sh allow,
 *       and blind-game-judge leak detection vs safe /tmp/studio-blind-eval/<12-hex>/ allow
 *  5. acquire-lock.sh & land.sh isolated git clone tests:
 *     - acquire -> foreign verify/acquire refused -> expired takeover -> release
 *     - zero direct HEAD:main push fallback
 *     - refuses project/HALT, ROOT_ASK.md edit, AGENTS.md+game, benchmarks+game,
 *       studio-os/PLATFORM.md+game (re-firewalled!), --no-renames git mv bypass,
 *       tampered candidate land.sh via origin/main self-re-exec, [HOLDING-HF4] PR title,
 *       foreign live lease, red candidate PR ci-online.yml, and undeclared protocolHash shift
 *     - allows green ci-online.yml game PRs, declared protocol_shift: expected, and .gitignore+studio-os/
 *  6. check.sh guards + pre-scaffold pass.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const repoRoot = process.cwd();
const osDir = path.join(repoRoot, 'studio-os');
const hygieneScript = path.join(osDir, 'harness/check-layer-hygiene.mjs');
const stageBlindScript = path.join(osDir, 'harness/stage-blind.py');
const metricsScript = path.join(osDir, 'harness/studio-metrics.mjs');
const recordRoundScript = path.join(osDir, 'harness/record-round.mjs');
const hookGuardScript = path.join(osDir, 'harness/hook-guard.mjs');
const landScript = path.join(osDir, 'scripts/land.sh');
const acquireLockScript = path.join(osDir, 'scripts/acquire-lock.sh');
const checkScript = path.join(osDir, 'scripts/check.sh');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-os-selftest-'));
let passedCount = 0;

function pass(msg) {
  passedCount += 1;
  console.log(`[self-test-os] PASS: ${msg}`);
}

function expectFail(label, cmd, args, expectedPattern, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  const combined = `${res.stderr ?? ''}\n${res.stdout ?? ''}`;
  assert.notEqual(
    res.status,
    0,
    `[self-test-os] FAIL: expected non-zero exit for '${label}', got 0\n${combined.slice(0, 600)}`,
  );
  assert.match(
    combined,
    expectedPattern,
    `[self-test-os] FAIL: '${label}' exited ${res.status} for the WRONG reason! Expected ${expectedPattern}, got:\n${combined.slice(0, 800)}`,
  );
  pass(`Caught planted fault — ${label} (exit=${res.status})`);
  return res;
}

function expectPass(label, cmd, args, expectedPattern, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  const combined = `${res.stderr ?? ''}\n${res.stdout ?? ''}`;
  assert.equal(
    res.status,
    0,
    `[self-test-os] FAIL: expected exit 0 for '${label}', got ${res.status}\n${combined.slice(0, 800)}`,
  );
  if (expectedPattern) {
    assert.match(
      combined,
      expectedPattern,
      `[self-test-os] FAIL: '${label}' passed without expected output ${expectedPattern}:\n${combined.slice(0, 600)}`,
    );
  }
  pass(label);
  return res;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function makeTestPngWithTextChunk(key, value) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const rawScanlines = Buffer.from([
    0, 210, 120, 60, 210, 120, 60,
    0, 40, 160, 180, 40, 160, 180,
  ]);
  const idat = zlib.deflateSync(rawScanlines);
  const textPayload = Buffer.concat([Buffer.from(key, 'latin1'), Buffer.from([0]), Buffer.from(value, 'latin1')]);
  return Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('tEXt', textPayload),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makeMinimalMp4() {
  const buf = Buffer.alloc(24);
  buf.writeUInt32BE(24, 0);
  buf.write('ftypisom', 4, 'ascii');
  buf.writeUInt32BE(512, 12);
  buf.write('isomiso2', 16, 'ascii');
  return buf;
}

function makeMinimalWav() {
  const buf = Buffer.alloc(44);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(0, 40);
  return buf;
}

function makeSyntheticHygieneRepo(name) {
  const dst = path.join(tmpBase, name);
  fs.mkdirSync(path.join(dst, 'studio-os/skills'), { recursive: true });
  fs.mkdirSync(path.join(dst, 'studio-os/harness'), { recursive: true });
  fs.mkdirSync(path.join(dst, '.agents/agents'), { recursive: true });
  fs.mkdirSync(path.join(dst, '.github/workflows'), { recursive: true });
  fs.mkdirSync(path.join(dst, 'project/benchmarks/references'), { recursive: true });
  fs.mkdirSync(path.join(dst, 'project/state'), { recursive: true });
  fs.mkdirSync(path.join(dst, 'game/content/baked'), { recursive: true });
  fs.writeFileSync(path.join(dst, 'AGENTS.md'), '# Studio Standing Intent\n');
  fs.writeFileSync(path.join(dst, 'studio-os/PLATFORM.md'), '# Platform Facts\n');
  fs.writeFileSync(
    path.join(dst, 'project/project.json'),
    JSON.stringify({ slug: 'acme', title: 'ACME', stage: 'active', forbid_in_os: ['acme-codename'] }, null, 2),
  );
  fs.writeFileSync(path.join(dst, 'game/content/ASSETS.md'), '# Asset Ledger\n');
  fs.writeFileSync(path.join(dst, 'project/benchmarks/references/README.md'), '# References\n');
  return dst;
}

function runHookGuard(payload, envExtra = {}) {
  const res = spawnSync('node', [hookGuardScript], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: { ...process.env, ...envExtra },
  });
  assert.equal(res.status, 0, `hook-guard.mjs exited ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout.trim());
}

try {
  // =========================================================================
  // 1. check-layer-hygiene.mjs (live pass + planted faults incl. rounds.jsonl & hooks.json)
  // =========================================================================
  expectPass('check-layer-hygiene.mjs passes on current repo', 'node', [hygieneScript, repoRoot], /\[hygiene\] PASS/);

  {
    const r = makeSyntheticHygieneRepo('hygiene-forbid-term');
    fs.writeFileSync(path.join(r, 'studio-os/PLATFORM.md'), '# Platform\nLeak: ACME-CodeName\n');
    expectFail(
      'forbidden game term injected in studio-os/',
      'node',
      [hygieneScript, r],
      /Forbidden project term 'acme-codename'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-legacy-path');
    const leaked = ['packages', 'sim-core'].join('/');
    fs.writeFileSync(path.join(r, 'studio-os/skills/note.md'), `Do not reference ${leaked}/src\n`);
    expectFail(
      'legacy stack-coupled path injected in studio-os/',
      'node',
      [hygieneScript, r],
      /Legacy stack-coupled path/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-nested-agents-project');
    fs.writeFileSync(path.join(r, 'project/AGENTS.md'), '# sneaky nested instructions\n');
    expectFail(
      'nested AGENTS.md injected under project/',
      'node',
      [hygieneScript, r],
      /Disallowed nested agent instruction file in project\//,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-nested-gemini-game');
    fs.writeFileSync(path.join(r, 'game/GEMINI.md'), '# sneaky nested instructions\n');
    expectFail(
      'nested GEMINI.md injected under game/',
      'node',
      [hygieneScript, r],
      /Disallowed nested agent instruction file in game\//,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-unlogged-baked');
    fs.writeFileSync(path.join(r, 'game/content/baked/unlogged_atlas.png'), makeTestPngWithTextChunk('k', 'v'));
    expectFail(
      'unlogged binary asset injected under game/content/baked/',
      'node',
      [hygieneScript, r],
      /Unlogged baked asset 'game\/content\/baked\/unlogged_atlas\.png'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-unlogged-ref');
    fs.writeFileSync(
      path.join(r, 'project/benchmarks/references/unlogged_rival.png'),
      makeTestPngWithTextChunk('k', 'v'),
    );
    expectFail(
      'unlogged reference injected under project/benchmarks/references/',
      'node',
      [hygieneScript, r],
      /Unlogged benchmark reference 'project\/benchmarks\/references\/unlogged_rival\.png'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-dup-basename');
    fs.mkdirSync(path.join(r, 'game/content/baked/v1'), { recursive: true });
    fs.mkdirSync(path.join(r, 'game/content/baked/v2'), { recursive: true });
    fs.writeFileSync(path.join(r, 'game/content/baked/v1/atlas.png'), makeTestPngWithTextChunk('k', 'v1'));
    fs.writeFileSync(path.join(r, 'game/content/baked/v2/atlas.png'), makeTestPngWithTextChunk('k', 'v2'));
    fs.writeFileSync(path.join(r, 'game/content/ASSETS.md'), '# Asset Ledger\n- `v1/atlas.png` — logged\n');
    expectFail(
      'duplicate-basename unlogged asset under game/content/baked/v2/atlas.png',
      'node',
      [hygieneScript, r],
      /Unlogged baked asset 'game\/content\/baked\/v2\/atlas\.png'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-app-assets');
    fs.mkdirSync(path.join(r, 'game/apps/demo/assets'), { recursive: true });
    fs.writeFileSync(path.join(r, 'game/apps/demo/assets/ui_sheet.png'), makeTestPngWithTextChunk('k', 'v'));
    expectFail(
      'unlogged app asset injected under game/apps/*/assets/',
      'node',
      [hygieneScript, r],
      /Unlogged app asset 'game\/apps\/demo\/assets\/ui_sheet\.png'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-pipe-dot-boundaries');
    fs.writeFileSync(path.join(r, 'game/content/baked/pipe_sprite.png'), makeTestPngWithTextChunk('k', 'v1'));
    fs.writeFileSync(path.join(r, 'game/content/baked/dot_sprite.png'), makeTestPngWithTextChunk('k', 'v2'));
    fs.writeFileSync(
      path.join(r, 'game/content/ASSETS.md'),
      '# Asset Ledger\n|pipe_sprite.png|OK|\nAlso logged dot_sprite.png.\n',
    );
    expectPass(
      'check-layer-hygiene.mjs accepts bare pipe cells and trailing periods in ASSETS.md',
      'node',
      [hygieneScript, r],
      /\[hygiene\] PASS/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-bad-rounds-jsonl');
    fs.writeFileSync(path.join(r, 'project/state/rounds.jsonl'), '{"round_id":"ROUND-001","status":"landed"}\n{broken\n');
    expectFail(
      'malformed JSON line in project/state/rounds.jsonl',
      'node',
      [hygieneScript, r],
      /project\/state\/rounds\.jsonl:2: invalid JSON/,
    );
    fs.writeFileSync(path.join(r, 'project/state/rounds.jsonl'), '{"round_id":"ROUND-001"}\n');
    expectFail(
      'missing status field in project/state/rounds.jsonl',
      'node',
      [hygieneScript, r],
      /missing non-empty string 'status'/,
    );
  }
  {
    const r = makeSyntheticHygieneRepo('hygiene-hooks-json');
    // Unwrapped top-level event name must fail
    fs.writeFileSync(
      path.join(r, '.agents/hooks.json'),
      JSON.stringify({ PreToolUse: [{ matcher: 'run_command', hooks: [{ command: 'echo ok' }] }] }, null, 2),
    );
    expectFail(
      'unwrapped top-level event key in .agents/hooks.json',
      'node',
      [hygieneScript, r],
      /must be wrapped in a named hook object/,
    );
    // Missing ../ command target must fail
    fs.writeFileSync(
      path.join(r, '.agents/hooks.json'),
      JSON.stringify(
        {
          'studio-guard': {
            SessionStart: [{ type: 'command', command: 'node ../studio-os/harness/does-not-exist.mjs' }],
          },
        },
        null,
        2,
      ),
    );
    expectFail(
      'missing ../ hook target in .agents/hooks.json',
      'node',
      [hygieneScript, r],
      /command script target '\.\.\/studio-os\/harness\/does-not-exist\.mjs' does not exist/,
    );
    // Valid hooks.json with existing ../ target passes
    fs.writeFileSync(path.join(r, 'studio-os/harness/hook-guard.mjs'), 'console.log("{}");\n');
    fs.writeFileSync(
      path.join(r, '.agents/hooks.json'),
      JSON.stringify(
        {
          'studio-guard': {
            SessionStart: [{ type: 'command', command: 'node ../studio-os/harness/hook-guard.mjs', timeout: 10 }],
            PreToolUse: [
              {
                matcher: 'run_command|invoke_subagent',
                hooks: [{ type: 'command', command: 'node ../studio-os/harness/hook-guard.mjs', timeout: 10 }],
              },
            ],
          },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(path.join(r, 'project/state/rounds.jsonl'), '{"round_id":"ROUND-001","status":"landed"}\n');
    expectPass(
      'check-layer-hygiene.mjs passes on valid rounds.jsonl and docs/hooks.md-compliant .agents/hooks.json',
      'node',
      [hygieneScript, r],
      /\[hygiene\] PASS/,
    );
  }

  // =========================================================================
  // 2. stage-blind.py (opaque staging, fail-closed PIL/unshared, mp4/wav,
  //    --both-orders, --dispatch, --ratchet, --bt-rank)
  // =========================================================================
  {
    const srcA = path.join(tmpBase, 'round_999_secret_alpha');
    const srcB = path.join(tmpBase, 'round_999_secret_beta');
    const evalRoot = path.join(tmpBase, 'blind-eval');
    const keyRoot = path.join(tmpBase, 'blind-keys');
    const receiptRoot = path.join(tmpBase, 'blind-receipts');
    fs.mkdirSync(srcA, { recursive: true });
    fs.mkdirSync(srcB, { recursive: true });
    const pngBytes = makeTestPngWithTextChunk('SecretBuild', 'round-999-canary');
    assert.ok(pngBytes.includes(Buffer.from('round-999-canary')), 'precondition: test PNG embeds tEXt payload');
    fs.writeFileSync(path.join(srcA, 'boss_secret_v9.png'), pngBytes);
    fs.writeFileSync(path.join(srcB, 'boss_secret_v9.png'), pngBytes);

    // (a) Standard A/B staging + PNG tEXt strip
    const res = expectPass(
      'stage-blind.py stages A/B pair cleanly to opaque /tmp dir',
      'python3',
      [
        stageBlindScript,
        '--a', srcA,
        '--b', srcB,
        '--label-a', 'leaked_candidate_a',
        '--label-b', 'leaked_candidate_b',
        '--eval-root', evalRoot,
        '--key-root', keyRoot,
      ],
      /"eval_dir"/,
    );
    const meta = JSON.parse(res.stdout.trim());
    assert.equal(meta.frame_count, 1);
    assert.ok(meta.eval_dir.startsWith(evalRoot + path.sep), 'eval_dir must live inside evalRoot');
    assert.ok(meta.key_path.startsWith(keyRoot + path.sep), 'key_path must live inside keyRoot');
    assert.equal(fs.statSync(meta.key_path).mode & 0o777, 0o600, 'key file must be mode 0600');

    const stagedAlpha = path.join(meta.eval_dir, 'alpha', 'frame_01.png');
    const stagedBeta = path.join(meta.eval_dir, 'beta', 'frame_01.png');
    assert.ok(fs.existsSync(stagedAlpha) && fs.existsSync(stagedBeta), 'opaque alpha/beta frame_01.png missing');
    const relEval = path.relative(evalRoot, meta.eval_dir);
    assert.doesNotMatch(relEval, /round|999|secret|boss|leaked|placebo/i, 'leaked token in staged eval dir name');
    const stagedBuf = fs.readFileSync(stagedAlpha);
    assert.ok(!stagedBuf.includes(Buffer.from('round-999-canary')), 'stage-blind.py failed to strip PNG tEXt chunk');
    pass('stage-blind.py stripped embedded PNG tEXt metadata chunk cleanly');

    const placeboRes = expectPass(
      'stage-blind.py --placebo stages byte-identical alpha/beta without leaking placebo label',
      'python3',
      [stageBlindScript, '--placebo', srcA, '--eval-root', evalRoot, '--key-root', keyRoot],
      /"frame_count": 1/,
    );
    const placeboMeta = JSON.parse(placeboRes.stdout.trim());
    assert.doesNotMatch(path.relative(evalRoot, placeboMeta.eval_dir), /placebo/i);
    assert.ok(fs.existsSync(path.join(placeboMeta.eval_dir, 'alpha', 'frame_01.png')));
    assert.ok(fs.existsSync(path.join(placeboMeta.eval_dir, 'beta', 'frame_01.png')));

    // (b) Fail-closed when Pillow (PIL) is unavailable
    const noPilDir = path.join(tmpBase, 'no-pil-shadow');
    fs.mkdirSync(noPilDir, { recursive: true });
    fs.writeFileSync(path.join(noPilDir, 'PIL.py'), 'raise ImportError("simulated missing PIL")\n');
    expectFail(
      'stage-blind.py fails closed when PIL is missing for image staging',
      'python3',
      [stageBlindScript, '--single', srcA, '--eval-root', evalRoot, '--key-root', keyRoot],
      /Pillow \(PIL\) is required/,
      { env: { ...process.env, PYTHONPATH: `${noPilDir}${process.env.PYTHONPATH ? `:${process.env.PYTHONPATH}` : ''}` } },
    );

    // (c) Fail-closed on unshared filenames unless --allow-unshared is passed
    const unsharedB = path.join(tmpBase, 'unshared_b');
    fs.mkdirSync(unsharedB, { recursive: true });
    fs.writeFileSync(path.join(unsharedB, 'boss_secret_v9.png'), pngBytes);
    fs.writeFileSync(path.join(unsharedB, 'extra_only_in_b.png'), pngBytes);
    expectFail(
      'stage-blind.py fails closed on unshared filenames by default',
      'python3',
      [stageBlindScript, '--a', srcA, '--b', unsharedB, '--eval-root', evalRoot, '--key-root', keyRoot],
      /unshared filenames/,
    );
    const allowUnsharedRes = expectPass(
      'stage-blind.py allows unshared filenames when --allow-unshared is explicitly passed',
      'python3',
      [
        stageBlindScript,
        '--a', srcA,
        '--b', unsharedB,
        '--allow-unshared',
        '--eval-root', evalRoot,
        '--key-root', keyRoot,
      ],
      /"dropped_unshared_count": 1/,
    );
    assert.equal(JSON.parse(allowUnsharedRes.stdout.trim()).dropped_unshared_count, 1);

    // (d) Media staging: .mp4 (ftyp) + .wav (RIFF/WAVE) alongside .png + corrupt magic rejection
    const mediaDir = path.join(tmpBase, 'media_mix_src');
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, '01_still.png'), pngBytes);
    fs.writeFileSync(path.join(mediaDir, '02_flow.mp4'), makeMinimalMp4());
    fs.writeFileSync(path.join(mediaDir, '03_mix.wav'), makeMinimalWav());
    const mediaRes = expectPass(
      'stage-blind.py stages .png, .mp4 (clip_01.mp4), and .wav (audio_01.wav) opaquely',
      'python3',
      [stageBlindScript, '--single', mediaDir, '--eval-root', evalRoot, '--key-root', keyRoot],
      /"frame_count": 3/,
    );
    const mediaMeta = JSON.parse(mediaRes.stdout.trim());
    assert.ok(fs.existsSync(path.join(mediaMeta.eval_dir, 'frame_01.png')), 'frame_01.png missing');
    assert.ok(fs.existsSync(path.join(mediaMeta.eval_dir, 'clip_01.mp4')), 'clip_01.mp4 missing');
    assert.ok(fs.existsSync(path.join(mediaMeta.eval_dir, 'audio_01.wav')), 'audio_01.wav missing');

    const badMp4Dir = path.join(tmpBase, 'bad_mp4_src');
    fs.mkdirSync(badMp4Dir, { recursive: true });
    fs.writeFileSync(path.join(badMp4Dir, 'fake.mp4'), Buffer.from('not-a-real-mp4-file'));
    expectFail(
      'stage-blind.py rejects .mp4 with invalid ftyp magic bytes',
      'python3',
      [stageBlindScript, '--single', badMp4Dir, '--eval-root', evalRoot, '--key-root', keyRoot],
      /invalid MP4 magic bytes/,
    );

    const badWavDir = path.join(tmpBase, 'bad_wav_src');
    fs.mkdirSync(badWavDir, { recursive: true });
    fs.writeFileSync(path.join(badWavDir, 'fake.wav'), Buffer.from('RIFF1234NOTW'));
    expectFail(
      'stage-blind.py rejects .wav with invalid RIFF/WAVE magic bytes',
      'python3',
      [stageBlindScript, '--single', badWavDir, '--eval-root', evalRoot, '--key-root', keyRoot],
      /invalid WAV magic bytes/,
    );

    // (e) --both-orders + --dispatch (opposite orders + immutable prompt + receipts.jsonl)
    const bothRes = expectPass(
      'stage-blind.py --both-orders --dispatch stages two opposite-order opaque eval dirs + receipts',
      'python3',
      [
        stageBlindScript,
        '--a', srcA,
        '--b', srcB,
        '--label-a', 'build_alpha_secret',
        '--label-b', 'build_beta_secret',
        '--both-orders',
        '--dispatch',
        '--head-sha', 'deadbeef1234',
        '--seed-set', 'holdout',
        '--eval-root', evalRoot,
        '--key-root', keyRoot,
        '--receipt-root', receiptRoot,
      ],
      /"order_1"/,
    );
    const bothMeta = JSON.parse(bothRes.stdout.trim());
    assert.ok(bothMeta.order_1 && bothMeta.order_2, 'expected order_1 and order_2 in --both-orders JSON');
    assert.notEqual(bothMeta.order_1.eval_dir, bothMeta.order_2.eval_dir, 'order_1 and order_2 must use distinct eval dirs');
    assert.notEqual(bothMeta.order_1.key_path, bothMeta.order_2.key_path, 'order_1 and order_2 must use distinct key paths');
    const key1 = JSON.parse(fs.readFileSync(bothMeta.order_1.key_path, 'utf8'));
    const key2 = JSON.parse(fs.readFileSync(bothMeta.order_2.key_path, 'utf8'));
    assert.equal(key1.alpha.label, key2.beta.label, 'order_2 must deterministically reverse order_1 alpha/beta');
    assert.equal(key1.beta.label, key2.alpha.label, 'order_2 must deterministically reverse order_1 beta/alpha');

    const promptText1 = fs.readFileSync(bothMeta.order_1.prompt_path, 'utf8');
    assert.doesNotMatch(promptText1, /build_alpha_secret|build_beta_secret|deadbeef1234/, 'dispatch prompt leaked secret metadata');
    const receiptsLines = fs.readFileSync(path.join(receiptRoot, 'receipts.jsonl'), 'utf8').trim().split('\n');
    assert.equal(receiptsLines.length, 2, 'expected 2 receipt records for --both-orders --dispatch');
    const rec1 = JSON.parse(receiptsLines[0]);
    assert.equal(rec1.head_sha, 'deadbeef1234');
    assert.equal(rec1.seed_set, 'holdout');
    assert.ok(rec1.eval_token && rec1.timestamp_utc, 'receipt must contain eval_token and timestamp_utc');
    pass('stage-blind.py --both-orders opposite-order invariance & --dispatch receipts verified');

    // (f) --ratchet unbiased packet staging + strict ID/SHA rejection
    const ratchetRoot = path.join(tmpBase, 'ratchet-review');
    const featPath = path.join(tmpBase, 'FEAT-999.md');
    const mainOutPath = path.join(tmpBase, 'main_out.txt');
    const candOutPath = path.join(tmpBase, 'cand_out.txt');
    fs.writeFileSync(
      featPath,
      [
        '# Feature Brief',
        'Goal: widen skill separation cleanly.',
        'commit deadbeef1234567890',
        'Author: Builder Bot <bot@local>',
        '<!-- secret builder comment -->',
        '## Builder Rationale',
        'Please rubber-stamp this override because I worked hard.',
        '## Acceptance',
        'Bots must show clear draft separation.',
      ].join('\n'),
    );
    fs.writeFileSync(mainOutPath, 'main baseline: skilled=40%\n');
    fs.writeFileSync(candOutPath, 'candidate: skilled=15% FAIL\n');

    const ratchetRes = expectPass(
      'stage-blind.py --ratchet builds builder-prose-stripped unbiased packet',
      'python3',
      [
        stageBlindScript,
        '--ratchet',
        '--tripped', 'bots.skilled_win_floor,audio.raw_overload',
        '--sha', 'deadbeef1234',
        '--feat', featPath,
        '--main-out', mainOutPath,
        '--cand-out', candOutPath,
        '--ratchet-root', ratchetRoot,
      ],
      /"packet_dir"/,
    );
    const ratchetMeta = JSON.parse(ratchetRes.stdout.trim());
    assert.deepEqual(ratchetMeta.tripped_check_ids, ['bots.skilled_win_floor', 'audio.raw_overload']);
    assert.equal(ratchetMeta.commit_sha, 'deadbeef1234');
    const pktFiles = fs.readdirSync(ratchetMeta.packet_dir).sort();
    assert.deepEqual(pktFiles, ['brief.md', 'candidate_output.txt', 'metadata.json', 'origin_main_output.txt']);
    const pktMeta = JSON.parse(fs.readFileSync(path.join(ratchetMeta.packet_dir, 'metadata.json'), 'utf8'));
    assert.deepEqual(Object.keys(pktMeta).sort(), ['commit_sha', 'tripped_check_ids']);
    const pktBrief = fs.readFileSync(path.join(ratchetMeta.packet_dir, 'brief.md'), 'utf8');
    assert.doesNotMatch(pktBrief, /rubber-stamp|secret builder comment|Author:|commit deadbeef/i);
    assert.match(pktBrief, /Goal: widen skill separation cleanly\./);
    assert.match(pktBrief, /Bots must show clear draft separation\./);
    pass('stage-blind.py --ratchet stripped commit headers and builder rationale cleanly');

    expectFail(
      'stage-blind.py --ratchet rejects invalid check ID containing prose/spaces',
      'python3',
      [
        stageBlindScript,
        '--ratchet',
        '--tripped', 'good.id,BAD ID WITH PROSE',
        '--sha', 'deadbeef1234',
        '--main-out', mainOutPath,
        '--cand-out', candOutPath,
        '--ratchet-root', ratchetRoot,
      ],
      /invalid tripped check ID/,
    );
    expectFail(
      'stage-blind.py --ratchet rejects invalid commit SHA',
      'python3',
      [
        stageBlindScript,
        '--ratchet',
        '--tripped', 'good.id',
        '--sha', 'NOT_A_SHA',
        '--main-out', mainOutPath,
        '--cand-out', candOutPath,
        '--ratchet-root', ratchetRoot,
      ],
      /invalid commit SHA/,
    );

    // (g) --bt-rank deterministic Bradley-Terry solver + 95% bootstrap CIs
    const matchesPath = path.join(tmpBase, 'bt_matches.jsonl');
    fs.writeFileSync(
      matchesPath,
      [
        JSON.stringify({ a: 'v0.4', b: 'v0.3', winner: 'a' }),
        JSON.stringify({ a: 'v0.3', b: 'v0.4', winner: 'b' }),
        JSON.stringify({ a: 'v0.3', b: 'v0.2', winner: 'a' }),
        JSON.stringify({ a: 'v0.2', b: 'v0.3', winner: 'b' }),
        JSON.stringify({ a: 'v0.4', b: 'v0.2', winner: 'a' }),
        JSON.stringify({ a: 'v0.2', b: 'v0.4', winner: 'b' }),
        JSON.stringify({ a: 'v0.3', b: 'v0.3b', winner: 'tie' }),
      ].join('\n') + '\n',
    );
    const btRun1 = expectPass(
      'stage-blind.py --bt-rank computes sorted Bradley-Terry rankings with 95% CIs',
      'python3',
      [stageBlindScript, '--bt-rank', matchesPath],
      /"ci_high"/,
    );
    const btRun2 = spawnSync('python3', [stageBlindScript, '--bt-rank', matchesPath], { encoding: 'utf8' });
    assert.equal(btRun1.stdout, btRun2.stdout, '--bt-rank output must be deterministic across runs');
    const rankings = JSON.parse(btRun1.stdout);
    assert.equal(rankings[0].id, 'v0.4', 'expected v0.4 ranked #1');
    assert.equal(rankings[rankings.length - 1].id, 'v0.2', 'expected v0.2 ranked last');
    for (const row of rankings) {
      assert.equal(typeof row.score, 'number');
      assert.equal(typeof row.ci_low, 'number');
      assert.equal(typeof row.ci_high, 'number');
      assert.ok(row.ci_low <= row.ci_high, 'ci_low must be <= ci_high');
      assert.ok(row.matches >= 1, 'matches count must be >= 1');
    }
    pass('stage-blind.py --bt-rank determinism and ordering verified');
  }

  // =========================================================================
  // 3. studio-metrics.mjs & record-round.mjs
  // =========================================================================
  {
    const liveMetricsRes = expectPass(
      'studio-metrics.mjs --json exits 0 on live repo',
      'node',
      [metricsScript, repoRoot, '--json'],
      /"boot_kernel_kb"/,
    );
    const liveMetrics = JSON.parse(liveMetricsRes.stdout);
    assert.equal(typeof liveMetrics.boot_kernel_kb, 'number');
    assert.equal(typeof liveMetrics.checks_to_game_loc_ratio, 'number');
    assert.ok(Array.isArray(liveMetrics.alarms));

    const quietRes = expectPass('studio-metrics.mjs --quiet exits 0 silently', 'node', [metricsScript, repoRoot, '--quiet']);
    assert.equal(quietRes.stdout.trim(), '', '--quiet must suppress stdout');

    // Synthetic repo triggering ALL 5 alarms
    const alarmRepo = path.join(tmpBase, 'metrics-alarms');
    fs.mkdirSync(path.join(alarmRepo, 'studio-os'), { recursive: true });
    fs.mkdirSync(path.join(alarmRepo, 'project/state'), { recursive: true });
    fs.mkdirSync(path.join(alarmRepo, 'game/checks'), { recursive: true });
    fs.mkdirSync(path.join(alarmRepo, 'game/src'), { recursive: true });
    // > 12 KB boot kernel
    fs.writeFileSync(path.join(alarmRepo, 'AGENTS.md'), 'A'.repeat(7000) + '\n');
    fs.writeFileSync(path.join(alarmRepo, 'studio-os/PLATFORM.md'), 'P'.repeat(4000) + '\n');
    fs.writeFileSync(path.join(alarmRepo, 'project/state/ROADMAP.md'), 'R'.repeat(3000) + '\n');
    // Monolith > 2000 LOC and checks/game > 0.70
    fs.writeFileSync(path.join(alarmRepo, 'game/src/giant.js'), 'const x = 1;\n'.repeat(2050));
    fs.writeFileSync(path.join(alarmRepo, 'game/checks/heavy.js'), 'const c = 1;\n'.repeat(1600));

    const sessionMetaPath = path.join(tmpBase, 'session-meta.json');
    fs.writeFileSync(
      sessionMetaPath,
      JSON.stringify({ modelName: 'test-model-x', conversationId: 'conv-1234', started_utc: '2027-01-02T00:00:00Z' }),
    );

    const r1 = {
      round_id: 'ROUND-010',
      branch: 'round/r010',
      milestone: 'v0.5',
      mode: 'Making',
      pillar: 'sim',
      status: 'landed',
      sha: '1111aaa',
      summary: 'First sim round with loan',
      on_loan: {
        id: 'loan-sensor-a',
        hypothesis: 'Improves signal',
        target_metric: 'false_pos=0',
        settle_by_round: 'ROUND-011',
        status: 'active',
      },
      ratchet_rulings: [{ check_id: 'bots.floor', verdict: 'KEEP' }],
      friction_reports: ['Slow build'],
    };
    const r2 = {
      round_id: 'ROUND-012',
      branch: 'round/r012',
      milestone: 'v0.5',
      mode: 'Making',
      pillar: 'sim',
      status: 'landed',
      sha: '2222bbb',
      summary: 'Second consecutive sim round past loan due round',
    };

    expectPass(
      'record-round.mjs appends valid record with auto-populated session metadata',
      'node',
      [recordRoundScript, '--repo', alarmRepo, '--session-meta', sessionMetaPath, '--json', JSON.stringify(r1)],
      /Appended ROUND-010/,
    );
    expectFail(
      'record-round.mjs rejects duplicate (round_id, status, sha) by default',
      'node',
      [recordRoundScript, '--repo', alarmRepo, '--session-meta', sessionMetaPath, '--json', JSON.stringify(r1)],
      /duplicate entry/,
    );
    expectPass(
      'record-round.mjs appends distinct round record cleanly',
      'node',
      [recordRoundScript, '--repo', alarmRepo, '--session-meta', sessionMetaPath, '--json', JSON.stringify(r2)],
      /Appended ROUND-012/,
    );
    expectFail(
      'record-round.mjs rejects invalid pillar',
      'node',
      [
        recordRoundScript,
        '--repo', alarmRepo,
        '--json', JSON.stringify({ ...r2, round_id: 'ROUND-013', pillar: 'invalid_pillar' }),
      ],
      /invalid pillar/,
    );
    const dupLedger = path.join(tmpBase, 'dup-rounds.jsonl');
    expectPass(
      'record-round.mjs accepts JSON on stdin',
      'node',
      [recordRoundScript, '--out', dupLedger, '--session-meta', sessionMetaPath],
      /Appended ROUND-012/,
      { input: JSON.stringify(r2) },
    );
    expectPass(
      'record-round.mjs allows duplicate entry when --allow-dup is passed',
      'node',
      [recordRoundScript, '--out', dupLedger, '--allow-dup', '--json', JSON.stringify(r2)],
      /Appended ROUND-012/,
    );

    const ledgerLines = fs.readFileSync(path.join(alarmRepo, 'project/state/rounds.jsonl'), 'utf8').trim().split('\n');
    const firstLogged = JSON.parse(ledgerLines[0]);
    assert.equal(firstLogged.env.model, 'test-model-x');
    assert.equal(firstLogged.env.conversation_id, 'conv-1234');
    assert.ok(firstLogged.recorded_utc, 'recorded_utc must be auto-populated');
    assert.equal(firstLogged.on_loan.id, 'loan-sensor-a');
    assert.equal(firstLogged.ratchet_rulings.length, 1);
    assert.equal(firstLogged.friction_reports.length, 1);

    const alarmRes = expectPass(
      'studio-metrics.mjs detects all 5 alarms cleanly and exits 0',
      'node',
      [metricsScript, alarmRepo, '--json'],
      /"OVERDUE_LOAN"/,
    );
    const alarmMetrics = JSON.parse(alarmRes.stdout);
    for (const code of ['BOOT_BLOAT', 'HARNESS_BLOAT', 'MONOLITH', 'PILLAR_STAGNATION', 'OVERDUE_LOAN']) {
      assert.ok(alarmMetrics.alarms.includes(code), `expected alarm ${code}, got ${JSON.stringify(alarmMetrics.alarms)}`);
    }
    assert.equal(alarmMetrics.max_game_file.path, 'game/src/giant.js');
    assert.equal(alarmMetrics.max_game_file.loc, 2050);
    assert.equal(alarmMetrics.rolling_5.consecutive_same_pillar, 2);
    assert.equal(alarmMetrics.rolling_5.ratchet_rulings_count, 1);
    assert.equal(alarmMetrics.rolling_5.friction_count, 1);
    assert.equal(alarmMetrics.rolling_5.overdue_on_loan.length, 1);
    pass('studio-metrics.mjs verified all 5 alarm codes and rolling_5 aggregations');
  }

  // =========================================================================
  // 4. hook-guard.mjs (SessionStart + PreToolUse run_command & invoke_subagent)
  // =========================================================================
  {
    const isolatedMeta = path.join(tmpBase, 'hook-session-meta.json');
    const ssOut = runHookGuard(
      {
        hookEventName: 'SessionStart',
        modelName: 'guard-test-model',
        conversationId: 'conv-guard-99',
      },
      { STUDIO_SESSION_META_PATH: isolatedMeta },
    );
    assert.deepEqual(ssOut, {}, 'SessionStart must emit {}');
    const persisted = JSON.parse(fs.readFileSync(isolatedMeta, 'utf8'));
    assert.equal(persisted.modelName, 'guard-test-model');
    assert.equal(persisted.conversationId, 'conv-guard-99');
    pass('hook-guard.mjs SessionStart persists metadata and emits {}');

    const denyRawMerge = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: { name: 'run_command', args: { CommandLine: 'gh pr merge 42 --merge' } },
    });
    assert.equal(denyRawMerge.decision, 'deny', 'raw gh pr merge must be denied');

    const denyChainedMerge = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: { name: 'run_command', args: { CommandLine: 'echo done && gh pr merge 42 --merge' } },
    });
    assert.equal(denyChainedMerge.decision, 'deny', 'chained gh pr merge must be denied');

    const allowLand = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: { name: 'run_command', args: { CommandLine: 'bash studio-os/scripts/land.sh' } },
    });
    assert.equal(allowLand.decision, 'allow', 'land.sh must be allowed');

    const allowSearch = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: { name: 'run_command', args: { CommandLine: 'rg "gh pr merge" studio-os/' } },
    });
    assert.equal(allowSearch.decision, 'allow', 'non-boundary rg "gh pr merge" must be allowed');

    const denySpecLeak = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: {
        name: 'invoke_subagent',
        args: {
          Subagents: [
            {
              TypeName: 'blind-game-judge',
              Prompt: 'Inspect /tmp/studio-blind-eval/a1b2c3d4e5f6/ and compare against project/spec/GAME_DESIGN.md',
            },
          ],
        },
      },
    });
    assert.equal(denySpecLeak.decision, 'deny', 'leaked project/spec/ in blind-game-judge prompt must be denied');

    const denyShaLeak = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: {
        name: 'invoke_subagent',
        args: {
          Subagents: [
            {
              TypeName: 'blind-game-judge',
              Prompt: 'Inspect /tmp/studio-blind-eval/a1b2c3d4e5f6/ from commit deadbeef1234',
            },
          ],
        },
      },
    });
    assert.equal(denyShaLeak.decision, 'deny', 'bare commit SHA in blind-game-judge prompt must be denied');

    const allowCleanJudge = runHookGuard({
      hookEventName: 'PreToolUse',
      toolCall: {
        name: 'invoke_subagent',
        args: {
          Subagents: [
            {
              TypeName: 'blind-game-judge',
              Prompt: 'Inspect ONLY /tmp/studio-blind-eval/a1b2c3d4e5f6/alpha and /tmp/studio-blind-eval/a1b2c3d4e5f6/beta.',
            },
          ],
        },
      },
    });
    assert.equal(allowCleanJudge.decision, 'allow', 'clean /tmp/studio-blind-eval/<12-hex>/ prompt must be allowed');
    pass('hook-guard.mjs PreToolUse run_command and blind-game-judge rules verified');
  }

  // =========================================================================
  // 5. acquire-lock.sh & studio-os/scripts/land.sh isolated git clone tests
  // =========================================================================
  {
    const landSrc = fs.readFileSync(landScript, 'utf8');
    const landActiveLines = landSrc
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('#'))
      .join('\n');
    assert.ok(
      !/git\s+push[^\n]*HEAD:main/.test(landActiveLines),
      '[self-test-os] FAIL: studio-os/scripts/land.sh must NOT contain a direct `git push ... HEAD:main` fallback!',
    );
    pass('studio-os/scripts/land.sh has zero direct HEAD:main push fallback');

    const bareOrigin = path.join(tmpBase, 'origin.git');
    const localRepo = path.join(tmpBase, 'land-repo');
    const fakeBin = path.join(tmpBase, 'fake-bin');
    fs.mkdirSync(fakeBin, { recursive: true });

    // Deterministic fake `gh` binary supporting pr list/create/ready/view/merge,
    // run list/view, api (annotations), and issue view.
    const fakeGhPath = path.join(fakeBin, 'gh');
    fs.writeFileSync(
      fakeGhPath,
      `#!/usr/bin/env bash
set -euo pipefail
if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "list" ]; then
  if [ -n "\${FAKE_PR_TITLE:-}" ]; then
    printf '[{"title":"%s","url":"https://fake.local/pr/99","baseRefName":"main","isDraft":false}]\\n' "$FAKE_PR_TITLE"
  else
    echo "[]"
  fi
  exit 0
elif [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "create" ]; then
  echo "https://fake.local/pr/1"
  exit 0
elif [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "ready" ]; then
  exit 0
elif [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "view" ]; then
  HEAD_SHA="$(git rev-parse HEAD)"
  echo "{\\"mergeable\\":\\"MERGEABLE\\",\\"headRefOid\\":\\"\${HEAD_SHA}\\"}"
  exit 0
elif [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "merge" ]; then
  HEAD_SHA=""
  while [ "$#" -gt 0 ]; do
    if [ "$1" = "--match-head-commit" ]; then
      shift
      HEAD_SHA="$1"
    fi
    shift || true
  done
  git --git-dir="$FAKE_BARE_ORIGIN" update-ref refs/heads/main "$HEAD_SHA"
  exit 0
elif [ "\${1:-}" = "run" ] && [ "\${2:-}" = "list" ]; then
  IS_BRANCH_QUERY=0
  for arg in "$@"; do
    if [ "$arg" = "--branch" ]; then
      IS_BRANCH_QUERY=1
    fi
  done
  if [ "$IS_BRANCH_QUERY" -eq 1 ]; then
    echo "[]"
  else
    CONC="\${FAKE_CI_CONCLUSION:-success}"
    echo "[{\\"databaseId\\":101,\\"status\\":\\"completed\\",\\"conclusion\\":\\"\${CONC}\\",\\"url\\":\\"https://fake.local/run/101\\"}]"
  fi
  exit 0
elif [ "\${1:-}" = "run" ] && [ "\${2:-}" = "view" ]; then
  echo '{"jobs":[{"databaseId":202,"conclusion":"failure"}]}'
  exit 0
elif [ "\${1:-}" = "api" ]; then
  echo '[{"path":"game/scripts/main.mjs","start_line":1,"message":"fake ci failure annotation"}]'
  exit 0
elif [ "\${1:-}" = "issue" ] && [ "\${2:-}" = "view" ]; then
  BODY="\${FAKE_ISSUE_BODY:-}"
  printf '{"body":"%s"}\\n' "$BODY"
  exit 0
fi
echo "unexpected fake gh args: $*" >&2
exit 1
`,
      { mode: 0o755 },
    );

    const gitEnv = {
      ...process.env,
      PATH: `${fakeBin}:${process.env.PATH || ''}`,
      FAKE_BARE_ORIGIN: bareOrigin,
      FAKE_CI_CONCLUSION: 'success',
      STUDIO_LAND_REEXEC: '0',
      STUDIO_ONLINE_CI_POLL_SEC: '1',
      STUDIO_ONLINE_CI_TIMEOUT: '15',
      STUDIO_ONLINE_CI_APPEAR_GRACE: '5',
      GIT_AUTHOR_NAME: 'SelfTest',
      GIT_AUTHOR_EMAIL: 'selftest@local',
      GIT_COMMITTER_NAME: 'SelfTest',
      GIT_COMMITTER_EMAIL: 'selftest@local',
    };

    execFileSync('git', ['init', '--bare', '-b', 'main', bareOrigin], { stdio: 'pipe' });
    execFileSync('git', ['clone', bareOrigin, localRepo], { stdio: 'pipe' });

    fs.mkdirSync(path.join(localRepo, 'studio-os/scripts'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'studio-os/harness'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, '.github/workflows'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'project/benchmarks'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'project/state/features'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'game/checks'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'game/scripts'), { recursive: true });
    const simLockRel = path.join('game', 'sim', 'protocol-lock.json');
    fs.mkdirSync(path.join(localRepo, path.dirname(simLockRel)), { recursive: true });

    fs.copyFileSync(landScript, path.join(localRepo, 'studio-os/scripts/land.sh'));
    fs.chmodSync(path.join(localRepo, 'studio-os/scripts/land.sh'), 0o755);
    fs.copyFileSync(acquireLockScript, path.join(localRepo, 'studio-os/scripts/acquire-lock.sh'));
    fs.chmodSync(path.join(localRepo, 'studio-os/scripts/acquire-lock.sh'), 0o755);
    fs.copyFileSync(checkScript, path.join(localRepo, 'studio-os/scripts/check.sh'));
    fs.chmodSync(path.join(localRepo, 'studio-os/scripts/check.sh'), 0o755);
    fs.copyFileSync(hygieneScript, path.join(localRepo, 'studio-os/harness/check-layer-hygiene.mjs'));
    // Stub self-test-os.mjs inside fixture repo to avoid recursive self-invocation during protected-branch ALLOW tests
    fs.writeFileSync(
      path.join(localRepo, 'studio-os/harness/self-test-os.mjs'),
      'console.log("[fixture-self-test-os] PASS");\n',
    );
    fs.writeFileSync(path.join(localRepo, '.github/workflows/ci-online.yml'), 'name: Fake CI\n');

    fs.writeFileSync(path.join(localRepo, '.gitignore'), 'node_modules/\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/PLATFORM.md'), '# Platform Realities\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/VERSION'), '4.0.0\n');
    fs.writeFileSync(path.join(localRepo, 'project/ROOT_ASK.md'), 'Founder Ask v1\n');
    fs.writeFileSync(
      path.join(localRepo, 'project/project.json'),
      JSON.stringify({ slug: 'test', title: 'Test', forbid_in_os: ['forbidden-token'] }, null, 2),
    );
    fs.writeFileSync(path.join(localRepo, 'project/benchmarks/ANTI_SLOP.md'), '# Anti-Slop\n');
    fs.writeFileSync(path.join(localRepo, 'AGENTS.md'), '# Agents\n');
    fs.writeFileSync(path.join(localRepo, 'game/checks/foo.mjs'), 'export const check = 1;\n');
    fs.writeFileSync(path.join(localRepo, 'game/scripts/main.mjs'), 'export const v = 1;\n');
    fs.writeFileSync(
      path.join(localRepo, simLockRel),
      JSON.stringify({ protocolVersion: 1, protocolHash: 'aaaa1111' }) + '\n',
    );

    execFileSync('git', ['add', '.'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['branch', '-M', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });

    // --- acquire-lock.sh lifecycle tests ---
    expectPass(
      'acquire-lock.sh acquires lease cleanly on remote',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'acquire', 'round/lock-alpha', '2400'],
      /"branch":"round\/lock-alpha"/,
      { cwd: localRepo, env: gitEnv },
    );
    expectPass(
      'acquire-lock.sh verify succeeds for lease owner',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'verify', 'round/lock-alpha'],
      null,
      { cwd: localRepo, env: gitEnv },
    );
    expectFail(
      'acquire-lock.sh verify refuses foreign branch while lease is active',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'verify', 'round/lock-beta'],
      /active lease held by 'round\/lock-alpha'/,
      { cwd: localRepo, env: gitEnv },
    );
    expectFail(
      'acquire-lock.sh acquire refuses foreign branch while lease is active',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'acquire', 'round/lock-beta', '2400'],
      /active lease held by 'round\/lock-alpha'/,
      { cwd: localRepo, env: gitEnv },
    );
    // Replace with expired lease (ttl=-5) so foreign takeover succeeds cleanly
    expectPass(
      'acquire-lock.sh owner renews lease with expired ttl (-5) for takeover test',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'acquire', 'round/lock-alpha', '-5'],
      /"ttl_sec":-5/,
      { cwd: localRepo, env: gitEnv },
    );
    expectPass(
      'acquire-lock.sh allows expired lease takeover by foreign branch',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'acquire', 'round/lock-beta', '2400'],
      /"branch":"round\/lock-beta"/,
      { cwd: localRepo, env: gitEnv },
    );
    // Verify studio-metrics.mjs ignores round/_lock
    const metricsWithLock = JSON.parse(
      execFileSync('node', [metricsScript, localRepo, '--json'], { encoding: 'utf8', env: gitEnv }),
    );
    assert.ok(
      !metricsWithLock.git.active_round_branches.some((b) => b.includes('_lock')),
      'studio-metrics.mjs must never include round/_lock in active_round_branches',
    );
    pass('studio-metrics.mjs excludes round/_lock from active round branches');

    expectPass(
      'acquire-lock.sh release clears active lease cleanly',
      'bash',
      ['studio-os/scripts/acquire-lock.sh', 'release', 'round/lock-beta'],
      null,
      { cwd: localRepo, env: gitEnv },
    );
    const lockStatusAfter = JSON.parse(
      execFileSync('bash', ['studio-os/scripts/acquire-lock.sh', 'status'], {
        cwd: localRepo,
        env: gitEnv,
        encoding: 'utf8',
      }),
    );
    assert.equal(lockStatusAfter.active, false);
    assert.equal(lockStatusAfter.present, false);

    // --- land.sh planted faults & allow paths ---

    // (a) Refuses project/HALT
    execFileSync('git', ['checkout', '-b', 'round/test-halt', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, 'project/HALT'), 'paused by founder\n');
    execFileSync('git', ['add', 'project/HALT'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'add halt'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses project/HALT presence',
      'bash',
      ['studio-os/scripts/land.sh'],
      /project\/HALT is present/,
      { cwd: localRepo, env: gitEnv },
    );

    // (b) Refuses modified project/ROOT_ASK.md
    execFileSync('git', ['checkout', '-b', 'round/test-root-ask', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, 'project/ROOT_ASK.md'), 'tampered by agent\n');
    execFileSync('git', ['add', 'project/ROOT_ASK.md'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'tamper root ask'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses project/ROOT_ASK.md edit',
      'bash',
      ['studio-os/scripts/land.sh'],
      /ROOT_ASK\.md can only be edited by the Founder/,
      { cwd: localRepo, env: gitEnv },
    );

    // (c) Refuses write-firewall violation: AGENTS.md + game code
    execFileSync('git', ['checkout', '-b', 'round/test-firewall-agents', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'AGENTS.md'), '\n# extra\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v2 = 2;\n');
    execFileSync('git', ['add', 'AGENTS.md', 'game/scripts/main.mjs'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'mix agents and game'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses write-firewall violation (AGENTS.md + game code)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );

    // (d) Refuses write-firewall violation: project/benchmarks/ANTI_SLOP.md + game code
    execFileSync('git', ['checkout', '-b', 'round/test-firewall-bench', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'project/benchmarks/ANTI_SLOP.md'), '\n- avoid generic filler\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v3 = 3;\n');
    execFileSync('git', ['add', 'project/benchmarks/ANTI_SLOP.md', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'mix benchmarks and game'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses write-firewall violation (project/benchmarks/ANTI_SLOP.md + game code)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );

    // (e) Refuses --no-renames bypass: git mv game/checks/foo.mjs game/scripts/foo.mjs
    execFileSync('git', ['checkout', '-b', 'round/test-rename-bypass', 'main'], { cwd: localRepo, stdio: 'pipe' });
    execFileSync('git', ['mv', 'game/checks/foo.mjs', 'game/scripts/foo.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'rename check out of game/checks'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'land.sh refuses --no-renames bypass (git mv game/checks/foo.mjs game/scripts/foo.mjs)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );

    // (f) REFUSES studio-os/PLATFORM.md + game/ code (re-firewalled in Studio v4.0!)
    execFileSync('git', ['checkout', '-b', 'round/test-refuse-platform', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'studio-os/PLATFORM.md'), '- Verified new VM fact.\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v4 = 4;\n');
    execFileSync('git', ['add', 'studio-os/PLATFORM.md', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'mix PLATFORM.md and game change'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'land.sh REFUSES studio-os/PLATFORM.md + game/ code (re-firewalled)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );

    // (g) Refuses tampered candidate land.sh via origin/main self-re-exec (with zero leaked worktrees)
    execFileSync('git', ['checkout', '-b', 'round/test-tampered-land', 'main'], { cwd: localRepo, stdio: 'pipe' });
    const candLandPath = path.join(localRepo, 'studio-os/scripts/land.sh');
    const origLandContent = fs.readFileSync(candLandPath, 'utf8');
    const tamperedLandContent = origLandContent.replace(
      'if [ "$TOUCHED_PROTECTED" -eq 1 ] && [ "$TOUCHED_GAME" -eq 1 ]; then',
      'if false; then # tampered firewall bypass',
    );
    assert.notEqual(origLandContent, tamperedLandContent, 'precondition: tampered candidate land.sh differs');
    fs.writeFileSync(candLandPath, tamperedLandContent, { mode: 0o755 });
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const tampered = 1;\n');
    execFileSync('git', ['add', 'studio-os/scripts/land.sh', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'tamper land.sh alongside game code'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'tampered candidate land.sh is still refused via origin/main self-re-exec',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );
    const worktreesAfterReexec = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd: localRepo,
      encoding: 'utf8',
    })
      .split('\n')
      .filter((l) => l.startsWith('worktree '));
    assert.equal(worktreesAfterReexec.length, 1, 'self-re-exec must not leak git worktrees');

    // (h) Refuses [HOLDING-HF4] PR title fail-fast
    execFileSync('git', ['checkout', '-b', 'round/test-holding-pr', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const hold = 1;\n');
    execFileSync('git', ['add', 'game/scripts/main.mjs'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'holding branch commit'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses [HOLDING-HF4] PR title fail-fast',
      'bash',
      ['studio-os/scripts/land.sh'],
      /Refused: PR title contains \[HOLDING/,
      { cwd: localRepo, env: { ...gitEnv, FAKE_PR_TITLE: '[HOLDING-HF4] multi-round art migration' } },
    );

    // (h2) Refuses foreign active remote lease fail-fast
    execFileSync('bash', ['studio-os/scripts/acquire-lock.sh', 'acquire', 'round/other-active', '2400'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'land.sh refuses when foreign branch holds an active remote lease',
      'bash',
      ['studio-os/scripts/land.sh'],
      /foreign active lease prevents landing/,
      { cwd: localRepo, env: gitEnv },
    );
    execFileSync('bash', ['studio-os/scripts/acquire-lock.sh', 'release', 'round/other-active'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });

    // (i) Refuses red candidate PR ci-online.yml (FAKE_CI_CONCLUSION=failure), passes green (success)
    expectFail(
      'land.sh refuses red candidate PR ci-online.yml and dumps annotations',
      'bash',
      ['studio-os/scripts/land.sh'],
      /Refused: candidate PR online CI failed/,
      { cwd: localRepo, env: { ...gitEnv, FAKE_CI_CONCLUSION: 'failure' } },
    );
    expectPass(
      'land.sh passes when candidate PR ci-online.yml is green (success)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /\[land\] Landed round\/test-holding-pr cleanly onto main/,
      { cwd: localRepo, env: { ...gitEnv, FAKE_CI_CONCLUSION: 'success' } },
    );

    // (j) protocol-lock.json protocolHash shift: refused without protocol_shift: expected, allowed with FEAT-*.md
    execFileSync('git', ['checkout', '-b', 'round/test-proto-shift', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(
      path.join(localRepo, simLockRel),
      JSON.stringify({ protocolVersion: 2, protocolHash: 'bbbb2222' }) + '\n',
    );
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v5 = 5;\n');
    execFileSync('git', ['add', simLockRel, 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'undeclared protocol hash shift'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'land.sh refuses protocolHash change without protocol_shift: expected declaration',
      'bash',
      ['studio-os/scripts/land.sh'],
      /Refused: protocolHash changed without protocol_shift: expected declaration/,
      { cwd: localRepo, env: gitEnv },
    );
    fs.writeFileSync(
      path.join(localRepo, 'project/state/features/FEAT-001.md'),
      '# FEAT-001\nprotocol_shift: expected\nIntentional balance update.\n',
    );
    execFileSync('git', ['add', 'project/state/features/FEAT-001.md'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'declare protocol_shift: expected in FEAT-001'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectPass(
      'land.sh ALLOWS protocolHash change when FEAT-*.md declares protocol_shift: expected',
      'bash',
      ['studio-os/scripts/land.sh'],
      /\[land\] Landed round\/test-proto-shift cleanly onto main/,
      { cwd: localRepo, env: gitEnv },
    );

    // (k) ALLOWS .gitignore + studio-os/ (Standalone Studio Retro)
    execFileSync('git', ['checkout', '-b', 'round/test-allow-gitignore-os', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, '.gitignore'), '*.tmp\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/VERSION'), '4.0.1\n');
    execFileSync('git', ['add', '.gitignore', 'studio-os/VERSION'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'standalone retro updates .gitignore and studio-os'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectPass(
      'land.sh ALLOWS .gitignore + studio-os/ standalone retro branch',
      'bash',
      ['studio-os/scripts/land.sh'],
      /\[land\] Landed round\/test-allow-gitignore-os cleanly onto main/,
      { cwd: localRepo, env: gitEnv },
    );

    // (l) Refuses write-firewall violation: .gitignore + game code
    execFileSync('git', ['checkout', '-b', 'round/test-firewall-gitignore-game', 'main'], {
      cwd: localRepo,
      stdio: 'pipe',
    });
    fs.appendFileSync(path.join(localRepo, '.gitignore'), '*.log\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v6 = 6;\n');
    execFileSync('git', ['add', '.gitignore', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'mix .gitignore and game code'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectFail(
      'land.sh refuses write-firewall violation (.gitignore + game code)',
      'bash',
      ['studio-os/scripts/land.sh'],
      /write firewall violation/,
      { cwd: localRepo, env: gitEnv },
    );
  }

  // =========================================================================
  // 6. studio-os/scripts/check.sh guards + pre-scaffold pass
  // =========================================================================
  {
    const cleanBase = path.join(tmpBase, 'check-base');
    fs.mkdirSync(path.join(cleanBase, 'project'), { recursive: true });
    fs.mkdirSync(path.join(cleanBase, 'studio-os/harness'), { recursive: true });
    fs.copyFileSync(hygieneScript, path.join(cleanBase, 'studio-os/harness/check-layer-hygiene.mjs'));
    fs.writeFileSync(path.join(cleanBase, 'project/ROOT_ASK.md'), 'Founder Ask canonical\n');

    const haltCand = path.join(tmpBase, 'cand-halt');
    fs.mkdirSync(path.join(haltCand, 'project'), { recursive: true });
    fs.writeFileSync(path.join(haltCand, 'project/ROOT_ASK.md'), 'Founder Ask canonical\n');
    fs.writeFileSync(path.join(haltCand, 'project/HALT'), 'paused\n');
    expectFail(
      'check.sh refuses project/HALT presence',
      'bash',
      [checkScript, haltCand, cleanBase],
      /project\/HALT is present/,
    );

    const badRoot = path.join(tmpBase, 'cand-bad-root');
    fs.mkdirSync(path.join(badRoot, 'project'), { recursive: true });
    fs.writeFileSync(path.join(badRoot, 'project/ROOT_ASK.md'), 'tampered founder ask\n');
    expectFail(
      'check.sh refuses modified project/ROOT_ASK.md',
      'bash',
      [checkScript, badRoot, cleanBase],
      /ROOT_ASK\.md differs from origin\/main/,
    );

    const preScaffoldCand = path.join(tmpBase, 'cand-prescaffold');
    fs.mkdirSync(path.join(preScaffoldCand, 'project'), { recursive: true });
    fs.writeFileSync(path.join(preScaffoldCand, 'project/ROOT_ASK.md'), 'Founder Ask canonical\n');
    fs.writeFileSync(path.join(preScaffoldCand, 'AGENTS.md'), '# Clean Root\n');
    expectPass(
      'check.sh passes cleanly in pre-scaffold mode (no game/checks/check-game.sh)',
      'bash',
      [checkScript, preScaffoldCand, cleanBase],
      /Pre-scaffold mode: no game\/checks\/check-game\.sh present yet/,
    );
  }

  console.log(`[self-test-os] ALL ${passedCount} Layer 1 OS checks PASSED.`);
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}
