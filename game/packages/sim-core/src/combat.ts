import { ARENA_PROPS, COMBAT_CONSTANTS, GUARDIAN_CATALOG } from './catalog.js';
import {
  cleanZero,
  detRoundInt,
  getGuardianAttackShapeForKind,
  pickNearestEnemy,
  pruneDefeatedEnemies,
  pushSimEvent,
  separateFromObstacles,
  spawnDrop,
} from './enemies.js';
import {
  DET_PI,
  detAbs,
  detAtan2,
  detClamp,
  detCos,
  detFloor,
  detHypot,
  detLerp,
  detMax,
  detMin,
  detNormalizeAngle,
  detSin,
} from './math-det.js';
import { SIM_ARENA_HALF_HEIGHT, SIM_ARENA_HALF_WIDTH, SIM_FIXED_DT } from './protocol.js';
import type {
  EnemyState,
  GuardianKind,
  GuardianState,
  PayloadId,
  PlayerState,
  SimState,
} from './types.js';

export function countPayload(payloads: readonly PayloadId[], id: PayloadId): number {
  let count = 0;
  for (let i = 0; i < payloads.length; i += 1) {
    if (payloads[i] === id) count += 1;
  }
  return count;
}

export function hasPayload(payloads: readonly PayloadId[], id: PayloadId): boolean {
  return countPayload(payloads, id) > 0;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return detHypot(px - x0, py - y0);
  const t = detClamp(((px - x0) * vx + (py - y0) * vy) / lenSq, 0, 1);
  return detHypot(px - (x0 + vx * t), py - (y0 + vy * t));
}

function scaleBossDamage(e: EnemyState, rawDmg: number): number {
  if (e.role !== 'boss') return rawDmg;
  if (e.intent === 'stagger') {
    return detMax(1, detRoundInt(rawDmg * 1.35));
  }
  if (e.bossBreakPhase < 2) {
    return detMax(1, detRoundInt(rawDmg * 0.75));
  }
  return rawDmg;
}

function triggerFlashKiln(
  state: SimState,
  player: PlayerState,
  cx: number,
  cy: number,
  potency: number,
): void {
  player.totalCombos += 1;
  const blastRadius = 86;
  pushSimEvent(state, {
    type: 'combo_trigger',
    tick: state.tick,
    ownerPlayerId: player.playerId,
    combo: 'flash_kiln',
    x: cx,
    y: cy,
    radius: blastRadius,
  });

  const baseBlastDmg = detRoundInt(4 * potency);
  for (let i = 0; i < state.enemies.length; i += 1) {
    const other = state.enemies[i]!;
    if (other.hp <= 0) continue;
    const d = detHypot(other.x - cx, other.y - cy);
    if (d <= blastRadius + other.radius) {
      const blastDmg = scaleBossDamage(other, baseBlastDmg);
      other.hp -= blastDmg;
      pushSimEvent(state, {
        type: 'enemy_hit',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        enemyId: other.id,
        role: other.role,
        x: other.x,
        y: other.y,
        damage: blastDmg,
        isAuto: false,
        isCrit: true,
      });
      const nx = d > 1e-4 ? (other.x - cx) / d : 1;
      const ny = d > 1e-4 ? (other.y - cy) / d : 0;
      const res = other.role === 'boss' ? 0.15 : other.role === 'heavy' ? 0.4 : 1;
      other.vx = cleanZero(other.vx + nx * 190 * res);
      other.vy = cleanZero(other.vy + ny * 190 * res);
    }
  }
}

/**
 * Applies all mounted payloads (scaling cleanly with countPayload for 2-slot guardians & Hero).
 * Note: Elemental combos (including Steam) NEVER interrupt Heavy windups — only full Chorus Strikes do!
 */
