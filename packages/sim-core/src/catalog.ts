import { detFloor } from './math-det.js';
import type {
  BandId,
  EconomyMode,
  ElementalComboKind,
  GuardianFormationRole,
  GuardianGlaze,
  GuardianKind,
  PayloadId,
} from './types.js';

export interface GuardianCatalogEntry {
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
  formationRole: GuardianFormationRole;
  color: string;
  shade: string;
  highlight: string;
  autoCooldownTicks: number;
  autoRange: number;
  autoDamage: number;
  strikeDamage: number;
  maxCracks: number;
  roleTag: string;
  weaknessTag: string;
  gildTitle: string;
}

export const GUARDIAN_ORDER: readonly GuardianKind[] = [
  'lion',
  'crane',
  'boar',
  'owl',
  'ibis',
  'tortoise',
];

export const GUARDIAN_CATALOG: Record<GuardianKind, GuardianCatalogEntry> = {
  lion: {
    kind: 'lion',
    label: 'Lion',
    glaze: 'cobalt',
    formationRole: 'vanguard',
    color: '#2265ad',
    shade: '#164376',
    highlight: '#68b0f2',
    autoCooldownTicks: 46,
    autoRange: 155,
    autoDamage: 1,
    strikeDamage: 4,
    maxCracks: 4,
    roleTag: 'WIDE CLEAVE',
    weaknessTag: 'SHORT VS RANGED',
    gildTitle: 'TWIN WHIRLWIND',
  },
  crane: {
    kind: 'crane',
    label: 'Crane',
    glaze: 'celadon',
    formationRole: 'flanker',
    color: '#2f9b84',
    shade: '#1c6b5b',
    highlight: '#72dbc4',
    autoCooldownTicks: 42,
    autoRange: 225,
    autoDamage: 1,
    strikeDamage: 4,
    maxCracks: 4,
    roleTag: 'PIERCE LANCE',
    weaknessTag: 'THIN FLANK',
    gildTitle: 'TRI-LANCE FAN',
  },
  boar: {
    kind: 'boar',
    label: 'Boar',
    glaze: 'ochre',
    formationRole: 'vanguard',
    color: '#b45c1c',
    shade: '#7c3d11',
    highlight: '#e3904c',
    autoCooldownTicks: 54,
    autoRange: 145,
    autoDamage: 2,
    strikeDamage: 5,
    maxCracks: 4,
    roleTag: 'HEAVY RAM',
    weaknessTag: 'SLOW CADENCE',
    gildTitle: 'SEISMIC DOUBLE',
  },
  owl: {
    kind: 'owl',
    label: 'Owl',
    glaze: 'plum',
    formationRole: 'flanker',
    color: '#793b7b',
    shade: '#502452',
    highlight: '#c483c6',
    autoCooldownTicks: 48,
    autoRange: 230,
    autoDamage: 1,
    strikeDamage: 2,
    maxCracks: 4,
    roleTag: 'SPREAD VOLLEY',
    weaknessTag: 'LOW SINGLE BREAK',
    gildTitle: 'SEVEN-RAY FAN',
  },
  ibis: {
    kind: 'ibis',
    label: 'Ibis',
    glaze: 'indigo',
    formationRole: 'flanker',
    color: '#474ea8',
    shade: '#2c3170',
    highlight: '#969df0',
    autoCooldownTicks: 50,
    autoRange: 215,
    autoDamage: 1,
    strikeDamage: 3,
    maxCracks: 4,
    roleTag: 'BOOMERANG',
    weaknessTag: 'RETURN DELAY',
    gildTitle: 'TWIN CROSS-ARC',
  },
  tortoise: {
    kind: 'tortoise',
    label: 'Tortoise',
    glaze: 'jade',
    formationRole: 'support',
    color: '#3b8c4e',
    shade: '#235930',
    highlight: '#87d49a',
    autoCooldownTicks: 58,
    autoRange: 120,
    autoDamage: 1,
    strikeDamage: 3,
    maxCracks: 5,
    roleTag: 'SHELL PULSE',
    weaknessTag: 'SHORT REACH',
    gildTitle: 'RESONANT DOME',
  },
};

export const BAND_STARTERS: Record<BandId, readonly [GuardianKind, GuardianKind]> = {
  vanguard: ['lion', 'crane'],
  bastion: ['boar', 'owl'],
};

export interface PayloadCatalogEntry {
  id: PayloadId;
  label: string;
  tag: string;
  comboHint: string;
  color: string;
  accent: string;
  synergyPairs: readonly PayloadId[];
}

