import {
  createRng,
  detClamp,
  detFloor,
  detMax,
  hashToHex,
  nextRngUint32,
  normalizeSeed,
} from './math-det.js';
import type { SaveEnvelope, SaveSettings, SaveStats } from './types.js';

export const SAVE_VERSION = 1;

const DEFAULT_UNLOCKS: readonly string[] = ['band:vanguard', 'band:bastion'];

function createDeterministicProfileId(seedInput: number): string {
  const rng = createRng(normalizeSeed(seedInput) ^ 0x51a7c3d1);
  const a = hashToHex(nextRngUint32(rng));
  const b = hashToHex(nextRngUint32(rng));
  return `profile-${a}${b}`;
}

export function createDefaultSave(seed = 20270101): SaveEnvelope {
  return {
    save_version: SAVE_VERSION,
    local_profile_id: createDeterministicProfileId(seed),
    metaCurrency: 0,
    unlocks: [...DEFAULT_UNLOCKS],
    highestTier: 0,
    stats: {
      runsPlayed: 0,
      runsWon: 0,
      totalDefeated: 0,
      totalHeavyInterrupts: 0,
      totalGildFused: 0,
      bestSurvivalSec: 0,
      highestLevel: 1,
    },
    settings: {
      muted: false,
      masterVolume: 0.75,
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function safeNonNegInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const floored = detFloor(value);
  return floored < 0 ? 0 : floored;
}

function safeNonNegFloat(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return value === 0 ? 0 : value;
}

function sanitizeUnlocks(raw: unknown, fallback: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [...fallback];
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item = raw[i];
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/**
 * Validates and migrates any older, partial, or loosely-shaped local save object
 * into a canonical v1 SaveEnvelope without ever throwing or silently dropping valid fields.
 */
export function migrateSave(raw: unknown, fallbackSeed = 20270101): SaveEnvelope {
  const defaults = createDefaultSave(fallbackSeed);
  const rec = asRecord(raw);
  if (!rec) return defaults;

  const rawProfile =
    typeof rec['local_profile_id'] === 'string' && rec['local_profile_id'].trim().length > 0
      ? rec['local_profile_id'].trim()
      : typeof rec['profileId'] === 'string' && rec['profileId'].trim().length > 0
        ? rec['profileId'].trim()
        : defaults.local_profile_id;

  const rawCurrency =
    rec['metaCurrency'] !== undefined ? rec['metaCurrency'] : rec['currency'];
  const metaCurrency = safeNonNegInt(rawCurrency, defaults.metaCurrency);

  const highestTier = safeNonNegInt(
    rec['highestTier'] !== undefined ? rec['highestTier'] : rec['bestTier'],
    defaults.highestTier,
  );

  const unlocks = sanitizeUnlocks(rec['unlocks'], defaults.unlocks);

  const rawStats = asRecord(rec['stats']);
  const stats: SaveStats = {
    runsPlayed: safeNonNegInt(rawStats?.['runsPlayed'], defaults.stats.runsPlayed),
    runsWon: safeNonNegInt(rawStats?.['runsWon'], defaults.stats.runsWon),
    totalDefeated: safeNonNegInt(rawStats?.['totalDefeated'], defaults.stats.totalDefeated),
    totalHeavyInterrupts: safeNonNegInt(
      rawStats?.['totalHeavyInterrupts'],
      defaults.stats.totalHeavyInterrupts,
    ),
    totalGildFused: safeNonNegInt(rawStats?.['totalGildFused'], defaults.stats.totalGildFused),
    bestSurvivalSec: safeNonNegFloat(rawStats?.['bestSurvivalSec'], defaults.stats.bestSurvivalSec),
    highestLevel: detMax(1, safeNonNegInt(rawStats?.['highestLevel'], defaults.stats.highestLevel)),
  };

  const rawSettings = asRecord(rec['settings']);
  const mutedSource =
    rawSettings && typeof rawSettings['muted'] === 'boolean'
      ? rawSettings['muted']
      : typeof rec['muted'] === 'boolean'
        ? rec['muted']
        : defaults.settings.muted;

  const volCandidate =
    rawSettings && typeof rawSettings['masterVolume'] === 'number'
      ? rawSettings['masterVolume']
      : typeof rec['masterVolume'] === 'number'
        ? rec['masterVolume']
        : typeof rec['volume'] === 'number'
          ? rec['volume']
          : defaults.settings.masterVolume;

  const masterVolume = Number.isFinite(volCandidate)
    ? detClamp(volCandidate, 0, 1)
    : defaults.settings.masterVolume;

  const settings: SaveSettings = {
    muted: mutedSource,
    masterVolume: masterVolume === 0 ? 0 : masterVolume,
  };

  return {
    save_version: SAVE_VERSION,
    local_profile_id: rawProfile,
    metaCurrency,
    unlocks,
    highestTier,
    stats,
    settings,
  };
}

export function exportSaveJson(save: SaveEnvelope): string {
  return JSON.stringify(migrateSave(save));
}

export function importSaveJson(json: string, fallbackSeed = 20270101): SaveEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err) {
    throw new Error(`Invalid save JSON: ${(err as Error).message}`);
  }
  return migrateSave(parsed, fallbackSeed);
}

export function tryImportSaveJson(
  json: string,
  fallbackSeed = 20270101,
): { ok: boolean; save: SaveEnvelope; error?: string } {
  try {
    const parsed: unknown = JSON.parse(json);
    return { ok: true, save: migrateSave(parsed, fallbackSeed) };
  } catch (err) {
    return {
      ok: false,
      save: createDefaultSave(fallbackSeed),
      error: `Invalid save JSON: ${(err as Error).message}`,
    };
  }
}
