import {
  COMBAT_CONSTANTS,
  ECONOMY_RULES,
  GUARDIAN_CATALOG,
  GUARDIAN_ORDER,
  PAYLOAD_ORDER,
  computeKilnStipend,
  getKilnRollCost,
} from './catalog.js';
import { cleanZero, pushSimEvent } from './enemies.js';
import {
  DET_PI,
  DET_TWO_PI,
  detClamp,
  detCos,
  detFloor,
  detHypot,
  detNormalizeAngle,
  detSin,
  nextRngFloat,
} from './math-det.js';
import type {
  DraftCommand,
  DraftTargetRef,
  GuardianKind,
  GuardianState,
  KilnOfferCard,
  PayloadId,
  PlayerState,
  SideboardSlot,
  SimState,
} from './types.js';

export function cloneSideboardSlot(slot: SideboardSlot): SideboardSlot {
  if (slot.kind === 'empty') return { kind: 'empty' };
  if (slot.kind === 'payload') return { kind: 'payload', payloadId: slot.payloadId };
  return {
    kind: 'guardian',
    guardian: {
      kind: slot.guardian.kind,
      pieces: slot.guardian.pieces,
      investedGold: slot.guardian.investedGold,
      gilded: slot.guardian.gilded,
      payloads: [...slot.guardian.payloads],
    },
  };
}

export function cloneKilnCard(card: KilnOfferCard): KilnOfferCard {
  return {
    kind: card.kind,
    pieces: card.pieces,
    cost: card.cost,
    sold: card.sold,
    lockedFromPrev: card.lockedFromPrev,
  };
}

export function createGuardianEntity(
  id: number,
  ownerPlayerId: number,
  slotIndex: number,
  kind: GuardianKind,
  heroX: number,
  heroY: number,
  baseAngle: number,
  pieces = 1,
  payloads: PayloadId[] = [],
  investedGold?: number,
): GuardianState {
  const def = GUARDIAN_CATALOG[kind];
  const clampedPieces = detClamp(pieces, 1, 3);
  const gilded = clampedPieces >= 3;
  const maxPayloadSlots = clampedPieces >= 2 ? 2 : 1;
  const maxCracks = def.maxCracks + (clampedPieces >= 3 ? 2 : clampedPieces === 2 ? 1 : 0);
  const normAngle = detNormalizeAngle(baseAngle);
  const initRadius =
    def.formationRole === 'vanguard' ? 88 : def.formationRole === 'flanker' ? 112 : 96;
  const resolvedInvested =
    investedGold !== undefined ? investedGold : clampedPieces * ECONOMY_RULES.pieceCost;

  return {
    id,
    ownerPlayerId,
    slotIndex,
    kind,
    label: def.label,
    glaze: def.glaze,
    pieces: clampedPieces,
    investedGold: resolvedInvested,
    gilded,
    maxPayloadSlots,
    payloads: [...payloads],
    x: cleanZero(heroX + detCos(normAngle) * initRadius),
    y: cleanZero(heroY + detSin(normAngle) * initRadius),
    baseAngle: normAngle,
    orbitRadius: initRadius,
    radius: COMBAT_CONSTANTS.guardianRadius,
    facingX: cleanZero(detCos(normAngle)),
    facingY: cleanZero(detSin(normAngle)),
    lit: false,
    chargeFraction: 0,
    cracks: 0,
    maxCracks,
    invulnTicks: 0,
    shattered: false,
    reformTicksRemaining: 0,
    reformMaxTicks: COMBAT_CONSTANTS.guardianReformTicks,
    autoCooldownTicks: 24 + slotIndex * 18,
    lastStrikeTick: -100,
  };
}

export function rebalanceGuardianSlots(guardians: GuardianState[], anchorAngle?: number): void {
  const count = guardians.length;
  if (count === 0) return;
  const start = anchorAngle ?? (guardians[0]?.baseAngle ?? -DET_PI * 0.25);
  for (let i = 0; i < count; i += 1) {
    const g = guardians[i]!;
    g.slotIndex = i;
    g.baseAngle = detNormalizeAngle(start + (i / count) * DET_TWO_PI);
  }
}

