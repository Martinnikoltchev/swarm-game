import type { RenderState } from '@game/sim-core';

const GLAZE_PALETTE = {
  cobalt: {
    body: '#2265ad',
    shade: '#164376',
    highlight: '#68b0f2',
  },
  celadon: {
    body: '#2f9b84',
    shade: '#1c6b5b',
    highlight: '#72dbc4',
  },
  ochre: {
    body: '#b45c1c',
    shade: '#7c3d11',
    highlight: '#e3904c',
  },
  plum: {
    body: '#793b7b',
    shade: '#502452',
    highlight: '#c483c6',
  },
} as const;

/**
 * Pure renderer consuming ONLY `RenderState` snapshots.
 * Merges PR #1's sunlit kiln-craft tabletop + corner pegs + medallions with PR #3's
 * bowed Chorus ribbon, dashed recharge tether, jagged white-outlined silhouettes,
 * dual-shape strike VFX, 3 distinct enemy roles, guardian cracks/reform, and Hero cracks.
 * ZERO mundane gold trim (molten gold reserved for v0.3 Gild-Fusing); Chorus light is ivory-amber.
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
    outerGrad.addColorStop(0, '#dac5a2');
    outerGrad.addColorStop(0.55, '#c7ae89');
    outerGrad.addColorStop(1, '#ae916c');
    ctx.fillStyle = outerGrad;
    ctx.fillRect(0, 0, w, h);

    const arenaW = state.arena.halfWidth * 2;
    const arenaH = state.arena.halfHeight * 2;
    const padX = 52;
    const padY = 42;
    const scale = Math.min((w - padX * 2) / arenaW, (h - padY * 2) / arenaH);

    ctx.save();
    ctx.translate(w / 2 + state.shake.x * scale, h / 2 + state.shake.y * scale);
    ctx.scale(scale, scale);

    this.drawArenaFloor(ctx, state.arena.halfWidth, state.arena.halfHeight);
    this.drawHazards(ctx, state);
    this.drawHeavyTelegraphs(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawChorusRibbon(ctx, state);
    }
    this.drawEnemies(ctx, state);
    this.drawGuardians(ctx, state);
    this.drawHero(ctx, state);
    this.drawBursts(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawGuardianBadges(ctx, state);
    }

    ctx.restore();
  }

  private drawArenaFloor(
    ctx: CanvasRenderingContext2D,
    halfW: number,
    halfH: number,
  ): void {
    const wall = 26;

    // Ground drop shadow cast by stepped kiln terrace wall toward bottom-right
    ctx.fillStyle = 'rgba(69, 39, 23, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 12, -halfH - wall + 14, (halfW + wall) * 2, (halfH + wall) * 2, 22);
    ctx.fill();

    // Weathered limestone terrace parapet
    const wallGrad = ctx.createLinearGradient(-halfW - wall, -halfH - wall, halfW + wall, halfH + wall);
    wallGrad.addColorStop(0, '#cbb392');
    wallGrad.addColorStop(0.5, '#a88c6c');
    wallGrad.addColorStop(1, '#7c6248');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall, -halfH - wall, (halfW + wall) * 2, (halfH + wall) * 2, 20);
    ctx.fill();

    // Crisp sun-lit outer edge rim
    ctx.strokeStyle = 'rgba(255, 246, 224, 0.56)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 2, -halfH - wall + 2, (halfW + wall) * 2 - 4, (halfH + wall) * 2 - 4, 18);
    ctx.stroke();

    // Stepped kiln-brick corner bollards (invented craft architecture, zero Greek columns)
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

    // Darker kiln-baked terracotta floor (low-noise so bright units & crimson rings pop)
    const floorGrad = ctx.createLinearGradient(-halfW, -halfH, halfW, halfH);
    floorGrad.addColorStop(0, '#8b533b');
    floorGrad.addColorStop(0.55, '#784531');
    floorGrad.addColorStop(1, '#633726');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.clip();

    // Inset wall shadow along northwest edges
    ctx.fillStyle = 'rgba(42, 20, 12, 0.22)';
    ctx.fillRect(-halfW, -halfH, halfW * 2, 12);
    ctx.fillRect(-halfW, -halfH, 12, halfH * 2);

    // Thin rectangular terracotta tile gridlines
    ctx.strokeStyle = 'rgba(54, 28, 18, 0.26)';
    ctx.lineWidth = 1.3;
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

    // Quiet sunlit diamond medallion inlay
    ctx.strokeStyle = 'rgba(240, 214, 178, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.lineTo(132, 0);
    ctx.lineTo(0, 108);
    ctx.lineTo(-132, 0);
    ctx.closePath();
    ctx.stroke();

    // Subtle warm sunlight wash from upper-left
    const sunWash = ctx.createRadialGradient(-halfW * 0.52, -halfH * 0.62, 24, -halfW * 0.25, -halfH * 0.25, halfW * 1.3);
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

  private drawHazards(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const hz of state.hazards) {
      const p = hz.progress01;

      // Subtle dashed ember arc linking active Thrower caster -> landing crimson ring
      if (hz.sourceX !== null && hz.sourceY !== null) {
        const mx = (hz.sourceX + hz.x) * 0.5;
        const my = (hz.sourceY + hz.y) * 0.5 - 32;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255, 70, 96, 0.58)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(hz.sourceX, hz.sourceY - 8);
        ctx.quadraticCurveTo(mx, my, hz.x, hz.y);
        ctx.stroke();
        ctx.restore();
      }

      // Outer crimson warning fill
      ctx.fillStyle = 'rgba(218, 22, 54, 0.14)';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();

      // Sweeping danger fill converging to rim
      const innerR = Math.max(4, hz.radius * p);
      ctx.fillStyle = `rgba(255, 42, 72, ${(0.18 + p * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, innerR, 0, Math.PI * 2);
      ctx.fill();

      // Outer base ring + bright radial fuse countdown arc
      ctx.strokeStyle = 'rgba(255, 47, 79, 0.45)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff2f4f';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      ctx.stroke();

      ctx.strokeStyle = '#ffe0e5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, innerR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawHeavyTelegraphs(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const e of state.enemies) {
      if (e.role !== 'heavy' || e.intent !== 'windup') continue;
      const p = e.windupProgress01;
      const aimAngle = Math.atan2(e.facingY, e.facingX);
      const halfArc = 0.72;
      const range = 175;

      // Shatter-swing crimson wedge aimed at the targeted guardian
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(aimAngle);

      ctx.fillStyle = `rgba(220, 20, 52, ${(0.16 + p * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range, -halfArc, halfArc);
      ctx.closePath();
      ctx.fill();

      // Advancing inner charge wedge
      ctx.fillStyle = 'rgba(255, 62, 86, 0.36)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, Math.max(12, range * p), -halfArc, halfArc);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ff2f4d';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range, -halfArc, halfArc);
      ctx.closePath();
      ctx.stroke();

      ctx.restore();

      // Lock tether to targeted guardian so the player instantly reads who is in danger
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(255, 76, 98, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.targetX, e.targetY);
      ctx.stroke();
      ctx.restore();

      // Ivory-amber breakable ring around Heavy when player's Chorus is full!
      if (e.interruptibleNow) {
        const pulse = 1 + Math.sin(state.tick * 0.32) * 0.08;
        ctx.save();
        ctx.strokeStyle = '#fff6cf';
        ctx.lineWidth = 3.8;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(e.x, e.y, (e.radius + 14) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawChorusRibbon(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const hero = state.hero;
    const standing = state.guardians.filter((g) => !g.shattered);
    if (standing.length === 0) return;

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
      // Dashed recharge tether always visible for crisp sequence readability
      ctx.save();
      ctx.strokeStyle = 'rgba(246, 241, 230, 0.22)';
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
      ctx.restore();

      if (frac <= 0.01) return;
      ctx.save();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'round';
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
      ctx.restore();
    };

    const g0 = standing[0]!;
    drawPartialSegment(
      hero.x,
      hero.y,
      (hero.x + g0.x) * 0.5,
      (hero.y + g0.y) * 0.5,
      g0.x,
      g0.y,
      g0.chargeFraction,
      state.chorus.readyFull
        ? 'rgba(255, 247, 214, 0.92)'
        : g0.lit
          ? 'rgba(255, 239, 186, 0.78)'
          : 'rgba(255, 232, 174, 0.55)',
      state.chorus.readyFull ? 5 : 3.5,
    );

    for (let i = 1; i < standing.length; i += 1) {
      const prev = standing[i - 1]!;
      const g = standing[i]!;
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
        state.chorus.readyFull
          ? 'rgba(255, 247, 214, 0.92)'
          : g.lit
            ? 'rgba(255, 239, 186, 0.78)'
            : 'rgba(255, 232, 174, 0.55)',
        state.chorus.readyFull ? 5 : 3.5,
      );
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const e of state.enemies) {
      const angle = Math.atan2(e.facingY, e.facingX);
      const r = e.radius;

      // Ground shadow
      ctx.fillStyle = 'rgba(30, 14, 9, 0.44)';
      ctx.beginPath();
      ctx.ellipse(e.x + 2, e.y + r * 0.42, r * 1.04, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.role === 'swarmer') {
        // Jagged obsidian-umber carapace with crisp white-outlined silhouette
        ctx.rotate(angle);
        ctx.fillStyle = e.hitFlash01 > 0.2 ? '#fff2e4' : '#2d1e1b';
        ctx.beginPath();
        ctx.moveTo(r * 1.24, 0);
        ctx.lineTo(r * 0.35, -r * 0.85);
        ctx.lineTo(-r * 0.95, -r * 0.92);
        ctx.lineTo(-r * 0.55, 0);
        ctx.lineTo(-r * 0.95, r * 0.92);
        ctx.lineTo(r * 0.35, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = e.hpRatio < 1 ? '#ff7c8a' : '#f2e8dc';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Crimson proximity glint eye
        ctx.fillStyle = '#ff3b57';
        ctx.beginPath();
        ctx.arc(r * 0.45, 0, 3.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.role === 'thrower') {
        // Taller kiln-urn caster (1.28x visual authority) with flared mantle & glowing crimson ember orb
        ctx.scale(1.28, 1.28);
        ctx.fillStyle = e.hitFlash01 > 0.2 ? '#fff2e4' : '#3a2024';
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.32);
        ctx.lineTo(r * 1.08, -r * 0.18);
        ctx.lineTo(r * 0.78, r * 0.34);
        ctx.lineTo(r * 0.68, r * 1.04);
        ctx.lineTo(-r * 0.68, r * 1.04);
        ctx.lineTo(-r * 0.78, r * 0.34);
        ctx.lineTo(-r * 1.08, -r * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f2e8dc';
        ctx.lineWidth = 2.1;
        ctx.stroke();

        // Subtle inner clay sash line
        ctx.strokeStyle = '#8b4652';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, r * 0.38);
        ctx.lineTo(r * 0.56, r * 0.38);
        ctx.stroke();

        // Crimson ember orb flares bright with aura during cast windup
        const orbX = e.facingX * (r * 0.58);
        const orbY = -r * 0.62 + e.facingY * 4;
        const orbR = e.intent === 'windup' ? 6 + e.windupProgress01 * 5 : 4.6;
        ctx.fillStyle = e.intent === 'windup' ? 'rgba(255, 47, 79, 0.35)' : 'rgba(255, 47, 79, 0.22)';
        ctx.beginPath();
        ctx.arc(orbX, orbY, orbR + 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff2f4f';
        ctx.beginPath();
        ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffe2e7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Hulking armored juggernaut monolith
        ctx.rotate(angle);
        const staggered = e.intent === 'stagger';
        ctx.fillStyle = e.hitFlash01 > 0.2 ? '#fff4e6' : staggered ? '#57423a' : '#261a18';
        ctx.beginPath();
        ctx.roundRect(-r * 0.96, -r * 1.08, r * 1.92, r * 2.16, 8);
        ctx.fill();
        ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : '#f2e8dc';
        ctx.lineWidth = e.interruptibleNow ? 3.2 : 2.5;
        ctx.stroke();

        // Broad shoulder slabs
        ctx.fillStyle = staggered ? '#6d554a' : '#3d2c28';
        ctx.beginPath();
        ctx.roundRect(-r * 0.45, -r * 1.32, r * 0.95, r * 0.56, 4);
        ctx.roundRect(-r * 0.45, r * 0.76, r * 0.95, r * 0.56, 4);
        ctx.fill();
        ctx.strokeStyle = '#cbbca8';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Heavy clay-maul weapon raised right on windup
        const hammerPull = e.intent === 'windup' ? -e.windupProgress01 * 10 : 6;
        ctx.fillStyle = e.intent === 'windup' ? '#ff3b57' : '#6f524a';
        ctx.beginPath();
        ctx.roundRect(r * 0.52 + hammerPull, -r * 0.34, r * 0.85, r * 0.68, 4);
        ctx.fill();
        ctx.strokeStyle = '#f4ece0';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Stagger fracture lines on Heavy body (no floating bar clutter!)
        if (staggered || e.hpRatio < 0.65) {
          ctx.strokeStyle = '#ffd99e';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-6, -12);
          ctx.lineTo(2, 0);
          ctx.lineTo(-8, 12);
          ctx.stroke();
        }
        // Subtle armor damage ring around feet when damaged
        if (e.hpRatio < 0.99) {
          ctx.rotate(-angle);
          ctx.strokeStyle = '#ff6b7a';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  private drawGuardians(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      const palette = GLAZE_PALETTE[g.glaze];
      const pulseScale = 1 + g.pulse01 * 0.22;
      const r = g.radius * pulseScale;

      if (g.shattered) {
        // Unmistakable perimeter hole + ghostly reform ring (zero pet HP bar)
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.strokeStyle = 'rgba(246, 240, 228, 0.36)';
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = palette.highlight;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.reformProgress01);
        ctx.stroke();

        ctx.fillStyle = 'rgba(42, 22, 14, 0.52)';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(32, 16, 10, 0.44)';
      ctx.beginPath();
      ctx.ellipse(g.x + 3, g.y + 7, r * 1.02, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous traveling ivory-amber Chorus halo (distinct from future molten gold merge)
      if (state.chorus.mode === 'chorus' && g.lit) {
        ctx.strokeStyle = state.chorus.readyFull ? '#fff6cf' : '#ffe399';
        ctx.lineWidth = state.chorus.readyFull ? 4.2 : 3.2;
        ctx.beginPath();
        ctx.arc(g.x, g.y, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(g.x, g.y);

      const flash = g.hitFlash01 > 0.55;
      const bodyFill = flash ? '#ffe8dc' : palette.body;

      if (g.kind === 'lion') {
        // Cobalt hex-shield shoulders + angular mane crest
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.roundRect(-r * 0.98, -r * 0.86, r * 1.96, r * 1.72, 6);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.2);
        ctx.lineTo(r * 0.98, -r * 0.3);
        ctx.lineTo(r * 0.74, r * 0.9);
        ctx.lineTo(-r * 0.74, r * 0.9);
        ctx.lineTo(-r * 0.98, -r * 0.3);
        ctx.closePath();
        ctx.fill();
      } else if (g.kind === 'crane') {
        // Celadon sleek twin wing-plates
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.15);
        ctx.lineTo(r * 1.3, 2);
        ctx.lineTo(0, r * 1.0);
        ctx.lineTo(-r * 1.3, 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.2);
        ctx.lineTo(r * 1.16, -2);
        ctx.lineTo(0, r * 0.86);
        ctx.lineTo(-r * 1.16, -2);
        ctx.closePath();
        ctx.fill();
      } else if (g.kind === 'boar') {
        // Deep kiln-ochre tusked bastion wedge
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.roundRect(-r * 1.06, -r * 0.92, r * 2.12, r * 1.84, 5);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(-r * 0.95, r * 0.82);
        ctx.lineTo(-r * 0.82, -r * 0.76);
        ctx.lineTo(-r * 0.34, -r * 1.22);
        ctx.lineTo(0, -r * 0.74);
        ctx.lineTo(r * 0.34, -r * 1.22);
        ctx.lineTo(r * 0.82, -r * 0.76);
        ctx.lineTo(r * 0.95, r * 0.82);
        ctx.closePath();
        ctx.fill();
      } else {
        // Plum layered feather-crescent owl plate
        ctx.fillStyle = palette.shade;
        ctx.beginPath();
        ctx.arc(0, 2, r * 1.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bodyFill;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.12);
        ctx.lineTo(r * 1.05, -r * 0.56);
        ctx.lineTo(r * 0.92, r * 0.62);
        ctx.lineTo(0, r * 1.08);
        ctx.lineTo(-r * 0.92, r * 0.62);
        ctx.lineTo(-r * 1.05, -r * 0.56);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = '#f5efe4'; // White ceramic trim strictly as accent
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Etched ceramic cracks directly on entity (zero pet HP bar clutter)
      if (g.cracks > 0) {
        ctx.strokeStyle = '#2d1a14';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, -r * 0.62);
        ctx.lineTo(-r * 0.12, -r * 0.1);
        if (g.cracks >= 2) {
          ctx.lineTo(r * 0.42, r * 0.46);
        }
        if (g.cracks >= 3) {
          ctx.moveTo(r * 0.52, -r * 0.55);
          ctx.lineTo(r * 0.04, r * 0.08);
          ctx.lineTo(-r * 0.42, r * 0.58);
        }
        ctx.stroke();
      }

      // Open translucent glaze-core socket (foreshadows payload slotting in v0.3)
      ctx.fillStyle = state.chorus.mode === 'chorus' && g.lit ? '#fff6cf' : '#263238';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = palette.highlight;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawGuardianBadges(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      if (g.shattered) continue;
      const pulseScale = 1 + g.pulse01 * 0.22;
      const r = g.radius * pulseScale;
      const bx = g.x - r * 0.85;
      const by = g.y - r * 0.92;
      ctx.save();
      ctx.fillStyle = 'rgba(42, 22, 14, 0.92)';
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.lit ? '#fff6cf' : '#c8b8a2';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#f8f2e7';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(g.slotIndex + 1), bx, by + 0.5);
      ctx.restore();
    }
  }

  private drawHero(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const h = state.hero;
    const angle = Math.atan2(h.facingY, h.facingX);
    const invulnBlink = h.invuln01 > 0 && Math.floor(state.tick / 3) % 2 === 0;

    // Tier-1 readability ground locator ring
    ctx.strokeStyle =
      state.chorus.readyFull
        ? 'rgba(255, 246, 207, 0.96)'
        : state.chorus.mode === 'flat_cooldown' && state.chorus.flatReady
          ? 'rgba(246, 240, 228, 0.90)'
          : 'rgba(246, 240, 228, 0.65)';
    ctx.lineWidth = state.chorus.readyFull ? 3.8 : 2.6;
    ctx.beginPath();
    ctx.arc(h.x, h.y, h.radius + 9, 0, Math.PI * 2);
    ctx.stroke();

    // Soft elliptical ground shadow
    ctx.fillStyle = 'rgba(30, 15, 8, 0.46)';
    ctx.beginPath();
    ctx.ellipse(h.x + 3, h.y + 8, h.radius * 1.12, h.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(angle);
    if (invulnBlink) {
      ctx.globalAlpha = 0.72;
    }

    // Crisp facing caret / kiln-lance pointer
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

    // Hero rigid ceramic pauldrons & mantle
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

    // Ceramic cracks rendered directly on the Hero as Integrity drops
    if (h.crackCount > 0) {
      ctx.strokeStyle = '#2d1a14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(-2, -1);
      if (h.crackCount >= 2) {
        ctx.lineTo(8, 8);
      }
      if (h.crackCount >= 3) {
        ctx.moveTo(-8, 12);
        ctx.lineTo(0, 2);
        ctx.lineTo(10, -9);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawBursts(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const b of state.bursts) {
      const a = b.alpha01;
      const ease = 1 - Math.pow(1 - (1 - a), 2);
      ctx.save();

      if (b.kind === 'hero_strike') {
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.92;
        ctx.lineWidth = (b.isAuto ? 3 : 6.5) * a + 1.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = b.color;
        ctx.globalAlpha = a * 0.14;
        ctx.fill();
      } else if (b.kind === 'guardian_cleave') {
        // Vivid cobalt crescent cleave arc popping over warm terracotta
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        const r = b.maxRadius * (0.50 + ease * 0.50);
        ctx.fillStyle = '#2d8bf0';
        ctx.globalAlpha = a * (b.isAuto ? 0.28 : 0.46);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, -b.halfArc, b.halfArc);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#7ec4ff';
        ctx.globalAlpha = a * (b.isAuto ? 0.72 : 0.92);
        ctx.lineWidth = (b.isAuto ? 8 : 14) * a + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, -b.halfArc, b.halfArc);
        ctx.stroke();

        ctx.strokeStyle = '#f2f9ff';
        ctx.globalAlpha = a * (b.isAuto ? 0.80 : 0.98);
        ctx.lineWidth = (b.isAuto ? 3 : 6) * a + 1;
        ctx.beginPath();
        ctx.arc(0, 0, r, -b.halfArc, b.halfArc);
        ctx.stroke();
      } else if (b.kind === 'guardian_lance') {
        // Gleaming celadon piercing lance beam using true distance (targetX/targetY)
        const trueRange = Math.max(48, Math.hypot(b.targetX - b.x, b.targetY - b.y));
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        const len = trueRange * (0.62 + ease * 0.38);
        const hw = (b.isAuto ? 11 : 19) * (0.55 + a * 0.45);
        ctx.fillStyle = '#33d1b0';
        ctx.globalAlpha = a * (b.isAuto ? 0.65 : 0.88);
        ctx.beginPath();
        ctx.moveTo(0, -hw * 0.55);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, hw * 0.55);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#eafffa';
        ctx.globalAlpha = a * 0.96;
        ctx.lineWidth = b.isAuto ? 2.6 : 4.2;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(len * 0.96, 0);
        ctx.stroke();
      } else if (b.kind === 'guardian_ram') {
        // Bold kiln-ochre heavy ram shockwave + directional forward chevron (distinct from interrupt sunburst)
        ctx.strokeStyle = '#f29e4c';
        ctx.globalAlpha = a * (b.isAuto ? 0.72 : 0.94);
        ctx.lineWidth = b.isAuto ? 6 : 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();

        ctx.fillStyle = '#d97622';
        ctx.globalAlpha = a * (b.isAuto ? 0.28 : 0.44);
        ctx.beginPath();
        ctx.arc(b.targetX, b.targetY, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffdfb0';
        ctx.globalAlpha = a * 0.94;
        ctx.lineWidth = 3.5 * a + 1.5;
        ctx.stroke();

        // Directional double shockwave crescent toward ram direction
        ctx.save();
        ctx.translate(b.targetX, b.targetY);
        ctx.rotate(b.angle);
        ctx.strokeStyle = '#ffba66';
        ctx.lineWidth = 5 * a + 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.12, -0.85, 0.85);
        ctx.stroke();
        ctx.restore();
      } else if (b.kind === 'guardian_volley') {
        // Vivid plum feathered spread darts (3 or 5 rays) using true distance (targetX/targetY)
        const trueRange = Math.max(60, Math.hypot(b.targetX - b.x, b.targetY - b.y));
        ctx.translate(b.x, b.y);
        const rayCount = Math.max(1, Math.round(b.maxRadius));
        const len = trueRange * (0.58 + ease * 0.42);
        for (let i = 0; i < rayCount; i += 1) {
          const frac = rayCount === 1 ? 0 : (i / (rayCount - 1)) * 2 - 1;
          const ra = b.angle + frac * b.halfArc;
          ctx.save();
          ctx.rotate(ra);
          ctx.fillStyle = '#cf72d9';
          ctx.globalAlpha = a * (b.isAuto ? 0.68 : 0.94);
          const headW = b.isAuto ? 5 : 8;
          ctx.beginPath();
          ctx.moveTo(len * 0.16, -2);
          ctx.lineTo(len * 0.84, -headW * 0.6);
          ctx.lineTo(len, 0);
          ctx.lineTo(len * 0.84, headW * 0.6);
          ctx.lineTo(len * 0.16, 2);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = '#ffecff';
          ctx.lineWidth = b.isAuto ? 1.6 : 2.6;
          ctx.beginPath();
          ctx.moveTo(len * 0.45, 0);
          ctx.lineTo(len * 0.96, 0);
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.kind === 'heavy_slam') {
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        ctx.fillStyle = '#ff3650';
        ctx.globalAlpha = a * 0.46;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, b.radius, -b.halfArc, b.halfArc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffe5e9';
        ctx.globalAlpha = a;
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (b.kind === 'heavy_interrupt') {
        // Dramatic ivory-amber break shockwave!
        ctx.strokeStyle = '#fff6cf';
        ctx.globalAlpha = a;
        ctx.lineWidth = 8 * a + 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Radial ceramic shatter rays
        for (let k = 0; k < 8; k += 1) {
          const ka = (k / 8) * Math.PI * 2 + 0.2;
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(ka) * (b.radius * 0.6), b.y + Math.sin(ka) * (b.radius * 0.6));
          ctx.lineTo(b.x + Math.cos(ka) * (b.radius * 1.15), b.y + Math.sin(ka) * (b.radius * 1.15));
          ctx.stroke();
        }
      } else if (b.kind === 'shard_shatter') {
        // Glazed flying triangular ceramic shards (deterministic per burst ID)
        const count = 9;
        for (let i = 0; i < count; i += 1) {
          const sa = ((b.id * 17 + i * 41) % 360) * (Math.PI / 180);
          const dist = b.radius * (0.55 + ((i * 19) % 10) / 16);
          const sx = b.x + Math.cos(sa) * dist;
          const sy = b.y + Math.sin(sa) * dist;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(sa + (1 - a) * 2.2);
          ctx.fillStyle = i % 2 === 0 ? b.color : '#f5efe4';
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.moveTo(-6, -3);
          ctx.lineTo(7, 0);
          ctx.lineTo(-2, 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#362119';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.restore();
        }
      } else if (b.kind === 'ring_impact' || b.kind === 'hero_crack') {
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = a * 0.94;
        ctx.lineWidth = 5 * a + 1.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Tactile clay-crumb pop (replaces faint empty circles)
        for (let i = 0; i < 4; i += 1) {
          const pa = ((b.id * 29 + i * 90) % 360) * (Math.PI / 180);
          const dist = b.radius * (0.65 + (i % 2) * 0.35);
          ctx.save();
          ctx.translate(b.x + Math.cos(pa) * dist, b.y + Math.sin(pa) * dist);
          ctx.rotate(pa + (1 - a) * 1.8);
          ctx.fillStyle = i % 2 === 0 ? b.color : '#f5efe4';
          ctx.globalAlpha = a * 0.9;
          ctx.beginPath();
          ctx.moveTo(-4, -2.5);
          ctx.lineTo(4.5, 0);
          ctx.lineTo(-1.5, 4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    }
  }
}
