import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Independent Replay Vault & Robustness Gate (protected path).
 * Executes unseen holdout replays, enforces strict protocol/checkpoint/finalHash rules,
 * deep-freezes state across every step to catch mutation leaks, verifies lossless
 * serializeState/deserializeState round-trips, and fuzzes NaN/Infinity/-0/bad inputs.
 */
const [, , simDistArg, vaultArg] = process.argv;
if (!simDistArg || !vaultArg) {
  console.error('Usage: node verify-replay-vault.mjs <trusted_sim_dist_dir> <vault_json_path>');
  process.exit(2);
}

const simEntry = pathToFileURL(path.join(path.resolve(simDistArg), 'index.js')).href;
const sim = await import(simEntry);
const vault = JSON.parse(fs.readFileSync(path.resolve(vaultArg), 'utf8'));

function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
      deepFreeze(obj[key]);
    }
  }
  return obj;
}

if (vault.protocolHash !== sim.SIM_PROTOCOL_HASH) {
  console.error(
    `[verify:vault] Protocol hash changed! Vault expects ${vault.protocolHash}, candidate reports ${sim.SIM_PROTOCOL_HASH}. ` +
    'Only Product Lead may update holdout vaults after intentional protocol changes.',
  );
  process.exit(1);
}

if (vault.vaultVersion !== undefined && vault.vaultVersion !== sim.SIM_PROTOCOL_VERSION) {
  console.error(
    `[verify:vault] Protocol version/hash binding mismatch! Vault expects v${vault.vaultVersion}, candidate reports v${sim.SIM_PROTOCOL_VERSION}.`,
  );
  process.exit(1);
}

if (!Array.isArray(vault.replays) || vault.replays.length === 0) {
  console.error('[verify:vault] Holdout vault contains zero replays.');
  process.exit(1);
}

for (const entry of vault.replays) {
  const { name, replay } = entry;
  if (!replay || typeof replay !== 'object') {
    throw new Error(`[verify:vault] Invalid replay fixture '${name}'.`);
  }
  if (typeof replay.finalHash !== 'string' || replay.finalHash.length === 0) {
    throw new Error(`[verify:vault] Fixture '${name}' is missing required finalHash.`);
  }
  if (!Array.isArray(replay.checkpoints) || replay.checkpoints.length === 0) {
    throw new Error(`[verify:vault] Fixture '${name}' is missing required checkpoints.`);
  }

  // 1. Run via candidate runReplay
  const res = sim.runReplay(replay);
  assert.equal(res.ok, true, `[${name}] runReplay failed: ${res.error}`);
  assert.equal(res.finalHash, replay.finalHash, `[${name}] finalHash mismatch`);
  assert.equal(res.checkpointMismatches.length, 0, `[${name}] checkpoint mismatches present`);

  // 2. Deep-freeze step-by-step check + mid-run serializeState/deserializeState round-trip
  let state = deepFreeze(
    replay.options !== undefined
      ? sim.createInitialState(replay.seed, replay.options)
      : sim.createInitialState(replay.seed),
  );
  const midTick = Math.max(1, Math.floor(replay.inputs.length / 2));
  let restored = null;

  for (let i = 0; i < replay.inputs.length; i += 1) {
    const frame = replay.inputs[i];
    state = deepFreeze(sim.stepSim(state, frame));
    if (i + 1 === midTick) {
      const json = sim.serializeState(state);
      restored = deepFreeze(sim.deserializeState(json));
      assert.equal(
        sim.computeStateHash(restored),
        sim.computeStateHash(state),
        `[${name}] round-trip hash mismatch at tick ${midTick}`,
      );
    } else if (restored !== null) {
      restored = deepFreeze(sim.stepSim(restored, frame));
      assert.equal(
        sim.computeStateHash(restored),
        sim.computeStateHash(state),
        `[${name}] post-deserialize drift at tick ${i + 1}`,
      );
    }
  }
  assert.equal(sim.computeStateHash(state), replay.finalHash, `[${name}] deep-frozen hash mismatch`);

  // 3. Negative checks: tampered protocolHash, checkpoint, and finalHash must be rejected
  assert.equal(sim.runReplay({ ...replay, protocolHash: '00000000' }).ok, false, `[${name}] accepted wrong protocolHash`);
  assert.equal(
    sim.runReplay({
      ...replay,
      checkpoints: replay.checkpoints.map((cp, idx) => (idx === 0 ? { ...cp, stateHash: 'deadbeef' } : cp)),
    }).ok,
    false,
    `[${name}] accepted tampered checkpoint`,
  );
  assert.equal(sim.runReplay({ ...replay, finalHash: 'badc0ffe' }).ok, false, `[${name}] accepted tampered finalHash`);
  console.log(`[verify:vault] OK — ${name} (${replay.inputs.length} ticks, hash=${replay.finalHash})`);
}

// 4. Fuzz edge inputs: NaN, Infinity, -0, malformed frames, invalid seeds
const fuzzFrames = [
  { players: [{ moveX: NaN, moveY: Infinity, strike: true, togglePause: false, restart: false }] },
  { players: [{ moveX: -Infinity, moveY: -0, strike: false, togglePause: false, restart: false }] },
  { players: [] },
  undefined,
];
let fuzzState = deepFreeze(sim.createInitialState(NaN));
for (const frame of fuzzFrames) {
  fuzzState = deepFreeze(sim.stepSim(fuzzState, frame));
  const h = sim.computeStateHash(fuzzState);
  assert.match(h, /^[0-9a-f]{8}$/, 'Expected 8-char hex hash after fuzz frame');
}

// 5. Fuzz deserializeState rejections (malformed JSON, NaN/string fields, protocol mismatch)
const validJson = sim.serializeState(fuzzState);
assert.throws(() => sim.deserializeState('{bad-json'));
const badProto = JSON.parse(validJson);
badProto.protocolHash = 'ffffffff';
assert.throws(() => sim.deserializeState(JSON.stringify(badProto)));
const badTick = JSON.parse(validJson);
badTick.tick = null;
assert.throws(() => sim.deserializeState(JSON.stringify(badTick)));
const badHero = JSON.parse(validJson);
badHero.hero.x = 'not-a-number';
assert.throws(() => sim.deserializeState(JSON.stringify(badHero)));

console.log(`[verify:vault] All ${vault.replays.length} holdout replays + deep-freeze + fuzz checks PASSED.`);