export function dealDistinctPayloads(
  rng: { state: number },
  count: number,
  exclude: readonly PayloadId[] = [],
): PayloadId[] {
  const available: PayloadId[] = [];
  for (let i = 0; i < PAYLOAD_ORDER.length; i += 1) {
    const p = PAYLOAD_ORDER[i]!;
    if (!exclude.includes(p)) available.push(p);
  }
  const out: PayloadId[] = [];
  while (out.length < count && available.length > 0) {
    const idx = detFloor(nextRngFloat(rng) * available.length) % available.length;
    out.push(available[idx]!);
    available.splice(idx, 1);
  }
  return out;
}

function getOwnedPiecesMap(player: PlayerState): Map<GuardianKind, number> {
  const owned = new Map<GuardianKind, number>();
  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    owned.set(g.kind, g.pieces);
  }
  for (let i = 0; i < player.sideboard.length; i += 1) {
    const s = player.sideboard[i]!;
    if (s.kind === 'guardian') {
      owned.set(s.guardian.kind, s.guardian.pieces);
    }
  }
  return owned;
}

function buildOfferCard(
  kind: GuardianKind,
  kilnTier: number,
  ownedPieces: number,
  forceBundle: boolean,
  rng: { state: number },
): KilnOfferCard {
  // Never wastefully offer a 2-piece bundle if the player already owns 2 pieces (only needs 1 to Gild-Fuse!)
  const bundleEligible = kilnTier >= 2 && ownedPieces <= 1;
  let isBundle = false;
  if (bundleEligible) {
    if (forceBundle) {
      isBundle = true;
    } else {
      const chance =
        kilnTier >= 3 ? ECONOMY_RULES.tier3BundleChance : ECONOMY_RULES.tier2BundleChance;
      isBundle = nextRngFloat(rng) < chance;
    }
  }
  return {
    kind,
    pieces: isBundle ? 2 : 1,
    cost: isBundle ? ECONOMY_RULES.bundleCost : ECONOMY_RULES.pieceCost,
    sold: false,
    lockedFromPrev: false,
  };
}

/**
 * Deals Tier-aware, non-duplicate Hot Kiln offers:
 * - Tier 1: 6 Tier-1 core guardians only (6g)
 * - Tier 2: unlocks 4 Tier-2 beasts (~38% slot weight) + guaranteed >=1 Forged 2-Piece Bundle (10g)
 * - Tier 3+: unlocks 2 Tier-3 apex beasts (~22% slot weight) + ~40% Tier-2 + guaranteed >=2 Bundles + 1g rolls
 */
