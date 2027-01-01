/**
 * Sculpted 3/4 oblique glazed-ceramic tabletop miniatures, matte volcanic enemies,
 * extruded 2.5D kilns & pillars, and Hearthstone-caliber card portraits.
 *
 * Strictly honors SUNGLAZE visual discipline:
 * - Zero external or AI images ($0, 100% deterministic TypeScript Canvas 2D).
 * - ZERO harsh white die-cut sticker outlines: dark warm-sepia ink contours (#1c0f09) +
 *   subtle top-left sunlit ceramic rim-light + grounded cast shadows.
 * - Molten gold (#ffcb2e / #fff2a6 / #ffb91f) reserved STRICTLY for 3-piece Gild-Fused guardians.
 * - Upright 3/4 miniature staging (horizontal mirror flip toward facingX) so every beast,
 *   Hero, Heavy, and Boss reads immediately as a sculpted figure on a sunlit courtyard.
 */
import { GUARDIAN_CATALOG, PAYLOAD_CATALOG } from '@game/sim-core';
import type {
  EnemyRole,
  GuardianGlaze,
  GuardianKind,
  PayloadId,
  RenderState,
} from '@game/sim-core';

const INK = '#1c0f09';

export const GLAZE_PALETTE: Record<
  GuardianGlaze,
  { body: string; shade: string; deep: string; highlight: string; rim: string }
> = {
  cobalt: {
    body: '#2269b5',
    shade: '#144277',
    deep: '#0c2749',
    highlight: '#7cc2ff',
    rim: '#cce7ff',
  },
  celadon: {
    body: '#2c9c85',
    shade: '#186656',
    deep: '#0d3d33',
    highlight: '#84ebd6',
    rim: '#d0fff4',
  },
  ochre: {
    body: '#c26520',
    shade: '#823f11',
    deep: '#4d2308',
    highlight: '#f5ae68',
    rim: '#ffe2be',
  },
  plum: {
    body: '#87408a',
    shade: '#542456',
    deep: '#311333',
    highlight: '#dd95e0',
    rim: '#f7d8f8',
  },
  indigo: {
    body: '#4850b5',
    shade: '#2b3075',
    deep: '#181c47',
    highlight: '#a5acff',
    rim: '#dfe1ff',
  },
  jade: {
    body: '#3a9452',
    shade: '#225d31',
    deep: '#12381c',
    highlight: '#94eba9',
    rim: '#d8ffe0',
  },
};

function drawCeramicHighlightArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  alpha: number = 0.72,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.globalAlpha = alpha;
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

  const bg = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 1.05);
  bg.addColorStop(0, def.accent);
  bg.addColorStop(1, 'rgba(18, 22, 28, 0.28)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = def.color;
  ctx.strokeStyle = INK;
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
    ctx.fillStyle = '#e8b374';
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
 * Upright 3/4 oblique sculpted beast drawer shared by BOTH on-field miniatures and portraits.
 * Faces viewer upright (+X right when mirrored naturally); dark sepia ink contour (#1c0f09),
 * NEVER white sticker rims! Molten gold strictly reserved for 3/3 Gild-Fused beasts.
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
  const contour = gilded ? '#5c3100' : INK;
  const contourW = Math.max(1.5, r * 0.11);
  const breathe = Math.sin(tick * 0.09 + (kind === 'crane' ? 1.2 : 0)) * (forPortrait ? 0.03 : 0.06);
  const lunge = pulse01 * (forPortrait ? 0 : r * 0.22);

  const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.35, r * 0.1, 0, 0, r * 1.25);
  if (hitFlash) {
    grad.addColorStop(0, '#fff7ef');
    grad.addColorStop(1, '#f3b7aa');
  } else {
    grad.addColorStop(0, pal.highlight);
    grad.addColorStop(0.45, pal.body);
    grad.addColorStop(1, pal.deep);
  }

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'lion') {
    // Sweeping proud tufted tail on back-left
    if (!forPortrait) {
      const wag = Math.sin(tick * 0.12) * 0.16;
      ctx.save();
      ctx.rotate(wag);
      ctx.strokeStyle = pal.shade;
      ctx.lineWidth = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, r * 0.28);
      ctx.quadraticCurveTo(-r * 1.28, r * 0.15, -r * 1.18, -r * 0.56);
      ctx.stroke();
      ctx.fillStyle = gilded ? '#ffcb2e' : pal.highlight;
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-r * 1.18, -r * 0.58, r * 0.2, r * 0.14, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Sturdy planted ceramic torso + forepaws grounded forward
      ctx.fillStyle = pal.shade;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.ellipse(-r * 0.22, r * 0.38, r * 0.72, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const px of [-r * 0.56, -r * 0.2, r * 0.34, r * 0.62]) {
        ctx.fillStyle = pal.body;
        ctx.beginPath();
        ctx.roundRect(px - r * 0.15, r * 0.36, r * 0.3, r * 0.42, 4);
        ctx.fill();
        ctx.stroke();
      }
    }

    const headY = forPortrait ? -r * 0.04 : -r * 0.18 + lunge * 0.1;
    // Outer dramatic swept lion mane collar (molten gold flame crown if Gild-Fused!)
    const manePts = 12;
    ctx.fillStyle = gilded ? '#a66200' : pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    for (let i = 0; i < manePts * 2; i += 1) {
      const a = (i / (manePts * 2)) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.06 : r * 0.78;
      const px = (forPortrait ? 0 : r * 0.12) + Math.cos(a) * rad;
      const py = headY + Math.sin(a) * rad * 0.96;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = gilded ? '#fff2a6' : contour;
    ctx.lineWidth = gilded ? 1.8 : 1.2;
    ctx.beginPath();
    for (let i = 0; i < manePts * 2; i += 1) {
      const a = (i / (manePts * 2)) * Math.PI * 2 - Math.PI / 2 + 0.14;
      const rad = i % 2 === 0 ? r * 0.92 : r * 0.66;
      const px = (forPortrait ? 0 : r * 0.12) + Math.cos(a) * rad;
      const py = headY + Math.sin(a) * rad * 0.92 - r * 0.03;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const hx = forPortrait ? 0 : r * 0.16;
    // Rounded ears
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = pal.body;
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx + side * r * 0.44, headY - r * 0.48, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Sculpted lion face plate
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(hx, headY, r * 0.56, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ivory muzzle cheeks & sharp eyes
    ctx.fillStyle = '#f5eee0';
    ctx.beginPath();
    ctx.ellipse(hx - r * 0.14, headY + r * 0.18, r * 0.17, r * 0.13, 0, 0, Math.PI * 2);
    ctx.ellipse(hx + r * 0.2, headY + r * 0.18, r * 0.17, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d1a14';
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.08, headY + r * 0.04);
    ctx.lineTo(hx + r * 0.14, headY + r * 0.04);
    ctx.lineTo(hx + r * 0.03, headY + r * 0.19);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = gilded ? '#fff5be' : '#f8f3e4';
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.34, headY - r * 0.16);
    ctx.lineTo(hx - r * 0.08, headY - r * 0.08);
    ctx.lineTo(hx - r * 0.26, headY - r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx + r * 0.38, headY - r * 0.16);
    ctx.lineTo(hx + r * 0.12, headY - r * 0.08);
    ctx.lineTo(hx + r * 0.3, headY - r * 0.02);
    ctx.closePath();
    ctx.fill();

    drawCeramicHighlightArc(ctx, hx - r * 0.14, headY - r * 0.26, r * 0.34, r * 0.18, pal.rim);
  } else if (kind === 'crane') {
    const flap = (breathe * 1.1 + pulse01 * 0.35) * 0.55;
    // Outspread dual-tier feathered porcelain wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.18, -r * 0.08);
      ctx.rotate(side * (-0.18 + flap));
      ctx.fillStyle = pal.shade;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.16);
      ctx.quadraticCurveTo(side * r * 1.18, -r * 0.85, side * r * 1.38, -r * 0.04);
      ctx.lineTo(side * r * 0.72, r * 0.42);
      ctx.lineTo(0, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.16);
      ctx.quadraticCurveTo(side * r * 0.9, -r * 0.65, side * r * 1.12, -r * 0.12);
      ctx.lineTo(side * r * 0.62, r * 0.24);
      ctx.lineTo(0, r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = gilded ? '#fff5bf' : pal.rim;
      ctx.lineWidth = 1.2;
      for (let f = 1; f <= 3; f += 1) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.24, -r * 0.06 + f * r * 0.08);
        ctx.lineTo(side * r * (0.72 + f * 0.1), -r * 0.08 + f * r * 0.09);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Slender legs (on-field upright miniature pose)
    if (!forPortrait) {
      ctx.strokeStyle = '#332018';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-r * 0.14, r * 0.38);
      ctx.lineTo(-r * 0.2, r * 0.78);
      ctx.moveTo(r * 0.16, r * 0.38);
      ctx.lineTo(r * 0.22, r * 0.78);
      ctx.stroke();
    }

    // Sculpted crane torso
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.44, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Graceful S-curve neck + head + vermilion crest
    ctx.strokeStyle = contour;
    ctx.lineWidth = r * 0.36;
    ctx.beginPath();
    ctx.moveTo(r * 0.06, -r * 0.32);
    ctx.quadraticCurveTo(r * 0.24, -r * 0.62, r * 0.12, -r * 0.88);
    ctx.stroke();
    ctx.strokeStyle = pal.body;
    ctx.lineWidth = r * 0.22;
    ctx.stroke();

    ctx.fillStyle = pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.88, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = gilded ? '#ffcb2e' : '#cc4933';
    ctx.beginPath();
    ctx.arc(r * 0.04, -r * 1.06, r * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Razor ivory lance beak pointing right (+X)
    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.94);
    ctx.lineTo(r * 0.98 + lunge * 0.35, -r * 0.72);
    ctx.lineTo(r * 0.24, -r * 0.76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1b120e';
    ctx.beginPath();
    ctx.arc(r * 0.22, -r * 0.88, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.14, -r * 0.14, r * 0.22, r * 0.3, pal.rim);
  } else if (kind === 'boar') {
    if (!forPortrait) {
      ctx.fillStyle = '#2d1c14';
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.3;
      for (const px of [-r * 0.54, -r * 0.18, r * 0.3, r * 0.62]) {
        ctx.beginPath();
        ctx.roundRect(px - r * 0.14, r * 0.36, r * 0.28, r * 0.42, 3);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Thick armored ochre flank body + raised ridge
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, r * 0.42);
    ctx.quadraticCurveTo(-r * 0.98, -r * 0.46, -r * 0.26, -r * 0.74);
    ctx.quadraticCurveTo(r * 0.48, -r * 0.86, r * 0.88, -r * 0.22);
    ctx.lineTo(r * 0.9, r * 0.38);
    ctx.quadraticCurveTo(0, r * 0.6, -r * 0.92, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Raised bristle crest ridge
    ctx.fillStyle = gilded ? '#fff2a6' : pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.62);
    ctx.lineTo(-r * 0.22, -r * 0.98);
    ctx.lineTo(r * 0.08, -r * 0.78);
    ctx.lineTo(r * 0.32, -r * 0.98);
    ctx.lineTo(r * 0.5, -r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iron-rimmed shoulder harness plate
    ctx.strokeStyle = '#d9c6b0';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(r * 0.14, 0, r * 0.52, -1.2, 0.9);
    ctx.stroke();

    // Bold curved ivory tusks thrusting right!
    for (const oy of [-0.14, 0.16]) {
      ctx.fillStyle = '#faf1de';
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.56, r * (0.14 + oy));
      ctx.quadraticCurveTo(r * 1.18, r * (0.18 + oy), r * 1.16 + lunge * 0.3, -r * (0.34 - oy));
      ctx.quadraticCurveTo(r * 0.92, r * (0.04 + oy), r * 0.5, r * (0.02 + oy));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Broad sculpted snout + narrow fiery brow eye
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(r * 0.72, r * 0.06, r * 0.24, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1d120c';
    ctx.beginPath();
    ctx.arc(r * 0.72, r * 0.0, r * 0.06, 0, Math.PI * 2);
    ctx.arc(r * 0.72, r * 0.14, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f2e2';
    ctx.beginPath();
    ctx.arc(r * 0.36, -r * 0.26, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.26, -r * 0.36, r * 0.36, r * 0.2, pal.rim);
  } else if (kind === 'owl') {
    const flap = breathe * 0.7;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * flap * 0.55);
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.44);
      ctx.quadraticCurveTo(side * r * 1.2, -r * 0.25, side * r * 1.12, r * 0.56);
      ctx.lineTo(side * r * 0.62, r * 0.84);
      ctx.lineTo(0, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.06, r * 0.78, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swept feathered ear-tuft horns
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.18, -r * 0.58);
      ctx.lineTo(side * r * 0.84, -r * 1.18);
      ctx.lineTo(side * r * 0.62, -r * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Carved porcelain heart facial disc
    ctx.fillStyle = '#ede2d0';
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.42);
    ctx.quadraticCurveTo(r * 0.54, -r * 0.74, r * 0.5, -r * 0.14);
    ctx.quadraticCurveTo(r * 0.28, r * 0.14, 0, r * 0.08);
    ctx.quadraticCurveTo(-r * 0.28, r * 0.14, -r * 0.5, -r * 0.14);
    ctx.quadraticCurveTo(-r * 0.54, -r * 0.74, 0, -r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#21131a';
      ctx.beginPath();
      ctx.arc(side * r * 0.24, -r * 0.24, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = gilded ? '#fff5be' : '#f2ede0';
      ctx.beginPath();
      ctx.arc(side * r * 0.24, -r * 0.24, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2d1c14';
    ctx.beginPath();
    ctx.moveTo(-r * 0.09, -r * 0.14);
    ctx.lineTo(r * 0.09, -r * 0.14);
    ctx.lineTo(0, r * 0.08);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.28, -r * 0.42, r * 0.3, r * 0.18, pal.rim);
  } else if (kind === 'ibis') {
    const flap = breathe * 0.8;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * (-0.15 + flap * 0.55));
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.quadraticCurveTo(side * r * 1.4, -r * 0.65, side * r * 0.96, r * 0.72);
      ctx.quadraticCurveTo(side * r * 0.5, r * 0.18, 0, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.quadraticCurveTo(side * r * 1.12, -r * 0.52, side * r * 0.76, r * 0.52);
      ctx.quadraticCurveTo(side * r * 0.38, r * 0.1, 0, r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.4, r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.arc(r * 0.08, -r * 0.68, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Swept royal ivory scimitar beak
    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.2, -r * 0.76);
    ctx.quadraticCurveTo(r * 0.98, -r * 0.62, r * 0.88 + lunge * 0.2, -r * 0.04);
    ctx.quadraticCurveTo(r * 0.64, -r * 0.4, r * 0.14, -r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1b120e';
    ctx.beginPath();
    ctx.arc(r * 0.16, -r * 0.7, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.1, -r * 0.14, r * 0.18, r * 0.3, pal.rim);
  } else {
    // Tortoise: stout domed hexagonal scute shell + flipper stance + noble head!
    const paddle = Math.sin(tick * 0.08) * 0.1;
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    for (const [fx, fy, fa] of [
      [-0.64, 0.5, -0.3 + paddle],
      [0.42, 0.54, 0.3 - paddle],
      [-0.86, 0.16, -0.5],
    ] as Array<[number, number, number]>) {
      ctx.save();
      ctx.translate(fx * r, fy * r);
      ctx.rotate(fa);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.34, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Protruding jade head looking right (+X)
    ctx.fillStyle = pal.body;
    ctx.beginPath();
    ctx.ellipse(r * 0.92, 0.04 * r, r * 0.32, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8f2e2';
    ctx.beginPath();
    ctx.arc(r * 1.0, -r * 0.04, r * 0.07, 0, Math.PI * 2);
    ctx.fill();

    // High-domed scalloped ceramic carapace
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, r * 0.36);
    ctx.quadraticCurveTo(-r * 0.86, -r * 0.84, 0, -r * 0.86);
    ctx.quadraticCurveTo(r * 0.86, -r * 0.84, r * 0.96, r * 0.36);
    ctx.quadraticCurveTo(0, r * 0.62, -r * 0.98, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inlaid cream hexagonal scute lattice
    ctx.strokeStyle = gilded ? '#fff5be' : 'rgba(245, 239, 226, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const hx = Math.cos(a) * r * 0.44;
      const hy = -r * 0.14 + Math.sin(a) * r * 0.36;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.44, -r * 0.14 + Math.sin(a) * r * 0.36);
      ctx.lineTo(Math.cos(a) * r * 0.82, -r * 0.1 + Math.sin(a) * r * 0.56);
      ctx.stroke();
    }
    drawCeramicHighlightArc(ctx, -r * 0.24, -r * 0.4, r * 0.42, r * 0.22, pal.rim);
  }

  ctx.restore();
}

export function drawSculptedGuardian(
  ctx: CanvasRenderingContext2D,
  g: RenderState['guardians'][number],
  state: RenderState,
): void {
  const pal = GLAZE_PALETTE[g.glaze];
  const pulseScale = 1 + g.pulse01 * 0.2;
  const r = g.radius * 1.24 * pulseScale * (g.pieces >= 2 ? 1.07 : 1);

  if (g.shattered) {
    ctx.save();
    ctx.translate(g.x, g.y);
    for (let i = 0; i < 5; i += 1) {
      const sa = i * 1.25 + 0.4;
      ctx.save();
      ctx.translate(Math.cos(sa) * r * 0.46, Math.sin(sa) * r * 0.36);
      ctx.rotate(sa);
      ctx.fillStyle = i % 2 === 0 ? pal.body : '#dfd5c3';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(-4, -2);
      ctx.lineTo(5, 0);
      ctx.lineTo(-1, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(246, 240, 228, 0.36)';
    ctx.setLineDash([4, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = g.gilded ? '#ffcb2e' : pal.highlight;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.reformProgress01);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Grounded oval morning-sun cast shadow directly under miniature paws
  ctx.fillStyle = 'rgba(28, 13, 8, 0.42)';
  ctx.beginPath();
  ctx.ellipse(g.x + 5, g.y + 11, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Molten-gold radiant halo STRICTLY on 3-piece Gild-Fused guardians!
  if (g.gilded) {
    const gPulse = 1 + Math.sin(state.tick * 0.16) * 0.08;
    const gHalo = ctx.createRadialGradient(g.x, g.y, r * 0.3, g.x, g.y, (r + 18) * gPulse);
    gHalo.addColorStop(0, 'rgba(255, 204, 48, 0.34)');
    gHalo.addColorStop(1, 'rgba(255, 204, 48, 0)');
    ctx.fillStyle = gHalo;
    ctx.beginPath();
    ctx.arc(g.x, g.y, (r + 18) * gPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffcb2e';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y + 6, (r + 7) * gPulse, (r + 7) * 0.5 * gPulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Luminous ivory ground-hugging Chorus readiness ring (zero sticker outline!)
  if (state.chorus.mode === 'chorus' && g.lit) {
    ctx.strokeStyle = state.chorus.readyFull ? '#fffaf0' : '#f2e4c2';
    ctx.lineWidth = state.chorus.readyFull ? 3.8 : 2.6;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y + 6, r + 4, (r + 4) * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const bob = Math.sin(state.tick * 0.14 + g.slotIndex * 1.6) * 2.1;
  const flipX = g.facingX < -0.1 ? -1 : 1;

  ctx.save();
  ctx.translate(g.x, g.y - 6 + bob);

  // Subtle sunlit ceramic back-rim silhouette glow (replaces harsh flat sticker border!)
  ctx.save();
  ctx.scale(flipX, 1);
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

  // Upright molten-gold imperial crown rising cleanly above Gild-Fused beast
  if (g.gilded) {
    ctx.fillStyle = '#ffcb2e';
    ctx.strokeStyle = '#4a2900';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, -r * 0.96);
    ctx.lineTo(-5, -r * 1.48);
    ctx.lineTo(0, -r * 1.16);
    ctx.lineTo(5, -r * 1.48);
    ctx.lineTo(9, -r * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5c2';
    ctx.beginPath();
    ctx.arc(0, -r * 1.14, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ceramic fractures when damaged
  if (g.cracks > 0) {
    ctx.strokeStyle = '#fff8ec';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.45);
    ctx.lineTo(-r * 0.08, -r * 0.04);
    if (g.cracks >= 2) ctx.lineTo(r * 0.32, r * 0.38);
    if (g.cracks >= 3) {
      ctx.moveTo(r * 0.38, -r * 0.38);
      ctx.lineTo(0, r * 0.08);
      ctx.lineTo(-r * 0.28, r * 0.42);
    }
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // Glaze-core payload sockets nestled cleanly at base plinth
  const hasPayloads = g.payloads.length > 0;
  const coreW = g.maxPayloadSlots >= 2 ? 24 : 15;
  const coreH = hasPayloads ? 13 : 9;
  const coreY = r * 0.56;
  ctx.fillStyle = hasPayloads ? '#162026' : 'rgba(22, 30, 36, 0.78)';
  ctx.strokeStyle = g.gilded ? '#ffcb2e' : pal.highlight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-coreW / 2, coreY - coreH / 2, coreW, coreH, 4);
  ctx.fill();
  ctx.stroke();

  if (g.payloads.length === 1) {
    drawSculptedPayloadGlyph(ctx, g.payloads[0]!, 0, coreY, 4.4);
  } else if (g.payloads.length >= 2) {
    drawSculptedPayloadGlyph(ctx, g.payloads[0]!, -5.8, coreY, 3.8);
    drawSculptedPayloadGlyph(ctx, g.payloads[1]!, 5.8, coreY, 3.8);
  } else if (state.chorus.mode === 'chorus' && g.lit) {
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(0, coreY, 2.5, 0, Math.PI * 2);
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

  const bg = ctx.createRadialGradient(w * 0.36, h * 0.28, 3, w * 0.5, h * 0.5, w * 0.7);
  if (gilded) {
    bg.addColorStop(0, '#805712');
    bg.addColorStop(0.55, '#422908');
    bg.addColorStop(1, '#1d1206');
  } else {
    bg.addColorStop(0, pal.shade);
    bg.addColorStop(0.62, '#1f2b33');
    bg.addColorStop(1, '#11181d');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = gilded ? 'rgba(255, 224, 128, 0.5)' : 'rgba(245, 239, 226, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.54, w * 0.4, Math.PI * 0.88, Math.PI * 2.12);
  ctx.stroke();

  ctx.save();
  ctx.translate(w * 0.5, h * 0.56);
  drawBeastSculpt(ctx, kind, Math.min(w, h) * 0.29, def.glaze, 0, 0, gilded, false, true);
  ctx.restore();

  ctx.strokeStyle = gilded ? '#ffcb2e' : 'rgba(232, 210, 174, 0.42)';
  ctx.lineWidth = gilded ? 2.5 : 1.6;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
}

export function drawSculptedHero(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const h = state.hero;
  const r = h.radius * 1.18;
  const flipX = h.facingX < -0.1 ? -1 : 1;
  const invulnBlink = h.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0;
  const strikeSwing = Math.max(0, state.chorus.recentStrikeFlash01);
  const bob = Math.sin(state.tick * 0.16) * 2.0;

  // Segmented Tier-1 locator ring hugging the flagstones
  const segCount = Math.max(1, h.maxCracks);
  const gap = 0.24;
  const span = (Math.PI * 2) / segCount;
  ctx.save();
  ctx.translate(h.x, h.y + 6);
  ctx.scale(1, 0.52);
  for (let s = 0; s < segCount - h.crackCount; s += 1) {
    const a0 = -Math.PI / 2 + s * span + gap / 2;
    const a1 = -Math.PI / 2 + (s + 1) * span - gap / 2;
    ctx.strokeStyle = state.chorus.readyFull ? '#fffdf0' : 'rgba(248, 242, 230, 0.9)';
    ctx.lineWidth = state.chorus.readyFull ? 6.2 : 4.6;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, a0, a1);
    ctx.stroke();
  }
  ctx.restore();

  if (h.crackCount >= h.maxCracks - 1) {
    const pulse = 1 + Math.sin(state.tick * 0.24) * 0.12;
    ctx.strokeStyle = '#ff6e64';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + 6, (r + 16) * pulse, (r + 16) * 0.52 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Grounded oval shadow
  ctx.fillStyle = 'rgba(24, 11, 6, 0.5)';
  ctx.beginPath();
  ctx.ellipse(h.x + 5, h.y + 10, r * 1.15, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(h.x, h.y - 8 + bob);
  ctx.scale(flipX, 1);
  if (invulnBlink) ctx.globalAlpha = 0.72;

  const splitOff = h.crackCount >= 3 ? 2.4 : 0;
  const flutter = Math.sin(state.tick * 0.2) * 2.5;

  // Flowing cobalt vanguard cloak sweeping behind torso
  ctx.fillStyle = '#1e4268';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, -r * 0.28);
  ctx.quadraticCurveTo(-r * 1.38, r * 0.12 + flutter, -r * 1.12, r * 0.72 + flutter);
  ctx.lineTo(-r * 0.1, r * 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Planted armored greaves
  ctx.fillStyle = '#253542';
  ctx.beginPath();
  ctx.roundRect(-r * 0.42, r * 0.34, r * 0.3, r * 0.48, 4);
  ctx.roundRect(r * 0.1, r * 0.34, r * 0.3, r * 0.48, 4);
  ctx.fill();
  ctx.stroke();

  // Articulated Kiln-Breaker Halberd gleaming on strike!
  ctx.save();
  ctx.translate(r * 0.42, r * 0.05);
  ctx.rotate(-0.45 + strikeSwing * 1.65);
  ctx.strokeStyle = '#5c3c28';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, r * 0.68);
  ctx.lineTo(r * 0.65, -r * 1.12);
  ctx.stroke();
  ctx.fillStyle = state.chorus.readyFull ? '#fffdf0' : '#d5e6f5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(r * 0.38, -r * 0.72);
  ctx.lineTo(r * 0.96, -r * 1.18);
  ctx.lineTo(r * 0.88, -r * 0.56);
  ctx.lineTo(r * 0.52, -r * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Broad slate-iron pauldrons + Porcelain breastplate
  const torsoGrad = ctx.createLinearGradient(-r * 0.7, -r * 0.3, r * 0.7, r * 0.5);
  torsoGrad.addColorStop(0, h.hitFlash01 > 0.2 ? '#ffaba2' : '#4a6274');
  torsoGrad.addColorStop(1, h.hitFlash01 > 0.2 ? '#d9534f' : '#1f2d38');
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-r * 0.68 - splitOff, -r * 0.32, r * 1.36 + splitOff * 2, r * 0.78, 8);
  ctx.fill();
  ctx.stroke();

  // Porcelain-ivory central chest chevron
  ctx.fillStyle = '#f2e9d8';
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, -r * 0.24);
  ctx.lineTo(r * 0.32, -r * 0.24);
  ctx.lineTo(r * 0.16, r * 0.34);
  ctx.lineTo(-r * 0.16, r * 0.34);
  ctx.closePath();
  ctx.fill();

  // Fluted Porcelain Kite Buckler on front-left arm
  ctx.fillStyle = '#245280';
  ctx.strokeStyle = '#f5efe2';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.84, -r * 0.14);
  ctx.lineTo(-r * 0.32, -r * 0.24);
  ctx.lineTo(-r * 0.26, r * 0.26);
  ctx.lineTo(-r * 0.56, r * 0.48);
  ctx.lineTo(-r * 0.86, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sculpted Porcelain-Ivory crested helm dome (brightest Tier-1 pop!)
  ctx.save();
  ctx.translate(0, -r * 0.62 - splitOff * 0.5);
  const hGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, r * 0.62);
  if (h.hitFlash01 > 0.2) {
    hGrad.addColorStop(0, '#ffe4e0');
    hGrad.addColorStop(1, '#f09c94');
  } else {
    hGrad.addColorStop(0, '#ffffff');
    hGrad.addColorStop(0.65, '#f2e8d6');
    hGrad.addColorStop(1, '#c4b69f');
  }
  ctx.fillStyle = hGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Swept vermilion-terracotta crest plume
  ctx.fillStyle = '#c84d3a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-r * 0.22, -r * 0.42);
  ctx.quadraticCurveTo(-r * 0.72, -r * 0.94, r * 0.18, -r * 0.88);
  ctx.quadraticCurveTo(r * 0.26, -r * 0.55, r * 0.08, -r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing sapphire visor slit facing +X
  ctx.fillStyle = '#1d5ca3';
  ctx.strokeStyle = '#0e2c52';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(r * 0.02, -r * 0.14);
  ctx.lineTo(r * 0.52, -r * 0.04);
  ctx.lineTo(r * 0.44, r * 0.16);
  ctx.lineTo(r * 0.04, r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b8e0ff';
  ctx.beginPath();
  ctx.arc(r * 0.3, -r * 0.02, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // High-contrast ceramic fractures across helm & armor
  if (h.crackCount > 0) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-8, -7);
    ctx.lineTo(0, 1);
    if (h.crackCount >= 2) ctx.lineTo(8, 11);
    if (h.crackCount >= 3) {
      ctx.moveTo(-8, 12);
      ctx.lineTo(0, 2);
      ctx.lineTo(9, -8);
    }
    ctx.stroke();
    ctx.strokeStyle = '#160c08';
    ctx.lineWidth = 2.4;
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
  const role: EnemyRole = e.role;
  const r = e.radius;
  const flash = e.hitFlash01 > 0.2;
  const flipX = e.facingX < -0.1 ? -1 : 1;

  // Grounded morning-sun cast shadow (zero harsh white sticker outline!)
  const shadowScale = role === 'boss' ? 1.52 : role === 'heavy' ? 1.42 : role === 'thrower' ? 1.2 : 1.15;
  ctx.fillStyle = role === 'boss' ? 'rgba(18, 8, 5, 0.56)' : 'rgba(24, 11, 7, 0.44)';
  ctx.beginPath();
  ctx.ellipse(e.x + 5, e.y + r * 0.55, r * shadowScale, r * 0.52 * (role === 'boss' ? 1.2 : 1), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(e.x, e.y);

  if (role === 'swarmer') {
    const scuttle = Math.sin(tick * 0.48 + e.id * 1.7) * 0.3;
    ctx.save();
    ctx.translate(0, -2 + Math.abs(scuttle) * 3);
    ctx.scale(flipX * 1.18, 1.18);

    // 6 articulated matte-obsidian kiln-beetle legs
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    for (const side of [-1, 1] as const) {
      for (const leg of [-0.5, 0, 0.45] as const) {
        const swing = (leg === 0 ? -scuttle : scuttle) * 5;
        ctx.beginPath();
        ctx.moveTo(leg * r, side * r * 0.25);
        ctx.lineTo(leg * r + swing, r * (side > 0 ? 0.72 : 0.42));
        ctx.stroke();
      }
    }

    // Twin serrated volcanic pincers reaching forward
    ctx.fillStyle = '#4c322b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.6, r * 0.14);
    ctx.lineTo(r * 1.38, r * 0.22);
    ctx.lineTo(r * 0.96, -r * 0.04);
    ctx.lineTo(r * 1.24, -r * 0.22);
    ctx.lineTo(r * 0.56, -r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Angular plated obsidian beetle carapace + dorsal ridge spike
    const cGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.45, 1, 0, 0, r * 1.1);
    cGrad.addColorStop(0, flash ? '#fff2e4' : '#573c36');
    cGrad.addColorStop(0.55, flash ? '#f5c2b2' : '#261714');
    cGrad.addColorStop(1, '#120a09');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, r * 0.28);
    ctx.lineTo(-r * 0.76, -r * 0.56);
    ctx.lineTo(-r * 0.16, -r * 0.88); // swept jagged dorsal horn!
    ctx.lineTo(r * 0.24, -r * 0.6);
    ctx.lineTo(r * 0.86, -r * 0.34);
    ctx.lineTo(r * 0.96, r * 0.2);
    ctx.lineTo(0, r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle forged bronze shell plate seam
    ctx.strokeStyle = '#8d6452';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, r * 0.32);
    ctx.lineTo(-r * 0.14, -r * 0.48);
    ctx.lineTo(r * 0.42, r * 0.22);
    ctx.stroke();

    ctx.fillStyle = '#ff3654';
    ctx.beginPath();
    ctx.arc(r * 0.52, -r * 0.12, 2.3, 0, Math.PI * 2);
    ctx.arc(r * 0.74, -r * 0.04, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (role === 'thrower') {
    const sway = Math.sin(tick * 0.14 + e.id) * 1.8;
    ctx.save();
    ctx.translate(0, -10 + sway * 0.6);
    ctx.scale(flipX * 1.28, 1.28);

    // Tall hooded basalt-burgundy cultist cloak
    const rGrad = ctx.createLinearGradient(-r * 0.6, -r * 1.0, r * 0.6, r * 0.8);
    rGrad.addColorStop(0, flash ? '#fff2e4' : '#572834');
    rGrad.addColorStop(0.55, flash ? '#f5b8ac' : '#31171f');
    rGrad.addColorStop(1, '#180a0e');
    ctx.fillStyle = rGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.quadraticCurveTo(r * 0.76, -r * 0.45, r * 0.72, r * 0.88);
    ctx.lineTo(r * 0.2, r * 0.74);
    ctx.lineTo(0, r * 0.94);
    ctx.lineTo(-r * 0.22, r * 0.74);
    ctx.lineTo(-r * 0.72, r * 0.88);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.45, 0, -r * 1.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#9e263b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, r * 0.72);
    ctx.lineTo(r * 0.6, r * 0.72);
    ctx.stroke();

    ctx.fillStyle = '#12080b';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, -r * 0.36, r * 0.34, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff4b66';
    ctx.beginPath();
    ctx.arc(r * 0.02, -r * 0.38, 2.0, 0, Math.PI * 2);
    ctx.arc(r * 0.24, -r * 0.38, 2.0, 0, Math.PI * 2);
    ctx.fill();

    const staffX = r * 0.82;
    const staffY = -r * 0.66 + sway * 0.7;
    ctx.strokeStyle = '#755342';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.46, r * 0.78);
    ctx.lineTo(staffX, staffY + 4);
    ctx.stroke();

    const orbR = e.intent === 'windup' ? 6.2 + e.windupProgress01 * 5.0 : 4.8;
    ctx.fillStyle = 'rgba(255, 47, 79, 0.38)';
    ctx.beginPath();
    ctx.arc(staffX, staffY, orbR + 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff2f4f';
    ctx.strokeStyle = '#ffccd4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(staffX, staffY, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (role === 'heavy') {
    const staggered = e.intent === 'stagger';
    const windup = e.intent === 'windup';
    const lumber = Math.sin(tick * 0.16 + e.id) * 2.2;
    const maulLift = windup ? -1.15 - e.windupProgress01 * 0.55 : -0.15;

    if (e.hpRatio < 0.99) {
      ctx.strokeStyle = '#ff546b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 8, r * 1.44, r * 0.66, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, -14 + lumber);
    ctx.scale(flipX * 1.38, 1.38);

    ctx.fillStyle = '#241715';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.roundRect(-r * 0.58, r * 0.36, r * 0.4, r * 0.56, 4);
    ctx.roundRect(r * 0.18, r * 0.36, r * 0.4, r * 0.56, 4);
    ctx.fill();
    ctx.stroke();

    // Swept spiked iron shoulder bastions & broad volcanic bastion chest
    const bGrad = ctx.createLinearGradient(-r * 0.9, -r * 0.9, r * 0.9, r * 0.6);
    bGrad.addColorStop(0, flash ? '#fff4e6' : staggered ? '#6d544a' : '#4a352f');
    bGrad.addColorStop(0.5, flash ? '#f5c0b2' : staggered ? '#4f3a32' : '#261816');
    bGrad.addColorStop(1, '#120a09');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : INK;
    ctx.lineWidth = e.interruptibleNow ? 2.6 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, r * 0.52);
    ctx.lineTo(-r * 1.18, -r * 0.24);
    ctx.lineTo(-r * 0.72, -r * 0.88);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.72, -r * 0.88);
    ctx.lineTo(r * 1.18, -r * 0.24);
    ctx.lineTo(r * 0.92, r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#33221d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.48, -r * 0.72);
      ctx.quadraticCurveTo(dir * r * 1.15, -r * 1.08, dir * r * 0.86, -r * 1.38);
      ctx.quadraticCurveTo(dir * r * 0.66, -r * 0.96, dir * r * 0.24, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const fGrad = ctx.createRadialGradient(0, -r * 0.08, 1, 0, -r * 0.08, r * 0.48);
    fGrad.addColorStop(0, windup ? '#ffe59c' : '#ff7b4a');
    fGrad.addColorStop(0.55, windup ? '#ff3650' : '#a82228');
    fGrad.addColorStop(1, '#360a0e');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.roundRect(-r * 0.36, -r * 0.32, r * 0.72, r * 0.52, 5);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (const gx of [-r * 0.14, r * 0.14]) {
      ctx.beginPath();
      ctx.moveTo(gx, -r * 0.32);
      ctx.lineTo(gx, r * 0.2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ff3855';
    ctx.fillRect(-r * 0.24, -r * 0.64, r * 0.2, 3.2);
    ctx.fillRect(r * 0.1, -r * 0.64, r * 0.2, 3.2);

    ctx.save();
    ctx.translate(r * 0.74, -r * 0.18);
    ctx.rotate(maulLift);
    ctx.strokeStyle = '#5c4034';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, r * 0.65);
    ctx.lineTo(r * 0.22, -r * 0.85);
    ctx.stroke();
    ctx.fillStyle = windup ? '#ff3650' : '#4d3730';
    ctx.strokeStyle = windup ? '#ffd7c2' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-r * 0.18, -r * 1.16, r * 0.84, r * 0.52, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  } else {
    // Ground-hugging Boss crimson HP aura ring drawn BENEATH the colossal body!
    ctx.strokeStyle = '#ff425d';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 12, r * 1.62, r * 0.74, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
    ctx.stroke();

    // BOSS: The Kiln-Warden — Colossal 2.5D Furnace Sovereign!
    const staggered = e.intent === 'stagger';
    const heave = Math.sin(tick * 0.09) * 3.0;
    const armLift = e.intent === 'windup' ? -e.windupProgress01 * 18 : heave * 0.6;
    const rim = e.interruptibleNow ? '#fff6cf' : '#ff475e';

    ctx.save();
    ctx.translate(0, -18 + heave * 0.6);
    ctx.scale(1.48, 1.48);

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#241512';
      ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.52, -r * 0.34);
      ctx.quadraticCurveTo(dir * r * 1.18, -r * 0.88, dir * r * 0.92, -r * 1.42);
      ctx.lineTo(dir * r * 0.44, -r * 1.16);
      ctx.quadraticCurveTo(dir * r * 0.56, -r * 0.72, dir * r * 0.24, -r * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#ff7242';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.5, -r * 1.12);
      ctx.lineTo(dir * r * 0.9, -r * 1.24);
      ctx.stroke();
    }

    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#36231d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(dir * r * 1.02 - (dir > 0 ? 4 : 18), -r * 0.12 + armLift, 22, r * 0.8, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(dir * r * 1.02 - (dir > 0 ? 0 : 14), r * 0.36 + armLift, 14, 4);
    }

    const tGrad = ctx.createLinearGradient(-r, -r * 0.8, r, r * 0.9);
    tGrad.addColorStop(0, flash ? '#fff4e6' : staggered ? '#6d5046' : '#3a241f');
    tGrad.addColorStop(0.5, flash ? '#f5b8ac' : staggered ? '#4b362e' : '#1d110f');
    tGrad.addColorStop(1, '#100807');
    ctx.fillStyle = tGrad;
    ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : rim;
    ctx.lineWidth = e.interruptibleNow ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, r * 0.88);
    ctx.lineTo(-r * 0.96, -r * 0.24);
    ctx.lineTo(-r * 0.48, -r * 0.82);
    ctx.lineTo(r * 0.48, -r * 0.82);
    ctx.lineTo(r * 0.96, -r * 0.24);
    ctx.lineTo(r * 1.06, r * 0.88);
    ctx.quadraticCurveTo(0, r * 1.06, -r * 1.06, r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff3650';
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.32);
    ctx.lineTo(-r * 0.08, -r * 0.16);
    ctx.lineTo(-r * 0.42, -r * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.32);
    ctx.lineTo(r * 0.08, -r * 0.16);
    ctx.lineTo(r * 0.42, -r * 0.04);
    ctx.closePath();
    ctx.fill();

    const flicker = Math.sin(tick * 0.35) * 0.08;
    const fGrad = ctx.createRadialGradient(0, r * 0.42, 2, 0, r * 0.36, r * 0.52);
    fGrad.addColorStop(0, '#ffe89c');
    fGrad.addColorStop(0.45 + flicker, '#ff5c38');
    fGrad.addColorStop(1, '#7a1020');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.68);
    ctx.lineTo(-r * 0.46, r * 0.28);
    ctx.quadraticCurveTo(0, -r * 0.04, r * 0.46, r * 0.28);
    ctx.lineTo(r * 0.46, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    for (const bx of [-0.22, 0, 0.22] as const) {
      ctx.beginPath();
      ctx.moveTo(bx * r, r * 0.14);
      ctx.lineTo(bx * r, r * 0.68);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Zero-puddle body-attached statuses (resin / ember / tide / brittle / seeds)
  if (e.resin) {
    ctx.strokeStyle = '#d18e4d';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-r - 3, -r - 8, 6, 6);
    ctx.strokeRect(r - 3, r - 8, 6, 6);
  }
  if (e.ember) {
    ctx.fillStyle = '#ff7b3b';
    ctx.beginPath();
    ctx.arc(r * 0.72, -r * 1.05, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.tide) {
    ctx.fillStyle = '#48c8e6';
    ctx.beginPath();
    ctx.arc(-r * 0.9, -8, 4.0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.brittle) {
    ctx.strokeStyle = '#c8f7ff';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, -8, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let s = 0; s < e.seedCount; s += 1) {
    ctx.fillStyle = '#8bd454';
    ctx.strokeStyle = '#254a0e';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc((s - (e.seedCount - 1) * 0.5) * 7, -r - 16, 3.4, 0, Math.PI * 2);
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

  // Floor pad & warm radiance when HOT (drawn softly under plinth)
  if (k.hot) {
    const floorGlow = ctx.createRadialGradient(0, 6, r * 0.2, 0, 6, r + 38);
    floorGlow.addColorStop(0, 'rgba(255, 224, 152, 0.36)');
    floorGlow.addColorStop(1, 'rgba(255, 224, 152, 0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.arc(0, 6, r + 38, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = k.hot ? 'rgba(255, 246, 214, 0.92)' : 'rgba(232, 206, 174, 0.26)';
  ctx.lineWidth = k.hot ? 3 : 1.8;
  if (k.hot) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.ellipse(0, 8, r + 24, (r + 24) * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Calm brass-sand heat progress ring (never confused with crimson enemy rings!)
  if (!k.hot) {
    ctx.strokeStyle = k.heat01 > 0.5 ? '#e8c488' : '#b29b7e';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 8, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.heat01);
    ctx.stroke();
  } else if (k.dwell01 > 0.01) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 8, r + 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.dwell01);
    ctx.stroke();
  }

  // Long morning-sun cast shadow
  ctx.fillStyle = 'rgba(26, 12, 7, 0.45)';
  ctx.beginPath();
  ctx.ellipse(10, 14, r * 1.18, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();

  // Raised circular stone plinth base
  ctx.fillStyle = '#9c8266';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, 9, r * 1.04, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Extruded 2.5D upright beehive terracotta brick kiln dome!
  const domeGrad = ctx.createRadialGradient(-r * 0.36, -r * 0.62, r * 0.14, 0, -r * 0.25, r * 1.18);
  if (k.hot) {
    domeGrad.addColorStop(0, '#d87e4b');
    domeGrad.addColorStop(0.55, '#a14d2d');
    domeGrad.addColorStop(1, '#582515');
  } else {
    domeGrad.addColorStop(0, '#996f59');
    domeGrad.addColorStop(0.55, '#6d4a3a');
    domeGrad.addColorStop(1, '#3c241b');
  }
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = k.hot ? '#fff2d0' : INK;
  ctx.lineWidth = k.hot ? 2.4 : 2.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.94, 8);
  ctx.quadraticCurveTo(-r * 0.88, -r * 0.98, -r * 0.26, -r * 1.12);
  ctx.lineTo(r * 0.26, -r * 1.12);
  ctx.quadraticCurveTo(r * 0.88, -r * 0.98, r * 0.94, 8);
  ctx.quadraticCurveTo(0, r * 0.42, -r * 0.94, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal laid-brick courses
  ctx.strokeStyle = 'rgba(42, 18, 10, 0.36)';
  ctx.lineWidth = 1.3;
  for (const by of [-r * 0.72, -r * 0.38, -r * 0.04]) {
    const hw = by < -r * 0.6 ? r * 0.62 : by < -r * 0.2 ? r * 0.82 : r * 0.92;
    ctx.beginPath();
    ctx.ellipse(0, by, hw, r * 0.14, 0, 0, Math.PI);
    ctx.stroke();
  }

  // Chimney crown lip + hot flue glow
  ctx.fillStyle = k.hot ? '#ffcf7a' : '#261712';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.12, r * 0.3, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Vaulted front hearth doorway
  ctx.fillStyle = k.hot ? '#fff2c4' : k.heat01 > 0.55 ? '#c45b2b' : '#24140f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-11, 14);
  ctx.lineTo(-11, -2);
  ctx.arc(0, -2, 11, Math.PI, 0);
  ctx.lineTo(11, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cast-bronze bell hanging from iron yoke when HOT
  if (k.hot) {
    const swing = Math.sin(state.tick * 0.2) * 0.2;
    ctx.strokeStyle = '#332018';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-11, -r * 1.08);
    ctx.lineTo(-11, -r * 1.48);
    ctx.lineTo(11, -r * 1.48);
    ctx.lineTo(11, -r * 1.08);
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -r * 1.46);
    ctx.rotate(swing);
    ctx.fillStyle = '#c98838';
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 4, 6.8, Math.PI, 0);
    ctx.lineTo(8.5, 11);
    ctx.lineTo(-8.5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    let px = -14;
    if (state.economy.needsRepair) {
      ctx.fillStyle = '#2f9b84';
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px - 5, -r - 36, 10, 10, 2);
      ctx.fill();
      ctx.stroke();
      px += 14;
    }
    if (state.economy.canAffordPiece) {
      ctx.fillStyle = '#c98838';
      ctx.strokeStyle = '#4e2e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, -r - 31, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(34, 18, 12, 0.92)';
    ctx.strokeStyle = '#b9884a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-27, 20, 54, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6dc';
    ctx.font = 'bold 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KILN · E', 0, 28.8);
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
  ctx.strokeStyle = p.ready01 >= 1 ? 'rgba(220, 255, 248, 0.65)' : 'rgba(220, 204, 180, 0.22)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 8, r + 13, (r + 13) * 0.56, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.ready01);
  ctx.stroke();

  // Cast shadow
  ctx.fillStyle = 'rgba(24, 12, 7, 0.45)';
  ctx.beginPath();
  ctx.ellipse(9, 13, r * 1.15, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawOct = (rad: number, oy: number, sy: number = 0.68): void => {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad * sy + oy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Lower carved plinth base
  ctx.fillStyle = '#9c8368';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawOct(r * 1.08, 7, 0.62);
  ctx.fill();
  ctx.stroke();

  // Vertical extruded octagonal limestone column shaft (true 2.5D silhouette!)
  const shaftH = 26;
  const shGrad = ctx.createLinearGradient(-r * 0.8, 0, r * 0.8, 0);
  shGrad.addColorStop(0, '#e3d2b6');
  shGrad.addColorStop(0.55, '#bfa584');
  shGrad.addColorStop(1, '#7d644b');
  ctx.fillStyle = shGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.rect(-r * 0.72, -shaftH + 2, r * 1.44, shaftH + 4);
  ctx.fill();
  ctx.stroke();

  // Fluted vertical carving accents
  ctx.strokeStyle = 'rgba(54, 34, 20, 0.32)';
  ctx.lineWidth = 1.4;
  for (const fx of [-r * 0.34, 0, r * 0.34]) {
    ctx.beginPath();
    ctx.moveTo(fx, -shaftH + 4);
    ctx.lineTo(fx, 4);
    ctx.stroke();
  }

  // Beveled top cornice cap
  const capGrad = ctx.createLinearGradient(-r, -shaftH - r * 0.5, r, -shaftH + r * 0.5);
  capGrad.addColorStop(0, p.pulse01 > 0.2 ? '#ffffff' : '#f2e4cc');
  capGrad.addColorStop(1, '#a68c6e');
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawOct(r * 0.96, -shaftH, 0.6);
  ctx.fill();
  ctx.stroke();

  // Floating acoustic turquoise resonator crystal jewel
  const floatY = -shaftH - 12 + (p.ready01 >= 1 ? Math.sin(p.pulse01 * 5) * 2 : 0);
  ctx.fillStyle = p.ready01 >= 1 ? '#5ae0d0' : '#7b6c60';
  ctx.strokeStyle = p.ready01 >= 1 ? '#eafffa' : INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, floatY - 10);
  ctx.lineTo(7, floatY);
  ctx.lineTo(0, floatY + 10);
  ctx.lineTo(-7, floatY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawSculptedParapetBoss(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
): void {
  const p = state.boss.progress01;
  const halfH = state.arena.halfHeight;
  const bob = Math.sin(state.tick * 0.05) * 3.0;
  const climbY = -halfH - 58 - (1 - p) * 8 + bob;

  ctx.save();
  ctx.translate(0, climbY);
  ctx.scale(1.18, 1.18);

  // Curved ribbed smokestack horns rising over northern gatehouse
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = '#1d120f';
    ctx.strokeStyle = p > 0.8 ? '#ff5768' : INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(dir * 42, -6);
    ctx.quadraticCurveTo(dir * 76, -24, dir * 58, -42);
    ctx.lineTo(dir * 34, -30);
    ctx.quadraticCurveTo(dir * 38, -14, dir * 22, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Broad towering iron-furnace shoulders looming over wall
  const bGrad = ctx.createLinearGradient(-60, -24, 60, 32);
  bGrad.addColorStop(0, '#3d2620');
  bGrad.addColorStop(0.5, '#1d1210');
  bGrad.addColorStop(1, '#100908');
  ctx.fillStyle = bGrad;
  ctx.strokeStyle = p > 0.8 ? '#ff5768' : '#3a221b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-64, 30);
  ctx.lineTo(-52, -6);
  ctx.lineTo(-24, -24);
  ctx.lineTo(24, -24);
  ctx.lineTo(52, -6);
  ctx.lineTo(64, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const glow = 0.55 + p * 0.45;
  ctx.fillStyle = `rgba(255, 76, 52, ${glow.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(-28, -4);
  ctx.lineTo(-6, 2);
  ctx.lineTo(-24, 7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(28, -4);
  ctx.lineTo(6, 2);
  ctx.lineTo(24, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-18, 13, 36, 4.5);
  ctx.fillRect(-12, 21, 24, 3.5);

  // Giant gauntlets gripping stone gatehouse rim
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = '#3b2620';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(dir > 0 ? 48 : -74, 18, 26, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c4a682';
    ctx.fillRect(dir > 0 ? 52 : -70, 27, 18, 2);
  }

  // Bronze plaque countdown bar
  const barW = 148;
  const remSec = Math.max(0, Math.ceil(state.boss.arrivalSec - state.elapsedSec));
  ctx.fillStyle = 'rgba(30, 16, 11, 0.94)';
  ctx.strokeStyle = '#c89b5d';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-barW / 2, 38, barW, 14, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p > 0.82 ? '#ff475e' : '#d66e33';
  ctx.beginPath();
  ctx.roundRect(-barW / 2 + 2, 40, Math.max(6, (barW - 4) * p), 10, 3);
  ctx.fill();

  ctx.fillStyle = '#fff6e8';
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const min = Math.floor(remSec / 60);
  const sec = String(remSec % 60).padStart(2, '0');
  ctx.fillText(`KILN-WARDEN  ${min}:${sec}`, 0, 45.2);

  ctx.restore();
}
