import { COMBAT_CONSTANTS, ECONOMY_RULES, getKilnRollCost } from './catalog.js';
import { cloneKilnCard, cloneSideboardSlot } from './draft.js';
import { detClamp, detHypot, detMax } from './math-det.js';
import { SIM_ARENA_HALF_HEIGHT, SIM_ARENA_HALF_WIDTH, SIM_FIXED_DT } from './protocol.js';
import type {
  PlayerState,
  RenderPlayerState,
  RenderState,
  SimState,
} from './types.js';

function projectPlayerState(state: SimState, p: PlayerState): RenderPlayerState {
  let standingSlots = 0;
  for (let i = 0; i < p.guardians.length; i += 1) {
    if (!p.guardians[i]!.shattered) standingSlots += 1;
  }
  const totalSlots = detMax(1, standingSlots);
  // Lone standing guardian (`standingSlots >= 1`) counts as full remaining Chorus
  const readyFull =
    state.chorusMode === 'chorus' && standingSlots >= 1 && p.chorusLitCount >= standingSlots;
  const flatProgress01 =
    state.chorusMode === 'flat_cooldown'
      ? detClamp(1 - p.flatCooldownTicks / detMax(1, p.flatCooldownMaxTicks), 0, 1)
      : 0;
  const rollCost = p.pendingKiln ? p.pendingKiln.rollCost : getKilnRollCost(state.kilnTier);

  return {
    playerId: p.playerId,
    bandId: p.bandId,
    alive: p.alive,
    lossCause: p.lossCause,
    hero: {
      id: p.hero.id,
      ownerPlayerId: p.hero.ownerPlayerId,
      x: p.hero.x,
      y: p.hero.y,
      radius: p.hero.radius,
      facingX: p.hero.facingX,
      facingY: p.hero.facingY,
      crackCount: p.hero.crackCount,
      maxCracks: p.hero.maxCracks,
      invuln01:
        p.hero.invulnTicks > 0
          ? detClamp(p.hero.invulnTicks / COMBAT_CONSTANTS.heroInvulnTicks, 0, 1)
          : 0,
      payloads: [...p.hero.payloads],
    },
    guardians: p.guardians.map((g) => ({
      id: g.id,
      ownerPlayerId: g.ownerPlayerId,
      slotIndex: g.slotIndex,
      kind: g.kind,
      label: g.label,
      glaze: g.glaze,
      pieces: g.pieces,
      investedGold: g.investedGold,
      gilded: g.gilded,
      maxPayloadSlots: g.maxPayloadSlots,
      payloads: [...g.payloads],
      x: g.x,
      y: g.y,
      radius: g.radius,
      facingX: g.facingX,
      facingY: g.facingY,
      lit: g.lit,
      chargeFraction: g.chargeFraction,
      cracks: g.cracks,
      maxCracks: g.maxCracks,
      invuln01:
        g.invulnTicks > 0
          ? detClamp(g.invulnTicks / COMBAT_CONSTANTS.guardianInvulnTicks, 0, 1)
          : 0,
      shattered: g.shattered,
      reformProgress01: g.shattered
        ? detClamp(1 - g.reformTicksRemaining / detMax(1, g.reformMaxTicks), 0, 1)
        : 1,
    })),
    chorus: {
      mode: state.chorusMode,
      charge01:
        state.chorusMode === 'chorus'
          ? standingSlots > 0
            ? detClamp(p.chorusCharge / totalSlots, 0, 1)
            : 0
          : flatProgress01,
      litCount: p.chorusLitCount,
      totalSlots: p.guardians.length,
      standingSlots,
      readyFull,
      flatReady: state.chorusMode === 'flat_cooldown' && p.flatCooldownTicks === 0,
      flatProgress01,
      lastStrikeTick: p.lastStrikeTick,
    },
    economy: {
      level: p.level,
      xp: p.xp,
      nextLevelXp: p.nextLevelXp,
      gold: p.gold,
      shards: p.shards,
      kilnTier: state.kilnTier,
      kilnHeat01: state.kilnHeat01,
      kilnHot: state.kilnHot,
      kilnLocked: p.kilnLocked,
      canSellActive: p.guardians.length > 1,
      sellRefundPerPiece: ECONOMY_RULES.pieceCost,
      canAffordPiece: p.gold >= ECONOMY_RULES.pieceCost,
      needsRepair: p.hero.crackCount > 0 || p.guardians.some((g) => g.shattered),
      pieceCost: ECONOMY_RULES.pieceCost,
      bundleCost: ECONOMY_RULES.bundleCost,
      rollCost,
    },
    sideboard: p.sideboard.map(cloneSideboardSlot),
    pendingLevelUp: p.pendingLevelUp
      ? { level: p.pendingLevelUp.level, cards: [...p.pendingLevelUp.cards] }
      : null,
    pendingKiln: p.pendingKiln
      ? {
          tier: p.pendingKiln.tier,
          cards: p.pendingKiln.cards.map(cloneKilnCard),
          locked: p.pendingKiln.locked,
          rollCost: p.pendingKiln.rollCost,
          stipendBase: p.pendingKiln.stipendBase,
          interestBonus: p.pendingKiln.interestBonus,
          kilnId: p.pendingKiln.kilnId,
        }
      : null,
    hud: {
      totalStrikes: p.totalStrikes,
      totalDefeated: state.totalDefeated,
      totalHeavyInterrupts: p.totalHeavyInterrupts,
      totalGuardiansShattered: p.totalGuardiansShattered,
      totalGildFused: p.totalGildFused,
      level: p.level,
      lastStrikeLitCount: p.lastStrikeLitCount,
      lossCause: state.lossCause ?? p.lossCause,
    },
  };
}

