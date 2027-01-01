/**
 * Full-bleed procedural sunlit Mediterranean kiln-craft courtyard textures.
 * 100% original TypeScript Canvas 2D ($0, zero external or AI-generated assets).
 *
 * Design goals:
 * - Zero dead outer tan margins: aqueduct water canals, stone arch bridges, terracotta
 *   barrel-tile eaves, olive/cypress canopies, and amphorae bleed edge-to-edge.
 * - Warm sunlit golden-sienna terracotta flagstones (brighter & livelier than dark chocolate
 *   brown, yet comfortably recessed so bright ceramic beasts & crimson hazards POP cleanly).
 * - Invented kiln-craft architecture: no Greek columns, no "kintsugi", zero molten gold in terrain.
 */

export interface BakedCourtyard {
  canvas: HTMLCanvasElement;
  halfW: number;
  halfH: number;
  padX: number;
  padTop: number;
  padBottom: number;
}

function detHash(seed: number): number {
  let x = (seed | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixRgb(
  r: number,
  g: number,
  b: number,
  dr: number,
  dg: number,
  db: number,
): string {
  return `rgb(${clampByte(r + dr)}, ${clampByte(g + dg)}, ${clampByte(b + db)})`;
}

function drawOliveTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft sunlit canopy shadow cast south-east across limestone terrace
  ctx.fillStyle = 'rgba(38, 28, 16, 0.28)';
  ctx.beginPath();
  ctx.ellipse(9, 10, radius * 1.15, radius * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  const clusters = 7;
  for (let i = 0; i < clusters; i += 1) {
    const a = (i / clusters) * Math.PI * 2 + detHash(seed + i * 19) * 0.5;
    const dist = i === 0 ? 0 : radius * (0.34 + detHash(seed + i * 29) * 0.22);
    const lx = Math.cos(a) * dist;
    const ly = Math.sin(a) * dist * 0.88;
    const lr = radius * (i === 0 ? 0.58 : 0.44 + detHash(seed + i * 43) * 0.14);

    // Underside dark leaf shadow
    ctx.fillStyle = '#334d2c';
    ctx.beginPath();
    ctx.arc(lx + 2, ly + 2.5, lr, 0, Math.PI * 2);
    ctx.fill();

    // Sunlit olive-sage foliage dome
    const g = ctx.createRadialGradient(lx - lr * 0.35, ly - lr * 0.38, lr * 0.1, lx, ly, lr);
    g.addColorStop(0, '#a6bf82');
    g.addColorStop(0.55, '#698a52');
    g.addColorStop(1, '#3d5932');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, lr * 0.94, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#263820';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  // Individual upper sunlit olive-leaf dabs
  for (let i = 0; i < 10; i += 1) {
    const a = detHash(seed + i * 71) * Math.PI * 2;
    const d = detHash(seed + i * 83) * radius * 0.62;
    ctx.save();
    ctx.translate(Math.cos(a) * d - radius * 0.18, Math.sin(a) * d - radius * 0.18);
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#c4d69c' : '#8cab6e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawTerracottaRoofBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  vertical: boolean,
): void {
  ctx.save();
  const baseGrad = ctx.createLinearGradient(x, y, vertical ? x + w : x, vertical ? y : y + h);
  baseGrad.addColorStop(0, '#d27c50');
  baseGrad.addColorStop(0.55, '#a85332');
  baseGrad.addColorStop(1, '#6f321d');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = '#331a10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.stroke();

  // Barrel-tile ridge ribs
  const spacing = 14;
  if (vertical) {
    for (let ry = y + 6; ry < y + h - 4; ry += spacing) {
      ctx.fillStyle = 'rgba(255, 214, 174, 0.22)';
      ctx.fillRect(x + 2, ry, w - 4, 4);
      ctx.fillStyle = 'rgba(42, 16, 8, 0.28)';
      ctx.fillRect(x + 2, ry + 7, w - 4, 3.2);
    }
  } else {
    for (let rx = x + 6; rx < x + w - 4; rx += spacing) {
      ctx.fillStyle = 'rgba(255, 214, 174, 0.22)';
      ctx.fillRect(rx, y + 2, 4, h - 4);
      ctx.fillStyle = 'rgba(42, 16, 8, 0.28)';
      ctx.fillRect(rx + 7, y + 2, 3.2, h - 4);
    }
  }
  // Sunlit cream edge fascia
  ctx.strokeStyle = 'rgba(255, 240, 214, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(vertical ? x + 2 : x + w - 2, vertical ? y + h - 2 : y + 2);
  ctx.stroke();
  ctx.restore();
}

function drawAmphoraCluster(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const pots = [
    { ox: -7, oy: 2, r: 7.5, c: '#c87246' },
    { ox: 6, oy: -4, r: 6.2, c: '#b05b34' },
    { ox: 5, oy: 7, r: 5.5, c: '#2f7a88' }, // subtle turquoise glazed jar accent!
  ];
  for (const p of pots) {
    ctx.fillStyle = 'rgba(30, 16, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x + p.ox + 2.5, y + p.oy + 3.5, p.r, p.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(x + p.ox - 2, y + p.oy - 2, 1, x + p.ox, y + p.oy, p.r);
    g.addColorStop(0, '#f0d8be');
    g.addColorStop(0.28, p.c);
    g.addColorStop(1, '#3b2116');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#24130b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x + p.ox, y + p.oy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Open dark rim mouth
    ctx.fillStyle = '#2b1812';
    ctx.beginPath();
    ctx.arc(x + p.ox, y + p.oy - 1, p.r * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAqueductWaterFrame(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  wall: number,
): void {
  const canalW = 44;
  const ix = halfW + wall + 4;
  const iy = halfH + wall + 4;

  // Outer carved sandstone basin frame
  ctx.fillStyle = '#d8c29e';
  ctx.strokeStyle = '#3c2517';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-ix - canalW - 10, -iy - canalW - 10, (ix + canalW + 10) * 2, (iy + canalW + 10) * 2, 18);
  ctx.fill();
  ctx.stroke();

  // Deep sunlit Mediterranean turquoise aqueduct moat surrounding the entire arena parapet!
  const waterGrad = ctx.createLinearGradient(-ix - canalW, -iy - canalW, ix + canalW, iy + canalW);
  waterGrad.addColorStop(0, '#4bc0bb');
  waterGrad.addColorStop(0.42, '#2a8f96');
  waterGrad.addColorStop(0.85, '#1e6e7a');
  waterGrad.addColorStop(1, '#185461');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.roundRect(-ix - canalW, -iy - canalW, (ix + canalW) * 2, (iy + canalW) * 2, 12);
  ctx.fill();

  // Subtle submerged cobalt ceramic tile grid along canal floor
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-ix - canalW, -iy - canalW, (ix + canalW) * 2, (iy + canalW) * 2, 12);
  ctx.clip();
  ctx.strokeStyle = 'rgba(20, 62, 74, 0.24)';
  ctx.lineWidth = 1.2;
  for (let gx = -ix - canalW; gx <= ix + canalW; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, -iy - canalW);
    ctx.lineTo(gx, iy + canalW);
    ctx.stroke();
  }
  for (let gy = -iy - canalW; gy <= iy + canalW; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(-ix - canalW, gy);
    ctx.lineTo(ix + canalW, gy);
    ctx.stroke();
  }
  // Crisp sunlit inner water edge highlight
  ctx.strokeStyle = 'rgba(218, 255, 252, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-ix - canalW + 4, -iy - canalW + 4, (ix + canalW) * 2 - 8, (iy + canalW) * 2 - 8);
  ctx.restore();

  // Four arched stone access bridges (west, east, south, north flanking gatehouse) spanning water
  const bridges = [
    { x: -ix - canalW - 2, y: -38, w: canalW + 8, h: 76, horiz: true },
    { x: ix - 6, y: -38, w: canalW + 8, h: 76, horiz: true },
    { x: -48, y: iy - 6, w: 96, h: canalW + 8, horiz: false },
    { x: -94, y: -iy - canalW - 2, w: 188, h: canalW + 10, horiz: false },
  ];
  for (const br of bridges) {
    ctx.fillStyle = 'rgba(18, 52, 60, 0.36)';
    ctx.fillRect(br.x + 5, br.y + 6, br.w, br.h);

    const bGrad = ctx.createLinearGradient(br.x, br.y, br.x + br.w, br.y + br.h);
    bGrad.addColorStop(0, '#e8d7b9');
    bGrad.addColorStop(0.55, '#cbb08a');
    bGrad.addColorStop(1, '#987a59');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = '#382215';
    ctx.lineWidth = 2;
    ctx.fillRect(br.x, br.y, br.w, br.h);
    ctx.strokeRect(br.x, br.y, br.w, br.h);

    // Coping rails
    ctx.strokeStyle = '#fff3d9';
    ctx.lineWidth = 2.4;
    if (br.horiz) {
      ctx.beginPath();
      ctx.moveTo(br.x, br.y + 4);
      ctx.lineTo(br.x + br.w, br.y + 4);
      ctx.moveTo(br.x, br.y + br.h - 4);
      ctx.lineTo(br.x + br.w, br.y + br.h - 4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(br.x + 4, br.y);
      ctx.lineTo(br.x + 4, br.y + br.h);
      ctx.moveTo(br.x + br.w - 4, br.y);
      ctx.lineTo(br.x + br.w - 4, br.y + br.h);
      ctx.stroke();
    }
  }
}

function drawCornerCisternPlanter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.fillStyle = 'rgba(32, 18, 10, 0.38)';
  ctx.beginPath();
  ctx.roundRect(-22 + 5, -22 + 6, 44, 44, 10);
  ctx.fill();

  const outerGrad = ctx.createLinearGradient(-24, -24, 24, 24);
  outerGrad.addColorStop(0, '#dfc7a3');
  outerGrad.addColorStop(0.5, '#b2916c');
  outerGrad.addColorStop(1, '#795b3f');
  ctx.fillStyle = outerGrad;
  ctx.strokeStyle = '#2d1a10';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-24, -24, 48, 48, 10);
  ctx.fill();
  ctx.stroke();

  // Cobalt ceramic mosaic inlay rim tiles
  ctx.strokeStyle = '#225994';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.roundRect(-19, -19, 38, 38, 7);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#3c9fa3';
  ctx.beginPath();
  ctx.roundRect(-13, -13, 26, 26, 6);
  ctx.fill();

  drawOliveTree(ctx, 0, -1, 14, seed);
  ctx.restore();
}

function drawNorthernGatehouse(
  ctx: CanvasRenderingContext2D,
  halfH: number,
  wall: number,
): void {
  const gx = 0;
  const gy = -halfH - wall - 14;
  ctx.save();
  ctx.translate(gx, gy);

  // Monumental flanking kiln-brick buttress towers with terracotta roofs
  for (const dir of [-1, 1] as const) {
    const px = dir * 104;
    ctx.fillStyle = 'rgba(28, 14, 8, 0.34)';
    ctx.beginPath();
    ctx.roundRect(px - 24 + 5, -24 + 7, 48, 56, 7);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(px - 24, -22, px + 24, 30);
    pGrad.addColorStop(0, '#e3ceb0');
    pGrad.addColorStop(0.6, '#b0916e');
    pGrad.addColorStop(1, '#785a40');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#2a1810';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px - 24, -24, 48, 56, 6);
    ctx.fill();
    ctx.stroke();

    // Terracotta cap eave
    drawTerracottaRoofBand(ctx, px - 26, -30, 52, 16, false);

    // Arched kiln vent slot with subtle ember glow
    const vg = ctx.createRadialGradient(px, 12, 1, px, 12, 12);
    vg.addColorStop(0, '#ff8e52');
    vg.addColorStop(0.55, '#6b2214');
    vg.addColorStop(1, '#20100c');
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.roundRect(px - 8, 4, 16, 16, 5);
    ctx.fill();
  }

  // Stepped sandstone archway framing Boss chamber entrance
  ctx.fillStyle = '#2a1a15';
  ctx.strokeStyle = '#e5d1b2';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-84, -12, 168, 44, 10);
  ctx.fill();
  ctx.stroke();

  // Warm furnace hearth recess behind iron portcullis
  const hearth = ctx.createRadialGradient(0, 14, 8, 0, 14, 78);
  hearth.addColorStop(0, 'rgba(205, 68, 32, 0.68)');
  hearth.addColorStop(0.6, 'rgba(92, 24, 16, 0.85)');
  hearth.addColorStop(1, 'rgba(20, 11, 9, 0.96)');
  ctx.fillStyle = hearth;
  ctx.beginPath();
  ctx.roundRect(-78, -6, 156, 34, 7);
  ctx.fill();

  // Heavy wrought-iron portcullis bars
  ctx.strokeStyle = '#47332a';
  ctx.lineWidth = 3.8;
  for (let bx = -62; bx <= 62; bx += 20.6) {
    ctx.beginPath();
    ctx.moveTo(bx, -6);
    ctx.lineTo(bx, 28);
    ctx.stroke();
  }
  ctx.strokeStyle = '#6f513e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-78, 12);
  ctx.lineTo(78, 12);
  ctx.stroke();

  // Carved keystone crest
  ctx.fillStyle = '#dec6a3';
  ctx.strokeStyle = '#2c1910';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-20, -16);
  ctx.lineTo(20, -16);
  ctx.lineTo(13, -1);
  ctx.lineTo(-13, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function bakeArenaCourtyard(halfW: number, halfH: number): BakedCourtyard {
  // Generous full-bleed architectural margins blending seamlessly into world-aligned sandstone apron on 16:10, 16:9 & ultrawide!
  const padX = 340;
  const padTop = 190;
  const padBottom = 165;
  const worldW = halfW * 2 + padX * 2;
  const worldH = halfH * 2 + padTop + padBottom;
  const scale = 1.0;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(worldW * scale);
  canvas.height = Math.round(worldH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, halfW, halfH, padX, padTop, padBottom };
  }

  ctx.scale(scale, scale);
  ctx.translate(halfW + padX, halfH + padTop);

  // 1. Seamless outer sunlit sandstone terrace base (transparent edges let world-aligned apron blend invisibly!)
  const wall = 28;

  // 2. Turquoise Aqueduct Water Canal surrounding the entire raised arena courtyard!
  drawAqueductWaterFrame(ctx, halfW, halfH, wall);

  // 3. Soft grounded shadow cast by raised arena parapet across the water rim
  ctx.fillStyle = 'rgba(18, 46, 52, 0.42)';
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall + 12,
    -halfH - wall + 14,
    (halfW + wall) * 2,
    (halfH + wall) * 2,
    18,
  );
  ctx.fill();

  // 4. Stepped carved limestone parapet + vertical north front facade (2.5D depth!)
  const wallGrad = ctx.createLinearGradient(
    -halfW - wall,
    -halfH - wall,
    halfW + wall,
    halfH + wall,
  );
  wallGrad.addColorStop(0, '#eee0c4');
  wallGrad.addColorStop(0.5, '#c9ab84');
  wallGrad.addColorStop(1, '#8d6c4d');
  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = '#331e12';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall,
    -halfH - wall,
    (halfW + wall) * 2,
    (halfH + wall) * 2,
    16,
  );
  ctx.fill();
  ctx.stroke();

  // Parapet stone block masonry seams
  ctx.strokeStyle = 'rgba(58, 34, 18, 0.36)';
  ctx.lineWidth = 1.6;
  for (let x = -halfW + 16; x < halfW; x += 66) {
    ctx.beginPath();
    ctx.moveTo(x, -halfH - wall);
    ctx.lineTo(x, -halfH);
    ctx.moveTo(x + 28, halfH);
    ctx.lineTo(x + 28, halfH + wall);
    ctx.stroke();
  }
  for (let y = -halfH + 14; y < halfH; y += 60) {
    ctx.beginPath();
    ctx.moveTo(-halfW - wall, y);
    ctx.lineTo(-halfW, y);
    ctx.moveTo(halfW, y + 18);
    ctx.lineTo(halfW + wall, y + 18);
    ctx.stroke();
  }

  // Sunlit cream rim ridge along top/left parapet crown
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-halfW - wall + 3, -halfH - wall + 3, (halfW + wall) * 2 - 6, (halfH + wall) * 2 - 6, 14);
  ctx.stroke();

  // Warm recessed terracotta coping collar framing combat floor
  ctx.strokeStyle = '#9c5234';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(-halfW - 5, -halfH - 5, (halfW + 5) * 2, (halfH + 5) * 2, 11);
  ctx.stroke();

  // 5. Recessed Combat Floor — Sunlit Golden-Sienna Terracotta Flagstones!
  // Brighter & warmer than muddy chocolate brown, yet recessed enough so ivory Hero,
  // jewel-glazed beasts, and crisp crimson danger rings command instant priority.
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 9);
  ctx.clip();

  ctx.fillStyle = '#6f3f2a'; // Warm sunlit clay mortar base
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  const tileW = 74;
  const tileH = 62;
  const rows = Math.ceil((halfH * 2) / tileH) + 1;
  const cols = Math.ceil((halfW * 2) / tileW) + 2;

  for (let r = 0; r < rows; r += 1) {
    const stagger = r % 2 === 1 ? -tileW * 0.5 : 0;
    const ty = -halfH + r * tileH;
    for (let c = 0; c < cols; c += 1) {
      const tx = -halfW + stagger + c * tileW;
      const h1 = detHash(r * 193 + c * 97 + 11);
      const h2 = detHash(r * 313 + c * 61 + 29);
      const h3 = detHash(r * 457 + c * 131 + 5);

      const nx = (tx + tileW * 0.5) / halfW;
      const ny = (ty + tileH * 0.5) / halfH;
      const sunBias = -(nx * 0.42 + ny * 0.58) * 18;
      const jitter = (h1 - 0.5) * 14;
      // Subtle occasional weathered sandstone flagstone accent (warm cream-ochre stone!)
      const isSandTile = h3 > 0.87 && Math.abs(nx) > 0.2;
      const baseR = isSandTile ? 166 : 150;
      const baseG = isSandTile ? 114 : 92;
      const baseB = isSandTile ? 80 : 62;

      const dr = sunBias + jitter + (h2 - 0.5) * 6;
      const dg = sunBias * 0.7 + jitter * 0.65;
      const db = sunBias * 0.48 + jitter * 0.45;

      const inset = 1.1;
      const fx = tx + inset;
      const fy = ty + inset;
      const rw = tileW - inset * 2;
      const rh = tileH - inset * 2;

      const tileGrad = ctx.createLinearGradient(fx, fy, fx + rw, fy + rh);
      tileGrad.addColorStop(0, mixRgb(baseR, baseG, baseB, dr + 7, dg + 5, db + 4));
      tileGrad.addColorStop(1, mixRgb(baseR, baseG, baseB, dr - 7, dg - 5, db - 4));
      ctx.fillStyle = tileGrad;
      ctx.beginPath();
      ctx.roundRect(fx, fy, rw, rh, 3);
      ctx.fill();

      // Sunlit hand-laid clay top-left bevel glint
      ctx.strokeStyle = 'rgba(255, 232, 198, 0.14)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(fx + 2, fy + rh - 2.5);
      ctx.lineTo(fx + 2, fy + 1.5);
      ctx.lineTo(fx + rw - 2.5, fy + 1.5);
      ctx.stroke();

      // Low-contrast clay texture speckles
      for (let s = 0; s < 3; s += 1) {
        const sx = detHash(r * 991 + c * 151 + s * 37);
        const sy = detHash(r * 641 + c * 281 + s * 53);
        ctx.fillStyle = s === 0 ? 'rgba(255, 228, 190, 0.09)' : 'rgba(56, 26, 14, 0.12)';
        ctx.beginPath();
        ctx.arc(fx + 6 + sx * (rw - 12), fy + 6 + sy * (rh - 12), 1.1 + (s % 2) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      if (detHash(r * 733 + c * 211 + 7) > 0.89) {
        ctx.strokeStyle = 'rgba(52, 24, 14, 0.24)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        const cx0 = fx + rw * (0.2 + h1 * 0.55);
        ctx.moveTo(cx0, fy + 2);
        ctx.lineTo(cx0 + (h2 - 0.5) * 16, fy + rh * 0.48);
        ctx.lineTo(cx0 + (h1 - 0.5) * 20, fy + rh * 0.82);
        ctx.stroke();
      }
    }
  }

  // 6. Sunlit Mediterranean Citadel Interior Architecture (flush inlays — zero collision clutter!)
  ctx.save();

  // 6a. Inner Sanctuary Cream-Sandstone Border & Turquoise Mosaic Channel framing central combat court
  const innerW = 470;
  const innerH = 290;
  ctx.fillStyle = 'rgba(232, 206, 162, 0.16)';
  ctx.beginPath();
  ctx.roundRect(-innerW, -innerH, innerW * 2, innerH * 2, 28);
  ctx.fill();

  // Double inlaid stone curb framing the inner sanctuary
  ctx.strokeStyle = 'rgba(244, 224, 186, 0.42)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-innerW, -innerH, innerW * 2, innerH * 2, 28);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(54, 30, 18, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-innerW - 7, -innerH - 7, (innerW + 7) * 2, (innerH + 7) * 2, 32);
  ctx.stroke();

  // Recessed turquoise-glazed mosaic rill bordering the inner sanctuary (brings v0.2's teal-vs-terracotta pop right into center frame!)
  ctx.strokeStyle = 'rgba(34, 134, 142, 0.56)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(-innerW + 14, -innerH + 14, (innerW - 14) * 2, (innerH - 14) * 2, 22);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(130, 214, 212, 0.38)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 18]);
  ctx.beginPath();
  ctx.roundRect(-innerW + 14, -innerH + 14, (innerW - 14) * 2, (innerH - 14) * 2, 22);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(246, 228, 194, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-innerW + 22, -innerH + 22, (innerW - 22) * 2, (innerH - 22) * 2, 18);
  ctx.stroke();

  // 6b. Cardinal & Diagonal Sunlit Sandstone Cross-Promenades + Turquoise Water Rills linking center, 4 Pillars, 4 Kilns & Gatehouse
  const drawRillSegment = (x0: number, y0: number, x1: number, y1: number, width: number): void => {
    ctx.lineCap = 'round';
    // Stone curb bed
    ctx.strokeStyle = 'rgba(232, 206, 162, 0.32)';
    ctx.lineWidth = width + 16;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Recessed edge shadow
    ctx.strokeStyle = 'rgba(42, 22, 12, 0.34)';
    ctx.lineWidth = width + 4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Turquoise ceramic water channel
    ctx.strokeStyle = 'rgba(38, 146, 152, 0.62)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Sunlit ripple crest
    ctx.strokeStyle = 'rgba(156, 232, 226, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([12, 14]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
  };

  // Wide sandstone promenades to North Gatehouse, South/East/West walls
  drawRillSegment(0, -halfH + 26, 0, -138, 12);
  drawRillSegment(0, 138, 0, halfH - 18, 12);
  drawRillSegment(-halfW + 18, 0, -138, 0, 12);
  drawRillSegment(138, 0, halfW - 18, 0, 12);

  // Diagonal cream stone causeways linking central plaza -> 4 Pillars -> 4 Kiln terraces
  ctx.strokeStyle = 'rgba(232, 206, 164, 0.24)';
  ctx.lineWidth = 30;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.moveTo(sx * 92, sy * 92);
    ctx.lineTo(sx * 240, sy * 150);
    ctx.lineTo(sx * 520, sy * 310);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(54, 28, 16, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.moveTo(sx * 92, sy * 92);
    ctx.lineTo(sx * 240, sy * 150);
    ctx.lineTo(sx * 520, sy * 310);
  }
  ctx.stroke();
  ctx.lineCap = 'butt';

  // 6c. Central Sunburst Limestone & Turquoise Compass Medallion
  ctx.fillStyle = 'rgba(240, 214, 170, 0.22)';
  ctx.beginPath();
  ctx.arc(0, 0, 132, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(40, 140, 148, 0.56)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 228, 192, 0.48)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 133, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Inlaid cream mosaic star inside compass rim
  ctx.fillStyle = 'rgba(244, 224, 186, 0.14)';
  ctx.strokeStyle = 'rgba(248, 228, 194, 0.34)';
  ctx.lineWidth = 2.2;
  for (const rot of [0, Math.PI / 4]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.fillRect(-74, -74, 148, 148);
    ctx.strokeRect(-74, -74, 148, 148);
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(40, 140, 148, 0.32)';
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 232, 198, 0.46)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 6d. Quadrant Landmarks: Recessed Turquoise Basin Rings around the 4 Kilns & 4 Pillar Plinths
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    // Pillar mosaic collar
    const px = sx * 240;
    const py = sy * 150;
    ctx.fillStyle = 'rgba(240, 214, 170, 0.22)';
    ctx.beginPath();
    ctx.arc(px, py, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 140, 148, 0.44)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px, py, 48, 0, Math.PI * 2);
    ctx.stroke();

    // Kiln court terrace apron (makes reaching each quadrant feel like entering a real hearth plaza!)
    const kx = sx * 520;
    const ky = sy * 310;
    ctx.fillStyle = 'rgba(232, 200, 152, 0.22)';
    ctx.beginPath();
    ctx.arc(kx, ky, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(246, 226, 190, 0.42)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(kx, ky, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 138, 146, 0.48)';
    ctx.lineWidth = 7;
    ctx.setLineDash([14, 12]);
    ctx.beginPath();
    ctx.arc(kx, ky, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(186, 112, 62, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(kx, ky, 60, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 6e. Flush corner glazed ceramic reflecting diamonds in outer quadrants (guides spatial orientation!)
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const cx0 = sx * 830;
    const cy0 = sy * 515;
    ctx.save();
    ctx.translate(cx0, cy0);
    ctx.fillStyle = 'rgba(238, 214, 174, 0.24)';
    ctx.strokeStyle = 'rgba(54, 28, 16, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-86, -64, 172, 128, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(38, 142, 148, 0.52)';
    ctx.strokeStyle = 'rgba(244, 226, 192, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-72, -50, 144, 100, 10);
    ctx.fill();
    ctx.stroke();
    // Subtle corner lotus tile diamond
    ctx.fillStyle = 'rgba(244, 224, 186, 0.26)';
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(36, 0);
    ctx.lineTo(0, 28);
    ctx.lineTo(-36, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // 7. 2.5D Vertical North Inner Wall Face (gives unmistakable sunken courtyard depth!)
  const northWallH = 22;
  const nwGrad = ctx.createLinearGradient(0, -halfH, 0, -halfH + northWallH);
  nwGrad.addColorStop(0, '#806246');
  nwGrad.addColorStop(0.5, '#684c35');
  nwGrad.addColorStop(1, '#4a3222');
  ctx.fillStyle = nwGrad;
  ctx.fillRect(-halfW, -halfH, halfW * 2, northWallH);
  ctx.strokeStyle = 'rgba(32, 16, 10, 0.45)';
  ctx.lineWidth = 1.4;
  for (let x = -halfW + 16; x < halfW; x += 66) {
    ctx.beginPath();
    ctx.moveTo(x, -halfH);
    ctx.lineTo(x, -halfH + northWallH);
    ctx.stroke();
  }

  // Diagonal sunlight rays & ambient occlusion shadows hugging top & left walls
  const topAO = ctx.createLinearGradient(0, -halfH + northWallH, 0, -halfH + northWallH + 34);
  topAO.addColorStop(0, 'rgba(34, 15, 8, 0.36)');
  topAO.addColorStop(1, 'rgba(34, 15, 8, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(-halfW, -halfH + northWallH, halfW * 2, 34);

  const leftAO = ctx.createLinearGradient(-halfW, 0, -halfW + 30, 0);
  leftAO.addColorStop(0, 'rgba(34, 15, 8, 0.3)');
  leftAO.addColorStop(1, 'rgba(34, 15, 8, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(-halfW, -halfH, 30, halfH * 2);

  // Soft morning sunlit warmth from upper-left (no harsh glass-pane diagonal stripes!)
  const sunWash = ctx.createRadialGradient(
    -halfW * 0.56,
    -halfH * 0.66,
    30,
    -halfW * 0.2,
    -halfH * 0.15,
    halfW * 1.48,
  );
  sunWash.addColorStop(0, 'rgba(255, 244, 206, 0.22)');
  sunWash.addColorStop(0.55, 'rgba(255, 232, 182, 0.06)');
  sunWash.addColorStop(1, 'rgba(255, 232, 182, 0)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  ctx.restore();

  // Dark crisp stone floor lip around combat arena
  ctx.strokeStyle = '#2d1810';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 9);
  ctx.stroke();

  // 7b. Subtle inlaid kiln-tile mosaic corner diamonds (low-contrast, zero visual clutter)
  ctx.save();
  const cOffX = halfW - 64;
  const cOffY = halfH - 52;
  for (const [mx, my] of [
    [-cOffX, -cOffY], [cOffX, -cOffY], [-cOffX, cOffY], [cOffX, cOffY],
  ] as const) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = 'rgba(220, 200, 168, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(42, 130, 138, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(20, 0);
    ctx.lineTo(0, 20);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 226, 194, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 8. Monumental Northern Boss Gatehouse
  drawNorthernGatehouse(ctx, halfH, wall);

  // 9. Corner Cistern Planters + Lush Outer Olive Trees & Terracotta Amphorae!
  drawCornerCisternPlanter(ctx, -halfW - 14, -halfH - 14, 101);
  drawCornerCisternPlanter(ctx, halfW + 14, -halfH - 14, 202);
  drawCornerCisternPlanter(ctx, -halfW - 14, halfH + 14, 303);
  drawCornerCisternPlanter(ctx, halfW + 14, halfH + 14, 404);

  // Perimeter sunlit olive canopies framing edges past aqueduct canals
  drawOliveTree(ctx, -halfW - 126, -halfH - 46, 36, 501);
  drawOliveTree(ctx, halfW + 126, -halfH - 46, 36, 502);
  drawOliveTree(ctx, -halfW - 134, halfH + 26, 38, 503);
  drawOliveTree(ctx, halfW + 134, halfH + 26, 38, 504);
  drawOliveTree(ctx, -halfW - 128, -96, 26, 505);
  drawOliveTree(ctx, halfW + 128, 102, 26, 506);

  // Outer flank olive canopies framing widescreen 16:9 terrace gracefully
  drawOliveTree(ctx, -halfW - 228, -148, 34, 507);
  drawOliveTree(ctx, halfW + 228, -148, 34, 508);
  drawOliveTree(ctx, -halfW - 236, 152, 36, 509);
  drawOliveTree(ctx, halfW + 236, 152, 36, 510);

  // Ceramic amphora clusters tucked gracefully beside terrace flanks (clear of top HUD)
  drawAmphoraCluster(ctx, -halfW - 118, 84);
  drawAmphoraCluster(ctx, halfW + 116, -98);
  drawAmphoraCluster(ctx, -halfW - 122, -162);
  drawAmphoraCluster(ctx, halfW + 120, 172);

  return { canvas, halfW, halfH, padX, padTop, padBottom };
}

export function drawOuterLimestoneBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  centerX = w * 0.5,
  centerY = h * 0.555,
  scale = 1,
): void {
  // Seamless sunlit Mediterranean sandstone terrace apron spanning the full viewport (zero brown side shutters!)
  const outerGrad = ctx.createLinearGradient(0, 0, w, h);
  outerGrad.addColorStop(0, '#eddcb8');
  outerGrad.addColorStop(0.52, '#d5ba92');
  outerGrad.addColorStop(1, '#b59268');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);

  // World-aligned sunlit ashlar limestone courtyard paving across entire screen
  const tileW = 84 * scale;
  const tileH = 54 * scale;
  if (tileW >= 12 && tileH >= 12) {
    ctx.save();
    const minRow = Math.floor(-centerY / tileH) - 1;
    const maxRow = Math.ceil((h - centerY) / tileH) + 1;
    const minCol = Math.floor(-centerX / tileW) - 2;
    const maxCol = Math.ceil((w - centerX) / tileW) + 2;

    // Subtle stone tone variation across outer courtyard apron
    for (let r = minRow; r <= maxRow; r += 1) {
      const sy = centerY + r * tileH;
      const offX = ((r & 1) !== 0 ? 0.5 : 0) * tileW;
      for (let c = minCol; c <= maxCol; c += 1) {
        const sx = centerX + c * tileW + offX;
        const tone = detHash(r * 193 + c * 97 + 41);
        if (tone > 0.72) {
          ctx.fillStyle = 'rgba(255, 246, 224, 0.14)';
          ctx.fillRect(sx + 1, sy + 1, tileW - 2, tileH - 2);
        } else if (tone < 0.24) {
          ctx.fillStyle = 'rgba(116, 82, 50, 0.09)';
          ctx.fillRect(sx + 1, sy + 1, tileW - 2, tileH - 2);
        }
      }
    }

    ctx.strokeStyle = 'rgba(110, 78, 48, 0.22)';
    ctx.lineWidth = Math.max(1, 1.35 * scale);
    ctx.beginPath();
    for (let r = minRow; r <= maxRow; r += 1) {
      const sy = centerY + r * tileH;
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      const offX = ((r & 1) !== 0 ? 0.5 : 0) * tileW;
      for (let c = minCol; c <= maxCol; c += 1) {
        const sx = centerX + c * tileW + offX;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + tileH);
      }
    }
    ctx.stroke();

    // Soft warm morning sun radiance from top-left tying courtyard & apron together
    const sun = ctx.createRadialGradient(w * 0.16, h * 0.1, 20, w * 0.3, h * 0.25, Math.max(w, h) * 0.9);
    sun.addColorStop(0, 'rgba(255, 248, 222, 0.22)');
    sun.addColorStop(0.55, 'rgba(255, 238, 198, 0.05)');
    sun.addColorStop(1, 'rgba(66, 36, 18, 0.14)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

export function drawAnimatedCanalShimmer(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  tick: number,
): void {
  const wall = 28;
  const canalMid = 26;
  const ix = halfW + wall + 4 + canalMid;
  const iy = halfH + wall + 4 + canalMid;
  const sideCount = Math.max(6, Math.round((halfH * 2) / 140));
  const horizCount = Math.max(7, Math.round((halfW * 2) / 160));
  const sideStep = (halfH * 2 - 108) / sideCount;
  const horizStep = (halfW * 2 - 92) / horizCount;
  ctx.save();
  ctx.lineCap = 'round';
  // Left & right lengthwise flowing curved ripples
  for (let i = 0; i < sideCount; i += 1) {
    const sy = -halfH + 54 + ((i * sideStep + tick * 0.42) % (halfH * 2 - 108));
    if (Math.abs(sy) < 58) continue;
    const wave = Math.sin(tick * 0.05 + i * 1.3) * 4;
    ctx.strokeStyle = 'rgba(220, 255, 252, 0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-ix + wave * 0.6 - 5, sy - 12);
    ctx.quadraticCurveTo(-ix + wave * 0.6 + 4, sy, -ix + wave * 0.6 - 5, sy + 12);
    ctx.moveTo(ix - wave * 0.6 + 5, sy - 12);
    ctx.quadraticCurveTo(ix - wave * 0.6 - 4, sy, ix - wave * 0.6 + 5, sy + 12);
    ctx.stroke();
  }
  // Top & bottom lengthwise gentle caustic arcs
  for (let i = 0; i < horizCount; i += 1) {
    const sx = -halfW + 46 + ((i * horizStep + tick * 0.48) % (halfW * 2 - 92));
    const wave = Math.sin(tick * 0.045 + i * 1.7) * 3.5;
    ctx.strokeStyle = 'rgba(220, 255, 252, 0.24)';
    ctx.lineWidth = 1.5;
    if (Math.abs(sx) > 122) {
      ctx.beginPath();
      ctx.moveTo(sx - 16, -iy + wave * 0.5);
      ctx.quadraticCurveTo(sx, -iy + wave * 0.5 - 4, sx + 16, -iy + wave * 0.5);
      ctx.stroke();
    }
    if (Math.abs(sx) > 74) {
      ctx.beginPath();
      ctx.moveTo(sx - 16, iy - wave * 0.5);
      ctx.quadraticCurveTo(sx, iy - wave * 0.5 + 4, sx + 16, iy - wave * 0.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawSunlitDustMotes(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  tick: number,
): void {
  const moteCount = Math.min(28, Math.max(14, Math.round((halfW * halfH) / 42000)));
  const petalCount = Math.min(14, Math.max(7, Math.round((halfW * halfH) / 85000)));
  ctx.save();
  for (let i = 0; i < moteCount; i += 1) {
    const seedX = detHash(i * 197 + 5) * 2 - 1;
    const seedY = detHash(i * 317 + 19) * 2 - 1;
    const speed = 0.008 + detHash(i * 421 + 3) * 0.009;
    const phase = i * 1.37;
    const x = ((seedX * halfW + tick * (0.28 + (i % 3) * 0.08)) % (halfW * 2) + halfW * 2) % (halfW * 2) - halfW;
    const y = seedY * halfH * 0.88 + Math.sin(tick * speed + phase) * 14;
    const alpha = 0.14 + 0.09 * Math.sin(tick * 0.025 + phase);
    const r = 1.6 + (i % 3) * 0.8;
    ctx.fillStyle = `rgba(255, 246, 214, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gentle drifting olive petals crossing outer sunlit breezes
  for (let i = 0; i < petalCount; i += 1) {
    const base = detHash(i * 521 + 11) * 2 - 1;
    const x = ((base * (halfW + 80) + tick * (0.45 + (i % 2) * 0.22)) % (halfW * 2 + 160) + (halfW * 2 + 160)) % (halfW * 2 + 160) - halfW - 80;
    const y = -halfH + 40 + detHash(i * 613 + 7) * (halfH * 1.75) + Math.sin(tick * 0.02 + i * 2.1) * 18;
    const rot = tick * 0.03 + i * 1.4;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(166, 198, 122, 0.56)' : 'rgba(222, 166, 118, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
