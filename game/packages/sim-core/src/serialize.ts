import { GUARDIAN_ORDER, PAYLOAD_ORDER } from './catalog.js';
import { SIM_MAX_PLAYERS, SIM_PROTOCOL_HASH } from './protocol.js';
import type {
  BandId,
  DropKind,
  DropState,
  ElementalComboKind,
  EnemyIntent,
  EnemyRole,
  EnemyState,
  GuardianAttackShape,
  GuardianGlaze,
  GuardianKind,
  GuardianState,
  HazardRingState,
  KilnActionKind,
  KilnOfferCard,
  KilnState,
  LossCause,
  PayloadId,
  PendingKilnState,
  PendingLevelUpState,
  PillarState,
  PlayerState,
  SideboardSlot,
  SimEvent,
  SimPhase,
  SimState,
} from './types.js';

const VALID_PHASES = new Set<SimPhase>([
  'title',
  'playing',
  'level_up',
  'kiln',
  'paused',
  'lost',
  'victory',
]);
const VALID_KINDS = new Set<GuardianKind>(GUARDIAN_ORDER);
const VALID_GLAZES = new Set<GuardianGlaze>([
  'cobalt',
  'celadon',
  'ochre',
  'plum',
  'indigo',
  'jade',
  'slate',
  'cerulean',
  'teal',
  'sage',
  'sapphire',
  'violet',
]);
const VALID_SHAPES = new Set<GuardianAttackShape>([
  'cleave',
  'lance',
  'ram',
  'volley',
  'boomerang',
  'pulse',
]);
const VALID_PAYLOADS = new Set<PayloadId>(PAYLOAD_ORDER);
const VALID_COMBOS = new Set<ElementalComboKind>(['flash_kiln', 'steam', 'brittle']);
const VALID_ROLES = new Set<EnemyRole>(['swarmer', 'thrower', 'heavy', 'boss']);
const VALID_INTENTS = new Set<EnemyIntent>(['move', 'windup', 'recover', 'stagger']);
const VALID_LOSS = new Set<LossCause>(['swarmer', 'thrower', 'heavy', 'boss']);
const VALID_DROPS = new Set<DropKind>(['xp', 'gold', 'shard']);
const VALID_KILN_ACTIONS = new Set<KilnActionKind>([
  'buy',
  'roll',
  'lock',
  'unlock',
  'sell',
  'swap',
  'shard_reroll',
  'close',
]);

function assertFiniteNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid serialized state: expected finite number for ${label}`);
  }
  return value === 0 ? 0 : value;
}

function assertInteger(value: unknown, label: string): number {
  const num = assertFiniteNumber(value, label);
  if (!Number.isInteger(num)) {
    throw new Error(`Invalid serialized state: expected integer for ${label}`);
  }
  return num === 0 ? 0 : num;
}

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid serialized state: expected object for ${label}`);
  }
  return value as Record<string, unknown>;
}

function assertBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`Invalid serialized state: expected boolean for ${label}`);
  }
  return value;
}

function assertBandId(value: unknown, label: string): BandId {
  if (value !== 'vanguard' && value !== 'bastion') {
    throw new Error(`Invalid serialized state: unsupported bandId ${String(value)} at ${label}`);
  }
  return value;
}

function assertGuardianKind(value: unknown, label: string): GuardianKind {
  if (typeof value !== 'string' || !VALID_KINDS.has(value as GuardianKind)) {
    throw new Error(`Invalid serialized state: bad kind ${String(value)} at ${label}`);
  }
  return value as GuardianKind;
}

function assertEnemyRole(value: unknown, label: string): EnemyRole {
  if (typeof value !== 'string' || !VALID_ROLES.has(value as EnemyRole)) {
    throw new Error(`Invalid serialized state: bad role ${String(value)} at ${label}`);
  }
  return value as EnemyRole;
}

function assertLossCause(value: unknown, label: string): LossCause {
  if (typeof value !== 'string' || !VALID_LOSS.has(value as LossCause)) {
    throw new Error(`Invalid serialized state: invalid lossCause ${String(value)} at ${label}`);
  }
  return value as LossCause;
}

function assertDropKind(value: unknown, label: string): DropKind {
  if (typeof value !== 'string' || !VALID_DROPS.has(value as DropKind)) {
    throw new Error(`Invalid serialized state: bad drop kind ${String(value)} at ${label}`);
  }
  return value as DropKind;
}

function assertPayloadArray(raw: unknown, label: string): PayloadId[] {
  if (!Array.isArray(raw)) {
    throw new Error(`Invalid serialized state: expected array for ${label}`);
  }
  return raw.map((p, idx) => {
    if (typeof p !== 'string' || !VALID_PAYLOADS.has(p as PayloadId)) {
      throw new Error(`Invalid serialized state: bad payload ${String(p)} at ${label}[${idx}]`);
    }
    return p as PayloadId;
  });
}