export function applyPayloadsToEnemy(
  state: SimState,
  player: PlayerState,
  e: EnemyState,
  payloads: readonly PayloadId[],
  isChorusStrike: boolean,
  isGilded: boolean,
  sourceX: number,
  sourceY: number,
): number {
  const potency = isGilded ? 1.4 : 1.0;
  let bonusDmg = 0;

  if (e.brittleTicks > 0 && isChorusStrike) {
    bonusDmg += 3;
    e.brittleTicks = 0;
  }

  const seedCount = countPayload(payloads, 'seeded_burst');
  const wedgeCount = countPayload(payloads, 'breaker_wedge');
  const resinCount = countPayload(payloads, 'resin_coat');
  const emberCount = countPayload(payloads, 'kiln_ember');
  const tideCount = countPayload(payloads, 'tide_surge');

  // Later lit Chorus hit pops Bloom-Seeds planted by earlier guardians/Hero!
  if (isChorusStrike && e.seedCount > 0 && seedCount === 0) {
    const popped = e.seedCount;
    bonusDmg += detRoundInt(popped * 2 * potency);
    e.seedCount = 0;
    pushSimEvent(state, {
      type: 'seed_pop',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      enemyId: e.id,
      x: e.x,
      y: e.y,
      seeds: popped,
      radius: 34,
    });
  }

  if (wedgeCount > 0 && (e.role === 'heavy' || e.role === 'boss')) {
    bonusDmg += detRoundInt(2 * wedgeCount * potency);
    if (e.intent === 'windup' || e.intent === 'stagger') {
      bonusDmg += detRoundInt(4 * wedgeCount * potency);
    }
  }

  if (seedCount > 0) {
    e.seedCount = detMin(4, e.seedCount + seedCount);
  }

  if (resinCount > 0) {
    e.resinTicks = detMax(e.resinTicks, 150 + (resinCount - 1) * 90);
    if (resinCount >= 2) {
      bonusDmg += detRoundInt((resinCount - 1) * potency);
    }
  }
  if (emberCount > 0) {
    e.emberTicks = detMax(e.emberTicks, 130 + (emberCount - 1) * 90);
    if (emberCount >= 2) {
      bonusDmg += detRoundInt(2 * (emberCount - 1) * potency);
    }
  }
  if (tideCount > 0) {
    e.tideTicks = detMax(e.tideTicks, 150 + (tideCount - 1) * 75);
    const dx = e.x - sourceX;
    const dy = e.y - sourceY;
    const d = detHypot(dx, dy) || 1;
    const res = e.role === 'boss' ? 0.1 : e.role === 'heavy' ? 0.35 : 1.0;
    const kbMult = 1 + 0.55 * (tideCount - 1);
    e.vx = cleanZero(e.vx + (dx / d) * 160 * kbMult * potency * res);
    e.vy = cleanZero(e.vy + (dy / d) * 160 * kbMult * potency * res);
  }

  // Elemental body-status combos (instant crisp bursts, zero puddles; Steam does NOT interrupt Heavies!)
  if (e.resinTicks > 0 && e.emberTicks > 0) {
    const stackMult = 1 + 0.4 * detMax(0, detMax(resinCount, emberCount) - 1);
    e.resinTicks = 0;
    e.emberTicks = 0;
    triggerFlashKiln(state, player, e.x, e.y, potency * stackMult);
  } else if (e.tideTicks > 0 && e.emberTicks > 0) {
    const stackMult = 1 + 0.4 * detMax(0, detMax(tideCount, emberCount) - 1);
    e.tideTicks = 0;
    e.emberTicks = 0;
    player.totalCombos += 1;
    bonusDmg += detRoundInt(5 * potency * stackMult);
    pushSimEvent(state, {
      type: 'combo_trigger',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      combo: 'steam',
      x: e.x,
      y: e.y,
      radius: 48,
    });
  } else if (e.resinTicks > 0 && e.tideTicks > 0) {
    const stackMult = 1 + 0.4 * detMax(0, detMax(resinCount, tideCount) - 1);
    e.resinTicks = 0;
    e.tideTicks = 0;
    e.brittleTicks = detRoundInt(180 * stackMult);
    player.totalCombos += 1;
    pushSimEvent(state, {
      type: 'combo_trigger',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      combo: 'brittle',
      x: e.x,
      y: e.y,
      radius: 42,
    });
  }

  return bonusDmg;
}

/**
 * Interrupts a winding Heavy or Boss. ONLY called from full-band Chorus Strikes
 * (and Resonant Pillar echoes triggered by full-band Chorus Strikes).
 */
