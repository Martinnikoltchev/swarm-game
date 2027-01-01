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
    // Outspread dual-tier angular origami-feathered porcelain war-wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.16, -r * 0.08);
      ctx.rotate(side * (-0.18 + flap));
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.22);
      ctx.lineTo(side * r * 0.62, -r * 0.66);
      ctx.lineTo(side * r * 1.44, -r * 0.28);
      ctx.lineTo(side * r * 1.14, r * 0.08);
      ctx.lineTo(side * r * 0.94, r * 0.36);
      ctx.lineTo(side * r * 0.44, r * 0.44);
      ctx.lineTo(0, r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.18);
      ctx.lineTo(side * r * 0.54, -r * 0.48);
      ctx.lineTo(side * r * 1.18, -r * 0.22);
      ctx.lineTo(side * r * 0.88, r * 0.14);
      ctx.lineTo(side * r * 0.42, r * 0.26);
      ctx.lineTo(0, r * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Chiseled primary flight-feather bevel ridges
      ctx.strokeStyle = gilded ? '#fff5bf' : pal.rim;
      ctx.lineWidth = 1.25;
      for (const [fy, ex] of [
        [-0.2, 1.06],
        [-0.02, 0.88],
        [0.14, 0.68],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.2, r * fy);
        ctx.lineTo(side * r * ex, r * (fy + 0.05));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Articulated bronze-banded warrior legs (on-field miniature)
    if (!forPortrait) {
      for (const [lx, kOff] of [
        [-0.18, -0.06],
        [0.16, 0.06],
      ] as const) {
        ctx.strokeStyle = contour;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(r * lx, r * 0.34);
        ctx.lineTo(r * (lx + kOff), r * 0.58);
        ctx.lineTo(r * (lx - kOff * 0.4), r * 0.84);
        ctx.stroke();
        ctx.strokeStyle = gilded ? '#ffcb2e' : '#8d6c4c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Faceted armored crane torso & inlaid porcelain breastplate chevron
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.48);
    ctx.lineTo(r * 0.46, -r * 0.14);
    ctx.lineTo(r * 0.34, r * 0.48);
    ctx.lineTo(0, r * 0.62);
    ctx.lineTo(-r * 0.34, r * 0.48);
    ctx.lineTo(-r * 0.46, -r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ece2ce';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.26);
    ctx.lineTo(r * 0.22, -r * 0.26);
    ctx.lineTo(0, r * 0.36);
    ctx.closePath();
    ctx.fill();

    // Proud S-curve neck collar + bronze gorget band
    ctx.strokeStyle = contour;
    ctx.lineWidth = r * 0.36;
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -r * 0.32);
    ctx.quadraticCurveTo(r * 0.24, -r * 0.64, r * 0.08, -r * 0.9);
    ctx.stroke();
    ctx.strokeStyle = gilded ? '#ffcb2e' : pal.body;
    ctx.lineWidth = r * 0.22;
    ctx.stroke();

    ctx.strokeStyle = '#d4b488';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, -r * 0.36);
    ctx.lineTo(r * 0.22, -r * 0.36);
    ctx.stroke();

    // Chiseled angular raptor-crane head & swept vermilion war-crest!
    ctx.fillStyle = pal.body;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.84);
    ctx.lineTo(r * 0.04, -r * 1.12);
    ctx.lineTo(r * 0.32, -r * 0.98);
    ctx.lineTo(r * 0.28, -r * 0.72);
    ctx.lineTo(-r * 0.08, -r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept vermilion crest plume behind crown
    ctx.fillStyle = gilded ? '#ffcb2e' : '#c84230';
    ctx.beginPath();
    ctx.moveTo(-r * 0.06, -r * 1.04);
    ctx.lineTo(-r * 0.56, -r * 1.24);
    ctx.lineTo(-r * 0.28, -r * 0.92);
    ctx.lineTo(-r * 0.44, -r * 0.86);
    ctx.lineTo(-r * 0.12, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Razor fluted ivory lance-beak pointing right (+X)
    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.26, -r * 0.98);
    ctx.lineTo(r * 1.12 + lunge * 0.35, -r * 0.74);
    ctx.lineTo(r * 0.26, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#9c8b74';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.84);
    ctx.lineTo(r * 0.98 + lunge * 0.3, -r * 0.75);
    ctx.stroke();

    // Fierce narrow recessed eye-slit (zero cartoon dot!)
    ctx.fillStyle = '#18100c';
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 0.92);
    ctx.lineTo(r * 0.28, -r * 0.88);
    ctx.lineTo(r * 0.14, -r * 0.79);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = gilded ? '#fff5be' : '#a6fff0';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.89);
    ctx.lineTo(r * 0.22, -r * 0.87);
    ctx.lineTo(r * 0.14, -r * 0.82);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.12, -r * 0.12, r * 0.24, r * 0.3, pal.rim);
  } else if (kind === 'boar') {
    if (!forPortrait) {
      for (const px of [-r * 0.56, -r * 0.2, r * 0.3, r * 0.62]) {
        ctx.fillStyle = '#2d1c14';
        ctx.strokeStyle = contour;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(px - r * 0.14, r * 0.36, r * 0.28, r * 0.44, 3);
        ctx.fill();
        ctx.stroke();
        // Bronze shin cuff & cloven hoof rim
        ctx.fillStyle = '#a8825a';
        ctx.fillRect(px - r * 0.13, r * 0.64, r * 0.26, r * 0.1);
      }
    }

    // Angular iron-plated ochre war-boar flank & armored shoulders
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 0.98, r * 0.42);
    ctx.lineTo(-r * 0.9, -r * 0.28);
    ctx.lineTo(-r * 0.28, -r * 0.76);
    ctx.lineTo(r * 0.42, -r * 0.8);
    ctx.lineTo(r * 0.88, -r * 0.14);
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
    ctx.moveTo(-r * 0.7, -r * 0.42);
    ctx.lineTo(-r * 0.34, -r * 1.02);
    ctx.lineTo(-r * 0.04, -r * 0.76);
    ctx.lineTo(r * 0.26, -r * 1.08);
    ctx.lineTo(r * 0.48, -r * 0.56);
    ctx.lineTo(r * 0.64, -r * 0.64);
    ctx.lineTo(r * 0.56, -r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered riveted bronze-ivory shoulder barding plates
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = '#e8d4b6';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 0.64);
    ctx.lineTo(r * 0.34, -r * 0.46);
    ctx.lineTo(r * 0.46, r * 0.28);
    ctx.lineTo(-r * 0.04, r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8cfa6';
    for (const [rx, ry] of [
      [-0.04, -0.42],
      [0.22, -0.28],
      [0.28, 0.12],
      [0.06, 0.18],
    ] as const) {
      ctx.beginPath();
      ctx.arc(rx * r, ry * r, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Twin razor curved ivory battle-tusks w/ riveted bronze root cuffs!
    for (const oy of [-0.14, 0.18]) {
      ctx.fillStyle = '#faf1de';
      ctx.strokeStyle = contour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r * 0.54, r * (0.14 + oy));
      ctx.quadraticCurveTo(r * 1.28, r * (0.18 + oy), r * 1.28 + lunge * 0.3, -r * (0.5 - oy));
      ctx.quadraticCurveTo(r * 0.94, -r * (0.04 - oy), r * 0.48, r * (0.02 + oy));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9c7850';
      ctx.fillRect(r * 0.54, r * (0.02 + oy), r * 0.14, r * 0.12);
    }

    // Chiseled flat snout plate + heavy angled brow armor & fierce eye-slit
    ctx.fillStyle = pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r * 0.6, -r * 0.24);
    ctx.lineTo(r * 0.94, -r * 0.08);
    ctx.lineTo(r * 0.92, r * 0.26);
    ctx.lineTo(r * 0.6, r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#180f0a';
    ctx.beginPath();
    ctx.moveTo(r * 0.16, -r * 0.4);
    ctx.lineTo(r * 0.6, -r * 0.2);
    ctx.lineTo(r * 0.46, -r * 0.06);
    ctx.lineTo(r * 0.16, -r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = gilded ? '#fff5be' : '#ffcf8f';
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.3);
    ctx.lineTo(r * 0.52, -r * 0.19);
    ctx.lineTo(r * 0.38, -r * 0.12);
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
    // Dual-tier angular swept indigo pinion wings
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.rotate(side * (-0.12 + flap * 0.5));
      ctx.fillStyle = pal.deep;
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.54);
      ctx.lineTo(side * r * 0.82, -r * 0.78);
      ctx.lineTo(side * r * 1.38, -r * 0.08);
      ctx.lineTo(side * r * 1.06, r * 0.56);
      ctx.lineTo(side * r * 0.58, r * 0.74);
      ctx.lineTo(side * r * 0.36, r * 0.18);
      ctx.lineTo(0, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = gilded ? '#ffcb2e' : grad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(side * r * 0.7, -r * 0.58);
      ctx.lineTo(side * r * 1.1, -r * 0.04);
      ctx.lineTo(side * r * 0.78, r * 0.46);
      ctx.lineTo(side * r * 0.32, r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Scalloped ivory-tipped primary feather bevels
      ctx.strokeStyle = gilded ? '#fff5bf' : pal.rim;
      ctx.lineWidth = 1.25;
      for (const [fx, fy] of [
        [0.54, -0.34],
        [0.86, 0.06],
        [0.72, 0.32],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.2, r * (fy - 0.12));
        ctx.lineTo(side * r * fx, r * fy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Articulated bronze-banded stilt legs (on-field miniature)
    if (!forPortrait) {
      for (const lx of [-0.14, 0.16]) {
        ctx.strokeStyle = contour;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(r * lx, r * 0.44);
        ctx.lineTo(r * (lx + 0.06), r * 0.84);
        ctx.stroke();
        ctx.strokeStyle = '#9e7c58';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Faceted indigo armored torso + ivory-bronze royal gorget collar
    ctx.fillStyle = gilded ? '#ffcb2e' : grad;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.46, -r * 0.14);
    ctx.lineTo(r * 0.34, r * 0.56);
    ctx.lineTo(0, r * 0.72);
    ctx.lineTo(-r * 0.34, r * 0.56);
    ctx.lineTo(-r * 0.46, -r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e8dcc6';
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.38);
    ctx.lineTo(r * 0.32, -r * 0.38);
    ctx.lineTo(r * 0.18, -r * 0.12);
    ctx.lineTo(0, r * 0.04);
    ctx.lineTo(-r * 0.18, -r * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swept crown helm & chiseled avian brow
    ctx.fillStyle = pal.highlight;
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.54);
    ctx.lineTo(-r * 0.48, -r * 1.04); // swept rear crest
    ctx.lineTo(-r * 0.04, -r * 0.92);
    ctx.lineTo(r * 0.32, -r * 0.84);
    ctx.lineTo(r * 0.26, -r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Royal curved ivory scimitar beak w/ dark ridge groove
    ctx.fillStyle = '#f8f0dc';
    ctx.strokeStyle = contour;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r * 0.22, -r * 0.8);
    ctx.quadraticCurveTo(r * 1.08, -r * 0.68, r * 0.94 + lunge * 0.2, 0.06 * r);
    ctx.quadraticCurveTo(r * 0.68, -r * 0.4, r * 0.16, -r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#9c8b74';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(r * 0.24, -r * 0.68);
    ctx.quadraticCurveTo(r * 0.84, -r * 0.54, r * 0.88 + lunge * 0.18, -r * 0.06);
    ctx.stroke();

    // Fierce narrow glowing eye-slit (zero cartoon dot!)
    ctx.fillStyle = '#181020';
    ctx.beginPath();
    ctx.moveTo(-r * 0.04, -r * 0.78);
    ctx.lineTo(r * 0.26, -r * 0.72);
    ctx.lineTo(r * 0.14, -r * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = gilded ? '#fff5be' : '#ccd2ff';
    ctx.beginPath();
    ctx.moveTo(r * 0.02, -r * 0.75);
    ctx.lineTo(r * 0.2, -r * 0.71);
    ctx.lineTo(r * 0.12, -r * 0.64);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.1, -r * 0.08, r * 0.18, r * 0.3, pal.rim);
  } else {
    // Tortoise: venerable terraced jade-and-basalt bastion tortoise w/ clawed armor legs!
    const paddle = Math.sin(tick * 0.08) * 0.08;
    for (const [fx, fy, fa] of [
      [-0.66, 0.48, -0.25 + paddle],
      [0.44, 0.5, 0.28 - paddle],
      [-0.86, 0.16, -0.45],
    ] as Array<[number, number, number]>) {
      ctx.save();
      ctx.translate(fx * r, fy * r);
      ctx.rotate(fa);
      ctx.fillStyle = '#1f3624';
      ctx.strokeStyle = contour;
      ctx.lineWidth = contourW;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.14);
      ctx.lineTo(r * 0.28, -r * 0.18);
      ctx.lineTo(r * 0.38, r * 0.14);
      ctx.lineTo(-r * 0.28, r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Bronze leg band + ivory claws
      ctx.fillStyle = '#9e7c58';
      ctx.fillRect(-r * 0.16, -r * 0.14, r * 0.14, r * 0.32);
      ctx.fillStyle = '#ece2ce';
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.1);
      ctx.lineTo(r * 0.48, -r * 0.04);
      ctx.lineTo(r * 0.32, r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Angular armored horned tortoise head looking right (+X)
    ctx.fillStyle = pal.shade;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(r * 0.62, -r * 0.2);
    ctx.lineTo(r * 1.06, -r * 0.26);
    ctx.lineTo(r * 1.28, -r * 0.02);
    ctx.lineTo(r * 1.12, r * 0.24);
    ctx.lineTo(r * 0.64, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ridge beak jaw & armored brow
    ctx.fillStyle = '#ece2ce';
    ctx.beginPath();
    ctx.moveTo(r * 0.94, r * 0.08);
    ctx.lineTo(r * 1.28, r * 0.02);
    ctx.lineTo(r * 1.12, r * 0.22);
    ctx.closePath();
    ctx.fill();
    // Narrow fierce glowing eye-slit (ZERO googly white dot!)
    ctx.fillStyle = '#121c14';
    ctx.beginPath();
    ctx.moveTo(r * 0.78, -r * 0.12);
    ctx.lineTo(r * 1.1, -r * 0.06);
    ctx.lineTo(r * 0.92, r * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = gilded ? '#fff5be' : '#baffc8';
    ctx.beginPath();
    ctx.moveTo(r * 0.84, -r * 0.09);
    ctx.lineTo(r * 1.02, -r * 0.05);
    ctx.lineTo(r * 0.92, 0.0);
    ctx.closePath();
    ctx.fill();

    // Terraced high-bastion polygonal carapace silhouette
    ctx.fillStyle = gilded ? '#ffcb2e' : pal.deep;
    ctx.strokeStyle = contour;
    ctx.lineWidth = contourW;
    ctx.beginPath();
    ctx.moveTo(-r * 1.02, r * 0.36);
    ctx.lineTo(-r * 0.86, -r * 0.34);
    ctx.lineTo(-r * 0.42, -r * 0.82);
    ctx.lineTo(r * 0.42, -r * 0.82);
    ctx.lineTo(r * 0.86, -r * 0.34);
    ctx.lineTo(r * 0.98, r * 0.36);
    ctx.lineTo(0, r * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Raised beveled sunlit jade scute plates (3D faceted armor look!)
    ctx.fillStyle = gilded ? '#ffe066' : grad;
    ctx.strokeStyle = gilded ? '#fff5be' : '#e6dcc8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const hx = Math.cos(a) * r * 0.48;
      const hy = -r * 0.14 + Math.sin(a) * r * 0.38;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Outer bastion bevel ridge lines & dorsal armor boss
    ctx.strokeStyle = gilded ? '#fff5be' : 'rgba(242, 232, 210, 0.68)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.48, -r * 0.14 + Math.sin(a) * r * 0.38);
      ctx.lineTo(Math.cos(a) * r * 0.88, -r * 0.08 + Math.sin(a) * r * 0.52);
      ctx.stroke();
    }
    // Beveled inner diamond boss peak
    ctx.fillStyle = gilded ? '#fff5be' : pal.highlight;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.38);
    ctx.lineTo(r * 0.24, -r * 0.14);
    ctx.lineTo(0, r * 0.1);
    ctx.lineTo(-r * 0.24, -r * 0.14);
    ctx.closePath();
    ctx.fill();
    drawCeramicHighlightArc(ctx, -r * 0.24, -r * 0.42, r * 0.4, r * 0.2, pal.rim);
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
  const r = h.radius * 1.24;
  const flipX = h.facingX < -0.1 ? -1 : 1;
  const invulnBlink = h.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0;
  const strikeSwing = Math.max(0, state.chorus.recentStrikeFlash01);
  const bob = Math.sin(state.tick * 0.16) * 1.8;

  // Segmented Tier-1 locator ring hugging the flagstones (brightest beacon on screen!)
  const segCount = Math.max(1, h.maxCracks);
  const gap = 0.24;
  const span = (Math.PI * 2) / segCount;
  ctx.save();
  ctx.translate(h.x, h.y + 6);
  ctx.scale(1, 0.52);
  for (let s = 0; s < segCount - h.crackCount; s += 1) {
    const a0 = -Math.PI / 2 + s * span + gap / 2;
    const a1 = -Math.PI / 2 + (s + 1) * span - gap / 2;
    ctx.strokeStyle = state.chorus.readyFull ? '#fffdf0' : 'rgba(250, 244, 232, 0.94)';
    ctx.lineWidth = state.chorus.readyFull ? 6.4 : 4.8;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10, a0, a1);
    ctx.stroke();
  }
  ctx.restore();

  if (h.crackCount >= h.maxCracks - 1) {
    const pulse = 1 + Math.sin(state.tick * 0.26) * 0.13;
    ctx.strokeStyle = '#ff5460';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y + 6, (r + 17) * pulse, (r + 17) * 0.52 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Grounded oval shadow
  ctx.fillStyle = 'rgba(22, 10, 6, 0.54)';
  ctx.beginPath();
  ctx.ellipse(h.x + 5, h.y + 10, r * 1.18, r * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(h.x, h.y - 9 + bob);
  ctx.scale(flipX, 1);
  if (invulnBlink) ctx.globalAlpha = 0.72;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const splitOff = h.crackCount >= 3 ? 2.4 : 0;
  const flutter = Math.sin(state.tick * 0.2) * 2.8;

  // Layered sweeping cobalt vanguard mantle cloak
  ctx.fillStyle = '#143354';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.34);
  ctx.quadraticCurveTo(-r * 1.48, r * 0.08 + flutter, -r * 1.24, r * 0.78 + flutter);
  ctx.lineTo(-r * 0.72, r * 0.64 + flutter * 0.5);
  ctx.lineTo(-r * 0.36, r * 0.8 + flutter * 0.3);
  ctx.lineTo(-r * 0.08, r * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#6ea8e0';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.12, r * 0.68 + flutter);
  ctx.quadraticCurveTo(-r * 0.72, r * 0.52 + flutter * 0.5, -r * 0.32, r * 0.64 + flutter * 0.3);
  ctx.stroke();

  // Articulated tapered porcelain-and-slate greaves
  for (const lx of [-r * 0.42, r * 0.12]) {
    ctx.fillStyle = '#253542';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lx, r * 0.26);
    ctx.lineTo(lx + r * 0.3, r * 0.26);
    ctx.lineTo(lx + r * 0.24, r * 0.8);
    ctx.lineTo(lx + r * 0.02, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8dfd0';
    ctx.fillRect(lx + r * 0.06, r * 0.34, r * 0.14, r * 0.18);
  }

  // Long articulated Kiln-Breaker Halberd (ash shaft + forged crescent blade + spear tip!)
  ctx.save();
  ctx.translate(r * 0.44, r * 0.02);
  ctx.rotate(-0.42 + strikeSwing * 1.65);
  ctx.strokeStyle = '#5c3a24';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.38, r * 0.78);
  ctx.lineTo(r * 0.72, -r * 1.24);
  ctx.stroke();
  ctx.strokeStyle = '#d4b488';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(r * 0.32, -r * 0.54);
  ctx.lineTo(r * 0.48, -r * 0.8);
  ctx.stroke();
  // Crescent polearm axe blade + spear point
  ctx.fillStyle = state.chorus.readyFull ? '#fffdf0' : '#dceaf8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(r * 0.48, -r * 0.82);
  ctx.lineTo(r * 0.88, -r * 1.44);
  ctx.lineTo(r * 0.96, -r * 0.98);
  ctx.quadraticCurveTo(r * 1.24, -r * 0.72, r * 0.88, -r * 0.38);
  ctx.lineTo(r * 0.56, -r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Angular slate-iron cuirass + porcelain chest-plate & cobalt waist tabard
  const torsoGrad = ctx.createLinearGradient(-r * 0.65, -r * 0.36, r * 0.65, r * 0.5);
  torsoGrad.addColorStop(0, h.hitFlash01 > 0.2 ? '#ffcdc2' : '#587082');
  torsoGrad.addColorStop(0.55, h.hitFlash01 > 0.2 ? '#e07a6e' : '#2a3c4a');
  torsoGrad.addColorStop(1, '#141e26');
  ctx.fillStyle = torsoGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.56 - splitOff, -r * 0.34);
  ctx.lineTo(r * 0.56 + splitOff, -r * 0.34);
  ctx.lineTo(r * 0.42 + splitOff, r * 0.4);
  ctx.lineTo(0, r * 0.56);
  ctx.lineTo(-r * 0.42 - splitOff, r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Porcelain-ivory angular plastron + cobalt vanguard chevron tabard
  ctx.fillStyle = '#f5ede0';
  ctx.strokeStyle = '#6c7c88';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.28);
  ctx.lineTo(r * 0.36, -r * 0.28);
  ctx.lineTo(r * 0.22, r * 0.16);
  ctx.lineTo(0, r * 0.34);
  ctx.lineTo(-r * 0.22, r * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1f5a96';
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, r * 0.24);
  ctx.lineTo(r * 0.18, r * 0.24);
  ctx.lineTo(r * 0.12, r * 0.58);
  ctx.lineTo(0, r * 0.68);
  ctx.lineTo(-r * 0.12, r * 0.58);
  ctx.closePath();
  ctx.fill();

  // Sculpted angular winged shoulder pauldrons (porcelain top bevel!)
  for (const dir of [-1, 1] as const) {
    ctx.fillStyle = dir < 0 ? '#f0e7d6' : '#dfe8f0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(dir * r * 0.26, -r * 0.36);
    ctx.lineTo(dir * r * 0.88 + dir * splitOff, -r * 0.38);
    ctx.lineTo(dir * r * 0.72 + dir * splitOff, r * 0.04);
    ctx.lineTo(dir * r * 0.32, -r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2269b5';
    ctx.beginPath();
    ctx.arc(dir * r * 0.58 + dir * splitOff, -r * 0.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted Porcelain & Cobalt Heraldic Kite Buckler on front-left arm
  ctx.fillStyle = '#1f558c';
  ctx.strokeStyle = '#f5ede0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, -r * 0.16);
  ctx.lineTo(-r * 0.34, -r * 0.26);
  ctx.lineTo(-r * 0.24, r * 0.24);
  ctx.lineTo(-r * 0.6, r * 0.56);
  ctx.lineTo(-r * 0.96, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#9ccaff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, -r * 0.14);
  ctx.lineTo(-r * 0.6, r * 0.44);
  ctx.stroke();

  // Sculpted Angular Crested Vanguard Sallet Helm (ZERO round lollipop head!)
  ctx.save();
  ctx.translate(0, -r * 0.64 - splitOff * 0.5);

  // Swept regal vermilion-terracotta horsehair crest plume
  ctx.fillStyle = '#c43e2b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, -r * 0.48);
  ctx.quadraticCurveTo(-r * 0.88, -r * 1.18, r * 0.24, -r * 0.98);
  ctx.lineTo(r * 0.08, -r * 0.7);
  ctx.quadraticCurveTo(-r * 0.42, -r * 0.82, -r * 0.56, -r * 0.28);
  ctx.lineTo(-r * 0.26, -r * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Angular faceted porcelain-ivory helm shell (brightest Tier-1 focal point!)
  const hGrad = ctx.createRadialGradient(-3, -6, 1, 0, 0, r * 0.68);
  if (h.hitFlash01 > 0.2) {
    hGrad.addColorStop(0, '#fff2ee');
    hGrad.addColorStop(1, '#e89d94');
  } else {
    hGrad.addColorStop(0, '#ffffff');
    hGrad.addColorStop(0.58, '#f2e8d6');
    hGrad.addColorStop(1, '#bfb096');
  }
  ctx.fillStyle = hGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, r * 0.18);
  ctx.lineTo(-r * 0.52, -r * 0.28);
  ctx.lineTo(-r * 0.14, -r * 0.66);
  ctx.lineTo(r * 0.34, -r * 0.5);
  ctx.lineTo(r * 0.56, -r * 0.08);
  ctx.lineTo(r * 0.36, r * 0.36);
  ctx.lineTo(0, r * 0.42);
  ctx.lineTo(-r * 0.34, r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sculpted cobalt crest ridge line
  ctx.strokeStyle = '#2269b5';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, -r * 0.62);
  ctx.lineTo(r * 0.18, -r * 0.2);
  ctx.stroke();

  // Sharp recessed T-slit visor with piercing sapphire eye gleam!
  ctx.fillStyle = '#0d1b2e';
  ctx.beginPath();
  ctx.moveTo(-r * 0.04, -r * 0.18);
  ctx.lineTo(r * 0.52, -r * 0.08);
  ctx.lineTo(r * 0.42, r * 0.08);
  ctx.lineTo(r * 0.16, r * 0.08);
  ctx.lineTo(r * 0.14, r * 0.3);
  ctx.lineTo(-r * 0.02, r * 0.24);
  ctx.lineTo(r * 0.0, r * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8ad4ff';
  ctx.beginPath();
  ctx.moveTo(r * 0.06, -r * 0.11);
  ctx.lineTo(r * 0.44, -r * 0.04);
  ctx.lineTo(r * 0.36, r * 0.03);
  ctx.lineTo(r * 0.06, -r * 0.01);
  ctx.closePath();
  ctx.fill();

  // High-contrast ceramic fractures across helm & cheek when damaged
  if (h.crackCount > 0) {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-8, -9);
    ctx.lineTo(-1, 0);
    if (h.crackCount >= 2) ctx.lineTo(7, 10);
    if (h.crackCount >= 3) {
      ctx.moveTo(-8, 10);
      ctx.lineTo(0, 1);
      ctx.lineTo(8, -9);
    }
    ctx.stroke();
    ctx.strokeStyle = '#160c08';
    ctx.lineWidth = 2.1;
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
    ctx.scale(flipX * 1.24, 1.24);

    // 6 jointed chitin kiln-scarab legs (angled femur + tibia!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    for (const leg of [-0.52, -0.02, 0.42] as const) {
      const swing = (leg === -0.02 ? -scuttle : scuttle) * 4.5;
      ctx.beginPath();
      ctx.moveTo(leg * r, r * 0.16);
      ctx.lineTo((leg + 0.1) * r + swing * 0.5, r * 0.54);
      ctx.lineTo(leg * r + swing, r * 0.78);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(leg * r, -r * 0.12);
      ctx.lineTo((leg - 0.08) * r - swing * 0.4, r * 0.24);
      ctx.lineTo(leg * r - swing * 0.8, r * 0.46);
      ctx.stroke();
    }

    // Serrated bronze-tipped volcanic mandibles reaching forward
    for (const my of [-0.14, 0.14] as const) {
      ctx.fillStyle = '#5c3c2e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 0.58, r * my);
      ctx.lineTo(r * 1.38, r * (my * 1.45));
      ctx.lineTo(r * 0.96, r * (my * 0.3));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Segmented matte-obsidian scarab armor shells + swept dorsal horn ridge!
    const cGrad = ctx.createRadialGradient(-r * 0.24, -r * 0.45, 1, 0, 0, r * 1.15);
    cGrad.addColorStop(0, flash ? '#ffe6d4' : '#63473e');
    cGrad.addColorStop(0.5, flash ? '#d9a494' : '#291915');
    cGrad.addColorStop(1, '#100807');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, r * 0.24);
    ctx.lineTo(-r * 0.84, -r * 0.52);
    ctx.lineTo(-r * 0.24, -r * 0.92);
    ctx.lineTo(r * 0.12, -r * 0.62);
    ctx.lineTo(r * 0.78, -r * 0.46);
    ctx.lineTo(r * 0.98, r * 0.16);
    ctx.lineTo(r * 0.08, r * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing furnace carapace vent seams (ember-red warning glint!)
    ctx.strokeStyle = '#ff4d3d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.04);
    ctx.lineTo(-r * 0.18, -r * 0.28);
    ctx.moveTo(-r * 0.16, r * 0.18);
    ctx.lineTo(r * 0.18, -r * 0.08);
    ctx.stroke();

    // Forged bronze armor-plate edge bevels & sharp crimson eye-slits
    ctx.strokeStyle = '#9e745c';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.66, r * 0.28);
    ctx.lineTo(-r * 0.2, -r * 0.54);
    ctx.lineTo(r * 0.44, r * 0.24);
    ctx.stroke();

    ctx.fillStyle = '#ff2f50';
    ctx.beginPath();
    ctx.moveTo(r * 0.46, -r * 0.18);
    ctx.lineTo(r * 0.78, -r * 0.12);
    ctx.lineTo(r * 0.56, 0.0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (role === 'thrower') {
    const sway = Math.sin(tick * 0.14 + e.id) * 1.8;
    ctx.save();
    ctx.translate(0, -11 + sway * 0.6);
    ctx.scale(flipX * 1.32, 1.32);

    // Tall layered basalt-burgundy inquisitor mantle + wide swept shoulders
    const rGrad = ctx.createLinearGradient(-r * 0.65, -r * 1.1, r * 0.65, r * 0.9);
    rGrad.addColorStop(0, flash ? '#ffe4d8' : '#632e3c');
    rGrad.addColorStop(0.55, flash ? '#d99e94' : '#31171f');
    rGrad.addColorStop(1, '#14080b');
    ctx.fillStyle = rGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.24);
    ctx.lineTo(r * 0.48, -r * 0.74);
    ctx.lineTo(r * 0.78, -r * 0.26);
    ctx.lineTo(r * 0.74, r * 0.92);
    ctx.lineTo(r * 0.28, r * 0.76);
    ctx.lineTo(0, r * 0.98);
    ctx.lineTo(-r * 0.28, r * 0.76);
    ctx.lineTo(-r * 0.74, r * 0.92);
    ctx.lineTo(-r * 0.78, -r * 0.26);
    ctx.lineTo(-r * 0.48, -r * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Draped crimson stole & forged bronze shoulder cowl trim
    ctx.fillStyle = '#872235';
    ctx.strokeStyle = '#d4a678';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.16);
    ctx.lineTo(r * 0.56, -r * 0.16);
    ctx.lineTo(r * 0.44, r * 0.08);
    ctx.lineTo(0, r * 0.26);
    ctx.lineTo(-r * 0.44, r * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#a82840';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.74);
    ctx.lineTo(r * 0.62, r * 0.74);
    ctx.stroke();

    // Deep recessed hood + forged angular iron face-mask slit (NO round red dots!)
    ctx.fillStyle = '#12080b';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.66);
    ctx.lineTo(r * 0.34, -r * 0.66);
    ctx.lineTo(r * 0.28, -r * 0.1);
    ctx.lineTo(0, r * 0.04);
    ctx.lineTo(-r * 0.28, -r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#473135';
    ctx.fillRect(-r * 0.18, -r * 0.28, r * 0.36, r * 0.18);
    ctx.fillStyle = '#ff3858';
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.44);
    ctx.lineTo(-r * 0.04, -r * 0.38);
    ctx.lineTo(-r * 0.2, -r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.44);
    ctx.lineTo(r * 0.06, -r * 0.38);
    ctx.lineTo(r * 0.24, -r * 0.32);
    ctx.closePath();
    ctx.fill();

    // Articulated brass censer-brazier staff w/ burning ember cage
    const staffX = r * 0.86;
    const staffY = -r * 0.68 + sway * 0.7;
    ctx.strokeStyle = '#755342';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.46, r * 0.82);
    ctx.lineTo(staffX, staffY + 8);
    ctx.stroke();

    // Brass cage crescent cradling burning crimson orb
    ctx.strokeStyle = '#c9975a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(staffX, staffY + 1, 7.6, 0.15, Math.PI - 0.15);
    ctx.stroke();

    const orbR = e.intent === 'windup' ? 6.2 + e.windupProgress01 * 4.8 : 4.8;
    ctx.fillStyle = 'rgba(255, 42, 74, 0.42)';
    ctx.beginPath();
    ctx.arc(staffX, staffY, orbR + 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff264a';
    ctx.strokeStyle = '#ffe0e4';
    ctx.lineWidth = 1.3;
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
      pg.addColorStop(0, flash ? '#d8a684' : '#7a6054');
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
    bGrad.addColorStop(0, flash ? '#c89272' : staggered ? '#755c50' : '#5e463d');
    bGrad.addColorStop(0.45, flash ? '#7e4a3b' : staggered ? '#4f3a32' : '#2d1e19');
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

  // Zero-puddle sculpted body-attached statuses (resin / ember / tide / brittle / seeds)
  if (e.resin) {
    // Glossy dripping amber resin teardrops (replaces bare square corner boxes!)
    for (const [ox, oy, sr] of [
      [-r * 0.9, -r * 0.55, 4.2],
      [r * 0.88, -r * 0.25, 3.6],
    ] as const) {
      ctx.fillStyle = '#e08e32';
      ctx.strokeStyle = '#3b1c06';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ox, oy - sr * 1.4);
      ctx.quadraticCurveTo(ox + sr, oy, ox, oy + sr);
      ctx.quadraticCurveTo(ox - sr, oy, ox, oy - sr * 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe5ad';
      ctx.beginPath();
      ctx.arc(ox - sr * 0.25, oy - sr * 0.1, sr * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (e.ember) {
    // Flickering kiln flame tongue licking enemy shoulder
    const flick = Math.sin(tick * 0.45 + e.id) * 2;
    ctx.fillStyle = '#ff6b26';
    ctx.strokeStyle = '#3b1206';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(r * 0.45, -r * 0.72);
    ctx.quadraticCurveTo(r * 0.96, -r * 1.15 + flick, r * 0.72, -r * 1.5 + flick * 0.6);
    ctx.quadraticCurveTo(r * 0.48, -r * 1.15, r * 0.45, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff1b5';
    ctx.beginPath();
    ctx.arc(r * 0.66, -r * 0.96, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.tide) {
    // Curling turquoise wave crest mark
    ctx.strokeStyle = '#5ee0f5';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-r * 0.86, -8, 5.2, Math.PI * 0.45, Math.PI * 1.6);
    ctx.stroke();
    ctx.fillStyle = '#ebffff';
    ctx.beginPath();
    ctx.arc(-r * 0.86 - 3, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.brittle) {
    ctx.strokeStyle = '#ccf7ff';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, -8, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (let s = 0; s < e.seedCount; s += 1) {
    const sx = (s - (e.seedCount - 1) * 0.5) * 8;
    ctx.fillStyle = '#8bd454';
    ctx.strokeStyle = '#1f420a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx, -r - 17, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f2ffcf';
    ctx.beginPath();
    ctx.arc(sx - 1.1, -r - 18.2, 1.2, 0, Math.PI * 2);
    ctx.fill();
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
  const warming = !k.hot && k.heat01 > 0.5;

  // Floor pad & warm sunlit halo strictly when HOT (calm golden-amber, NEVER danger crimson!)
  if (k.hot) {
    const pulse = 1 + Math.sin(state.tick * 0.12 + k.id) * 0.05;
    const floorGlow = ctx.createRadialGradient(0, 6, r * 0.2, 0, 6, (r + 42) * pulse);
    floorGlow.addColorStop(0, 'rgba(255, 232, 166, 0.42)');
    floorGlow.addColorStop(0.55, 'rgba(235, 178, 86, 0.18)');
    floorGlow.addColorStop(1, 'rgba(235, 178, 86, 0)');
    ctx.fillStyle = floorGlow;
    ctx.beginPath();
    ctx.arc(0, 6, (r + 42) * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = k.hot
    ? 'rgba(255, 248, 214, 0.94)'
    : warming
      ? 'rgba(238, 192, 118, 0.5)'
      : 'rgba(218, 198, 172, 0.24)';
  ctx.lineWidth = k.hot ? 3 : 1.8;
  if (k.hot) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.ellipse(0, 8, r + 24, (r + 24) * 0.56, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Calm brass-sand heat progress ring (unmistakably non-combat UI!)
  if (!k.hot) {
    ctx.strokeStyle = warming ? '#f0be6e' : '#a8947d';
    ctx.lineWidth = warming ? 3.8 : 3.0;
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
  ctx.fillStyle = 'rgba(26, 12, 7, 0.48)';
  ctx.beginPath();
  ctx.ellipse(11, 15, r * 1.24, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stepped carved limestone plinth apron
  ctx.fillStyle = '#8b735a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.ellipse(0, 10, r * 1.14, r * 0.64, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#bfa685';
  ctx.beginPath();
  ctx.ellipse(0, 7, r * 1.0, r * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Extruded Mediterranean masonry dome-kiln!
  // Distinct 3-state color language: Cold (cool slate clay) -> Warming (terracotta) -> Hot (sunlit golden-terracotta)
  const domeGrad = ctx.createRadialGradient(-r * 0.36, -r * 0.64, r * 0.14, 0, -r * 0.22, r * 1.22);
  if (k.hot) {
    domeGrad.addColorStop(0, '#f0a958');
    domeGrad.addColorStop(0.5, '#ba642e');
    domeGrad.addColorStop(1, '#632e12');
  } else if (warming) {
    domeGrad.addColorStop(0, '#c48358');
    domeGrad.addColorStop(0.55, '#8c5338');
    domeGrad.addColorStop(1, '#47261a');
  } else {
    domeGrad.addColorStop(0, '#8d8076');
    domeGrad.addColorStop(0.55, '#61544d');
    domeGrad.addColorStop(1, '#332925');
  }
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = k.hot ? '#fff4d4' : INK;
  ctx.lineWidth = k.hot ? 2.5 : 2.1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.96, 8);
  ctx.quadraticCurveTo(-r * 0.92, -r * 1.02, -r * 0.28, -r * 1.18);
  ctx.lineTo(r * 0.28, -r * 1.18);
  ctx.quadraticCurveTo(r * 0.92, -r * 1.02, r * 0.96, 8);
  ctx.quadraticCurveTo(0, r * 0.42, -r * 0.96, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal laid-brick courses & staggered vertical joints
  ctx.strokeStyle = 'rgba(38, 18, 10, 0.36)';
  ctx.lineWidth = 1.25;
  for (const [by, hw, off] of [
    [-r * 0.78, r * 0.62, 0.2],
    [-r * 0.44, r * 0.84, 0.0],
    [-r * 0.08, r * 0.94, 0.16],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(0, by, hw, r * 0.13, 0, 0, Math.PI);
    ctx.stroke();
    for (let bx = -hw * 0.72 + off * r; bx <= hw * 0.72; bx += r * 0.36) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx, by - r * 0.24);
      ctx.stroke();
    }
  }

  // Inlaid turquoise ceramic mosaic shoulder frieze (ties kilns to aqueduct cisterns!)
  ctx.strokeStyle = k.hot ? '#54d4cb' : warming ? '#3c9694' : '#3c6a70';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.56, r * 0.76, r * 0.12, 0, 0.08, Math.PI - 0.08);
  ctx.stroke();

  // Riveted iron belly tension strap
  ctx.strokeStyle = '#33221c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.24, r * 0.9, r * 0.13, 0, 0.06, Math.PI - 0.06);
  ctx.stroke();

  // Terracotta flue collar + inner chimney glow
  ctx.fillStyle = k.hot ? '#ffebb0' : warming ? '#d47c3e' : '#241814';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.18, r * 0.34, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Vaulted stone-arch voussoir hearth doorway
  ctx.fillStyle = '#c4a984';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-15, 14);
  ctx.lineTo(-15, -3);
  ctx.arc(0, -3, 15, Math.PI, 0);
  ctx.lineTo(15, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const coalPulse = 0.85 + Math.sin(state.tick * 0.22 + k.id * 2) * 0.15;
  ctx.fillStyle = k.hot ? '#fff4cc' : warming ? '#e09142' : '#241612';
  ctx.beginPath();
  ctx.moveTo(-10.5, 14);
  ctx.lineTo(-10.5, -2);
  ctx.arc(0, -2, 10.5, Math.PI, 0);
  ctx.lineTo(10.5, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (warming) {
    // Glowing amber coals flickering behind iron grate
    ctx.fillStyle = `rgba(255, 224, 128, ${coalPulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(0, 9, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!k.hot) {
    ctx.strokeStyle = '#33221c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-4, 13);
    ctx.moveTo(4, -10);
    ctx.lineTo(4, 13);
    ctx.stroke();
  }

  // Cast-bronze bell hanging from iron yoke + miniature turquoise pennant when HOT!
  if (k.hot) {
    const swing = Math.sin(state.tick * 0.2) * 0.22;
    ctx.strokeStyle = '#332018';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-12, -r * 1.12);
    ctx.lineTo(-12, -r * 1.56);
    ctx.lineTo(12, -r * 1.56);
    ctx.lineTo(12, -r * 1.12);
    ctx.stroke();

    // Small festive turquoise pennant waving atop hot yoke
    const wave = Math.sin(state.tick * 0.18 + k.id) * 3;
    ctx.fillStyle = '#2fa89f';
    ctx.strokeStyle = '#183838';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(12, -r * 1.56);
    ctx.lineTo(29, -r * 1.62 + wave);
    ctx.lineTo(25, -r * 1.48 + wave * 0.8);
    ctx.lineTo(29, -r * 1.38 + wave * 0.6);
    ctx.lineTo(12, -r * 1.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(0, -r * 1.54);
    ctx.rotate(swing);
    ctx.fillStyle = '#d4943a';
    ctx.strokeStyle = '#fff6dc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 4, 7.2, Math.PI, 0);
    ctx.lineTo(9.2, 12);
    ctx.lineTo(-9.2, 12);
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
      ctx.roundRect(px - 5, -r - 40, 10, 10, 2);
      ctx.fill();
      ctx.stroke();
      px += 14;
    }
    if (state.economy.canAffordPiece) {
      ctx.fillStyle = '#c98838';
      ctx.strokeStyle = '#4e2e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, -r - 35, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(22, 16, 12, 0.94)';
    ctx.strokeStyle = '#5ee0d4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-30, 21, 60, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eafffc';
    ctx.font = 'bold 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RING · E', 0, 30.2);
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

  // Ground acoustic resonance ring
  ctx.strokeStyle = p.ready01 >= 1 ? 'rgba(130, 245, 232, 0.72)' : 'rgba(220, 204, 180, 0.24)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 8, r + 14, (r + 14) * 0.56, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.ready01);
  ctx.stroke();

  // Long morning-sun cast shadow
  ctx.fillStyle = 'rgba(22, 11, 7, 0.48)';
  ctx.beginPath();
  ctx.ellipse(10, 14, r * 1.22, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawOct = (rad: number, oy: number, sy: number = 0.62): void => {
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

  // Stepped two-tier carved octagonal limestone plinth
  ctx.fillStyle = '#8d745a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawOct(r * 1.18, 9, 0.62);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b99f7f';
  drawOct(r * 0.96, 4, 0.58);
  ctx.fill();
  ctx.stroke();

  // Tapered extruded octagonal obelisk resonator shaft!
  const shaftH = 34;
  const shGrad = ctx.createLinearGradient(-r * 0.72, 0, r * 0.72, 0);
  shGrad.addColorStop(0, '#ebe0ca');
  shGrad.addColorStop(0.5, '#bfa584');
  shGrad.addColorStop(1, '#755c44');
  ctx.fillStyle = shGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, 4);
  ctx.lineTo(-r * 0.56, -shaftH + 2);
  ctx.lineTo(r * 0.56, -shaftH + 2);
  ctx.lineTo(r * 0.72, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vertical inlaid turquoise glaze resonance channel
  ctx.fillStyle = p.ready01 >= 1 ? '#45cfc0' : '#46686e';
  ctx.fillRect(-3.2, -shaftH + 6, 6.4, shaftH - 6);
  ctx.strokeStyle = 'rgba(235, 255, 252, 0.45)';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(-3.2, -shaftH + 6, 6.4, shaftH - 6);

  // Forged bronze harmonic collar rings
  ctx.fillStyle = '#9e7a4f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-r * 0.66, -12, r * 1.32, 4.5);
  ctx.strokeRect(-r * 0.66, -12, r * 1.32, 4.5);
  ctx.fillRect(-r * 0.6, -shaftH + 4, r * 1.2, 4.2);
  ctx.strokeRect(-r * 0.6, -shaftH + 4, r * 1.2, 4.2);

  // Beveled top cornice cap
  const capGrad = ctx.createLinearGradient(-r, -shaftH - r * 0.4, r, -shaftH + r * 0.4);
  capGrad.addColorStop(0, p.pulse01 > 0.2 ? '#ffffff' : '#f4e8d2');
  capGrad.addColorStop(1, '#a08566');
  ctx.fillStyle = capGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawOct(r * 0.9, -shaftH, 0.56);
  ctx.fill();
  ctx.stroke();

  // Notched bronze crown prongs cradling hovering diamond-cut acoustic crystal!
  const floatY = -shaftH - 16 + (p.ready01 >= 1 ? Math.sin(p.pulse01 * 5) * 2 : 0);
  ctx.strokeStyle = '#6e4e2d';
  ctx.lineWidth = 2.2;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(dir * 8, -shaftH - 2);
    ctx.lineTo(dir * 12, floatY + 2);
    ctx.stroke();
  }

  if (p.ready01 >= 1) {
    const aura = ctx.createRadialGradient(0, floatY, 2, 0, floatY, 18);
    aura.addColorStop(0, 'rgba(130, 250, 238, 0.58)');
    aura.addColorStop(1, 'rgba(130, 250, 238, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, floatY, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = p.ready01 >= 1 ? '#52e3d4' : '#736559';
  ctx.strokeStyle = p.ready01 >= 1 ? '#eafffc' : INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, floatY - 12);
  ctx.lineTo(8.5, floatY);
  ctx.lineTo(0, floatY + 12);
  ctx.lineTo(-8.5, floatY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Crisp crystal inner specular facet
  ctx.fillStyle = p.ready01 >= 1 ? '#d8fffb' : '#9c8f83';
  ctx.beginPath();
  ctx.moveTo(0, floatY - 9);
  ctx.lineTo(4.2, floatY - 1);
  ctx.lineTo(0, floatY + 2);
  ctx.lineTo(-3.2, floatY - 2);
  ctx.closePath();
  ctx.fill();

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
