/**
 * Layered procedural kiln-craft VFX renderer (100% original TypeScript Canvas 2D).
 * - Zero external or AI assets ($0).
 * - Purely deterministic cosmetic synthesis from (burst.id, burst.alpha01, state.tick):
 *   zero Math.random(), zero mutable simulation drift, safe under freezeLoop/replay seek.
 * - Strict SUNGLAZE color discipline: molten gold (#ffcb2e / #fff2a6 / #ffb91f) reserved
 *   EXCLUSIVELY for 3-piece Gild-Fused guardians and their attacks.
 * - Zero-Puddle rule: every burst clears cleanly and renders beneath top-layer crimson hazards.
 */
import { GUARDIAN_CATALOG } from '@game/sim-core';
import type { RenderState, SimEvent } from '@game/sim-core';

export type ClientBurstKind =
  | 'guardian_cleave'
  | 'guardian_lance'
  | 'guardian_ram'
  | 'guardian_volley'
  | 'guardian_boomerang'
  | 'guardian_pulse'
  | 'hero_strike'
  | 'pillar_echo'
  | 'kiln_bell'
  | 'gild_fuse'
  | 'heavy_slam'
  | 'heavy_interrupt'
  | 'combo_flash_kiln'
  | 'combo_steam'
  | 'combo_brittle'
  | 'seed_pop'
  | 'shard_shatter'
  | 'ring_impact'
  | 'hero_crack'
  | 'hero_down'
  | 'swarmer_pop';

export interface ClientBurst {
  id: number;
  kind: ClientBurstKind;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  angle: number;
  halfArc: number;
  radius: number;
  maxRadius: number;
  bornTick: number;
  lifeTicks: number;
  alpha01: number;
  color: string;
  isAuto: boolean;
  gilded: boolean;
}

type BurstItem = ClientBurst;