/**
 * Pure renderer-agnostic projection from authoritative `SimState` to `RenderState`.
 * Includes full `players[]` + `localPlayerId` AND convenient top-level local-player projections,
 * plus this tick's authoritative `simEvents[]` so clients synthesize all cosmetics/audio purely.
 */
export function getRenderState(state: SimState, overrideLocalPlayerId?: number): RenderState {
  const requestedId = overrideLocalPlayerId ?? state.localPlayerId;
  const localIdx =
    requestedId >= 0 && requestedId < state.players.length ? requestedId : 0;
  const projectedPlayers = state.players.map((p) => projectPlayerState(state, p));
  const local = projectedPlayers[localIdx]!;
  const localHero = local.hero;
  const elapsedSec = state.elapsedTicks * SIM_FIXED_DT;
  const activeBoss = state.enemies.find((e) => e.role === 'boss');

  const enemyPosById = new Map<number, { x: number; y: number }>();
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i]!;
    enemyPosById.set(e.id, { x: e.x, y: e.y });
  }

  return {
    protocolHash: state.protocolHash,
    tick: state.tick,
    elapsedSec,
    phase: state.phase,
    simPhase: state.phase,
    localPlayerId: local.playerId,
    bandId: local.bandId,
    chorusMode: state.chorusMode,
    economyMode: state.economyMode,
    arena: {
      halfWidth: SIM_ARENA_HALF_WIDTH,
      halfHeight: SIM_ARENA_HALF_HEIGHT,
    },
    players: projectedPlayers,
    chorus: local.chorus,
    economy: local.economy,
    sideboard: local.sideboard,
    pendingLevelUp: local.pendingLevelUp,
    pendingKiln: local.pendingKiln,
    hero: local.hero,
    guardians: local.guardians,
    hud: local.hud,
    boss: {
      preHeatSec: state.bossPreHeatSec,
      arrivalSec: state.bossArrivalSec,
      progress01: state.bossSpawned
        ? 1
        : detClamp(elapsedSec / detMax(1, state.bossArrivalSec), 0, 1),
      spawned: state.bossSpawned,
      defeated: state.bossDefeated,
      hpRatio: activeBoss ? detClamp(activeBoss.hp / detMax(1, activeBoss.maxHp), 0, 1) : 0,
      armored: activeBoss ? activeBoss.bossBreakPhase < 2 && activeBoss.intent !== 'stagger' : false,
      staggered: activeBoss ? activeBoss.intent === 'stagger' : false,
      breakPhase: activeBoss ? activeBoss.bossBreakPhase : 0,
    },
    kilns: state.kilns.map((k) => ({
      id: k.id,
      x: k.x,
      y: k.y,
      radius: k.radius,
      heat01: state.kilnHeat01,
      hot: state.kilnHot,
      dwell01: detClamp(k.dwellTicks / COMBAT_CONSTANTS.kilnDwellTicks, 0, 1),
    })),
    pillars: state.pillars.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      radius: p.radius,
      ready01: detClamp(1 - p.cooldownTicks / COMBAT_CONSTANTS.pillarCooldownTicks, 0, 1),
    })),
    drops: state.drops.map((d) => ({
      id: d.id,
      kind: d.kind,
      x: d.x,
      y: d.y,
      amount: d.amount,
      ageTicks: d.ageTicks,
    })),
    enemies: state.enemies.map((e) => ({
      id: e.id,
      role: e.role,
      x: e.x,
      y: e.y,
      radius: e.radius,
      hpRatio: detClamp(e.hp / detMax(1, e.maxHp), 0, 1),
      facingX: e.facingX,
      facingY: e.facingY,
      intent: e.intent,
      windupProgress01:
        e.intent === 'windup'
          ? e.role === 'heavy' || e.role === 'boss'
            ? detClamp(e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
            : detClamp(1 - e.windupTicks / detMax(1, e.windupMaxTicks), 0, 1)
          : 0,
      targetPlayerId: e.targetPlayerId,
      targetGuardianId: e.targetGuardianId,
      targetX: e.targetX,
      targetY: e.targetY,
      attackPattern: e.attackPattern,
      interruptibleNow:
        local.chorus.readyFull &&
        (e.role === 'heavy' || e.role === 'boss') &&
        e.intent === 'windup' &&
        detHypot(e.x - localHero.x, e.y - localHero.y) <=
          COMBAT_CONSTANTS.heavyInterruptRange + e.radius,
      resin: e.resinTicks > 0,
      ember: e.emberTicks > 0,
      tide: e.tideTicks > 0,
      brittle: e.brittleTicks > 0,
      seedCount: e.seedCount,
    })),
    hazards: state.hazards.map((hz) => {
      const source = enemyPosById.get(hz.sourceEnemyId);
      return {
        id: hz.id,
        x: hz.x,
        y: hz.y,
        radius: hz.radius,
        progress01: detClamp(hz.ageTicks / detMax(1, hz.maxAgeTicks), 0, 1),
        sourceX: source ? source.x : null,
        sourceY: source ? source.y : null,
        fromBoss: hz.fromBoss,
      };
    }),
    simEvents: state.simEvents.map((ev) => ({ ...ev })),
  };
}
