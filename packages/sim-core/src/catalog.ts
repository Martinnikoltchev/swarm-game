import type {
  BandId,
  EconomyMode,
  GuardianGlaze,
  GuardianKind,
  PayloadId,
} from './types.js';

export interface GuardianCatalogEntry {
  kind: GuardianKind;
  label: string;
  glaze: GuardianGlaze;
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
  pairWith: PayloadId | null;
}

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
    tag: 'Repeats previous strike',
    comboHint: 'Best in Slot 2 or later',
    color: '#dfd8ff',
    accent: '#8a7be0',
    pairWith: null,
  },
  breaker_wedge: {
    id: 'breaker_wedge',
    label: 'Break-Wedge',
    tag: 'Bonus vs Heavies & Boss',
    comboHint: 'Stronger during windup',
    color: '#e6d3b3',
    accent: '#a3814e',
    pairWith: null,
  },
  seeded_burst: {
    id: 'seeded_burst',
    label: 'Bloom-Seed',
    tag: 'Plants pop-seeds',
    comboHint: 'Later Chorus hits burst them',
    color: '#8bd454',
    accent: '#4a8522',
    pairWith: null,
  },
  tempo_spark: {
    id: 'tempo_spark',
    label: 'Quick-Kiln',
    tag: '+35% Chorus charge',
    comboHint: 'Speeds whole band line',
    color: '#fff4d6',
    accent: '#d9a452',
    pairWith: null,
  },
  twin_arc: {
    id: 'twin_arc',
    label: 'Split-Arc',
    tag: '+30% reach & arc',
    comboHint: 'Adds extra rays to Owl',
    color: '#b8f2dc',
    accent: '#2c9674',
    pairWith: null,
  },
  resin_coat: {
    id: 'resin_coat',
    label: 'Resin',
    tag: 'Slows hit enemies',
    comboHint: '+ Ember → Flash-Kiln · + Tide → Brittle',
    color: '#d99142',
    accent: '#734419',
    pairWith: 'kiln_ember',
  },
  kiln_ember: {
    id: 'kiln_ember',
    label: 'Ember',
    tag: 'Burns hit enemies',
    comboHint: '+ Resin → Flash-Kiln · + Tide → Steam',
    color: '#ff7b3b',
    accent: '#b53f10',
    pairWith: 'resin_coat',
  },
  tide_surge: {
    id: 'tide_surge',
    label: 'Tide',
    tag: 'Shoves enemies back',
    comboHint: '+ Ember → Steam · + Resin → Brittle',
    color: '#48b8d6',
    accent: '#1b6d85',
    pairWith: 'kiln_ember',
  },
};

export const ECONOMY_RULES = {
  startingGold: 6,
  pieceCost: 6,
  rollCost: 2,
  shardRerollCost: 1,
  maxActiveBandSize: 4,
  sideboardSlots: 3,
  kilnTierStipend: [3, 4, 5, 6] as readonly number[],
  surgeInterestBaseStipend: [1, 2, 3, 4] as readonly number[],
  interestPerGold: 5,
  interestCap: 4,
  kilnWarmSecByTier: [26, 40, 48, 52] as readonly number[],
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

export function getXpThresholdForLevel(level: number): number {
  if (level <= 1) return 8;
  if (level === 2) return 12;
  if (level === 3) return 16;
  if (level === 4) return 22;
  return 26 + (level - 5) * 6;
}

export function computeKilnStipend(
  economyMode: EconomyMode,
  tierIndexZeroBased: number,
  currentGold: number,
): { baseStipend: number; interestBonus: number; total: number } {
  const idx = tierIndexZeroBased < 0 ? 0 : tierIndexZeroBased > 3 ? 3 : tierIndexZeroBased;
  if (economyMode === 'surge_interest') {
    const baseStipend = ECONOMY_RULES.surgeInterestBaseStipend[idx] ?? 4;
    const rawInterest = Math.floor(currentGold / ECONOMY_RULES.interestPerGold);
    const interestBonus = rawInterest > ECONOMY_RULES.interestCap ? ECONOMY_RULES.interestCap : rawInterest;
    return { baseStipend, interestBonus, total: baseStipend + interestBonus };
  }
  const baseStipend = ECONOMY_RULES.kilnTierStipend[idx] ?? 6;
  return { baseStipend, interestBonus: 0, total: baseStipend };
}

export const ARENA_KILNS: readonly Array<{ id: number; x: number; y: number; radius: number }> = [
  { id: 1, x: -320, y: -165, radius: 34 },
  { id: 2, x: 320, y: -165, radius: 34 },
  { id: 3, x: 0, y: 210, radius: 34 },
];

export const ARENA_PILLARS: readonly Array<{ id: number; x: number; y: number; radius: number }> = [
  { id: 1, x: -170, y: 0, radius: 26 },
  { id: 2, x: 170, y: 0, radius: 26 },
];