function parseKilnOfferCard(raw: unknown, label: string): KilnOfferCard {
  const c = assertObject(raw, label);
  const piecesRaw = assertInteger(c['pieces'], `${label}.pieces`);
  if (piecesRaw !== 1 && piecesRaw !== 2) {
    throw new Error(`Invalid serialized state: bad pieces ${piecesRaw} at ${label}`);
  }
  return {
    kind: assertGuardianKind(c['kind'], `${label}.kind`),
    pieces: piecesRaw,
    cost: assertInteger(c['cost'], `${label}.cost`),
    sold: assertBoolean(c['sold'], `${label}.sold`),
    lockedFromPrev: assertBoolean(c['lockedFromPrev'], `${label}.lockedFromPrev`),
  };
}

function parseSimEvent(raw: unknown, idx: number): SimEvent {
  const label = `simEvents[${idx}]`;
  const ev = assertObject(raw, label);
  const type = ev['type'];
  const tick = assertInteger(ev['tick'], `${label}.tick`);

  switch (type) {
    case 'run_start':
      return {
        type: 'run_start',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        bandId: assertBandId(ev['bandId'], `${label}.bandId`),
      };
    case 'chorus_pip':
      return {
        type: 'chorus_pip',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        litCount: assertInteger(ev['litCount'], `${label}.litCount`),
        standingCount: assertInteger(ev['standingCount'], `${label}.standingCount`),
        isFull: assertBoolean(ev['isFull'], `${label}.isFull`),
      };
    case 'chorus_strike':
      return {
        type: 'chorus_strike',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        angle: assertFiniteNumber(ev['angle'], `${label}.angle`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
        litCount: assertInteger(ev['litCount'], `${label}.litCount`),
        isFull: assertBoolean(ev['isFull'], `${label}.isFull`),
        isFlat: assertBoolean(ev['isFlat'], `${label}.isFlat`),
        isTwinWave: assertBoolean(ev['isTwinWave'], `${label}.isTwinWave`),
        isEcho: assertBoolean(ev['isEcho'], `${label}.isEcho`),
      };
    case 'guardian_attack': {
      const shape = ev['shape'];
      if (typeof shape !== 'string' || !VALID_SHAPES.has(shape as GuardianAttackShape)) {
        throw new Error(`Invalid serialized state: bad shape ${String(shape)} at ${label}`);
      }
      return {
        type: 'guardian_attack',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        guardianId: assertInteger(ev['guardianId'], `${label}.guardianId`),
        guardianKind: assertGuardianKind(ev['guardianKind'], `${label}.guardianKind`),
        shape: shape as GuardianAttackShape,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        targetX: assertFiniteNumber(ev['targetX'], `${label}.targetX`),
        targetY: assertFiniteNumber(ev['targetY'], `${label}.targetY`),
        angle: assertFiniteNumber(ev['angle'], `${label}.angle`),
        halfArc: assertFiniteNumber(ev['halfArc'], `${label}.halfArc`),
        range: assertFiniteNumber(ev['range'], `${label}.range`),
        rayCount: assertInteger(ev['rayCount'], `${label}.rayCount`),
        isAuto: assertBoolean(ev['isAuto'], `${label}.isAuto`),
        isChorus: assertBoolean(ev['isChorus'], `${label}.isChorus`),
        isEcho: assertBoolean(ev['isEcho'], `${label}.isEcho`),
        gilded: assertBoolean(ev['gilded'], `${label}.gilded`),
      };
    }
    case 'enemy_hit':
      return {
        type: 'enemy_hit',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        role: assertEnemyRole(ev['role'], `${label}.role`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        damage: assertInteger(ev['damage'], `${label}.damage`),
        isAuto: assertBoolean(ev['isAuto'], `${label}.isAuto`),
        isCrit: assertBoolean(ev['isCrit'], `${label}.isCrit`),
      };
    case 'enemy_killed':
      return {
        type: 'enemy_killed',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        role: assertEnemyRole(ev['role'], `${label}.role`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    case 'combo_trigger': {
      const combo = ev['combo'];
      if (typeof combo !== 'string' || !VALID_COMBOS.has(combo as ElementalComboKind)) {
        throw new Error(`Invalid serialized state: bad combo ${String(combo)} at ${label}`);
      }
      return {
        type: 'combo_trigger',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        combo: combo as ElementalComboKind,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    }
    case 'seed_pop':
      return {
        type: 'seed_pop',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        seeds: assertInteger(ev['seeds'], `${label}.seeds`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    case 'guardian_crack':
      return {
        type: 'guardian_crack',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        guardianId: assertInteger(ev['guardianId'], `${label}.guardianId`),
        guardianKind: assertGuardianKind(ev['guardianKind'], `${label}.guardianKind`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        cracks: assertInteger(ev['cracks'], `${label}.cracks`),
        maxCracks: assertInteger(ev['maxCracks'], `${label}.maxCracks`),
      };
    case 'guardian_shatter':
      return {
        type: 'guardian_shatter',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        guardianId: assertInteger(ev['guardianId'], `${label}.guardianId`),
        guardianKind: assertGuardianKind(ev['guardianKind'], `${label}.guardianKind`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        gilded: assertBoolean(ev['gilded'], `${label}.gilded`),
      };
    case 'guardian_reform':
      return {
        type: 'guardian_reform',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        guardianId: assertInteger(ev['guardianId'], `${label}.guardianId`),
        guardianKind: assertGuardianKind(ev['guardianKind'], `${label}.guardianKind`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
      };
    case 'hero_crack':
      return {
        type: 'hero_crack',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        cause: assertLossCause(ev['cause'], `${label}.cause`),
        cracks: assertInteger(ev['cracks'], `${label}.cracks`),
        maxCracks: assertInteger(ev['maxCracks'], `${label}.maxCracks`),
      };
    case 'hero_down':
      return {
        type: 'hero_down',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        cause: assertLossCause(ev['cause'], `${label}.cause`),
      };
    case 'heavy_windup': {
      const role = ev['role'];
      if (role !== 'heavy' && role !== 'boss') {
        throw new Error(`Invalid serialized state: bad role ${String(role)} at ${label}`);
      }
      return {
        type: 'heavy_windup',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        role,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        targetX: assertFiniteNumber(ev['targetX'], `${label}.targetX`),
        targetY: assertFiniteNumber(ev['targetY'], `${label}.targetY`),
      };
    }
    case 'heavy_slam': {
      const role = ev['role'];
      if (role !== 'heavy' && role !== 'boss') {
        throw new Error(`Invalid serialized state: bad role ${String(role)} at ${label}`);
      }
      return {
        type: 'heavy_slam',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        role,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        targetX: assertFiniteNumber(ev['targetX'], `${label}.targetX`),
        targetY: assertFiniteNumber(ev['targetY'], `${label}.targetY`),
        angle: assertFiniteNumber(ev['angle'], `${label}.angle`),
        halfArc: assertFiniteNumber(ev['halfArc'], `${label}.halfArc`),
        range: assertFiniteNumber(ev['range'], `${label}.range`),
      };
    }
    case 'heavy_interrupt': {
      const role = ev['role'];
      if (role !== 'heavy' && role !== 'boss') {
        throw new Error(`Invalid serialized state: bad role ${String(role)} at ${label}`);
      }
      return {
        type: 'heavy_interrupt',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        role,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    }
    case 'thrower_cast':
      return {
        type: 'thrower_cast',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        targetX: assertFiniteNumber(ev['targetX'], `${label}.targetX`),
        targetY: assertFiniteNumber(ev['targetY'], `${label}.targetY`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
        fromBoss: assertBoolean(ev['fromBoss'], `${label}.fromBoss`),
      };
    case 'ring_impact':
      return {
        type: 'ring_impact',
        tick,
        hazardId: assertInteger(ev['hazardId'], `${label}.hazardId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
        fromBoss: assertBoolean(ev['fromBoss'], `${label}.fromBoss`),
      };
    case 'pillar_pulse':
      return {
        type: 'pillar_pulse',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        pillarId: assertInteger(ev['pillarId'], `${label}.pillarId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    case 'kiln_ready':
      return {
        type: 'kiln_ready',
        tick,
        kilnTier: assertInteger(ev['kilnTier'], `${label}.kilnTier`),
      };
    case 'kiln_ring':
      return {
        type: 'kiln_ring',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        kilnId: assertInteger(ev['kilnId'], `${label}.kilnId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
        kilnTier: assertInteger(ev['kilnTier'], `${label}.kilnTier`),
      };
    case 'kiln_action': {
      const action = ev['action'];
      if (typeof action !== 'string' || !VALID_KILN_ACTIONS.has(action as KilnActionKind)) {
        throw new Error(`Invalid serialized state: bad kiln action ${String(action)} at ${label}`);
      }
      return {
        type: 'kiln_action',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        action: action as KilnActionKind,
      };
    }
    case 'level_up':
      return {
        type: 'level_up',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        level: assertInteger(ev['level'], `${label}.level`),
      };
    case 'gild_fuse':
      return {
        type: 'gild_fuse',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        guardianId: assertInteger(ev['guardianId'], `${label}.guardianId`),
        guardianKind: assertGuardianKind(ev['guardianKind'], `${label}.guardianKind`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        radius: assertFiniteNumber(ev['radius'], `${label}.radius`),
      };
    case 'boss_arrive':
      return {
        type: 'boss_arrive',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
      };
    case 'boss_break':
      return {
        type: 'boss_break',
        tick,
        enemyId: assertInteger(ev['enemyId'], `${label}.enemyId`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        phase: assertInteger(ev['phase'], `${label}.phase`),
      };
    case 'victory':
      return {
        type: 'victory',
        tick,
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
      };
    case 'pickup':
      return {
        type: 'pickup',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        kind: assertDropKind(ev['kind'], `${label}.kind`),
        x: assertFiniteNumber(ev['x'], `${label}.x`),
        y: assertFiniteNumber(ev['y'], `${label}.y`),
        amount: assertInteger(ev['amount'], `${label}.amount`),
      };
    case 'band_switch':
      return {
        type: 'band_switch',
        tick,
        ownerPlayerId: assertInteger(ev['ownerPlayerId'], `${label}.ownerPlayerId`),
        bandId: assertBandId(ev['bandId'], `${label}.bandId`),
      };
    default:
      throw new Error(`Invalid serialized state: unknown simEvent type ${String(type)} at ${label}`);
  }
}

function parsePlayerState(raw: unknown, idx: number): PlayerState {
  const label = `players[${idx}]`;
  const p = assertObject(raw, label);
  const heroObj = assertObject(p['hero'], `${label}.hero`);

  if (!Array.isArray(p['guardians']) || !Array.isArray(p['sideboard'])) {
    throw new Error(`Invalid serialized state: ${label}.guardians and sideboard must be arrays`);
  }

  let lossCause: LossCause | null = null;
  if (p['lossCause'] !== null && p['lossCause'] !== undefined) {
    lossCause = assertLossCause(p['lossCause'], `${label}.lossCause`);
  }

  let kilnSavedCards: PlayerState['kilnSavedCards'] = null;
  if (p['kilnSavedCards'] !== null && p['kilnSavedCards'] !== undefined) {
    if (!Array.isArray(p['kilnSavedCards'])) {
      throw new Error(`Invalid serialized state: ${label}.kilnSavedCards must be array or null`);
    }
    kilnSavedCards = p['kilnSavedCards'].map((entry, cIdx) =>
      entry === null ? null : parseKilnOfferCard(entry, `${label}.kilnSavedCards[${cIdx}]`),
    );
  }

  let pendingLevelUp: PendingLevelUpState | null = null;
  if (p['pendingLevelUp'] !== null && p['pendingLevelUp'] !== undefined) {
    const pl = assertObject(p['pendingLevelUp'], `${label}.pendingLevelUp`);
    pendingLevelUp = {
      level: assertInteger(pl['level'], `${label}.pendingLevelUp.level`),
      cards: assertPayloadArray(pl['cards'], `${label}.pendingLevelUp.cards`),
    };
  }

  let pendingKiln: PendingKilnState | null = null;
  if (p['pendingKiln'] !== null && p['pendingKiln'] !== undefined) {
    const pk = assertObject(p['pendingKiln'], `${label}.pendingKiln`);
    if (!Array.isArray(pk['cards'])) {
      throw new Error(`Invalid serialized state: ${label}.pendingKiln.cards must be array`);
    }
    pendingKiln = {
      tier: assertInteger(pk['tier'], `${label}.pendingKiln.tier`),
      cards: pk['cards'].map((entry, cIdx) =>
        parseKilnOfferCard(entry, `${label}.pendingKiln.cards[${cIdx}]`),
      ),
      locked: assertBoolean(pk['locked'], `${label}.pendingKiln.locked`),
      rollCost: assertInteger(pk['rollCost'], `${label}.pendingKiln.rollCost`),
      stipendBase: assertInteger(pk['stipendBase'], `${label}.pendingKiln.stipendBase`),
      interestBonus: assertInteger(pk['interestBonus'], `${label}.pendingKiln.interestBonus`),
      kilnId: assertInteger(pk['kilnId'], `${label}.pendingKiln.kilnId`),
    };
  }

  const sideboard: SideboardSlot[] = p['sideboard'].map((item, sIdx) => {
    const s = assertObject(item, `${label}.sideboard[${sIdx}]`);
    if (s['kind'] === 'empty') return { kind: 'empty' };
    if (s['kind'] === 'payload') {
      const pid = s['payloadId'];
      if (typeof pid !== 'string' || !VALID_PAYLOADS.has(pid as PayloadId)) {
        throw new Error(`Invalid serialized state: bad sideboard payload at ${label}[${sIdx}]`);
      }
      return { kind: 'payload', payloadId: pid as PayloadId };
    }
    if (s['kind'] === 'guardian') {
      const g = assertObject(s['guardian'], `${label}.sideboard[${sIdx}].guardian`);
      return {
        kind: 'guardian',
        guardian: {
          kind: assertGuardianKind(g['kind'], `${label}.sideboard[${sIdx}].guardian.kind`),
          pieces: assertInteger(g['pieces'], `${label}.sideboard[${sIdx}].guardian.pieces`),
          investedGold: assertInteger(
            g['investedGold'],
            `${label}.sideboard[${sIdx}].guardian.investedGold`,
          ),
          gilded: assertBoolean(g['gilded'], `${label}.sideboard[${sIdx}].guardian.gilded`),
          payloads: assertPayloadArray(
            g['payloads'],
            `${label}.sideboard[${sIdx}].guardian.payloads`,
          ),
        },
      };
    }
    throw new Error(`Invalid serialized state: bad sideboard kind ${String(s['kind'])}`);
  });

  const guardians: GuardianState[] = p['guardians'].map((item, gIdx) => {
    const gLabel = `${label}.guardians[${gIdx}]`;
    const g = assertObject(item, gLabel);
    const glaze = g['glaze'];
    if (typeof glaze !== 'string' || !VALID_GLAZES.has(glaze as GuardianGlaze)) {
      throw new Error(`Invalid serialized state: bad glaze ${String(glaze)} at ${gLabel}`);
    }
    if (typeof g['label'] !== 'string') {
      throw new Error(`Invalid serialized state: bad label at ${gLabel}`);
    }
    return {
      id: assertInteger(g['id'], `${gLabel}.id`),
      ownerPlayerId: assertInteger(g['ownerPlayerId'], `${gLabel}.ownerPlayerId`),
      slotIndex: assertInteger(g['slotIndex'], `${gLabel}.slotIndex`),
      kind: assertGuardianKind(g['kind'], `${gLabel}.kind`),
      label: g['label'],
      glaze: glaze as GuardianGlaze,
      pieces: assertInteger(g['pieces'], `${gLabel}.pieces`),
      investedGold: assertInteger(g['investedGold'], `${gLabel}.investedGold`),
      gilded: assertBoolean(g['gilded'], `${gLabel}.gilded`),
      maxPayloadSlots: assertInteger(g['maxPayloadSlots'], `${gLabel}.maxPayloadSlots`),
      payloads: assertPayloadArray(g['payloads'], `${gLabel}.payloads`),
      x: assertFiniteNumber(g['x'], `${gLabel}.x`),
      y: assertFiniteNumber(g['y'], `${gLabel}.y`),
      baseAngle: assertFiniteNumber(g['baseAngle'], `${gLabel}.baseAngle`),
      orbitRadius: assertFiniteNumber(g['orbitRadius'], `${gLabel}.orbitRadius`),
      radius: assertFiniteNumber(g['radius'], `${gLabel}.radius`),
      facingX: assertFiniteNumber(g['facingX'], `${gLabel}.facingX`),
      facingY: assertFiniteNumber(g['facingY'], `${gLabel}.facingY`),
      lit: assertBoolean(g['lit'], `${gLabel}.lit`),
      chargeFraction: assertFiniteNumber(g['chargeFraction'], `${gLabel}.chargeFraction`),
      cracks: assertInteger(g['cracks'], `${gLabel}.cracks`),
      maxCracks: assertInteger(g['maxCracks'], `${gLabel}.maxCracks`),
      invulnTicks: assertInteger(g['invulnTicks'], `${gLabel}.invulnTicks`),
      shattered: assertBoolean(g['shattered'], `${gLabel}.shattered`),
      reformTicksRemaining: assertInteger(
        g['reformTicksRemaining'],
        `${gLabel}.reformTicksRemaining`,
      ),
      reformMaxTicks: assertInteger(g['reformMaxTicks'], `${gLabel}.reformMaxTicks`),
      autoCooldownTicks: assertInteger(g['autoCooldownTicks'], `${gLabel}.autoCooldownTicks`),
      lastStrikeTick: assertInteger(g['lastStrikeTick'], `${gLabel}.lastStrikeTick`),
    };
  });

  return {
    playerId: assertInteger(p['playerId'], `${label}.playerId`),
    bandId: assertBandId(p['bandId'], `${label}.bandId`),
    alive: assertBoolean(p['alive'], `${label}.alive`),
    lossCause,
    hero: {
      id: assertInteger(heroObj['id'], `${label}.hero.id`),
      ownerPlayerId: assertInteger(heroObj['ownerPlayerId'], `${label}.hero.ownerPlayerId`),
      x: assertFiniteNumber(heroObj['x'], `${label}.hero.x`),
      y: assertFiniteNumber(heroObj['y'], `${label}.hero.y`),
      vx: assertFiniteNumber(heroObj['vx'], `${label}.hero.vx`),
      vy: assertFiniteNumber(heroObj['vy'], `${label}.hero.vy`),
      radius: assertFiniteNumber(heroObj['radius'], `${label}.hero.radius`),
      facingX: assertFiniteNumber(heroObj['facingX'], `${label}.hero.facingX`),
      facingY: assertFiniteNumber(heroObj['facingY'], `${label}.hero.facingY`),
      crackCount: assertInteger(heroObj['crackCount'], `${label}.hero.crackCount`),
      maxCracks: assertInteger(heroObj['maxCracks'], `${label}.hero.maxCracks`),
      invulnTicks: assertInteger(heroObj['invulnTicks'], `${label}.hero.invulnTicks`),
      strikeCooldownTicks: assertInteger(
        heroObj['strikeCooldownTicks'],
        `${label}.hero.strikeCooldownTicks`,
      ),
      payloads: assertPayloadArray(heroObj['payloads'], `${label}.hero.payloads`),
    },
    guardians,
    chorusCharge: assertFiniteNumber(p['chorusCharge'], `${label}.chorusCharge`),
    chorusLitCount: assertInteger(p['chorusLitCount'], `${label}.chorusLitCount`),
    flatCooldownTicks: assertInteger(p['flatCooldownTicks'], `${label}.flatCooldownTicks`),
    flatCooldownMaxTicks: assertInteger(p['flatCooldownMaxTicks'], `${label}.flatCooldownMaxTicks`),
    lastStrikeTick: assertInteger(p['lastStrikeTick'], `${label}.lastStrikeTick`),
    lastStrikeLitCount: assertInteger(p['lastStrikeLitCount'], `${label}.lastStrikeLitCount`),
    level: assertInteger(p['level'], `${label}.level`),
    xp: assertInteger(p['xp'], `${label}.xp`),
    nextLevelXp: assertInteger(p['nextLevelXp'], `${label}.nextLevelXp`),
    pendingLevelUps: assertInteger(p['pendingLevelUps'], `${label}.pendingLevelUps`),
    gold: assertInteger(p['gold'], `${label}.gold`),
    shards: assertInteger(p['shards'], `${label}.shards`),
    kilnLocked: assertBoolean(p['kilnLocked'], `${label}.kilnLocked`),
    kilnSavedCards,
    kilnBreatherTicks: assertInteger(p['kilnBreatherTicks'], `${label}.kilnBreatherTicks`),
    pendingLevelUp,
    pendingKiln,
    sideboard,
    totalStrikes: assertInteger(p['totalStrikes'], `${label}.totalStrikes`),
    totalHeavyInterrupts: assertInteger(p['totalHeavyInterrupts'], `${label}.totalHeavyInterrupts`),
    totalGuardiansShattered: assertInteger(
      p['totalGuardiansShattered'],
      `${label}.totalGuardiansShattered`,
    ),
    totalGildFused: assertInteger(p['totalGildFused'], `${label}.totalGildFused`),
    totalPivots: assertInteger(p['totalPivots'], `${label}.totalPivots`),
    totalShardsSpent: assertInteger(p['totalShardsSpent'], `${label}.totalShardsSpent`),
    totalCombos: assertInteger(p['totalCombos'], `${label}.totalCombos`),
    totalPillarEchoes: assertInteger(p['totalPillarEchoes'], `${label}.totalPillarEchoes`),
  };
}

export function serializeState(state: SimState): string {
  return JSON.stringify(state);
}

/**
 * Strictly validates and reconstructs a `SimState` from JSON such that
 * `deepStrictEqual(deserializeState(serializeState(state)), state)` always holds.
 */
export function deserializeState(json: string): SimState {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (err) {
    throw new Error(`Invalid serialized state JSON: ${(err as Error).message}`);
  }

  const obj = assertObject(raw, 'root');
  if (obj['protocolHash'] !== SIM_PROTOCOL_HASH) {
    throw new Error(
      `Protocol mismatch: expected ${SIM_PROTOCOL_HASH}, got ${String(obj['protocolHash'])}`,
    );
  }

  const phase = obj['phase'];
  if (typeof phase !== 'string' || !VALID_PHASES.has(phase as SimPhase)) {
    throw new Error(`Invalid serialized state: unsupported phase ${String(phase)}`);
  }

  const chorusMode = obj['chorusMode'];
  if (chorusMode !== 'chorus' && chorusMode !== 'flat_cooldown') {
    throw new Error(`Invalid serialized state: unsupported chorusMode ${String(chorusMode)}`);
  }

  const economyMode = obj['economyMode'];
  if (economyMode !== 'kiln_tier' && economyMode !== 'surge_interest') {
    throw new Error(`Invalid serialized state: unsupported economyMode ${String(economyMode)}`);
  }

  const startingGuardians = obj['startingGuardians'];
  if (startingGuardians !== 0 && startingGuardians !== 2) {
    throw new Error(
      `Invalid serialized state: unsupported startingGuardians ${String(startingGuardians)}`,
    );
  }

  let lossCause: LossCause | null = null;
  if (obj['lossCause'] !== null && obj['lossCause'] !== undefined) {
    lossCause = assertLossCause(obj['lossCause'], 'lossCause');
  }

  if (
    !Array.isArray(obj['players']) ||
    obj['players'].length < 1 ||
    obj['players'].length > SIM_MAX_PLAYERS
  ) {
    throw new Error('Invalid serialized state: players must be a non-empty array of 1..4 players');
  }
  if (
    !Array.isArray(obj['kilns']) ||
    !Array.isArray(obj['pillars']) ||
    !Array.isArray(obj['drops']) ||
    !Array.isArray(obj['enemies']) ||
    !Array.isArray(obj['hazards']) ||
    !Array.isArray(obj['simEvents'])
  ) {
    throw new Error('Invalid serialized state: world entity collections must be arrays');
  }

  const players: PlayerState[] = obj['players'].map((p, idx) => parsePlayerState(p, idx));
  const localPlayerId = assertInteger(obj['localPlayerId'], 'localPlayerId');
  if (localPlayerId < 0 || localPlayerId >= players.length) {
    throw new Error(`Invalid serialized state: localPlayerId ${localPlayerId} out of bounds`);
  }

  const kilns: KilnState[] = obj['kilns'].map((item, idx) => {
    const k = assertObject(item, `kilns[${idx}]`);
    return {
      id: assertInteger(k['id'], `kilns[${idx}].id`),
      x: assertFiniteNumber(k['x'], `kilns[${idx}].x`),
      y: assertFiniteNumber(k['y'], `kilns[${idx}].y`),
      radius: assertFiniteNumber(k['radius'], `kilns[${idx}].radius`),
      dwellTicks: assertInteger(k['dwellTicks'], `kilns[${idx}].dwellTicks`),
    };
  });

  const pillars: PillarState[] = obj['pillars'].map((item, idx) => {
    const p = assertObject(item, `pillars[${idx}]`);
    return {
      id: assertInteger(p['id'], `pillars[${idx}].id`),
      x: assertFiniteNumber(p['x'], `pillars[${idx}].x`),
      y: assertFiniteNumber(p['y'], `pillars[${idx}].y`),
      radius: assertFiniteNumber(p['radius'], `pillars[${idx}].radius`),
      cooldownTicks: assertInteger(p['cooldownTicks'], `pillars[${idx}].cooldownTicks`),
    };
  });

  const drops: DropState[] = obj['drops'].map((item, idx) => {
    const d = assertObject(item, `drops[${idx}]`);
    return {
      id: assertInteger(d['id'], `drops[${idx}].id`),
      kind: assertDropKind(d['kind'], `drops[${idx}].kind`),
      x: assertFiniteNumber(d['x'], `drops[${idx}].x`),
      y: assertFiniteNumber(d['y'], `drops[${idx}].y`),
      amount: assertInteger(d['amount'], `drops[${idx}].amount`),
      ageTicks: assertInteger(d['ageTicks'], `drops[${idx}].ageTicks`),
    };
  });

  const enemies: EnemyState[] = obj['enemies'].map((item, idx) => {
    const e = assertObject(item, `enemies[${idx}]`);
    const intent = e['intent'];
    if (typeof intent !== 'string' || !VALID_INTENTS.has(intent as EnemyIntent)) {
      throw new Error(`Invalid serialized state: bad intent ${String(intent)} at enemies[${idx}]`);
    }
    const rawTargetPlayer = e['targetPlayerId'];
    const targetPlayerId =
      rawTargetPlayer === null || rawTargetPlayer === undefined
        ? null
        : assertInteger(rawTargetPlayer, `enemies[${idx}].targetPlayerId`);
    const rawTargetGuardian = e['targetGuardianId'];
    const targetGuardianId =
      rawTargetGuardian === null || rawTargetGuardian === undefined
        ? null
        : assertInteger(rawTargetGuardian, `enemies[${idx}].targetGuardianId`);

    return {
      id: assertInteger(e['id'], `enemies[${idx}].id`),
      role: assertEnemyRole(e['role'], `enemies[${idx}].role`),
      x: assertFiniteNumber(e['x'], `enemies[${idx}].x`),
      y: assertFiniteNumber(e['y'], `enemies[${idx}].y`),
      vx: assertFiniteNumber(e['vx'], `enemies[${idx}].vx`),
      vy: assertFiniteNumber(e['vy'], `enemies[${idx}].vy`),
      radius: assertFiniteNumber(e['radius'], `enemies[${idx}].radius`),
      hp: assertInteger(e['hp'], `enemies[${idx}].hp`),
      maxHp: assertInteger(e['maxHp'], `enemies[${idx}].maxHp`),
      facingX: assertFiniteNumber(e['facingX'], `enemies[${idx}].facingX`),
      facingY: assertFiniteNumber(e['facingY'], `enemies[${idx}].facingY`),
      intent: intent as EnemyIntent,
      actionCooldownTicks: assertInteger(
        e['actionCooldownTicks'],
        `enemies[${idx}].actionCooldownTicks`,
      ),
      windupTicks: assertInteger(e['windupTicks'], `enemies[${idx}].windupTicks`),
      windupMaxTicks: assertInteger(e['windupMaxTicks'], `enemies[${idx}].windupMaxTicks`),
      recoverTicks: assertInteger(e['recoverTicks'], `enemies[${idx}].recoverTicks`),
      targetPlayerId,
      targetGuardianId,
      targetX: assertFiniteNumber(e['targetX'], `enemies[${idx}].targetX`),
      targetY: assertFiniteNumber(e['targetY'], `enemies[${idx}].targetY`),
      attackPattern: assertInteger(e['attackPattern'], `enemies[${idx}].attackPattern`),
      shardInterruptDropped: assertBoolean(
        e['shardInterruptDropped'],
        `enemies[${idx}].shardInterruptDropped`,
      ),
      bossBreakPhase: assertInteger(e['bossBreakPhase'], `enemies[${idx}].bossBreakPhase`),
      resinTicks: assertInteger(e['resinTicks'], `enemies[${idx}].resinTicks`),
      emberTicks: assertInteger(e['emberTicks'], `enemies[${idx}].emberTicks`),
      tideTicks: assertInteger(e['tideTicks'], `enemies[${idx}].tideTicks`),
      brittleTicks: assertInteger(e['brittleTicks'], `enemies[${idx}].brittleTicks`),
      seedCount: assertInteger(e['seedCount'], `enemies[${idx}].seedCount`),
      seedTickCooldown: assertInteger(e['seedTickCooldown'], `enemies[${idx}].seedTickCooldown`),
    };
  });

  const hazards: HazardRingState[] = obj['hazards'].map((item, idx) => {
    const hz = assertObject(item, `hazards[${idx}]`);
    return {
      id: assertInteger(hz['id'], `hazards[${idx}].id`),
      sourceEnemyId: assertInteger(hz['sourceEnemyId'], `hazards[${idx}].sourceEnemyId`),
      x: assertFiniteNumber(hz['x'], `hazards[${idx}].x`),
      y: assertFiniteNumber(hz['y'], `hazards[${idx}].y`),
      radius: assertFiniteNumber(hz['radius'], `hazards[${idx}].radius`),
      ageTicks: assertInteger(hz['ageTicks'], `hazards[${idx}].ageTicks`),
      maxAgeTicks: assertInteger(hz['maxAgeTicks'], `hazards[${idx}].maxAgeTicks`),
      fromBoss: assertBoolean(hz['fromBoss'], `hazards[${idx}].fromBoss`),
    };
  });

  const simEvents: SimEvent[] = obj['simEvents'].map((item, idx) => parseSimEvent(item, idx));

  return {
    protocolHash: SIM_PROTOCOL_HASH,
    tick: assertInteger(obj['tick'], 'tick'),
    elapsedTicks: assertInteger(obj['elapsedTicks'], 'elapsedTicks'),
    seed: assertInteger(obj['seed'], 'seed') >>> 0,
    rngState: assertInteger(obj['rngState'], 'rngState') >>> 0,
    phase: phase as SimPhase,
    localPlayerId,
    chorusMode,
    economyMode,
    startingGuardians,
    bossPreHeatSec: assertInteger(obj['bossPreHeatSec'], 'bossPreHeatSec'),
    bossArrivalSec: assertInteger(obj['bossArrivalSec'], 'bossArrivalSec'),
    bossPreHeatTriggered: assertBoolean(obj['bossPreHeatTriggered'], 'bossPreHeatTriggered'),
    bossSpawned: assertBoolean(obj['bossSpawned'], 'bossSpawned'),
    bossDefeated: assertBoolean(obj['bossDefeated'], 'bossDefeated'),
    nextEntityId: assertInteger(obj['nextEntityId'], 'nextEntityId'),
    hitStopTicks: assertInteger(obj['hitStopTicks'], 'hitStopTicks'),
    totalDefeated: assertInteger(obj['totalDefeated'], 'totalDefeated'),
    totalCrisisKilns: assertInteger(obj['totalCrisisKilns'], 'totalCrisisKilns'),
    lossCause,
    swarmerSpawnTimerTicks: assertInteger(obj['swarmerSpawnTimerTicks'], 'swarmerSpawnTimerTicks'),
    throwerSpawnTimerTicks: assertInteger(obj['throwerSpawnTimerTicks'], 'throwerSpawnTimerTicks'),
    heavySpawnTimerTicks: assertInteger(obj['heavySpawnTimerTicks'], 'heavySpawnTimerTicks'),
    kilnTier: assertInteger(obj['kilnTier'], 'kilnTier'),
    kilnHeat01: assertFiniteNumber(obj['kilnHeat01'], 'kilnHeat01'),
    kilnHot: assertBoolean(obj['kilnHot'], 'kilnHot'),
    kilnCrisisContributed: assertBoolean(obj['kilnCrisisContributed'], 'kilnCrisisContributed'),
    players,
    kilns,
    pillars,
    drops,
    enemies,
    hazards,
    simEvents,
  };
}
