import { GUARDIAN_CATALOG } from '@game/sim-core';
import type {
  ChorusPreviewState,
  GuardianKind,
  PayloadId,
  RenderState,
  SimEvent,
} from '@game/sim-core';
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
import type { ArenaRenderer, PortraitProvider } from './renderer-interface.js';
import {
  createBurstsFromSimEvent,
  drawAftermathDecals,
  drawBossSmokeWisps,
  drawFloatingCallouts,
  drawKilnAmbientWisps,
  drawLayeredBurst,
  evaluateBurstAtAge,
} from './vfx-system.js';
import type { AftermathDecal, ClientBurst, FloatingCallout } from './vfx-system.js';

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

export class CanvasPortraitProvider implements PortraitProvider {
  public renderGuardianPortrait(
    canvas: HTMLCanvasElement,
    kind: GuardianKind,
    gilded: boolean,
  ): void {
    drawSculptedPortrait(canvas, kind, gilded);
  }

  public renderPayloadIcon(canvas: HTMLCanvasElement, payloadId: PayloadId): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    drawSculptedPayloadGlyph(ctx, payloadId, w * 0.5, h * 0.5, Math.min(w, h) * 0.3);
  }
}

interface DrawableItem {
  y: number;
  draw: () => void;
}

export class SunlitArenaRenderer implements ArenaRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 1280;
  private cssHeight = 800;
  private courtyardCache: BakedCourtyard | null = null;
  private apronCanvas: HTMLCanvasElement | null = null;
  private apronKey = '';
  private lastRenderTick = -1;

  private burstIdSeq = 1;
  private bursts: ClientBurst[] = [];
  private decals: AftermathDecal[] = [];
  private callouts: FloatingCallout[] = [];

  private readonly enemyFlashUntil = new Map<number, number>();
  private readonly guardianFlashUntil = new Map<number, number>();
  private readonly guardianPulseUntil = new Map<number, number>();
  private readonly pillarPulseUntil = new Map<number, number>();
  private heroHitFlashUntil = -1;
  private heroVignetteFlashUntil = -1;

  private shakePower = 0;
  private shakeUntilTick = -1;
  private shakeDuration = 1;
  private camX = 0;
  private camY = 0;
  private camInitialized = false;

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
    this.apronKey = '';
  }

  private drawCachedOuterApron(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    camY: number,
    scale: number,
  ): void {
    // Render seamless limestone pattern anchored cleanly to world coordinates (zero swimming!)
    const tileW = Math.round(84 * scale);
    const tileH = Math.round(54 * scale);
    const modPeriodY = tileH * 2;
    const patKey = `${w}x${h}:${scale.toFixed(3)}`;
    if (!this.apronCanvas || this.apronKey !== patKey) {
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.floor(w + tileW * 2));
      off.height = Math.max(1, Math.floor(h + modPeriodY * 2));
      const octx = off.getContext('2d');
      if (octx) {
        drawOuterLimestoneBackdrop(octx, off.width, off.height, tileW, modPeriodY, scale);
      }
      this.apronCanvas = off;
      this.apronKey = patKey;
    }
    const modX = tileW > 0 ? ((-camX * scale) % tileW + tileW) % tileW : 0;
    const modY = modPeriodY > 0 ? ((-camY * scale) % modPeriodY + modPeriodY) % modPeriodY : 0;
    ctx.drawImage(this.apronCanvas, modX - tileW, modY - modPeriodY);
  }

  public resetCosmetics(): void {
    this.bursts = [];
    this.decals = [];
    this.callouts = [];
    this.enemyFlashUntil.clear();
    this.guardianFlashUntil.clear();
    this.guardianPulseUntil.clear();
    this.pillarPulseUntil.clear();
    this.heroHitFlashUntil = -1;
    this.heroVignetteFlashUntil = -1;
    this.shakePower = 0;
    this.shakeUntilTick = -1;
    this.shakeDuration = 1;
    this.camX = 0;
    this.camY = 0;
    this.camInitialized = false;
    this.lastRenderTick = -1;
  }

  private addShake(tick: number, power: number, durationTicks: number): void {
    const currentRem =
      this.shakeUntilTick > tick
        ? this.shakePower * ((this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration))
        : 0;
    if (power >= currentRem) {
      this.shakePower = power;
      this.shakeDuration = Math.max(4, durationTicks);
      this.shakeUntilTick = tick + this.shakeDuration;
    }
  }

  private pushCallout(
    x: number,
    y: number,
    text: string,
    color: string,
    tick: number,
    scale: number,
  ): void {
    let cy = y;
    for (let iter = 0; iter < 4; iter += 1) {
      const hit = this.callouts.some((c) => Math.abs(c.x - x) < 96 && Math.abs(c.y - cy) < 24);
      if (!hit) break;
      cy -= 24;
    }
    this.callouts.push({
      id: this.burstIdSeq++,
      x,
      y: cy,
      text,
      color,
      bornTick: tick,
      lifeTicks: 46,
      scale,
    });
  }

  public ingestSimEvents(events: readonly SimEvent[], tick: number): void {
    if (tick < this.lastRenderTick) {
      this.resetCosmetics();
    }

    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (!ev) continue;

      const created = createBurstsFromSimEvent(ev, tick, () => this.burstIdSeq++);
      for (let b = 0; b < created.length; b += 1) {
        const item = created[b];
        if (item) this.bursts.push(item);
      }

      switch (ev.type) {
        case 'enemy_hit':
          this.enemyFlashUntil.set(ev.enemyId, tick + 7);
          break;
        case 'enemy_killed':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: ev.role === 'heavy' || ev.role === 'boss' ? 280 : 180,
            radius: ev.role === 'boss' ? 44 : ev.role === 'heavy' ? 30 : 16,
            kind: 'shards',
          });
          if (ev.role === 'heavy') {
            this.addShake(tick, 6, 10);
          }
          break;
        case 'chorus_strike':
          if (ev.isFull) this.addShake(tick, 5.2, 10);
          break;
        case 'guardian_attack':
          this.guardianPulseUntil.set(ev.guardianId, tick + 12);
          break;
        case 'guardian_crack':
          this.guardianFlashUntil.set(ev.guardianId, tick + 10);
          this.addShake(tick, 3.2, 8);
          break;
        case 'guardian_shatter': {
          const def = GUARDIAN_CATALOG[ev.guardianKind];
          this.guardianFlashUntil.set(ev.guardianId, tick + 14);
          this.addShake(tick, 7.5, 14);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 280,
            radius: 32,
            kind: 'shards',
          });
          this.pushCallout(
            ev.x,
            ev.y,
            'SHATTER!',
            ev.gilded ? '#ffdf5e' : def.highlight,
            tick,
            1.16,
          );
          break;
        }
        case 'guardian_reform':
          this.guardianPulseUntil.set(ev.guardianId, tick + 16);
          this.pushCallout(ev.x, ev.y, 'REFORMED!', '#c8f8ec', tick, 1.08);
          break;
        case 'hero_crack':
          // Hero damage NEVER triggers guardian 'BREAK!' toast; drives crisp crimson hit flash + screen shake!
          this.heroHitFlashUntil = tick + 16;
          this.heroVignetteFlashUntil = tick + 28;
          this.addShake(tick, 9.5, 16);
          break;
        case 'hero_down':
          this.heroHitFlashUntil = tick + 30;
          this.heroVignetteFlashUntil = tick + 45;
          this.addShake(tick, 14, 22);
          break;
        case 'heavy_slam':
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.targetX,
            y: ev.targetY,
            bornTick: tick,
            lifeTicks: 240,
            radius: ev.role === 'boss' ? 62 : 52,
            kind: 'scorch',
          });
          this.addShake(tick, ev.role === 'boss' ? 11 : 7.5, 15);
          break;
        case 'heavy_interrupt':
          this.addShake(tick, 8.5, 14);
          this.pushCallout(ev.x, ev.y, 'INTERRUPT!', '#fff8d4', tick, 1.28);
          break;
        case 'combo_trigger':
          if (ev.combo === 'flash_kiln') {
            this.decals.push({
              id: this.burstIdSeq++,
              x: ev.x,
              y: ev.y,
              bornTick: tick,
              lifeTicks: 240,
              radius: 46,
              kind: 'scorch',
            });
            this.addShake(tick, 7.2, 12);
            this.pushCallout(ev.x, ev.y, 'FLASH-KILN!', '#ffcb52', tick, 1.24);
          } else if (ev.combo === 'steam') {
            this.addShake(tick, 4.5, 9);
            this.pushCallout(ev.x, ev.y, 'STEAM!', '#bff6ff', tick, 1.15);
          } else {
            this.addShake(tick, 4.0, 8);
            this.pushCallout(ev.x, ev.y, 'BRITTLE!', '#9eeaff', tick, 1.12);
          }
          break;
        case 'pillar_pulse':
          this.pillarPulseUntil.set(ev.pillarId, tick + 18);
          this.pushCallout(ev.x, ev.y, 'ECHO!', '#90f5e6', tick, 1.1);
          break;
        case 'kiln_ring':
          this.addShake(tick, 6.5, 14);
          break;
        case 'gild_fuse':
          if (ev.guardianId > 0) this.guardianPulseUntil.set(ev.guardianId, tick + 22);
          this.addShake(tick, 8.0, 14);
          this.pushCallout(ev.x, ev.y, 'GILD-FUSED!', '#ffdf5e', tick, 1.32);
          break;
        case 'boss_arrive':
          this.addShake(tick, 12, 22);
          this.pushCallout(ev.x, ev.y, 'KILN-WARDEN!', '#ff9688', tick, 1.34);
          break;
        case 'boss_break':
          this.addShake(tick, 10.5, 18);
          this.decals.push({
            id: this.burstIdSeq++,
            x: ev.x,
            y: ev.y,
            bornTick: tick,
            lifeTicks: 300,
            radius: 44,
            kind: 'shards',
          });
          this.pushCallout(ev.x, ev.y, 'CARAPACE BREAK!', '#ffe5a8', tick, 1.24);
          break;
        case 'victory':
          this.addShake(tick, 9, 20);
          this.pushCallout(ev.x, ev.y, 'WARDEN SHATTERED!', '#fff4bd', tick, 1.38);
          break;
        default:
          break;
      }
    }

    if (this.bursts.length > 140) this.bursts = this.bursts.slice(-140);
    if (this.decals.length > 26) this.decals = this.decals.slice(-26);
    if (this.callouts.length > 12) this.callouts = this.callouts.slice(-12);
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

  private pruneCosmetics(tick: number): void {
    if (tick < this.lastRenderTick) {
      this.resetCosmetics();
    }
    this.lastRenderTick = tick;

    this.bursts = this.bursts.filter((b) => tick >= b.bornTick && tick - b.bornTick < b.lifeTicks);
    this.decals = this.decals.filter((d) => tick >= d.bornTick && tick - d.bornTick < d.lifeTicks);
    this.callouts = this.callouts.filter(
      (c) => tick >= c.bornTick && tick - c.bornTick < c.lifeTicks,
    );

    for (const [id, until] of this.enemyFlashUntil) {
      if (until <= tick) this.enemyFlashUntil.delete(id);
    }
    for (const [id, until] of this.guardianFlashUntil) {
      if (until <= tick) this.guardianFlashUntil.delete(id);
    }
    for (const [id, until] of this.guardianPulseUntil) {
      if (until <= tick) this.guardianPulseUntil.delete(id);
    }
    for (const [id, until] of this.pillarPulseUntil) {
      if (until <= tick) this.pillarPulseUntil.delete(id);
    }
  }

  private getShakeOffset(tick: number): { x: number; y: number } {
    if (this.shakeUntilTick <= tick || this.shakePower <= 0.05) {
      return { x: 0, y: 0 };
    }
    const frac = Math.max(0, Math.min(1, (this.shakeUntilTick - tick) / Math.max(1, this.shakeDuration)));
    const amp = this.shakePower * frac * frac;
    const angle = tick * 2.39996 + this.shakePower;
    return {
      x: Math.cos(angle) * amp,
      y: Math.sin(angle * 1.31) * amp,
    };
  }

  private getFlash01(untilTick: number | undefined, currentTick: number, span: number): number {
    if (untilTick === undefined || untilTick <= currentTick) return 0;
    return Math.max(0, Math.min(1, (untilTick - currentTick) / Math.max(1, span)));
  }

  private drawOpeningHook(ctx: CanvasRenderingContext2D, state: RenderState): void {
    if (state.phase !== 'playing' || state.tick > 150) return;
    const alpha = state.tick < 95 ? 1 : Math.max(0, 1 - (state.tick - 95) / 55);
    ctx.save();
    ctx.translate(0, 146);
    ctx.globalAlpha = alpha * 0.96;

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

  private drawLowIntegrityVignette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RenderState,
  ): void {
    const remaining = state.hero.maxCracks - state.hero.crackCount;
    const isCritical = state.phase === 'playing' && remaining === 1;
    const hitFlash = this.getFlash01(this.heroVignetteFlashUntil, state.tick, 28);

    if (!isCritical && hitFlash <= 0.01) return;

    const pulse = isCritical ? 0.58 + 0.42 * Math.sin(state.tick * 0.16) : 0;
    const edgeAlpha = Math.min(0.68, pulse * 0.44 + hitFlash * 0.46);
    const outerR = Math.hypot(w * 0.5, h * 0.5);
    const innerR = Math.min(w, h) * (isCritical ? 0.34 : 0.40);

    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, innerR, w * 0.5, h * 0.5, outerR);
    vig.addColorStop(0, 'rgba(180, 24, 38, 0)');
    vig.addColorStop(0.58, `rgba(176, 36, 32, ${(edgeAlpha * 0.18).toFixed(3)})`);
    vig.addColorStop(0.84, `rgba(196, 26, 44, ${(edgeAlpha * 0.62).toFixed(3)})`);
    vig.addColorStop(1, `rgba(128, 14, 24, ${edgeAlpha.toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Subtle crisp inner danger edge border when at 1/4 integrity
    if (isCritical) {
      ctx.strokeStyle = `rgba(255, 92, 82, ${(0.35 + pulse * 0.4).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    }
    ctx.restore();
  }

  private drawScreenSpaceBossBar(
    ctx: CanvasRenderingContext2D,
    w: number,
    state: RenderState,
  ): void {
    const barW = Math.min(340, Math.max(240, Math.floor(w * 0.28)));
    const barH = 26;
    const hp = Math.max(0, Math.min(1, state.boss.hpRatio));
    const cx = w * 0.5;
    // Generous top clearance (68px): strictly below 48px top HUD plaques AND strictly above Boss horns/halo!
    const cy = 68;

    ctx.save();
    ctx.translate(cx, cy);

    // Drop shadow & dark bronze backing plate
    ctx.fillStyle = 'rgba(14, 6, 3, 0.62)';
    ctx.beginPath();
    ctx.roundRect(-barW / 2 - 4, -barH / 2 - 3, barW + 8, barH + 8, 9);
    ctx.fill();

    ctx.fillStyle = '#24130d';
    ctx.strokeStyle = '#d4a159';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-barW / 2, -barH / 2, barW, barH, 6);
    ctx.fill();
    ctx.stroke();

    const fillGrad = ctx.createLinearGradient(-barW / 2, 0, barW / 2, 0);
    fillGrad.addColorStop(0, '#a61c34');
    fillGrad.addColorStop(0.65, '#dc2c4b');
    fillGrad.addColorStop(1, '#f54a66');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.roundRect(-barW / 2 + 3, -barH / 2 + 3, Math.max(0, (barW - 6) * hp), barH - 6, 4);
    ctx.fill();

    // Carapace Shard break markers on outer rim so label text stays 100% crisp
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.94)';
    ctx.lineWidth = 2.2;
    for (const frac of [0.33, 0.66]) {
      const nx = -barW / 2 + 3 + (barW - 6) * frac;
      ctx.beginPath();
      ctx.moveTo(nx, -barH / 2 - 4);
      ctx.lineTo(nx, -barH / 2 + 1);
      ctx.moveTo(nx, barH / 2 - 1);
      ctx.lineTo(nx, barH / 2 + 4);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff8ee';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`KILN-WARDEN  ${Math.round(hp * 100)}%`, 0, 0.5);

    // Phase armor / stagger cue right below the Boss bar (zero overlap with bar or Boss sprite!)
    if (state.boss.staggered || state.boss.armored) {
      const tag = state.boss.staggered ? 'EXPOSED  +35% DMG' : `ARMORED  PHASE ${state.boss.breakPhase + 1}/3`;
      const pillW = state.boss.staggered ? 128 : 118;
      ctx.fillStyle = state.boss.staggered ? 'rgba(92, 54, 12, 0.94)' : 'rgba(28, 22, 24, 0.88)';
      ctx.strokeStyle = state.boss.staggered ? '#ffd45e' : '#9aa6b5';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, barH / 2 + 6, pillW, 17, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = state.boss.staggered ? '#fff2b0' : '#dce4ed';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.fillText(tag, 0, barH / 2 + 15);
    }
    ctx.restore();
  }

  private drawOffscreenCues(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: RenderState,
    originX: number,
    originY: number,
    scale: number,
  ): void {
    if (state.phase !== 'playing') return;
    const minX = 56;
    const maxX = w - 56;
    const minY = state.boss.spawned && !state.boss.defeated ? 114 : 96;
    const maxY = h - 88;
    const cx = w * 0.5;
    const cy = h * 0.5;

    const drawChevronPill = (
      tx: number,
      ty: number,
      label: string,
      fill: string,
      stroke: string,
      textColor: string,
      pulse: boolean,
    ): void => {
      const sx = originX + tx * scale;
      const sy = originY + ty * scale;
      if (sx >= 34 && sx <= w - 34 && sy >= 54 && sy <= h - 34) return;

      const dx = sx - cx;
      const dy = sy - cy;
      const ang = Math.atan2(dy, dx);
      const tX = dx !== 0 ? (dx > 0 ? (maxX - cx) / dx : (minX - cx) / dx) : 9999;
      const tY = dy !== 0 ? (dy > 0 ? (maxY - cy) / dy : (minY - cy) / dy) : 9999;
      const t = Math.min(tX, tY);
      const px = Math.max(minX, Math.min(maxX, cx + dx * t));
      const py = Math.max(minY, Math.min(maxY, cy + dy * t));
      const distMeters = Math.max(1, Math.round(Math.hypot(tx - state.hero.x, ty - state.hero.y) / 32));
      const scalePulse = pulse ? 1 + Math.sin(state.tick * 0.2) * 0.08 : 1;

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(scalePulse, scalePulse);

      const fullLabel = `${label} ${distMeters}m`;
      ctx.font = '800 9.5px system-ui, sans-serif';
      const pw = Math.max(66, Math.ceil(ctx.measureText(fullLabel).width) + 16);

      // Directional arrow head placed cleanly outside the pill edge at any angle
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const ax = ca * (pw * 0.5 + 2);
      const ay = sa * 13;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = stroke;
      ctx.strokeStyle = '#1c0f09';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-2, -7);
      ctx.lineTo(1, 0);
      ctx.lineTo(-2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -11, pw, 22, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fullLabel, 0, 0.5);
      ctx.restore();
    };

    // 1. Hot Kilns (or >=85% warm amber pre-heat beacon): up to 2 nearest off-screen kilns
    if (state.economy.kilnHot || state.economy.kilnHeat01 >= 0.85) {
      const sorted = [...state.kilns].sort(
        (a, b) =>
          Math.hypot(a.x - state.hero.x, a.y - state.hero.y) -
          Math.hypot(b.x - state.hero.x, b.y - state.hero.y),
      );
      let shown = 0;
      const urgent = state.economy.kilnHot && (state.economy.needsRepair || state.economy.canAffordPiece);
      for (const k of sorted) {
        if (shown >= 2) break;
        const sx = originX + k.x * scale;
        const sy = originY + k.y * scale;
        if (sx >= 34 && sx <= w - 34 && sy >= 54 && sy <= h - 34) continue;
        drawChevronPill(
          k.x,
          k.y,
          state.economy.kilnHot ? 'KILN' : 'WARM',
          state.economy.kilnHot ? 'rgba(66, 32, 16, 0.94)' : 'rgba(42, 28, 18, 0.86)',
          state.economy.kilnHot ? '#f5b04f' : '#c99352',
          '#fff3db',
          urgent,
        );
        shown += 1;
      }
    }

    // 2. Active Boss edge cue
    if (state.boss.spawned && !state.boss.defeated) {
      const bossEntity = state.enemies.find((e) => e.role === 'boss');
      if (bossEntity) {
        drawChevronPill(
          bossEntity.x,
          bossEntity.y,
          'WARDEN',
          'rgba(86, 16, 26, 0.95)',
          '#ff4762',
          '#ffeef2',
          true,
        );
      }
    }
  }

  public render(state: RenderState): void {
    this.pruneCosmetics(state.tick);
    const ctx = this.ctx;
    const w = this.cssWidth;
    const h = this.cssHeight;
    ctx.clearRect(0, 0, w, h);

    const halfW = state.arena.halfWidth;
    const halfH = state.arena.halfHeight;

    // Constant crisp vertical sightline scale across 16:10 & 16:9 (~1184x740 world visible at 1280x800)
    const scale = Math.min(w / 1160, h / 740);
    const halfViewW = (w * 0.5) / scale;
    const halfViewH = (h * 0.5) / scale;

    // Camera target tracks Hero smoothly; snaps on initial load, reset, or large jump (> 400px)
    const marginX = 115;
    const marginTop = 165;
    const marginBottom = 115;
    const minCamX = Math.min(0, -(halfW + marginX - halfViewW));
    const maxCamX = Math.max(0, halfW + marginX - halfViewW);
    const minCamY = Math.min(0, -(halfH + marginTop - halfViewH));
    const maxCamY = Math.max(0, halfH + marginBottom - halfViewH);
    const targetCamX = Math.max(minCamX, Math.min(maxCamX, state.hero.x));
    const targetCamY = Math.max(minCamY, Math.min(maxCamY, state.hero.y));

    if (!this.camInitialized || state.tick <= 1 || Math.hypot(targetCamX - this.camX, targetCamY - this.camY) > 400) {
      this.camX = targetCamX;
      this.camY = targetCamY;
      this.camInitialized = true;
    } else {
      this.camX += (targetCamX - this.camX) * 0.14;
      this.camY += (targetCamY - this.camY) * 0.14;
    }

    const shake = this.getShakeOffset(state.tick);
    const originX = w * 0.5 - (this.camX - shake.x) * scale;
    const originY = h * 0.5 - (this.camY - shake.y) * scale;

    // Seamless full-viewport sunlit Mediterranean sandstone courtyard apron (world-anchored!)
    this.drawCachedOuterApron(ctx, w, h, this.camX - shake.x, this.camY - shake.y, scale);

    ctx.save();
    ctx.translate(originX, originY);
    ctx.scale(scale, scale);

    // Sub-rect blit of cached 2200x1400 courtyard so SwiftShader rasterizes only visible pixels!
    const baked = this.getCourtyard(halfW, halfH);
    const bakeOriginX = baked.halfW + baked.padX;
    const bakeOriginY = baked.halfH + baked.padTop;
    const viewMinX = this.camX - halfViewW - 24;
    const viewMinY = this.camY - halfViewH - 24;
    const viewMaxX = this.camX + halfViewW + 24;
    const viewMaxY = this.camY + halfViewH + 24;
    const sx = Math.max(0, Math.floor(viewMinX + bakeOriginX));
    const sy = Math.max(0, Math.floor(viewMinY + bakeOriginY));
    const sxEnd = Math.min(baked.canvas.width, Math.ceil(viewMaxX + bakeOriginX));
    const syEnd = Math.min(baked.canvas.height, Math.ceil(viewMaxY + bakeOriginY));
    const sw = sxEnd - sx;
    const sh = syEnd - sy;
    if (sw > 0 && sh > 0) {
      ctx.drawImage(baked.canvas, sx, sy, sw, sh, sx - bakeOriginX, sy - bakeOriginY, sw, sh);
    }

    // Dancing morning water shimmer inside surrounding turquoise aqueduct canals
    drawAnimatedCanalShimmer(ctx, halfW, halfH, state.tick);

    // Minute-0 Kiln-Warden looming over northern fortress archway
    if (!state.boss.spawned && !state.boss.defeated) {
      drawSculptedParapetBoss(ctx, state);
    }

    // Clipped inner-arena ground combat pass (aftermath decals + Heavy/Boss telegraphs NEVER spill past walls!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-halfW + 1, -halfH + 1, halfW * 2 - 2, halfH * 2 - 2, 9);
    ctx.clip();
    drawAftermathDecals(ctx, this.decals, state.tick);
    this.drawHeavyTelegraphs(ctx, state);
    ctx.restore();

    // Ground layer: pickups and Chorus ribbon
    this.drawDrops(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawChorusRibbon(ctx, state);
    }

    // True Y-sorted 2.5D depth pass across Kilns, Pillars, Enemies, Guardians & Hero!
    const drawables: DrawableItem[] = [];
    for (const k of state.kilns) {
      drawables.push({ y: k.y, draw: () => drawSculptedKiln(ctx, k, state) });
    }
    for (const p of state.pillars) {
      const pPulse = this.getFlash01(this.pillarPulseUntil.get(p.id), state.tick, 18);
      drawables.push({ y: p.y, draw: () => drawSculptedPillar(ctx, p, pPulse) });
    }
    for (const e of state.enemies) {
      const eFlash = this.getFlash01(this.enemyFlashUntil.get(e.id), state.tick, 7);
      drawables.push({
        y: e.y,
        draw: () => {
          drawSculptedEnemy(ctx, e, state.tick, eFlash);
          drawBossSmokeWisps(ctx, e, state.tick);
        },
      });
    }
    for (const g of state.guardians) {
      const gPulse = this.getFlash01(this.guardianPulseUntil.get(g.id), state.tick, 12);
      const gFlash = this.getFlash01(this.guardianFlashUntil.get(g.id), state.tick, 10);
      drawables.push({
        y: g.y,
        draw: () => drawSculptedGuardian(ctx, g, state, gPulse, gFlash),
      });
    }
    const heroFlash = this.getFlash01(this.heroHitFlashUntil, state.tick, 16);
    const strikeSwing = Math.max(0, 1 - (state.tick - state.chorus.lastStrikeTick) / 14);
    drawables.push({
      y: state.hero.y,
      draw: () => drawSculptedHero(ctx, state, heroFlash, strikeSwing),
    });

    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();

    // Hot kiln rising warm steam/ember wisps
    for (const k of state.kilns) drawKilnAmbientWisps(ctx, k, state.tick);

    // Clipped inner-arena combat VFX bursts & top-priority crimson hazards (ZERO bleed past courtyard wall/moat!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-halfW + 1, -halfH + 1, halfW * 2 - 2, halfH * 2 - 2, 9);
    ctx.clip();
    for (let i = 0; i < this.bursts.length; i += 1) {
      const raw = this.bursts[i];
      if (!raw) continue;
      const evaluated = evaluateBurstAtAge(raw, state.tick - raw.bornTick);
      if (evaluated) drawLayeredBurst(ctx, evaluated, state.tick);
    }
    this.drawHazards(ctx, state);
    ctx.restore();

    drawSunlitDustMotes(ctx, halfW, halfH, state.tick);
    drawFloatingCallouts(ctx, this.callouts, state.tick);
    this.drawOpeningHook(ctx, state);
    if (state.chorus.mode === 'chorus') {
      this.drawGuardianBadges(ctx, state);
    }

    ctx.restore();

    // Screen-space feedback layers (always crisp, never occluded by world geometry)
    this.drawLowIntegrityVignette(ctx, w, h, state);
    if (state.boss.spawned && !state.boss.defeated) {
      this.drawScreenSpaceBossBar(ctx, w, state);
    }
    this.drawOffscreenCues(ctx, w, h, state, originX, originY, scale);
  }

  public renderPreview(
    targetCanvas: HTMLCanvasElement,
    previewState: ChorusPreviewState,
    hoveredPayloadId?: PayloadId,
    synergyBadgeText?: string,
  ): void {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Warm golden-sienna sunlit terracotta flagstones inside live Beat A preview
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

    // Deterministically reconstruct active preview bursts & hit flashes from previewTimelineEvents!
    const previewBursts: ClientBurst[] = [];
    const enemyFlash = new Map<number, number>();
    const guardianPulse = new Map<number, number>();
    let previewId = 10000;
    for (let i = 0; i < previewState.previewTimelineEvents.length; i += 1) {
      const item = previewState.previewTimelineEvents[i];
      if (!item) continue;
      if (item.event.type === 'enemy_hit' && item.ageTicks <= 7) {
        enemyFlash.set(item.event.enemyId, Math.max(enemyFlash.get(item.event.enemyId) ?? 0, 1 - item.ageTicks / 7));
      } else if (item.event.type === 'guardian_attack' && item.ageTicks <= 12) {
        guardianPulse.set(
          item.event.guardianId,
          Math.max(guardianPulse.get(item.event.guardianId) ?? 0, 1 - item.ageTicks / 12),
        );
      }
      const spawned = createBurstsFromSimEvent(
        item.event,
        item.emittedAtCycleTick,
        () => previewId++,
      );
      for (let b = 0; b < spawned.length; b += 1) {
        const raw = spawned[b];
        if (!raw) continue;
        const evalB = evaluateBurstAtAge(raw, item.ageTicks);
        if (evalB) previewBursts.push(evalB);
      }
    }

    ctx.save();
    ctx.translate(w * 0.48, h * 0.54);
    const scale = Math.min(w / 460, h / 185);
    ctx.scale(scale, scale);

    this.drawChorusRibbon(ctx, previewState);
    this.drawHeavyTelegraphs(ctx, previewState);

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

    for (const e of previewState.enemies) {
      drawSculptedEnemy(ctx, e, previewState.tick, enemyFlash.get(e.id) ?? 0);
    }
    for (const g of previewState.guardians) {
      drawSculptedGuardian(ctx, g, previewState, guardianPulse.get(g.id) ?? 0, 0);
    }
    const previewStrikeSwing = Math.max(
      0,
      1 - (previewState.tick - previewState.chorus.lastStrikeTick) / 14,
    );
    drawSculptedHero(ctx, previewState, 0, previewStrikeSwing);
    for (const b of previewBursts) {
      drawLayeredBurst(ctx, b, previewState.tick);
    }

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

    // Dynamic corner delta/synergy pill badge inside Live Preview (ZERO hardcoded +EMBER!)
    if (hoveredPayloadId) {
      const fallbackLabel =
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
                    ? 'RESIN · +EMBER / +TIDE'
                    : hoveredPayloadId === 'kiln_ember'
                      ? 'EMBER · +RESIN / +TIDE'
                      : 'TIDE · +EMBER / +RESIN';
      const deltaLabel = synergyBadgeText && synergyBadgeText.length > 0 ? synergyBadgeText : fallbackLabel;
      ctx.save();
      ctx.font = '800 9.5px system-ui, sans-serif';
      const textW = ctx.measureText(deltaLabel).width;
      const pillW = Math.max(142, Math.min(w - 16, Math.ceil(textW) + 20));
      ctx.fillStyle = 'rgba(26, 14, 9, 0.90)';
      ctx.strokeStyle = synergyBadgeText?.startsWith('COMBO:') ? '#56e0c2' : '#c89b52';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(w - pillW - 8, 8, pillW, 21, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = synergyBadgeText?.startsWith('COMBO:') ? '#d8fff4' : '#ffefc8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(deltaLabel, w - pillW * 0.5 - 8, 19);
      ctx.restore();
    }
  }

  private drawDrops(ctx: CanvasRenderingContext2D, state: RenderState): void {
    for (const d of state.drops) {
      const bob = Math.sin(d.ageTicks * 0.12 + d.id * 0.9) * 2.2;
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
      const range = e.role === 'boss' ? 215 : 175;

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
        ctx.ellipse(
          e.x,
          e.y + 4,
          (e.radius * 1.48 + 14) * pulse,
          (e.radius * 0.72 + 8) * pulse,
          0,
          0,
          Math.PI * 2,
        );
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

    const g0 = standing[0];
    if (!g0) return;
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
      const prev = standing[i - 1];
      const g = standing[i];
      if (!prev || !g) continue;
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
      const pulse01 = this.getFlash01(this.guardianPulseUntil.get(g.id), state.tick, 12);
      const r = g.radius * 1.24 * (1 + pulse01 * 0.2);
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