export interface ElementalComboSpec {
  id: ElementalComboKind;
  label: string;
  pair: readonly [PayloadId, PayloadId];
  effectTag: string;
}

export const ELEMENTAL_COMBO_TABLE: readonly ElementalComboSpec[] = [
  {
    id: 'flash_kiln',
    label: 'Flash-Kiln',
    pair: ['resin_coat', 'kiln_ember'],
    effectTag: 'Explosive radial kiln detonation',
  },
  {
    id: 'steam',
    label: 'Steam',
    pair: ['kiln_ember', 'tide_surge'],
    effectTag: 'Scalding steam burst damage',
  },
  {
    id: 'brittle',
    label: 'Brittle',
    pair: ['resin_coat', 'tide_surge'],
    effectTag: 'Shatter-primed (+bonus on next Chorus hit)',
  },
];

export const PAYLOAD_ORDER: readonly PayloadId[] = [
  'crescendo_echo',
  'breaker_wedge',
  'seeded_burst',
  'tempo_spark',
  'twin_arc',
  'resin_coat',
  'kiln_ember',
  'tide_surge',
];

export const PAYLOAD_CATALOG: Record<PayloadId, PayloadCatalogEntry> = {
  crescendo_echo: {
    id: 'crescendo_echo',
    label: 'Echo',
    tag: 'Repeats strike pulse',
    comboHint: 'Repeats prior guardian shape or echoes Hero pulse (stacks)',
    color: '#dfd8ff',
    accent: '#8a7be0',
    synergyPairs: [],
  },
  breaker_wedge: {
    id: 'breaker_wedge',
    label: 'Break-Wedge',
    tag: 'Bonus vs Heavies & Boss',
    comboHint: 'Extra break damage during windup & stagger (stacks)',
    color: '#e6d3b3',
    accent: '#a3814e',
    synergyPairs: [],
  },
  seeded_burst: {
    id: 'seeded_burst',
    label: 'Bloom-Seed',
    tag: 'Plants pop-seeds',
    comboHint: 'Later Chorus hits detonate planted seeds (stacks)',
    color: '#8bd454',
    accent: '#4a8522',
    synergyPairs: [],
  },
  tempo_spark: {
    id: 'tempo_spark',
    label: 'Quick-Kiln',
    tag: '+35% Chorus charge',
    comboHint: 'Speeds Chorus light on Hero or any Guardian (stacks)',
    color: '#fff4d6',
    accent: '#d9a452',
    synergyPairs: [],
  },
  twin_arc: {
    id: 'twin_arc',
    label: 'Split-Arc',
    tag: '+30% reach & arc',
    comboHint: 'Widens strikes & adds twin shockwaves/extra rays (stacks)',
    color: '#b8f2dc',
    accent: '#2c9674',
    synergyPairs: [],
  },
  resin_coat: {
    id: 'resin_coat',
    label: 'Resin',
    tag: 'Slows hit enemies',
    comboHint: '+ Ember → Flash-Kiln · + Tide → Brittle',
    color: '#d99142',
    accent: '#734419',
    synergyPairs: ['kiln_ember', 'tide_surge'],
  },
  kiln_ember: {
    id: 'kiln_ember',
    label: 'Ember',
    tag: 'Burns hit enemies',
    comboHint: '+ Resin → Flash-Kiln · + Tide → Steam',
    color: '#ff7b3b',
    accent: '#b53f10',
    synergyPairs: ['resin_coat', 'tide_surge'],
  },
  tide_surge: {
    id: 'tide_surge',
    label: 'Tide',
    tag: 'Shoves enemies back',
    comboHint: '+ Ember → Steam · + Resin → Brittle',
    color: '#48b8d6',
    accent: '#1b6d85',
    synergyPairs: ['kiln_ember', 'resin_coat'],
  },
};

export const ECONOMY_RULES = {
  startingGold: 6,
  pieceCost: 6,
  bundleCost: 10, // Tier 2+ 2-piece Forged Bundle (saves 2g + saves rolls)
  rollCost: 2,
  highTierRollCost: 1, // Tier 3+ discounted rerolls
  shardRerollCost: 1,
  maxActiveBandSize: 4,
  sideboardSlots: 3,
  kilnTierStipend: [3, 4, 5, 6] as readonly number[],
  surgeInterestBaseStipend: [1, 2, 3, 4] as readonly number[],
  interestPerGold: 5,
  interestCap: 4,
  kilnWarmSecByTier: [26, 40, 48, 52] as readonly number[],
  tier2BundleChance: 0.35,
  tier3BundleChance: 0.55,
  crisisHeatGuardianShatter: 0.14,
  crisisHeatHeroCrack: 0.18,
  crisisHeatCapPerTier: 0.42,
  defaultBossPreHeatSec: 115,
  defaultBossArrivalSec: 135,
  xpSwarmer: 1,
  xpThrower: 2,
  xpHeavy: 5,
  xpBossBreak: 8,
  goldSwarmerChance: 0.24,
  goldSwarmer: 1,
  goldThrower: 1,
  goldHeavy: 3,
  goldBossBreak: 5,
} as const;