export function dealKilnOffers(
  rng: { state: number },
  player: PlayerState,
  kilnTier: number,
  count: number,
  exclude: readonly GuardianKind[] = [],
): KilnOfferCard[] {
  const owned = getOwnedPiecesMap(player);
  const maxAllowedTier = kilnTier >= 3 ? 3 : kilnTier === 2 ? 2 : 1;
  const tierAllowed = GUARDIAN_ORDER.filter((k) => GUARDIAN_CATALOG[k].tier <= maxAllowedTier);
  const eligible = tierAllowed.filter((k) => (owned.get(k) ?? 0) < 3 && !exclude.includes(k));
  const fallback = tierAllowed.filter((k) => (owned.get(k) ?? 0) < 3);
  const allUnmaxed = GUARDIAN_ORDER.filter((k) => (owned.get(k) ?? 0) < 3);
  const pool =
    eligible.length > 0
      ? eligible
      : fallback.length > 0
        ? fallback
        : allUnmaxed.length > 0
          ? allUnmaxed
          : [...GUARDIAN_ORDER];

  const pickedKinds: GuardianKind[] = [];
  const pickedSet = new Set<GuardianKind>();
  for (let i = 0; i < count; i += 1) {
    // Strictly avoid duplicate guardian kinds whenever enough distinct kinds remain in pool
    const distinctPool = pool.filter((k) => !pickedSet.has(k));
    const available = distinctPool.length > 0 ? distinctPool : pool;

    let from = available;
    if (kilnTier >= 2) {
      const roll = nextRngFloat(rng);
      const t3 = available.filter((k) => GUARDIAN_CATALOG[k].tier === 3);
      const t2 = available.filter((k) => GUARDIAN_CATALOG[k].tier === 2);
      const t1 = available.filter((k) => GUARDIAN_CATALOG[k].tier === 1);
      if (kilnTier >= 3) {
        if (roll < 0.22 && t3.length > 0) from = t3;
        else if (roll < 0.62 && t2.length > 0) from = t2;
        else if (t1.length > 0) from = t1;
      } else if (roll < 0.38 && t2.length > 0) {
        from = t2;
      } else if (t1.length > 0) {
        from = t1;
      }
    }

    const idx = detFloor(nextRngFloat(rng) * from.length) % from.length;
    const picked = from[idx]!;
    pickedKinds.push(picked);
    pickedSet.add(picked);
  }

  const minBundles = count >= 5 ? (kilnTier >= 3 ? 2 : kilnTier === 2 ? 1 : 0) : 0;
  const maxBundles = count >= 5 ? (kilnTier >= 3 ? 3 : 2) : 1;
  let bundleCount = 0;
  const cards: KilnOfferCard[] = [];

  for (let i = 0; i < pickedKinds.length; i += 1) {
    const kind = pickedKinds[i]!;
    const ownedP = owned.get(kind) ?? 0;
    const allowMoreBundles = bundleCount < maxBundles;
    const card = buildOfferCard(
      kind,
      allowMoreBundles ? kilnTier : 1,
      ownedP,
      false,
      rng,
    );
    if (card.pieces === 2) bundleCount += 1;
    cards.push(card);
  }

  // Enforce deterministic minimum Forged 2-Piece Bundles on Tier 2+ full trays
  if (bundleCount < minBundles) {
    for (let i = 0; i < cards.length && bundleCount < minBundles; i += 1) {
      const card = cards[i]!;
      const ownedP = owned.get(card.kind) ?? 0;
      if (card.pieces === 1 && ownedP <= 1) {
        card.pieces = 2;
        card.cost = ECONOMY_RULES.bundleCost;
        bundleCount += 1;
      }
    }
  }

  return cards;
}

export function openNextLevelUp(
  state: SimState,
  player: PlayerState,
  rng: { state: number },
): void {
  if (player.pendingLevelUps <= 0) return;
  player.pendingLevelUps -= 1;
  player.pendingLevelUp = {
    level: player.level,
    cards: dealDistinctPayloads(rng, 5),
  };
  state.phase = 'level_up';
  pushSimEvent(state, {
    type: 'level_up',
    tick: state.tick,
    ownerPlayerId: player.playerId,
    level: player.level,
  });
}

/**
 * Rings a Hot Kiln: shockwaves enemies outward, mends/revives all players & guardians,
 * grants Tier stipends, preserves locked unbought cards with `lockedFromPrev: true`,
 * refills sold slots with `lockedFromPrev: false`, and automatically unlocks the shop on arrival!
 */
