import {
  ARENA_KILNS,
  ARENA_PILLARS,
  ARENA_PROPS,
  BAND_STARTERS,
  COMBAT_CONSTANTS,
  ECONOMY_RULES,
  ELEMENTAL_COMBO_TABLE,
  GUARDIAN_CATALOG,
  GUARDIAN_ORDER,
  PAYLOAD_CATALOG,
  PAYLOAD_ORDER,
} from './catalog.js';
import { FNV1A_OFFSET_BASIS, detSortBy, hashString, hashToHex } from './math-det.js';

export const SIM_PROTOCOL_VERSION = 7;
export const SIM_TICK_RATE = 60;
export const SIM_FIXED_DT = 1 / SIM_TICK_RATE;
export const SIM_ARENA_HALF_WIDTH = 1100;
export const SIM_ARENA_HALF_HEIGHT = 700;
export const SIM_STARTING_GUARDIANS = 2;
export const SIM_MAX_PLAYERS = 4;

/**
 * Deterministic key-ordered canonical JSON serialization (zero Array.prototype.sort).
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    const n = value as number;
    if (!Number.isFinite(n)) return 'null';
    return String(n === 0 ? 0 : n);
  }
  if (t === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    const parts: string[] = [];
    for (let i = 0; i < value.length; i += 1) {
      parts.push(canonicalJson(value[i]));
    }
    return `[${parts.join(',')}]`;
  }
  if (t === 'object') {
    const rec = value as Record<string, unknown>;
    const keys = detSortBy(
      Object.keys(rec),
      (a, b) => (a < b ? -1 : a > b ? 1 : 0),
      (k) => k,
    );
    const entries: string[] = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i]!;
      const v = rec[k];
      if (v === undefined) continue;
      entries.push(`${JSON.stringify(k)}:${canonicalJson(v)}`);
    }
    return `{${entries.join(',')}}`;
  }
  return 'null';
}

export function computeCanonicalProtocolHash(manifest: unknown): string {
  return hashToHex(hashString(FNV1A_OFFSET_BASIS, canonicalJson(manifest)));
}

export interface MechanicalGuardianProjection {
  readonly kind: string;
  readonly tier: number;
  readonly glaze: string;
  readonly formationRole: string;
  readonly autoCooldownTicks: number;
  readonly autoRange: number;
  readonly autoDamage: number;
  readonly strikeDamage: number;
  readonly maxCracks: number;
}

export interface MechanicalPayloadProjection {
  readonly id: string;
  readonly synergyPairs: readonly string[];
}

const MECHANICAL_GUARDIAN_CATALOG: Record<string, MechanicalGuardianProjection> = {};
for (let i = 0; i < GUARDIAN_ORDER.length; i += 1) {
  const kind = GUARDIAN_ORDER[i]!;
  const g = GUARDIAN_CATALOG[kind];
  MECHANICAL_GUARDIAN_CATALOG[kind] = {
    kind: g.kind,
    tier: g.tier,
    glaze: g.glaze,
    formationRole: g.formationRole,
    autoCooldownTicks: g.autoCooldownTicks,
    autoRange: g.autoRange,
    autoDamage: g.autoDamage,
    strikeDamage: g.strikeDamage,
    maxCracks: g.maxCracks,
  };
}

const MECHANICAL_PAYLOAD_CATALOG: Record<string, MechanicalPayloadProjection> = {};
for (let i = 0; i < PAYLOAD_ORDER.length; i += 1) {
  const id = PAYLOAD_ORDER[i]!;
  const p = PAYLOAD_CATALOG[id];
  MECHANICAL_PAYLOAD_CATALOG[id] = {
    id: p.id,
    synergyPairs: p.synergyPairs,
  };
}

const MECHANICAL_ELEMENTAL_COMBOS: ReadonlyArray<{
  readonly id: string;
  readonly pair: readonly [string, string];
}> = ELEMENTAL_COMBO_TABLE.map((c) => ({
  id: c.id,
  pair: c.pair,
}));

export const SIM_PROTOCOL_MANIFEST = {
  protocolVersion: SIM_PROTOCOL_VERSION,
  tickRate: SIM_TICK_RATE,
  arena: {
    halfWidth: SIM_ARENA_HALF_WIDTH,
    halfHeight: SIM_ARENA_HALF_HEIGHT,
  },
  startingGuardians: SIM_STARTING_GUARDIANS,
  maxPlayers: SIM_MAX_PLAYERS,
  guardianOrder: GUARDIAN_ORDER,
  guardianCatalog: MECHANICAL_GUARDIAN_CATALOG,
  payloadOrder: PAYLOAD_ORDER,
  payloadCatalog: MECHANICAL_PAYLOAD_CATALOG,
  elementalCombos: MECHANICAL_ELEMENTAL_COMBOS,
  bandStarters: BAND_STARTERS,
  economyRules: ECONOMY_RULES,
  arenaKilns: ARENA_KILNS,
  arenaPillars: ARENA_PILLARS,
  arenaProps: ARENA_PROPS,
  combatConstants: COMBAT_CONSTANTS,
  math: 'det-poly-v1',
  hash: 'fnv1a-be-v2',
} as const;

/**
 * Auto-computed deterministic simulation protocol fingerprint.
 * Any edit to protocol version, tick rate, arena bounds, catalogs, economy rules,
 * or combat balance constants automatically updates this hash.
 */
export const SIM_PROTOCOL_HASH: string = computeCanonicalProtocolHash(SIM_PROTOCOL_MANIFEST);
