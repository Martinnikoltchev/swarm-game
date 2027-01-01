import { GUARDIAN_CATALOG, PAYLOAD_CATALOG } from '@game/sim-core';
import type { GuardianKind, PayloadId, RenderState } from '@game/sim-core';

const GLAZE_PALETTE = {
  cobalt: { body: '#2265ad', shade: '#164376', highlight: '#68b0f2' },
  celadon: { body: '#2f9b84', shade: '#1c6b5b', highlight: '#72dbc4' },
  ochre: { body: '#b45c1c', shade: '#7c3d11', highlight: '#e3904c' },
  plum: { body: '#793b7b', shade: '#502452', highlight: '#c483c6' },
  indigo: { body: '#474ea8', shade: '#2c3170', highlight: '#969df0' },
  jade: { body: '#3b8c4e', shade: '#235930', highlight: '#87d49a' },
} as const;

export function drawPayloadGlyph(
  ctx: CanvasRenderingContext2D,
  id: PayloadId,
  x: number,
  y: number,
  r: number,
): void {
  const def = PAYLOAD_CATALOG[id];
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.accent;
  ctx.lineWidth = Math.max(1, r * 0.25);
  if (id === 'kiln_ember') {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.1, 0, r);
    ctx.quadraticCurveTo(-r * 0.9, -r * 0.1, 0, -r);
    ctx.fill();
  } else if (id === 'resin_coat') {
    ctx.beginPath();
    ctx.roundRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44, r * 0.35);
    ctx.fill();
    ctx.stroke();
  } else if (id === 'tide_surge') {
    ctx.beginPath();
    ctx.arc(0, r * 0.15, r * 0.85, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(0, -r * 0.1, -r * 0.82, r * 0.05);
    ctx.fill();
  } else if (id === 'crescendo_echo') {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = Math.max(1.2, r * 0.28);
    ctx.beginPath();
    ctx.arc(-r * 0.25, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.28, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'breaker_wedge') {
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.9, r * 0.75);
    ctx.lineTo(-r * 0.9, r * 0.75);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'seeded_burst') {
    for (const [ox, oy] of [[0, -r * 0.45], [-r * 0.45, r * 0.35], [r * 0.45, r * 0.35]] as const) {
      ctx.beginPath();
      ctx.arc(ox, oy, r * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'tempo_spark') {
    ctx.beginPath();
    ctx.moveTo(r * 0.2, -r);
    ctx.lineTo(-r * 0.55, r * 0.05);
    ctx.lineTo(0, r * 0.05);
    ctx.lineTo(-r * 0.2, r);
    ctx.lineTo(r * 0.55, -r * 0.05);
    ctx.lineTo(0, -r * 0.05);
    ctx.closePath();
    ctx.fill();
  } else {
    // twin_arc
    ctx.strokeStyle = def.color;
    ctx.lineWidth = Math.max(1.3, r * 0.28);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

export class SunlitArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 960;
  private cssHeight = 600;

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable.');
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
    const padTop = 76; // Leaves clean terrace alcove for Minute-0 Kiln-Warden silhouette!
    const padBottom = 30;
    const scale = Math.min((w - padX * 2) / arenaW, (h - padTop - padBottom) / arenaH);
    const centerY = padTop + (h - padTop - padBottom) / 2;

    ctx.save();
    ctx.translate(w / 2 + state.shake.x * scale, centerY + state.shake.y * scale);
    ctx.scale(scale, scale);

    this.drawArenaFloor(ctx, state.arena.halfWidth, state.arena.halfHeight);
    if (!state.boss.spawned && !state.boss.defeated) {
      this.drawParapetBossSilhouette(ctx, state);
    } else if (state.boss.spawned && !state.boss.defeated) {
      this.drawActiveBossAlcoveBar(ctx, state);
    }
    this.drawKilns(ctx, state);
    this.drawPillars(ctx, state);
    this.drawDrops(ctx, state);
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

  public renderPreview(targetCanvas: HTMLCanvasElement, previewState: RenderState): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const floorGrad = ctx.createLinearGradient(0, 0, w, h);
    floorGrad.addColorStop(0, '#854e37');
    floorGrad.addColorStop(1, '#5e3424');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(54, 28, 18, 0.28)';
    ctx.lineWidth = 1;
    for (let x = 56; x < w; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 46; y < h; y += 46) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(w * 0.48, h * 0.52);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    this.drawHeavyTelegraphs(ctx, previewState);
    this.drawChorusRibbon(ctx, previewState);
    this.drawEnemies(ctx, previewState);
    this.drawGuardians(ctx, previewState);
    this.drawHero(ctx, previewState);
    this.drawBursts(ctx, previewState);
    ctx.restore();
  }

  private drawArenaFloor(ctx: CanvasRenderingContext2D, halfW: number, halfH: number): void {
    const wall = 26;
    ctx.fillStyle = 'rgba(69, 39, 23, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 12, -halfH - wall + 14, (halfW + wall) * 2, (halfH + wall) * 2, 22);
    ctx.fill();

    const wallGrad = ctx.createLinearGradient(-halfW - wall, -halfH - wall, halfW + wall, halfH + wall);
    wallGrad.addColorStop(0, '#cbb392');
    wallGrad.addColorStop(0.5, '#a88c6c');
    wallGrad.addColorStop(1, '#7c6248');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall, -halfH - wall, (halfW + wall) * 2, (halfH + wall) * 2, 20);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 246, 224, 0.56)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-halfW - wall + 2, -halfH - wall + 2, (halfW + wall) * 2 - 4, (halfH + wall) * 2 - 4, 18);
    ctx.stroke();

    // Recessed northern alcove gate for Minute-0 Boss
    ctx.fillStyle = '#4e3529';
    ctx.beginPath();
    ctx.roundRect(-84, -halfH - wall - 10, 168, 30, 8);
    ctx.fill();
    ctx.strokeStyle = '#d4bea0';
    ctx.lineWidth = 2;
    ctx.stroke();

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

    ctx.fillStyle = 'rgba(42, 20, 12, 0.22)';
    ctx.fillRect(-halfW, -halfH, halfW * 2, 12);
    ctx.fillRect(-halfW, -halfH, 12, halfH * 2);

    ctx.strokeStyle = 'rgba(54, 28, 18, 0.26)';
    ctx.lineWidth = 1.3;
    for (let x = -halfW + 80; x < halfW; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, -halfH);
      ctx.lineTo(x, halfH);
      ctx.stroke();
    }
    for (let y = -halfH + 64; y < halfH; y += 64) {
      ctx.beginPath();
      ctx.moveTo(-halfW, y);
      ctx.lineTo(halfW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(240, 214, 178, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.lineTo(132, 0);
    ctx.lineTo(0, 108);
    ctx.lineTo(-132, 0);
    ctx.closePath();
    ctx.stroke();

    const sunWash = ctx.createRadialGradient(-halfW * 0.52, -halfH * 0.62, 24, -halfW * 0.25, -halfH * 0.25, halfW * 1.3);
    sunWash.addColorStop(0, 'rgba(255, 238, 196, 0.16)');
    sunWash.addColorStop(1, 'rgba(255, 238, 196, 0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);
    ctx.restore();

    ctx.strokeStyle = '#3f2217';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-halfW, -halfH, halfW * 2, halfH * 2, 10);
    ctx.stroke();
  }

  private drawParapetBossSilhouette(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const p = state.boss.progress01;
    const halfH = state.arena.halfHeight;
    const bob = Math.sin(state.tick * 0.05) * 2.5;
    const climbY = -halfH - 52 - (1 - p) * 10 + bob;

    ctx.save();
    ctx.translate(0, climbY);

    // Swept obsidian kiln-horn stacks
    ctx.fillStyle = '#241614';
    ctx.strokeStyle = p > 0.8 ? '#ff5768' : '#c9b49d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-46, -8);
    ctx.lineTo(-62, -26);
    ctx.lineTo(-34, -22);
    ctx.lineTo(-24, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(46, -8);
    ctx.lineTo(62, -26);
    ctx.lineTo(34, -22);
    ctx.lineTo(24, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sloped armored carapace silhouette
    ctx.fillStyle = '#1e1210';
    ctx.beginPath();
    ctx.moveTo(-54, 30);
    ctx.lineTo(-46, -4);
    ctx.lineTo(-20, -18);
    ctx.lineTo(20, -18);
    ctx.lineTo(46, -4);
    ctx.lineTo(54, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Narrow glowing furnace-visor slits & vented chest grates
    const glow = 0.5 + p * 0.5;
    ctx.fillStyle = `rgba(255, 96, 48, ${glow.toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(-22, -1);
    ctx.lineTo(-6, 3);
    ctx.lineTo(-20, 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22, -1);
    ctx.lineTo(6, 3);
    ctx.lineTo(20, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-16, 14, 32, 3.5);
    ctx.fillRect(-11, 21, 22, 3);

    // Massive stone gauntlet hands gripping parapet rim
    ctx.fillStyle = '#382520';
    ctx.strokeStyle = '#e6d8c5';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-68, 21, 22, 17, 4);
    ctx.roundRect(46, 21, 22, 17, 4);
    ctx.fill();
    ctx.stroke();

    // Sleek parapet descent progress bar + subtle label
    const barW = 148;
    const remSec = Math.max(0, Math.ceil(state.boss.arrivalSec - state.elapsedSec));
    ctx.fillStyle = 'rgba(42, 22, 14, 0.9)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2, 40, barW, 13, 6);
    ctx.fill();
    ctx.fillStyle = p > 0.82 ? '#ff475e' : '#d66e33';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 + 2, 42, Math.max(6, (barW - 4) * p), 9, 4);
    ctx.fill();
    ctx.fillStyle = '#fff5e6';
    ctx.font = 'bold 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const min = Math.floor(remSec / 60);
    const sec = String(remSec % 60).padStart(2, '0');
    ctx.fillText(`KILN-WARDEN  ${min}:${sec}`, 0, 46.8);

    ctx.restore();
  }

  private drawActiveBossAlcoveBar(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const halfH = state.arena.halfHeight;
    const barW = 160;
    const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
    ctx.save();
    ctx.translate(0, -halfH - 22);
    ctx.fillStyle = '#2d1a14';
    ctx.strokeStyle = '#ff4b64';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -10, barW, 20, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d92644';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 + 2, -8, Math.max(0, (barW - 4) * hp), 16, 5);
    ctx.fill();

    // Carapace Shard break notches at 33% & 66% (rim ticks so label stays crisp)
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.85)';
    ctx.lineWidth = 1.8;
    for (const frac of [0.33, 0.66]) {
      const nx = -barW / 2 + 2 + (barW - 4) * frac;
      ctx.beginPath();
      ctx.moveTo(nx, -8);
      ctx.lineTo(nx, -4);
      ctx.moveTo(nx, 4);
      ctx.lineTo(nx, 8);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff8ee';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`KILN-WARDEN  ${Math.round(hp * 100)}%`, 0, 0.5);
    ctx.restore();
  }

  private drawKilns(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const k of state.kilns) {
      ctx.save();
      ctx.translate(k.x, k.y);

      const r = k.radius;
      // Floor pad & heat progress ring
      ctx.fillStyle = k.hot ? 'rgba(255, 240, 198, 0.16)' : 'rgba(48, 26, 18, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = k.hot ? 'rgba(255, 246, 214, 0.9)' : 'rgba(220, 196, 166, 0.28)';
      ctx.lineWidth = k.hot ? 3.2 : 2.2;
      if (k.hot) ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Heat progress arc (calm warm sand-brass so Kilns never resemble crimson/orange enemy danger!)
      if (!k.hot) {
        ctx.strokeStyle = k.heat01 > 0.5 ? '#d9b57e' : '#a8967c';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.heat01);
        ctx.stroke();
      } else if (k.dwell01 > 0.01) {
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k.dwell01);
        ctx.stroke();
      }

      // Stepped brick kiln dome
      ctx.fillStyle = 'rgba(28, 14, 9, 0.42)';
      ctx.beginPath();
      ctx.ellipse(3, 12, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = k.hot ? '#9e5332' : '#6c493a';
      ctx.strokeStyle = k.hot ? '#fff3d4' : '#c9b399';
      ctx.lineWidth = k.hot ? 2.8 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Doorway arch (closed shutter when cold, glowing warm ivory-amber hearth when hot!)
      ctx.fillStyle = k.hot ? '#ffecc0' : k.heat01 > 0.55 ? '#b3572e' : '#2a1a15';
      ctx.beginPath();
      ctx.roundRect(-10, 4, 20, 18, 6);
      ctx.fill();
      ctx.strokeStyle = k.hot ? '#fffaf0' : '#4a3228';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Bronze bell bobbing cleanly above chimney when HOT
      if (k.hot) {
        const bellBob = Math.sin(state.tick * 0.22) * 3;
        ctx.fillStyle = '#c98838'; // Matte bronze (NOT molten gold!)
        ctx.strokeStyle = '#fff4d6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, -r * 0.65 + bellBob, 6.5, Math.PI, 0);
        ctx.lineTo(8, -r * 0.42 + bellBob);
        ctx.lineTo(-8, -r * 0.42 + bellBob);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Compact door status pips (zero text walls)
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
        ctx.fillStyle = 'rgba(42, 22, 14, 0.9)';
        ctx.beginPath();
        ctx.roundRect(-24, r + 4, 48, 16, 6);
        ctx.fill();
        ctx.fillStyle = '#fff8e2';
        ctx.font = 'bold 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('KILN · E', 0, r + 12.2);
      }
      ctx.restore();
    }
  }

  private drawPillars(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const p of state.pillars) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const scale = 1 + p.pulse01 * 0.14;
      const r = p.radius * scale;

      // Ground resonance ring
      ctx.strokeStyle = p.ready01 >= 1 ? 'rgba(255, 248, 224, 0.45)' : 'rgba(220, 204, 180, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.ready01);
      ctx.stroke();

      // Solid octagonal carved limestone pillar (original kiln-craft, zero Greek columns!)
      ctx.fillStyle = 'rgba(28, 14, 8, 0.46)';
      ctx.beginPath();
      ctx.ellipse(4, 10, r * 1.05, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = p.pulse01 > 0.2 ? '#fff4d6' : '#c9b497';
      ctx.strokeStyle = '#3b2419';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner inlaid acoustic glyph
      ctx.strokeStyle = p.ready01 >= 1 ? '#5e3c28' : '#8d7560';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = p.ready01 >= 1 ? '#fffaf0' : '#7b634e';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawDrops(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const d of state.drops) {
      const bob = (d.bob01 - 0.5) * 3.5;
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      if (d.kind === 'xp') {
        ctx.fillStyle = '#dff7ee';
        ctx.strokeStyle = '#216e5c';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (d.kind === 'gold') {
        // Matte stamped copper-bronze coin (ZERO molten gold glow!)
        ctx.fillStyle = '#c98838';
        ctx.strokeStyle = '#693d10';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5b16d';
        ctx.beginPath();
        ctx.arc(-1.5, -1.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sharp prismatic ice-aqua Shard!
        ctx.fillStyle = '#7be3e8';
        ctx.strokeStyle = '#1b506b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(7, -1);
        ctx.lineTo(0, 10);
        ctx.lineTo(-7, -1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8ffff';
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(3, -1);
        ctx.lineTo(0, 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const hz of state.hazards) {
      const p = hz.progress01;
      if (hz.sourceX !== null && hz.sourceY !== null && !hz.fromBoss) {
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

      ctx.fillStyle = 'rgba(218, 22, 54, 0.14)';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();

      const innerR = Math.max(4, hz.radius * p);
      ctx.fillStyle = `rgba(255, 42, 72, ${(0.18 + p * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 47, 79, 0.45)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff2f4f';
      ctx.lineWidth = hz.fromBoss ? 5.2 : 4.2;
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
      if ((e.role !== 'heavy' && e.role !== 'boss') || e.intent !== 'windup') continue;
      const p = e.windupProgress01;
      const aimAngle = Math.atan2(e.facingY, e.facingX);
      const halfArc = e.role === 'boss' ? 0.85 : 0.72;
      const range = e.role === 'boss' ? 195 : 175;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(aimAngle);
      ctx.fillStyle = `rgba(220, 20, 52, ${(0.16 + p * 0.28).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range, -halfArc, halfArc);
      ctx.closePath();
      ctx.fill();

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

      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(255, 76, 98, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.targetX, e.targetY);
      ctx.stroke();
      ctx.restore();

      if (e.interruptibleNow) {
        const pulse = 1 + Math.sin(state.tick * 0.32) * 0.08;
        ctx.save();
        ctx.strokeStyle = '#fff6cf';
        ctx.lineWidth = 4;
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
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 232, 0.22)';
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
        ctx.lineTo(mt * mt * x0 + 2 * mt * t * cx + t * t * x1, mt * mt * y0 + 2 * mt * t * cy + t * t * y1);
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
      state.chorus.readyFull ? 'rgba(255, 250, 236, 0.94)' : g0.lit ? 'rgba(243, 228, 189, 0.82)' : 'rgba(243, 228, 189, 0.55)',
      state.chorus.readyFull ? 5 : 3.5,
    );

    for (let i = 1; i < standing.length; i += 1) {
      const prev = standing[i - 1]!;
      const g = standing[i]!;
      const dx = g.x - prev.x;
      const dy = g.y - prev.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const midX = (prev.x + g.x) * 0.5 + (-dy / len) * 34;
      const midY = (prev.y + g.y) * 0.5 + (dx / len) * 34;
      drawPartialSegment(
        prev.x,
        prev.y,
        midX,
        midY,
        g.x,
        g.y,
        g.chargeFraction,
        state.chorus.readyFull ? 'rgba(255, 250, 236, 0.94)' : g.lit ? 'rgba(243, 228, 189, 0.82)' : 'rgba(243, 228, 189, 0.55)',
        state.chorus.readyFull ? 5 : 3.5,
      );
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const e of state.enemies) {
      const angle = Math.atan2(e.facingY, e.facingX);
      const r = e.radius;

      ctx.fillStyle = 'rgba(30, 14, 9, 0.44)';
      ctx.beginPath();
      ctx.ellipse(e.x + 2, e.y + r * 0.42, r * 1.04, r * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.role === 'swarmer') {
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

        ctx.fillStyle = '#ff3b57';
        ctx.beginPath();
        ctx.arc(r * 0.45, 0, 3.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.role === 'thrower') {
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

        const orbX = e.facingX * (r * 0.58);
        const orbY = -r * 0.62 + e.facingY * 4;
        const orbR = e.intent === 'windup' ? 6 + e.windupProgress01 * 5 : 4.6;
        ctx.fillStyle = 'rgba(255, 47, 79, 0.32)';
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
      } else if (e.role === 'heavy') {
        ctx.rotate(angle);
        const staggered = e.intent === 'stagger';
        ctx.fillStyle = e.hitFlash01 > 0.2 ? '#fff4e6' : staggered ? '#57423a' : '#261a18';
        ctx.beginPath();
        ctx.roundRect(-r * 0.96, -r * 1.08, r * 1.92, r * 2.16, 8);
        ctx.fill();
        ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : '#f2e8dc';
        ctx.lineWidth = e.interruptibleNow ? 3.2 : 2.5;
        ctx.stroke();

        ctx.fillStyle = staggered ? '#6d554a' : '#3d2c28';
        ctx.beginPath();
        ctx.roundRect(-r * 0.45, -r * 1.32, r * 0.95, r * 0.56, 4);
        ctx.roundRect(-r * 0.45, r * 0.76, r * 0.95, r * 0.56, 4);
        ctx.fill();
        ctx.strokeStyle = '#cbbca8';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        const hammerPull = e.intent === 'windup' ? -e.windupProgress01 * 10 : 6;
        ctx.fillStyle = e.intent === 'windup' ? '#ff3b57' : '#6f524a';
        ctx.beginPath();
        ctx.roundRect(r * 0.52 + hammerPull, -r * 0.34, r * 0.85, r * 0.68, 4);
        ctx.fill();
        ctx.strokeStyle = '#f4ece0';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        if (e.hpRatio < 0.99) {
          ctx.rotate(-angle);
          ctx.strokeStyle = '#ff6b7a';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
          ctx.stroke();
        }
      } else {
        // Boss: The Kiln-Warden (matches parapet horned obsidian furnace colossus!)
        const staggered = e.intent === 'stagger';
        ctx.fillStyle = e.hitFlash01 > 0.2 ? '#fff4e6' : staggered ? '#5b4238' : '#1e1210';
        ctx.strokeStyle = e.interruptibleNow ? '#fff6cf' : '#ff475e';
        ctx.lineWidth = e.interruptibleNow ? 4 : 3.2;

        // Swept obsidian kiln-horn stacks
        ctx.beginPath();
        ctx.moveTo(-r * 0.65, -r * 0.3);
        ctx.lineTo(-r * 1.15, -r * 1.18);
        ctx.lineTo(-r * 0.48, -r * 0.92);
        ctx.lineTo(-r * 0.3, -r * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(r * 0.65, -r * 0.3);
        ctx.lineTo(r * 1.15, -r * 1.18);
        ctx.lineTo(r * 0.48, -r * 0.92);
        ctx.lineTo(r * 0.3, -r * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sloped armored carapace torso
        ctx.beginPath();
        ctx.moveTo(-r * 1.02, r * 0.85);
        ctx.lineTo(-r * 0.88, -r * 0.22);
        ctx.lineTo(-r * 0.4, -r * 0.72);
        ctx.lineTo(r * 0.4, -r * 0.72);
        ctx.lineTo(r * 0.88, -r * 0.22);
        ctx.lineTo(r * 1.02, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Narrow crimson furnace-visor slits & vented chest grates
        ctx.fillStyle = '#ff3650';
        ctx.beginPath();
        ctx.moveTo(-18, -10);
        ctx.lineTo(-4, -5);
        ctx.lineTo(-16, -2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(18, -10);
        ctx.lineTo(4, -5);
        ctx.lineTo(16, -2);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-16, 8, 32, 4);
        ctx.fillRect(-11, 16, 22, 3.5);

        // Armor HP halo
        ctx.strokeStyle = '#ff4b64';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.hpRatio);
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
        ctx.arc(r * 0.65, -r * 0.85, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.tide) {
        ctx.fillStyle = '#48b8d6';
        ctx.beginPath();
        ctx.arc(-r * 0.85, 0, 3.4, 0, Math.PI * 2);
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
        ctx.arc((s - (e.seedCount - 1) * 0.5) * 7, -r - 6, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawGuardianBody(
    ctx: CanvasRenderingContext2D,
    kind: GuardianKind,
    r: number,
    bodyFill: string,
    shade: string,
  ): void {
    if (kind === 'lion') {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.roundRect(-r * 0.98, -r * 0.86, r * 1.96, r * 1.72, 6);
      ctx.fill();
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.24);
      ctx.lineTo(r * 0.42, -r * 0.72);
      ctx.lineTo(r * 1.08, -r * 0.62);
      ctx.lineTo(r * 0.82, 0);
      ctx.lineTo(r * 0.96, r * 0.64);
      ctx.lineTo(0, r * 0.96);
      ctx.lineTo(-r * 0.96, r * 0.64);
      ctx.lineTo(-r * 0.82, 0);
      ctx.lineTo(-r * 1.08, -r * 0.62);
      ctx.lineTo(-r * 0.42, -r * 0.72);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'crane') {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 1.3, 2);
      ctx.lineTo(0, r);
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
    } else if (kind === 'boar') {
      ctx.fillStyle = shade;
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
    } else if (kind === 'owl') {
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(0, 2, r * 1.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, -r * 1.18);
      ctx.lineTo(-r * 0.24, -r * 0.68);
      ctx.lineTo(r * 0.24, -r * 0.68);
      ctx.lineTo(r * 0.78, -r * 1.18);
      ctx.lineTo(r * 1.2, r * 0.16);
      ctx.lineTo(r * 0.62, r * 0.98);
      ctx.lineTo(0, r * 0.76);
      ctx.lineTo(-r * 0.62, r * 0.98);
      ctx.lineTo(-r * 1.2, r * 0.16);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'ibis') {
      // Swept curved sickle-wing indigo silhouette
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.32);
      ctx.quadraticCurveTo(r * 1.35, -r * 0.4, r * 0.78, r * 0.95);
      ctx.lineTo(0, r * 0.52);
      ctx.lineTo(-r * 0.78, r * 0.95);
      ctx.quadraticCurveTo(-r * 1.35, -r * 0.4, 0, -r * 1.32);
      ctx.fill();
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.22);
      ctx.quadraticCurveTo(r * 1.14, -r * 0.3, r * 0.62, r * 0.78);
      ctx.lineTo(0, r * 0.36);
      ctx.lineTo(-r * 0.62, r * 0.78);
      ctx.quadraticCurveTo(-r * 1.14, -r * 0.3, 0, -r * 1.22);
      ctx.fill();
    } else {
      // Tortoise octagonal domed carapace + 4 corner flippers
      ctx.fillStyle = shade;
      for (const [fx, fy] of [[-0.95, -0.75], [0.95, -0.75], [-0.95, 0.75], [0.95, 0.75]] as const) {
        ctx.beginPath();
        ctx.arc(fx * r, fy * r, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * r * 1.06;
        const py = Math.sin(a) * r * 1.06;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawGuardians(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      const palette = GLAZE_PALETTE[g.glaze];
      const pulseScale = 1 + g.pulse01 * 0.22;
      const r = g.radius * pulseScale * (g.pieces >= 2 ? 1.08 : 1);

      if (g.shattered) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.strokeStyle = 'rgba(246, 240, 228, 0.36)';
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = g.gilded ? '#ffcb2e' : palette.highlight;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.reformProgress01);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      ctx.fillStyle = 'rgba(32, 16, 10, 0.44)';
      ctx.beginPath();
      ctx.ellipse(g.x + 3, g.y + 7, r * 1.04, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      // Molten gold pulsing halo STRICTLY on 3-piece Gild-Fused guardians!
      if (g.gilded) {
        const gPulse = 1 + Math.sin(state.tick * 0.16) * 0.08;
        ctx.strokeStyle = '#ffcb2e';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(g.x, g.y, (r + 9) * gPulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Luminous traveling warm ivory Chorus halo (zero gold confusion!)
      if (state.chorus.mode === 'chorus' && g.lit) {
        ctx.strokeStyle = state.chorus.readyFull ? '#fffaf0' : '#f3e4bd';
        ctx.lineWidth = state.chorus.readyFull ? 4.2 : 3;
        ctx.beginPath();
        ctx.arc(g.x, g.y, r + 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(g.x, g.y);
      const flash = g.hitFlash01 > 0.55;
      this.drawGuardianBody(ctx, g.kind, r, flash ? '#ffe8dc' : palette.body, palette.shade);

      // Outline: white trim (Piece 1), double-stepped white (Piece 2), molten gold (Piece 3!)
      ctx.strokeStyle = g.gilded ? '#ffb91f' : '#f5efe4';
      ctx.lineWidth = g.gilded ? 3.8 : g.pieces === 2 ? 3.2 : 2.4;
      ctx.stroke();
      if (g.gilded) {
        ctx.strokeStyle = '#fff2a6';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Gilded crown horns rising above silhouette
        ctx.fillStyle = '#ffcb2e';
        ctx.strokeStyle = '#4a2900';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-7, -r * 1.15);
        ctx.lineTo(-3, -r * 1.62);
        ctx.lineTo(0, -r * 1.28);
        ctx.lineTo(3, -r * 1.62);
        ctx.lineTo(7, -r * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (g.cracks > 0) {
        ctx.strokeStyle = '#20100c';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, -r * 0.62);
        ctx.lineTo(-r * 0.12, -r * 0.1);
        if (g.cracks >= 2) ctx.lineTo(r * 0.42, r * 0.46);
        if (g.cracks >= 3) {
          ctx.moveTo(r * 0.52, -r * 0.55);
          ctx.lineTo(r * 0.04, r * 0.08);
          ctx.lineTo(-r * 0.42, r * 0.58);
        }
        ctx.stroke();
      }

      // Open translucent glaze-core socket(s) showing slotted payload glyphs directly on the unit!
      const coreW = g.maxPayloadSlots >= 2 ? r * 0.92 : r * 0.66;
      const coreH = r * 0.62;
      ctx.fillStyle = '#1e282d';
      ctx.strokeStyle = g.gilded ? '#ffcb2e' : palette.highlight;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-coreW / 2, -coreH / 2, coreW, coreH, 5);
      ctx.fill();
      ctx.stroke();

      if (g.payloads.length === 1) {
        drawPayloadGlyph(ctx, g.payloads[0]!, 0, 0, 4.8);
      } else if (g.payloads.length >= 2) {
        drawPayloadGlyph(ctx, g.payloads[0]!, -5.4, 0, 4.0);
        drawPayloadGlyph(ctx, g.payloads[1]!, 5.4, 0, 4.0);
      } else if (state.chorus.mode === 'chorus' && g.lit) {
        ctx.fillStyle = '#fffaf0';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawGuardianBadges(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      if (g.shattered) continue;
      const r = g.radius * (1 + g.pulse01 * 0.22);
      const bx = g.x - r * 0.85;
      const by = g.y - r * 0.96;
      ctx.save();
      ctx.fillStyle = g.gilded ? '#4a2900' : 'rgba(42, 22, 14, 0.92)';
      ctx.beginPath();
      ctx.arc(bx, by, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.gilded ? '#ffcb2e' : g.lit ? '#fffaf0' : '#c8b8a2';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = g.gilded ? '#fff2a6' : '#f8f2e7';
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
    const intactFrac = Math.max(0, (h.maxCracks - h.crackCount) / Math.max(1, h.maxCracks));

    // Segmented Tier-1 locator ring matching remaining Integrity quarters!
    const segCount = Math.max(1, h.maxCracks);
    const gap = 0.22;
    const span = (Math.PI * 2) / segCount;
    for (let s = 0; s < segCount - h.crackCount; s += 1) {
      const a0 = -Math.PI / 2 + s * span + gap / 2;
      const a1 = -Math.PI / 2 + (s + 1) * span - gap / 2;
      ctx.strokeStyle = state.chorus.readyFull ? '#fffaf0' : 'rgba(246, 240, 228, 0.85)';
      ctx.lineWidth = state.chorus.readyFull ? 4 : 2.8;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius + 9, a0, a1);
      ctx.stroke();
    }

    // Critical 1/4 Integrity hollow pulsing warning halo (NO crimson fill — never mimics Thrower danger!)
    if (h.crackCount >= h.maxCracks - 1) {
      const pulse = 1 + Math.sin(state.tick * 0.24) * 0.14;
      ctx.strokeStyle = '#ff6e64';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, (h.radius + 15) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff3e0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(h.x, h.y, (h.radius + 18) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(30, 15, 8, 0.5)';
    ctx.beginPath();
    ctx.ellipse(h.x + 3, h.y + 8, h.radius * 1.12, h.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(angle);
    if (invulnBlink) ctx.globalAlpha = 0.72;

    // Facing lance caret
    ctx.fillStyle = '#f5efe2';
    ctx.strokeStyle = '#1f120c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(h.radius + 15, 0);
    ctx.lineTo(h.radius - 4, -7.5);
    ctx.lineTo(h.radius - 4, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rigid 3-plate fracture offset at 1/4 Integrity (crackCount >= 3)!
    const splitOff = h.crackCount >= 3 ? 2.4 : 0;

    // Tier-1 Kiln-Slate pauldrons + Porcelain-Ivory mantle (maximum sunlit pop vs terracotta floor!)
    ctx.save();
    ctx.translate(0, -splitOff);
    ctx.fillStyle = h.hitFlash01 > 0.2 ? '#ff8b82' : '#283742';
    ctx.strokeStyle = '#1f120c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-h.radius * 0.94, -h.radius, h.radius * 1.52, h.radius, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(0, splitOff);
    ctx.fillStyle = h.hitFlash01 > 0.2 ? '#ff8b82' : '#283742';
    ctx.strokeStyle = '#1f120c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-h.radius * 0.94, 0, h.radius * 1.52, h.radius, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Porcelain-Ivory central helm dome
    ctx.save();
    ctx.translate(-splitOff * 0.4, 0);
    ctx.fillStyle = h.hitFlash01 > 0.2 ? '#ffdbd8' : '#f5efe2';
    ctx.strokeStyle = '#1f120c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(2, 0, h.radius * 0.64, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sapphire visor core
    ctx.fillStyle = '#1d5ca3';
    ctx.beginPath();
    ctx.arc(5, 0, h.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // Dramatic high-contrast ceramic fractures across helm & pauldrons!
    if (h.crackCount > 0) {
      ctx.strokeStyle = '#fff9ed';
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
      ctx.lineWidth = h.crackCount >= 3 ? 3.4 : 2.8;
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
    }
    ctx.restore();
    ctx.restore();
    void intactFrac;
  }

  private drawBursts(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const b of state.bursts) {
      const a = b.alpha01;
      const ease = 1 - Math.pow(1 - (1 - a), 2);
      ctx.save();

      if (b.kind === 'hero_strike' || b.kind === 'pillar_echo' || b.kind === 'kiln_bell' || b.kind === 'gild_fuse') {
        ctx.strokeStyle = b.gilded ? '#ffcb2e' : b.color;
        ctx.globalAlpha = a * 0.94;
        ctx.lineWidth = (b.kind === 'gild_fuse' ? 10 : b.kind === 'kiln_bell' ? 8 : 6.5) * a + 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
        if (b.kind === 'gild_fuse') {
          ctx.strokeStyle = '#fff2a6';
          ctx.lineWidth = 3 * a;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * 0.78, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (b.kind === 'guardian_cleave') {
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        const r = b.maxRadius * (0.5 + ease * 0.5);
        ctx.fillStyle = b.gilded ? '#ffcb2e' : '#2d8bf0';
        ctx.globalAlpha = a * (b.isAuto ? 0.28 : 0.44);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, -b.halfArc, b.halfArc);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#7ec4ff';
        ctx.globalAlpha = a * 0.94;
        ctx.lineWidth = (b.isAuto ? 8 : 13) * a + 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, -b.halfArc, b.halfArc);
        ctx.stroke();
      } else if (b.kind === 'guardian_lance') {
        const trueRange = Math.max(48, Math.hypot(b.targetX - b.x, b.targetY - b.y));
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);
        const len = trueRange * (0.62 + ease * 0.38);
        const hw = (b.isAuto ? 11 : 19) * (0.55 + a * 0.45);
        ctx.fillStyle = b.gilded ? '#ffcb2e' : '#33d1b0';
        ctx.globalAlpha = a * (b.isAuto ? 0.65 : 0.9);
        ctx.beginPath();
        ctx.moveTo(0, -hw * 0.55);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, hw * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#eafffa';
        ctx.lineWidth = b.isAuto ? 2.6 : 4.2;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(len * 0.96, 0);
        ctx.stroke();
      } else if (b.kind === 'guardian_ram') {
        ctx.strokeStyle = b.gilded ? '#ffcb2e' : '#f29e4c';
        ctx.globalAlpha = a * (b.isAuto ? 0.72 : 0.94);
        ctx.lineWidth = b.isAuto ? 6 : 11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.targetX, b.targetY);
        ctx.stroke();
        ctx.fillStyle = b.gilded ? '#ffb91f' : '#d97622';
        ctx.globalAlpha = a * 0.38;
        ctx.beginPath();
        ctx.arc(b.targetX, b.targetY, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#ffdfb0';
        ctx.globalAlpha = a * 0.94;
        ctx.lineWidth = 3.5 * a + 1.5;
        ctx.stroke();
      } else if (b.kind === 'guardian_volley') {
        const trueRange = Math.max(60, Math.hypot(b.targetX - b.x, b.targetY - b.y));
        ctx.translate(b.x, b.y);
        const rayCount = Math.max(1, Math.round(b.maxRadius));
        const len = trueRange * (0.58 + ease * 0.42);
        for (let i = 0; i < rayCount; i += 1) {
          const frac = rayCount === 1 ? 0 : (i / (rayCount - 1)) * 2 - 1;
          ctx.save();
          ctx.rotate(b.angle + frac * b.halfArc);
          ctx.fillStyle = b.gilded ? '#ffcb2e' : '#cf72d9';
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
          ctx.restore();
        }
      } else if (b.kind === 'guardian_boomerang') {
        const mx = (b.x + b.targetX) * 0.5 + Math.cos(b.angle + Math.PI / 2) * 52;
        const my = (b.y + b.targetY) * 0.5 + Math.sin(b.angle + Math.PI / 2) * 52;
        ctx.strokeStyle = b.gilded ? '#ffcb2e' : '#969df0';
        ctx.globalAlpha = a * 0.92;
        ctx.lineWidth = b.isAuto ? 6 : 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.quadraticCurveTo(mx, my, b.targetX, b.targetY);
        ctx.stroke();
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#e6e8ff';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (b.kind === 'guardian_pulse') {
        ctx.fillStyle = b.gilded ? 'rgba(255, 203, 46, 0.24)' : 'rgba(59, 140, 78, 0.26)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#9de8b0';
        ctx.globalAlpha = a * 0.95;
        ctx.lineWidth = (b.isAuto ? 5 : 8) * a + 1.5;
        ctx.stroke();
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
        ctx.strokeStyle = '#fff6cf';
        ctx.globalAlpha = a;
        ctx.lineWidth = 8 * a + 2;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 8; k += 1) {
          const ka = (k / 8) * Math.PI * 2 + 0.2;
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(ka) * (b.radius * 0.6), b.y + Math.sin(ka) * (b.radius * 0.6));
          ctx.lineTo(b.x + Math.cos(ka) * (b.radius * 1.15), b.y + Math.sin(ka) * (b.radius * 1.15));
          ctx.stroke();
        }
      } else if (b.kind === 'combo_flash_kiln' || b.kind === 'combo_steam' || b.kind === 'combo_brittle' || b.kind === 'seed_pop') {
        ctx.fillStyle = b.color;
        ctx.globalAlpha = a * 0.45;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fffaf0';
        ctx.globalAlpha = a * 0.96;
        ctx.lineWidth = 3.6 * a + 1;
        ctx.stroke();
      } else if (b.kind === 'shard_shatter') {
        for (let i = 0; i < 9; i += 1) {
          const sa = ((b.id * 17 + i * 41) % 360) * (Math.PI / 180);
          const dist = b.radius * (0.55 + ((i * 19) % 10) / 16);
          ctx.save();
          ctx.translate(b.x + Math.cos(sa) * dist, b.y + Math.sin(sa) * dist);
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

export function drawGuardianPortrait(canvas: HTMLCanvasElement, kind: GuardianKind, gilded: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const def = GUARDIAN_CATALOG[kind];
  const pal = GLAZE_PALETTE[def.glaze];
  ctx.save();
  ctx.translate(w / 2, h / 2 + 2);
  const r = Math.min(w, h) * 0.3;
  // Simple glazed bust matching live arena silhouette
  ctx.fillStyle = pal.shade;
  ctx.beginPath();
  ctx.arc(0, 2, r * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.body;
  ctx.strokeStyle = gilded ? '#ffcb2e' : '#f5efe4';
  ctx.lineWidth = gilded ? 3.2 : 2;
  ctx.beginPath();
  if (kind === 'lion') {
    // Jagged sunlit mane crown
    ctx.moveTo(0, -r * 1.24);
    ctx.lineTo(r * 0.42, -r * 0.72);
    ctx.lineTo(r * 1.05, -r * 0.62);
    ctx.lineTo(r * 0.8, 0);
    ctx.lineTo(r * 0.96, r * 0.62);
    ctx.lineTo(0, r * 0.96);
    ctx.lineTo(-r * 0.96, r * 0.62);
    ctx.lineTo(-r * 0.8, 0);
    ctx.lineTo(-r * 1.05, -r * 0.62);
    ctx.lineTo(-r * 0.42, -r * 0.72);
  } else if (kind === 'crane') {
    ctx.moveTo(0, -r * 1.2);
    ctx.lineTo(r * 1.15, -2);
    ctx.lineTo(0, r * 0.85);
    ctx.lineTo(-r * 1.15, -2);
  } else if (kind === 'boar') {
    ctx.moveTo(-r * 0.9, r * 0.8);
    ctx.lineTo(-r * 0.75, -r * 0.75);
    ctx.lineTo(-r * 0.3, -r * 1.2);
    ctx.lineTo(0, -r * 0.7);
    ctx.lineTo(r * 0.3, -r * 1.2);
    ctx.lineTo(r * 0.75, -r * 0.75);
    ctx.lineTo(r * 0.9, r * 0.8);
  } else if (kind === 'owl') {
    // Wide scalloped ear-tufts & drooping twin feathered wings
    ctx.moveTo(-r * 0.78, -r * 1.18);
    ctx.lineTo(-r * 0.24, -r * 0.68);
    ctx.lineTo(r * 0.24, -r * 0.68);
    ctx.lineTo(r * 0.78, -r * 1.18);
    ctx.lineTo(r * 1.18, r * 0.16);
    ctx.lineTo(r * 0.62, r * 0.98);
    ctx.lineTo(0, r * 0.76);
    ctx.lineTo(-r * 0.62, r * 0.98);
    ctx.lineTo(-r * 1.18, r * 0.16);
  } else if (kind === 'ibis') {
    ctx.moveTo(0, -r * 1.24);
    ctx.quadraticCurveTo(r * 1.15, -r * 0.3, r * 0.6, r * 0.82);
    ctx.lineTo(0, r * 0.38);
    ctx.lineTo(-r * 0.6, r * 0.82);
    ctx.quadraticCurveTo(-r * 1.15, -r * 0.3, 0, -r * 1.24);
  } else {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e282d';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