export function triggerKilnOpen(
  state: SimState,
  ringerPlayer: PlayerState,
  kilnId: number,
  rng: { state: number },
): void {
  const kiln = state.kilns.find((k) => k.id === kilnId) ?? state.kilns[0];
  const kx = kiln ? kiln.x : ringerPlayer.hero.x;
  const ky = kiln ? kiln.y : ringerPlayer.hero.y;

  // Bell shockwave hurls enemies outward and clears all active hazard rings
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    const dx = e.x - kx;
    const dy = e.y - ky;
    const d = detHypot(dx, dy) || 1;
    const force = e.role === 'boss' ? 140 : e.role === 'heavy' ? 220 : 340;
    e.vx = cleanZero(e.vx + (dx / d) * force);
    e.vy = cleanZero(e.vy + (dy / d) * force);
    if (e.role === 'heavy' && e.intent === 'windup') {
      e.intent = 'stagger';
      e.windupTicks = 0;
      e.recoverTicks = 60;
    }
  }
  state.hazards = [];

  const prevTier = state.kilnTier;
  state.kilnTier += 1;
  state.kilnHot = false;
  state.kilnHeat01 = 0;
  state.kilnCrisisContributed = false;
  for (let i = 0; i < state.kilns.length; i += 1) {
    state.kilns[i]!.dwellTicks = 0;
  }

  pushSimEvent(state, {
    type: 'kiln_ring',
    tick: state.tick,
    ownerPlayerId: ringerPlayer.playerId,
    kilnId,
    x: kx,
    y: ky,
    radius: 240,
    kilnTier: state.kilnTier,
  });

  const rollCost = getKilnRollCost(state.kilnTier);

  for (let pi = 0; pi < state.players.length; pi += 1) {
    const player = state.players[pi]!;
    // Mend Hero cracks, revive downed co-op teammates, and restore all shattered guardians
    player.alive = true;
    player.lossCause = null;
    player.hero.crackCount = 0;
    player.hero.invulnTicks = 60;
    for (let gi = 0; gi < player.guardians.length; gi += 1) {
      const g = player.guardians[gi]!;
      g.cracks = 0;
      g.shattered = false;
      g.invulnTicks = 0;
      g.reformTicksRemaining = 0;
    }

    const stipend = computeKilnStipend(state.economyMode, prevTier, player.gold);
    player.gold += stipend.total;

    let openCards: KilnOfferCard[];
    if (
      player.kilnLocked &&
      player.kilnSavedCards !== null &&
      player.kilnSavedCards.some((c) => c !== null)
    ) {
      // Preserve ONLY unbought cards (lockedFromPrev: true); refill sold slots freshly (lockedFromPrev: false)
      openCards = [];
      for (let slot = 0; slot < 5; slot += 1) {
        const saved = player.kilnSavedCards[slot] ?? null;
        if (saved !== null) {
          openCards.push({
            kind: saved.kind,
            pieces: saved.pieces,
            cost: saved.cost,
            sold: false,
            lockedFromPrev: true,
          });
        } else {
          const fresh = dealKilnOffers(rng, player, state.kilnTier, 1)[0]!;
          fresh.lockedFromPrev = false;
          fresh.sold = false;
          openCards.push(fresh);
        }
      }
    } else {
      openCards = dealKilnOffers(rng, player, state.kilnTier, 5);
    }

    // Automatically unlock upon arrival so players never stay accidentally frozen!
    player.kilnLocked = false;
    player.kilnSavedCards = null;
    player.pendingKiln = {
      tier: state.kilnTier,
      cards: openCards,
      locked: false,
      rollCost,
      stipendBase: stipend.baseStipend,
      interestBonus: stipend.interestBonus,
      kilnId,
    };
  }

  state.phase = 'kiln';
}

function findFirstEmptySideboardIndex(player: PlayerState): number {
  for (let i = 0; i < player.sideboard.length; i += 1) {
    if (player.sideboard[i]?.kind === 'empty') return i;
  }
  return -1;
}

export function mountPayloadOnTarget(
  player: PlayerState,
  payloadId: PayloadId,
  target: DraftTargetRef,
  replacePayloadIndex?: number,
): boolean {
  if (target.kind === 'sideboard') {
    const slot = player.sideboard[target.sideboardIndex];
    if (!slot) return false;
    if (slot.kind === 'empty' || slot.kind === 'payload') {
      player.sideboard[target.sideboardIndex] = { kind: 'payload', payloadId };
      return true;
    }
    return false;
  }

  if (target.kind === 'hero') {
    const heroPayloads = player.hero.payloads;
    if (heroPayloads.length < 1) {
      heroPayloads.push(payloadId);
      return true;
    }
    const old = heroPayloads[0]!;
    const emptySb = findFirstEmptySideboardIndex(player);
    if (emptySb >= 0 && replacePayloadIndex === undefined) {
      player.sideboard[emptySb] = { kind: 'payload', payloadId: old };
    }
    heroPayloads[0] = payloadId;
    return true;
  }

  const g = player.guardians[target.slotIndex];
  if (!g) return false;
  if (g.payloads.length < g.maxPayloadSlots) {
    g.payloads.push(payloadId);
    return true;
  }
  const repIdx =
    replacePayloadIndex !== undefined &&
    replacePayloadIndex >= 0 &&
    replacePayloadIndex < g.payloads.length
      ? replacePayloadIndex
      : 0;
  const displaced = g.payloads[repIdx]!;
  if (replacePayloadIndex === undefined) {
    const emptySb = findFirstEmptySideboardIndex(player);
    if (emptySb >= 0) {
      player.sideboard[emptySb] = { kind: 'payload', payloadId: displaced };
    }
  }
  g.payloads[repIdx] = payloadId;
  return true;
}

