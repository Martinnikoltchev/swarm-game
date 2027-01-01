import {
  FNV1A_OFFSET_BASIS,
  hashBool,
  hashFloat64,
  hashInt32,
  hashString,
  hashToHex,
} from './math-det.js';
import type { KilnOfferCard, PlayerState, SimState } from './types.js';

function hashKilnCard(h: number, card: KilnOfferCard | null): number {
  let out = hashBool(h, card !== null);
  if (card === null) return out;
  out = hashString(out, card.kind);
  out = hashInt32(out, card.pieces);
  out = hashInt32(out, card.cost);
  out = hashBool(out, card.sold);
  out = hashBool(out, card.lockedFromPrev);
  return out;
}

function hashPlayerState(h: number, p: PlayerState): number {
  let out = hashInt32(h, p.playerId);
  out = hashString(out, p.bandId);
  out = hashBool(out, p.alive);
  out = hashString(out, p.lossCause ?? 'none');

  const hero = p.hero;
  out = hashInt32(out, hero.id);
  out = hashInt32(out, hero.ownerPlayerId);
  out = hashFloat64(out, hero.x);
  out = hashFloat64(out, hero.y);
  out = hashFloat64(out, hero.vx);
  out = hashFloat64(out, hero.vy);
  out = hashFloat64(out, hero.radius);
  out = hashFloat64(out, hero.facingX);
  out = hashFloat64(out, hero.facingY);
  out = hashInt32(out, hero.crackCount);
  out = hashInt32(out, hero.maxCracks);
  out = hashInt32(out, hero.invulnTicks);
  out = hashInt32(out, hero.strikeCooldownTicks);
  out = hashInt32(out, hero.payloads.length);
  for (let i = 0; i < hero.payloads.length; i += 1) {
    out = hashString(out, hero.payloads[i]!);
  }

  out = hashInt32(out, p.guardians.length);
  for (let i = 0; i < p.guardians.length; i += 1) {
    const g = p.guardians[i]!;
    out = hashInt32(out, g.id);
    out = hashInt32(out, g.ownerPlayerId);
    out = hashInt32(out, g.slotIndex);
    out = hashString(out, g.kind);
    out = hashString(out, g.label);
    out = hashString(out, g.glaze);
    out = hashInt32(out, g.pieces);
    out = hashInt32(out, g.investedGold);
    out = hashBool(out, g.gilded);
    out = hashInt32(out, g.maxPayloadSlots);
    out = hashInt32(out, g.payloads.length);
    for (let j = 0; j < g.payloads.length; j += 1) {
      out = hashString(out, g.payloads[j]!);
    }
    out = hashFloat64(out, g.x);
    out = hashFloat64(out, g.y);
    out = hashFloat64(out, g.baseAngle);
    out = hashFloat64(out, g.orbitRadius);
    out = hashFloat64(out, g.radius);
    out = hashFloat64(out, g.facingX);
    out = hashFloat64(out, g.facingY);
    out = hashBool(out, g.lit);
    out = hashFloat64(out, g.chargeFraction);
    out = hashInt32(out, g.cracks);
    out = hashInt32(out, g.maxCracks);
    out = hashInt32(out, g.invulnTicks);
    out = hashBool(out, g.shattered);
    out = hashInt32(out, g.reformTicksRemaining);
    out = hashInt32(out, g.reformMaxTicks);
    out = hashInt32(out, g.autoCooldownTicks);
    out = hashInt32(out, g.lastStrikeTick);
  }

  out = hashFloat64(out, p.chorusCharge);
  out = hashInt32(out, p.chorusLitCount);
  out = hashInt32(out, p.flatCooldownTicks);
  out = hashInt32(out, p.flatCooldownMaxTicks);
  out = hashInt32(out, p.lastStrikeTick);
  out = hashInt32(out, p.lastStrikeLitCount);
  out = hashInt32(out, p.level);
  out = hashInt32(out, p.xp);
  out = hashInt32(out, p.nextLevelXp);
  out = hashInt32(out, p.pendingLevelUps);
  out = hashInt32(out, p.gold);
  out = hashInt32(out, p.shards);
  out = hashBool(out, p.kilnLocked);
  out = hashBool(out, p.kilnSavedCards !== null);
  if (p.kilnSavedCards !== null) {
    out = hashInt32(out, p.kilnSavedCards.length);
    for (let i = 0; i < p.kilnSavedCards.length; i += 1) {
      out = hashKilnCard(out, p.kilnSavedCards[i] ?? null);
    }
  }
  out = hashInt32(out, p.kilnBreatherTicks);

  out = hashBool(out, p.pendingLevelUp !== null);
  if (p.pendingLevelUp !== null) {
    out = hashInt32(out, p.pendingLevelUp.level);
    out = hashInt32(out, p.pendingLevelUp.cards.length);
    for (let i = 0; i < p.pendingLevelUp.cards.length; i += 1) {
      out = hashString(out, p.pendingLevelUp.cards[i]!);
    }
  }

  out = hashBool(out, p.pendingKiln !== null);
  if (p.pendingKiln !== null) {
    out = hashInt32(out, p.pendingKiln.tier);
    out = hashBool(out, p.pendingKiln.locked);
    out = hashInt32(out, p.pendingKiln.rollCost);
    out = hashInt32(out, p.pendingKiln.stipendBase);
    out = hashInt32(out, p.pendingKiln.interestBonus);
    out = hashInt32(out, p.pendingKiln.kilnId);
    out = hashInt32(out, p.pendingKiln.cards.length);
    for (let i = 0; i < p.pendingKiln.cards.length; i += 1) {
      out = hashKilnCard(out, p.pendingKiln.cards[i]!);
    }
  }

  out = hashInt32(out, p.sideboard.length);
  for (let i = 0; i < p.sideboard.length; i += 1) {
    const s = p.sideboard[i]!;
    out = hashString(out, s.kind);
    if (s.kind === 'payload') {
      out = hashString(out, s.payloadId);
    } else if (s.kind === 'guardian') {
      out = hashString(out, s.guardian.kind);
      out = hashInt32(out, s.guardian.pieces);
      out = hashInt32(out, s.guardian.investedGold);
      out = hashBool(out, s.guardian.gilded);
      out = hashInt32(out, s.guardian.payloads.length);
      for (let j = 0; j < s.guardian.payloads.length; j += 1) {
        out = hashString(out, s.guardian.payloads[j]!);
      }
    }
  }

  out = hashInt32(out, p.totalStrikes);
  out = hashInt32(out, p.totalHeavyInterrupts);
  out = hashInt32(out, p.totalGuardiansShattered);
  out = hashInt32(out, p.totalGildFused);
  out = hashInt32(out, p.totalPivots);
  out = hashInt32(out, p.totalShardsSpent);
  out = hashInt32(out, p.totalCombos);
  out = hashInt32(out, p.totalPillarEchoes);

  return out;
}

