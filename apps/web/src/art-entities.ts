/**
 * Sculpted rigid-jointed 2.5D glazed-ceramic entities, volcanic enemies, kilns, pillars,
 * and Hearthstone-caliber card portraits.
 *
 * Strictly honors SUNGLAZE visual discipline:
 * - Zero external or AI images ($0, 100% deterministic TypeScript Canvas 2D).
 * - Rigid articulated ceramic segments (zero stretchy AI limbs).
 * - Molten gold (#ffcb2e / #fff2a6 / #ffb91f) reserved STRICTLY for 3-piece Gild-Fused guardians.
 * - White ceramic strictly as trim (except Hero's Tier-1 Porcelain-Ivory helm).
 * - High-contrast matte obsidian/charcoal enemies so bright player band + crimson danger rings pop.
 */
import { GUARDIAN_CATALOG, PAYLOAD_CATALOG } from '@game/sim-core';
import type {
  EnemyRole,
  GuardianGlaze,
  GuardianKind,
  PayloadId,
  RenderState,
} from '@game/sim-core';

export const GLAZE_PALETTE: Record<
  GuardianGlaze,
  { body: string; shade: string; deep: string; highlight: string; trim: string }
> = {
  cobalt: {
    body: '#2269b5',
    shade: '#15447a',
    deep: '#0c2749',
    highlight: '#7cc0ff',
    trim: '#f5efe2',
  },
  celadon: {
    body: '#2c9c85',
    shade: '#196959',
    deep: '#0d3f35',
    highlight: '#84e8d2',
    trim: '#f5efe2',
  },
  ochre: {
    body: '#bd6120',
    shade: '#823f11',
    deep: '#4d2308',
    highlight: '#f0a663',
    trim: '#f5efe2',
  },
  plum: {
    body: '#813e84',
    shade: '#542456',
    deep: '#311333',
    highlight: '#d691d9',
    trim: '#f5efe2',
  },
  indigo: {
    body: '#4850b0',
    shade: '#2b3075',
    deep: '#181c47',
    highlight: '#a3aaff',
    trim: '#f5efe2',
  },
  jade: {
    body: '#3b9251',
    shade: '#225d31',
    deep: '#12381c',
    highlight: '#93e5a6',
    trim: '#f5efe2',
  },
};

function drawCeramicHighlightArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, -0.35, Math.PI * 1.05, Math.PI * 1.72);
  ctx.stroke();
  ctx.restore();
}