export function interruptHeavyOrBoss(
  state: SimState,
  player: PlayerState,
  e: EnemyState,
): void {
  if (e.hp <= 0 || (e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') return;
  e.intent = 'stagger';
  e.windupTicks = 0;
  e.recoverTicks = e.role === 'boss' ? 96 : COMBAT_CONSTANTS.heavyStaggerTicks;
  e.targetGuardianId = null;
  e.targetPlayerId = null;
  e.hp -= e.role === 'boss' ? 10 : 4;

  const dx = e.x - player.hero.x;
  const dy = e.y - player.hero.y;
  const d = detHypot(dx, dy) || 1;
  const push = e.role === 'boss' ? 90 : 185;
  e.vx = cleanZero((dx / d) * push);
  e.vy = cleanZero((dy / d) * push);

  player.totalHeavyInterrupts += 1;
  state.hitStopTicks = detMax(state.hitStopTicks, 5);

  pushSimEvent(state, {
    type: 'heavy_interrupt',
    tick: state.tick,
    ownerPlayerId: player.playerId,
    enemyId: e.id,
    role: e.role,
    x: e.x,
    y: e.y,
    radius: e.role === 'boss' ? 140 : 108,
  });

  // Strict combat-risk Shard: max ONCE per Heavy!
  if (e.role === 'heavy' && !e.shardInterruptDropped) {
    e.shardInterruptDropped = true;
    spawnDrop(state, 'shard', e.x, e.y, 1, detAtan2(dy, dx));
  }
}

export function fireGuardianShapeAsKind(
  state: SimState,
  player: PlayerState,
  g: GuardianState,
  shapeKind: GuardianKind,
  payloads: readonly PayloadId[],
  targetX: number,
  targetY: number,
  damage: number,
  scaleInput: number,
  knockback: number,
  isAuto: boolean,
  isChorusStrike: boolean,
  canInterruptHeavy: boolean,
  isEcho: boolean,
  slotAheadCount = 0,
): void {
  const splitCount = countPayload(payloads, 'twin_arc');
  const splitBoost = 1 + 0.3 * splitCount;
  const scale = scaleInput * splitBoost;
  const aimAngle = detNormalizeAngle(detAtan2(targetY - g.y, targetX - g.x));
  g.facingX = cleanZero(detCos(aimAngle));
  g.facingY = cleanZero(detSin(aimAngle));
  g.lastStrikeTick = state.tick;
  const gilded = g.gilded && !isAuto;
  const shape = getGuardianAttackShapeForKind(shapeKind);

  const hitEnemy = (e: EnemyState, dmg: number, kbScale: number): void => {
    if (e.hp <= 0) return;
    let roleAdjusted = dmg;
    // Tier 2/3 distinct guardian passives (zero extra state fields)
    if (shapeKind === 'ram' && (e.role === 'heavy' || e.role === 'boss')) {
      roleAdjusted = detRoundInt(roleAdjusted * 1.5);
    } else if (shapeKind === 'falcon' && slotAheadCount > 0) {
      roleAdjusted = detRoundInt(roleAdjusted * (1 + 0.2 * slotAheadCount));
    } else if (
      shapeKind === 'stag' &&
      (e.resinTicks > 0 || e.emberTicks > 0 || e.tideTicks > 0 || e.brittleTicks > 0 || e.seedCount > 0)
    ) {
      roleAdjusted += 3;
    }

    const bonus = applyPayloadsToEnemy(state, player, e, payloads, isChorusStrike, g.gilded, g.x, g.y);
    const totalDmg = scaleBossDamage(e, roleAdjusted + bonus);
    e.hp -= totalDmg;
    pushSimEvent(state, {
      type: 'enemy_hit',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      enemyId: e.id,
      role: e.role,
      x: e.x,
      y: e.y,
      damage: totalDmg,
      isAuto,
      isCrit: bonus > 0 || gilded,
    });
    const dx = e.x - g.x;
    const dy = e.y - g.y;
    const d = detHypot(dx, dy) || 1;
    const res = e.role === 'boss' ? 0.12 : e.role === 'heavy' ? 0.35 : 1;
    e.vx = cleanZero(e.vx + (dx / d) * knockback * kbScale * res);
    e.vy = cleanZero(e.vy + (dy / d) * knockback * kbScale * res);

    // STRICT FULL-CHORUS-ONLY HEAVY INTERRUPT RULE (never partial/auto/gilded bypass!)
    if (canInterruptHeavy && (e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup') {
      interruptHeavyOrBoss(state, player, e);
    }
  };

  if (shape === 'cleave') {
    const isBull = shapeKind === 'bull';
    const range = (isBull ? (isAuto ? 132 : 172) : isAuto ? 112 : 148) * scale;
    const baseHalf = isBull ? 1.92 : isAuto ? 0.8 : 1.02;
    const halfArc = detMin(DET_PI, baseHalf * (1 + 0.15 * splitCount));
    pushSimEvent(state, {
      type: 'guardian_attack',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: shapeKind,
      shape,
      x: g.x,
      y: g.y,
      targetX: cleanZero(g.x + detCos(aimAngle) * range),
      targetY: cleanZero(g.y + detSin(aimAngle) * range),
      angle: aimAngle,
      halfArc,
      range,
      rayCount: gilded ? 2 : 1,
      isAuto,
      isChorus: isChorusStrike,
      isEcho,
      gilded,
    });
    if (gilded) {
      const backAngle = detNormalizeAngle(aimAngle + DET_PI);
      pushSimEvent(state, {
        type: 'guardian_attack',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        guardianId: g.id,
        guardianKind: shapeKind,
        shape,
        x: g.x,
        y: g.y,
        targetX: cleanZero(g.x + detCos(backAngle) * range * 0.92),
        targetY: cleanZero(g.y + detSin(backAngle) * range * 0.92),
        angle: backAngle,
        halfArc,
        range: range * 0.92,
        rayCount: 1,
        isAuto: false,
        isChorus: isChorusStrike,
        isEcho,
        gilded: true,
      });
    }
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      if (e.hp <= 0) continue;
      const dist = detHypot(e.x - g.x, e.y - g.y);
      if (dist > range + e.radius) continue;
      const diff = detAbs(detNormalizeAngle(detAtan2(e.y - g.y, e.x - g.x) - aimAngle));
      const hitFront = diff <= halfArc + 0.18 || dist < e.radius + g.radius + 14;
      const hitBack = gilded && dist <= range * 0.92 + e.radius && diff >= DET_PI - halfArc - 0.18;
      if (hitFront || hitBack) {
        hitEnemy(e, damage, isBull ? 1.55 : 1.15);
      }
    }
  } else if (shape === 'lance') {
    const isFalcon = shapeKind === 'falcon';
    const range = (isFalcon ? (isAuto ? 295 : 360) : isAuto ? 178 : 250) * scale;
    const halfWidth = (isAuto ? 16 : 26) * (1 + 0.12 * splitCount);
    const angles: number[] = gilded
      ? [detNormalizeAngle(aimAngle - 0.24), aimAngle, detNormalizeAngle(aimAngle + 0.24)]
      : splitCount >= 2 && !isAuto
        ? [detNormalizeAngle(aimAngle - 0.18), aimAngle, detNormalizeAngle(aimAngle + 0.18)]
        : [aimAngle];
    const hitSet = new Set<number>();
    for (let ai = 0; ai < angles.length; ai += 1) {
      const a = angles[ai]!;
      const tx = cleanZero(g.x + detCos(a) * range);
      const ty = cleanZero(g.y + detSin(a) * range);
      pushSimEvent(state, {
        type: 'guardian_attack',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        guardianId: g.id,
        guardianKind: shapeKind,
        shape,
        x: g.x,
        y: g.y,
        targetX: tx,
        targetY: ty,
        angle: a,
        halfArc: 0,
        range,
        rayCount: angles.length,
        isAuto,
        isChorus: isChorusStrike,
        isEcho,
        gilded,
      });
      for (let i = 0; i < state.enemies.length; i += 1) {
        const e = state.enemies[i]!;
        if (e.hp <= 0 || hitSet.has(e.id)) continue;
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, tx, ty) <= halfWidth + e.radius) {
          hitSet.add(e.id);
          hitEnemy(e, damage, isFalcon ? 1.05 : 0.85);
        }
      }
    }
  } else if (shape === 'ram') {
    const isRam = shapeKind === 'ram';
    const range = (isAuto ? 104 : 142) * (isRam ? 1.45 : 1.0) * scale;
    const slamX = cleanZero(g.x + detCos(aimAngle) * (range * 0.56));
    const slamY = cleanZero(g.y + detSin(aimAngle) * (range * 0.56));
    const slamRadius = (isAuto ? 54 : 78) * (isRam ? 0.88 : 1.0) * scale;
    const slam2X = cleanZero(g.x + detCos(aimAngle) * (range * 1.05));
    const slam2Y = cleanZero(g.y + detSin(aimAngle) * (range * 1.05));

    pushSimEvent(state, {
      type: 'guardian_attack',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: shapeKind,
      shape,
      x: g.x,
      y: g.y,
      targetX: slamX,
      targetY: slamY,
      angle: aimAngle,
      halfArc: DET_PI,
      range: slamRadius,
      rayCount: gilded ? 2 : 1,
      isAuto,
      isChorus: isChorusStrike,
      isEcho,
      gilded,
    });
    if (gilded) {
      pushSimEvent(state, {
        type: 'guardian_attack',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        guardianId: g.id,
        guardianKind: shapeKind,
        shape,
        x: slamX,
        y: slamY,
        targetX: slam2X,
        targetY: slam2Y,
        angle: aimAngle,
        halfArc: DET_PI,
        range: slamRadius * 1.15,
        rayCount: 1,
        isAuto: false,
        isChorus: isChorusStrike,
        isEcho,
        gilded: true,
      });
    }
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      if (e.hp <= 0) continue;
      const d1 = detHypot(e.x - slamX, e.y - slamY);
      const d2 = gilded ? detHypot(e.x - slam2X, e.y - slam2Y) : 9999;
      if (d1 <= slamRadius + e.radius || d2 <= slamRadius * 1.15 + e.radius) {
        hitEnemy(e, damage, isRam ? 1.85 : 1.55);
      }
    }
  } else if (shape === 'volley') {
    const isGriffin = shapeKind === 'griffin';
    const range = (isGriffin ? (isAuto ? 215 : 275) : isAuto ? 190 : 250) * scale;
    const baseRays = isGriffin ? 5 : isAuto || scaleInput < 1.15 ? 3 : 5;
    const bonusRays = isAuto ? splitCount : splitCount * 2;
    const rayCount = (gilded ? 7 : baseRays) + bonusRays;
    const spread = isGriffin
      ? detMin(0.68, rayCount >= 7 ? 0.52 : 0.42)
      : detMin(1.05, rayCount >= 7 ? 0.68 : rayCount >= 5 ? 0.52 : 0.34);

    pushSimEvent(state, {
      type: 'guardian_attack',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: shapeKind,
      shape,
      x: g.x,
      y: g.y,
      targetX: cleanZero(g.x + detCos(aimAngle) * range),
      targetY: cleanZero(g.y + detSin(aimAngle) * range),
      angle: aimAngle,
      halfArc: spread,
      range,
      rayCount,
      isAuto,
      isChorus: isChorusStrike,
      isEcho,
      gilded,
    });

    const rayHits = new Map<number, number>();
    for (let r = 0; r < rayCount; r += 1) {
      const frac = rayCount === 1 ? 0 : (r / (rayCount - 1)) * 2 - 1;
      const a = detNormalizeAngle(aimAngle + frac * spread);
      const rx = g.x + detCos(a) * range;
      const ry = g.y + detSin(a) * range;
      for (let i = 0; i < state.enemies.length; i += 1) {
        const e = state.enemies[i]!;
        if (e.hp <= 0) continue;
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, rx, ry) <= 14 + e.radius) {
          rayHits.set(e.id, (rayHits.get(e.id) ?? 0) + 1);
        }
      }
    }
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      const hits = rayHits.get(e.id) ?? 0;
      if (hits > 0) {
        const cap = isGriffin && (e.role === 'boss' || e.role === 'heavy') ? 3 : 2;
        hitEnemy(e, detMin(hits, cap) * damage, 0.72);
      }
    }
  } else if (shape === 'boomerang') {
    const isCobra = shapeKind === 'cobra';
    const range = (isAuto ? 175 : 230) * scale;
    const angles: number[] = isCobra
      ? gilded
        ? [detNormalizeAngle(aimAngle - 0.42), aimAngle, detNormalizeAngle(aimAngle + 0.42)]
        : [detNormalizeAngle(aimAngle - 0.3), detNormalizeAngle(aimAngle + 0.3)]
      : gilded
        ? [detNormalizeAngle(aimAngle - 0.32), detNormalizeAngle(aimAngle + 0.32)]
        : splitCount >= 2 && !isAuto
          ? [detNormalizeAngle(aimAngle - 0.22), detNormalizeAngle(aimAngle + 0.22)]
          : [aimAngle];
    for (let ai = 0; ai < angles.length; ai += 1) {
      const a = angles[ai]!;
      const tx = cleanZero(g.x + detCos(a) * range);
      const ty = cleanZero(g.y + detSin(a) * range);
      pushSimEvent(state, {
        type: 'guardian_attack',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        guardianId: g.id,
        guardianKind: shapeKind,
        shape,
        x: g.x,
        y: g.y,
        targetX: tx,
        targetY: ty,
        angle: a,
        halfArc: 0.45,
        range,
        rayCount: angles.length,
        isAuto,
        isChorus: isChorusStrike,
        isEcho,
        gilded,
      });
      for (let i = 0; i < state.enemies.length; i += 1) {
        const e = state.enemies[i]!;
        if (e.hp <= 0) continue;
        if (pointToSegmentDist(e.x, e.y, g.x, g.y, tx, ty) <= (isAuto ? 24 : 34) + e.radius) {
          hitEnemy(e, damage, 0.9);
        }
      }
    }
  } else {
    // Tortoise / Stag radial shell bastion pulse (STRICT: never interrupts Heavies unless canInterruptHeavy!)
    const isStag = shapeKind === 'stag';
    const radius = (isStag ? (isAuto ? 102 : 138) : isAuto ? 86 : 122) * scale * (gilded ? 1.32 : 1.0);
    pushSimEvent(state, {
      type: 'guardian_attack',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      guardianId: g.id,
      guardianKind: shapeKind,
      shape,
      x: g.x,
      y: g.y,
      targetX: g.x,
      targetY: g.y,
      angle: 0,
      halfArc: DET_PI,
      range: radius,
      rayCount: 1,
      isAuto,
      isChorus: isChorusStrike,
      isEcho,
      gilded,
    });
    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      if (e.hp <= 0) continue;
      if (detHypot(e.x - g.x, e.y - g.y) <= radius + e.radius) {
        hitEnemy(e, damage, 1.45);
      }
    }
  }
}

