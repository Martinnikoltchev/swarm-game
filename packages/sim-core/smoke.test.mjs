import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Minimal deterministic Mulberry32 PRNG smoke probe for v0.0 studio boot.
 * Replaced/expanded by full packages/sim-core + math-det in v0.1.
 */
function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runSmokeSim(seed, ticks) {
  const rng = createSeededRng(seed);
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < ticks; i += 1) {
    const val = Math.floor(rng() * 1000000);
    hash ^= val;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

test('deterministic smoke simulation produces bit-exact replay hashes', () => {
  const hashA = runSmokeSim(20261231, 1000);
  const hashB = runSmokeSim(20261231, 1000);
  const hashDiff = runSmokeSim(20261232, 1000);
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashDiff);
});
