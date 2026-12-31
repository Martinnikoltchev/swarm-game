import type { RenderState } from '@game/sim-core';

const GLAZE_PALETTE = {
  cobalt: {
    body: '#2265ad',
    shade: '#164376',
    highlight: '#5ca0e8',
  },
  celadon: {
    body: '#2f9b84',
    shade: '#1c6b5b',
    highlight: '#6cd1ba',
  },
} as const;

/**
 * Pure renderer consuming ONLY `RenderState` snapshots.
 * Implements SUNGLAZE's sunlit Mediterranean kiln-craft hierarchy:
 * - Darker kiln-baked terracotta floor (low noise, zero persistent puddles)
 * - White glaze as accent trim only; NO mundane gold trim on units
 * - Luminous ivory-amber Chorus light traveling Hero -> Slot 1 -> Slot 2
 * - High-contrast crimson danger rings and dark obsidian-umber enemies
 */
export class SunlitArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 960;
  private cssHeight = 600;

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    this.ctx = context;
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || this.canvas.clientWidth || 960));
    const height = Math.max(240, Math.floor(rect.height || this.canvas.clientHeight || 600));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssWidth = width;
    this.cssHeight = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;

    ctx.clearRect(0, 0, w, h);

    // Warm sunlit outer courtyard limestone backdrop
    const outerGrad = ctx.createLinearGradient(0, 0, w, h);
    outerGrad.addColorStop(0, '#d8c29f');
    outerGrad.addColorStop(0.55, '#c7ae89');
    outerGrad.addColorStop(1, '#ae926e');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, w, h);

    const arenaW = state.arena.halfWidth * 2;
    const arenaH = state.arena.halfHeight * 2;
    const padX = 56;
    const padY = 46;
    const scale = Math.min((w - padX * 2) / arenaW, (h - padY * 2) / arenaH);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);

    this.drawArenaFloor(ctx, state.arena.halfWidth, state.arena.halfHeight);
    this.drawTelegraphs(ctx, state);
    this.drawChorusConduit(ctx, state);
    this.drawSwarmers(ctx, state);
    this.drawGuardians(ctx, state);
    this.drawHero(ctx, state);
    this.drawBursts(ctx, state);

    ctx.restore();
  }

  private drawArenaFloor(
    ctx: CanvasRenderingContext2D,
    halfW: number,
    halfH: number,
  ): void {
    const wall = 26;

    // Ground drop shadow cast by stepped kiln terrace wall toward bottom-right
    ctx.fillStyle = 'rgba(69, 39, 23, 0.30)';
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 12, -halfH - wall + 14, (halfW + wall) * 2, (halfH + wall) * 2, 22);
    ctx.fill();

    // Weathered limestone terrace parapet
    const wallGrad = ctx.createLinearGradient(-halfW - wall, -halfH - wall, halfW + wall, halfH + wall);
    wallGrad.addColorStop(0, '#cab291');
    wallGrad.addColorStop(0.5, '#a88c6c');
    wallGrad.addColorStop(1, '#7d6349');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall, -halfH - wall, (halfW + wall) * 2, (halfH + wall) * 2, 20);
    ctx.fill();

    // Crisp sun-lit outer edge rim
    ctx.strokeStyle = 'rgba(255, 245, 222, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 2, -halfH - wall + 2, (halfW + wall) * 2 - 4, (halfH + wall) * 2 - 4, 18);
    ctx.stroke();

    // Stepped kiln-brick corner bollards (invented craft architecture, no Greek columns)
    const corners: Array<[number, number]> = [
      [-halfW - 10, -halfH - 10],
      [halfW + 10, -halfH - 10],
      [-halfW - 10, halfH + 10],
      [halfW + 10, halfH + 10],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#8b5138';
      ctx.beginPath();
      ctx.roundRect(cx - 18, cy - 18, 36, 36, 8);
      ctx.fill();
      ctx.strokeStyle = '#efe5d3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - 11, cy - 11, 22, 22, 5);
      ctx.stroke();
      ctx.fillStyle = '#5e3525';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm kiln-baked terracotta floor (bright enough for dark enemies near edges, rich enough for crimson rings)
    const floorGrad = ctx.createLinearGradient(-halfW, -halfH, halfW, halfH);
    floorGrad.addColorStop(0, '#8e573e');
    floorGrad.addColorStop(0.55, '#7c4934');
    floorGrad.addColorStop(1, '#683b29');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.fill();

    // Subtle inset wall shadow along northwest edges
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.clip();

    ctx.fillStyle = 'rgba(42, 20, 12, 0.20)';
    ctx.fillRect(-halfW, -halfH, halfW * 2, 12);
    ctx.fillRect(-halfW, -halfH, 12, halfH * 2);

    // Low-noise rectangular terracotta courtyard tiles
    ctx.strokeStyle = 'rgba(54, 28, 18, 0.28)';
    ctx.lineWidth = 1.4;
    const tileW = 80;
    const tileH = 64;
    for (let x = -halfW + tileW; x < halfW; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, -halfH);
      ctx.lineTo(x, halfH);
      ctx.stroke();
    }
    for (let y = -halfH + tileH; y < halfH; y += tileH) {
      ctx.beginPath();
      ctx.moveTo(-halfW, y);
      ctx.lineTo(halfW, y);
      ctx.stroke();
    }

    // Quiet sunlit kiln diamond medallion (distinct from circular strike AoE language)
    ctx.strokeStyle = 'rgba(240, 214, 178, 0.16)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -110);
    ctx.lineTo(136, 0);
    ctx.lineTo(0, 110);
    ctx.lineTo(-136, 0);
    ctx.closePath();
    ctx.stroke();

    // Subtle warm sunlight shaft gradient from top-left
    const sunWash = ctx.createRadialGradient(-halfW * 0.55, -halfH * 0.65, 20, -halfW * 0.3, -halfH * 0.3, halfW * 1.3);
    sunWash.addColorStop(0, 'rgba(255, 238, 196, 0.16)');
    sunWash.addColorStop(1, 'rgba(255, 238, 196, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

    ctx.restore();

    // Inner kiln-border rim
    ctx.strokeStyle = '#3f2217';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.stroke();
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const t of state.telegraphs) {
      // Anchored kiln brazier marker so dummy origin is legible even during cooldown
      ctx.fillStyle = '#3d2219';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = t.phase === 'cooldown' ? 'rgba(255, 84, 104, 0.72)' : '#ff465e';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      if (t.phase === 'cooldown') {
        ctx.save();
        ctx.setLineDash([7, 7]);
        ctx.strokeStyle = 'rgba(255, 76, 98, 0.50)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      if (t.phase === 'windup') {
        // High-contrast crimson danger ring (outer boundary + sweeping fill progress)
        ctx.fillStyle = 'rgba(218, 22, 54, 0.16)';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.fill();

        const innerR = Math.max(4, t.radius * t.progress01);
        ctx.fillStyle = `rgba(255, 46, 74, ${(0.18 + t.progress01 * 0.28).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, innerR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ff304d';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffd2d8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(t.x, t.y, innerR, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255, 68, 92, 0.44)';
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffe6ea';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
  }

  private drawChorusConduit(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const hero = state.hero;
    // Soft perimeter guide around Hero linking the 2 guardians
    for (const g of state.guardians) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(hero.x, hero.y);
      ctx.lineTo(g.x, g.y);
      if (g.lit) {
        ctx.strokeStyle = state.chorus.readyFull
          ? 'rgba(255, 244, 198, 0.78)'
          : 'rgba(255, 232, 166, 0.56)';
        ctx.lineWidth = state.chorus.readyFull ? 4 : 3;
      } else {
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = 'rgba(232, 214, 186, 0.28)';
        ctx.lineWidth = 2;
      }
      ctx.stroke();
      ctx.restore();
    }

    // Subtle bridge between Slot 1 -> Slot 2 when full Chorus is lit
    const g0 = state.guardians[0];
    const g1 = state.guardians[1];
    if (g0 && g1 && g0.lit && g1.lit) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 243, 192, 0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(g0.x, g0.y);
      ctx.lineTo(g1.x, g1.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSwarmers(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const s of state.swarmers) {
      // Ground shadow
      ctx.fillStyle = 'rgba(34, 16, 10, 0.40)';
      ctx.beginPath();
      ctx.ellipse(s.x + 2, s.y + 5, s.radius * 0.95, s.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      // Matte dark obsidian-umber carapace silhouette
      ctx.fillStyle = s.hitFlash01 > 0.2 ? '#ffe9d6' : '#2d201c';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = s.hpRatio < 1 ? '#e26a5a' : '#73564c';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp small crimson eye-notch pointing toward Hero
      const dx = state.hero.x - s.x;
      const dy = state.hero.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ex = s.x + (dx / dist) * (s.radius * 0.42);
      const ey = s.y + (dy / dist) * (s.radius * 0.42);
      ctx.fillStyle = '#ff4757';
      ctx.beginPath();
      ctx.arc(ex, ey, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGuardians(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      const palette = GLAZE_PALETTE[g.glaze];
      const pulseScale = 1 + g.pulse01 * 0.22;
      const r = g.radius * pulseScale;

      // Ground shadow
      ctx.fillStyle = 'rgba(32, 16, 10, 0.42)';
      ctx.beginPath();
      ctx.ellipse(g.x + 3, g.y + 7, r * 1.02, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous traveling Chorus halo (distinct from permanent gold trim)
      if (g.lit) {
        ctx.strokeStyle = state.chorus.readyFull ? '#fff6cf' : '#ffdf8c';
        ctx.lineWidth = state.chorus.readyFull ? 4 : 3;
        ctx.beginPath();
        ctx.arc(g.x, g.y, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rigid jointed ceramic crest body (angular shield/wing silhouette per guardian)
      ctx.save();
      ctx.translate(g.x, g.y);

      if (g.glaze === 'cobalt') {
        // Lion-Warden: broad hex-shield shoulders + angular ceramic mane crest
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.roundRect(-r * 0.96, -r * 0.85, r * 1.92, r * 1.7, 6);
        ctx.fill();
        ctx.fillStyle = palette.body;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.18);
        ctx.lineTo(r * 0.95, -r * 0.3);
        ctx.lineTo(r * 0.72, r * 0.88);
        ctx.lineTo(-r * 0.72, r * 0.88);
        ctx.lineTo(-r * 0.95, -r * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5efe4'; // White ceramic accent trim
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        // Crane-Warden: sleek diamond wing-plate ceramic silhouette
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.12);
        ctx.lineTo(r * 1.24, 2);
        ctx.lineTo(0, r * 0.98);
        ctx.lineTo(-r * 1.24, 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = palette.body;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.18);
        ctx.lineTo(r * 1.12, -2);
        ctx.lineTo(0, r * 0.84);
        ctx.lineTo(-r * 1.12, -2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5efe4';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Open translucent glaze-core socket (foreshadows payload slotting in v0.3)
      ctx.fillStyle = g.lit ? '#fff5c8' : '#263238';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.highlight;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Slot order numeral badge positioned cleanly outside the luminous Chorus halo
      const badgeY = r + 16;
      ctx.fillStyle = 'rgba(42, 22, 14, 0.78)';
      ctx.beginPath();
      ctx.arc(0, badgeY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8f2e7';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(g.slotIndex + 1), 0, badgeY + 0.5);

      ctx.restore();
    }
  }

  private drawHero(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const h = state.hero;
    const angle = Math.atan2(h.facingY, h.facingX);

    // Tier-1 readability ground locator ring (unmistakable player anchor)
    ctx.strokeStyle = state.chorus.readyFull
      ? 'rgba(255, 245, 204, 0.92)'
      : 'rgba(246, 240, 228, 0.72)';
    ctx.lineWidth = state.chorus.readyFull ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.radius + 9, 0, Math.PI * 2);
    ctx.stroke();

    // Soft elliptical ground shadow
    ctx.fillStyle = 'rgba(30, 15, 8, 0.44)';
    ctx.beginPath();
    ctx.ellipse(h.x + 3, h.y + 8, h.radius * 1.12, h.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(angle);

    // Crisp facing crest / kiln-lance pointer
    ctx.fillStyle = '#f6f0e6';
    ctx.beginPath();
    ctx.moveTo(h.radius + 14, 0);
    ctx.lineTo(h.radius - 4, -7);
    ctx.lineTo(h.radius - 4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#332018';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Hero rigid ceramic pauldrons & mantle (vermilion-accent artisan vs cool guardians)
    ctx.fillStyle = h.hitFlash01 > 0.2 ? '#ff6b6b' : '#b8422b';
    ctx.beginPath();
    ctx.roundRect(-h.radius * 0.92, -h.radius * 0.96, h.radius * 1.48, h.radius * 1.92, 9);
    ctx.fill();
    ctx.strokeStyle = '#f7f1e6';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Central ivory helm crest
    ctx.fillStyle = '#f7f1e6';
    ctx.beginPath();
    ctx.arc(2, 0, h.radius * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d4b78';
    ctx.beginPath();
    ctx.arc(4, 0, h.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawBursts(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const b of state.bursts) {
      const a = b.alpha01;
      ctx.save();
      if (b.kind === 'hero_strike') {
        ctx.strokeStyle = `rgba(255, 245, 206, ${(a * 0.95).toFixed(3)})`;
        ctx.lineWidth = 5 * a + 1.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 236, 174, ${(a * 0.16).toFixed(3)})`;
        ctx.fill();
      } else if (b.kind === 'guardian_strike') {
        // Snap arc from guardian perimeter position to its own target lane
        ctx.strokeStyle = `rgba(255, 248, 222, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 4 * a + 1;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();

        ctx.strokeStyle = `rgba(176, 238, 224, ${(a * 0.9).toFixed(3)})`;
        ctx.lineWidth = 3 * a + 1;
        ctx.beginPath();
        ctx.arc(b.targetX, b.targetY, b.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.kind === 'ring_impact') {
        ctx.strokeStyle = `rgba(255, 62, 86, ${(a * 0.9).toFixed(3)})`;
        ctx.lineWidth = 4 * a + 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = `rgba(255, 234, 210, ${(a * 0.85).toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