/**
 * Atomic sideboard payload mount/swap: validates target completely BEFORE modifying
 * the sideboard slot. If replacing an occupied Hero/Guardian slot, swaps the displaced
 * payload directly back into `sideboardIndex` with ZERO silent deletion.
 */
function atomicSideboardMountPayload(
  player: PlayerState,
  sideboardIndex: number,
  target: DraftTargetRef,
  replacePayloadIndex?: number,
): boolean {
  const sb = player.sideboard[sideboardIndex];
  if (!sb || sb.kind !== 'payload') return false;
  const mounted = sb.payloadId;

  if (target.kind === 'sideboard') {
    if (target.sideboardIndex === sideboardIndex) return false;
    const dest = player.sideboard[target.sideboardIndex];
    if (!dest) return false;
    if (dest.kind === 'empty') {
      player.sideboard[target.sideboardIndex] = { kind: 'payload', payloadId: mounted };
      player.sideboard[sideboardIndex] = { kind: 'empty' };
      return true;
    }
    if (dest.kind === 'payload') {
      const displaced = dest.payloadId;
      player.sideboard[target.sideboardIndex] = { kind: 'payload', payloadId: mounted };
      player.sideboard[sideboardIndex] = { kind: 'payload', payloadId: displaced };
      return true;
    }
    return false;
  }

  if (target.kind === 'hero') {
    const heroPayloads = player.hero.payloads;
    if (heroPayloads.length < 1) {
      heroPayloads.push(mounted);
      player.sideboard[sideboardIndex] = { kind: 'empty' };
      return true;
    }
    const displaced = heroPayloads[0]!;
    heroPayloads[0] = mounted;
    player.sideboard[sideboardIndex] = { kind: 'payload', payloadId: displaced };
    return true;
  }

  // target.kind === 'guardian'
  const g = player.guardians[target.slotIndex];
  if (!g) return false;
  if (g.payloads.length < g.maxPayloadSlots) {
    g.payloads.push(mounted);
    player.sideboard[sideboardIndex] = { kind: 'empty' };
    return true;
  }
  const repIdx =
    replacePayloadIndex !== undefined &&
    replacePayloadIndex >= 0 &&
    replacePayloadIndex < g.payloads.length
      ? replacePayloadIndex
      : 0;
  const displaced = g.payloads[repIdx]!;
  g.payloads[repIdx] = mounted;
  player.sideboard[sideboardIndex] = { kind: 'payload', payloadId: displaced };
  return true;
}

function upgradeGuardianPieces(
  state: SimState,
  player: PlayerState,
  g: GuardianState,
  addPieces: number,
  costPaid: number,
): void {
  if (g.pieces >= 3) return;
  g.pieces = detClamp(g.pieces + addPieces, 1, 3);
  g.investedGold += costPaid;
  const def = GUARDIAN_CATALOG[g.kind];
  g.maxPayloadSlots = g.pieces >= 2 ? 2 : 1;
  g.maxCracks = def.maxCracks + (g.pieces >= 3 ? 2 : g.pieces === 2 ? 1 : 0);
  g.cracks = 0;
  g.shattered = false;
  g.reformTicksRemaining = 0;

  if (g.pieces >= 3 && !g.gilded) {
    g.gilded = true;
    player.totalGildFused += 1;
    pushSimEvent(state, {
      type: 'gild_fuse',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: g.kind,
      x: g.x,
      y: g.y,
      radius: 118,
    });
  } else {
    pushSimEvent(state, {
      type: 'kiln_action',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      action: 'buy',
    });
  }
}

function transferOrphanedPayloads(player: PlayerState, payloads: readonly PayloadId[]): void {
  for (let i = 0; i < payloads.length; i += 1) {
    const pid = payloads[i]!;
    const openActive = player.guardians.find((g) => g.payloads.length < g.maxPayloadSlots);
    if (openActive) {
      openActive.payloads.push(pid);
      continue;
    }
    if (player.hero.payloads.length < 1) {
      player.hero.payloads.push(pid);
      continue;
    }
    const emptySb = findFirstEmptySideboardIndex(player);
    if (emptySb >= 0) {
      player.sideboard[emptySb] = { kind: 'payload', payloadId: pid };
      continue;
    }
    if (player.guardians[0]) {
      player.guardians[0].payloads.push(pid);
    } else {
      player.hero.payloads.push(pid);
    }
  }
}

