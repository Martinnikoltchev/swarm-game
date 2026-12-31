#!/usr/bin/env node
import fs from 'node:fs';
import { createSampleReplay, runReplay } from '../src/index.ts';

const argPath = process.argv[2];
let replay;
if (argPath && fs.existsSync(argPath)) {
  replay = JSON.parse(fs.readFileSync(argPath, 'utf8'));
} else {
  const seed = Number.parseInt(process.argv[2] ?? '20261231', 10);
  const ticks = Number.parseInt(process.argv[3] ?? '420', 10);
  replay = createSampleReplay(Number.isFinite(seed) ? seed : 20261231, Number.isFinite(ticks) ? ticks : 420);
}

const result = runReplay(replay, 60);
if (replay.expected_final_hash && result.finalHash !== replay.expected_final_hash) {
  console.error(
    `[verify-replay] HASH MISMATCH: expected ${replay.expected_final_hash}, got ${result.finalHash}`,
  );
  process.exit(1);
}

console.log(JSON.stringify({ replay, result }, null, 2));