export function createBurstsFromSimEvent(
  ev: SimEvent,
  bornTick: number,
  allocId: () => number,
): ClientBurst[] {
  const out: ClientBurst[] = [];
  const push = (
    kind: ClientBurstKind,
    x: number,
    y: number,
    maxRadius: number,
    lifeTicks: number,
    color: string,
    extra?: {
      targetX?: number;
      targetY?: number;
      angle?: number;
      halfArc?: number;
      isAuto?: boolean;
      gilded?: boolean;
    },
  ): void => {
    out.push({
      id: allocId(),
      kind,
      x,
      y,
      targetX: extra?.targetX ?? x,
      targetY: extra?.targetY ?? y,
      angle: extra?.angle ?? 0,
      halfArc: extra?.halfArc ?? 0.65,
      radius: maxRadius * 0.35,
      maxRadius,
      bornTick,
      lifeTicks: Math.max(4, lifeTicks),
      alpha01: 1,
      color,
      isAuto: extra?.isAuto ?? false,
      gilded: extra?.gilded ?? false,
    });
  };

  switch (ev.type) {
    case 'chorus_strike':
      push(
        'hero_strike',
        ev.x,
        ev.y,
        ev.radius,
        ev.isFull ? 16 : 12,
        ev.isFull ? '#eef6ff' : '#c4e2ff',
        { angle: ev.angle, isAuto: ev.isEcho, gilded: false },
      );
      break;
    case 'guardian_attack': {
      const def = GUARDIAN_CATALOG[ev.guardianKind];
      const hasDelta = Math.hypot(ev.targetX - ev.x, ev.targetY - ev.y) > 4;
      const tx = hasDelta ? ev.targetX : ev.x + Math.cos(ev.angle) * ev.range;
      const ty = hasDelta ? ev.targetY : ev.y + Math.sin(ev.angle) * ev.range;
      const life = ev.isAuto ? 10 : ev.gilded ? 18 : 15;
      if (ev.shape === 'cleave') {
        push('guardian_cleave', ev.x, ev.y, ev.range, life, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc > 0 ? ev.halfArc : 0.85,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      } else if (ev.shape === 'lance') {
        push('guardian_lance', ev.x, ev.y, ev.range, life, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      } else if (ev.shape === 'ram') {
        push('guardian_ram', ev.x, ev.y, ev.gilded ? 74 : ev.isAuto ? 42 : 58, life, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      } else if (ev.shape === 'volley') {
        push('guardian_volley', ev.x, ev.y, Math.max(1, ev.rayCount), life, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc > 0 ? ev.halfArc : 0.45,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      } else if (ev.shape === 'boomerang') {
        push('guardian_boomerang', ev.x, ev.y, ev.range, life + 2, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      } else {
        push('guardian_pulse', ev.x, ev.y, ev.range, life, def.color, {
          targetX: tx,
          targetY: ty,
          angle: ev.angle,
          halfArc: ev.halfArc,
          isAuto: ev.isAuto,
          gilded: ev.gilded,
        });
      }
      break;
    }
    case 'enemy_killed':
      push(
        ev.role === 'heavy' || ev.role === 'boss' ? 'shard_shatter' : 'swarmer_pop',
        ev.x,
        ev.y,
        ev.role === 'boss' ? 96 : ev.role === 'heavy' ? 62 : Math.max(24, ev.radius * 2.1),
        ev.role === 'boss' ? 26 : ev.role === 'heavy' ? 20 : 13,
        ev.role === 'thrower' ? '#7a3346' : '#523830',
      );
      break;
    case 'combo_trigger': {
      const cKind: ClientBurstKind =
        ev.combo === 'flash_kiln'
          ? 'combo_flash_kiln'
          : ev.combo === 'steam'
            ? 'combo_steam'
            : 'combo_brittle';
      push(
        cKind,
        ev.x,
        ev.y,
        Math.max(48, ev.radius),
        ev.combo === 'flash_kiln' ? 22 : 18,
        ev.combo === 'flash_kiln' ? '#ff8b38' : '#7ae7ff',
      );
      break;
    }
    case 'seed_pop':
      push('seed_pop', ev.x, ev.y, Math.max(42, ev.radius), 15, '#8bd454');
      break;
    case 'guardian_crack': {
      const def = GUARDIAN_CATALOG[ev.guardianKind];
      push('ring_impact', ev.x, ev.y, 34, 12, def.highlight);
      break;
    }
    case 'guardian_shatter': {
      const def = GUARDIAN_CATALOG[ev.guardianKind];
      push('shard_shatter', ev.x, ev.y, ev.gilded ? 72 : 58, 22, def.color, {
        gilded: ev.gilded,
      });
      break;
    }
    case 'guardian_reform': {
      const def = GUARDIAN_CATALOG[ev.guardianKind];
      push('pillar_echo', ev.x, ev.y, 52, 16, def.highlight);
      break;
    }
    case 'hero_crack':
      push('hero_crack', ev.x, ev.y, 58, 16, '#ff3b56');
      break;
    case 'hero_down':
      push('hero_down', ev.x, ev.y, 88, 28, '#ff3b56');
      break;
    case 'heavy_slam':
      push('heavy_slam', ev.x, ev.y, ev.range, 16, '#e02446', {
        targetX: ev.targetX,
        targetY: ev.targetY,
        angle: ev.angle,
        halfArc: ev.halfArc,
      });
      break;
    case 'heavy_interrupt':
      push('heavy_interrupt', ev.x, ev.y, Math.max(76, ev.radius), 20, '#fff8d4');
      break;
    case 'ring_impact':
      push('ring_impact', ev.x, ev.y, ev.radius, 14, ev.fromBoss ? '#ff3352' : '#ff4d6a');
      break;
    case 'pillar_pulse':
      push('pillar_echo', ev.x, ev.y, ev.radius, 18, '#4ac4b2');
      break;
    case 'kiln_ring':
      push('kiln_bell', ev.x, ev.y, ev.radius, 22, '#e69f48');
      break;
    case 'gild_fuse':
      push('gild_fuse', ev.x, ev.y, ev.radius, 26, '#ffb91f', { gilded: true });
      break;
    case 'boss_arrive':
      push('heavy_slam', ev.x, ev.y, 140, 22, '#ff3a52', {
        targetX: ev.x,
        targetY: ev.y + 80,
        angle: Math.PI / 2,
        halfArc: Math.PI,
      });
      break;
    case 'boss_break':
      push('shard_shatter', ev.x, ev.y, 92, 24, '#ff7b3b');
      break;
    case 'victory':
      push('gild_fuse', ev.x, ev.y, 160, 32, '#fff2a6', { gilded: true });
      break;
    default:
      break;
  }

  return out;
}

export function evaluateBurstAtAge(b: ClientBurst, ageTicks: number): ClientBurst | null {
  if (ageTicks < 0 || ageTicks >= b.lifeTicks) return null;
  const progress = ageTicks / b.lifeTicks;
  const alpha01 = Math.max(0, Math.min(1, 1 - progress));
  const ease = 1 - (1 - progress) * (1 - progress);
  const radius =
    b.kind === 'heavy_slam'
      ? b.maxRadius * (0.72 + 0.28 * ease)
      : b.kind === 'guardian_volley'
        ? b.maxRadius
        : b.maxRadius * (0.32 + 0.68 * ease);
  return {
    ...b,
    alpha01,
    radius,
  };
}

function detHash(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function drawSpark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  w: number,
  fill: string,
  alpha: number,
): void {
  if (alpha <= 0.02 || len < 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(len, 0);
  ctx.lineTo(0, -w);
  ctx.lineTo(-len * 0.55, 0);
  ctx.lineTo(0, w);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDustPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.02 || r < 0.8) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTaperedArcRibbon(
  ctx: CanvasRenderingContext2D,
  radius: number,
  halfArc: number,
  thickness: number,
  outerColor: string,
  coreColor: string,
  alpha: number,
  steps: number = 18,
): void {
  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = -halfArc + t * halfArc * 2;
    const profile = Math.sin(t * Math.PI); // razor-tapered ends, bold sweeping belly
    const halfW = thickness * (0.12 + profile * 0.88) * 0.5;
    const ro = radius + halfW;
    const ri = Math.max(2, radius - halfW * 1.15);
    outerPts.push([Math.cos(a) * ro, Math.sin(a) * ro]);
    innerPts.push([Math.cos(a) * ri, Math.sin(a) * ri]);
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = outerColor;
  ctx.beginPath();
  outerPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  for (let i = innerPts.length - 1; i >= 0; i -= 1) {
    const [px, py] = innerPts[i]!;
    ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Inner white-hot leading edge highlight
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(1.5, thickness * 0.26);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const a = -halfArc + t * halfArc * 2;
    const rHot = radius + thickness * 0.2 * Math.sin(t * Math.PI);
    const px = Math.cos(a) * rHot;
    const py = Math.sin(a) * rHot;
    if (i === 1) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCeramicShard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rot: number,
  scale: number,
  color: string,
  highlight: string,
  alpha: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.strokeStyle = '#24130d';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-6, -2.5);
  ctx.lineTo(7, -0.5);
  ctx.lineTo(2, 5.2);
  ctx.lineTo(-4, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-3.5, -1.6);
  ctx.lineTo(4.2, -0.6);
  ctx.stroke();
  ctx.restore();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length !== 6) return [80, 140, 200];
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [Number.isFinite(r) ? r : 80, Number.isFinite(g) ? g : 140, Number.isFinite(b) ? b : 200];
}

function mixHex(hex: string, tr: number, tg: number, tb: number, t: number): string {
  const [r, g, b] = hexToRgb(hex);
  const nr = Math.round(r + (tr - r) * t);
  const ng = Math.round(g + (tg - g) * t);
  const nb = Math.round(b + (tb - b) * t);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function rgbaFromHex(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

export function drawLayeredBurst(
  ctx: CanvasRenderingContext2D,
  b: BurstItem,
  tick: number,
): void {
  const a = Math.max(0, Math.min(1, b.alpha01));
  const progress = 1 - a;
  const ease = 1 - (1 - progress) * (1 - progress);
  const gilded = b.gilded;

  ctx.save();

  if (b.kind === 'guardian_cleave') {
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const r = b.maxRadius * (0.56 + ease * 0.44);
    const main = gilded ? '#ffb91f' : b.color;
    const bright = gilded ? '#fff6c2' : mixHex(b.color, 255, 255, 255, 0.82);
    const mid = gilded ? '#ffcf38' : mixHex(b.color, 255, 255, 255, 0.42);
    const deep = gilded ? '#a85a00' : mixHex(b.color, 12, 16, 26, 0.55);

    // Soft additive-feel outer glaze bloom sweep
    const wedge = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.08);
    wedge.addColorStop(0, 'rgba(255,255,255,0)');
    wedge.addColorStop(0.6, gilded ? 'rgba(255, 198, 42, 0.22)' : rgbaFromHex(b.color, 0.22));
    wedge.addColorStop(1, gilded ? 'rgba(255, 244, 180, 0.42)' : rgbaFromHex(b.color, 0.34));
    ctx.globalAlpha = a * (b.isAuto ? 0.65 : 0.92);
    ctx.fillStyle = wedge;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 1.02, -b.halfArc, b.halfArc);
    ctx.closePath();
    ctx.fill();

    // Sweeping outer deep motion trail + bold primary crescent + razor inner core
    drawTaperedArcRibbon(
      ctx,
      r * 0.72,
      b.halfArc * 0.96,
      (b.isAuto ? 8 : 16) * (0.55 + a * 0.45),
      deep,
      mid,
      a * 0.5,
    );
    drawTaperedArcRibbon(
      ctx,
      r * 0.92,
      b.halfArc * 1.02,
      (b.isAuto ? 14 : 28) * (0.45 + a * 0.55),
      main,
      bright,
      a * 0.96,
    );
    if (gilded) {
      drawTaperedArcRibbon(ctx, r * 1.04, b.halfArc * 0.88, 12 * a + 2, '#ffea7a', '#ffffff', a * 0.88);
    }

    // Glaze sparks + terracotta dust thrown forward off the blade tip
    const count = gilded ? 14 : b.isAuto ? 6 : 10;
    for (let i = 0; i < count; i += 1) {
      const h = detHash(b.id * 41 + i * 19);
      const spA = -b.halfArc + h * b.halfArc * 2;
      const dist = r * (0.82 + ease * 0.38) + detHash(b.id * 17 + i * 31) * 16;
      const sx = Math.cos(spA) * dist;
      const sy = Math.sin(spA) * dist;
      if (i % 3 === 0) {
        drawDustPuff(ctx, sx * 0.92, sy * 0.92, (4 + h * 5) * (0.5 + progress * 0.6), '#d9a473', a * 0.32);
      }
      drawSpark(
        ctx,
        sx,
        sy,
        spA + (i % 2 === 0 ? 0.35 : -0.35),
        (gilded ? 11 : 7.5) * a + 3,
        gilded ? 2.8 : 2.1,
        i % 2 === 0 ? bright : mid,
        a * 0.95,
      );
    }
  } else if (b.kind === 'guardian_lance') {
    const trueRange = Math.max(58, Math.hypot(b.targetX - b.x, b.targetY - b.y));
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const len = trueRange * (0.64 + ease * 0.36);
    const hw = (b.isAuto ? 10 : 19) * (0.48 + a * 0.52);
    const main = gilded ? '#ffb91f' : b.color;
    const mid = gilded ? '#ffe066' : mixHex(b.color, 255, 255, 255, 0.46);
    const core = '#f7fffd';

    // Luminous soft wind wake
    ctx.globalAlpha = a * 0.36;
    const beamGrad = ctx.createLinearGradient(0, 0, len, 0);
    beamGrad.addColorStop(0, main);
    beamGrad.addColorStop(0.7, mid);
    beamGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, -hw * 1.15);
    ctx.lineTo(len * 1.04, 0);
    ctx.lineTo(0, hw * 1.15);
    ctx.closePath();
    ctx.fill();

    // Primary feathered lance spearhead
    ctx.globalAlpha = a * 0.92;
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(4, -hw * 0.62);
    ctx.lineTo(len * 0.9, -hw * 0.14);
    ctx.lineTo(len * 1.06, 0);
    ctx.lineTo(len * 0.9, hw * 0.14);
    ctx.lineTo(4, hw * 0.62);
    ctx.closePath();
    ctx.fill();

    // Blazing white-ivory inner spine
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.moveTo(6, -hw * 0.24);
    ctx.lineTo(len * 1.02, 0);
    ctx.lineTo(6, hw * 0.24);
    ctx.closePath();
    ctx.fill();

    // Shockwave muzzle cuffs piercing forward down shaft
    for (const frac of [0.18, 0.44, 0.72]) {
      const cx = len * frac;
      const cr = hw * (1.28 - frac * 0.38);
      ctx.strokeStyle = frac === 0.18 ? core : mid;
      ctx.lineWidth = (b.isAuto ? 1.8 : 2.8) * a + 0.6;
      ctx.globalAlpha = a * 0.85;
      ctx.beginPath();
      ctx.ellipse(cx, 0, hw * 0.3, cr, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Impact starburst & diamond splinters at lance tip
    const tipCount = gilded ? 10 : 6;
    for (let i = 0; i < tipCount; i += 1) {
      const h = detHash(b.id * 53 + i * 23);
      const sa = (h - 0.5) * 1.55;
      const d = (8 + ease * 26) * (0.6 + h * 0.7);
      drawSpark(
        ctx,
        len * 0.95 + Math.cos(sa) * d * 0.6,
        Math.sin(sa) * d,
        sa,
        8 * a + 2.5,
        2.3,
        i % 2 === 0 ? core : mid,
        a * 0.95,
      );
    }
  } else if (b.kind === 'guardian_ram') {
    const dx = b.targetX - b.x;
    const dy = b.targetY - b.y;
    const ang = Math.atan2(dy, dx);
    const dist = Math.hypot(dx, dy);
    const main = gilded ? '#ffb91f' : b.color;
    const bright = gilded ? '#fff2a6' : mixHex(b.color, 255, 255, 255, 0.72);

    // Dust & terracotta wake along charge corridor
    const steps = Math.max(4, Math.min(10, Math.floor(dist / 18)));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = b.x + dx * t;
      const py = b.y + dy * t;
      const jitter = (detHash(b.id * 29 + i * 17) - 0.5) * 16;
      const nx = -Math.sin(ang) * jitter;
      const ny = Math.cos(ang) * jitter;
      drawDustPuff(
        ctx,
        px + nx,
        py + ny,
        (7 + (1 - t) * 5) * (0.5 + progress * 0.6),
        i % 2 === 0 ? '#d8a675' : '#9c6841',
        a * 0.36,
      );
    }

    // Tapered rushing impact streak
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, dist, 0);
    g.addColorStop(0, rgbaFromHex(b.color, 0));
    g.addColorStop(0.55, main);
    g.addColorStop(1, bright);
    ctx.globalAlpha = a * 0.85;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(dist, -(b.isAuto ? 10 : 18));
    ctx.lineTo(dist + 8, 0);
    ctx.lineTo(dist, b.isAuto ? 10 : 18);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Expanding seismic ring + radial stone fracture flashes (fades cleanly!)
    const ringGrad = ctx.createRadialGradient(b.targetX, b.targetY, b.radius * 0.2, b.targetX, b.targetY, b.radius * 1.15);
    ringGrad.addColorStop(0, gilded ? 'rgba(255,214,72,0.18)' : rgbaFromHex(b.color, 0.2));
    ringGrad.addColorStop(0.75, gilded ? 'rgba(255,185,31,0.42)' : rgbaFromHex(b.color, 0.42));
    ringGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(b.targetX, b.targetY, b.radius * 1.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = bright;
    ctx.globalAlpha = a * 0.95;
    ctx.lineWidth = (b.isAuto ? 3.2 : 5.2) * a + 1;
    ctx.beginPath();
    ctx.arc(b.targetX, b.targetY, b.radius * (0.76 + ease * 0.24), 0, Math.PI * 2);
    ctx.stroke();

    // Radial fracture crack streaks & stone debris
    for (let k = 0; k < 8; k += 1) {
      const ka = (k / 8) * Math.PI * 2 + detHash(b.id * 11 + k) * 0.5;
      const r0 = b.radius * 0.3;
      const r1 = b.radius * (0.9 + detHash(b.id * 23 + k) * 0.35);
      ctx.strokeStyle = gilded ? '#fff2a6' : '#522914';
      ctx.lineWidth = gilded ? 2.5 * a : 2.1 * a;
      ctx.beginPath();
      ctx.moveTo(b.targetX + Math.cos(ka) * r0, b.targetY + Math.sin(ka) * r0);
      ctx.lineTo(b.targetX + Math.cos(ka + 0.1) * (r0 + r1) * 0.5, b.targetY + Math.sin(ka + 0.1) * (r0 + r1) * 0.5);
      ctx.lineTo(b.targetX + Math.cos(ka) * r1, b.targetY + Math.sin(ka) * r1);
      ctx.stroke();
      if (k % 2 === 0) {
        drawCeramicShard(
          ctx,
          b.targetX + Math.cos(ka) * b.radius * (0.6 + ease * 0.6),
          b.targetY + Math.sin(ka) * b.radius * (0.6 + ease * 0.6),
          ka + ease * 2,
          0.75,
          gilded ? '#ffcb2e' : '#b88358',
          bright,
          a * 0.9,
        );
      }
    }
  } else if (b.kind === 'guardian_volley') {
    const trueRange = Math.max(66, Math.hypot(b.targetX - b.x, b.targetY - b.y));
    ctx.translate(b.x, b.y);
    const rayCount = Math.max(1, Math.round(b.maxRadius));
    const len = trueRange * (0.56 + ease * 0.44);
    const main = gilded ? '#ffb91f' : b.color;
    const bright = gilded ? '#fff5be' : mixHex(b.color, 255, 255, 255, 0.78);

    for (let i = 0; i < rayCount; i += 1) {
      const frac = rayCount === 1 ? 0 : (i / (rayCount - 1)) * 2 - 1;
      ctx.save();
      ctx.rotate(b.angle + frac * b.halfArc);
      const streak = ctx.createLinearGradient(0, 0, len, 0);
      streak.addColorStop(0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.5, main);
      streak.addColorStop(1, bright);
      ctx.globalAlpha = a * (b.isAuto ? 0.65 : 0.95);
      ctx.fillStyle = streak;

      // Sweeping feathered crescent-quill dart
      const hw = b.isAuto ? 6 : 10;
      ctx.beginPath();
      ctx.moveTo(len * 0.14, 0);
      ctx.quadraticCurveTo(len * 0.68, -hw * 0.9, len, 0);
      ctx.quadraticCurveTo(len * 0.68, hw * 0.9, len * 0.14, 0);
      ctx.closePath();
      ctx.fill();

      // Luminous inner tip glint
      drawSpark(ctx, len * 0.94, 0, 0, hw * 1.4, hw * 0.34, bright, a);
      ctx.restore();
    }
  } else if (b.kind === 'guardian_boomerang') {
    const mx = (b.x + b.targetX) * 0.5 + Math.cos(b.angle + Math.PI / 2) * 58;
    const my = (b.y + b.targetY) * 0.5 + Math.sin(b.angle + Math.PI / 2) * 58;
    const main = gilded ? '#ffb91f' : b.color;
    const bright = gilded ? '#fff5bf' : mixHex(b.color, 255, 255, 255, 0.82);

    // Layered silk motion ribbon
    ctx.lineCap = 'round';
    ctx.strokeStyle = main;
    ctx.globalAlpha = a * 0.42;
    ctx.lineWidth = b.isAuto ? 14 : 20;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.quadraticCurveTo(mx, my, b.targetX, b.targetY);
    ctx.stroke();

    ctx.strokeStyle = main;
    ctx.globalAlpha = a * 0.92;
    ctx.lineWidth = b.isAuto ? 6.5 : 10;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.quadraticCurveTo(mx, my, b.targetX, b.targetY);
    ctx.stroke();

    ctx.strokeStyle = bright;
    ctx.globalAlpha = a * 0.96;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.quadraticCurveTo(mx, my, b.targetX, b.targetY);
    ctx.stroke();

    // Spinning crescent glaive blade riding curve midpoint
    const t = Math.min(0.95, 0.25 + ease * 0.72);
    const mt = 1 - t;
    const gx = mt * mt * b.x + 2 * mt * t * mx + t * t * b.targetX;
    const gy = mt * mt * b.y + 2 * mt * t * my + t * t * b.targetY;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(tick * 0.42 + b.id);
    ctx.fillStyle = bright;
    ctx.strokeStyle = main;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(0, 0, b.isAuto ? 12 : 16, -1.1, 1.1);
    ctx.quadraticCurveTo(4, 0, Math.cos(-1.1) * (b.isAuto ? 12 : 16), Math.sin(-1.1) * (b.isAuto ? 12 : 16));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Trailing celestial sparks
    for (let i = 0; i < 6; i += 1) {
      const st = (i + 0.5) / 6;
      const smt = 1 - st;
      const sx = smt * smt * b.x + 2 * smt * st * mx + st * st * b.targetX;
      const sy = smt * smt * b.y + 2 * smt * st * my + st * st * b.targetY;
      drawSpark(ctx, sx, sy, b.angle + i, 6.5 * a + 1.5, 2, bright, a * 0.85);
    }
  } else if (b.kind === 'guardian_pulse') {
    const r = b.radius;
    const main = gilded ? '#ffb91f' : b.color;
    const bright = gilded ? '#fff5be' : mixHex(b.color, 255, 255, 255, 0.78);

    // Hexagonal scute-wave refraction shell!
    const drawHex = (rad: number, rot: number): void => {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const ha = rot + (i / 6) * Math.PI * 2;
        const hx = b.x + Math.cos(ha) * rad;
        const hy = b.y + Math.sin(ha) * rad * 0.86;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
    };
    ctx.fillStyle = gilded ? 'rgba(255, 203, 46, 0.2)' : rgbaFromHex(b.color, 0.22);
    ctx.globalAlpha = a * 0.85;
    drawHex(r, ease * 0.25);
    ctx.fill();

    ctx.strokeStyle = main;
    ctx.lineWidth = (b.isAuto ? 5 : 9) * a + 1.5;
    drawHex(r, ease * 0.25);
    ctx.stroke();

    ctx.strokeStyle = bright;
    ctx.lineWidth = 2.4 * a + 0.8;
    drawHex(r * 0.82, -ease * 0.2);
    ctx.stroke();

    for (let i = 0; i < 6; i += 1) {
      const ha = ease * 0.25 + (i / 6) * Math.PI * 2;
      drawSpark(ctx, b.x + Math.cos(ha) * r, b.y + Math.sin(ha) * r * 0.86, ha, 8 * a + 2, 2.5, bright, a);
    }
  } else if (
    b.kind === 'hero_strike' ||
    b.kind === 'pillar_echo' ||
    b.kind === 'kiln_bell' ||
    b.kind === 'gild_fuse'
  ) {
    const isGild = b.kind === 'gild_fuse' || gilded;
    const isBell = b.kind === 'kiln_bell';
    const isEcho = b.kind === 'pillar_echo';
    const outer = isGild ? '#ffb91f' : isBell ? '#e69f48' : isEcho ? '#4ac4b2' : '#f2e8d2';
    const inner = isGild ? '#fff6c4' : '#ffffff';

    // Warm radiant shockwave fill
    const rg = ctx.createRadialGradient(b.x, b.y, b.radius * 0.4, b.x, b.y, b.radius * 1.08);
    rg.addColorStop(0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.75, isGild ? 'rgba(255,204,50,0.34)' : isEcho ? 'rgba(74,196,178,0.28)' : 'rgba(255,248,224,0.28)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.globalAlpha = a * 0.9;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 1.08, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer beveled ring + inner refraction echo
    ctx.strokeStyle = outer;
    ctx.globalAlpha = a * 0.96;
    ctx.lineWidth = (isGild ? 11 : isBell ? 8 : 6.5) * a + 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = inner;
    ctx.lineWidth = (isGild ? 4 : 2.6) * a + 0.8;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 0.84, 0, Math.PI * 2);
    ctx.stroke();

    // Radiating kinetic sunburst rays & petals (unmistakable Gild-Fuse spectacle!)
    const rays = isGild ? 16 : isBell ? 12 : 8;
    for (let i = 0; i < rays; i += 1) {
      const ra = (i / rays) * Math.PI * 2 + (isGild ? ease * 0.4 : 0.15);
      const rIn = b.radius * (isGild ? 0.52 : 0.72);
      const rOut = b.radius * (isGild ? 1.24 + (i % 2) * 0.18 : 1.08);
      drawSpark(
        ctx,
        b.x + Math.cos(ra) * ((rIn + rOut) * 0.5),
        b.y + Math.sin(ra) * ((rIn + rOut) * 0.5),
        ra,
        (rOut - rIn) * 0.56,
        isGild ? 3.8 * a + 1 : 2.2 * a + 0.8,
        i % 2 === 0 ? inner : outer,
        a * 0.92,
      );
    }
  } else if (b.kind === 'heavy_slam') {
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const rg = ctx.createRadialGradient(0, 0, 8, 0, 0, b.radius);
    rg.addColorStop(0, 'rgba(255,190,110,0.45)');
    rg.addColorStop(0.65, 'rgba(232,48,68,0.52)');
    rg.addColorStop(1, 'rgba(130,14,32,0.1)');
    ctx.fillStyle = rg;
    ctx.globalAlpha = a * 0.92;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, b.radius, -b.halfArc, b.halfArc);
    ctx.closePath();
    ctx.fill();

    drawTaperedArcRibbon(ctx, b.radius * 0.92, b.halfArc, 16 * a + 3, '#c81c36', '#ffd9c2', a);
    for (let k = 0; k < 7; k += 1) {
      const ka = -b.halfArc + (k / 6) * b.halfArc * 2;
      drawDustPuff(
        ctx,
        Math.cos(ka) * b.radius * (0.78 + ease * 0.2),
        Math.sin(ka) * b.radius * (0.78 + ease * 0.2),
        10 * a + 3,
        '#d19c70',
        a * 0.45,
      );
    }
  } else if (b.kind === 'heavy_interrupt') {
    // Blinding ivory-gold parry shatter burst
    const rg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.radius * 1.2);
    rg.addColorStop(0, 'rgba(255,252,232,0.85)');
    rg.addColorStop(0.55, 'rgba(255,222,126,0.42)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fff9df';
    ctx.lineWidth = 8 * a + 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 10; k += 1) {
      const ka = (k / 10) * Math.PI * 2 + 0.18;
      drawSpark(
        ctx,
        b.x + Math.cos(ka) * b.radius * 0.96,
        b.y + Math.sin(ka) * b.radius * 0.96,
        ka,
        18 * a + 6,
        4.2 * a + 1,
        k % 2 === 0 ? '#ffffff' : '#ffe89c',
        a,
      );
    }
  } else if (b.kind === 'combo_flash_kiln') {
    // Explosive multi-layer Flash-Kiln detonation: scorching shockwave, 10 flame tongues, sunburst core & shards!
    const outerR = Math.max(b.radius * 1.45, 78 * (0.65 + ease * 0.45));
    const rg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, outerR);
    rg.addColorStop(0, '#fffef0');
    rg.addColorStop(0.28, '#ffda6b');
    rg.addColorStop(0.62, '#ff6824');
    rg.addColorStop(0.88, 'rgba(180, 26, 18, 0.72)');
    rg.addColorStop(1, 'rgba(140, 20, 12, 0)');
    ctx.globalAlpha = a * 0.96;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(b.x, b.y, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Jagged radial kiln-flame petal blast
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#ff9838';
    ctx.strokeStyle = '#fff5cf';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const petals = 10;
    for (let i = 0; i < petals * 2; i += 1) {
      const pa = (i / (petals * 2)) * Math.PI * 2 + ease * 0.35;
      const rad = i % 2 === 0 ? outerR * 1.06 : outerR * 0.56;
      const px = Math.cos(pa) * rad;
      const py = Math.sin(pa) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hot white-gold shockwave ring
    ctx.strokeStyle = '#fff8dc';
    ctx.lineWidth = 7 * a + 2;
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 12; i += 1) {
      const sa = (i / 12) * Math.PI * 2 + ease * 0.6;
      drawCeramicShard(
        ctx,
        b.x + Math.cos(sa) * outerR * (0.58 + ease * 0.52),
        b.y + Math.sin(sa) * outerR * (0.58 + ease * 0.52),
        sa + ease * 2.4,
        0.95,
        i % 2 === 0 ? '#ff6a26' : '#f2c178',
        '#fff9df',
        a,
      );
      drawSpark(
        ctx,
        b.x + Math.cos(sa + 0.16) * outerR * (0.72 + ease * 0.48),
        b.y + Math.sin(sa + 0.16) * outerR * (0.72 + ease * 0.48),
        sa + 0.16,
        17 * a + 5,
        3.8,
        i % 2 === 0 ? '#fffbe0' : '#ff7b3b',
        a,
      );
    }
  } else if (b.kind === 'combo_steam') {
    // Pressurized aqua-ivory billowing steam detonation!
    const outerR = Math.max(b.radius * 1.25, 56 * (0.6 + ease * 0.5));
    for (let i = 0; i < 9; i += 1) {
      const sa = (i / 9) * Math.PI * 2 + b.id * 0.3;
      const dist = outerR * (0.28 + ease * 0.62);
      drawDustPuff(
        ctx,
        b.x + Math.cos(sa) * dist,
        b.y + Math.sin(sa) * dist - ease * 14,
        (outerR * 0.42) * (0.7 + ease * 0.45),
        i % 2 === 0 ? '#f4ffff' : '#8cd8eb',
        a * 0.72,
      );
    }
    ctx.strokeStyle = '#e0fbff';
    ctx.globalAlpha = a * 0.96;
    ctx.lineWidth = 5 * a + 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, outerR, 0, Math.PI * 2);
    ctx.stroke();
  } else if (b.kind === 'combo_brittle' || b.kind === 'seed_pop') {
    const isSeed = b.kind === 'seed_pop';
    const col = isSeed ? '#8bd454' : '#7ae7ff';
    const hi = isSeed ? '#f2ffd0' : '#f2ffff';
    const outerR = Math.max(b.radius * 1.2, 46);
    ctx.strokeStyle = hi;
    ctx.globalAlpha = a * 0.96;
    ctx.lineWidth = 4.6 * a + 1.2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, outerR, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 10; i += 1) {
      const sa = (i / 10) * Math.PI * 2 + 0.2;
      drawCeramicShard(
        ctx,
        b.x + Math.cos(sa) * outerR * (0.48 + ease * 0.7),
        b.y + Math.sin(sa) * outerR * (0.48 + ease * 0.7),
        sa + ease * 2.1,
        0.85,
        col,
        hi,
        a,
      );
    }
  } else if (b.kind === 'shard_shatter') {
    drawDustPuff(ctx, b.x, b.y, b.radius * 0.65, '#d6a47a', a * 0.35);
    for (let i = 0; i < 11; i += 1) {
      const sa = ((b.id * 17 + i * 37) % 360) * (Math.PI / 180);
      const dist = b.radius * (0.45 + ((i * 19) % 10) / 14);
      drawCeramicShard(
        ctx,
        b.x + Math.cos(sa) * dist,
        b.y + Math.sin(sa) * dist - Math.sin(progress * Math.PI) * 14,
        sa + progress * 3.1,
        0.95 + (i % 3) * 0.16,
        i % 2 === 0 ? b.color : '#efe6d6',
        '#fff9ee',
        a,
      );
    }
  } else if (b.kind === 'hero_down') {
    // Dramatic porcelain-ivory + crimson final ceramic shatter for Hero down (distinct from guardian break!)
    const rg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.radius * 1.15);
    rg.addColorStop(0, 'rgba(255, 246, 238, 0.82)');
    rg.addColorStop(0.5, 'rgba(224, 36, 70, 0.45)');
    rg.addColorStop(1, 'rgba(130, 14, 32, 0)');
    ctx.fillStyle = rg;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ff4b66';
    ctx.lineWidth = 7 * a + 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 14; i += 1) {
      const sa = ((b.id * 19 + i * 26) % 360) * (Math.PI / 180);
      const dist = b.radius * (0.42 + ((i * 13) % 10) / 14);
      drawCeramicShard(
        ctx,
        b.x + Math.cos(sa) * dist,
        b.y + Math.sin(sa) * dist - Math.sin(progress * Math.PI) * 16,
        sa + progress * 3.4,
        1.0 + (i % 3) * 0.14,
        i % 3 === 0 ? '#e02446' : '#f4ece0',
        '#ffffff',
        a,
      );
    }
  } else if (b.kind === 'ring_impact' || b.kind === 'hero_crack') {
    ctx.strokeStyle = b.color;
    ctx.globalAlpha = a * 0.96;
    ctx.lineWidth = 6 * a + 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const sa = (i / 6) * Math.PI * 2 + 0.3;
      drawSpark(
        ctx,
        b.x + Math.cos(sa) * b.radius,
        b.y + Math.sin(sa) * b.radius,
        sa,
        10 * a + 3,
        2.5,
        '#fff0e8',
        a * 0.92,
      );
    }
  } else {
    // swarmer_pop: crisp dark-rimmed ceramic pop + warm terracotta puff!
    drawDustPuff(ctx, b.x, b.y, b.radius * 0.85, '#c9966b', a * 0.34);
    for (let i = 0; i < 5; i += 1) {
      const pa = ((b.id * 29 + i * 72) % 360) * (Math.PI / 180);
      const dist = b.radius * (0.55 + (i % 2) * 0.42);
      drawCeramicShard(
        ctx,
        b.x + Math.cos(pa) * dist,
        b.y + Math.sin(pa) * dist - Math.sin(progress * Math.PI) * 8,
        pa + progress * 2.4,
        0.72,
        i % 2 === 0 ? b.color : '#422c26',
        '#ffd9c4',
        a * 0.95,
      );
    }
  }

  ctx.restore();
}

