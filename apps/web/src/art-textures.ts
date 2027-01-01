/**
 * Full-bleed procedural sunlit Mediterranean kiln-craft courtyard diorama.
 * 100% original TypeScript Canvas 2D ($0, zero external or AI-generated assets).
 *
 * Design goals:
 * - Zero dead outer margins: rich sunlit limestone terraces, terracotta pergola slats
 *   casting slatted afternoon shadows, pointed cypress spires, gnarled asymmetric olive
 *   trees, stacked glazed amphorae, arched stone aqueduct bridges, and barrel-tile eaves.
 * - Organic turquoise aqueduct moat with underwater wall shadows, mosaic floor bands,
 *   curved caustics, and drifting petal flecks.
 * - Calm, warm kiln-sienna terracotta arena floor with worn sunlit limestone walkways
 *   linking the central pottery-wheel sun-compass mosaic to the 3 kilns and northern
 *   gatehouse — recessed cleanly so Tier-1 Hero, jewel-glazed beasts, and Tier-4
 *   crimson danger rings command immediate visual priority.
 * - Invented kiln-craft culture: no Greek columns, no "kintsugi", zero molten gold in terrain.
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

/**
 * Tall sculpted Mediterranean cypress spire (breaks up silhouette repetition cleanly!).
 */
function drawCypressSpire(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  h: number,
  w: number,
  seed: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Soft elongated afternoon shadow stretching south-east across limestone terrace
  ctx.fillStyle = 'rgba(34, 22, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(w * 0.95, w * 0.45, w * 1.45, w * 0.56, 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Carved stone root-ring planter collar
  ctx.fillStyle = '#9c7e5d';
  ctx.strokeStyle = '#2d1a10';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 2, w * 0.72, w * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Short gnarled trunk base
  ctx.fillStyle = '#5c3f2c';
  ctx.fillRect(-3.5, -6, 7, 10);

  // Deep shadow underside foliage body (asymmetric organic cypress spire)
  const tilt = (detHash(seed + 13) - 0.5) * 4;
  ctx.fillStyle = '#1f3825';
  ctx.strokeStyle = '#142418';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-w * 0.92, -h * 0.14, -w * 0.76, -h * 0.58, tilt, -h);
  ctx.bezierCurveTo(w * 0.76, -h * 0.58, w * 0.92, -h * 0.14, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Layered upper sunlit cypress needle tufts (diagonal top-left morning sun!)
  const layers = 5;
  for (let i = 0; i < layers; i += 1) {
    const t = i / (layers - 1);
    const ly = -h * (0.14 + t * 0.68);
    const lw = w * (0.82 - t * 0.58);
    const lh = h * (0.24 - t * 0.08);
    const lxOff = (detHash(seed + i * 29) - 0.5) * 2.8 + tilt * t * 0.6;
    const g = ctx.createLinearGradient(lxOff - lw, ly - lh * 0.4, lxOff + lw, ly + lh * 0.5);
    g.addColorStop(0, '#72995f');
    g.addColorStop(0.45, '#3f6940');
    g.addColorStop(1, '#1c3522');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(lxOff - lw * 0.9, ly + lh * 0.42);
    ctx.quadraticCurveTo(lxOff - lw * 0.72, ly - lh * 0.48, lxOff - lw * 0.05, ly - lh * 0.75);
    ctx.quadraticCurveTo(lxOff + lw * 0.74, ly - lh * 0.42, lxOff + lw * 0.9, ly + lh * 0.42);
    ctx.quadraticCurveTo(lxOff, ly + lh * 0.7, lxOff - lw * 0.9, ly + lh * 0.42);
    ctx.closePath();
    ctx.fill();
  }

  // Crisp sunlit sage highlight wisps along northwest edge
  ctx.strokeStyle = 'rgba(182, 214, 146, 0.58)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -h * 0.28);
  ctx.quadraticCurveTo(-w * 0.36, -h * 0.62, tilt - w * 0.08, -h * 0.9);
  ctx.stroke();

  ctx.restore();
}

/**
 * Airy gnarled olive tree with visible twisted wood boughs & asymmetrical sunlit sprays
 * (replaces uniform 7-circle cartoon bushes!).
 */
function drawGnarledOliveTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  seed: number,
  inPlanter: boolean = false,
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (!inPlanter) {
    ctx.fillStyle = 'rgba(34, 22, 12, 0.27)';
    ctx.beginPath();
    ctx.ellipse(radius * 0.36, radius * 0.32, radius * 1.18, radius * 0.78, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Exposed twisting silver-brown olive trunk & branching boughs
  ctx.strokeStyle = '#4e3727';
  ctx.lineWidth = Math.max(2.6, radius * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, radius * 0.22);
  ctx.quadraticCurveTo(-radius * 0.14, -radius * 0.05, 0, -radius * 0.24);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.8, radius * 0.12);
  for (const ang of [-2.3, -1.0, 0.35]) {
    const a = ang + (detHash(seed + Math.round(ang * 100)) - 0.5) * 0.35;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.08);
    ctx.lineTo(Math.cos(a) * radius * 0.58, Math.sin(a) * radius * 0.44 - radius * 0.06);
    ctx.stroke();
  }

  // Asymmetric airy leaf sprays (elliptical bough clusters, NOT concentric dots)
  const boughs = inPlanter ? 5 : 6;
  for (let i = 0; i < boughs; i += 1) {
    const a = (i / boughs) * Math.PI * 2 + detHash(seed + i * 23) * 0.65;
    const dist = radius * (i === 0 ? 0.1 : 0.38 + detHash(seed + i * 41) * 0.24);
    const lx = Math.cos(a) * dist;
    const ly = Math.sin(a) * dist * 0.76 - radius * 0.16;
    const rx = radius * (0.44 + detHash(seed + i * 17) * 0.2);
    const ry = rx * (0.62 + detHash(seed + i * 53) * 0.16);
    const rot = a + 0.4;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);

    ctx.fillStyle = '#32482c';
    ctx.beginPath();
    ctx.ellipse(2, 2.5, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const lg = ctx.createRadialGradient(-rx * 0.35, -ry * 0.35, 1, 0, 0, rx * 1.05);
    lg.addColorStop(0, '#bfd29b');
    lg.addColorStop(0.52, '#73915a');
    lg.addColorStop(1, '#395232');
    ctx.fillStyle = lg;
    ctx.strokeStyle = '#24361f';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.94, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Silvery sage leaf flecks along sunlit side
    ctx.fillStyle = '#dae6bd';
    ctx.globalAlpha = 0.72;
    for (let f = 0; f < 3; f += 1) {
      const fx = (detHash(seed + i * 71 + f * 13) - 0.65) * rx;
      const fy = (detHash(seed + i * 89 + f * 19) - 0.65) * ry;
      ctx.beginPath();
      ctx.ellipse(fx, fy, 3.6, 1.35, f * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Timber-and-terracotta pergola trellis casting soft diagonal Mediterranean shadows!
 */
function drawPergolaCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  // Cast slatted afternoon shadows across limestone flagstones
  ctx.fillStyle = 'rgba(42, 24, 12, 0.2)';
  for (let sy = y + 10; sy < y + h; sy += 15) {
    ctx.fillRect(x + 8, sy + 7, w - 6, 5);
  }
  ctx.fillRect(x + 8, y + 6, 7, h);
  ctx.fillRect(x + w - 7, y + 6, 7, h);

  // Heavy sun-bleached cedar side beams
  ctx.fillStyle = '#75492c';
  ctx.strokeStyle = '#2d180d';
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, 6, h);
  ctx.strokeRect(x, y, 6, h);
  ctx.fillRect(x + w - 6, y, 6, h);
  ctx.strokeRect(x + w - 6, y, 6, h);

  // Cross rafters with warm sunlit top rim
  for (let sy = y + 6; sy < y + h - 2; sy += 15) {
    ctx.fillStyle = '#99633c';
    ctx.fillRect(x - 3, sy, w + 6, 5.5);
    ctx.fillStyle = 'rgba(255, 224, 178, 0.35)';
    ctx.fillRect(x - 3, sy, w + 6, 1.6);
    ctx.strokeStyle = '#2d180d';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(x - 3, sy, w + 6, 5.5);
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
  baseGrad.addColorStop(0, '#cf764b');
  baseGrad.addColorStop(0.5, '#a14f2f');
  baseGrad.addColorStop(1, '#682c19');
  ctx.fillStyle = baseGrad;
  ctx.strokeStyle = '#2e160d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.stroke();

  // Alternating barrel-tile ridge curves & subtle clay weathering
  const spacing = 13;
  if (vertical) {
    for (let i = 0, ry = y + 5; ry < y + h - 4; ry += spacing, i += 1) {
      const tone = (detHash(i * 41 + 7) - 0.5) * 0.14;
      ctx.fillStyle = `rgba(255, 214, 174, ${(0.22 + tone).toFixed(3)})`;
      ctx.fillRect(x + 2, ry, w - 4, 4.2);
      ctx.fillStyle = 'rgba(38, 14, 7, 0.32)';
      ctx.fillRect(x + 2, ry + 7, w - 4, 3.2);
    }
    // Sunlit ridge pole edge
    ctx.fillStyle = '#e5be96';
    ctx.fillRect(x + w * 0.48, y, 4, h);
  } else {
    for (let i = 0, rx = x + 5; rx < x + w - 4; rx += spacing, i += 1) {
      const tone = (detHash(i * 53 + 11) - 0.5) * 0.14;
      ctx.fillStyle = `rgba(255, 214, 174, ${(0.22 + tone).toFixed(3)})`;
      ctx.fillRect(rx, y + 2, 4.2, h - 4);
      ctx.fillStyle = 'rgba(38, 14, 7, 0.32)';
      ctx.fillRect(rx + 7, y + 2, 3.2, h - 4);
    }
    ctx.fillStyle = '#e5be96';
    ctx.fillRect(x, y + h * 0.48, w, 4);
  }

  // Sunlit cream fascia lip
  ctx.strokeStyle = 'rgba(255, 240, 214, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(vertical ? x + 2 : x + w - 2, vertical ? y + h - 2 : y + 2);
  ctx.stroke();
  ctx.restore();
}

function drawAmphoraCluster(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number): void {
  const pots = [
    { ox: -10, oy: 2, r: 9.2, c: '#c87246', handle: true },
    { ox: 8, oy: -5, r: 7.4, c: '#a8532f', handle: false },
    { ox: 6, oy: 9, r: 6.4, c: '#29838f', handle: true },
    { ox: -4, oy: -10, r: 4.8, c: '#d89c68', handle: false },
  ];
  ctx.save();
  ctx.translate(x, y);
  // Subtle ceramic rug/pad shadow beneath storage jars
  ctx.fillStyle = 'rgba(36, 20, 11, 0.22)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 22, 16, detHash(seed) * 0.4, 0, Math.PI * 2);
  ctx.fill();

  for (const p of pots) {
    ctx.fillStyle = 'rgba(26, 13, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(p.ox + 3, p.oy + 4, p.r, p.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.handle) {
      ctx.strokeStyle = '#331c12';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(p.ox - p.r * 0.9, p.oy);
      ctx.lineTo(p.ox + p.r * 0.9, p.oy);
      ctx.stroke();
    }

    const g = ctx.createRadialGradient(p.ox - p.r * 0.3, p.oy - p.r * 0.3, 1, p.ox, p.oy, p.r);
    g.addColorStop(0, '#f6e1c6');
    g.addColorStop(0.32, p.c);
    g.addColorStop(1, '#331b11');
    ctx.fillStyle = g;
    ctx.strokeStyle = '#21110a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Decorative ceramic neck band & dark vessel mouth
    ctx.strokeStyle = 'rgba(255, 240, 214, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(p.ox, p.oy, p.r * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#21120c';
    ctx.beginPath();
    ctx.arc(p.ox, p.oy - 0.8, p.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOuterWaterTrough(ctx: CanvasRenderingContext2D, x: number, y: number, vertical: boolean): void {
  const w = vertical ? 24 : 58;
  const h = vertical ? 58 : 24;
  ctx.save();
  ctx.translate(x - w / 2, y - h / 2);
  ctx.fillStyle = 'rgba(30, 18, 10, 0.28)';
  ctx.beginPath();
  ctx.roundRect(4, 5, w, h, 5);
  ctx.fill();
  ctx.fillStyle = '#ccb492';
  ctx.strokeStyle = '#331e12';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 5);
  ctx.fill();
  ctx.stroke();
  const wg = ctx.createLinearGradient(0, 0, w, h);
  wg.addColorStop(0, '#5ad0cc');
  wg.addColorStop(1, '#1d6f7d');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 255, 252, 0.52)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);
  ctx.restore();
}

function drawAqueductWaterFrame(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  wall: number,
): void {
  const canalW = 48;
  const ix = halfW + wall + 4;
  const iy = halfH + wall + 4;

  // Outer carved sandstone basin frame with subtle drop lip
  ctx.fillStyle = '#d9c39f';
  ctx.strokeStyle = '#362114';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-ix - canalW - 12, -iy - canalW - 12, (ix + canalW + 12) * 2, (iy + canalW + 12) * 2, 18);
  ctx.fill();
  ctx.stroke();

  // Deep sunlit Mediterranean turquoise aqueduct moat surrounding the arena parapet
  const waterGrad = ctx.createLinearGradient(-ix - canalW, -iy - canalW, ix + canalW, iy + canalW);
  waterGrad.addColorStop(0, '#58ccc4');
  waterGrad.addColorStop(0.35, '#2e9ca3');
  waterGrad.addColorStop(0.75, '#1e7382');
  waterGrad.addColorStop(1, '#15505e');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.roundRect(-ix - canalW, -iy - canalW, (ix + canalW) * 2, (iy + canalW) * 2, 12);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-ix - canalW, -iy - canalW, (ix + canalW) * 2, (iy + canalW) * 2, 12);
  ctx.clip();

  // Soft darker underwater stone wall depth shadows along canal borders
  ctx.strokeStyle = 'rgba(10, 40, 50, 0.34)';
  ctx.lineWidth = 14;
  ctx.strokeRect(-ix - canalW + 2, -iy - canalW + 2, (ix + canalW) * 2 - 4, (iy + canalW) * 2 - 4);

  // Submerged organic scalloped ceramic mosaic medallions along canal bed
  ctx.strokeStyle = 'rgba(14, 58, 70, 0.22)';
  ctx.lineWidth = 1.4;
  for (let gx = -ix - canalW; gx <= ix + canalW; gx += 38) {
    ctx.beginPath();
    ctx.arc(gx, -iy - canalW * 0.5, 16, 0, Math.PI * 2);
    ctx.arc(gx, iy + canalW * 0.5, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let gy = -iy - canalW; gy <= iy + canalW; gy += 38) {
    ctx.beginPath();
    ctx.arc(-ix - canalW * 0.5, gy, 16, 0, Math.PI * 2);
    ctx.arc(ix + canalW * 0.5, gy, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sunlit cyan inner edge meniscus highlight
  ctx.strokeStyle = 'rgba(222, 255, 252, 0.48)';
  ctx.lineWidth = 2.8;
  ctx.strokeRect(-ix - canalW + 4, -iy - canalW + 4, (ix + canalW) * 2 - 8, (iy + canalW) * 2 - 8);
  ctx.restore();

  // Four carved arched stone bridges with keystones, coping railings & cast water shadows
  const bridges = [
    { x: -ix - canalW - 2, y: -40, w: canalW + 10, h: 80, horiz: true },
    { x: ix - 8, y: -40, w: canalW + 10, h: 80, horiz: true },
    { x: -52, y: iy - 8, w: 104, h: canalW + 10, horiz: false },
    { x: -104, y: -iy - canalW - 2, w: 208, h: canalW + 12, horiz: false },
  ];
  for (const br of bridges) {
    ctx.fillStyle = 'rgba(12, 38, 46, 0.42)';
    ctx.fillRect(br.x + 6, br.y + 7, br.w, br.h);

    const bGrad = ctx.createLinearGradient(br.x, br.y, br.x + br.w, br.y + br.h);
    bGrad.addColorStop(0, '#ecdcbf');
    bGrad.addColorStop(0.55, '#cbb08a');
    bGrad.addColorStop(1, '#947452');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = '#331e12';
    ctx.lineWidth = 2;
    ctx.fillRect(br.x, br.y, br.w, br.h);
    ctx.strokeRect(br.x, br.y, br.w, br.h);

    // Bridge flagstone seam line + turquoise ceramic inlay diamond at center
    ctx.strokeStyle = 'rgba(66, 42, 22, 0.28)';
    ctx.lineWidth = 1.4;
    if (br.horiz) {
      for (let bx = br.x + 16; bx < br.x + br.w - 8; bx += 16) {
        ctx.beginPath();
        ctx.moveTo(bx, br.y + 6);
        ctx.lineTo(bx, br.y + br.h - 6);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3d9';
      ctx.fillRect(br.x, br.y + 1, br.w, 6);
      ctx.fillRect(br.x, br.y + br.h - 7, br.w, 6);
      ctx.strokeStyle = '#331e12';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(br.x, br.y + 1, br.w, 6);
      ctx.strokeRect(br.x, br.y + br.h - 7, br.w, 6);
    } else {
      for (let by = br.y + 16; by < br.y + br.h - 8; by += 16) {
        ctx.beginPath();
        ctx.moveTo(br.x + 6, by);
        ctx.lineTo(br.x + br.w - 6, by);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3d9';
      ctx.fillRect(br.x + 1, br.y, 6, br.h);
      ctx.fillRect(br.x + br.w - 7, br.y, 6, br.h);
      ctx.strokeStyle = '#331e12';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(br.x + 1, br.y, 6, br.h);
      ctx.strokeRect(br.x + br.w - 7, br.y, 6, br.h);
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

  ctx.fillStyle = 'rgba(28, 16, 8, 0.42)';
  ctx.beginPath();
  ctx.roundRect(-24 + 5, -24 + 6, 48, 48, 10);
  ctx.fill();

  const outerGrad = ctx.createLinearGradient(-26, -26, 26, 26);
  outerGrad.addColorStop(0, '#e5cfb0');
  outerGrad.addColorStop(0.55, '#b08f69');
  outerGrad.addColorStop(1, '#75563b');
  ctx.fillStyle = outerGrad;
  ctx.strokeStyle = '#2d1a10';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-26, -26, 52, 52, 10);
  ctx.fill();
  ctx.stroke();

  // Cobalt ceramic mosaic inlay rim tiles
  ctx.strokeStyle = '#1f5a96';
  ctx.lineWidth = 3.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.roundRect(-20, -20, 40, 40, 7);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#309ba0';
  ctx.beginPath();
  ctx.roundRect(-14, -14, 28, 28, 6);
  ctx.fill();

  drawGnarledOliveTree(ctx, 0, 0, 15, seed, true);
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

  // Monumental flanking kiln-brick buttress towers with terracotta caps & glowing louvers
  for (const dir of [-1, 1] as const) {
    const px = dir * 116;
    ctx.fillStyle = 'rgba(26, 13, 8, 0.36)';
    ctx.beginPath();
    ctx.roundRect(px - 26 + 5, -28 + 7, 52, 62, 7);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(px - 26, -28, px + 26, 32);
    pGrad.addColorStop(0, '#e6d2b6');
    pGrad.addColorStop(0.58, '#b0906c');
    pGrad.addColorStop(1, '#75563b');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#2a1810';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(px - 26, -28, 52, 62, 6);
    ctx.fill();
    ctx.stroke();

    // Subtle inlaid turquoise ceramic collar strip
    ctx.fillStyle = '#247f8d';
    ctx.fillRect(px - 24, -10, 48, 5);
    ctx.strokeStyle = '#1b4752';
    ctx.lineWidth = 1;
    ctx.strokeRect(px - 24, -10, 48, 5);

    drawTerracottaRoofBand(ctx, px - 28, -36, 56, 16, false);

    // Arched kiln vent louver with soft ember glow
    const vg = ctx.createRadialGradient(px, 12, 1, px, 12, 14);
    vg.addColorStop(0, '#ffae63');
    vg.addColorStop(0.55, '#7a2515');
    vg.addColorStop(1, '#20100c');
    ctx.fillStyle = vg;
    ctx.strokeStyle = '#2a1710';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px - 9, 4, 18, 17, 5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#331c14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 9, 10);
    ctx.lineTo(px + 9, 10);
    ctx.moveTo(px - 9, 15);
    ctx.lineTo(px + 9, 15);
    ctx.stroke();
  }

  // Sculpted sandstone crown lintel behind Boss HP plaque
  const lintelGrad = ctx.createLinearGradient(-106, -46, 106, -12);
  lintelGrad.addColorStop(0, '#ead8bc');
  lintelGrad.addColorStop(1, '#9c7c58');
  ctx.fillStyle = lintelGrad;
  ctx.strokeStyle = '#2e1a10';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-106, -48, 212, 34, 5);
  ctx.fill();
  ctx.stroke();

  // Stepped sandstone archway framing Boss chamber entrance
  ctx.fillStyle = '#261712';
  ctx.strokeStyle = '#e5d1b2';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-90, -14, 180, 48, 10);
  ctx.fill();
  ctx.stroke();

  // Warm furnace hearth recess behind iron portcullis
  const hearth = ctx.createRadialGradient(0, 14, 8, 0, 14, 82);
  hearth.addColorStop(0, 'rgba(220, 82, 36, 0.72)');
  hearth.addColorStop(0.6, 'rgba(92, 24, 16, 0.86)');
  hearth.addColorStop(1, 'rgba(20, 11, 9, 0.96)');
  ctx.fillStyle = hearth;
  ctx.beginPath();
  ctx.roundRect(-84, -8, 168, 36, 7);
  ctx.fill();

  // Heavy wrought-iron portcullis bars
  ctx.strokeStyle = '#47332a';
  ctx.lineWidth = 3.8;
  for (let bx = -66; bx <= 66; bx += 22) {
    ctx.beginPath();
    ctx.moveTo(bx, -8);
    ctx.lineTo(bx, 28);
    ctx.stroke();
  }
  ctx.strokeStyle = '#73533e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-84, 12);
  ctx.lineTo(84, 12);
  ctx.stroke();

  ctx.restore();
}

export function bakeArenaCourtyard(halfW: number, halfH: number): BakedCourtyard {
  const padX = 240;
  const padTop = 180;
  const padBottom = 160;
  const worldW = halfW * 2 + padX * 2;
  const worldH = halfH * 2 + padTop + padBottom;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(worldW * scale);
  canvas.height = Math.round(worldH * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { canvas, halfW, halfH, padX, padTop, padBottom };
  }

  ctx.scale(scale, scale);
  ctx.translate(halfW + padX, halfH + padTop);

  // 1. Full-bleed outer sunlit limestone terrace base
  const outerW = halfW + padX;
  const outerH = halfH + Math.max(padTop, padBottom) + 30;
  const terraceGrad = ctx.createLinearGradient(-outerW, -outerH, outerW, outerH);
  terraceGrad.addColorStop(0, '#eee0c2');
  terraceGrad.addColorStop(0.5, '#d6bc95');
  terraceGrad.addColorStop(1, '#b49268');
  ctx.fillStyle = terraceGrad;
  ctx.fillRect(-halfW - padX, -halfH - padTop, worldW, worldH);

  // Subtle weathered ashlar blocks with natural tone variation
  const pH = 48;
  const pW = 78;
  for (let y = -halfH - padTop, r = 0; y < halfH + padBottom; y += pH, r += 1) {
    const off = (r % 2) * (pW * 0.5);
    for (let x = -halfW - padX - off, c = 0; x < halfW + padX; x += pW, c += 1) {
      const jit = (detHash(r * 131 + c * 67 + 3) - 0.5) * 14;
      ctx.fillStyle = mixRgb(218, 193, 155, jit, jit * 0.85, jit * 0.6);
      ctx.fillRect(x + 1, y + 1, pW - 2, pH - 2);
      ctx.strokeStyle = 'rgba(110, 78, 48, 0.2)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, y, pW, pH);
    }
  }

  // Terracotta pergola trellises casting slatted afternoon shadows across outer promenade
  drawPergolaCorner(ctx, -halfW - padX + 42, -halfH - padTop + 42, 118, 112);
  drawPergolaCorner(ctx, halfW + padX - 160, halfH + padBottom - 148, 118, 108);

  // Outer perimeter sunlit Mediterranean terracotta barrel-tile roof eaves + soft drop shadows
  ctx.fillStyle = 'rgba(36, 20, 10, 0.22)';
  ctx.fillRect(-halfW - padX + 40, -halfH - padTop + 38, worldW - 80, 14);
  drawTerracottaRoofBand(ctx, -halfW - padX - 8, -halfH - padTop - 8, worldW + 16, 48, false);
  drawTerracottaRoofBand(ctx, -halfW - padX - 8, -halfH - padTop + 40, 48, worldH - 40, true);
  drawTerracottaRoofBand(ctx, halfW + padX - 40, -halfH - padTop + 40, 48, worldH - 40, true);
  drawTerracottaRoofBand(ctx, -halfW - padX - 8, halfH + padBottom - 40, worldW + 16, 48, false);

  const wall = 28;

  // 2. Turquoise Aqueduct Water Canal surrounding the entire raised arena courtyard
  drawAqueductWaterFrame(ctx, halfW, halfH, wall);

  // 3. Soft grounded shadow cast by raised arena parapet across water rim
  ctx.fillStyle = 'rgba(14, 42, 48, 0.44)';
  ctx.beginPath();
  ctx.roundRect(
    -halfW - wall + 12,
    -halfH - wall + 14,
    (halfW + wall) * 2,
    (halfH + wall) * 2,
    18,
  );
  ctx.fill();

  // 4. Stepped carved limestone parapet framing sunken courtyard
  const wallGrad = ctx.createLinearGradient(
    -halfW - wall,
    -halfH - wall,
    halfW + wall,
    halfH + wall,
  );
  wallGrad.addColorStop(0, '#f0e3c9');
  wallGrad.addColorStop(0.5, '#c9ab84');
  wallGrad.addColorStop(1, '#8c6b4c');
  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = '#311d11';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-halfW - wall, -halfH - wall, (halfW + wall) * 2, (halfH + wall) * 2, 16);
  ctx.fill();
  ctx.stroke();

  // Parapet stone block masonry seams & sculptural buttress caps
  ctx.strokeStyle = 'rgba(58, 34, 18, 0.34)';
  ctx.lineWidth = 1.5;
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
  // Subtle carved buttress piers anchoring parapet midpoints
  for (const bx of [-280, 280]) {
    for (const by of [-halfH - wall + 6, halfH + 4]) {
      ctx.fillStyle = '#d9c29e';
      ctx.strokeStyle = '#331d11';
      ctx.lineWidth = 1.4;
      ctx.fillRect(bx - 16, by, 32, 18);
      ctx.strokeRect(bx - 16, by, 32, 18);
    }
  }

  // Sunlit cream rim ridge along parapet crown
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-halfW - wall + 3, -halfH - wall + 3, (halfW + wall) * 2 - 6, (halfH + wall) * 2 - 6, 14);
  ctx.stroke();

  // Warm inlaid terracotta coping lip collar
  ctx.strokeStyle = '#9c5234';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(-halfW - 5, -halfH - 5, (halfW + 5) * 2, (halfH + 5) * 2, 11);
  ctx.stroke();

  // 5. Recessed Combat Floor — Rich Sunlit Kiln-Sienna Terracotta Courtyard!
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 9);
  ctx.clip();

  ctx.fillStyle = '#7c4a33'; // Softer warm mortar clay base
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  const tileW = 68;
  const tileH = 58;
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
      const sunBias = -(nx * 0.36 + ny * 0.52) * 16;
      const jitter = (h1 - 0.5) * 10;
      const isSandTile = h3 > 0.85 && Math.abs(nx) > 0.16;
      // Slightly calmer, cohesive terracotta-sandstone harmony so figures pop hard!
      const baseR = isSandTile ? 168 : 154;
      const baseG = isSandTile ? 118 : 98;
      const baseB = isSandTile ? 85 : 68;

      const dr = sunBias + jitter + (h2 - 0.5) * 5;
      const dg = sunBias * 0.72 + jitter * 0.6;
      const db = sunBias * 0.5 + jitter * 0.42;

      const inset = 1.0;
      const fx = tx + inset;
      const fy = ty + inset;
      const rw = tileW - inset * 2;
      const rh = tileH - inset * 2;

      const tileGrad = ctx.createLinearGradient(fx, fy, fx + rw, fy + rh);
      tileGrad.addColorStop(0, mixRgb(baseR, baseG, baseB, dr + 5, dg + 4, db + 3));
      tileGrad.addColorStop(1, mixRgb(baseR, baseG, baseB, dr - 5, dg - 4, db - 3));
      ctx.fillStyle = tileGrad;
      ctx.beginPath();
      ctx.roundRect(fx, fy, rw, rh, 2.5);
      ctx.fill();

      // Delicate sunlit hand-laid bevel glint
      ctx.strokeStyle = 'rgba(255, 234, 200, 0.12)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(fx + 2, fy + rh - 2);
      ctx.lineTo(fx + 2, fy + 1.5);
      ctx.lineTo(fx + rw - 2, fy + 1.5);
      ctx.stroke();

      // Fine clay speckle grain
      for (let s = 0; s < 3; s += 1) {
        const sx = detHash(r * 991 + c * 151 + s * 37);
        const sy = detHash(r * 641 + c * 281 + s * 53);
        ctx.fillStyle = s === 0 ? 'rgba(255, 232, 196, 0.08)' : 'rgba(56, 26, 14, 0.09)';
        ctx.beginPath();
        ctx.arc(fx + 6 + sx * (rw - 12), fy + 6 + sy * (rh - 12), 1.0 + (s % 2) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      if (detHash(r * 733 + c * 211 + 7) > 0.91) {
        ctx.strokeStyle = 'rgba(54, 26, 14, 0.2)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        const cx0 = fx + rw * (0.22 + h1 * 0.5);
        ctx.moveTo(cx0, fy + 2);
        ctx.lineTo(cx0 + (h2 - 0.5) * 14, fy + rh * 0.5);
        ctx.lineTo(cx0 + (h1 - 0.5) * 18, fy + rh * 0.85);
        ctx.stroke();
      }
    }
  }

  // 5b. Subtle worn sandstone foot-paths linking Center -> Kilns -> Pillars -> Northern Gatehouse!
  ctx.save();
  ctx.strokeStyle = 'rgba(222, 192, 150, 0.2)';
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -halfH + 10);
  ctx.lineTo(0, 210);
  ctx.moveTo(-320, -165);
  ctx.lineTo(0, 0);
  ctx.lineTo(320, -165);
  ctx.moveTo(-170, 0);
  ctx.lineTo(170, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(248, 226, 190, 0.14)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([9, 10]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 5c. Subtle carved perimeter floor frame line giving Hearthstone-board craft!
  ctx.strokeStyle = 'rgba(242, 218, 178, 0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-halfW + 18, -halfH + 34, (halfW - 18) * 2, halfH * 2 - 52);

  // 6. Central Inlaid Sun-Compass & Cobalt/Turquoise Pottery Rosette (calm & recessed!)
  ctx.save();
  ctx.fillStyle = 'rgba(232, 200, 152, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, 134, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(248, 226, 188, 0.3)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 134, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle alternating cobalt & turquoise mosaic wheel-band
  for (let i = 0; i < 16; i += 1) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = a0 + (Math.PI * 2) / 32;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(34, 105, 168, 0.24)' : 'rgba(42, 148, 150, 0.22)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 122, a0, a1);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(245, 222, 186, 0.18)';
  ctx.lineWidth = 2;
  for (const rot of [0, Math.PI / 4]) {
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeRect(-78, -78, 156, 156);
    ctx.restore();
  }
  // Subtle inner ceramic lotus star
  ctx.fillStyle = 'rgba(238, 212, 172, 0.1)';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const rad = i % 2 === 0 ? 58 : 30;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 7. Soft corner moss tufts strictly hugging far parapet grout (zero floor clutter)
  for (const [cx0, cy0, sx, sy] of [
    [-halfW + 10, -halfH + 28, 1, 1],
    [halfW - 10, -halfH + 28, -1, 1],
    [-halfW + 10, halfH - 10, 1, -1],
    [halfW - 10, halfH - 10, -1, -1],
  ] as const) {
    for (let m = 0; m < 4; m += 1) {
      ctx.fillStyle = m % 2 === 0 ? 'rgba(66, 98, 52, 0.34)' : 'rgba(98, 130, 68, 0.28)';
      ctx.beginPath();
      ctx.ellipse(
        cx0 + sx * (m * 7 + 4),
        cy0 + sy * (detHash(m * 31 + cx0) * 8),
        6 + (m % 2) * 3,
        3.5,
        0.3 * sx,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // 8. 2.5D Vertical North Inner Wall Face + parapet directional morning shadows
  const northWallH = 22;
  const nwGrad = ctx.createLinearGradient(0, -halfH, 0, -halfH + northWallH);
  nwGrad.addColorStop(0, '#856548');
  nwGrad.addColorStop(0.5, '#684c35');
  nwGrad.addColorStop(1, '#472f1f');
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

  // Soft directional ambient occlusion hugging top & left walls + buttress shadows
  const topAO = ctx.createLinearGradient(0, -halfH + northWallH, 0, -halfH + northWallH + 40);
  topAO.addColorStop(0, 'rgba(34, 15, 8, 0.38)');
  topAO.addColorStop(1, 'rgba(34, 15, 8, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(-halfW, -halfH + northWallH, halfW * 2, 40);

  const leftAO = ctx.createLinearGradient(-halfW, 0, -halfW + 38, 0);
  leftAO.addColorStop(0, 'rgba(34, 15, 8, 0.3)');
  leftAO.addColorStop(1, 'rgba(34, 15, 8, 0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(-halfW, -halfH, 38, halfH * 2);

  // Subtle sunlit warm pool washing from upper-left across center stage
  const sunWash = ctx.createRadialGradient(
    -halfW * 0.56,
    -halfH * 0.64,
    24,
    -halfW * 0.14,
    -halfH * 0.1,
    halfW * 1.42,
  );
  sunWash.addColorStop(0, 'rgba(255, 244, 206, 0.24)');
  sunWash.addColorStop(0.55, 'rgba(255, 232, 182, 0.07)');
  sunWash.addColorStop(1, 'rgba(38, 18, 10, 0.14)');
  ctx.fillStyle = sunWash;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  ctx.restore();

  // Dark crisp stone floor lip framing arena inner wall
  ctx.strokeStyle = '#2b170f';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 9);
  ctx.stroke();

  // Subtle inlaid corner ceramic compass tiles inside courtyard bounds
  ctx.save();
  const cOffX = halfW - 64;
  const cOffY = halfH - 52;
  for (const [mx, my] of [
    [-cOffX, -cOffY],
    [cOffX, -cOffY],
    [-cOffX, cOffY],
    [cOffX, cOffY],
  ] as const) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = 'rgba(226, 204, 170, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(38, 128, 140, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(18, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 226, 194, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 9. Monumental Northern Boss Gatehouse
  drawNorthernGatehouse(ctx, halfH, wall);

  // 10. Corner Cistern Planters
  drawCornerCisternPlanter(ctx, -halfW - 14, -halfH - 14, 101);
  drawCornerCisternPlanter(ctx, halfW + 14, -halfH - 14, 202);
  drawCornerCisternPlanter(ctx, -halfW - 14, halfH + 14, 303);
  drawCornerCisternPlanter(ctx, halfW + 14, halfH + 14, 404);

  // 11. Varied Outer Mediterranean Flora & Props (cypress spires + olive trees + water troughs + amphorae!)
  drawCypressSpire(ctx, -halfW - 134, -halfH + 4, 88, 22, 601);
  drawCypressSpire(ctx, halfW + 134, -halfH + 8, 92, 23, 602);
  drawCypressSpire(ctx, -halfW - 142, halfH + 58, 76, 19, 603);
  drawCypressSpire(ctx, halfW + 142, halfH + 54, 80, 20, 604);

  drawGnarledOliveTree(ctx, -halfW - 118, -110, 30, 501);
  drawGnarledOliveTree(ctx, halfW + 118, 128, 32, 502);
  drawGnarledOliveTree(ctx, -halfW - 126, 208, 28, 503);
  drawGnarledOliveTree(ctx, halfW + 124, -192, 28, 504);

  drawOuterWaterTrough(ctx, -halfW - 122, 96, true);
  drawOuterWaterTrough(ctx, halfW + 122, -92, true);

  drawAmphoraCluster(ctx, -halfW - 122, 148, 701);
  drawAmphoraCluster(ctx, halfW + 118, 190, 702);
  drawAmphoraCluster(ctx, -halfW - 126, -182, 703);
  drawAmphoraCluster(ctx, halfW + 124, -142, 704);

  return { canvas, halfW, halfH, padX, padTop, padBottom };
}

export function drawOuterLimestoneBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const outerGrad = ctx.createLinearGradient(0, 0, w, h);
  outerGrad.addColorStop(0, '#c26c42');
  outerGrad.addColorStop(0.5, '#9d4f30');
  outerGrad.addColorStop(1, '#682e1a');
  ctx.fillStyle = outerGrad;
  ctx.fillRect(0, 0, w, h);
}

export function drawAnimatedCanalShimmer(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  tick: number,
): void {
  const wall = 28;
  const canalMid = 28;
  const ix = halfW + wall + 4 + canalMid;
  const iy = halfH + wall + 4 + canalMid;
  ctx.save();
  ctx.lineCap = 'round';
  // Left & right lengthwise organic curved ripples + sunlit glints
  for (let i = 0; i < 6; i += 1) {
    const sy = -halfH + 54 + ((i * 108 + tick * 0.42) % (halfH * 2 - 108));
    if (Math.abs(sy) < 60) continue;
    const wave = Math.sin(tick * 0.05 + i * 1.3) * 4;
    ctx.strokeStyle = 'rgba(226, 255, 252, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-ix + wave * 0.6 - 5, sy - 14);
    ctx.quadraticCurveTo(-ix + wave * 0.6 + 5, sy, -ix + wave * 0.6 - 5, sy + 14);
    ctx.moveTo(ix - wave * 0.6 + 5, sy - 14);
    ctx.quadraticCurveTo(ix - wave * 0.6 - 5, sy, ix - wave * 0.6 + 5, sy + 14);
    ctx.stroke();
  }
  // Top & bottom gentle caustic arcs + rare floating olive leaves
  for (let i = 0; i < 7; i += 1) {
    const sx = -halfW + 46 + ((i * 136 + tick * 0.48) % (halfW * 2 - 92));
    const wave = Math.sin(tick * 0.045 + i * 1.7) * 3.5;
    ctx.strokeStyle = 'rgba(226, 255, 252, 0.28)';
    ctx.lineWidth = 1.5;
    if (Math.abs(sx) > 128) {
      ctx.beginPath();
      ctx.moveTo(sx - 18, -iy + wave * 0.5);
      ctx.quadraticCurveTo(sx, -iy + wave * 0.5 - 4.5, sx + 18, -iy + wave * 0.5);
      ctx.stroke();
    }
    if (Math.abs(sx) > 78) {
      ctx.beginPath();
      ctx.moveTo(sx - 18, iy - wave * 0.5);
      ctx.quadraticCurveTo(sx, iy - wave * 0.5 + 4.5, sx + 18, iy - wave * 0.5);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(176, 206, 132, 0.68)';
        ctx.beginPath();
        ctx.ellipse(sx, iy + wave * 0.4 + 4, 4.2, 1.8, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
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
  ctx.save();
  for (let i = 0; i < 14; i += 1) {
    const seedX = detHash(i * 197 + 5) * 2 - 1;
    const seedY = detHash(i * 317 + 19) * 2 - 1;
    const speed = 0.008 + detHash(i * 421 + 3) * 0.009;
    const phase = i * 1.37;
    const x =
      (((seedX * halfW + tick * (0.28 + (i % 3) * 0.08)) % (halfW * 2)) + halfW * 2) %
        (halfW * 2) -
      halfW;
    const y = seedY * halfH * 0.88 + Math.sin(tick * speed + phase) * 14;
    const alpha = 0.14 + 0.09 * Math.sin(tick * 0.025 + phase);
    const r = 1.6 + (i % 3) * 0.8;
    ctx.fillStyle = `rgba(255, 246, 214, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 7; i += 1) {
    const base = detHash(i * 521 + 11) * 2 - 1;
    const x =
      (((base * (halfW + 80) + tick * (0.45 + (i % 2) * 0.22)) % (halfW * 2 + 160)) +
        (halfW * 2 + 160)) %
        (halfW * 2 + 160) -
      halfW -
      80;
    const y =
      -halfH + 40 + detHash(i * 613 + 7) * (halfH * 1.75) + Math.sin(tick * 0.02 + i * 2.1) * 18;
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