/**
 * Canonical deterministic FNV-1a 32-bit digest over every authoritative persistent
 * simulation field of `SimState`. Zero cosmetic fields or ephemeral event noise.
 */
export function computeStateHash(state: SimState): string {
  let h = FNV1A_OFFSET_BASIS;
  h = hashString(h, state.protocolHash);
  h = hashInt32(h, state.tick);
  h = hashInt32(h, state.elapsedTicks);
  h = hashInt32(h, state.seed);
  h = hashInt32(h, state.rngState);
  h = hashString(h, state.phase);
  h = hashInt32(h, state.localPlayerId);
  h = hashString(h, state.chorusMode);
  h = hashString(h, state.economyMode);
  h = hashInt32(h, state.startingGuardians);
  h = hashInt32(h, state.bossPreHeatSec);
  h = hashInt32(h, state.bossArrivalSec);
  h = hashBool(h, state.bossPreHeatTriggered);
  h = hashBool(h, state.bossSpawned);
  h = hashBool(h, state.bossDefeated);
  h = hashInt32(h, state.nextEntityId);
  h = hashInt32(h, state.hitStopTicks);
  h = hashInt32(h, state.totalDefeated);
  h = hashInt32(h, state.totalCrisisKilns);
  h = hashString(h, state.lossCause ?? 'none');
  h = hashInt32(h, state.swarmerSpawnTimerTicks);
  h = hashInt32(h, state.throwerSpawnTimerTicks);
  h = hashInt32(h, state.heavySpawnTimerTicks);
  h = hashInt32(h, state.kilnTier);
  h = hashFloat64(h, state.kilnHeat01);
  h = hashBool(h, state.kilnHot);
  h = hashBool(h, state.kilnCrisisContributed);

  h = hashInt32(h, state.players.length);
  for (let i = 0; i < state.players.length; i += 1) {
    h = hashPlayerState(h, state.players[i]!);
  }

  h = hashInt32(h, state.kilns.length);
  for (let i = 0; i < state.kilns.length; i += 1) {
    const k = state.kilns[i]!;
    h = hashInt32(h, k.id);
    h = hashFloat64(h, k.x);
    h = hashFloat64(h, k.y);
    h = hashFloat64(h, k.radius);
    h = hashInt32(h, k.dwellTicks);
  }

  h = hashInt32(h, state.pillars.length);
  for (let i = 0; i < state.pillars.length; i += 1) {
    const p = state.pillars[i]!;
    h = hashInt32(h, p.id);
    h = hashFloat64(h, p.x);
    h = hashFloat64(h, p.y);
    h = hashFloat64(h, p.radius);
    h = hashInt32(h, p.cooldownTicks);
  }

  h = hashInt32(h, state.drops.length);
  for (let i = 0; i < state.drops.length; i += 1) {
    const d = state.drops[i]!;
    h = hashInt32(h, d.id);
    h = hashString(h, d.kind);
    h = hashFloat64(h, d.x);
    h = hashFloat64(h, d.y);
    h = hashInt32(h, d.amount);
    h = hashInt32(h, d.ageTicks);
  }

  h = hashInt32(h, state.enemies.length);
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    h = hashInt32(h, e.id);
    h = hashString(h, e.role);
    h = hashFloat64(h, e.x);
    h = hashFloat64(h, e.y);
    h = hashFloat64(h, e.vx);
    h = hashFloat64(h, e.vy);
    h = hashFloat64(h, e.radius);
    h = hashInt32(h, e.hp);
    h = hashInt32(h, e.maxHp);
    h = hashFloat64(h, e.facingX);
    h = hashFloat64(h, e.facingY);
    h = hashString(h, e.intent);
    h = hashInt32(h, e.actionCooldownTicks);
    h = hashInt32(h, e.windupTicks);
    h = hashInt32(h, e.windupMaxTicks);
    h = hashInt32(h, e.recoverTicks);
    h = hashInt32(h, e.targetPlayerId ?? -1);
    h = hashInt32(h, e.targetGuardianId ?? -1);
    h = hashFloat64(h, e.targetX);
    h = hashFloat64(h, e.targetY);
    h = hashInt32(h, e.attackPattern);
    h = hashBool(h, e.shardInterruptDropped);
    h = hashInt32(h, e.bossBreakPhase);
    h = hashInt32(h, e.resinTicks);
    h = hashInt32(h, e.emberTicks);
    h = hashInt32(h, e.tideTicks);
    h = hashInt32(h, e.brittleTicks);
    h = hashInt32(h, e.seedCount);
    h = hashInt32(h, e.seedTickCooldown);
  }

  h = hashInt32(h, state.hazards.length);
  for (let i = 0; i < state.hazards.length; i += 1) {
    const hz = state.hazards[i]!;
    h = hashInt32(h, hz.id);
    h = hashInt32(h, hz.sourceEnemyId);
    h = hashFloat64(h, hz.x);
    h = hashFloat64(h, hz.y);
    h = hashFloat64(h, hz.radius);
    h = hashInt32(h, hz.ageTicks);
    h = hashInt32(h, hz.maxAgeTicks);
    h = hashBool(h, hz.fromBoss);
  }

  return hashToHex(h);
}
