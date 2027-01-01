/**
 * Procedural offscreen sunlit Mediterranean kiln-craft courtyard textures.
 * 100% original TypeScript Canvas 2D ($0, zero external or AI-generated assets).
 * All texture variation uses deterministic integer hashing so every frame is reproducible.
 */

export interface CourtyardCacheKey {
  halfW: number;
  halfH: number;
}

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

function drawOliveCluster(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  seed: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft basin leaf shadow
  ctx.fillStyle = 'rgba(22, 34, 20, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 12, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + detHash(seed + i * 17) * 0.45;
    const dist = 3.5 + detHash(seed + i * 31) * 5.2;
    const lx = Math.cos(a) * dist;
    const ly = Math.sin(a) * dist;
    const shade = detHash(seed + i * 47);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a);
    ctx.fillStyle =
      shade > 0.65 ? '#7ea06a' : shade > 0.32 ? '#61824f' : '#4a683b';
    ctx.strokeStyle = '#2d4024';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(3, 0, 5.8, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sunlit midrib glint
    ctx.strokeStyle = 'rgba(228, 240, 204, 0.55)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(0, -0.4);
    ctx.lineTo(5.8, -0.2);
    ctx.stroke();
    ctx.restore();
  }

  // Tiny center sunlit buds (no gold — olive ochre-cream)
  ctx.fillStyle = '#dde5c5';
  ctx.beginPath();
  ctx.arc(0, 0, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCornerCisternPlanter(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Drop shadow on limestone parapet
  ctx.fillStyle = 'rgba(38, 20, 12, 0.36)';
  ctx.beginPath();
  ctx.roundRect(-21 + 4, -21 + 5, 42, 42, 10);
  ctx.fill();

  // Carved sandstone-terracotta plinth
  const outerGrad = ctx.createLinearGradient(-22, -22, 22, 22);
  outerGrad.addColorStop(0, '#c8ae8d');
  outerGrad.addColorStop(0.5, '#9d7c5c');
  outerGrad.addColorStop(1, '#6f5139');
  ctx.fillStyle = outerGrad;
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-22, -22, 44, 44, 10);
  ctx.fill();
  ctx.stroke();

  // Cobalt ceramic mosaic inlay border tiles (strictly corner framing)
  ctx.strokeStyle = '#255a93';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.roundRect(-17.5, -17.5, 35, 35, 7);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = 'rgba(246, 240, 226, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(-14.5, -14.5, 29, 29, 6);
  ctx.stroke();

  // Shallow turquoise courtyard cistern rim (nod to sunlit Mediterranean basins)
  const waterGrad = ctx.createRadialGradient(-4, -4, 1, 0, 0, 13);
  waterGrad.addColorStop(0, '#5ac1bc');
  waterGrad.addColorStop(0.7, '#2d7f84');
  waterGrad.addColorStop(1, '#1c4d54');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.roundRect(-12, -12, 24, 24, 5);
  ctx.fill();

  // Crisp ivory inner reflection crescent
  ctx.strokeStyle = 'rgba(220, 250, 248, 0.65)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-2, -2, 6, Math.PI * 1.05, Math.PI * 1.65);
  ctx.stroke();

  // Olive-leaf crown sprouting in corner basin planter
  drawOliveCluster(ctx, 0, -1, seed, 0.92);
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

  // Twin brick kiln-flanked piers projecting slightly north
  for (const dir of [-1, 1] as const) {
    const px = dir * 92;
    const pGrad = ctx.createLinearGradient(px - 20, -16, px + 20, 28);
    pGrad.addColorStop(0, '#d0b897');
    pGrad.addColorStop(0.6, '#a08261');
    pGrad.addColorStop(1, '#6f553d');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#332016';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(px - 18, -14, 36, 40, 6);
    ctx.fill();
    ctx.stroke();

    // Recessed terracotta kiln cap stripe
    ctx.fillStyle = '#8b4931';
    ctx.fillRect(px - 13, -8, 26, 7);
    ctx.strokeStyle = '#efe2cc';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(px - 13, -8, 26, 7);

    // Subtle dark flue vent slot
    ctx.fillStyle = '#2d1a14';
    ctx.beginPath();
    ctx.roundRect(px - 6, 8, 12, 10, 3);
    ctx.fill();
  }

  // Deep volcanic-stone arched threshold
  ctx.fillStyle = '#2a1b16';
  ctx.strokeStyle = '#d8c2a4';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-78, -6, 156, 34, 8);
  ctx.fill();
  ctx.stroke();

  // Warm shadowed interior furnace recess
  const hearth = ctx.createRadialGradient(0, 12, 6, 0, 12, 74);
  hearth.addColorStop(0, 'rgba(130, 44, 24, 0.55)');
  hearth.addColorStop(1, 'rgba(20, 12, 10, 0.92)');
  ctx.fillStyle = hearth;
  ctx.beginPath();
  ctx.roundRect(-72, -1, 144, 26, 5);
  ctx.fill();

  // Riveted bronze-iron portcullis gate bars
  ctx.strokeStyle = '#533c32';
  ctx.lineWidth = 3.2;
  for (let bx = -58; bx <= 58; bx += 19.3) {
    ctx.beginPath();
    ctx.moveTo(bx, -2);
    ctx.lineTo(bx, 26);
    ctx.stroke();
  }
  ctx.strokeStyle = '#795944';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-72, 12);
  ctx.lineTo(72, 12);
  ctx.stroke();

  // Sunlit keystone lip
  ctx.fillStyle = '#cbb290';
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-16, -9);
  ctx.lineTo(16, -9);
  ctx.lineTo(11, 2);
  ctx.lineTo(-11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function bakeArenaCourtyard(halfW: number, halfH: number): BakedCourtyard {
  const padX = 56;
  const padTop = 78;
  const padBottom = 56;
  const worldW = halfW * 2 + padX * 2;
  const worldH = halfH * 2 + padTop + padBottom;
  const scale = 2; // Crisp high-DPI cached courtyard surface

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(worldW * scale);
  canvas.height = Math.round(worldH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, halfW, halfH, padX, padTop, padBottom };
  }

  ctx.scale(scale, scale);
  ctx.translate(halfW + padX, halfH + padTop);

  const wall = 30;

  // 1. Deep soft grounded shadow cast by courtyard onto promenade (sun from top-left)
  ctx.fillStyle = 'rgba(54, 29, 16, 0.34)';
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall + 14,
    -halfH - wall + 16,
    (halfW + wall) * 2,
    (halfH + wall) * 2,
    24,
  );
  ctx.fill();

  // 2. Outer stepped limestone terrace skirt
  const skirtGrad = ctx.createLinearGradient(
    -halfW - wall - 6,
    -halfH - wall - 6,
    halfW + wall + 6,
    halfH + wall + 6,
  );
  skirtGrad.addColorStop(0, '#c8b08d');
  skirtGrad.addColorStop(0.5, '#9d8162');
  skirtGrad.addColorStop(1, '#6c533c');
  ctx.fillStyle = skirtGrad;
  ctx.strokeStyle = '#3c2519';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall - 6,
    -halfH - wall - 6,
    (halfW + wall + 6) * 2,
    (halfH + wall + 6) * 2,
    24,
  );
  ctx.fill();
  ctx.stroke();

  // 3. Main raised limestone parapet crown
  const wallGrad = ctx.createLinearGradient(
    -halfW - wall,
    -halfH - wall,
    halfW + wall,
    halfH + wall,
  );
  wallGrad.addColorStop(0, '#dfd0b4');
  wallGrad.addColorStop(0.45, '#be9f7b');
  wallGrad.addColorStop(1, '#86674a');
  ctx.fillStyle = wallGrad;
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall,
    -halfH - wall,
    (halfW + wall) * 2,
    (halfH + wall) * 2,
    20,
  );
  ctx.fill();

  // Parapet stone masonry block joints
  ctx.strokeStyle = 'rgba(64, 38, 22, 0.34)';
  ctx.lineWidth = 1.6;
  for (let x = -halfW + 20; x < halfW; x += 68) {
    ctx.beginPath();
    ctx.moveTo(x, -halfH - wall);
    ctx.lineTo(x, -halfH);
    ctx.moveTo(x + 28, halfH);
    ctx.lineTo(x + 28, halfH + wall);
    ctx.stroke();
  }
  for (let y = -halfH + 16; y < halfH; y += 64) {
    ctx.beginPath();
    ctx.moveTo(-halfW - wall, y);
    ctx.lineTo(-halfW, y);
    ctx.moveTo(halfW, y + 20);
    ctx.lineTo(halfW + wall, y + 20);
    ctx.stroke();
  }

  // Sunlit cream terracotta trim strip along parapet ridge
  ctx.strokeStyle = 'rgba(255, 246, 226, 0.65)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall + 3,
    -halfH - wall + 3,
    (halfW + wall) * 2 - 6,
    (halfH + wall) * 2 - 6,
    18,
  );
  ctx.stroke();

  // Terracotta coping lip framing combat floor
  ctx.strokeStyle = '#8b4c33';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(-halfW - 5, -halfH - 5, (halfW + 5) * 2, (halfH + 5) * 2, 13);
  ctx.stroke();

  // 4. Stepped Northern Boss Gatehouse
  drawNorthernGatehouse(ctx, halfH, wall);

  // 5. Recessed Combat Floor — low-noise kiln-baked terracotta flagstones
  // Darker warm clay base so bright glazed guardians & crimson danger rings POP effortlessly!
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
  ctx.clip();

  ctx.fillStyle = '#603626'; // Warm weathered mortar base (low-noise courtyard flagstones)
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  const tileW = 74;
  const tileH = 64;
  const rows = Math.ceil((halfH * 2) / tileH) + 1;
  const cols = Math.ceil((halfW * 2) / tileW) + 2;

  for (let r = 0; r < rows; r += 1) {
    const stagger = r % 2 === 1 ? -tileW * 0.5 : 0;
    const ty = -halfH + r * tileH;
    for (let c = 0; c < cols; c += 1) {
      const tx = -halfW + stagger + c * tileW;
      const h1 = detHash(r * 193 + c * 97 + 11);
      const h2 = detHash(r * 313 + c * 61 + 29);

      // Gentle radial lighting falloff (slightly warmer sunlit upper-left, deeper lower-right)
      const nx = (tx + tileW * 0.5) / halfW; // -1..1
      const ny = (ty + tileH * 0.5) / halfH; // -1..1
      const sunBias = -(nx * 0.45 + ny * 0.55) * 14;
      const jitter = (h1 - 0.5) * 11;

      const baseR = 128;
      const baseG = 77;
      const baseB = 56;
      const dr = sunBias + jitter + (h2 - 0.5) * 5;
      const dg = sunBias * 0.65 + jitter * 0.65;
      const db = sunBias * 0.42 + jitter * 0.45;

      const inset = 1.05;
      const rw = tileW - inset * 2;
      const rh = tileH - inset * 2;
      const fx = tx + inset;
      const fy = ty + inset;

      // Subtle directional bevel inside each flagstone
      const tileGrad = ctx.createLinearGradient(fx, fy, fx + rw, fy + rh);
      tileGrad.addColorStop(0, mixRgb(baseR, baseG, baseB, dr + 5, dg + 4, db + 3));
      tileGrad.addColorStop(1, mixRgb(baseR, baseG, baseB, dr - 5, dg - 4, db - 3));
      ctx.fillStyle = tileGrad;
      ctx.beginPath();
      ctx.roundRect(fx, fy, rw, rh, 3);
      ctx.fill();

      // Sunlit top-left edge glint (subtle hand-laid clay bevel)
      ctx.strokeStyle = 'rgba(255, 224, 186, 0.1)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(fx + 2, fy + rh - 2.5);
      ctx.lineTo(fx + 2, fy + 1.5);
      ctx.lineTo(fx + rw - 2.5, fy + 1.5);
      ctx.stroke();

      // Sparse delicate clay speckles (very low contrast)
      for (let s = 0; s < 3; s += 1) {
        const sh = detHash(r * 991 + c * 151 + s * 37);
        const sy = detHash(r * 641 + c * 281 + s * 53);
        ctx.fillStyle =
          s === 0 ? 'rgba(248, 218, 180, 0.08)' : 'rgba(54, 24, 14, 0.12)';
        ctx.beginPath();
        ctx.arc(fx + 6 + sh * (rw - 12), fy + 6 + sy * (rh - 12), 1 + (s % 2) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rare weathered mortar hairline crack (~10% of tiles)
      if (detHash(r * 733 + c * 211 + 7) > 0.9) {
        ctx.strokeStyle = 'rgba(48, 22, 14, 0.22)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        const cx0 = fx + rw * (0.25 + h1 * 0.5);
        const cy0 = fy + 2;
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(cx0 + (h2 - 0.5) * 14, fy + rh * 0.45);
        ctx.lineTo(cx0 + (h1 - 0.5) * 18, fy + rh * 0.78);
        ctx.stroke();
      }
    }
  }

  // 6. Central Inlaid Kiln-Sunburst Mosaic Medallion (zero puddle clutter, pure architectural framing!)
  ctx.save();
  ctx.strokeStyle = 'rgba(238, 211, 173, 0.22)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 126, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58, 30, 18, 0.24)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(235, 206, 166, 0.055)';
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.fill();

  // Geometric 8-point Mediterranean compass star (subtle, warm sandstone tone)
  ctx.strokeStyle = 'rgba(240, 214, 176, 0.16)';
  ctx.lineWidth = 2;
  for (const rot of [0, Math.PI / 4]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.rect(-78, -78, 156, 156);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle recessed drainage stone grooves toward the two Resonant Pillars & northern gate
  ctx.strokeStyle = 'rgba(46, 22, 13, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-170, 0);
  ctx.lineTo(-126, 0);
  ctx.moveTo(126, 0);
  ctx.lineTo(170, 0);
  ctx.moveTo(0, -halfH);
  ctx.lineTo(0, -126);
  ctx.moveTo(0, 126);
  ctx.lineTo(0, halfH);
  ctx.stroke();
  ctx.restore();

  // 7. Recessed ambient occlusion shadows cast by top & left raised courtyard walls
  const topAO = ctx.createLinearGradient(0, -halfH, 0, -halfH + 28);
  topAO.addColorStop(0, 'rgba(32, 14, 8, 0.42)');
  topAO.addColorStop(1, 'rgba(32, 14, 8, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(-halfW, -halfH, halfW * 2, 28);

  const leftAO = ctx.createLinearGradient(-halfW, 0, -halfW + 24, 0);
  leftAO.addColorStop(0, 'rgba(32, 14, 8, 0.34)');
  leftAO.addColorStop(1, 'rgba(32, 14, 8, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(-halfW, -halfH, 24, halfH * 2);

  // Subtle warm lower-right rim reflection
  const rightAO = ctx.createLinearGradient(halfW, 0, halfW - 18, 0);
  rightAO.addColorStop(0, 'rgba(32, 14, 8, 0.22)');
  rightAO.addColorStop(1, 'rgba(32, 14, 8, 0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(halfW - 18, -halfH, 18, halfH * 2);

  const botAO = ctx.createLinearGradient(0, halfH, 0, halfH - 18);
  botAO.addColorStop(0, 'rgba(32, 14, 8, 0.24)');
  botAO.addColorStop(1, 'rgba(32, 14, 8, 0)');
  ctx.fillStyle = botAO;
  ctx.fillRect(-halfW, halfH - 18, halfW * 2, 18);

  // 8. Soft Mediterranean morning sunlight wash diagonally from upper-left
  const sunWash = ctx.createRadialGradient(
    -halfW * 0.56,
    -halfH * 0.66,
    30,
    -halfW * 0.25,
    -halfH * 0.2,
    halfW * 1.45,
  );
  sunWash.addColorStop(0, 'rgba(255, 240, 198, 0.17)');
  sunWash.addColorStop(0.55, 'rgba(255, 232, 182, 0.05)');
  sunWash.addColorStop(1, 'rgba(255, 232, 182, 0)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  // Very gentle edge vignette keeping focus on center combat without turning arena dark!
  const vig = ctx.createRadialGradient(0, 0, halfH * 0.72, 0, 0, halfW * 1.18);
  vig.addColorStop(0, 'rgba(36, 16, 8, 0)');
  vig.addColorStop(1, 'rgba(36, 16, 8, 0.22)');
  ctx.fillStyle = vig;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  ctx.restore();

  // Inner dark kiln-stone floor groove border
  ctx.strokeStyle = '#361b12';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
  ctx.stroke();

  // 9. Four Corner Cistern Planters with Cobalt Mosaic Trim & Olive Leaves
  drawCornerCisternPlanter(ctx, -halfW - 14, -halfH - 14, 101);
  drawCornerCisternPlanter(ctx, halfW + 14, -halfH - 14, 202);
  drawCornerCisternPlanter(ctx, -halfW - 14, halfH + 14, 303);
  drawCornerCisternPlanter(ctx, halfW + 14, halfH + 14, 404);

  return { canvas, halfW, halfH, padX, padTop, padBottom };
}

export function drawOuterLimestoneBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const outerGrad = ctx.createLinearGradient(0, 0, w, h);
  outerGrad.addColorStop(0, '#e3d0ae');
  outerGrad.addColorStop(0.5, '#cbb18b');
  outerGrad.addColorStop(1, '#af906a');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);

  // Faint carved promenade limestone ashlar seams outside the parapet
  ctx.strokeStyle = 'rgba(116, 88, 58, 0.14)';
  ctx.lineWidth = 1.4;
  const stepX = 96;
  const stepY = 72;
  for (let y = 0; y < h + stepY; y += stepY) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    const off = (Math.floor(y / stepY) % 2) * (stepX * 0.5);
    for (let x = -off; x < w + stepX; x += stepX) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + stepY);
      ctx.stroke();
    }
  }

  // Gentle top-left morning sky warmth across outer terrace
  const glow = ctx.createRadialGradient(w * 0.1, h * 0.05, 10, w * 0.15, h * 0.1, w * 0.65);
  glow.addColorStop(0, 'rgba(255, 248, 224, 0.34)');
  glow.addColorStop(1, 'rgba(255, 248, 224, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

export function drawSunlitDustMotes(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  tick: number,
): void {
  // Subtle warm floating courtyard dust motes (very low opacity — never confuses danger rings or pickups)
  ctx.save();
  for (let i = 0; i < 12; i += 1) {
    const seedX = detHash(i * 197 + 5) * 2 - 1;
    const seedY = detHash(i * 317 + 19) * 2 - 1;
    const speed = 0.008 + detHash(i * 421 + 3) * 0.009;
    const phase = i * 1.37;
    const x = ((seedX * halfW + tick * (0.28 + (i % 3) * 0.08)) % (halfW * 2) + halfW * 2) % (halfW * 2) - halfW;
    const y = seedY * halfH * 0.88 + Math.sin(tick * speed + phase) * 14;
    const alpha = 0.11 + 0.08 * Math.sin(tick * 0.025 + phase);
    const r = 1.6 + (i % 3) * 0.85;
    ctx.fillStyle = `rgba(255, 246, 214, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
