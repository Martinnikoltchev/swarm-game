#!/usr/bin/env node
/**
 * Standalone planted-fault self-test suite for Layer 1 Studio OS.
 * Zero external npm dependencies; runs strictly inside isolated /tmp dirs.
 *
 * Proves:
 *  1. check-layer-hygiene.mjs passes on the live repo and catches:
 *     - forbidden project term leaked into studio-os/
 *     - legacy stack-coupled game path leaked into studio-os/
 *     - nested AGENTS.md inside project/ or GEMINI.md inside game/
 *     - unlogged binary asset in game/content/baked/ or reference in project/benchmarks/references/
 *  2. stage-blind.py strips labels/metadata cleanly to an opaque /tmp eval dir + external 0600 key.
 *  3. studio-os/scripts/land.sh has zero direct HEAD:main push fallback, refuses:
 *     - project/HALT
 *     - modified project/ROOT_ASK.md
 *     - write firewall violations (AGENTS.md + game/, project/benchmarks/ + game/, --no-renames git mv bypass)
 *     and ALLOWS:
 *     - studio-os/PLATFORM.md + game/ code
 *     - co-located protocol-lock.json + game/ code
 *  4. studio-os/scripts/check.sh refuses project/HALT and modified project/ROOT_ASK.md,
 *     and passes cleanly in pre-scaffold mode when game/checks/check-game.sh is absent.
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
const landScript = path.join(osDir, 'scripts/land.sh');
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
    `[self-test-os] FAIL: '${label}' exited ${res.status} for the WRONG reason! Expected ${expectedPattern}, got:\n${combined.slice(0, 600)}`,
  );
  pass(`Caught planted fault — ${label} (exit=${res.status})`);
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

function makeSyntheticHygieneRepo(name) {
  const dst = path.join(tmpBase, name);
  fs.mkdirSync(path.join(dst, 'studio-os/skills'), { recursive: true });
  fs.mkdirSync(path.join(dst, '.agents/agents'), { recursive: true });
  fs.mkdirSync(path.join(dst, '.github/workflows'), { recursive: true });
  fs.mkdirSync(path.join(dst, 'project/benchmarks/references'), { recursive: true });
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

try {
  // =========================================================================
  // 1. check-layer-hygiene.mjs (live pass + planted faults)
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

  // =========================================================================
  // 2. stage-blind.py (opaque staging, label stripping, PNG metadata stripping)
  // =========================================================================
  {
    const srcA = path.join(tmpBase, 'round_999_secret_alpha');
    const srcB = path.join(tmpBase, 'round_999_secret_beta');
    const evalRoot = path.join(tmpBase, 'blind-eval');
    const keyRoot = path.join(tmpBase, 'blind-keys');
    fs.mkdirSync(srcA, { recursive: true });
    fs.mkdirSync(srcB, { recursive: true });
    const pngBytes = makeTestPngWithTextChunk('SecretBuild', 'round-999-canary');
    assert.ok(pngBytes.includes(Buffer.from('round-999-canary')), 'precondition: test PNG embeds tEXt payload');
    fs.writeFileSync(path.join(srcA, 'boss_secret_v9.png'), pngBytes);
    fs.writeFileSync(path.join(srcB, 'boss_secret_v9.png'), pngBytes);

    const res = expectPass(
      'stage-blind.py stages A/B pair cleanly to opaque /tmp dir',
      'python3',
      [
        stageBlindScript,
        '--a',
        srcA,
        '--b',
        srcB,
        '--label-a',
        'leaked_candidate_a',
        '--label-b',
        'leaked_candidate_b',
        '--eval-root',
        evalRoot,
        '--key-root',
        keyRoot,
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

    // Ensure no leaked strings appear in staged relative paths
    const relEval = path.relative(evalRoot, meta.eval_dir);
    assert.doesNotMatch(relEval, /round|999|secret|boss|leaked|placebo/i, 'leaked token in staged eval dir name');

    // Verify Pillow strips PNG tEXt metadata when Pillow is available
    const pilProbe = spawnSync('python3', ['-c', 'import PIL'], { stdio: 'pipe' });
    if (pilProbe.status === 0) {
      const stagedBuf = fs.readFileSync(stagedAlpha);
      assert.ok(!stagedBuf.includes(Buffer.from('round-999-canary')), 'stage-blind.py failed to strip PNG tEXt chunk');
      pass('stage-blind.py stripped embedded PNG tEXt metadata chunk cleanly');
    } else {
      pass('stage-blind.py opaque copy verified (Pillow absent in host python; pixel-copy fallback)');
    }
  }

  // =========================================================================
  // 3. studio-os/scripts/land.sh isolated git clone tests:
  //    - zero direct HEAD:main push fallback
  //    - refuses project/HALT, project/ROOT_ASK.md edit, AGENTS.md + game/,
  //      project/benchmarks/ + game/, and --no-renames git mv bypass
  //    - ALLOWS studio-os/PLATFORM.md + game/ AND protocol-lock.json + game/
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

    // Deterministic fake `gh` binary for end-to-end ALLOW tests against local bareOrigin
    const fakeGhPath = path.join(fakeBin, 'gh');
    fs.writeFileSync(
      fakeGhPath,
      `#!/usr/bin/env bash
set -euo pipefail
if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "list" ]; then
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
      GIT_AUTHOR_NAME: 'SelfTest',
      GIT_AUTHOR_EMAIL: 'selftest@local',
      GIT_COMMITTER_NAME: 'SelfTest',
      GIT_COMMITTER_EMAIL: 'selftest@local',
    };

    execFileSync('git', ['init', '--bare', '-b', 'main', bareOrigin], { stdio: 'pipe' });
    execFileSync('git', ['clone', bareOrigin, localRepo], { stdio: 'pipe' });

    fs.mkdirSync(path.join(localRepo, 'studio-os/scripts'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'studio-os/harness'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'project/benchmarks'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'game/checks'), { recursive: true });
    fs.mkdirSync(path.join(localRepo, 'game/scripts'), { recursive: true });
    const simLockRel = path.join('game', 'sim', 'protocol-lock.json');
    fs.mkdirSync(path.join(localRepo, path.dirname(simLockRel)), { recursive: true });

    fs.copyFileSync(landScript, path.join(localRepo, 'studio-os/scripts/land.sh'));
    fs.chmodSync(path.join(localRepo, 'studio-os/scripts/land.sh'), 0o755);
    fs.copyFileSync(checkScript, path.join(localRepo, 'studio-os/scripts/check.sh'));
    fs.chmodSync(path.join(localRepo, 'studio-os/scripts/check.sh'), 0o755);
    fs.copyFileSync(hygieneScript, path.join(localRepo, 'studio-os/harness/check-layer-hygiene.mjs'));
    // Stub self-test-os.mjs inside fixture repo to avoid recursive self-invocation during protected-branch ALLOW tests
    fs.writeFileSync(
      path.join(localRepo, 'studio-os/harness/self-test-os.mjs'),
      'console.log("[fixture-self-test-os] PASS");\n',
    );

    fs.writeFileSync(path.join(localRepo, '.gitignore'), 'node_modules/\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/PLATFORM.md'), '# Platform Realities\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/VERSION'), '3.0.0\n');
    fs.writeFileSync(path.join(localRepo, 'project/ROOT_ASK.md'), 'Founder Ask v1\n');
    fs.writeFileSync(
      path.join(localRepo, 'project/project.json'),
      JSON.stringify({ slug: 'test', title: 'Test', forbid_in_os: ['forbidden-token'] }, null, 2),
    );
    fs.writeFileSync(path.join(localRepo, 'project/benchmarks/ratchets.json'), '{"schema_version":2}\n');
    fs.writeFileSync(path.join(localRepo, 'AGENTS.md'), '# Agents\n');
    fs.writeFileSync(path.join(localRepo, 'game/checks/foo.mjs'), 'export const check = 1;\n');
    fs.writeFileSync(path.join(localRepo, 'game/scripts/main.mjs'), 'export const v = 1;\n');
    fs.writeFileSync(path.join(localRepo, simLockRel), '{"protocolVersion":1}\n');

    execFileSync('git', ['add', '.'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['branch', '-M', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });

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

    // (d) Refuses write-firewall violation: project/benchmarks/ + game code
    execFileSync('git', ['checkout', '-b', 'round/test-firewall-bench', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, 'project/benchmarks/ratchets.json'), '{"schema_version":3}\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v3 = 3;\n');
    execFileSync('git', ['add', 'project/benchmarks/ratchets.json', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'mix benchmarks and game'], { cwd: localRepo, env: gitEnv, stdio: 'pipe' });
    expectFail(
      'land.sh refuses write-firewall violation (project/benchmarks/ + game code)',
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

    // (f) ALLOWS studio-os/PLATFORM.md + game/ code
    execFileSync('git', ['checkout', '-b', 'round/test-allow-platform', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, 'studio-os/PLATFORM.md'), '- Verified new VM fact.\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v4 = 4;\n');
    execFileSync('git', ['add', 'studio-os/PLATFORM.md', 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'append platform fact alongside game change'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectPass(
      'land.sh ALLOWS studio-os/PLATFORM.md + game/ code',
      'bash',
      ['studio-os/scripts/land.sh'],
      /\[land\] Landed round\/test-allow-platform cleanly onto main/,
      { cwd: localRepo, env: gitEnv },
    );

    // (g) ALLOWS co-located protocol-lock.json + game/ code
    execFileSync('git', ['checkout', '-b', 'round/test-allow-lock', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.writeFileSync(path.join(localRepo, simLockRel), '{"protocolVersion":2}\n');
    fs.appendFileSync(path.join(localRepo, 'game/scripts/main.mjs'), '\nexport const v5 = 5;\n');
    execFileSync('git', ['add', simLockRel, 'game/scripts/main.mjs'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    execFileSync('git', ['commit', '-m', 'atomic balance + protocol-lock update'], {
      cwd: localRepo,
      env: gitEnv,
      stdio: 'pipe',
    });
    expectPass(
      'land.sh ALLOWS co-located protocol-lock.json + game/ code',
      'bash',
      ['studio-os/scripts/land.sh'],
      /\[land\] Landed round\/test-allow-lock cleanly onto main/,
      { cwd: localRepo, env: gitEnv },
    );

    // (h) ALLOWS .gitignore + studio-os/ (Standalone Studio Retro)
    execFileSync('git', ['checkout', '-b', 'round/test-allow-gitignore-os', 'main'], { cwd: localRepo, stdio: 'pipe' });
    fs.appendFileSync(path.join(localRepo, '.gitignore'), '*.tmp\n');
    fs.writeFileSync(path.join(localRepo, 'studio-os/VERSION'), '3.0.1\n');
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

    // (i) Refuses write-firewall violation: .gitignore + game code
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
  // 4. studio-os/scripts/check.sh guards + pre-scaffold pass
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