export function drawKilnAmbientWisps(
  ctx: CanvasRenderingContext2D,
  k: RenderState['kilns'][number],
  tick: number,
): void {
  if (!k.hot) return;
  ctx.save();
  for (let i = 0; i < 4; i += 1) {
    const cycle = ((tick * 0.022 + k.id * 0.31 + i * 0.25) % 1);
    const wy = k.y - 24 - cycle * 42;
    const wx = k.x + Math.sin(cycle * Math.PI * 2 + i * 1.4 + k.id) * 9;
    const alpha = Math.sin(cycle * Math.PI) * 0.7;
    if (i % 2 === 0) {
      drawDustPuff(ctx, wx, wy, 4.5 + cycle * 4.5, '#f6e7cb', alpha * 0.38);
    } else {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffe5a6';
      ctx.beginPath();
      ctx.arc(wx, wy, 2.2 * (1 - cycle * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawBossSmokeWisps(
  ctx: CanvasRenderingContext2D,
  e: RenderState['enemies'][number],
  tick: number,
): void {
  if (e.role !== 'boss') return;
  const r = e.radius * 1.4;
  ctx.save();
  for (const dir of [-1, 1] as const) {
    for (let i = 0; i < 3; i += 1) {
      const cycle = ((tick * 0.026 + i * 0.33 + (dir > 0 ? 0.17 : 0)) % 1);
      const sx = e.x + dir * r * 0.7 + Math.sin(cycle * 5 + i) * 7;
      const sy = e.y - r * 1.15 - cycle * 34;
      const alpha = Math.sin(cycle * Math.PI) * 0.48;
      drawDustPuff(ctx, sx, sy, 5 + cycle * 7, '#2d1e1b', alpha);
      if (i === 0) {
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = '#ff6a38';
        ctx.beginPath();
        ctx.arc(sx, sy + 6, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export interface AftermathDecal {
  id: number;
  x: number;
  y: number;
  bornTick: number;
  lifeTicks: number;
  radius: number;
  kind: 'scorch' | 'shards';
}

export function drawAftermathDecals(
  ctx: CanvasRenderingContext2D,
  decals: readonly AftermathDecal[],
  tick: number,
): void {
  ctx.save();
  for (const d of decals) {
    const age = tick - d.bornTick;
    if (age < 0 || age >= d.lifeTicks) continue;
    const alpha = Math.pow(1 - age / d.lifeTicks, 1.35);
    ctx.globalAlpha = alpha * (d.kind === 'scorch' ? 0.34 : 0.46);
    if (d.kind === 'scorch') {
      const g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.radius);
      g.addColorStop(0, '#2a120a');
      g.addColorStop(0.55, '#471e10');
      g.addColorStop(1, 'rgba(71,30,16,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.radius, d.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 0; i < 4; i += 1) {
        const a = detHash(d.id * 17 + i * 31) * Math.PI * 2;
        const dist = d.radius * (0.35 + detHash(d.id * 29 + i * 13) * 0.65);
        drawCeramicShard(
          ctx,
          d.x + Math.cos(a) * dist,
          d.y + Math.sin(a) * dist * 0.72,
          a,
          0.45 + detHash(d.id * 11 + i) * 0.25,
          i % 2 === 0 ? '#5c3b2c' : '#c8a684',
          '#efe2cb',
          alpha * 0.55,
        );
      }
    }
  }
  ctx.restore();
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  bornTick: number;
  lifeTicks: number;
  scale: number;
}

export function drawFloatingCallouts(
  ctx: CanvasRenderingContext2D,
  callouts: readonly FloatingCallout[],
  tick: number,
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const c of callouts) {
    const age = tick - c.bornTick;
    if (age < 0 || age >= c.lifeTicks) continue;
    const t = age / c.lifeTicks;
    const pop = t < 0.14 ? 0.7 + (t / 0.14) * 0.45 : 1.15 - (t - 0.14) * 0.2;
    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const dy = -age * 0.85 - 24;
    ctx.save();
    ctx.translate(c.x, c.y + dy);
    ctx.scale(c.scale * pop, c.scale * pop);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = '900 13px Georgia, system-ui, serif';
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = '#1d0f09';
    ctx.lineJoin = 'round';
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