export function drawSculptedPayloadGlyph(
  ctx: CanvasRenderingContext2D,
  id: PayloadId,
  x: number,
  y: number,
  r: number,
): void {
  const def = PAYLOAD_CATALOG[id];
  ctx.save();
  ctx.translate(x, y);

  // Subtle recessed ceramic enamel glow backing
  const bg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.05);
  bg.addColorStop(0, def.accent);
  bg.addColorStop(1, 'rgba(18, 26, 32, 0.25)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = def.color;
  ctx.strokeStyle = '#1b1410';
  ctx.lineWidth = Math.max(1, r * 0.16);

  if (id === 'kiln_ember') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.02);
    ctx.quadraticCurveTo(r * 0.88, -r * 0.05, r * 0.18, r * 0.92);
    ctx.lineTo(0, r * 0.66);
    ctx.lineTo(-r * 0.18, r * 0.92);
    ctx.quadraticCurveTo(-r * 0.88, -r * 0.05, 0, -r * 1.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3d4';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16, r * 0.28, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'resin_coat') {
    ctx.beginPath();
    ctx.roundRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44, r * 0.34);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2ab6d';
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.2, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'tide_surge') {
    ctx.beginPath();
    ctx.arc(0, r * 0.16, r * 0.84, Math.PI * 1.02, Math.PI * 1.98);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.08, -r * 0.82, r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e4fbff';
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath();
    ctx.arc(0, r * 0.18, r * 0.56, Math.PI * 1.15, Math.PI * 1.72);
    ctx.stroke();
  } else if (id === 'crescendo_echo') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = Math.max(1.5, r * 0.28);
    ctx.beginPath();
    ctx.arc(-r * 0.26, 0, r * 0.54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.28, 0, r * 0.54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'breaker_wedge') {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.98);
    ctx.lineTo(r * 0.88, r * 0.72);
    ctx.lineTo(0, r * 0.45);
    ctx.lineTo(-r * 0.88, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6e2';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(r * 0.28, r * 0.25);
    ctx.lineTo(-r * 0.1, r * 0.2);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'seeded_burst') {
    for (const [ox, oy] of [
      [0, -r * 0.44],
      [-r * 0.46, r * 0.34],
      [r * 0.46, r * 0.34],
    ] as const) {
      ctx.beginPath();
      ctx.arc(ox, oy, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#e7ffbe';
    ctx.beginPath();
    ctx.arc(-r * 0.1, -r * 0.54, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'tempo_spark') {
    ctx.beginPath();
    ctx.moveTo(r * 0.24, -r * 0.98);
    ctx.lineTo(-r * 0.58, r * 0.06);
    ctx.lineTo(-r * 0.02, r * 0.06);
    ctx.lineTo(-r * 0.22, r * 0.98);
    ctx.lineTo(r * 0.58, -r * 0.06);
    ctx.lineTo(r * 0.02, -r * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // twin_arc
    ctx.strokeStyle = def.color;
    ctx.lineWidth = Math.max(1.6, r * 0.3);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, -0.92, 0.92);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, Math.PI - 0.92, Math.PI + 0.92);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Shared sculpted anatomy drawer for both on-field guardians AND card portraits.
 * Uses rigid ceramic plates oriented facing +X when `forPortrait = false`, or upright
 * hero-facing bust when `forPortrait = true`.
 */
function drawBeastSculpt(
  ctx: CanvasRenderingContext2D,
  kind: GuardianKind,
  r: number,
  glaze: GuardianGlaze,
  tick: number,
  pulse01: number,
  gilded: boolean,
  hitFlash: boolean,
  forPortrait: boolean,
): void {
  const pal = GLAZE_PALETTE[glaze];
  const ink = '#21130d';
  const strokeCol = gilded ? '#ffb91f' : pal.trim;
  const strokeW = gilded ? Math.max(2.4, r * 0.16) : Math.max(1.6, r * 0.1);
  const breathe = Math.sin(tick * 0.09 + (kind === 'crane' ? 1.2 : 0)) * (forPortrait ? 0.03 : 0.07);
  const lunge = pulse01 * (forPortrait ? 0 : r * 0.25);

  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.25);
  if (hitFlash) {
    grad.addColorStop(0, '#fff7ef');
    grad.addColorStop(1, '#f3bfb2');
  } else {
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.4, pal.body);
    grad.addColorStop(1, pal.deep);
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'lion') {
    // 1. Sculpted tufted tail sweeping behind
    if (!forPortrait) {
      const wag = Math.sin(tick * 0.12) * 0.18;
      ctx.save();
      ctx.rotate(wag);
      ctx.strokeStyle = pal.shade;
      ctx.lineWidth = r * 0.22;
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, r * 0.55);
      ctx.quadraticCurveTo(-r * 1.15, r * 0.95, -r * 1.38, r * 0.48);
      ctx.stroke();
      ctx.fillStyle = gilded ? '#ffcb2e' : pal.highlight;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-r * 1.38, r * 0.46, r * 0.2, r * 0.14, -0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Planted ceramic forepaws
    if (!forPortrait) {
      ctx.fillStyle = pal.shade;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.ellipse(side * r * 0.54, r * 0.72 + lunge * 0.3, r * 0.26, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 3. Outer radial shadow mane collar (sculpted flared spikes)
    const manePts = 12;
    ctx.fillStyle = gilded ? '#965d00' : pal.deep;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < manePts * 2; i += 1) {
      const a = (i / (manePts * 2)) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.24 : r * 0.94;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Sunlit glazed crown mane (gilded filigree gold if 3/3!)
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    for (let i = 0; i < manePts * 2; i += 1) {
      const a = (i / (manePts * 2)) * Math.PI * 2 - Math.PI / 2 + 0.13;
      const rad = i % 2 === 0 ? r * 1.08 : r * 0.78;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad - r * 0.04;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5. Rounded lion ears
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = pal.body;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(side * r * 0.56, -r * 0.62, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.arc(side * r * 0.56, -r * 0.62, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Sculpted cobalt ceramic snout/brow plate
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.06, r * 0.68, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce glazed brow ridge + pale ivory eyes + bronze nose
    if (forPortrait) {
      // Muzzle cheeks
      ctx.fillStyle = pal.trim;
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, r * 0.18, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.2, r * 0.18, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d1c16';
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, r * 0.04);
      ctx.lineTo(r * 0.14, r * 0.04);
      ctx.lineTo(0, r * 0.2);
      ctx.closePath();
      ctx.fill();
      // Sharp ivory eyes
      ctx.fillStyle = gilded ? '#fff2a6' : '#f7f1e3';
      ctx.beginPath();
      ctx.moveTo(-r * 0.38, -r * 0.2);
      ctx.lineTo(-r * 0.14, -r * 0.12);
      ctx.lineTo(-r * 0.32, -r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.38, -r * 0.2);
      ctx.lineTo(r * 0.14, -r * 0.12);
      ctx.lineTo(r * 0.32, -r * 0.04);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = gilded ? '#fff2a6' : '#f8f2e2';
      ctx.beginPath();
      ctx.arc(-r * 0.26, -r * 0.36, r * 0.11, 0, Math.PI * 2);
      ctx.arc(r * 0.26, -r * 0.36, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCeramicHighlightArc(ctx, -r * 0.18, -r * 0.32, r * 0.42, r * 0.24, '#e6f3ff');
  } else if (kind === 'crane') {
    const flap = (breathe * 0.9 + pulse01 * 0.35) * 0.55;

    // Twin articulated 3-feather glazed wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.28, -r * 0.04);
      ctx.rotate(side * (0.28 + flap));

      // Outer primary wing plate
      ctx.fillStyle = pal.shade;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.2);
      ctx.quadraticCurveTo(side * r * 1.15, -r * 0.65, side * r * 1.38, r * 0.16);
      ctx.lineTo(side * r * 0.72, r * 0.56);
      ctx.lineTo(0, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glazed upper feather tier with crisp porcelain tips
      ctx.fillStyle = grad;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = Math.max(1.2, strokeW * 0.85);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.22);
      ctx.quadraticCurveTo(side * r * 0.88, -r * 0.5, side * r * 1.16, r * 0.04);
      ctx.lineTo(side * r * 0.64, r * 0.36);
      ctx.lineTo(0, r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Feather vane grooves
      ctx.strokeStyle = 'rgba(245, 239, 226, 0.58)';
      ctx.lineWidth = 1.1;
      for (let f = 1; f <= 3; f += 1) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.25, -r * 0.04 + f * r * 0.08);
        ctx.lineTo(side * r * (0.68 + f * 0.12), r * (0.04 + f * 0.09));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Layered fan tail plume
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, r * 0.42);
    ctx.lineTo(r * 0.38, r * 1.08);
    ctx.lineTo(0, r * 0.88);
    ctx.lineTo(-r * 0.38, r * 1.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central sleek glazed body oval
    ctx.fillStyle = grad;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.02, r * 0.54, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted crane head crest + razor ivory beak
    const neckY = forPortrait ? -r * 0.68 : -r * 0.82;
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, neckY + r * 0.14, r * 0.26, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crest crown plume (vermilion-terracotta dot accent, never gold!)
    ctx.fillStyle = gilded ? '#ffcb2e' : '#c94c38';
    ctx.beginPath();
    ctx.arc(0, neckY - r * 0.08, r * 0.16, 0, Math.PI * 2);
    ctx.fill();

    // Sharp ivory lance beak
    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (forPortrait) {
      ctx.moveTo(r * 0.12, neckY + r * 0.02);
      ctx.lineTo(r * 0.78, neckY + r * 0.26);
      ctx.lineTo(r * 0.08, neckY + r * 0.22);
    } else {
      ctx.moveTo(-r * 0.12, neckY - r * 0.02);
      ctx.lineTo(0, neckY - r * 0.62 - lunge * 0.4);
      ctx.lineTo(r * 0.12, neckY - r * 0.02);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (forPortrait) {
      ctx.fillStyle = '#1b1410';
      ctx.beginPath();
      ctx.arc(r * 0.1, neckY + r * 0.02, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCeramicHighlightArc(ctx, -r * 0.16, -r * 0.22, r * 0.28, r * 0.36, '#e2fff8');
  } else if (kind === 'boar') {
    // Heavy sculpted trotter hooves
    if (!forPortrait) {
      ctx.fillStyle = '#332018';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      for (const side of [-1, 1] as const) {
        ctx.beginPath();
        ctx.roundRect(side * r * 0.68 - r * 0.18, r * 0.44, r * 0.36, r * 0.42, 4);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Thick armored ochre back carapace + shoulder plates
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-r * 0.98, -r * 0.78, r * 1.96, r * 1.68, r * 0.45);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.88, r * 0.68);
    ctx.lineTo(-r * 0.94, -r * 0.28);
    ctx.quadraticCurveTo(-r * 0.48, -r * 0.92, 0, -r * 0.82);
    ctx.quadraticCurveTo(r * 0.48, -r * 0.92, r * 0.94, -r * 0.28);
    ctx.lineTo(r * 0.88, r * 0.68);
    ctx.quadraticCurveTo(0, r * 0.88, -r * 0.88, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Central raised dark terracotta bristle ridge
    ctx.fillStyle = gilded ? '#ffcb2e' : pal.shade;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.16, -r * 0.56, r * 0.32, r * 1.15, 4);
    ctx.fill();
    ctx.stroke();

    // Two curved porcelain-ivory tusks jutting unmistakably forward!
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#f8f0dc';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.36, -r * 0.54);
      ctx.quadraticCurveTo(
        side * r * 0.92,
        -r * 0.88,
        side * r * 0.56,
        -r * 1.28 - lunge * 0.35,
      );
      ctx.quadraticCurveTo(side * r * 0.62, -r * 0.92, side * r * 0.18, -r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Broad sculpted boar snout bridge
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, forPortrait ? r * 0.2 : -r * 0.62, r * 0.36, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2d1a12';
    ctx.beginPath();
    ctx.arc(-r * 0.12, forPortrait ? r * 0.2 : -r * 0.65, r * 0.06, 0, Math.PI * 2);
    ctx.arc(r * 0.12, forPortrait ? r * 0.2 : -r * 0.65, r * 0.06, 0, Math.PI * 2);
    ctx.fill();

    // Fierce narrow brow eyes
    if (forPortrait) {
      ctx.fillStyle = '#f8f2e2';
      ctx.beginPath();
      ctx.arc(-r * 0.36, -r * 0.16, r * 0.1, 0, Math.PI * 2);
      ctx.arc(r * 0.36, -r * 0.16, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    drawCeramicHighlightArc(ctx, -r * 0.34, -r * 0.38, r * 0.34, r * 0.22, '#ffe1be');
  } else if (kind === 'owl') {
    const flap = breathe * 0.6;
    // Layered scalloped feather cloak wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * flap * 0.5);
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.45);
      ctx.quadraticCurveTo(side * r * 1.24, -r * 0.28, side * r * 1.18, r * 0.56);
      ctx.lineTo(side * r * 0.66, r * 0.96);
      ctx.lineTo(side * r * 0.32, r * 0.68);
      ctx.lineTo(0, r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Domed plum feather body
    ctx.fillStyle = grad;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.88, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swept feathered ear-tuft horns (distinct owl silhouette!)
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.22, -r * 0.62);
      ctx.lineTo(side * r * 0.86, -r * 1.26);
      ctx.lineTo(side * r * 0.72, -r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Pale carved porcelain heart-shaped facial disc
    ctx.fillStyle = '#ebe1d0';
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.46);
    ctx.quadraticCurveTo(r * 0.58, -r * 0.78, r * 0.54, -r * 0.14);
    ctx.quadraticCurveTo(r * 0.32, r * 0.16, 0, r * 0.1);
    ctx.quadraticCurveTo(-r * 0.32, r * 0.16, -r * 0.54, -r * 0.14);
    ctx.quadraticCurveTo(-r * 0.58, -r * 0.78, 0, -r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Expressive glowing pale ivory-aqua eyes (NO molten gold!)
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#24151c';
      ctx.beginPath();
      ctx.arc(side * r * 0.26, -r * 0.26, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = gilded ? '#fff2a6' : '#f2ede0';
      ctx.beginPath();
      ctx.arc(side * r * 0.26, -r * 0.26, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tiny hooked obsidian beak
    ctx.fillStyle = '#332018';
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, -r * 0.14);
    ctx.lineTo(r * 0.1, -r * 0.14);
    ctx.lineTo(0, r * 0.08);
    ctx.closePath();
    ctx.fill();

    drawCeramicHighlightArc(ctx, -r * 0.3, -r * 0.46, r * 0.35, r * 0.2, '#f4d6f5');
  } else if (kind === 'ibis') {
    const flap = breathe * 0.7;
    // Swept crescent sickle-wings (iconic curved arc silhouette!)
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * flap * 0.55);
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.65);
      ctx.quadraticCurveTo(side * r * 1.48, -r * 0.42, side * r * 0.92, r * 0.98);
      ctx.quadraticCurveTo(side * r * 0.55, r * 0.34, 0, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = grad;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = Math.max(1.2, strokeW * 0.85);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.quadraticCurveTo(side * r * 1.18, -r * 0.34, side * r * 0.74, r * 0.76);
      ctx.quadraticCurveTo(side * r * 0.4, r * 0.22, 0, r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Central slender royal body
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.42, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted head + long curved ivory scimitar beak!
    ctx.fillStyle = pal.highlight;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -r * 0.58, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (forPortrait) {
      ctx.moveTo(r * 0.14, -r * 0.64);
      ctx.quadraticCurveTo(r * 0.88, -r * 0.48, r * 0.76, r * 0.08);
      ctx.quadraticCurveTo(r * 0.56, -r * 0.3, r * 0.08, -r * 0.44);
    } else {
      ctx.moveTo(-r * 0.1, -r * 0.72);
      ctx.quadraticCurveTo(r * 0.28, -r * 1.18, r * 0.04, -r * 1.42 - lunge * 0.3);
      ctx.quadraticCurveTo(-r * 0.02, -r * 1.08, -r * 0.16, -r * 0.72);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawCeramicHighlightArc(ctx, -r * 0.12, -r * 0.24, r * 0.2, r * 0.35, '#d6d9ff');
  } else {
    // Tortoise: 4 articulated armored flippers + stout sculpted head + domed scute carapace!
    const paddle = Math.sin(tick * 0.08) * 0.12;
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    const flippers: Array<[number, number, number]> = [
      [-0.86, -0.58, -0.6 + paddle],
      [0.86, -0.58, 0.6 - paddle],
      [-0.82, 0.64, -2.4 - paddle],
      [0.82, 0.64, 2.4 + paddle],
    ];
    for (const [fx, fy, fa] of flippers) {
      ctx.save();
      ctx.translate(fx * r, fy * r);
      ctx.rotate(fa);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.38, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Protruding carved jade head
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, forPortrait ? -r * 0.88 : -r * 1.02, r * 0.32, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8f2e2';
    ctx.beginPath();
    ctx.arc(-r * 0.12, forPortrait ? -r * 0.96 : -r * 1.12, r * 0.065, 0, Math.PI * 2);
    ctx.arc(r * 0.12, forPortrait ? -r * 0.96 : -r * 1.12, r * 0.065, 0, Math.PI * 2);
    ctx.fill();

    // Outer scalloped porcelain skirt shell rim
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * r * 1.06;
      const py = Math.sin(a) * r * 0.98;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Domed jade carapace inner fill
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.84, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inlaid hexagonal glazed scute seams (unmistakable tortoise shell!)
    ctx.strokeStyle = gilded ? '#fff2a6' : 'rgba(245, 239, 226, 0.72)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const hx = Math.cos(a) * r * 0.48;
      const hy = Math.sin(a) * r * 0.44;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.44);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.84);
      ctx.stroke();
    }

    drawCeramicHighlightArc(ctx, -r * 0.24, -r * 0.34, r * 0.42, r * 0.24, '#dfffe7');
  }

  ctx.restore();
}

export function drawSculptedGuardian(
  ctx: CanvasRenderingContext2D,
  g: RenderState['guardians'][number],
  state: RenderState,
): void {
  const pal = GLAZE_PALETTE[g.glaze];
  const pulseScale = 1 + g.pulse01 * 0.22;
  const r = g.radius * 1.12 * pulseScale * (g.pieces >= 2 ? 1.07 : 1);

  if (g.shattered) {
    ctx.save();
    ctx.translate(g.x, g.y);
    // Faint broken porcelain shards resting inside reform ring
    for (let i = 0; i < 4; i += 1) {
      const sa = i * 1.57 + 0.4;
      ctx.save();
      ctx.translate(Math.cos(sa) * r * 0.48, Math.sin(sa) * r * 0.42);
      ctx.rotate(sa);
      ctx.fillStyle = i % 2 === 0 ? pal.body : '#ebe2d0';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(5, 0);
      ctx.lineTo(-1, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(246, 240, 228, 0.38)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = g.gilded ? '#ffcb2e' : pal.highlight;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.reformProgress01);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Grounded oval morning-sun cast shadow (bottom-right offset)
  ctx.fillStyle = 'rgba(28, 13, 8, 0.46)';
  ctx.beginPath();
  ctx.ellipse(g.x + 4, g.y + 9, r * 1.08, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Molten gold pulsing halo STRICTLY on 3-piece Gild-Fused guardians!
  if (g.gilded) {
    const gPulse = 1 + Math.sin(state.tick * 0.16) * 0.08;
    const gHalo = ctx.createRadialGradient(g.x, g.y, r * 0.5, g.x, g.y, (r + 14) * gPulse);
    gHalo.addColorStop(0, 'rgba(255, 203, 46, 0.25)');
    gHalo.addColorStop(1, 'rgba(255, 203, 46, 0)');
    ctx.fillStyle = gHalo;
    ctx.beginPath();
    ctx.arc(g.x, g.y, (r + 14) * gPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffcb2e';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(g.x, g.y, (r + 9) * gPulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Luminous traveling warm-ivory Chorus halo (zero gold confusion!)
  if (state.chorus.mode === 'chorus' && g.lit) {
    ctx.strokeStyle = state.chorus.readyFull ? '#fffaf0' : '#f3e4bd';
    ctx.lineWidth = state.chorus.readyFull ? 4 : 2.8;
    ctx.beginPath();
    ctx.arc(g.x, g.y, r + 5.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Rotate beast face cleanly toward its autonomous combat facing (+PI/2 since sculpt faces -Y/up)
  const faceAngle = Math.atan2(g.facingY, g.facingX) + Math.PI / 2;
  ctx.save();
  ctx.translate(g.x, g.y);

  ctx.save();
  ctx.rotate(faceAngle);
  drawBeastSculpt(
    ctx,
    g.kind,
    r,
    g.glaze,
    state.tick,
    g.pulse01,
    g.gilded,
    g.hitFlash01 > 0.55,
    false,
  );
  ctx.restore();

  // Upright molten-gold imperial crown rising above 3-piece Gild-Fused silhouette
  if (g.gilded) {
    ctx.fillStyle = '#ffcb2e';
    ctx.strokeStyle = '#4a2900';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-8, -r * 1.1);
    ctx.lineTo(-4.5, -r * 1.62);
    ctx.lineTo(0, -r * 1.3);
    ctx.lineTo(4.5, -r * 1.62);
    ctx.lineTo(8, -r * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff2a6';
    ctx.beginPath();
    ctx.arc(0, -r * 1.28, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Progressive dark ceramic cracks
  if (g.cracks > 0) {
    ctx.strokeStyle = '#fff8ec';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.55);
    ctx.lineTo(-r * 0.12, -r * 0.08);
    if (g.cracks >= 2) ctx.lineTo(r * 0.4, r * 0.44);
    if (g.cracks >= 3) {
      ctx.moveTo(r * 0.5, -r * 0.5);
      ctx.lineTo(r * 0.04, r * 0.08);
      ctx.lineTo(-r * 0.4, r * 0.55);
    }
    ctx.stroke();

    ctx.strokeStyle = '#1f100b';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // Open translucent glaze-core payload socket (tucked lower so sculpted faces stay clear!)
  const hasPayloads = g.payloads.length > 0;
  const coreW = g.maxPayloadSlots >= 2 ? r * 0.88 : r * 0.56;
  const coreH = hasPayloads ? r * 0.48 : r * 0.36;
  const coreY = r * 0.34;
  ctx.fillStyle = hasPayloads ? '#182227' : 'rgba(20, 30, 36, 0.72)';
  ctx.strokeStyle = g.gilded ? '#ffcb2e' : pal.highlight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-coreW / 2, coreY - coreH / 2, coreW, coreH, 4.5);
  ctx.fill();
  ctx.stroke();

  if (g.payloads.length === 1) {
    drawSculptedPayloadGlyph(ctx, g.payloads[0]!, 0, coreY, 4.2);
  } else if (g.payloads.length >= 2) {
    drawSculptedPayloadGlyph(ctx, g.payloads[0]!, -5.2, coreY, 3.6);
    drawSculptedPayloadGlyph(ctx, g.payloads[1]!, 5.2, coreY, 3.6);
  } else if (state.chorus.mode === 'chorus' && g.lit) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(0, coreY, 2.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawSculptedPortrait(
  canvas: HTMLCanvasElement,
  kind: GuardianKind,
  gilded: boolean,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const def = GUARDIAN_CATALOG[kind];
  const pal = GLAZE_PALETTE[def.glaze];

  // Rich Hearthstone-inspired studio medallion backdrop (warm slate-to-glaze radial rim)
  const bg = ctx.createRadialGradient(w * 0.36, h * 0.28, 3, w * 0.5, h * 0.5, w * 0.68);
  if (gilded) {
    bg.addColorStop(0, '#6e4e18');
    bg.addColorStop(0.55, '#3b280c');
    bg.addColorStop(1, '#1c1408');
  } else {
    bg.addColorStop(0, pal.shade);
    bg.addColorStop(0.6, '#233039');
    bg.addColorStop(1, '#141c22');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed architectural arch framing bust
  ctx.strokeStyle = gilded ? 'rgba(255, 224, 128, 0.45)' : 'rgba(245, 239, 226, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.54, w * 0.41, Math.PI * 0.9, Math.PI * 2.1);
  ctx.stroke();

  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  drawBeastSculpt(ctx, kind, Math.min(w, h) * 0.3, def.glaze, 0, 0, gilded, false, true);
  ctx.restore();

  // Inner ceramic vignette frame border
  ctx.strokeStyle = gilded ? '#ffcb2e' : 'rgba(245, 239, 226, 0.35)';
  ctx.lineWidth = gilded ? 2.5 : 1.5;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
}

export function drawSculptedHero(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const h = state.hero;
  const angle = Math.atan2(h.facingY, h.facingX);
  const invulnBlink = h.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0;
  const strikeSwing = Math.max(0, state.chorus.recentStrikeFlash01);

  // Segmented Tier-1 locator ring matching remaining Integrity quarters
  const segCount = Math.max(1, h.maxCracks);
  const gap = 0.22;
  const span = (Math.PI * 2) / segCount;
  for (let s = 0; s < segCount - h.crackCount; s += 1) {
    const a0 = -Math.PI / 2 + s * span + gap / 2;
    const a1 = -Math.PI / 2 + (s + 1) * span - gap / 2;
    ctx.strokeStyle = state.chorus.readyFull ? '#fffaf0' : 'rgba(248, 242, 230, 0.9)';
    ctx.lineWidth = state.chorus.readyFull ? 4.2 : 3;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.radius + 10, a0, a1);
    ctx.stroke();
  }

  // Critical 1/4 Integrity hollow pulsing warning halo (NO crimson fill!)
  if (h.crackCount >= h.maxCracks - 1) {
    const pulse = 1 + Math.sin(state.tick * 0.24) * 0.14;
    ctx.strokeStyle = '#ff6e64';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(h.x, h.y, (h.radius + 16) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff3e0';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(h.x, h.y, (h.radius + 19) * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Grounded morning-sun cast shadow
  ctx.fillStyle = 'rgba(26, 12, 7, 0.54)';
  ctx.beginPath();
  ctx.ellipse(h.x + 4, h.y + 10, h.radius * 1.18, h.radius * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(angle);
  if (invulnBlink) ctx.globalAlpha = 0.72;

  // Rigid 3-plate fracture separation at 1/4 Integrity
  const splitOff = h.crackCount >= 3 ? 2.6 : 0;
  const flutter = Math.sin(state.tick * 0.18) * 1.8;

  // Articulated short ivory-trimmed vanguard cloak behind torso
  ctx.fillStyle = '#1f3954';
  ctx.strokeStyle = '#160d09';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-h.radius * 0.35, -h.radius * 0.65);
  ctx.lineTo(-h.radius * 1.25, -h.radius * 0.58 + flutter);
  ctx.lineTo(-h.radius * 1.02, 0);
  ctx.lineTo(-h.radius * 1.25, h.radius * 0.58 + flutter);
  ctx.lineTo(-h.radius * 0.35, h.radius * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right-side articulated Ceramic Kiln-Breaker Halberd (swings on Strike!)
  ctx.save();
  ctx.translate(h.radius * 0.1, h.radius * 0.88);
  ctx.rotate(-0.35 + strikeSwing * 1.25);
  // Shaft
  ctx.strokeStyle = '#5c3c28';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-h.radius * 0.6, 0);
  ctx.lineTo(h.radius * 1.22, 0);
  ctx.stroke();
  // Porcelain-edged crescent hammer blade
  ctx.fillStyle = state.chorus.readyFull ? '#fffaf0' : '#d5e4f2';
  ctx.strokeStyle = '#1d120c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(h.radius * 0.92, -6);
  ctx.lineTo(h.radius * 1.44, -2);
  ctx.lineTo(h.radius * 1.44, 5);
  ctx.lineTo(h.radius * 0.92, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Left-side fluted Porcelain Kite Buckler
  ctx.save();
  ctx.translate(h.radius * 0.42, -h.radius * 0.92);
  ctx.fillStyle = '#29496b';
  ctx.strokeStyle = '#f5efe2';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-6, -5);
  ctx.lineTo(8, -4);
  ctx.lineTo(12, 0);
  ctx.lineTo(8, 4);
  ctx.lineTo(-6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Upper & lower armored Kiln-Slate Pauldrons with Porcelain bevel trim
  for (const dir of [-1, 1] as const) {
    ctx.save();
    ctx.translate(0, dir * splitOff);
    const pGrad = ctx.createLinearGradient(-h.radius, dir * -h.radius, h.radius * 0.6, dir * h.radius);
    pGrad.addColorStop(0, h.hitFlash01 > 0.2 ? '#ffa49c' : '#3a4e5e');
    pGrad.addColorStop(1, h.hitFlash01 > 0.2 ? '#d9534f' : '#1b262f');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#1a100b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(
      -h.radius * 0.88,
      dir < 0 ? -h.radius * 1.02 : 0,
      h.radius * 1.5,
      h.radius * 1.02,
      8,
    );
    ctx.fill();
    ctx.stroke();

    // Subtle porcelain rim stripe across shoulder plate
    ctx.strokeStyle = '#f2e8d7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-h.radius * 0.55, dir * h.radius * 0.72);
    ctx.lineTo(h.radius * 0.36, dir * h.radius * 0.72);
    ctx.stroke();
    ctx.restore();
  }

  // Sculpted Porcelain-Ivory central helm dome (Tier-1 pop!)
  ctx.save();
  ctx.translate(-splitOff * 0.4, 0);
  const hGrad = ctx.createRadialGradient(-2, -4, 1, 2, 0, h.radius * 0.76);
  if (h.hitFlash01 > 0.2) {
    hGrad.addColorStop(0, '#ffe4e0');
    hGrad.addColorStop(1, '#f09c94');
  } else {
    hGrad.addColorStop(0, '#fffdf7');
    hGrad.addColorStop(0.65, '#f0e7d6');
    hGrad.addColorStop(1, '#c8bba4');
  }
  ctx.fillStyle = hGrad;
  ctx.strokeStyle = '#1b110c';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(2, 0, h.radius * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Swept porcelain crest ridge along center of helm
  ctx.fillStyle = '#c84d3a';
  ctx.strokeStyle = '#1b110c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-h.radius * 0.62, -3.2, h.radius * 0.76, 6.4, 3);
  ctx.fill();
  ctx.stroke();

  // Glowing sapphire visor slit pointing cleanly toward movement/aim facing
  ctx.fillStyle = '#1d5ca3';
  ctx.strokeStyle = '#0f2f57';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(h.radius * 0.66, 0);
  ctx.lineTo(h.radius * 0.2, -5.5);
  ctx.lineTo(h.radius * 0.28, 0);
  ctx.lineTo(h.radius * 0.2, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp bright ivory glint inside sapphire visor
  ctx.fillStyle = '#9cd1ff';
  ctx.beginPath();
  ctx.arc(h.radius * 0.42, -1.6, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Dramatic high-contrast ceramic fractures across helm & pauldrons
  if (h.crackCount > 0) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-12, -11);
    ctx.lineTo(-1, -1);
    if (h.crackCount >= 2) ctx.lineTo(10, 11);
    if (h.crackCount >= 3) {
      ctx.moveTo(-10, 14);
      ctx.lineTo(0, 1);
      ctx.lineTo(12, -12);
    }
    ctx.stroke();

    ctx.strokeStyle = '#160c08';
    ctx.lineWidth = h.crackCount >= 3 ? 3.2 : 2.6;
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

export function drawSculptedEnemy(
  ctx: CanvasRenderingContext2D,
  e: RenderState['enemies'][number],
  tick: number,
): void {
  const angle = Math.atan2(e.facingY, e.facingX);
  const r = e.radius;
  const flash = e.hitFlash01 > 0.2;

  // Grounded contact shadow matching top-left morning sun
  ctx.fillStyle = e.role === 'boss' ? 'rgba(20, 9, 6, 0.56)' : 'rgba(26, 12, 8, 0.46)';
  ctx.beginPath();
  ctx.ellipse(e.x + 3, e.y + r * 0.48, r * 1.1, r * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(e.x, e.y);

  const role: EnemyRole = e.role;
  if (role === 'swarmer') {
    ctx.rotate(angle);
    const scuttle = Math.sin(tick * 0.5 + e.id * 1.7) * 0.35;

    // 6 articulated matte-chitin beetle legs
    ctx.strokeStyle = '#1f1513';
    ctx.lineWidth = 1.8;
    for (const side of [-1, 1] as const) {
      for (const leg of [-0.55, 0, 0.52] as const) {
        const swing = (leg === 0 ? -scuttle : scuttle) * side;
        ctx.beginPath();
        ctx.moveTo(leg * r, side * r * 0.4);
        ctx.lineTo(leg * r + swing * 5, side * r * 1.12);
        ctx.stroke();
      }
    }

    // Forward obsidian pincers
    ctx.fillStyle = '#47302c';
    ctx.strokeStyle = '#1a110e';
    ctx.lineWidth = 1.4;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(r * 0.72, side * r * 0.36);
      ctx.lineTo(r * 1.42, side * r * 0.54);
      ctx.lineTo(r * 1.15, side * r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Sculpted domed volcanic-ash beetle carapace
    ctx.fillStyle = flash ? '#fff2e4' : '#2c1d1a';
    ctx.strokeStyle = e.hpRatio < 1 ? '#ff7c8a' : '#e6d8ca';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(r * 1.08, 0);
    ctx.quadraticCurveTo(r * 0.4, -r * 0.92, -r * 0.88, -r * 0.76);
    ctx.lineTo(-r * 0.65, 0);
    ctx.lineTo(-r * 0.88, r * 0.76);
    ctx.quadraticCurveTo(r * 0.4, r * 0.92, r * 1.08, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing-casing ridge seam + twin crimson eyes
    ctx.strokeStyle = '#573c36';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, 0);
    ctx.lineTo(r * 0.35, 0);
    ctx.stroke();

    ctx.fillStyle = '#ff3855';
    ctx.beginPath();
    ctx.arc(r * 0.55, -r * 0.24, 2.3, 0, Math.PI * 2);
    ctx.arc(r * 0.55, r * 0.24, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (role === 'thrower') {
    ctx.scale(1.24, 1.24);
    const sway = Math.sin(tick * 0.14 + e.id) * 1.5;

    // Draped matte basalt-burgundy acolyte robe & wide hood
    ctx.fillStyle = flash ? '#fff2e4' : '#351d23';
    ctx.strokeStyle = '#ebe0d2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.24);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.45, r * 0.86, r * 0.96);
    ctx.lineTo(r * 0.28, r * 0.84);
    ctx.lineTo(0, r * 1.02);
    ctx.lineTo(-r * 0.28, r * 0.84);
    ctx.lineTo(-r * 0.86, r * 0.96);
    ctx.quadraticCurveTo(-r * 0.95, -r * 0.45, 0, -r * 1.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shadowed cowl interior + twin ember eyes
    ctx.fillStyle = '#140b0e';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.34, r * 0.38, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4b66';
    ctx.beginPath();
    ctx.arc(-r * 0.14, -r * 0.36, 1.9, 0, Math.PI * 2);
    ctx.arc(r * 0.14, -r * 0.36, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Tall forked bronze-iron brazier staff holding pulsing magma orb
    const staffX = e.facingX * (r * 0.64);
    const staffY = -r * 0.56 + sway;
    ctx.strokeStyle = '#755342';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(staffX * 0.45, r * 0.65);
    ctx.lineTo(staffX, staffY);
    ctx.stroke();

    const orbR = e.intent === 'windup' ? 5.8 + e.windupProgress01 * 5.2 : 4.5;
    ctx.fillStyle = 'rgba(255, 47, 79, 0.36)';
    ctx.beginPath();
    ctx.arc(staffX, staffY, orbR + 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2f4f';
    ctx.strokeStyle = '#ffe5ea';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(staffX, staffY, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (role === 'heavy') {
    ctx.rotate(angle);
    const staggered = e.intent === 'stagger';
    const hammerPull = e.intent === 'windup' ? -e.windupProgress01 * 12 : 6;
    const baseFill = flash ? '#fff4e6' : staggered ? '#5b453d' : '#251917';
    const rim = e.interruptibleNow ? '#fff6cf' : '#ebe0d2';

    // Sloped riveted shoulder bastions
    ctx.fillStyle = staggered ? '#6e564a' : '#3a2924';
    ctx.strokeStyle = '#c8b8a4';
    ctx.lineWidth = 1.7;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.roundRect(-r * 0.56, dir < 0 ? -r * 1.42 : r * 0.72, r * 1.12, r * 0.7, 6);
      ctx.fill();
      ctx.stroke();
      // Iron rivets
      ctx.fillStyle = '#e6d8c5';
      ctx.beginPath();
      ctx.arc(-r * 0.32, dir * r * 1.07, 1.8, 0, Math.PI * 2);
      ctx.arc(r * 0.32, dir * r * 1.07, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = staggered ? '#6e564a' : '#3a2924';
    }

    // Hulking domed volcanic carapace torso
    ctx.fillStyle = baseFill;
    ctx.strokeStyle = rim;
    ctx.lineWidth = e.interruptibleNow ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.roundRect(-r * 0.94, -r * 1.02, r * 1.88, r * 2.04, 10);
    ctx.fill();
    ctx.stroke();

    // Glowing furnace chest grate
    ctx.fillStyle = e.intent === 'windup' ? '#ff3855' : '#a62e29';
    ctx.fillRect(-r * 0.25, -r * 0.48, r * 0.22, r * 0.96);
    ctx.fillStyle = '#211412';
    ctx.fillRect(-r * 0.25, -r * 0.16, r * 0.22, 2.2);
    ctx.fillRect(-r * 0.25, r * 0.14, r * 0.22, 2.2);

    // Armored iron helm visor ridge
    ctx.fillStyle = '#402c27';
    ctx.strokeStyle = '#ebe0d2';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(r * 0.3, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff4460';
    ctx.fillRect(r * 0.46, -r * 0.2, 4, r * 0.4);

    // Massive two-handed molten-edged Kiln Maul
    ctx.save();
    ctx.translate(r * 0.56 + hammerPull, 0);
    ctx.strokeStyle = '#5c4134';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, r * 0.5);
    ctx.lineTo(r * 0.36, -r * 0.1);
    ctx.stroke();
    ctx.fillStyle = e.intent === 'windup' ? '#ff3650' : '#5e433c';
    ctx.strokeStyle = '#fff0dd';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(r * 0.08, -r * 0.44, r * 0.72, r * 0.88, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (e.hpRatio < 0.99) {
      ctx.rotate(-angle);
      ctx.strokeStyle = '#ff6b7a';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
      ctx.stroke();
    }
  } else {
    // Boss: The Kiln-Warden — colossal volcanic obsidian furnace sovereign!
    const staggered = e.intent === 'stagger';
    const heave = Math.sin(tick * 0.09) * 2.2;
    const armPull = e.intent === 'windup' ? -e.windupProgress01 * 10 : heave * 0.6;
    const rim = e.interruptibleNow ? '#fff6cf' : '#ff475e';

    ctx.translate(0, heave * 0.4);

    // Ribbed twin curved kiln-flue smokestack horns
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#1b110f';
      ctx.strokeStyle = rim;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.56, -r * 0.28);
      ctx.quadraticCurveTo(dir * r * 1.18, -r * 0.88, dir * r * 0.92, -r * 1.38);
      ctx.lineTo(dir * r * 0.44, -r * 1.14);
      ctx.quadraticCurveTo(dir * r * 0.58, -r * 0.72, dir * r * 0.26, -r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Flue heat ring band
      ctx.strokeStyle = 'rgba(255, 108, 64, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.52, -r * 1.1);
      ctx.lineTo(dir * r * 0.92, -r * 1.2);
      ctx.stroke();
    }

    // Flanking stone-iron furnace gauntlets
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#31201b';
      ctx.strokeStyle = '#d9c6b0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(dir * r * 0.98 - (dir > 0 ? 6 : 16), -r * 0.1 + armPull, 22, r * 0.74, 6);
      ctx.fill();
      ctx.stroke();
    }

    // Broad terraced volcanic armor bastion torso
    ctx.fillStyle = flash ? '#fff4e6' : staggered ? '#5b4238' : '#1d1210';
    ctx.strokeStyle = rim;
    ctx.lineWidth = e.interruptibleNow ? 4 : 3.1;
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, r * 0.88);
    ctx.lineTo(-r * 0.94, -r * 0.18);
    ctx.lineTo(-r * 0.46, -r * 0.76);
    ctx.lineTo(r * 0.46, -r * 0.76);
    ctx.lineTo(r * 0.94, -r * 0.18);
    ctx.lineTo(r * 1.06, r * 0.88);
    ctx.quadraticCurveTo(0, r * 1.02, -r * 1.06, r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner obsidian bevel plate
    ctx.strokeStyle = 'rgba(224, 198, 174, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, r * 0.65);
    ctx.lineTo(-r * 0.62, -r * 0.14);
    ctx.lineTo(0, -r * 0.56);
    ctx.lineTo(r * 0.62, -r * 0.14);
    ctx.lineTo(r * 0.72, r * 0.65);
    ctx.stroke();

    // Piercing triangular crimson furnace visor slits
    ctx.fillStyle = '#ff3650';
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.24);
    ctx.lineTo(-r * 0.1, -r * 0.12);
    ctx.lineTo(-r * 0.42, -r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.24);
    ctx.lineTo(r * 0.1, -r * 0.12);
    ctx.lineTo(r * 0.42, -r * 0.02);
    ctx.closePath();
    ctx.fill();

    // Vaulted blazing furnace hearth arch with forged iron bars
    const fGrad = ctx.createRadialGradient(0, r * 0.42, 2, 0, r * 0.36, r * 0.48);
    fGrad.addColorStop(0, '#ffd48a');
    fGrad.addColorStop(0.45, '#ff5938');
    fGrad.addColorStop(1, '#8c1428');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, r * 0.62);
    ctx.lineTo(-r * 0.44, r * 0.3);
    ctx.quadraticCurveTo(0, -r * 0.02, r * 0.44, r * 0.3);
    ctx.lineTo(r * 0.44, r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a241f';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.strokeStyle = '#1b110f';
    ctx.lineWidth = 3.2;
    for (const bx of [-0.22, 0, 0.22] as const) {
      ctx.beginPath();
      ctx.moveTo(bx * r, r * 0.14);
      ctx.lineTo(bx * r, r * 0.62);
      ctx.stroke();
    }

    // Outer armor HP halo
    ctx.strokeStyle = '#ff4b64';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
    ctx.stroke();
  }

  // Zero-puddle body-attached statuses (resin / ember / tide / brittle / seeds)
  if (e.resin) {
    ctx.strokeStyle = '#b8783e';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-r - 2, -r - 2, 6, 6);
    ctx.strokeRect(r - 4, r - 4, 6, 6);
  }
  if (e.ember) {
    ctx.fillStyle = '#ff7b3b';
    ctx.beginPath();
    ctx.arc(r * 0.65, -r * 0.85, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.tide) {
    ctx.fillStyle = '#48b8d6';
    ctx.beginPath();
    ctx.arc(-r * 0.85, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.brittle) {
    ctx.strokeStyle = '#c8f7ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let s = 0; s < e.seedCount; s += 1) {
    ctx.fillStyle = '#8bd454';
    ctx.strokeStyle = '#254a0e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc((s - (e.seedCount - 1) * 0.5) * 7, -r - 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawSculptedKiln(
  ctx: CanvasRenderingContext2D,
  k: RenderState['kilns'][number],
  state: RenderState,
): void {
  ctx.save();
  ctx.translate(k.x, k.y);
  const r = k.radius;

  // Floor pad & subtle warm glow when HOT
  if (k.hot) {
    const floorGlow = ctx.createRadialGradient(0, 8, r * 0.2, 0, 8, r + 32);
    floorGlow.addColorStop(0, 'rgba(255, 232, 168, 0.34)');
    floorGlow.addColorStop(1, 'rgba(255, 232, 168, 0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.arc(0, 8, r + 32, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(42, 22, 14, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = k.hot ? 'rgba(255, 246, 214, 0.92)' : 'rgba(220, 196, 166, 0.28)';
  ctx.lineWidth = k.hot ? 3.2 : 2;
  if (k.hot) ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Calm brass-sand heat progress ring (never resembles crimson enemy danger)
  if (!k.hot) {
    ctx.strokeStyle = k.heat01 > 0.5 ? '#dfbd84' : '#a8947a';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.heat01);
    ctx.stroke();
  } else if (k.dwell01 > 0.01) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.dwell01);
    ctx.stroke();
  }

  // Morning-sun oval cast shadow
  ctx.fillStyle = 'rgba(26, 12, 7, 0.48)';
  ctx.beginPath();
  ctx.ellipse(5, 13, r * 1.12, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carved stone circular plinth base
  ctx.fillStyle = '#8b7359';
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 6, r * 0.98, r * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 3D-shaded terracotta beehive brick kiln dome
  const domeGrad = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.12, 0, 0, r * 1.05);
  if (k.hot) {
    domeGrad.addColorStop(0, '#c87042');
    domeGrad.addColorStop(0.55, '#96492c');
    domeGrad.addColorStop(1, '#582716');
  } else {
    domeGrad.addColorStop(0, '#8d6452');
    domeGrad.addColorStop(0.55, '#684637');
    domeGrad.addColorStop(1, '#3d261d');
  }
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = k.hot ? '#fff2d0' : '#c9b399';
  ctx.lineWidth = k.hot ? 2.6 : 1.9;
  ctx.beginPath();
  ctx.arc(0, -1, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Concentric kiln-brick terrace rings
  ctx.strokeStyle = k.hot ? 'rgba(54, 24, 14, 0.45)' : 'rgba(38, 20, 14, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -4, r * 0.64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -7, r * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  // Flue chimney mouth at crown
  ctx.fillStyle = k.hot ? '#ffcf80' : '#261712';
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -9, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Arched hearth doorway (radiant warm cream-amber when hot!)
  ctx.fillStyle = k.hot ? '#fff0c4' : k.heat01 > 0.55 ? '#b3572e' : '#261712';
  ctx.beginPath();
  ctx.roundRect(-10.5, 4, 21, 18, 7);
  ctx.fill();
  ctx.strokeStyle = k.hot ? '#fffaf0' : '#4a3228';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Cast-bronze bell hanging from iron yoke when HOT (matte bronze — NOT molten gold!)
  if (k.hot) {
    const swing = Math.sin(state.tick * 0.2) * 0.2;
    ctx.strokeStyle = '#402c22';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -r * 0.42);
    ctx.lineTo(-10, -r * 0.72);
    ctx.lineTo(10, -r * 0.72);
    ctx.lineTo(10, -r * 0.42);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -r * 0.7);
    ctx.rotate(swing);
    ctx.fillStyle = '#c98838';
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 4, 6.8, Math.PI, 0);
    ctx.lineTo(8.5, 11);
    ctx.lineTo(-8.5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Compact door status pips
    let px = -14;
    if (state.economy.needsRepair) {
      ctx.fillStyle = '#2f9b84';
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px - 5, -r - 22, 10, 10, 2);
      ctx.fill();
      ctx.stroke();
      px += 14;
    }
    if (state.economy.canAffordPiece) {
      ctx.fillStyle = '#c98838';
      ctx.strokeStyle = '#4e2e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, -r - 17, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(42, 22, 14, 0.92)';
    ctx.beginPath();
    ctx.roundRect(-26, r + 4, 52, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#fff8e2';
    ctx.font = 'bold 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KILN · E', 0, r + 12.2);
  }
  ctx.restore();
}

export function drawSculptedPillar(
  ctx: CanvasRenderingContext2D,
  p: RenderState['pillars'][number],
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const scale = 1 + p.pulse01 * 0.14;
  const r = p.radius * scale;

  // Ground resonance ring
  ctx.strokeStyle = p.ready01 >= 1 ? 'rgba(255, 248, 224, 0.56)' : 'rgba(220, 204, 180, 0.2)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r + 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.ready01);
  ctx.stroke();

  // Morning-sun cast shadow
  ctx.fillStyle = 'rgba(24, 12, 7, 0.5)';
  ctx.beginPath();
  ctx.ellipse(6, 11, r * 1.1, r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawOct = (rad: number, oy: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad + oy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Lower carved limestone plinth skirt
  ctx.fillStyle = '#8d755c';
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 2.2;
  drawOct(r * 1.06, 4);
  ctx.fill();
  ctx.stroke();

  // Lit beveled limestone cap (original kiln-craft stone monolith)
  const capGrad = ctx.createLinearGradient(-r, -r, r, r);
  if (p.pulse01 > 0.2) {
    capGrad.addColorStop(0, '#fffaf0');
    capGrad.addColorStop(1, '#dfd0b4');
  } else {
    capGrad.addColorStop(0, '#e3d2b5');
    capGrad.addColorStop(0.55, '#c2ab8b');
    capGrad.addColorStop(1, '#8c745b');
  }
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = '#382217';
  ctx.lineWidth = 2.2;
  drawOct(r * 0.94, -2);
  ctx.fill();
  ctx.stroke();

  // Recessed inlaid acoustic ceramic resonator ring
  ctx.fillStyle = p.ready01 >= 1 ? '#296e68' : '#5e4c3f';
  ctx.beginPath();
  ctx.arc(0, -2, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.ready01 >= 1 ? '#fff8e2' : '#9c8670';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Bright center acoustic crystal stud
  ctx.fillStyle = p.ready01 >= 1 ? '#e8fff8' : '#a89480';
  ctx.beginPath();
  ctx.arc(0, -2, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSculptedParapetBoss(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
): void {
  const p = state.boss.progress01;
  const halfH = state.arena.halfHeight;
  const bob = Math.sin(state.tick * 0.05) * 2.4;
  const climbY = -halfH - 54 - (1 - p) * 9 + bob;

  ctx.save();
  ctx.translate(0, climbY);

  // Curved ribbed smokestack kiln horns
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = '#1b110f';
    ctx.strokeStyle = p > 0.8 ? '#ff5768' : '#ccb79f';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(dir * 42, -6);
    ctx.quadraticCurveTo(dir * 72, -20, dir * 56, -34);
    ctx.lineTo(dir * 34, -25);
    ctx.quadraticCurveTo(dir * 38, -14, dir * 22, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Broad sloped volcanic bastion torso peeking over gatehouse
  const bGrad = ctx.createLinearGradient(-56, -18, 56, 30);
  bGrad.addColorStop(0, '#33201c');
  bGrad.addColorStop(0.5, '#1d1210');
  bGrad.addColorStop(1, '#120b0a');
  ctx.fillStyle = bGrad;
  ctx.strokeStyle = p > 0.8 ? '#ff5768' : '#cbb79f';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-58, 30);
  ctx.lineTo(-48, -4);
  ctx.lineTo(-22, -20);
  ctx.lineTo(22, -20);
  ctx.lineTo(48, -4);
  ctx.lineTo(58, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Narrow glowing furnace-visor slits & vented chest grates
  const glow = 0.52 + p * 0.48;
  ctx.fillStyle = `rgba(255, 86, 52, ${glow.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(-26, -3);
  ctx.lineTo(-6, 2);
  ctx.lineTo(-22, 6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(26, -3);
  ctx.lineTo(6, 2);
  ctx.lineTo(22, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-18, 13, 36, 4);
  ctx.fillRect(-12, 21, 24, 3);

  // Massive stone-iron gauntlet hands gripping gatehouse rim
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = '#382520';
    ctx.strokeStyle = '#e8d8c2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(dir > 0 ? 46 : -70, 20, 24, 18, 5);
    ctx.fill();
    ctx.stroke();
    // Knuckle rivets
    ctx.fillStyle = '#cbb392';
    ctx.fillRect(dir > 0 ? 50 : -66, 29, 16, 2);
  }

  // Sleek countdown plaque
  const barW = 152;
  const remSec = Math.max(0, Math.ceil(state.boss.arrivalSec - state.elapsedSec));
  ctx.fillStyle = 'rgba(38, 20, 13, 0.92)';
  ctx.strokeStyle = '#d4bc9c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-barW / 2, 40, barW, 14, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p > 0.82 ? '#ff475e' : '#d66e33';
  ctx.beginPath();
  ctx.roundRect(-barW / 2 + 2, 42, Math.max(6, (barW - 4) * p), 10, 5);
  ctx.fill();

  ctx.fillStyle = '#fff6e8';
  ctx.font = 'bold 8.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const min = Math.floor(remSec / 60);
  const sec = String(remSec % 60).padStart(2, '0');
  ctx.fillText(`KILN-WARDEN  ${min}:${sec}`, 0, 47.4);

  ctx.restore();
}