/**
 * Updates guardian reform timers, Chorus charge light (counting Hero + Guardian tempo_spark stacks),
 * true role-based 360-degree positioning (killing the rigid 68px tether), and guardian auto-combat.
 */
export function updatePlayerBandAndAutos(
  state: SimState,
  player: PlayerState,
  rng: { state: number },
): number {
  const hero = player.hero;
  let standingCount = 0;
  // Hero's own Quick-Kiln (`tempo_spark`) now actively speeds Chorus charge!
  let tempoBoost = 1.0 + countPayload(hero.payloads, 'tempo_spark') * 0.35;

  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    if (g.invulnTicks > 0) g.invulnTicks -= 1;

    if (g.shattered) {
      g.reformTicksRemaining -= 1;
      if (g.reformTicksRemaining <= 0) {
        g.shattered = false;
        g.cracks = 0;
        g.invulnTicks = 24;
        g.reformTicksRemaining = 0;
        pushSimEvent(state, {
          type: 'guardian_reform',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          guardianId: g.id,
          guardianKind: g.kind,
          x: g.x,
          y: g.y,
        });
      }
    }

    if (!g.shattered) {
      standingCount += 1;
      const sparks = countPayload(g.payloads, 'tempo_spark');
      if (sparks > 0) {
        tempoBoost += sparks * (g.gilded ? 0.45 : 0.35);
      }
    }
  }

  if (state.chorusMode === 'chorus') {
    const prevLit = player.chorusLitCount;
    if (standingCount > 0) {
      const rateScale = standingCount <= 2 ? 1.0 : standingCount === 3 ? 1.15 : 1.32;
      player.chorusCharge = detMin(
        standingCount,
        player.chorusCharge +
          COMBAT_CONSTANTS.chorusChargeBasePerSec * rateScale * tempoBoost * SIM_FIXED_DT,
      );
      player.chorusLitCount = detFloor(player.chorusCharge);
    } else {
      player.chorusCharge = 0;
      player.chorusLitCount = 0;
    }

    if (player.chorusLitCount > prevLit) {
      pushSimEvent(state, {
        type: 'chorus_pip',
        tick: state.tick,
        ownerPlayerId: player.playerId,
        litCount: player.chorusLitCount,
        standingCount,
        isFull: standingCount >= 1 && player.chorusLitCount >= standingCount,
      });
    }
  } else {
    player.chorusCharge = 0;
    player.chorusLitCount = 0;
    if (player.flatCooldownTicks > 0) {
      const step = tempoBoost > 1.25 ? 2 : 1;
      player.flatCooldownTicks = detMax(0, player.flatCooldownTicks - step);
    }
  }

  // True Role-Based 360-Degree Guardian Positioning + Mutual Separation!
  const desiredX = new Array<number>(player.guardians.length);
  const desiredY = new Array<number>(player.guardians.length);

  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    g.baseAngle = detNormalizeAngle(
      g.baseAngle + COMBAT_CONSTANTS.guardianOrbitRadPerSec * SIM_FIXED_DT,
    );

    const def = GUARDIAN_CATALOG[g.kind];
    const secX = detCos(g.baseAngle);
    const secY = detSin(g.baseAngle);

    if (g.shattered) {
      // Shattered plinths drift gently on outer perimeter so they don't obstruct center sightlines
      desiredX[i] = hero.x + secX * 92;
      desiredY[i] = hero.y + secY * 92;
      continue;
    }

    const threat = pickNearestEnemy(state.enemies, g.x, g.y, 240, false);
    if (def.formationRole === 'vanguard') {
      // Vanguards (Lion, Boar) step forward toward nearest lane threats at 75-115px
      if (threat) {
        const tx = threat.x - hero.x;
        const ty = threat.y - hero.y;
        const td = detHypot(tx, ty) || 1;
        const blendX = secX * 0.42 + (tx / td) * 0.58;
        const blendY = secY * 0.42 + (ty / td) * 0.58;
        const bLen = detHypot(blendX, blendY) || 1;
        const r = detClamp(
          td * 0.62,
          COMBAT_CONSTANTS.guardianVanguardMinRadius,
          COMBAT_CONSTANTS.guardianVanguardMaxRadius,
        );
        desiredX[i] = hero.x + (blendX / bLen) * r;
        desiredY[i] = hero.y + (blendY / bLen) * r;
      } else {
        desiredX[i] = hero.x + secX * 88;
        desiredY[i] = hero.y + secY * 88;
      }
    } else if (def.formationRole === 'flanker') {
      // Ranged / Flankers (Crane, Owl, Ibis) hold 95-135px flanking arcs & skirt crowded threats
      let dirX = secX;
      let dirY = secY;
      let r = 114;
      if (threat) {
        const hx = threat.x - hero.x;
        const hy = threat.y - hero.y;
        const hd = detHypot(hx, hy) || 1;
        const gx = g.x - threat.x;
        const gy = g.y - threat.y;
        const gd = detHypot(gx, gy) || 1;
        // Flank tangentially relative to threat vector (sign based on slot parity)
        const flankSign = g.slotIndex % 2 === 0 ? 1 : -1;
        const tangX = (-hy / hd) * flankSign;
        const tangY = (hx / hd) * flankSign;
        if (gd < 95) {
          // Step outward & tangentially away from close rusher without collapsing into center
          dirX = secX * 0.35 + tangX * 0.4 + (gx / gd) * 0.25;
          dirY = secY * 0.35 + tangY * 0.4 + (gy / gd) * 0.25;
          r = COMBAT_CONSTANTS.guardianFlankerMaxRadius;
        } else {
          dirX = secX * 0.55 + tangX * 0.45;
          dirY = secY * 0.55 + tangY * 0.45;
          r = detClamp(
            106 + (240 - detMin(240, hd)) * 0.14,
            COMBAT_CONSTANTS.guardianFlankerMinRadius,
            COMBAT_CONSTANTS.guardianFlankerMaxRadius,
          );
        }
        const dLen = detHypot(dirX, dirY) || 1;
        dirX /= dLen;
        dirY /= dLen;
      }
      desiredX[i] = hero.x + dirX * r;
      desiredY[i] = hero.y + dirY * r;
    } else {
      // Support (Tortoise) screens nearest threat to Hero at 85-122px
      if (threat) {
        const tx = threat.x - hero.x;
        const ty = threat.y - hero.y;
        const td = detHypot(tx, ty) || 1;
        const blendX = secX * 0.35 + (tx / td) * 0.65;
        const blendY = secY * 0.35 + (ty / td) * 0.65;
        const bLen = detHypot(blendX, blendY) || 1;
        const r = detClamp(
          td * 0.55,
          COMBAT_CONSTANTS.guardianSupportMinRadius,
          COMBAT_CONSTANTS.guardianSupportMaxRadius,
        );
        desiredX[i] = hero.x + (blendX / bLen) * r;
        desiredY[i] = hero.y + (blendY / bLen) * r;
      } else {
        desiredX[i] = hero.x + secX * 96;
        desiredY[i] = hero.y + secY * 96;
      }
    }
  }

  // Advance toward desired positions first, then enforce true post-lerp separation, Boss/Heavy standoff, and solid obstacles.
  const minBoundX = -SIM_ARENA_HALF_WIDTH + COMBAT_CONSTANTS.guardianRadius + 10;
  const maxBoundX = SIM_ARENA_HALF_WIDTH - COMBAT_CONSTANTS.guardianRadius - 10;
  const minBoundY = -SIM_ARENA_HALF_HEIGHT + COMBAT_CONSTANTS.guardianRadius + 10;
  const maxBoundY = SIM_ARENA_HALF_HEIGHT - COMBAT_CONSTANTS.guardianRadius - 10;
  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    const tx = detClamp(desiredX[i]!, minBoundX, maxBoundX);
    const ty = detClamp(desiredY[i]!, minBoundY, maxBoundY);
    g.x = cleanZero(detLerp(g.x, tx, 0.14));
    g.y = cleanZero(detLerp(g.y, ty, 0.14));
  }

  // Post-lerp relaxation: proud 72px mutual spacing + one-way Boss/Heavy standoff + solid obstacle clearance
  const sepMin = COMBAT_CONSTANTS.guardianMutualSepRadius;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < player.guardians.length; i += 1) {
      const a = player.guardians[i]!;
      for (let j = i + 1; j < player.guardians.length; j += 1) {
        const b = player.guardians[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = detHypot(dx, dy);
        if (d < sepMin) {
          const nx = d > 1e-4 ? dx / d : a.id < b.id ? -1 : 1;
          const ny = d > 1e-4 ? dy / d : 0;
          const halfPush = (sepMin - d) * 0.5;
          a.x = cleanZero(a.x + nx * halfPush);
          a.y = cleanZero(a.y + ny * halfPush);
          b.x = cleanZero(b.x - nx * halfPush);
          b.y = cleanZero(b.y - ny * halfPush);
        }
      }
    }

    // One-way Boss / Heavy pushout: guardians yield clear standoff (never vice versa, zero hip clipping)
    for (let i = 0; i < player.guardians.length; i += 1) {
      const g = player.guardians[i]!;
      if (!g.shattered) {
        for (let ei = 0; ei < state.enemies.length; ei += 1) {
          const e = state.enemies[ei]!;
          if (e.hp <= 0 || (e.role !== 'boss' && e.role !== 'heavy')) continue;
          const standoff =
            e.role === 'boss'
              ? COMBAT_CONSTANTS.bossGuardianStandoff
              : COMBAT_CONSTANTS.heavyGuardianStandoff;
          const minStandoff = e.radius + g.radius + standoff;
          const dx = g.x - e.x;
          const dy = g.y - e.y;
          const d = detHypot(dx, dy);
          if (d < minStandoff) {
            const nx = d > 1e-4 ? dx / d : g.slotIndex % 2 === 0 ? -1 : 1;
            const ny = d > 1e-4 ? dy / d : 0;
            g.x = cleanZero(e.x + nx * minStandoff);
            g.y = cleanZero(e.y + ny * minStandoff);
          }
        }
      }
      separateFromObstacles(g, state.pillars, state.kilns, ARENA_PROPS);
      g.x = detClamp(g.x, minBoundX, maxBoundX);
      g.y = detClamp(g.y, minBoundY, maxBoundY);
    }
  }

  let standingCursor = 0;
  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    g.orbitRadius = cleanZero(detHypot(g.x - hero.x, g.y - hero.y));

    if (g.shattered) {
      g.lit = false;
      g.chargeFraction = 0;
      continue;
    }

    if (state.chorusMode === 'chorus') {
      g.chargeFraction = detClamp(player.chorusCharge - standingCursor, 0, 1);
      g.lit = standingCursor < player.chorusLitCount;
    } else {
      g.chargeFraction = 0;
      g.lit = false;
    }
    standingCursor += 1;

    const def = GUARDIAN_CATALOG[g.kind];
    g.autoCooldownTicks -= 1;
    if (g.autoCooldownTicks <= 0) {
      const target = pickNearestEnemy(state.enemies, g.x, g.y, def.autoRange, false);
      if (target) {
        g.autoCooldownTicks = def.autoCooldownTicks;
        const pieceScale = g.pieces >= 3 ? 1.7 : g.pieces === 2 ? 1.4 : 1.0;
        const autoDmg = detMax(1, detRoundInt(def.autoDamage * pieceScale));
        fireGuardianShapeAsKind(
          state,
          player,
          g,
          g.kind,
          g.payloads,
          target.x,
          target.y,
          autoDmg,
          1.0,
          130,
          true,
          false,
          false,
          false,
        );
      } else {
        g.autoCooldownTicks = 6;
      }
    }
  }

  // Immediately filter enemies defeated by auto-combat
  pruneDefeatedEnemies(state, rng);
  return standingCount;
}