export function closePlayerKiln(state: SimState, player: PlayerState): void {
  const tray = player.pendingKiln;
  if (!tray) return;
  if (player.kilnLocked && tray.cards.some((c) => !c.sold)) {
    player.kilnSavedCards = tray.cards.map((c) =>
      c.sold ? null : { kind: c.kind, pieces: c.pieces, cost: c.cost, sold: false, lockedFromPrev: false },
    );
  } else {
    player.kilnLocked = false;
    player.kilnSavedCards = null;
  }
  player.pendingKiln = null;
  player.kilnBreatherTicks = 60;
  pushSimEvent(state, {
    type: 'kiln_action',
    tick: state.tick,
    ownerPlayerId: player.playerId,
    action: 'close',
  });
}

export function applyDraftCommand(
  state: SimState,
  player: PlayerState,
  cmd: DraftCommand,
  rng: { state: number },
): void {
  if (state.phase === 'level_up' && player.pendingLevelUp !== null) {
    const tray = player.pendingLevelUp;
    if (cmd.type === 'shard_reroll') {
      if (player.shards < ECONOMY_RULES.shardRerollCost) return;
      if (cmd.cardIndex < 0 || cmd.cardIndex >= tray.cards.length) return;
      const others = tray.cards.filter((_, i) => i !== cmd.cardIndex);
      const nextCard = dealDistinctPayloads(rng, 1, [tray.cards[cmd.cardIndex]!, ...others])[0];
      if (!nextCard) return;
      player.shards -= ECONOMY_RULES.shardRerollCost;
      player.totalShardsSpent += 1;
      tray.cards[cmd.cardIndex] = nextCard;
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'shard_reroll',
      });
      return;
    }
    if (cmd.type === 'level_pick') {
      const payloadId = tray.cards[cmd.cardIndex];
      if (!payloadId) return;
      const ok = mountPayloadOnTarget(player, payloadId, cmd.target, cmd.replacePayloadIndex);
      if (!ok) {
        const emptySb = findFirstEmptySideboardIndex(player);
        if (emptySb >= 0) {
          player.sideboard[emptySb] = { kind: 'payload', payloadId };
        } else if (player.guardians[0]) {
          player.guardians[0].payloads[0] = payloadId;
        } else {
          player.hero.payloads = [payloadId];
        }
      }
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'buy',
      });
      player.pendingLevelUp = null;
      if (player.pendingLevelUps > 0) {
        openNextLevelUp(state, player, rng);
      }
    }
    return;
  }

  if (state.phase === 'kiln' && player.pendingKiln !== null) {
    const tray = player.pendingKiln;

    const syncSavedSnapshot = (): void => {
      if (tray.locked) {
        if (tray.cards.some((c) => !c.sold)) {
          player.kilnSavedCards = tray.cards.map((c) =>
            c.sold
              ? null
              : { kind: c.kind, pieces: c.pieces, cost: c.cost, sold: false, lockedFromPrev: false },
          );
        } else {
          player.kilnLocked = false;
          tray.locked = false;
          player.kilnSavedCards = null;
        }
      }
    };

    const markSlotSold = (cardIndex: number): void => {
      const slot = tray.cards[cardIndex];
      if (!slot) return;
      // Unlocked AND locked buys mark ONLY the bought slot `sold: true` (preserving the other 4 cards!)
      slot.sold = true;
      slot.lockedFromPrev = false;
      syncSavedSnapshot();
    };

    if (cmd.type === 'kiln_close') {
      closePlayerKiln(state, player);
      return;
    }

    if (cmd.type === 'kiln_toggle_lock') {
      const nextLock = !player.kilnLocked;
      if (nextLock && !tray.cards.some((c) => !c.sold)) return;
      player.kilnLocked = nextLock;
      tray.locked = nextLock;
      if (nextLock) {
        syncSavedSnapshot();
      } else {
        player.kilnSavedCards = null;
      }
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: nextLock ? 'lock' : 'unlock',
      });
      return;
    }

    if (cmd.type === 'kiln_roll') {
      if (player.gold < tray.rollCost) return;
      player.gold -= tray.rollCost;
      player.kilnLocked = false;
      tray.locked = false;
      player.kilnSavedCards = null;
      tray.cards = dealKilnOffers(rng, player, tray.tier, 5);
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'roll',
      });
      return;
    }

    if (cmd.type === 'shard_reroll') {
      if (player.shards < ECONOMY_RULES.shardRerollCost) return;
      if (cmd.cardIndex < 0 || cmd.cardIndex >= tray.cards.length) return;
      const current = tray.cards[cmd.cardIndex]!;
      if (current.sold) return;
      const others = tray.cards
        .filter((c, i) => i !== cmd.cardIndex && !c.sold)
        .map((c) => c.kind);
      const nextOffer = dealKilnOffers(rng, player, tray.tier, 1, [current.kind, ...others])[0];
      if (!nextOffer) return;
      player.shards -= ECONOMY_RULES.shardRerollCost;
      player.totalShardsSpent += 1;
      tray.cards[cmd.cardIndex] = nextOffer;
      syncSavedSnapshot();
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'shard_reroll',
      });
      return;
    }

    if (cmd.type === 'kiln_sell_guardian') {
      if (cmd.source === 'sideboard') {
        const sb = player.sideboard[cmd.index];
        if (!sb || sb.kind !== 'guardian') return;
        const sold = sb.guardian;
        player.sideboard[cmd.index] = { kind: 'empty' };
        player.gold += sold.investedGold;
        transferOrphanedPayloads(player, sold.payloads);
        player.totalPivots += 1;
        pushSimEvent(state, {
          type: 'kiln_action',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          action: 'sell',
        });
        return;
      }
      // Hard invariant: never allow selling the last active guardian (0-band soft-lock guard)
      if (player.guardians.length <= 1) return;
      if (cmd.index < 0 || cmd.index >= player.guardians.length) return;
      const removed = player.guardians[cmd.index]!;
      player.guardians.splice(cmd.index, 1);
      rebalanceGuardianSlots(player.guardians);
      player.gold += removed.investedGold;
      transferOrphanedPayloads(player, removed.payloads);
      player.totalPivots += 1;
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'sell',
      });
      return;
    }

    if (cmd.type === 'line_swap') {
      const a = cmd.indexA;
      const b = cmd.indexB;
      if (
        a === b ||
        a < 0 ||
        b < 0 ||
        a >= player.guardians.length ||
        b >= player.guardians.length
      ) {
        return;
      }
      const ga = player.guardians[a]!;
      const gb = player.guardians[b]!;
      player.guardians[a] = gb;
      player.guardians[b] = ga;
      rebalanceGuardianSlots(player.guardians);
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'swap',
      });
      return;
    }

    if (cmd.type === 'sideboard_swap_guardian') {
      const sb = player.sideboard[cmd.sideboardIndex];
      const active = player.guardians[cmd.activeSlotIndex];
      if (!sb || sb.kind !== 'guardian' || !active) return;
      const reserve = sb.guardian;
      const transferPayloads = [...active.payloads];
      const newActive = createGuardianEntity(
        state.nextEntityId++,
        player.playerId,
        active.slotIndex,
        reserve.kind,
        player.hero.x,
        player.hero.y,
        active.baseAngle,
        reserve.pieces,
        transferPayloads.length > 0 ? transferPayloads : [...reserve.payloads],
        reserve.investedGold,
      );
      player.guardians[cmd.activeSlotIndex] = newActive;
      player.sideboard[cmd.sideboardIndex] = {
        kind: 'guardian',
        guardian: {
          kind: active.kind,
          pieces: active.pieces,
          investedGold: active.investedGold,
          gilded: active.gilded,
          payloads: transferPayloads.length > 0 ? [...reserve.payloads] : [],
        },
      };
      player.totalPivots += 1;
      rebalanceGuardianSlots(player.guardians);
      pushSimEvent(state, {
        type: 'kiln_action',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        action: 'swap',
      });
      return;
    }

    if (cmd.type === 'sideboard_mount_payload') {
      const ok = atomicSideboardMountPayload(
        player,
        cmd.sideboardIndex,
        cmd.target,
        cmd.replacePayloadIndex,
      );
      if (ok) {
        pushSimEvent(state, {
          type: 'kiln_action',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          action: 'swap',
        });
      }
      return;
    }

    if (cmd.type === 'kiln_buy') {
      const card = tray.cards[cmd.cardIndex];
      if (!card || card.sold) return;
      if (player.gold < card.cost) return;

      // 1. Owned active guardian -> merge pieces without duplicate body!
      const activeMatch = player.guardians.find((g) => g.kind === card.kind);
      if (activeMatch) {
        if (activeMatch.pieces >= 3) return;
        player.gold -= card.cost;
        upgradeGuardianPieces(state, player, activeMatch, card.pieces, card.cost);
        markSlotSold(cmd.cardIndex);
        return;
      }

      // 2. Owned sideboard guardian -> merge pieces cleanly!
      const sbMatch = player.sideboard.find(
        (s) => s.kind === 'guardian' && s.guardian.kind === card.kind,
      );
      if (sbMatch && sbMatch.kind === 'guardian') {
        if (sbMatch.guardian.pieces >= 3) return;
        player.gold -= card.cost;
        sbMatch.guardian.pieces = detClamp(sbMatch.guardian.pieces + card.pieces, 1, 3);
        sbMatch.guardian.investedGold += card.cost;
        if (sbMatch.guardian.pieces >= 3 && !sbMatch.guardian.gilded) {
          sbMatch.guardian.gilded = true;
          player.totalGildFused += 1;
          pushSimEvent(state, {
            type: 'gild_fuse',
            tick: state.tick,
            ownerPlayerId: player.playerId,
            guardianId: -1,
            guardianKind: sbMatch.guardian.kind,
            x: player.hero.x,
            y: player.hero.y,
            radius: 100,
          });
        } else {
          pushSimEvent(state, {
            type: 'kiln_action',
            tick: state.tick,
            ownerPlayerId: player.playerId,
            action: 'buy',
          });
        }
        markSlotSold(cmd.cardIndex);
        return;
      }

      // 3. Unowned guardian: deploy if band < 4 and not explicitly sent to sideboard
      if (player.guardians.length < ECONOMY_RULES.maxActiveBandSize && !cmd.toSideboard) {
        player.gold -= card.cost;
        const g = createGuardianEntity(
          state.nextEntityId++,
          player.playerId,
          player.guardians.length,
          card.kind,
          player.hero.x,
          player.hero.y,
          -DET_PI * 0.25,
          card.pieces,
          [],
          card.cost,
        );
        player.guardians.push(g);
        rebalanceGuardianSlots(player.guardians);
        pushSimEvent(state, {
          type: 'kiln_action',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          action: 'buy',
        });
        markSlotSold(cmd.cardIndex);
        return;
      }

      // 4. Band full: explicit pivot with lossless refund + 100% payload transfer!
      if (cmd.replaceSlotIndex !== undefined && player.guardians[cmd.replaceSlotIndex]) {
        const replaced = player.guardians[cmd.replaceSlotIndex]!;
        player.gold -= card.cost;
        player.gold += replaced.investedGold;
        const newcomer = createGuardianEntity(
          state.nextEntityId++,
          player.playerId,
          replaced.slotIndex,
          card.kind,
          player.hero.x,
          player.hero.y,
          replaced.baseAngle,
          card.pieces,
          [...replaced.payloads],
          card.cost,
        );
        player.guardians[cmd.replaceSlotIndex] = newcomer;
        player.totalPivots += 1;
        rebalanceGuardianSlots(player.guardians);
        pushSimEvent(state, {
          type: 'kiln_action',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          action: 'buy',
        });
        markSlotSold(cmd.cardIndex);
        return;
      }

      // 5. Fallback: stash into first empty sideboard slot
      const emptySb = findFirstEmptySideboardIndex(player);
      if (emptySb >= 0) {
        player.gold -= card.cost;
        player.sideboard[emptySb] = {
          kind: 'guardian',
          guardian: {
            kind: card.kind,
            pieces: card.pieces,
            investedGold: card.cost,
            gilded: false,
            payloads: [],
          },
        };
        pushSimEvent(state, {
          type: 'kiln_action',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          action: 'buy',
        });
        markSlotSold(cmd.cardIndex);
      }
    }
  }
}
