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
  slate: {
    body: '#4b657d',
    shade: '#2e4152',
    deep: '#1a2630',
    highlight: '#9ab6cf',
    rim: '#dce8f2',
  },
  cerulean: {
    body: '#1f8fd1',
    shade: '#125a85',
    deep: '#0a354f',
    highlight: '#82cff7',
    rim: '#d8f2ff',
  },
  teal: {
    body: '#178a8c',
    shade: '#0d5658',
    deep: '#073233',
    highlight: '#6cd8da',
    rim: '#d4fafa',
  },
  sage: {
    body: '#5c8f32',
    shade: '#385c1b',
    deep: '#20360f',
    highlight: '#a6d97c',
    rim: '#e4f7d4',
  },
  sapphire: {
    body: '#2c399e',
    shade: '#1a2366',
    deep: '#0e143d',
    highlight: '#8593ed',
    rim: '#dfe3ff',
  },
  violet: {
    body: '#8034a8',
    shade: '#4f1e6b',
    deep: '#2d103d',
    highlight: '#cf8bf2',
    rim: '#f2dbff',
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

  // Sculpted glazed medallion enamel backing w/ beveled brass-dark rim
  const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.15);
  bg.addColorStop(0, def.accent);
  bg.addColorStop(0.65, '#1d1c22');
  bg.addColorStop(1, '#100c0d');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 224, 186, 0.32)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.1, r * 0.12);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (id === 'kiln_ember') {
    // Cracked charcoal crucible + roaring triple-tongue kiln flame + floating ember sparks
    ctx.fillStyle = '#36231d';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.42);
    ctx.lineTo(r * 0.62, r * 0.42);
    ctx.lineTo(r * 0.42, r * 0.88);
    ctx.lineTo(-r * 0.42, r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const fg = ctx.createLinearGradient(0, -r * 1.05, 0, r * 0.52);
    fg.addColorStop(0, '#fff7cc');
    fg.addColorStop(0.45, '#ff9830');
    fg.addColorStop(1, '#c72c18');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.44);
    ctx.quadraticCurveTo(-r * 0.88, -r * 0.12, -r * 0.32, -r * 0.34);
    ctx.quadraticCurveTo(-r * 0.34, -r * 0.78, 0, -r * 1.02);
    ctx.quadraticCurveTo(r * 0.34, -r * 0.68, r * 0.28, -r * 0.26);
    ctx.quadraticCurveTo(r * 0.82, -r * 0.08, r * 0.48, r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.16, r * 0.2, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.46, -r * 0.58, r * 0.1, 0, Math.PI * 2);
    ctx.arc(r * 0.48, -r * 0.64, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'resin_coat') {
    // Glossy dripping amber-honey resin teardrop & viscous splash bead!
    const rg = ctx.createRadialGradient(-r * 0.26, -r * 0.26, r * 0.08, 0, r * 0.1, r * 0.98);
    rg.addColorStop(0, '#ffe3a3');
    rg.addColorStop(0.45, '#d68228');
    rg.addColorStop(1, '#5e2c08');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.96);
    ctx.bezierCurveTo(r * 0.34, -r * 0.36, r * 0.86, r * 0.02, r * 0.66, r * 0.52);
    ctx.quadraticCurveTo(r * 0.38, r * 0.92, 0, r * 0.86);
    ctx.quadraticCurveTo(-r * 0.46, r * 0.92, -r * 0.68, r * 0.46);
    ctx.bezierCurveTo(-r * 0.84, r * 0.02, -r * 0.32, -r * 0.34, 0, -r * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Viscous amber drip beads
    ctx.fillStyle = '#e09134';
    ctx.beginPath();
    ctx.arc(r * 0.66, -r * 0.14, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.62, r * 0.72, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy sunlit enamel highlight + trapped ember fleck
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.ellipse(-r * 0.24, r * 0.04, r * 0.14, r * 0.32, 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a1f05';
    ctx.beginPath();
    ctx.ellipse(r * 0.14, r * 0.38, r * 0.22, r * 0.1, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'tide_surge') {
    // Cresting Mediterranean turquoise scroll-wave w/ curling seafoam lip
    const wg = ctx.createLinearGradient(-r * 0.8, -r * 0.8, r * 0.6, r * 0.8);
    wg.addColorStop(0, '#c8f8ff');
    wg.addColorStop(0.45, '#3cb8d4');
    wg.addColorStop(1, '#15546b');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.92, r * 0.72);
    ctx.bezierCurveTo(-r * 0.88, -r * 0.68, r * 0.35, -r * 1.02, r * 0.68, -r * 0.32);
    ctx.quadraticCurveTo(r * 0.88, r * 0.06, r * 0.34, r * 0.04);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.34, -r * 0.2, -r * 0.16);
    ctx.quadraticCurveTo(-r * 0.32, r * 0.24, r * 0.86, r * 0.44);
    ctx.lineTo(r * 0.86, r * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2ffff';
    ctx.beginPath();
    ctx.arc(r * 0.44, -r * 0.44, r * 0.18, 0, Math.PI * 2);
    ctx.arc(r * 0.64, -r * 0.2, r * 0.12, 0, Math.PI * 2);
    ctx.arc(-r * 0.06, -r * 0.6, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'crescendo_echo') {
    // Interlocking resonant brass/violet tuning bells & echo wave rings
    ctx.strokeStyle = '#9a8af0';
    ctx.lineWidth = Math.max(1.8, r * 0.2);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, -Math.PI * 0.78, Math.PI * 0.78);
    ctx.stroke();
    ctx.strokeStyle = '#ebe4ff';
    ctx.lineWidth = Math.max(1.6, r * 0.22);
    ctx.beginPath();
    ctx.arc(-r * 0.24, 0, r * 0.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#c5b8ff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(r * 0.24, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(r * 0.24, 0, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'breaker_wedge') {
    // Forged bronze-obsidian splitting chisel cleaving a glowing cracked stone!
    ctx.fillStyle = '#6c5a52';
    ctx.beginPath();
    ctx.moveTo(-r * 0.84, r * 0.78);
    ctx.lineTo(-r * 0.68, r * 0.18);
    ctx.lineTo(-r * 0.1, r * 0.34);
    ctx.lineTo(-r * 0.22, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.84, r * 0.78);
    ctx.lineTo(r * 0.68, r * 0.18);
    ctx.lineTo(r * 0.1, r * 0.34);
    ctx.lineTo(r * 0.22, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const ch = ctx.createLinearGradient(-r * 0.4, -r * 0.9, r * 0.4, r * 0.5);
    ch.addColorStop(0, '#fff2cf');
    ch.addColorStop(0.55, '#d4a35c');
    ch.addColorStop(1, '#7a5224');
    ctx.fillStyle = ch;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.92);
    ctx.lineTo(r * 0.34, -r * 0.92);
    ctx.lineTo(r * 0.22, r * 0.18);
    ctx.lineTo(0, r * 0.78);
    ctx.lineTo(-r * 0.22, r * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffefbd';
    ctx.beginPath();
    ctx.moveTo(0, r * 0.86);
    ctx.lineTo(r * 0.16, r * 0.52);
    ctx.lineTo(0, r * 0.62);
    ctx.lineTo(-r * 0.16, r * 0.52);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'seeded_burst') {
    // Botanical glazed lotus seed-pod sprouting curved leaves & sunlit pollen!
    ctx.fillStyle = '#3f8735';
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.54);
      ctx.quadraticCurveTo(side * r * 0.94, r * 0.48, side * r * 0.78, -r * 0.16);
      ctx.quadraticCurveTo(side * r * 0.34, r * 0.08, 0, r * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    for (const [ox, oy, sr] of [
      [0, -r * 0.32, r * 0.36],
      [-r * 0.38, r * 0.16, r * 0.28],
      [r * 0.38, r * 0.16, r * 0.28],
    ] as const) {
      const sg = ctx.createRadialGradient(ox - sr * 0.25, oy - sr * 0.25, 1, ox, oy, sr);
      sg.addColorStop(0, '#ecffbd');
      sg.addColorStop(0.55, '#8bd454');
      sg.addColorStop(1, '#316b1d');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(ox, oy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fffde0';
    ctx.beginPath();
    ctx.arc(0, -r * 0.86, r * 0.11, 0, Math.PI * 2);
    ctx.arc(-r * 0.54, -r * 0.5, r * 0.08, 0, Math.PI * 2);
    ctx.arc(r * 0.54, -r * 0.5, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'tempo_spark') {
    // Sunlit brass-ivory kiln-draught chevron bolt orbiting sundial ring!
    ctx.strokeStyle = '#c89b52';
    ctx.lineWidth = Math.max(1.2, r * 0.16);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0.4, Math.PI * 1.45);
    ctx.stroke();
    ctx.fillStyle = '#fff3cf';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.1, r * 0.12);
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.98);
    ctx.lineTo(-r * 0.58, r * 0.08);
    ctx.lineTo(-r * 0.04, r * 0.08);
    ctx.lineTo(-r * 0.28, r * 0.98);
    ctx.lineTo(r * 0.58, -r * 0.08);
    ctx.lineTo(r * 0.04, -r * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Crossed twin celadon crescent wind-blades (replaces bare parentheses!)
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * 0.42);
      const bg2 = ctx.createLinearGradient(-r * 0.8, -r * 0.6, r * 0.8, r * 0.6);
      bg2.addColorStop(0, '#e8fff7');
      bg2.addColorStop(0.5, '#59cfa8');
      bg2.addColorStop(1, '#18634d');
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.moveTo(side * -r * 0.1, -r * 0.92);
      ctx.quadraticCurveTo(side * r * 1.02, -r * 0.22, side * -r * 0.05, r * 0.92);
      ctx.quadraticCurveTo(side * r * 0.44, 0, side * -r * 0.1, -r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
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

    const headY = forPortrait ? -r * 0.04 : -r * 0.16 + lunge * 0.1;
    const hx = forPortrait ? 0 : r * 0.14;
    // Layered swept heraldic lion mane crest (regal flames, NOT a spiky circle!)
    ctx.fillStyle = gilded ? '#965400' : pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(hx, headY - r * 1.12);
    ctx.lineTo(hx + r * 0.42, headY - r * 0.88);
    ctx.lineTo(hx + r * 0.88, headY - r * 0.72);
    ctx.lineTo(hx + r * 0.82, headY - r * 0.22);
    ctx.lineTo(hx + r * 1.04, headY + r * 0.16);
    ctx.lineTo(hx + r * 0.66, headY + r * 0.62);
    ctx.lineTo(hx + r * 0.22, headY + r * 0.84);
    ctx.lineTo(hx, headY + r * 0.98);
    ctx.lineTo(hx - r * 0.28, headY + r * 0.82);
    ctx.lineTo(hx - r * 0.72, headY + r * 0.6);
    ctx.lineTo(hx - r * 1.02, headY + r * 0.12);
    ctx.lineTo(hx - r * 0.82, headY - r * 0.24);
    ctx.lineTo(hx - r * 0.9, headY - r * 0.72);
    ctx.lineTo(hx - r * 0.42, headY - r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner sunlit sculpted mane ridge plates
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = gilded ? '#fff2a6' : pal.highlight;
    ctx.lineWidth = gilded ? 1.6 : 1.0;
    ctx.beginPath();
    ctx.moveTo(hx, headY - r * 0.94);
    ctx.lineTo(hx + r * 0.68, headY - r * 0.56);
    ctx.lineTo(hx + r * 0.82, headY + r * 0.08);
    ctx.lineTo(hx + r * 0.46, headY + r * 0.64);
    ctx.lineTo(hx, headY + r * 0.8);
    ctx.lineTo(hx - r * 0.48, headY + r * 0.62);
    ctx.lineTo(hx - r * 0.82, headY + r * 0.06);
    ctx.lineTo(hx - r * 0.68, headY - r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tucked armored ears
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = pal.shade;
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(hx + side * r * 0.34, headY - r * 0.44);
      ctx.lineTo(hx + side * r * 0.62, headY - r * 0.66);
      ctx.lineTo(hx + side * r * 0.58, headY - r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Chiseled angular lion helm-face & broad nasal bridge
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(hx, headY - r * 0.56);
    ctx.lineTo(hx + r * 0.5, headY - r * 0.34);
    ctx.lineTo(hx + r * 0.44, headY + r * 0.26);
    ctx.lineTo(hx, headY + r * 0.56);
    ctx.lineTo(hx - r * 0.44, headY + r * 0.26);
    ctx.lineTo(hx - r * 0.5, headY - r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Porcelain-ivory angular cheek jaw & stern triangular muzzle
    ctx.fillStyle = '#ece2ce';
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.32, headY + r * 0.06);
    ctx.lineTo(hx + r * 0.32, headY + r * 0.06);
    ctx.lineTo(hx + r * 0.22, headY + r * 0.42);
    ctx.lineTo(hx, headY + r * 0.48);
    ctx.lineTo(hx - r * 0.22, headY + r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#24140e';
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.14, headY + r * 0.02);
    ctx.lineTo(hx + r * 0.14, headY + r * 0.02);
    ctx.lineTo(hx, headY + r * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#24140e';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx, headY + r * 0.19);
    ctx.lineTo(hx, headY + r * 0.34);
    ctx.moveTo(hx - r * 0.16, headY + r * 0.38);
    ctx.lineTo(hx, headY + r * 0.32);
    ctx.lineTo(hx + r * 0.16, headY + r * 0.38);
    ctx.stroke();

    // Stern angled recessed eye-slits (fierce bronze/ivory gleam, ZERO cartoon circles!)
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#18100c';
      ctx.beginPath();
      ctx.moveTo(hx + side * r * 0.4, headY - r * 0.26);
      ctx.lineTo(hx + side * r * 0.1, headY - r * 0.1);
      ctx.lineTo(hx + side * r * 0.32, headY - r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = gilded ? '#fff5be' : '#9ee2ff';
      ctx.beginPath();
      ctx.moveTo(hx + side * r * 0.34, headY - r * 0.2);
      ctx.lineTo(hx + side * r * 0.16, headY - r * 0.11);
      ctx.lineTo(hx + side * r * 0.3, headY - r * 0.08);
      ctx.closePath();
      ctx.fill();
    }
    // Forehead sculpted bronze-ivory ridge chevron
    ctx.strokeStyle = gilded ? '#fff6c4' : '#f2e8d4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx - r * 0.26, headY - r * 0.42);
    ctx.lineTo(hx, headY - r * 0.24);
    ctx.lineTo(hx + r * 0.26, headY - r * 0.42);
    ctx.stroke();
    drawCeramicHighlightArc(ctx, hx - r * 0.14, headY - r * 0.56, r * 0.34, r * 0.18, pal.rim, 0.58);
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

    // Angular iron-plated ochre war-boar flank & heavy sloping shoulders
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.96, r * 0.42);
    ctx.lineTo(-r * 0.88, -r * 0.28);
    ctx.lineTo(-r * 0.28, -r * 0.72);
    ctx.lineTo(r * 0.42, -r * 0.78);
    ctx.lineTo(r * 0.86, -r * 0.14);
    ctx.lineTo(r * 0.92, r * 0.34);
    ctx.lineTo(r * 0.24, r * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jagged dark-iron bristled ridge spine
    ctx.fillStyle = gilded ? '#fff2a6' : pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.42);
    ctx.lineTo(-r * 0.34, -r * 0.98);
    ctx.lineTo(-r * 0.04, -r * 0.74);
    ctx.lineTo(r * 0.24, -r * 1.06);
    ctx.lineTo(r * 0.46, -r * 0.56);
    ctx.lineTo(r * 0.6, -r * 0.62);
    ctx.lineTo(r * 0.56, -r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Segmented riveted bronze-ivory shoulder barding plate
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = '#e6d2b4';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.14, -r * 0.6);
    ctx.lineTo(r * 0.34, -r * 0.44);
    ctx.lineTo(r * 0.44, r * 0.28);
    ctx.lineTo(-r * 0.02, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin scimitar ivory battle-tusks thrusting aggressively forward!
    for (const oy of [-0.14, 0.18]) {
      ctx.fillStyle = '#faf1de';
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.54, r * (0.14 + oy));
      ctx.quadraticCurveTo(r * 1.24, r * (0.18 + oy), r * 1.22 + lunge * 0.3, -r * (0.44 - oy));
      ctx.quadraticCurveTo(r * 0.92, -r * (0.04 - oy), r * 0.48, r * (0.02 + oy));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Chiseled flat snout plate + heavy angled brow plate & fierce eye
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r * 0.62, -r * 0.22);
    ctx.lineTo(r * 0.92, -r * 0.08);
    ctx.lineTo(r * 0.9, r * 0.26);
    ctx.lineTo(r * 0.62, r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#180f0a';
    ctx.beginPath();
    ctx.moveTo(r * 0.18, -r * 0.38);
    ctx.lineTo(r * 0.58, -r * 0.2);
    ctx.lineTo(r * 0.44, -r * 0.08);
    ctx.lineTo(r * 0.16, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = gilded ? '#fff5be' : '#ffcf8f';
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.28);
    ctx.lineTo(r * 0.5, -r * 0.19);
    ctx.lineTo(r * 0.38, -r * 0.14);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.26, -r * 0.36, r * 0.36, r * 0.2, pal.rim, 0.58);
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
      ctx.quadraticCurveTo(side * r * 1.24, -r * 0.36, side * r * 1.16, r * 0.48);
      ctx.lineTo(side * r * 0.64, r * 0.86);
      ctx.lineTo(0, r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Layered wing feather ribs
      ctx.strokeStyle = pal.highlight;
      ctx.lineWidth = 1.1;
      for (const fy of [-0.08, 0.18, 0.42]) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.56, r * fy);
        ctx.lineTo(side * r * 1.04, r * (fy + 0.18));
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.quadraticCurveTo(r * 0.78, -r * 0.44, r * 0.7, r * 0.32);
    ctx.lineTo(0, r * 0.88);
    ctx.lineTo(-r * 0.7, r * 0.32);
    ctx.quadraticCurveTo(-r * 0.78, -r * 0.44, 0, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept dramatic owl horn-tufts curving outward!
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.12, -r * 0.5);
      ctx.lineTo(side * r * 0.92, -r * 1.16);
      ctx.lineTo(side * r * 0.66, -r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Sharp armored porcelain brow mask (stern avian predator, ZERO wide saucer eyes!)
    ctx.fillStyle = '#e8dcc8';
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.56);
    ctx.lineTo(0, -r * 0.24);
    ctx.lineTo(r * 0.58, -r * 0.56);
    ctx.lineTo(r * 0.46, -r * 0.04);
    ctx.lineTo(0, r * 0.18);
    ctx.lineTo(-r * 0.46, -r * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    for (const side of [-1, 1] as const) {
      ctx.fillStyle = '#1d1018';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.46, -r * 0.38);
      ctx.lineTo(side * r * 0.12, -r * 0.16);
      ctx.lineTo(side * r * 0.38, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = gilded ? '#fff5be' : '#f2c8fa';
      ctx.beginPath();
      ctx.moveTo(side * r * 0.38, -r * 0.28);
      ctx.lineTo(side * r * 0.18, -r * 0.16);
      ctx.lineTo(side * r * 0.34, -r * 0.12);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#2d1c14';
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, -r * 0.22);
    ctx.lineTo(r * 0.12, -r * 0.22);
    ctx.lineTo(0, r * 0.18);
    ctx.closePath();
    ctx.fill();
    // Subtle chest plumage chevron scales
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.55;
    for (const cy of [0.34, 0.52]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.26, r * cy);
      ctx.lineTo(0, r * (cy + 0.12));
      ctx.lineTo(r * 0.26, r * cy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    drawCeramicHighlightArc(ctx, -r * 0.26, -r * 0.44, r * 0.26, r * 0.16, pal.rim, 0.55);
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
  } else if (kind === 'ram') {
    // Ram: sturdy lowered slate shoulders, split hooves, sweeping ammonite ivory spiral horns!
    if (!forPortrait) {
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      for (const [fx, fy] of [[-0.58, 0.56], [0.22, 0.62], [0.6, 0.52]] as const) {
        ctx.beginPath();
        ctx.roundRect(fx * r - r * 0.14, fy * r - r * 0.22, r * 0.28, r * 0.36, 3);
        ctx.fill();
        ctx.stroke();
      }
    }
    // Broad sculpted wool-ribbed torso
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(-r * 0.08, r * 0.08, r * 0.88, r * 0.62, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Carved wool collar ridges with sunlit rim + deep ceramic groove
    for (const wx of [-0.42, -0.14, 0.14] as const) {
      ctx.strokeStyle = pal.deep;
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.arc(wx * r + 1.4, r * 0.06, r * 0.31, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      ctx.arc(wx * r, r * 0.04, r * 0.31, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Lowered noble battering head
    ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(r * 0.64 + lunge * 0.18, -r * 0.16, r * 0.42, r * 0.34, 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Swept curling ammonite ivory horns
    for (const [hy, sc] of [[-0.28, 0.84], [-0.14, 1.0]] as const) {
      ctx.strokeStyle = contour;
      ctx.lineWidth = r * 0.3 * sc;
      ctx.beginPath();
      ctx.arc(r * 0.38 + lunge * 0.12, hy * r, r * 0.42 * sc, -Math.PI * 0.9, Math.PI * 0.68);
      ctx.stroke();
      ctx.strokeStyle = gilded ? '#fff3ae' : '#f2ead9';
      ctx.lineWidth = r * 0.19 * sc;
      ctx.beginPath();
      ctx.arc(r * 0.38 + lunge * 0.12, hy * r, r * 0.42 * sc, -Math.PI * 0.9, Math.PI * 0.68);
      ctx.stroke();
    }
    // Fierce horizontal-slit eye
    ctx.fillStyle = '#ffd56b';
    ctx.beginPath();
    ctx.ellipse(r * 0.78 + lunge * 0.18, -r * 0.2, r * 0.11, r * 0.065, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillRect(r * 0.73 + lunge * 0.18, -r * 0.22, r * 0.1, r * 0.035);
    drawCeramicHighlightArc(ctx, -r * 0.22, -r * 0.34, r * 0.42, r * 0.18, pal.rim);
  } else if (kind === 'falcon') {
    // Falcon: razor diving raptor wings, royal ivory hooked beak, brow warcrest, tapered tail fan!
    const flap = breathe * 1.1;
    // Tapered fanned tail feathers behind
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, r * 0.28);
    ctx.lineTo(-r * 1.12, r * 0.86);
    ctx.lineTo(-r * 0.66, r * 0.92);
    ctx.lineTo(-r * 0.1, r * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Swept pointed primary diving wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * (-0.2 + flap * 0.65));
      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.22);
      ctx.lineTo(side * r * 1.38, -r * 0.86);
      ctx.lineTo(side * r * 0.96, r * 0.18);
      ctx.lineTo(side * r * 0.48, r * 0.36);
      ctx.lineTo(0, r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Feather glint ribs
      ctx.strokeStyle = pal.rim;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.22, -r * 0.12);
      ctx.lineTo(side * r * 1.14, -r * 0.66);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // Sleek armored torso
    ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.46, r * 0.64, 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Sculpted pale chest diamond shield
    ctx.fillStyle = pal.rim;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(r * 0.12, -r * 0.24);
    ctx.lineTo(r * 0.34, r * 0.1);
    ctx.lineTo(r * 0.06, r * 0.44);
    ctx.lineTo(-r * 0.14, r * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    // Fierce raptor head + swept brow crest
    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.58);
    ctx.lineTo(-r * 0.02, -r * 0.96);
    ctx.lineTo(r * 0.34, -r * 0.72 + lunge * 0.05);
    ctx.lineTo(r * 0.22, -r * 0.38);
    ctx.lineTo(-r * 0.18, -r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Razor hooked ivory beak
    ctx.fillStyle = '#faf0d6';
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.72);
    ctx.lineTo(r * 0.76 + lunge * 0.18, -r * 0.56);
    ctx.lineTo(r * 0.54 + lunge * 0.15, -r * 0.32);
    ctx.lineTo(r * 0.22, -r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 0.7);
    ctx.lineTo(r * 0.26, -r * 0.64);
    ctx.lineTo(r * 0.14, -r * 0.54);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.16, -r * 0.1, r * 0.18, r * 0.3, pal.rim);
  } else if (kind === 'cobra') {
    // Cobra: coiled upright glazed serpent, dramatic flared royal hood with inlaid cream chevron eyespots!
    const sway = Math.sin(tick * 0.11) * (forPortrait ? 0.02 : 0.06);
    // Coiled stone-glazed base rings
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(-r * 0.04, r * 0.58, r * 0.88, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.shade;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.38, r * 0.66, r * 0.28, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(sway);
    // Flared ceramic royal hood
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, r * 0.36);
    ctx.quadraticCurveTo(-r * 0.96, -r * 0.1, -r * 0.78, -r * 0.66);
    ctx.quadraticCurveTo(0, -r * 1.04, r * 0.74, -r * 0.66);
    ctx.quadraticCurveTo(r * 0.92, -r * 0.1, r * 0.28, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Inlaid cream hood chevron ribs & bold dark eyespot accents
    ctx.globalAlpha = 0.88;
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = pal.deep;
      ctx.beginPath();
      ctx.arc(side * r * 0.42, -r * 0.34, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = gilded ? '#fff3ae' : pal.rim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(side * r * 0.42, -r * 0.34, r * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * r * 0.14, r * 0.22);
      ctx.quadraticCurveTo(side * r * 0.56, r * 0.02, side * r * 0.58, -r * 0.14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Upright sculpted serpent neck & triangular fang-head
    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, r * 0.34);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.38, 0, -r * 0.78);
    ctx.quadraticCurveTo(r * 0.46, -r * 0.74, r * 0.58 + lunge * 0.2, -r * 0.46);
    ctx.quadraticCurveTo(r * 0.26, -r * 0.2, r * 0.2, r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Subtle forked vermilion tongue
    ctx.strokeStyle = '#cf3b32';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.52 + lunge * 0.2, -r * 0.42);
    ctx.lineTo(r * 0.8 + lunge * 0.25, -r * 0.38);
    ctx.lineTo(r * 0.92 + lunge * 0.25, -r * 0.46);
    ctx.moveTo(r * 0.8 + lunge * 0.25, -r * 0.38);
    ctx.lineTo(r * 0.92 + lunge * 0.25, -r * 0.31);
    ctx.stroke();
    // Twin ivory fangs & bold outlined amber eye
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.moveTo(r * 0.36 + lunge * 0.2, -r * 0.44);
    ctx.lineTo(r * 0.44 + lunge * 0.2, -r * 0.24);
    ctx.lineTo(r * 0.28 + lunge * 0.2, -r * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe173';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(r * 0.16, -r * 0.56, r * 0.12, r * 0.075, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(r * 0.145, -r * 0.625, r * 0.036, r * 0.12);
    drawCeramicHighlightArc(ctx, -r * 0.34, -r * 0.52, r * 0.26, r * 0.14, pal.rim);
    ctx.restore();
  } else if (kind === 'stag') {
    // Stag: tall noble branching ivory antlers, sculpted sage torso & pale bib!
    if (!forPortrait) {
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      for (const [fx, fy] of [[-0.44, 0.58], [0.28, 0.58]] as const) {
        ctx.beginPath();
        ctx.roundRect(fx * r - r * 0.1, fy * r - r * 0.3, r * 0.2, r * 0.5, 3);
        ctx.fill();
        ctx.stroke();
      }
    }
    // Proud chest & torso
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(-r * 0.04, r * 0.2, r * 0.66, r * 0.48, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Rising graceful neck
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -r * 0.08);
    ctx.lineTo(r * 0.16, -r * 0.58);
    ctx.lineTo(r * 0.48, -r * 0.5);
    ctx.lineTo(r * 0.38, r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cream glaze throat bib
    ctx.fillStyle = pal.rim;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.ellipse(r * 0.36, -r * 0.02, r * 0.14, r * 0.3, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Branching royal ivory antlers (unmistakable silhouette!)
    for (const side of [-1, 1] as const) {
      const bx = r * (0.14 + side * 0.08);
      ctx.strokeStyle = contour;
      ctx.lineWidth = r * 0.22;
      ctx.beginPath();
      ctx.moveTo(bx, -r * 0.58);
      ctx.lineTo(bx + side * r * 0.46, -r * 0.92);
      ctx.lineTo(bx + side * r * 0.72, -r * 1.18);
      ctx.moveTo(bx + side * r * 0.36, -r * 0.84);
      ctx.lineTo(bx + side * r * 0.22, -r * 1.2);
      ctx.moveTo(bx + side * r * 0.52, -r * 0.96);
      ctx.lineTo(bx + side * r * 0.94, -r * 0.82);
      ctx.stroke();
      ctx.strokeStyle = gilded ? '#fff6bd' : '#f4ecd8';
      ctx.lineWidth = r * 0.11;
      ctx.beginPath();
      ctx.moveTo(bx, -r * 0.58);
      ctx.lineTo(bx + side * r * 0.46, -r * 0.92);
      ctx.lineTo(bx + side * r * 0.72, -r * 1.18);
      ctx.moveTo(bx + side * r * 0.36, -r * 0.84);
      ctx.lineTo(bx + side * r * 0.22, -r * 1.2);
      ctx.moveTo(bx + side * r * 0.52, -r * 0.96);
      ctx.lineTo(bx + side * r * 0.94, -r * 0.82);
      ctx.stroke();
    }
    // Sculpted angular stag head
    ctx.fillStyle = pal.highlight;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.62);
    ctx.lineTo(r * 0.36, -r * 0.74);
    ctx.lineTo(r * 0.86 + lunge * 0.14, -r * 0.44);
    ctx.lineTo(r * 0.74 + lunge * 0.12, -r * 0.26);
    ctx.lineTo(r * 0.18, -r * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(r * 0.44, -r * 0.5, r * 0.065, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.2, r * 0.02, r * 0.32, r * 0.18, pal.rim);
  } else if (kind === 'bull') {
    // Bull: massive armored sapphire shoulders, sweeping forward crescent ivory horns, bronze nose ring!
    if (!forPortrait) {
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      for (const [fx, fy] of [[-0.64, 0.56], [0.1, 0.66], [0.6, 0.54]] as const) {
        ctx.beginPath();
        ctx.roundRect(fx * r - r * 0.17, fy * r - r * 0.22, r * 0.34, r * 0.4, 4);
        ctx.fill();
        ctx.stroke();
      }
    }
    // Massive angular carapace chest & broad humped shoulders
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, r * 0.36);
    ctx.lineTo(-r * 0.88, -r * 0.42);
    ctx.lineTo(-r * 0.24, -r * 0.92);
    ctx.lineTo(r * 0.48, -r * 0.88);
    ctx.lineTo(r * 0.96, -r * 0.12);
    ctx.lineTo(r * 0.88, r * 0.38);
    ctx.quadraticCurveTo(0, r * 0.62, -r * 0.98, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Carved shoulder armor ridge plates
    ctx.strokeStyle = pal.rim;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.68;
    ctx.beginPath();
    ctx.moveTo(-r * 0.64, -r * 0.26);
    ctx.lineTo(-r * 0.14, -r * 0.72);
    ctx.lineTo(r * 0.46, -r * 0.68);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Broad horned bull head + heavy brow crest
    ctx.fillStyle = gilded ? '#ffcb2e' : pal.body;
    ctx.beginPath();
    ctx.roundRect(r * 0.04 + lunge * 0.2, -r * 0.44, r * 0.84, r * 0.78, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.deep;
    ctx.beginPath();
    ctx.moveTo(r * 0.12 + lunge * 0.2, -r * 0.38);
    ctx.lineTo(r * 0.84 + lunge * 0.2, -r * 0.34);
    ctx.lineTo(r * 0.74 + lunge * 0.2, -r * 0.16);
    ctx.lineTo(r * 0.18 + lunge * 0.2, -r * 0.18);
    ctx.closePath();
    ctx.fill();
    // Twin wide forward-curved crescent ivory horns
    for (const side of [-1, 1] as const) {
      ctx.fillStyle = gilded ? '#fff3ae' : '#f2ead8';
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW * 0.9;
      ctx.beginPath();
      ctx.moveTo(r * 0.32 + lunge * 0.12, side * r * 0.26 - r * 0.16);
      ctx.quadraticCurveTo(
        r * 0.82 + lunge * 0.18,
        side * r * 0.86 - r * 0.24,
        r * 1.18 + lunge * 0.22,
        side * r * 0.34 - r * 0.36,
      );
      ctx.quadraticCurveTo(
        r * 0.72 + lunge * 0.14,
        side * r * 0.52 - r * 0.22,
        r * 0.46 + lunge * 0.12,
        side * r * 0.18 - r * 0.08,
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // Weathered bronze nose ring (never molten gold!)
    ctx.strokeStyle = gilded ? '#fff2a6' : '#c9975e';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(r * 0.84 + lunge * 0.2, r * 0.16, r * 0.15, -Math.PI * 0.25, Math.PI * 1.2);
    ctx.stroke();
    // Narrow blazing eyes
    ctx.fillStyle = '#d4e2ff';
    ctx.beginPath();
    ctx.ellipse(r * 0.62 + lunge * 0.2, -r * 0.16, r * 0.11, r * 0.06, -0.25, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.18, -r * 0.44, r * 0.42, r * 0.2, pal.rim);
  } else if (kind === 'griffin') {
    // Griffin: layered apex violet raptor wings, proud leonine chest, sharp eagle beak & tufted ears!
    const flap = breathe * 0.9;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * (-0.28 + flap * 0.5));
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.3);
      ctx.lineTo(side * r * 1.44, -r * 0.98);
      ctx.lineTo(side * r * 1.24, -r * 0.18);
      ctx.lineTo(side * r * 0.96, r * 0.44);
      ctx.lineTo(side * r * 0.44, r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.1, -r * 0.28);
      ctx.lineTo(side * r * 1.2, -r * 0.8);
      ctx.lineTo(side * r * 0.86, r * 0.12);
      ctx.lineTo(side * r * 0.36, r * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Broad heroic lion torso
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.58, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Feathered pale ruff collar
    ctx.fillStyle = pal.rim;
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.22);
    ctx.lineTo(-r * 0.22, r * 0.18);
    ctx.lineTo(0, -r * 0.02);
    ctx.lineTo(r * 0.22, r * 0.18);
    ctx.lineTo(r * 0.46, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Regal eagle head + swept tufted ears
    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.54);
    ctx.lineTo(-r * 0.52, -r * 1.02);
    ctx.lineTo(-r * 0.08, -r * 0.8);
    ctx.lineTo(r * 0.34, -r * 0.78);
    ctx.lineTo(r * 0.3, -r * 0.36);
    ctx.lineTo(-r * 0.2, -r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bold ivory eagle beak
    ctx.fillStyle = '#faf0d6';
    ctx.beginPath();
    ctx.moveTo(r * 0.3, -r * 0.74);
    ctx.lineTo(r * 0.86 + lunge * 0.18, -r * 0.56);
    ctx.lineTo(r * 0.62 + lunge * 0.14, -r * 0.28);
    ctx.lineTo(r * 0.24, -r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe588';
    ctx.beginPath();
    ctx.ellipse(r * 0.14, -r * 0.62, r * 0.095, r * 0.055, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(r * 0.16, -r * 0.62, r * 0.036, 0, Math.PI * 2);
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.14, -r * 0.46, r * 0.28, r * 0.16, pal.rim);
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
  pulse01 = 0,
  hitFlash01 = 0,
): void {
  const pal = GLAZE_PALETTE[g.glaze];
  const pulseScale = 1 + pulse01 * 0.2;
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
    pulse01,
    g.gilded,
    hitFlash01 > 0.35,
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

export function drawSculptedHero(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  hitFlash01 = 0,
  strikeSwing01 = 0,
): void {
  const h = state.hero;
  const r = h.radius * 1.18;
  const flipX = h.facingX < -0.1 ? -1 : 1;
  const invulnBlink = h.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0;
  const strikeSwing = Math.max(0, strikeSwing01);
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
  torsoGrad.addColorStop(0, hitFlash01 > 0.2 ? '#ffaba2' : '#4a6274');
  torsoGrad.addColorStop(1, hitFlash01 > 0.2 ? '#d9534f' : '#1f2d38');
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
  if (hitFlash01 > 0.2) {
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
  hitFlash01 = 0,
): void {
  const role: EnemyRole = e.role;
  const r = e.radius;
  const flash = hitFlash01 > 0.2;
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
    const lumber = Math.sin(tick * 0.16 + e.id) * 2.0;
    const maulLift = windup ? -1.18 - e.windupProgress01 * 0.5 : -0.18;

    if (e.hpRatio < 0.99) {
      ctx.strokeStyle = '#ff4d63';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(0, 8, r * 1.44, r * 0.66, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(0, -14 + lumber);
    ctx.scale(flipX * 1.38, 1.38);

    // Heavy armored greaves
    for (const lx of [-r * 0.44, r * 0.24]) {
      ctx.fillStyle = '#33221c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(lx, r * 0.34, r * 0.34, r * 0.54, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6c5244';
      ctx.fillRect(lx + 2, r * 0.46, r * 0.26, 3);
    }

    // Layered forged-iron domed shoulder pauldrons w/ sunlit rim bevel
    for (const dir of [-1, 1] as const) {
      const pg = ctx.createRadialGradient(dir * r * 0.85, -r * 0.38, 2, dir * r * 0.8, -r * 0.2, r * 0.58);
      pg.addColorStop(0, flash ? '#fff4e6' : '#7a6054');
      pg.addColorStop(0.55, '#3b2822');
      pg.addColorStop(1, '#180f0c');
      ctx.fillStyle = pg;
      ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : INK;
      ctx.lineWidth = e.interruptibleNow ? 2.4 : 2.0;
      ctx.beginPath();
      ctx.ellipse(dir * r * 0.82, -r * 0.28, r * 0.46, r * 0.38, dir * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Bronze rivet studs
      ctx.fillStyle = '#a88464';
      ctx.beginPath();
      ctx.arc(dir * r * 0.96, -r * 0.36, 1.5, 0, Math.PI * 2);
      ctx.arc(dir * r * 0.72, -r * 0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cracked-basalt armored torso cuirass
    const bGrad = ctx.createLinearGradient(-r * 0.85, -r * 0.9, r * 0.85, r * 0.6);
    bGrad.addColorStop(0, flash ? '#fff4e6' : staggered ? '#755c50' : '#5e463d');
    bGrad.addColorStop(0.45, flash ? '#f5c0b2' : staggered ? '#4f3a32' : '#2d1e19');
    bGrad.addColorStop(1, '#120a09');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : INK;
    ctx.lineWidth = e.interruptibleNow ? 2.5 : 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.74, r * 0.54);
    ctx.lineTo(-r * 0.9, -r * 0.24);
    ctx.lineTo(-r * 0.44, -r * 0.76);
    ctx.lineTo(r * 0.44, -r * 0.76);
    ctx.lineTo(r * 0.9, -r * 0.24);
    ctx.lineTo(r * 0.74, r * 0.54);
    ctx.quadraticCurveTo(0, r * 0.68, -r * 0.74, r * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Recessed molten-iron breast furnace grate (glows amber-white during windup!)
    const fGrad = ctx.createRadialGradient(0, -r * 0.02, 1, 0, -r * 0.02, r * 0.46);
    fGrad.addColorStop(0, windup ? '#fff3b8' : '#ff9b52');
    fGrad.addColorStop(0.55, windup ? '#ff3a4f' : '#a82224');
    fGrad.addColorStop(1, '#2b090c');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.3);
    ctx.lineTo(-r * 0.34, -r * 0.14);
    ctx.quadraticCurveTo(0, -r * 0.42, r * 0.34, -r * 0.14);
    ctx.lineTo(r * 0.34, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (const gx of [-r * 0.14, r * 0.14]) {
      ctx.beginPath();
      ctx.moveTo(gx, -r * 0.24);
      ctx.lineTo(gx, r * 0.3);
      ctx.stroke();
    }

    // Domed cast-iron horned war-helm & slit embers
    const hg = ctx.createLinearGradient(-r * 0.35, -r * 1.15, r * 0.35, -r * 0.5);
    hg.addColorStop(0, '#785e52');
    hg.addColorStop(1, '#231512');
    ctx.fillStyle = hg;
    ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.62);
    ctx.quadraticCurveTo(-r * 0.46, -r * 1.12, 0, -r * 1.16);
    ctx.quadraticCurveTo(r * 0.46, -r * 1.12, r * 0.42, -r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept forged iron horns
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#47342c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.34, -r * 0.92);
      ctx.quadraticCurveTo(dir * r * 0.98, -r * 1.1, dir * r * 0.78, -r * 1.48);
      ctx.quadraticCurveTo(dir * r * 0.64, -r * 1.04, dir * r * 0.22, -r * 1.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = windup ? '#ffe59c' : '#ff4757';
    ctx.beginPath();
    ctx.moveTo(-r * 0.26, -r * 0.8);
    ctx.lineTo(-r * 0.06, -r * 0.74);
    ctx.lineTo(-r * 0.22, -r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.26, -r * 0.8);
    ctx.lineTo(r * 0.06, -r * 0.74);
    ctx.lineTo(r * 0.22, -r * 0.68);
    ctx.closePath();
    ctx.fill();

    // Sculpted flanged cast-iron warhammer (bronze bands + spiked head!)
    ctx.save();
    ctx.translate(r * 0.78, -r * 0.14);
    ctx.rotate(maulLift);
    ctx.strokeStyle = '#5c4034';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 0.72);
    ctx.lineTo(r * 0.22, -r * 0.96);
    ctx.stroke();
    ctx.strokeStyle = '#a88464';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -r * 0.25);
    ctx.lineTo(r * 0.14, -r * 0.28);
    ctx.stroke();

    const mg = ctx.createLinearGradient(-r * 0.22, -r * 1.24, r * 0.78, -r * 0.62);
    mg.addColorStop(0, windup ? '#ff9966' : '#7a6054');
    mg.addColorStop(0.55, windup ? '#e02844' : '#3a2721');
    mg.addColorStop(1, '#1a0f0c');
    ctx.fillStyle = mg;
    ctx.strokeStyle = windup ? '#fff2d0' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 1.18);
    ctx.lineTo(r * 0.68, -r * 1.18);
    ctx.lineTo(r * 0.86, -r * 0.94);
    ctx.lineTo(r * 0.68, -r * 0.7);
    ctx.lineTo(-r * 0.22, -r * 0.7);
    ctx.lineTo(-r * 0.36, -r * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  } else {
    // Ground-hugging Boss crimson HP aura ring drawn BENEATH colossal Sovereign!
    ctx.strokeStyle = 'rgba(255, 62, 86, 0.82)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(0, 12, r * 1.62, r * 0.74, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
    ctx.stroke();

    // BOSS: The Kiln-Warden — Colossal Cathedral-Furnace Sovereign (ZERO flat pink box outline!)
    const staggered = e.intent === 'stagger';
    const heave = Math.sin(tick * 0.09) * 3.0;
    const armLift = e.intent === 'windup' ? -e.windupProgress01 * 20 : heave * 0.6;
    const bodyContour = e.interruptibleNow ? '#fff6cf' : INK;

    ctx.save();
    ctx.translate(0, -18 + heave * 0.6);
    ctx.scale(1.48, 1.48);

    // Twin asymmetric iron-banded smokestack horns rising behind shoulders!
    for (const dir of [-1, 1] as const) {
      const hornGrad = ctx.createLinearGradient(dir * r * 0.3, -r * 0.4, dir * r * 1.1, -r * 1.5);
      hornGrad.addColorStop(0, '#5a4339');
      hornGrad.addColorStop(0.55, '#2b1c17');
      hornGrad.addColorStop(1, '#140c0a');
      ctx.fillStyle = hornGrad;
      ctx.strokeStyle = bodyContour;
      ctx.lineWidth = e.interruptibleNow ? 2.4 : 2.0;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.48, -r * 0.36);
      ctx.quadraticCurveTo(dir * r * 1.24, -r * 0.88, dir * r * 0.96, -r * 1.48);
      ctx.lineTo(dir * r * 0.52, -r * 1.28);
      ctx.quadraticCurveTo(dir * r * 0.62, -r * 0.82, dir * r * 0.24, -r * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iron clamp bands & ember vent slits
      ctx.strokeStyle = '#9c7856';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.44, -r * 0.92);
      ctx.lineTo(dir * r * 0.92, -r * 1.06);
      ctx.stroke();
      ctx.strokeStyle = '#ff8547';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.54, -r * 1.24);
      ctx.lineTo(dir * r * 0.9, -r * 1.35);
      ctx.stroke();
    }

    // Colossal riveted shoulder bastions with warm molten fracture seams
    for (const dir of [-1, 1] as const) {
      const spg = ctx.createRadialGradient(dir * r * 0.9, -r * 0.2, 3, dir * r * 0.92, 0.05 * r, r * 0.72);
      spg.addColorStop(0, flash ? '#fff4e6' : '#6e5347');
      spg.addColorStop(0.55, '#33221c');
      spg.addColorStop(1, '#120a08');
      ctx.fillStyle = spg;
      ctx.strokeStyle = bodyContour;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(dir * r * 0.62, -r * 0.58);
      ctx.lineTo(dir * r * 1.3, -r * 0.26);
      ctx.lineTo(dir * r * 1.22, r * 0.36);
      ctx.lineTo(dir * r * 0.72, r * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Heavy forged gauntlets gripping flanks (right gauntlet swings war-flange!)
      ctx.fillStyle = '#3d2821';
      ctx.beginPath();
      ctx.roundRect(dir * r * 1.02 - (dir > 0 ? 4 : 20), r * 0.04 + armLift, 24, r * 0.76, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6a3d';
      ctx.fillRect(dir * r * 1.02 - (dir > 0 ? 1 : 17), r * 0.42 + armLift, 16, 4);
      ctx.fillStyle = '#a88464';
      ctx.beginPath();
      ctx.arc(dir * r * 1.14 - (dir > 0 ? 0 : 18), r * 0.16 + armLift, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main Cathedral-Furnace cuirass (warm sunlit stone-iron bevel top-left!)
    const tGrad = ctx.createLinearGradient(-r * 0.9, -r * 0.85, r * 0.9, r * 0.95);
    tGrad.addColorStop(0, flash ? '#fff4e6' : staggered ? '#7a5d50' : '#634a40');
    tGrad.addColorStop(0.42, flash ? '#f5b8ac' : staggered ? '#4b362e' : '#2c1c17');
    tGrad.addColorStop(1, '#100807');
    ctx.fillStyle = tGrad;
    ctx.strokeStyle = bodyContour;
    ctx.lineWidth = e.interruptibleNow ? 3.2 : 2.3;
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, r * 0.88);
    ctx.lineTo(-r * 0.96, -r * 0.24);
    ctx.lineTo(-r * 0.44, -r * 0.86);
    ctx.lineTo(0, -r * 1.04); // spiked sovereign helm crest peak
    ctx.lineTo(r * 0.44, -r * 0.86);
    ctx.lineTo(r * 0.96, -r * 0.24);
    ctx.lineTo(r * 1.02, r * 0.88);
    ctx.quadraticCurveTo(0, r * 1.06, -r * 1.02, r * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle sunlit top-left bronze armor bevel trim
    ctx.strokeStyle = 'rgba(220, 178, 128, 0.48)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.18);
    ctx.lineTo(-r * 0.42, -r * 0.8);
    ctx.lineTo(0, -r * 0.96);
    ctx.stroke();

    // Glowing volcanic basalt chest cracks!
    ctx.strokeStyle = '#ff6b35';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.72, r * 0.16);
    ctx.lineTo(-r * 0.48, r * 0.04);
    ctx.lineTo(-r * 0.62, -r * 0.18);
    ctx.moveTo(r * 0.72, r * 0.12);
    ctx.lineTo(r * 0.5, r * 0.02);
    ctx.lineTo(r * 0.64, -r * 0.2);
    ctx.stroke();

    // Deep recessed iron helm visor + blazing narrow furnace slit eyes
    ctx.fillStyle = '#120807';
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.42);
    ctx.lineTo(0, -r * 0.22);
    ctx.lineTo(r * 0.52, -r * 0.42);
    ctx.lineTo(r * 0.46, -r * 0.04);
    ctx.lineTo(0, r * 0.04);
    ctx.lineTo(-r * 0.46, -r * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = e.intent === 'windup' ? '#fff0ad' : '#ff4b38';
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.28);
    ctx.lineTo(-r * 0.12, -r * 0.16);
    ctx.lineTo(-r * 0.36, -r * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.44, -r * 0.28);
    ctx.lineTo(r * 0.12, -r * 0.16);
    ctx.lineTo(r * 0.36, -r * 0.08);
    ctx.closePath();
    ctx.fill();

    // Vaulted arched furnace belly + heavy riveted iron grate bars
    const flicker = Math.sin(tick * 0.35) * 0.08;
    const fGrad = ctx.createRadialGradient(0, r * 0.44, 2, 0, r * 0.38, r * 0.52);
    fGrad.addColorStop(0, '#fff2b0');
    fGrad.addColorStop(0.42 + flicker, '#ff6830');
    fGrad.addColorStop(1, '#660e18');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.72);
    ctx.lineTo(-r * 0.48, r * 0.3);
    ctx.quadraticCurveTo(0, -r * 0.06, r * 0.48, r * 0.3);
    ctx.lineTo(r * 0.48, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    for (const bx of [-0.24, 0, 0.24] as const) {
      ctx.beginPath();
      ctx.moveTo(bx * r, r * 0.14);
      ctx.lineTo(bx * r, r * 0.72);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9c7856';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, r * 0.5);
    ctx.lineTo(r * 0.48, r * 0.5);
    ctx.stroke();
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
  pulse01 = 0,
): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  const scale = 1 + pulse01 * 0.14;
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
  capGrad.addColorStop(0, pulse01 > 0.2 ? '#ffffff' : '#f2e4cc');
  capGrad.addColorStop(1, '#a68c6e');
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawOct(r * 0.96, -shaftH, 0.6);
  ctx.fill();
  ctx.stroke();

  // Floating acoustic turquoise resonator crystal jewel
  const floatY = -shaftH - 12 + (p.ready01 >= 1 ? Math.sin(pulse01 * 5) * 2 : 0);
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
  const bob = Math.sin(state.tick * 0.05) * 2.5;
  const climbY = -halfH - 58 - (1 - p) * 8 + bob;

  ctx.save();
  ctx.translate(0, climbY);
  ctx.scale(1.18, 1.18);

  // Faint rising charcoal smoke wisps behind smokestack horns
  for (const dir of [-1, 1] as const) {
    for (let i = 0; i < 2; i += 1) {
      const cyc = ((state.tick * 0.018 + i * 0.5 + (dir > 0 ? 0.25 : 0)) % 1);
      ctx.globalAlpha = Math.sin(cyc * Math.PI) * 0.34;
      ctx.fillStyle = '#2d1c17';
      ctx.beginPath();
      ctx.arc(dir * 52 + Math.sin(cyc * 5) * 4, -36 - cyc * 24, 5 + cyc * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Curved iron-banded smokestack horns rising over northern gatehouse
  for (const dir of [-1, 1] as const) {
    const hGrad = ctx.createLinearGradient(dir * 24, -44, dir * 70, 0);
    hGrad.addColorStop(0, '#5a4237');
    hGrad.addColorStop(0.55, '#2b1b16');
    hGrad.addColorStop(1, '#120a08');
    ctx.fillStyle = hGrad;
    ctx.strokeStyle = p > 0.85 ? '#ff5768' : INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(dir * 42, -4);
    ctx.quadraticCurveTo(dir * 82, -22, dir * 60, -46);
    ctx.lineTo(dir * 34, -34);
    ctx.quadraticCurveTo(dir * 40, -14, dir * 20, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#9c7856';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(dir * 36, -24);
    ctx.lineTo(dir * 66, -32);
    ctx.stroke();
    ctx.strokeStyle = '#ff7242';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(dir * 38, -36);
    ctx.lineTo(dir * 58, -42);
    ctx.stroke();
  }

  // Broad riveted iron-furnace shoulder bastions & peaked helm crest
  const bGrad = ctx.createLinearGradient(-64, -30, 64, 34);
  bGrad.addColorStop(0, '#7c5d4f');
  bGrad.addColorStop(0.45, '#3b261f');
  bGrad.addColorStop(1, '#190f0c');
  ctx.fillStyle = bGrad;
  ctx.strokeStyle = p > 0.85 ? '#ff5768' : INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-66, 30);
  ctx.lineTo(-56, -4);
  ctx.lineTo(-26, -22);
  ctx.lineTo(0, -34);
  ctx.lineTo(26, -22);
  ctx.lineTo(56, -4);
  ctx.lineTo(66, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm sunlit bronze shoulder bevels, central iron crest ridge & rivets
  ctx.strokeStyle = 'rgba(232, 192, 142, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-53, -3);
  ctx.lineTo(-25, -20);
  ctx.lineTo(0, -31);
  ctx.stroke();
  ctx.strokeStyle = '#6c5043';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(0, 8);
  ctx.moveTo(-40, 12);
  ctx.quadraticCurveTo(0, -4, 40, 12);
  ctx.stroke();
  ctx.fillStyle = '#c29968';
  for (const [rx, ry] of [[-46, 8], [-34, -8], [34, -8], [46, 8]] as const) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  const glow = 0.6 + p * 0.4;
  ctx.fillStyle = `rgba(255, 76, 48, ${glow.toFixed(2)})`;
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.lineTo(-7, 2);
  ctx.lineTo(-24, 7);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, -4);
  ctx.lineTo(7, 2);
  ctx.lineTo(24, 7);
  ctx.closePath();
  ctx.fill();

  // Arched glowing furnace jaw-grate peeking over wall rim
  const fGrad = ctx.createRadialGradient(0, 22, 2, 0, 22, 24);
  fGrad.addColorStop(0, '#ffe89c');
  fGrad.addColorStop(0.55, '#ff5c38');
  fGrad.addColorStop(1, '#5c0e18');
  ctx.fillStyle = fGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-20, 30);
  ctx.lineTo(-20, 16);
  ctx.quadraticCurveTo(0, 6, 20, 16);
  ctx.lineTo(20, 30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  for (const bx of [-10, 0, 10] as const) {
    ctx.beginPath();
    ctx.moveTo(bx, 11);
    ctx.lineTo(bx, 30);
    ctx.stroke();
  }

  // Giant riveted iron gauntlets gripping stone gatehouse rim
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = '#402a22';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(dir > 0 ? 48 : -74, 16, 26, 20, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a88464';
    ctx.fillRect(dir > 0 ? 52 : -70, 26, 18, 2.2);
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
