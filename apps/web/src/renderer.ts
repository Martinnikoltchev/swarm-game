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
  drawAnimatedCanalShimmer,
  drawOuterLimestoneBackdrop,
  drawSunlitDustMotes,
} from './art-textures.js';
import type { BakedCourtyard } from './art-textures.js';
import {
  drawAftermathDecals,
  drawBossSmokeWisps,
  drawFloatingCallouts,
  drawKilnAmbientWisps,
  drawLayeredBurst,
} from './vfx-system.js';
import type { AftermathDecal, FloatingCallout } from './vfx-system.js';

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

interface DrawableItem {
  y: number;
  draw: () => void;
}

export class SunlitArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1280;
  private cssHeight = 800;
  private courtyardCache: BakedCourtyard | null = null;
  private lastRenderTick = -1;
  private seenBurstIds = new Set<number>();
  private decals: AftermathDecal[] = [];
  private callouts: FloatingCallout[] = [];

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable.');
    this.ctx = context;
    this.resize();
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width || window.innerWidth || 1280));
    const height = Math.max(240, Math.floor(rect.height || window.innerHeight || 800));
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

  private updateCosmeticFx(state: RenderState): void {
    if (state.tick < this.lastRenderTick || state.tick === 0) {
      this.seenBurstIds.clear();
      this.decals = [];
      this.callouts = [];
    }
    this.lastRenderTick = state.tick;

    for (const b of state.bursts) {
      if (this.seenBurstIds.has(b.id)) continue;
      this.seenBurstIds.add(b.id);
      if (this.seenBurstIds.size > 400) {
        const first = this.seenBurstIds.values().next().value;
        if (first !== undefined) this.seenBurstIds.delete(first);
      }

      if (b.kind === 'combo_flash_kiln' || b.kind === 'heavy_slam') {
        this.decals.push({
          id: b.id,
          x: b.kind === 'heavy_slam' ? b.targetX : b.x,
          y: b.kind === 'heavy_slam' ? b.targetY : b.y,
          bornTick: state.tick,
          lifeTicks: 240,
          radius: b.kind === 'heavy_slam' ? 54 : 44,
          kind: 'scorch',
        });
      } else if (b.kind === 'shard_shatter' || b.kind === 'swarmer_pop') {
        this.decals.push({
          id: b.id,
          x: b.x,
          y: b.y,
          bornTick: state.tick,
          lifeTicks: b.kind === 'shard_shatter' ? 280 : 180,
          radius: b.kind === 'shard_shatter' ? 32 : 16,
          kind: 'shards',
        });
      }

      const calloutSpec: { text: string; color: string; scale: number } | null =
        b.kind === 'combo_flash_kiln'
          ? { text: 'FLASH-KILN!', color: '#ffcb52', scale: 1.24 }
          : b.kind === 'combo_steam'
            ? { text: 'STEAM!', color: '#bff6ff', scale: 1.15 }
            : b.kind === 'combo_brittle'
              ? { text: 'BRITTLE!', color: '#9eeaff', scale: 1.12 }
              : b.kind === 'heavy_interrupt'
                ? { text: 'INTERRUPT!', color: '#fff8d4', scale: 1.28 }
                : b.kind === 'gild_fuse'
                  ? { text: 'GILD-FUSED!', color: '#ffdf5e', scale: 1.32 }
                  : b.kind === 'pillar_echo'
                    ? { text: 'ECHO!', color: '#90f5e6', scale: 1.1 }
                    : b.kind === 'shard_shatter' && b.maxRadius >= 70
                      ? { text: 'BREAK!', color: '#ffe5a8', scale: 1.18 }
                      : null;
      if (calloutSpec) {
        let cy = b.y;
        for (let iter = 0; iter < 4; iter += 1) {
          const hit = this.callouts.some(
            (c) => Math.abs(c.x - b.x) < 96 && Math.abs(c.y - cy) < 24,
          );
          if (!hit) break;
          cy -= 24;
        }
        this.callouts.push({
          id: b.id,
          x: b.x,
          y: cy,
          text: calloutSpec.text,
          color: calloutSpec.color,
          bornTick: state.tick,
          lifeTicks: 46,
          scale: calloutSpec.scale,
        });
      }
    }

    if (this.decals.length > 26) this.decals = this.decals.slice(-26);
    this.decals = this.decals.filter((d) => state.tick - d.bornTick < d.lifeTicks);
    if (this.callouts.length > 12) this.callouts = this.callouts.slice(-12);
    this.callouts = this.callouts.filter((c) => state.tick - c.bornTick < c.lifeTicks);
  }

  private drawOpeningHook(ctx: CanvasRenderingContext2D, state: RenderState): void {
    if (state.phase !== 'running' || state.tick > 150) return;
    const alpha = state.tick < 95 ? 1 : Math.max(0, 1 - (state.tick - 95) / 55);
    ctx.save();
    ctx.translate(0, 146);
    ctx.globalAlpha = alpha * 0.96;

    // Warm bronze-ink ribbon banner anchored in lower-mid courtyard (clear of Hero, pillars, Boss & kilns!)
    const bw = 390;
    const bh = 46;
    const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    bg.addColorStop(0, 'rgba(30, 16, 10, 0)');
    bg.addColorStop(0.18, 'rgba(30, 16, 10, 0.86)');
    bg.addColorStop(0.82, 'rgba(30, 16, 10, 0.86)');
    bg.addColorStop(1, 'rgba(30, 16, 10, 0)');
    ctx.fillStyle = bg;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);

    ctx.strokeStyle = 'rgba(228, 186, 120, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-bw * 0.34, -bh / 2 + 1);
    ctx.lineTo(bw * 0.34, -bh / 2 + 1);
    ctx.moveTo(-bw * 0.34, bh / 2 - 1);
    ctx.lineTo(bw * 0.34, bh / 2 - 1);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 18px Georgia, serif';
    ctx.fillStyle = '#f8e6c2';
    ctx.fillText('S U N G L A Z E', 0, -6);
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.fillStyle = '#e0b878';
    ctx.fillText('HOLD THE TERRACE  ·  BREAK THE WARDEN', 0, 12);
    ctx.restore();
  }

  public render(state: RenderState): void {
    this.updateCosmeticFx(state);
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;
    ctx.clearRect(0, 0, w, h);

    // Warm terracotta fallback for ultra-wide viewports beyond cached roof eaves
    drawOuterLimestoneBackdrop(ctx, w, h);

    // Full-bleed viewport framing: combat floor + aqueduct moat fill edge-to-edge while keeping gatehouse horns clear of top Chorus plaque!
    const visibleW = state.arena.halfWidth * 2 + 236;
    const visibleH = state.arena.halfHeight * 2 + 286;
    const scale = Math.min(w / visibleW, h / visibleH) * 1.03;
    const centerY = h * 0.548;

    ctx.save();
    ctx.translate(w / 2 + state.shake.x * scale, centerY + state.shake.y * scale);
    ctx.scale(scale, scale);

    // Cached 2x crisp sunlit Mediterranean courtyard, aqueduct canals, bridges, roof eaves, olive trees
    const baked = this.getCourtyard(state.arena.halfWidth, state.arena.halfHeight);
    ctx.drawImage(
      baked.canvas,
      -(baked.halfW + baked.padX),
      -(baked.halfH + baked.padTop),
      baked.halfW * 2 + baked.padX * 2,
      baked.halfH * 2 + baked.padTop + baked.padBottom,
    );

    // Dancing morning water shimmer inside surrounding turquoise aqueduct canals
    drawAnimatedCanalShimmer(ctx, state.arena.halfWidth, state.arena.halfHeight, state.tick);

    // Minute-0 Kiln-Warden looming over northern fortress archway
    if (!state.boss.spawned && !state.boss.defeated) {
      drawSculptedParapetBoss(ctx, state);
    }

    // Fading aftermath decals strictly BENEATH entities & crimson danger rings (Zero-Puddle Rule!)
    drawAftermathDecals(ctx, this.decals, state.tick);

    // Ground layer: pickups, Chorus ribbon, and Heavy/Boss directional ground telegraphs
    this.drawDrops(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawChorusRibbon(ctx, state);
    }
    this.drawHeavyTelegraphs(ctx, state);

    // True Y-sorted 2.5D depth pass across Kilns, Pillars, Enemies, Guardians & Hero!
    const drawables: DrawableItem[] = [];
    for (const k of state.kilns) {
      drawables.push({ y: k.y, draw: () => drawSculptedKiln(ctx, k, state) });
    }
    for (const p of state.pillars) {
      drawables.push({ y: p.y, draw: () => drawSculptedPillar(ctx, p) });
    }
    for (const e of state.enemies) {
      drawables.push({
        y: e.y,
        draw: () => {
          drawSculptedEnemy(ctx, e, state.tick);
          drawBossSmokeWisps(ctx, e, state.tick);
        },
      });
    }
    for (const g of state.guardians) {
      drawables.push({ y: g.y, draw: () => drawSculptedGuardian(ctx, g, state) });
    }
    drawables.push({ y: state.hero.y, draw: () => drawSculptedHero(ctx, state) });

    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();

    // Hot kiln rising warm steam/ember wisps
    for (const k of state.kilns) drawKilnAmbientWisps(ctx, k, state.tick);

    // Layered painterly kiln-craft VFX bursts (strictly beneath crimson danger rings!)
    for (const b of state.bursts) drawLayeredBurst(ctx, b, state.tick);

    // Top-priority crimson Thrower/Boss danger rings remain 100% unobstructed!
    this.drawHazards(ctx, state);
    drawSunlitDustMotes(ctx, state.arena.halfWidth, state.arena.halfHeight, state.tick);
    drawFloatingCallouts(ctx, this.callouts, state.tick);
    this.drawOpeningHook(ctx, state);
    if (state.boss.spawned && !state.boss.defeated) {
      this.drawActiveBossAlcoveBar(ctx, state);
    }
    if (state.chorus.mode === 'chorus') {
      this.drawGuardianBadges(ctx, state);
    }

    ctx.restore();
  }

  public renderPreview(
    targetCanvas: HTMLCanvasElement,
    previewState: RenderState,
    hoveredPayloadId?: PayloadId,
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Matching warm golden-sienna sunlit terracotta flagstones inside live Beat A preview!
    ctx.fillStyle = '#6f3f2a';
    ctx.fillRect(0, 0, w, h);
    const tileW = 62;
    const tileH = 52;
    for (let r = 0; r * tileH < h + tileH; r += 1) {
      const off = r % 2 === 1 ? -tileW * 0.5 : 0;
      for (let c = 0; off + c * tileW < w + tileW; c += 1) {
        const fx = off + c * tileW + 1;
        const fy = r * tileH + 1;
        const tone = ((r * 7 + c * 13) % 5) - 2;
        ctx.fillStyle = `rgb(${150 + tone * 4}, ${92 + tone * 2}, ${62 + tone * 2})`;
        ctx.beginPath();
        ctx.roundRect(fx, fy, tileW - 2, tileH - 2, 3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 232, 198, 0.1)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(fx + 1, fy + 1, tileW - 4, tileH - 4);
      }
    }
    const sun = ctx.createRadialGradient(w * 0.14, h * 0.12, 10, w * 0.3, h * 0.3, w * 0.9);
    sun.addColorStop(0, 'rgba(255, 240, 200, 0.2)');
    sun.addColorStop(1, 'rgba(32, 14, 8, 0.2)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.48, h * 0.54);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    this.drawChorusRibbon(ctx, previewState);
    this.drawHeavyTelegraphs(ctx, previewState);

    // Differentiated hovered payload preview cue!
    if (hoveredPayloadId === 'twin_arc') {
      ctx.strokeStyle = 'rgba(130, 245, 208, 0.65)';
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-85, 0, 148, -0.85, 0.85);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hoveredPayloadId === 'crescendo_echo') {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#c5b8ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(-40, 0, 92, -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    } else if (hoveredPayloadId === 'tempo_spark') {
      ctx.strokeStyle = 'rgba(255, 240, 180, 0.72)';
      ctx.lineWidth = 2.4;
      for (const oy of [-32, 0, 32]) {
        ctx.beginPath();
        ctx.moveTo(-185, oy);
        ctx.lineTo(-105, oy);
        ctx.stroke();
      }
    }

    for (const e of previewState.enemies) drawSculptedEnemy(ctx, e, previewState.tick);
    for (const g of previewState.guardians) drawSculptedGuardian(ctx, g, previewState);
    drawSculptedHero(ctx, previewState);
    for (const b of previewState.bursts) drawLayeredBurst(ctx, b, previewState.tick);

    if (hoveredPayloadId === 'breaker_wedge') {
      const heavy = previewState.enemies.find((e) => e.role === 'heavy');
      if (heavy) {
        ctx.strokeStyle = '#ffe59c';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(heavy.x, heavy.y - 6, 36, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Crisp corner delta pill badge inside Live Preview
    if (hoveredPayloadId) {
      const deltaLabel =
        hoveredPayloadId === 'crescendo_echo'
          ? 'ECHO ×2 GHOST ARC'
          : hoveredPayloadId === 'tempo_spark'
            ? '+35% CHORUS TEMPO'
            : hoveredPayloadId === 'twin_arc'
              ? '+30% REACH & ARC'
              : hoveredPayloadId === 'breaker_wedge'
                ? 'BONUS VS WINDUP'
                : hoveredPayloadId === 'seeded_burst'
                  ? 'PLANTS POP-SEEDS'
                  : hoveredPayloadId === 'resin_coat'
                    ? 'RESIN SLOW · +EMBER'
                    : hoveredPayloadId === 'kiln_ember'
                      ? 'EMBER BURN · +RESIN'
                      : 'TIDE SHOVE · +EMBER';
      ctx.save();
      ctx.fillStyle = 'rgba(26, 14, 9, 0.88)';
      ctx.strokeStyle = '#c89b52';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(w - 154, 8, 146, 20, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffefc8';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(deltaLabel, w - 81, 18.5);
      ctx.restore();
    }
  }

  private drawActiveBossAlcoveBar(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const halfH = state.arena.halfHeight;
    const barW = 212;
    const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
    ctx.save();
    ctx.translate(0, -halfH - 42);

    ctx.fillStyle = '#24130d';
    ctx.strokeStyle = '#c89652';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -12, barW, 24, 6);
    ctx.fill();
    ctx.stroke();

    const fillGrad = ctx.createLinearGradient(-barW / 2, 0, barW / 2, 0);
    fillGrad.addColorStop(0, '#a61c34');
    fillGrad.addColorStop(1, '#f03858');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(-barW / 2 + 2.5, -9.5, Math.max(0, (barW - 5) * hp), 19, 4);
    ctx.fill();

    // Carapace Shard break ticks on outer rim so label text stays 100% crisp
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.94)';
    ctx.lineWidth = 2;
    for (const frac of [0.33, 0.66]) {
      const nx = -barW / 2 + 2.5 + (barW - 5) * frac;
      ctx.beginPath();
      ctx.moveTo(nx, -16);
      ctx.lineTo(nx, -12);
      ctx.moveTo(nx, 12);
      ctx.lineTo(nx, 16);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff8ee';
    ctx.font = '800 9.6px system-ui, sans-serif';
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

      ctx.fillStyle = 'rgba(28, 12, 8, 0.36)';
      ctx.beginPath();
      ctx.ellipse(1, 8 - bob * 0.5, d.kind === 'shard' ? 7 : 5.6, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (d.kind === 'xp') {
        const g = ctx.createRadialGradient(-1.5, -1.5, 1, 0, 0, 6);
        g.addColorStop(0, '#f4fffb');
        g.addColorStop(0.55, '#92e8d2');
        g.addColorStop(1, '#1d6b58');
        ctx.fillStyle = g;
        ctx.strokeStyle = '#1c0f09';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (d.kind === 'gold') {
        // Matte stamped copper-bronze coin (ZERO molten gold!)
        ctx.fillStyle = '#c48032';
        ctx.strokeStyle = '#3d2208';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#eeba78';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        // Sharp prismatic ice-aqua Shard!
        ctx.fillStyle = '#6fe2e8';
        ctx.strokeStyle = '#123e54';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(8, -1);
        ctx.lineTo(0, 12);
        ctx.lineTo(-8, -1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ebffff';
        ctx.beginPath();
        ctx.moveTo(0, -8.5);
        ctx.lineTo(3.5, -1);
        ctx.lineTo(0, 2.8);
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
        const my = (hz.sourceY + hz.y) * 0.5 - 38;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255, 62, 92, 0.72)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(hz.sourceX, hz.sourceY - 14);
        ctx.quadraticCurveTo(mx, my, hz.x, hz.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(218, 22, 54, 0.16)';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();

      const innerR = Math.max(4, hz.radius * p);
      ctx.fillStyle = `rgba(255, 36, 68, ${(0.2 + p * 0.36).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, innerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 42, 74, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ff264a';
      ctx.lineWidth = hz.fromBoss ? 5.4 : 4.2;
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
      ctx.fillStyle = `rgba(220, 20, 52, ${(0.18 + p * 0.28).toFixed(3)})`;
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
      ctx.strokeStyle = 'rgba(255, 76, 98, 0.9)';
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
        ctx.ellipse(e.x, e.y + 4, (e.radius * 1.48 + 14) * pulse, (e.radius * 0.72 + 8) * pulse, 0, 0, Math.PI * 2);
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
      ctx.strokeStyle = lit ? 'rgba(255, 244, 200, 0.34)' : 'rgba(130, 198, 235, 0.24)';
      ctx.lineWidth = lineWidth + 5;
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

      if (frac >= 0.15) {
        const beadT = ((state.tick * 0.032) % 1) * frac;
        const [bx, by] = evalQuad(x0, y0, cx, cy, x1, y1, beadT);
        ctx.fillStyle = state.chorus.readyFull ? '#ffffff' : '#fff4cc';
        ctx.beginPath();
        ctx.arc(bx, by, state.chorus.readyFull ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const g0 = standing[0]!;
    drawPartialSegment(
      hero.x,
      hero.y + 4,
      (hero.x + g0.x) * 0.5,
      (hero.y + g0.y) * 0.5 + 4,
      g0.x,
      g0.y + 4,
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
      const midX = (prev.x + g.x) * 0.5 + (-dy / len) * 32;
      const midY = (prev.y + g.y) * 0.5 + (dx / len) * 32 + 4;
      drawPartialSegment(
        prev.x,
        prev.y + 4,
        midX,
        midY,
        g.x,
        g.y + 4,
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

  private drawGuardianBadges(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const g of state.guardians) {
      if (g.shattered) continue;
      const r = g.radius * 1.24 * (1 + g.pulse01 * 0.2);
      const bx = g.x - r * 0.92;
      const by = g.y - r * 1.26;
      ctx.save();
      ctx.fillStyle = g.gilded ? '#4a2900' : 'rgba(30, 16, 11, 0.94)';
      ctx.beginPath();
      ctx.arc(bx, by, 8.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = g.gilded ? '#ffcb2e' : g.lit ? '#fffaf0' : '#c89b62';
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
}
