import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

/**
 * Cross-Engine Determinism Parity Gate (Node V8 vs Playwright WebKit vs Playwright Firefox).
 *
 * Extracted from .github/workflows/ci-online.yml into a standalone protected script.
 * Loads Playwright from an isolated directory outside the workspace (`/tmp/ci-pw` by default,
 * overridable via `CI_PLAYWRIGHT_DIR`) and asserts bit-exact checkpoints, round-trip hashes,
 * protocol metadata, and finalHashes across all three JS engines.
 *
 * Usage:
 *   node game/checks/parity-cross-engine.mjs [sim_dist_dir] [web_dist_dir]
 */
const [, , simDistArg = 'game/packages/sim-core/dist', webDistArg = 'game/apps/web/dist'] =
  process.argv;

const pwDir = path.resolve(process.env.CI_PLAYWRIGHT_DIR || '/tmp/ci-pw');
const requireFromPw = createRequire(path.join(pwDir, 'package.json'));
const { webkit, firefox } = requireFromPw('playwright');

const sim = await import(pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href);
const webDist = path.resolve(webDistArg);

function buildDeterministicTrace(totalTicks) {
  const inputs = [];
  for (let t = 0; t < totalTicks; t += 1) {
    const phase = t % 120;
    const moveX = phase < 30 ? 1 : phase < 60 ? 0 : phase < 90 ? -1 : 0.70710678;
    const moveY = phase < 30 ? 0.25 : phase < 60 ? 1 : phase < 90 ? -0.5 : -0.70710678;
    const strike = t === 45 || t === 135 || t === 225 || t === 315;
    const togglePause = t === 160 || t === 165;
    inputs.push({
      players: [
        {
          moveX,
          moveY,
          strike,
          togglePause,
          restart: false,
        },
      ],
    });
  }
  return inputs;
}

function runTraceInSim(mod, seed, inputs) {
  let state = mod.createInitialState(seed);
  const checkpoints = [];
  const midTick = Math.floor(inputs.length / 2);
  let roundTripHash = null;

  for (let i = 0; i < inputs.length; i += 1) {
    state = mod.stepSim(state, inputs[i]);
    const tickNum = i + 1;
    if (tickNum === midTick) {
      const restored = mod.deserializeState(mod.serializeState(state));
      roundTripHash = mod.computeStateHash(restored);
      const directHash = mod.computeStateHash(state);
      if (roundTripHash !== directHash) {
        throw new Error(`Round-trip mismatch at tick ${tickNum}: ${roundTripHash} != ${directHash}`);
      }
      state = restored;
    }
    if (tickNum % 60 === 0) {
      checkpoints.push({ tick: tickNum, hash: mod.computeStateHash(state) });
    }
  }

  return {
    protocolVersion: mod.SIM_PROTOCOL_VERSION,
    protocolHash: mod.SIM_PROTOCOL_HASH,
    roundTripHash,
    checkpoints,
    finalHash: mod.computeStateHash(state),
  };
}

const seeds = [4242, 9001];
const inputs = buildDeterministicTrace(360);
const nodeResults = seeds.map((seed) => ({
  seed,
  result: runTraceInSim(sim, seed, inputs),
}));

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath === '/__parity__.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><meta charset="utf-8"></head><body>parity</body></html>');
    return;
  }
  const safeRel = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
  const fullPath = path.resolve(webDist, safeRel);
  if (!fullPath.startsWith(webDist + path.sep) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const parityUrl = `http://127.0.0.1:${port}/__parity__.html`;

try {
  for (const [engineName, launcher] of [
    ['WebKit (JavaScriptCore)', webkit],
    ['Firefox (SpiderMonkey)', firefox],
  ]) {
    const browser = await launcher.launch({ headless: true });
    try {
      const page = await browser.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(String(err)));
      await page.goto(parityUrl, { waitUntil: 'domcontentloaded' });

      const browserResults = await page.evaluate(
        async ({ seedsArg, inputsArg }) => {
          const mod = await import('/vendor/sim-core/index.js');
          const out = [];
          for (const seed of seedsArg) {
            let state = mod.createInitialState(seed);
            const checkpoints = [];
            const midTick = Math.floor(inputsArg.length / 2);
            let roundTripHash = null;
            for (let i = 0; i < inputsArg.length; i += 1) {
              state = mod.stepSim(state, inputsArg[i]);
              const tickNum = i + 1;
              if (tickNum === midTick) {
                const restored = mod.deserializeState(mod.serializeState(state));
                roundTripHash = mod.computeStateHash(restored);
                const directHash = mod.computeStateHash(state);
                if (roundTripHash !== directHash) {
                  throw new Error(
                    `Browser round-trip mismatch at tick ${tickNum}: ${roundTripHash} != ${directHash}`,
                  );
                }
                state = restored;
              }
              if (tickNum % 60 === 0) {
                checkpoints.push({ tick: tickNum, hash: mod.computeStateHash(state) });
              }
            }
            out.push({
              seed,
              result: {
                protocolVersion: mod.SIM_PROTOCOL_VERSION,
                protocolHash: mod.SIM_PROTOCOL_HASH,
                roundTripHash,
                checkpoints,
                finalHash: mod.computeStateHash(state),
              },
            });
          }
          return out;
        },
        { seedsArg: seeds, inputsArg: inputs },
      );

      assert.equal(pageErrors.length, 0, `${engineName} page errors: ${pageErrors.join('; ')}`);
      assert.deepStrictEqual(
        browserResults,
        nodeResults,
        `Determinism divergence between Node V8 and ${engineName}`,
      );
      const summary = browserResults
        .map((r) => `seed=${r.seed}:v${r.result.protocolVersion}/${r.result.protocolHash}:${r.result.finalHash}`)
        .join(', ');
      console.log(`[ci:parity] PASS — Node V8 == ${engineName} (${summary})`);
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}