/**
 * Fires a player's Chorus Strike (or flat_cooldown strike), applying ALL 8 payloads on Hero,
 * echoing Resonant Stone Pillars on full Chorus, firing lit guardians with 2-slot stacking,
 * and enforcing strict Full-Chorus-Only Heavy interrupts (supporting lone standing guardian).
 */
export function executePlayerStrike(
  state: SimState,
  player: PlayerState,
  standingCount: number,
  rng: { state: number },
): void {
  const hero = player.hero;
  const isChorus = state.chorusMode === 'chorus';
  const litBeforeStrike = isChorus ? player.chorusLitCount : standingCount;
  // Allow lone standing guardian (`standingCount >= 1`) to complete full remaining Chorus!
  const isFullChorus = isChorus && standingCount >= 1 && litBeforeStrike >= standingCount;

  hero.strikeCooldownTicks = COMBAT_CONSTANTS.heroStrikeCooldownTicks;
  if (!isChorus) player.flatCooldownTicks = player.flatCooldownMaxTicks;
  player.totalStrikes += 1;
  player.lastStrikeTick = state.tick;
  player.lastStrikeLitCount = litBeforeStrike;

  const heroSplit = countPayload(hero.payloads, 'twin_arc');
  const heroEcho = countPayload(hero.payloads, 'crescendo_echo');
  const baseRadius = isFullChorus
    ? COMBAT_CONSTANTS.heroStrikeRadius * COMBAT_CONSTANTS.heroFullChorusRadiusMult
    : COMBAT_CONSTANTS.heroStrikeRadius;
  const heroStrikeRadius = baseRadius * (1 + 0.3 * heroSplit);
  const heroAngle = detNormalizeAngle(detAtan2(hero.facingY, hero.facingX));
  const heroDmg = isFullChorus ? 2 : 1;

  const runHeroWave = (
    radius: number,
    dmg: number,
    kbScale: number,
    isTwinWave: boolean,
    isEchoWave: boolean,
  ): void => {
    pushSimEvent(state, {
      type: 'chorus_strike',
      tick: state.tick,
      ownerPlayerId: player.playerId,
      x: hero.x,
      y: hero.y,
      angle: heroAngle,
      radius,
      litCount: litBeforeStrike,
      isFull: isFullChorus,
      isFlat: !isChorus,
      isTwinWave,
      isEcho: isEchoWave,
    });

    for (let i = 0; i < state.enemies.length; i += 1) {
      const e = state.enemies[i]!;
      if (e.hp <= 0) continue;
      const dist = detHypot(e.x - hero.x, e.y - hero.y);
      if (dist <= radius + e.radius) {
        const bonus =
          hero.payloads.length > 0
            ? applyPayloadsToEnemy(state, player, e, hero.payloads, isChorus, false, hero.x, hero.y)
            : 0;
        const totalDmg = scaleBossDamage(e, dmg + bonus);
        e.hp -= totalDmg;
        pushSimEvent(state, {
          type: 'enemy_hit',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          enemyId: e.id,
          role: e.role,
          x: e.x,
          y: e.y,
          damage: totalDmg,
          isAuto: false,
          isCrit: isFullChorus || bonus > 0,
        });
        const nx = dist > 1e-4 ? (e.x - hero.x) / dist : 1;
        const ny = dist > 1e-4 ? (e.y - hero.y) / dist : 0;
        const res = e.role === 'boss' ? 0.12 : e.role === 'heavy' ? 0.35 : 1;
        e.vx = cleanZero(e.vx + nx * 240 * kbScale * res);
        e.vy = cleanZero(e.vy + ny * 240 * kbScale * res);
      }
      if (
        !isEchoWave &&
        !isTwinWave &&
        isFullChorus &&
        (e.role === 'heavy' || e.role === 'boss') &&
        e.intent === 'windup' &&
        dist <= COMBAT_CONSTANTS.heavyInterruptRange + e.radius
      ) {
        interruptHeavyOrBoss(state, player, e);
      }
    }
  };

  // Primary Hero strike wave (diminished lone shove when entire band is gone/shattered)
  const effectiveRadius = standingCount === 0 ? heroStrikeRadius * 0.72 : heroStrikeRadius;
  const effectiveKb = standingCount === 0 ? 0.32 : 1.0;
  runHeroWave(effectiveRadius, heroDmg, effectiveKb, false, false);

  // Split-Arc (`twin_arc`) on Hero: wider strike + twin outer shockwave!
  if (heroSplit > 0) {
    const outerRadius = heroStrikeRadius * (1.28 + 0.1 * (heroSplit - 1));
    runHeroWave(outerRadius, heroDmg, 0.85, true, false);
  }

  // Echo (`crescendo_echo`) on Hero: echoes Hero pulse!
  for (let ec = 0; ec < heroEcho; ec += 1) {
    runHeroWave(heroStrikeRadius * 0.94, heroDmg, 0.75, false, true);
  }

  // Resonant Stone Pillars echo full Chorus Strikes!
  if (isFullChorus) {
    state.hitStopTicks = detMax(state.hitStopTicks, 2);
    for (let pi = 0; pi < state.pillars.length; pi += 1) {
      const p = state.pillars[pi]!;
      if (p.cooldownTicks > 0) continue;
      if (detHypot(hero.x - p.x, hero.y - p.y) <= COMBAT_CONSTANTS.pillarTriggerRange) {
        p.cooldownTicks = COMBAT_CONSTANTS.pillarCooldownTicks;
        player.totalPillarEchoes += 1;
        pushSimEvent(state, {
          type: 'pillar_pulse',
          tick: state.tick,
          ownerPlayerId: player.playerId,
          pillarId: p.id,
          x: p.x,
          y: p.y,
          radius: COMBAT_CONSTANTS.pillarEchoRadius,
        });
        for (let ei = 0; ei < state.enemies.length; ei += 1) {
          const e = state.enemies[ei]!;
          if (e.hp <= 0) continue;
          const d = detHypot(e.x - p.x, e.y - p.y);
          if (d <= COMBAT_CONSTANTS.pillarEchoRadius + e.radius) {
            const pDmg = scaleBossDamage(e, 4);
            e.hp -= pDmg;
            pushSimEvent(state, {
              type: 'enemy_hit',
              tick: state.tick,
              ownerPlayerId: player.playerId,
              enemyId: e.id,
              role: e.role,
              x: e.x,
              y: e.y,
              damage: pDmg,
              isAuto: false,
              isCrit: true,
            });
            const nx = d > 1e-4 ? (e.x - p.x) / d : 1;
            const ny = d > 1e-4 ? (e.y - p.y) / d : 0;
            const res = e.role === 'boss' ? 0.15 : e.role === 'heavy' ? 0.45 : 1;
            e.vx = cleanZero(e.vx + nx * 240 * res);
            e.vy = cleanZero(e.vy + ny * 240 * res);
            if ((e.role === 'heavy' || e.role === 'boss') && e.intent === 'windup') {
              interruptHeavyOrBoss(state, player, e);
            }
          }
        }
      }
    }
  }

  // Fire lit guardians from their perimeter lanes in Chorus Line order
  let firedCursor = 0;
  let prevStandingKind: GuardianKind | null = null;
  for (let i = 0; i < player.guardians.length; i += 1) {
    const g = player.guardians[i]!;
    if (g.shattered) continue;
    const slotAheadCount = firedCursor;
    const shouldFire = isChorus ? firedCursor < litBeforeStrike : true;
    firedCursor += 1;
    if (!shouldFire) {
      prevStandingKind = g.kind;
      continue;
    }

    g.lit = false;
    g.chargeFraction = 0;
    const def = GUARDIAN_CATALOG[g.kind];
    const target = pickNearestEnemy(state.enemies, g.x, g.y, def.autoRange + 55, isFullChorus);
    const tx = target ? target.x : cleanZero(g.x + detCos(g.baseAngle) * 105);
    const ty = target ? target.y : cleanZero(g.y + detSin(g.baseAngle) * 105);

    const pieceMult = g.pieces >= 3 ? 1.75 : g.pieces === 2 ? 1.45 : 1.0;
    const baseDmg = isFullChorus
      ? def.strikeDamage
      : detMax(2, detRoundInt(def.strikeDamage * 0.55));
    const dmg = detRoundInt(baseDmg * pieceMult);
    const scale = isFullChorus ? 1.24 : 1.0;
    const kb = isFullChorus ? 290 : 210;

    fireGuardianShapeAsKind(
      state,
      player,
      g,
      g.kind,
      g.payloads,
      tx,
      ty,
      dmg,
      scale,
      kb,
      false,
      isChorus,
      isFullChorus,
      false,
      slotAheadCount,
    );

    // Echo payload stacks cleanly on 2-slot guardians!
    const echoCount = countPayload(g.payloads, 'crescendo_echo');
    if (isChorus && echoCount > 0) {
      const echoKind = prevStandingKind ?? g.kind;
      for (let ec = 0; ec < echoCount; ec += 1) {
        const echoDmg = detMax(1, detRoundInt(dmg * (ec === 0 ? 0.5 : 0.4)));
        fireGuardianShapeAsKind(
          state,
          player,
          g,
          echoKind,
          [],
          tx,
          ty,
          echoDmg,
          scale * 0.9,
          kb * 0.65,
          false,
          true,
          false,
          true,
          slotAheadCount,
        );
      }
    }

    prevStandingKind = g.kind;
  }

  if (isChorus) {
    player.chorusCharge = 0;
    player.chorusLitCount = 0;
  }

  // Immediately filter defeated enemies after strike resolution
  pruneDefeatedEnemies(state, rng);
}
