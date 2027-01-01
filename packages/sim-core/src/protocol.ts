import { FNV1A_OFFSET_BASIS, hashString, hashToHex } from './math-det.js';

export const SIM_PROTOCOL_VERSION = 4;
export const SIM_TICK_RATE = 60;
export const SIM_FIXED_DT = 1 / SIM_TICK_RATE;
export const SIM_ARENA_HALF_WIDTH = 520;
export const SIM_ARENA_HALF_HEIGHT = 320;
export const SIM_STARTING_GUARDIANS = 2;

const PROTOCOL_DESCRIPTOR = [
  `protocol=${SIM_PROTOCOL_VERSION}`,
  `tickRate=${SIM_TICK_RATE}`,
  `arena=${SIM_ARENA_HALF_WIDTH * 2}x${SIM_ARENA_HALF_HEIGHT * 2}`,
  `guardians=lion,crane,boar,owl,ibis,tortoise`,
  'payloads=8',
  'sideboard=3',
  'roles=swarmer,thrower,heavy,boss',
  'bands=vanguard,bastion',
  'chorus=chorus,flat_cooldown',
  'economy=kiln_tier,surge_interest',
  'shop=lock,sell',
  'device=resonant_pillars',
  'math=det-poly-v1',
  'hash=fnv1a-be-v1',
  'state=v4',
].join('|');

/**
 * Deterministic simulation protocol fingerprint shared across replays and future lockstep rooms.
 * Any incompatible rule, math, tick-rate, or schema change updates this descriptor.
 */
export const SIM_PROTOCOL_HASH: string = hashToHex(
  hashString(FNV1A_OFFSET_BASIS, PROTOCOL_DESCRIPTOR),
);
