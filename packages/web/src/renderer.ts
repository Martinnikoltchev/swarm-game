import type { RenderState } from '@sunglaze/sim-core';

const WORLD_PADDING = 52;

function drawFloor(
  ctx: CanvasRenderingContext2D,
  halfW: number,
  halfH: number,
  elapsedSec: number,
): void {
  // Outer carved limestone courtyard ledge.
  ctx.fillStyle = '#a98c69';
  ctx.fillRect(-halfW - 26, -halfH - 26, (halfW + 26) * 2, (halfH + 26) * 2);

  // Inner cast rim shadow (sun from top-left).
  ctx.fillStyle = '#4e271a';
  ctx.fillRect(-halfW - 6, -halfH - 6, (halfW + 6) * 2, (halfH + 6) * 2);

  // Darker kiln-baked terracotta floor (Tier 5: low-noise so bright units & crimson cues pop).
  ctx.fillStyle = '#753d28';
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  const tileSize = 60;
  for (let y = -halfH; y < halfH; y += tileSize) {
    for (let x = -halfW; x < halfW; x += tileSize) {
      const ix = Math.floor((x + halfW) / tileSize);
      const iy = Math.floor((y + halfH) / tileSize);
      const alt = ((ix + iy) & 1) === 0;
      const hash = ((ix * 73 + iy * 139) & 15) / 15;
      ctx.fillStyle = alt
        ? `rgba(132, 70, 44, ${0.42 + hash * 0.16})`
        : `rgba(98, 48, 30, ${0.42 + hash * 0.18})`;
      ctx.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
    }
  }

  // Subtle kiln-ring courtyard motif engraved into center terracotta.
  ctx.save();
  ctx.strokeStyle = 'rgba(222, 189, 149, 0.16)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(54, 24, 16, 0.34)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Soft sunlit wash from upper-left to ground the daylight Mediterranean tone.
  const sunShift = Math.sin(elapsedSec * 0.25) * 14;
  const sunGrad = ctx.createLinearGradient(-halfW + sunShift, -halfH, halfW, halfH);
  sunGrad.addColorStop(0, 'rgba(255, 232, 184, 0.16)');
  sunGrad.addColorStop(0.55, 'rgba(255, 224, 170, 0.03)');
  sunGrad.addColorStop(1, 'rgba(32, 14, 10, 0.2)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  // Inner chamfered stone border lip.
  ctx.strokeStyle = '#d3be9c';
  ctx.lineWidth = 3;
  ctx.strokeRect(-halfW - 1, -halfH - 1, halfW * 2 + 2, halfH * 2 + 2);
}

function drawChorusBeam(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const hero = state.hero;
  const ordered = state.guardians;
  if (ordered.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  const drawPartialSegment = (
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    frac: number,
    strokeStyle: string,
    lineWidth: number,
  ): void => {
    ctx.strokeStyle = 'rgba(246, 241, 230, 0.14)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    ctx.setLineDash([]);

    if (frac <= 0) return;
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    const steps = 16;
    const maxStep = Math.max(1, Math.ceil(steps * frac));
    for (let s = 1; s <= maxStep; s += 1) {
      const t = Math.min(frac, s / steps);
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  const g1 = ordered[0];
  if (g1) {
    const midX = (hero.x + g1.x) * 0.5;
    const midY = (hero.y + g1.y) * 0.5;
    drawPartialSegment(
      hero.x,
      hero.y,
      midX,
      midY,
      g1.x,
      g1.y,
      g1.chargeFraction,
      state.chorus.fullReady
        ? 'rgba(255, 247, 214, 0.88)'
        : g1.lit
          ? 'rgba(246, 238, 216, 0.72)'
          : 'rgba(255, 232, 178, 0.48)',
      state.chorus.fullReady ? 5 : 3.5,
    );
  }

  for (let i = 1; i < ordered.length; i += 1) {
    const prev = ordered[i - 1];
    const g = ordered[i];
    if (!prev || !g) continue;
    // Bow the 1->2 Chorus ribbon gently outside the Hero silhouette so order reads cleanly.
    const dx = g.x - prev.x;
    const dy = g.y - prev.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const midX = (prev.x + g.x) * 0.5 + nx * 42;
    const midY = (prev.y + g.y) * 0.5 + ny * 42;
    drawPartialSegment(
      prev.x,
      prev.y,
      midX,
      midY,
      g.x,
      g.y,
      g.chargeFraction,
      state.chorus.fullReady
        ? 'rgba(255, 247, 214, 0.88)'
        : g.lit
          ? 'rgba(246, 238, 216, 0.72)'
          : 'rgba(255, 232, 178, 0.48)',
      state.chorus.fullReady ? 5 : 3.5,
    );
  }

  ctx.restore();
}

function drawBursts(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (let i = 0; i < state.bursts.length; i += 1) {
    const b = state.bursts[i];
    if (!b) continue;
    const alpha = Math.max(0, 1 - b.progress);
    const ease = 1 - Math.pow(1 - b.progress, 2);

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.globalAlpha = alpha;

    if (b.kind === 'hero-pulse') {
      const r = b.range * (0.45 + ease * 0.55);
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 8 * (1 - b.progress * 0.65);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (b.kind === 'bulwark-arc') {
      const r = b.range * (0.55 + ease * 0.45);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = alpha * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, -b.halfArc, b.halfArc);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = alpha * 0.92;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 10 * (1 - b.progress * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, -b.halfArc, b.halfArc);
      ctx.stroke();
    } else {
      const len = b.range * (0.6 + ease * 0.4);
      const halfW = b.width * 0.55 * (1 - b.progress * 0.5);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.moveTo(0, -halfW * 0.5);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, halfW * 0.5);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.92, 0);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (let i = 0; i < state.pickups.length; i += 1) {
    const p = state.pickups[i];
    if (!p) continue;
    const scale = 0.92 + p.pulse * 0.2;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(30, 14, 10, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm apricot-copper clay shard (keeps gold reserved exclusively for future Gild-Fusing).
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#e58e4c';
    ctx.strokeStyle = '#fff3e2';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.strokeRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  }
}

function drawEnemies(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (let i = 0; i < state.enemies.length; i += 1) {
    const e = state.enemies[i];
    if (!e) continue;

    ctx.save();
    ctx.translate(e.x, e.y);

    // Contact shadow.
    ctx.fillStyle = 'rgba(26, 12, 8, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, e.radius * 0.65, e.radius * 0.95, e.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp crimson danger ring when pressing near the Hero.
    if (e.nearHero) {
      ctx.strokeStyle = 'rgba(230, 57, 70, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(e.facing + Math.PI * 0.5);

    // Matte dark horned silhouette contrasting cleanly against sunlit terracotta.
    ctx.fillStyle = e.hitFlash > 0 ? '#fff5eb' : '#2c2225';
    ctx.strokeStyle = e.hitFlash > 0 ? '#e63946' : '#f1d5c6';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    const r = e.radius;
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 0.92, -r * 0.25);
    ctx.lineTo(r * 0.68, r * 0.9);
    ctx.lineTo(0, r * 0.52);
    ctx.lineTo(-r * 0.68, r * 0.9);
    ctx.lineTo(-r * 0.92, -r * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson eye/core danger cue.
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.arc(0, -r * 0.08, r * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawGuardians(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (let i = 0; i < state.guardians.length; i += 1) {
    const g = state.guardians[i];
    if (!g) continue;
    const kick = g.recoil * 7;
    const ox = -Math.cos(g.aimAngle) * kick;
    const oy = -Math.sin(g.aimAngle) * kick;

    ctx.save();
    ctx.translate(g.x + ox, g.y + oy);

    // Shadow.
    ctx.fillStyle = 'rgba(26, 12, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chorus lit halo (pure ivory-cream, NOT gilded merge trim).
    if (g.lit) {
      ctx.strokeStyle = state.chorus.fullReady
        ? 'rgba(255, 248, 220, 0.95)'
        : 'rgba(246, 238, 214, 0.72)';
      ctx.lineWidth = state.chorus.fullReady ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 20 + (state.chorus.fullReady ? 2 : 0), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(g.aimAngle);

    ctx.fillStyle = g.glazeColor;
    ctx.strokeStyle = '#f4ece0';
    ctx.lineWidth = 2.2;

    if (g.role === 'bulwark') {
      // Rigid-jointed broad ceramic shield guardian (Cobalt).
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(5, -14);
      ctx.lineTo(-12, -10);
      ctx.lineTo(-12, 10);
      ctx.lineTo(5, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Side pauldrons (rigid segmented silhouette).
      ctx.fillStyle = '#3874b5';
      ctx.fillRect(-5, -16, 8, 5);
      ctx.fillRect(-5, 11, 8, 5);
    } else {
      // Rigid-jointed sleek twin-prong lance guardian (Plum).
      ctx.beginPath();
      ctx.moveTo(19, 0);
      ctx.lineTo(-6, -12);
      ctx.lineTo(-14, -5);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-14, 5);
      ctx.lineTo(-6, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Open translucent glaze-core socket foreshadowing future Payload Slotting.
    ctx.fillStyle = g.lit ? '#fff6dc' : 'rgba(28, 20, 22, 0.65)';
    ctx.beginPath();
    ctx.arc(-1, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Small crisp slot order numeral ("1" / "2") underneath so line order reads without tooltips.
    ctx.save();
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#35211a';
    ctx.beginPath();
    ctx.arc(g.x, g.y + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = g.lit ? '#fff6dc' : '#cbb9a4';
    ctx.fillText(String(g.slotIndex + 1), g.x, g.y + 20.5);
    ctx.restore();
  }
}

function drawHero(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const h = state.hero;
  ctx.save();
  ctx.translate(h.x, h.y);

  // Drop shadow.
  ctx.fillStyle = 'rgba(24, 10, 8, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, h.radius * 0.72, h.radius * 1.1, h.radius * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tier 1 readability halo — easiest thing on screen to find in a crowd.
  ctx.strokeStyle = state.chorus.fullReady
    ? 'rgba(255, 248, 222, 0.85)'
    : 'rgba(246, 241, 230, 0.42)';
  ctx.lineWidth = state.chorus.fullReady ? 3 : 2;
  ctx.beginPath();
  ctx.arc(0, 0, h.radius + 7 + h.strikeFlash * 5, 0, Math.PI * 2);
  ctx.stroke();

  if (h.invulnerable && Math.floor(state.tick / 4) % 2 === 0) {
    ctx.globalAlpha = 0.62;
  }

  ctx.rotate(h.facing);

  // Main glazed celadon-ivory kiln warden silhouette (white ceramic flash on hit keeps red strictly for threats).
  ctx.fillStyle = h.hitFlash > 0 ? '#fff6ea' : '#3e938a';
  ctx.strokeStyle = h.hitFlash > 0 ? '#261411' : '#f6f1e6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Expressive directional ceramic crest pointing forward.
  ctx.fillStyle = '#f6f1e6';
  ctx.beginPath();
  ctx.moveTo(h.radius + 6, 0);
  ctx.lineTo(4, -7);
  ctx.lineTo(7, 0);
  ctx.lineTo(4, 7);
  ctx.closePath();
  ctx.fill();

  // Center ivory cap medallion.
  ctx.fillStyle = '#f6f1e6';
  ctx.beginPath();
  ctx.arc(-2, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // Visible dark ceramic crack fissures radiating across Hero body as cracks climb.
  if (h.cracks > 0) {
    ctx.strokeStyle = '#261411';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    const r = h.radius - 1;
    const crackPaths: Array<Array<[number, number]>> = [
      [[0, 0], [-6, -7], [-12, -10]],
      [[0, 0], [-7, 5], [-13, 8]],
      [[2, -2], [8, -11], [11, -13]],
      [[2, 2], [9, 10], [12, 12]],
    ];
    const count = Math.min(h.cracks, crackPaths.length);
    for (let i = 0; i < count; i += 1) {
      const pts = crackPaths[i];
      if (!pts || pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (let j = 1; j < pts.length; j += 1) {
        ctx.lineTo(pts[j]![0], pts[j]![1]);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, state: RenderState): void {
  for (let i = 0; i < state.particles.length; i += 1) {
    const p = state.particles[i];
    if (!p) continue;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.id * 0.7);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
    ctx.restore();
  }
}

export function renderCourtyard(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  const worldW = (state.arenaHalfW + WORLD_PADDING) * 2;
  const worldH = (state.arenaHalfH + WORLD_PADDING) * 2;
  const scale = Math.min(width / worldW, height / worldH);

  // Outer warm stone apron background inside canvas.
  ctx.fillStyle = '#9e8261';
  ctx.fillRect(0, 0, width, height);

  // Purely cosmetic shake offset derived from deterministic decaying scalar.
  const shakeX = Math.sin(state.tick * 1.9) * state.screenShake * 0.65;
  const shakeY = Math.cos(state.tick * 2.3) * state.screenShake * 0.65;

  ctx.translate(width * 0.5 + shakeX, height * 0.5 + shakeY);
  ctx.scale(scale, scale);

  drawFloor(ctx, state.arenaHalfW, state.arenaHalfH, state.elapsedSec);
  drawChorusBeam(ctx, state);
  drawPickups(ctx, state);
  drawBursts(ctx, state);
  drawEnemies(ctx, state);
  drawGuardians(ctx, state);
  drawHero(ctx, state);
  drawParticles(ctx, state);

  ctx.restore();
}