export const COMBAT_CONSTANTS = {
  heroRadius: 18,
  heroMaxSpeed: 258,
  heroAccel: 2150,
  heroDrag: 1600,
  heroStrikeCooldownTicks: 16,
  heroStrikeRadius: 92,
  heroFullChorusRadiusMult: 1.24,
  heroMaxCracks: 4,
  heroInvulnTicks: 52,
  heroPickupRadius: 56,
  heroCollectRadius: 24,
  guardianRadius: 16,
  guardianInvulnTicks: 42,
  guardianReformTicks: 660,
  guardianOrbitRadPerSec: 0.24,
  guardianVanguardMinRadius: 75,
  guardianVanguardMaxRadius: 115,
  guardianFlankerMinRadius: 95,
  guardianFlankerMaxRadius: 135,
  guardianSupportMinRadius: 85,
  guardianSupportMaxRadius: 122,
  guardianMutualSepRadius: 54,
  chorusChargeBasePerSec: 0.69,
  flatCooldownMaxTicks: 117,
  swarmerRadius: 12,
  throwerRadius: 15,
  heavyRadius: 25,
  bossRadius: 40,
  hazardMaxAgeTicks: 72,
  hazardRadius: 64,
  bossHazardRadius: 86,
  heavyWindupTicks: 144,
  heavyAimLockFraction: 0.72,
  heavyRecoverTicks: 78,
  heavyStaggerTicks: 108,
  heavyInterruptRange: 290,
  heavySlamRange: 175,
  heavySlamHalfArc: 0.72,
  bossWindupTicks: 132,
  bossRecoverTicks: 72,
  bossSlamRange: 195,
  bossSlamHalfArc: 0.85,
  bossMaxHp: 110,
  kilnDwellTicks: 27,
  kilnInteractRadius: 64,
  pillarTriggerRange: 140,
  pillarEchoRadius: 155,
  pillarCooldownTicks: 150,
  maxDropsBeforeFold: 64,
  spatialGridCellSize: 64,
} as const;

export function getXpThresholdForLevel(level: number): number {
  if (level <= 1) return 8;
  if (level === 2) return 12;
  if (level === 3) return 16;
  if (level === 4) return 22;
  return 26 + (level - 5) * 6;
}

export function getKilnRollCost(kilnTier: number): number {
  return kilnTier >= 3 ? ECONOMY_RULES.highTierRollCost : ECONOMY_RULES.rollCost;
}

export function computeKilnStipend(
  economyMode: EconomyMode,
  tierIndexZeroBased: number,
  currentGold: number,
): { baseStipend: number; interestBonus: number; total: number } {
  const idx = tierIndexZeroBased < 0 ? 0 : tierIndexZeroBased > 3 ? 3 : tierIndexZeroBased;
  if (economyMode === 'surge_interest') {
    const baseStipend = ECONOMY_RULES.surgeInterestBaseStipend[idx] ?? 4;
    const rawInterest = detFloor(currentGold / ECONOMY_RULES.interestPerGold);
    const clampedInterest = rawInterest < 0 ? 0 : rawInterest;
    const interestBonus =
      clampedInterest > ECONOMY_RULES.interestCap ? ECONOMY_RULES.interestCap : clampedInterest;
    return { baseStipend, interestBonus, total: baseStipend + interestBonus };
  }
  const baseStipend = ECONOMY_RULES.kilnTierStipend[idx] ?? 6;
  return { baseStipend, interestBonus: 0, total: baseStipend };
}

export const ARENA_KILNS: ReadonlyArray<{
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}> = [
  { id: 1, x: -320, y: -165, radius: 34 },
  { id: 2, x: 320, y: -165, radius: 34 },
  { id: 3, x: 0, y: 210, radius: 34 },
];

export const ARENA_PILLARS: ReadonlyArray<{
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}> = [
  { id: 1, x: -170, y: 0, radius: 26 },
  { id: 2, x: 170, y: 0, radius: 26 },
];
