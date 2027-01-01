import type { GuardianKind, PayloadId, RenderState } from '@game/sim-core';
import {
  drawSculptedEnemy,
  drawSculptedGuardian,
  drawSculptedHero,
  drawSculptedKiln,
  drawSculptedParapetBoss,
  drawSculptedPayloadGlyph,
  drawSculptedPillar,
  drawSculptedPortrait,
} from './art-entities.js';
import {
  bakeArenaCourtyard,
  drawOuterLimestoneBackdrop,
  drawSunlitDustMotes,
} from './art-textures.js';
import type { BakedCourtyard } from './art-textures.js';

export function drawPayloadGlyph(
  ctx: CanvasRenderingContext2D,
  id: PayloadId,
  x: number,
  y: number,
  r: number,
): void {
  drawSculptedPayloadGlyph(ctx, id, x, y, r);
}

export function drawGuardianPortrait(
  canvas: HTMLCanvasElement,
  kind: GuardianKind,
  gilded: boolean,
): void {
  drawSculptedPortrait(canvas, kind, gilded);
}

export class SunlitArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 960;
  private cssHeight = 600;
  private courtyardCache: BakedCourtyard | null = null;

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

  private getCourtyard(halfW: number, halfH: number): BakedCourtyard {
    if (
      !this.courtyardCache ||
      this.courtyardCache.halfW !== halfW ||
      this.courtyardCache.halfH !== halfH
    ) {
      this.courtyardCache = bakeArenaCourtyard(halfW, halfH);
    }
    return this.courtyardCache;
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;
    ctx.clearRect(0, 0, w, h);

    // Warm sunlit outer limestone courtyard terrace
    drawOuterLimestoneBackdrop(ctx, w, h);

    const arenaW = state.arena.halfWidth * 2;
    const arenaH = state.arena.halfHeight * 2;
    const padX = 56;
    const padTop = 78;
    const padBottom = 34;
    const scale = Math.min((w - padX * 2) / arenaW, (h - padTop - padBottom) / arenaH);
    const centerY = padTop + (h - padTop - padBottom) / 2;

    ctx.save();
    ctx.translate(w / 2 + state.shake.x * scale, centerY + state.shake.y * scale);
    ctx.scale(scale, scale);

    // Cached 2x crisp kiln-baked terracotta courtyard + parapet + corner cistern planters + gatehouse
    const baked = this.getCourtyard(state.arena.halfWidth, state.arena.halfHeight);
    ctx.drawImage(
      baked.canvas,
      -(baked.halfW + baked.padX),
      -(baked.halfH + baked.padTop),
      baked.halfW * 2 + baked.padX * 2,
      baked.halfH * 2 + baked.padTop + baked.padBottom,
    );

    if (!state.boss.spawned && !state.boss.defeated) {
      drawSculptedParapetBoss(ctx, state);
    } else if (state.boss.spawned && !state.boss.defeated) {
      this.drawActiveBossAlcoveBar(ctx, state);
    }

    for (const k of state.kilns) drawSculptedKiln(ctx, k, state);
    for (const p of state.pillars) drawSculptedPillar(ctx, p);
    this.drawDrops(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawChorusRibbon(ctx, state);
    }
    this.drawHeavyTelegraphs(ctx, state);
    this.drawEnemies(ctx, state);
    this.drawGuardians(ctx, state);
    drawSculptedHero(ctx, state);
    this.drawBursts(ctx, state);
    // Keep crimson Thrower/Boss danger rings sharply legible on top of ground bursts!
    this.drawHazards(ctx, state);
    drawSunlitDustMotes(ctx, state.arena.halfWidth, state.arena.halfHeight, state.tick);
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

    // Matching kiln-baked terracotta flagstones inside Beat A live Chorus preview!
    ctx.fillStyle = '#603626';
    ctx.fillRect(0, 0, w, h);
    const tileW = 62;
    const tileH = 52;
    for (let r = 0; r * tileH < h + tileH; r += 1) {
      const off = r % 2 === 1 ? -tileW * 0.5 : 0;
      for (let c = 0; off + c * tileW < w + tileW; c += 1) {
        const fx = off + c * tileW + 1;
        const fy = r * tileH + 1;
        const tone = ((r * 7 + c * 13) % 5) - 2;
        ctx.fillStyle = `rgb(${126 + tone * 3}, ${76 + tone * 2}, ${55 + tone})`;
        ctx.beginPath();
        ctx.roundRect(fx, fy, tileW - 2, tileH - 2, 3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 224, 186, 0.08)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(fx + 1, fy + 1, tileW - 4, tileH - 4);
      }
    }
    const sun = ctx.createRadialGradient(w * 0.14, h * 0.12, 10, w * 0.3, h * 0.3, w * 0.9);
    sun.addColorStop(0, 'rgba(255, 238, 196, 0.16)');
    sun.addColorStop(1, 'rgba(32, 14, 8, 0.2)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.48, h * 0.52);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    this.drawChorusRibbon(ctx, previewState);
    this.drawHeavyTelegraphs(ctx, previewState);
    this.drawEnemies(ctx, previewState);
    this.drawGuardians(ctx, previewState);
    drawSculptedHero(ctx, previewState);
    this.drawBursts(ctx, previewState);
    ctx.restore();
  }

  private drawActiveBossAlcoveBar(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const halfH = state.arena.halfHeight;
    const barW = 176;
    const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
    ctx.save();
    ctx.translate(0, -halfH - 22);

    ctx.fillStyle = '#25140f';
    ctx.strokeStyle = '#ff4b64';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -11, barW, 22, 8);
    ctx.fill();
    ctx.stroke();

    const fillGrad = ctx.createLinearGradient(-barW / 2, 0, barW / 2, 0);
    fillGrad.addColorStop(0, '#a61c34');
    fillGrad.addColorStop(1, '#e82e4e');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(-barW / 2 + 2, -9, Math.max(0, (barW - 4) * hp), 18, 6);
    ctx.fill();

    // Carapace Shard break notches at 33% & 66% (outer rim ticks so label text stays 100% clear)
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.92)';
    ctx.lineWidth = 2;
    for (const frac of [0.33, 0.66]) {
      const nx = -barW / 2 + 2 + (barW - 4) * frac;
      ctx.beginPath();
      ctx.moveTo(nx, -15);
      ctx.lineTo(nx, -11);
      ctx.moveTo(nx, 11);
      ctx.lineTo(nx, 15);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff8ee';
    ctx.font = 'bold 9.2px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`KILN-WARDEN  ${Math.round(hp * 100)}%`, 0, 0.5);
    ctx.restore();
  }

  private drawDrops(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const d of state.drops) {
      const bob = (d.bob01 - 0.5) * 4;
      ctx.save();
      ctx.translate(d.x, d.y + bob);

      // Soft contact shadow directly under hovering pickup
      ctx.fillStyle = 'rgba(28, 12, 8, 0.34)';
      ctx.beginPath();
      ctx.ellipse(1, 8 - bob * 0.5, d.kind === 'shard' ? 6.5 : 5.2, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (d.kind === 'xp') {
        const g = ctx.createRadialGradient(-1.5, -1.5, 1, 0, 0, 6);
        g.addColorStop(0, '#f4fffb');
        g.addColorStop(0.55, '#a8e8d6');
        g.addColorStop(1, '#267864');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#14473a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (d.kind === 'gold') {
        // Matte stamped copper-bronze coin (ZERO molten gold glow!)
        ctx.fillStyle = '#b9772c';
        ctx.strokeStyle = '#573109';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#e8b672';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#f2cfa0';
        ctx.beginPath();
        ctx.arc(-1.8, -1.8, 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Sharp prismatic ice-aqua Shard!
        ctx.fillStyle = '#6fe2e8';
        ctx.strokeStyle = '#14445c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(7.5, -1);
        ctx.lineTo(0, 11);
        ctx.lineTo(-7.5, -1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8ffff';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(3.4, -1);
        ctx.lineTo(0, 2.5);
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
        const my = (hz.sourceY + hz.y) * 0.5 - 36;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255, 68, 96, 0.65)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(hz.sourceX, hz.sourceY - 10);
        ctx.quadraticCurveTo(mx, my, hz.x, hz.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(218, 22, 54, 0.14)';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();

      const innerR = Math.max(4, hz.radius * p);
      ctx.fillStyle = `rgba(255, 38, 70, ${(0.18 + p * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 47, 79, 0.5)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff2a4d';
      ctx.lineWidth = hz.fromBoss ? 5.2 : 4.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      ctx.stroke();

      ctx.strokeStyle = '#ffe5ea';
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
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, range, -halfArc, halfArc);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(255, 76, 98, 0.88)';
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
        ctx.arc(e.x, e.y, (e.radius + 15) * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawChorusRibbon(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const hero = state.hero;
    const standing = state.guardians.filter((g) => !g.shattered);
    if (standing.length === 0) return;

    const evalQuad = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      t: number,
    ): [number, number] => {
      const mt = 1 - t;
      return [
        mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
        mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
      ];
    };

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
      lit: boolean,
    ): void => {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 232, 0.2)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
      ctx.restore();

      if (frac <= 0.01) return;
      ctx.save();
      // Subtle sunlit halo ribbon under crisp bright core
      ctx.strokeStyle = lit ? 'rgba(255, 244, 200, 0.36)' : 'rgba(130, 198, 235, 0.22)';
      ctx.lineWidth = lineWidth + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      const steps = 16;
      const maxStep = Math.max(1, Math.ceil(steps * frac));
      for (let s = 1; s <= maxStep; s += 1) {
        const [px, py] = evalQuad(x0, y0, cx, cy, x1, y1, Math.min(frac, s / steps));
        ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();

      // Animated traveling light bead along active Chorus arc
      if (frac >= 0.15) {
        const beadT = ((state.tick * 0.032) % 1) * frac;
        const [bx, by] = evalQuad(x0, y0, cx, cy, x1, y1, beadT);
        ctx.fillStyle = state.chorus.readyFull ? '#ffffff' : '#fff4cc';
        ctx.beginPath();
        ctx.arc(bx, by, state.chorus.readyFull ? 4.2 : 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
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
        ? 'rgba(255, 252, 238, 0.96)'
        : g0.lit
          ? 'rgba(248, 234, 194, 0.85)'
          : 'rgba(182, 224, 246, 0.72)',
      state.chorus.readyFull ? 4.6 : 3.2,
      g0.lit,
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
        state.chorus.readyFull
          ? 'rgba(255, 252, 238, 0.96)'
          : g.lit
            ? 'rgba(248, 234, 194, 0.85)'
            : 'rgba(182, 224, 246, 0.72)',
        state.chorus.readyFull ? 4.6 : 3.2,
        g.lit,
      );
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const e of state.enemies) {
      drawSculptedEnemy(ctx, e, state.tick);
    }
  }

  private drawGuardians(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      drawSculptedGuardian(ctx, g, state);
    }
  }

  private drawGuardianBadges(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      if (g.shattered) continue;
      const r = g.radius * (1 + g.pulse01 * 0.22);
      const bx = g.x - r * 0.9;
      const by = g.y - r * 1.02;
      ctx.save();
      ctx.fillStyle = g.gilded ? '#4a2900' : 'rgba(34, 18, 12, 0.94)';
      ctx.beginPath();
      ctx.arc(bx, by, 8.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.gilded ? '#ffcb2e' : g.lit ? '#fffaf0' : '#c8b8a2';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.fillStyle = g.gilded ? '#fff2a6' : '#f8f2e7';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(g.slotIndex + 1), bx, by + 0.5);
      ctx.restore();
    }
  }

  private drawBursts(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const b of state.bursts) {
      const a = b.alpha01;
      const ease = 1 - Math.pow(1 - (1 - a), 2);
      ctx.save();

      if (
        b.kind === 'hero_strike' ||
        b.kind === 'pillar_echo' ||
        b.kind === 'kiln_bell' ||
        b.kind === 'gild_fuse'
      ) {
        ctx.strokeStyle = b.gilded ? '#ffcb2e' : b.color;
        ctx.globalAlpha = a * 0.95;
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
        ctx.strokeStyle = b.gilded ? '#fff2a6' : '#8ed0ff';
        ctx.globalAlpha = a * 0.96;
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
          ctx.moveTo(
            b.x + Math.cos(ka) * (b.radius * 0.6),
            b.y + Math.sin(ka) * (b.radius * 0.6),
          );
          ctx.lineTo(
            b.x + Math.cos(ka) * (b.radius * 1.15),
            b.y + Math.sin(ka) * (b.radius * 1.15),
          );
          ctx.stroke();
        }
      } else if (
        b.kind === 'combo_flash_kiln' ||
        b.kind === 'combo_steam' ||
        b.kind === 'combo_brittle' ||
        b.kind === 'seed_pop'
      ) {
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
          ctx.globalAlpha = a * 0.92;
          ctx.beginPath();
          ctx.moveTo(-4.5, -2.5);
          ctx.lineTo(5, 0);
          ctx.lineTo(-1.5, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#2d1a12';
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }
}
