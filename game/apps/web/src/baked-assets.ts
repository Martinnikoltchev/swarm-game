import { GUARDIAN_CATALOG } from '@game/sim-core';
import type { GuardianKind, PayloadId } from '@game/sim-core';
import type { PortraitProvider } from './renderer-interface.js';

export interface AtlasFrameRect {
  readonly atlas: string;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly px: readonly [number, number, number, number];
  readonly anchorX: number;
  readonly anchorY: number;
  readonly contentW: number;
  readonly contentH: number;
  readonly aspect: number;
}

export interface AtlasManifest {
  readonly schema_version: number;
  readonly textures: {
    readonly terracotta_floor: string;
    readonly limestone_apron: string;
    readonly atlas_guardians: string;
    readonly atlas_actors: string;
    readonly sprite_boss: string;
    readonly atlas_payloads: string;
    readonly atlas_courtyard: string;
    readonly north_archway: string;
    readonly atlas_decor: string;
  };
  readonly frames: Record<string, AtlasFrameRect>;
}

export type AtlasTextureKey = keyof AtlasManifest['textures'];

export interface LoadedBakedAssets {
  readonly manifest: AtlasManifest;
  readonly images: Record<AtlasTextureKey, HTMLImageElement>;
}

let cachedPromise: Promise<LoadedBakedAssets> | null = null;
let cachedAssets: LoadedBakedAssets | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => resolve(img)).catch(() => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => reject(new Error(`Failed to load baked asset: ${src}`));
    img.src = src;
  });
}

export function getLoadedBakedAssets(): LoadedBakedAssets | null {
  return cachedAssets;
}

export function loadBakedAssets(): Promise<LoadedBakedAssets> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const res = await fetch('./assets/atlases.json', { cache: 'no-cache' });
    if (!res.ok) {
      throw new Error(`Failed to fetch ./assets/atlases.json (HTTP ${res.status})`);
    }
    const manifest = (await res.json()) as AtlasManifest;
    const keys = Object.keys(manifest.textures) as AtlasTextureKey[];
    const entries = await Promise.all(
      keys.map(async (key) => {
        const url = `./${manifest.textures[key]}`;
        const img = await loadImage(url);
        return [key, img] as const;
      }),
    );
    const images = {} as Record<AtlasTextureKey, HTMLImageElement>;
    for (const [k, img] of entries) {
      images[k] = img;
    }
    cachedAssets = { manifest, images };
    return cachedAssets;
  })();
  return cachedPromise;
}

export function drawAtlasSprite2D(
  ctx: CanvasRenderingContext2D,
  assets: LoadedBakedAssets,
  frameName: string,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
): boolean {
  const frame = assets.manifest.frames[frameName];
  if (!frame) return false;
  const img = getImageForAtlasPath(assets, frame.atlas);
  if (!img) return false;
  const [sx, sy, sw, sh] = frame.px;
  ctx.drawImage(img, sx, sy, sw, sh, destX, destY, destW, destH);
  return true;
}

export function getImageForAtlasPath(
  assets: LoadedBakedAssets,
  atlasPath: string,
): HTMLImageElement | null {
  const textures = assets.manifest.textures;
  if (atlasPath === textures.atlas_guardians) return assets.images.atlas_guardians;
  if (atlasPath === textures.atlas_actors) return assets.images.atlas_actors;
  if (atlasPath === textures.sprite_boss) return assets.images.sprite_boss;
  if (atlasPath === textures.atlas_payloads) return assets.images.atlas_payloads;
  if (atlasPath === textures.terracotta_floor) return assets.images.terracotta_floor;
  if (atlasPath === textures.limestone_apron) return assets.images.limestone_apron;
  if (atlasPath === textures.atlas_courtyard) return assets.images.atlas_courtyard;
  if (atlasPath === textures.north_archway) return assets.images.north_archway;
  if (atlasPath === textures.atlas_decor) return assets.images.atlas_decor;
  return null;
}

/**
 * Baked painterly PortraitProvider backed by the exact same WebP sprite & medallion atlases
 * rendered in the live WebGL2 arena (ensuring 100% cast cohesion with zero Hard Floor #4 seam).
 * Molten gold rims/sheen are reserved strictly for 3-piece Gild-Fused guardians.
 */
export class BakedPortraitProvider implements PortraitProvider {
  private readonly pendingGuardians: Array<{
    canvas: HTMLCanvasElement;
    kind: GuardianKind;
    gilded: boolean;
  }> = [];
  private readonly pendingPayloads: Array<{
    canvas: HTMLCanvasElement;
    payloadId: PayloadId;
  }> = [];

  public readonly ready: Promise<void>;

  public constructor() {
    this.ready = loadBakedAssets()
      .then(() => {
        this.flushPending();
      })
      .catch((err) => {
        console.error('[BakedPortraitProvider] Atlas load error:', err);
      });
  }

  private flushPending(): void {
    const gList = this.pendingGuardians.splice(0, this.pendingGuardians.length);
    for (const item of gList) {
      if (item.canvas.isConnected) {
        this.renderGuardianPortrait(item.canvas, item.kind, item.gilded);
      }
    }
    const pList = this.pendingPayloads.splice(0, this.pendingPayloads.length);
    for (const item of pList) {
      if (item.canvas.isConnected) {
        this.renderPayloadIcon(item.canvas, item.payloadId);
      }
    }
  }

  public renderGuardianPortrait(
    canvas: HTMLCanvasElement,
    kind: GuardianKind,
    gilded: boolean,
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const def = GUARDIAN_CATALOG[kind];
    const r = Math.min(w, h) * 0.45;
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Glazed-enamel ceramic portrait medallion backdrop (zero mundane gold!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, Math.max(8, r * 0.26));
    ctx.clip();

    const bg = ctx.createRadialGradient(cx - r * 0.24, cy - r * 0.28, r * 0.08, cx, cy, r * 1.38);
    if (gilded) {
      bg.addColorStop(0, '#fff3bf');
      bg.addColorStop(0.38, '#a66d1f');
      bg.addColorStop(1, '#3b2108');
    } else {
      bg.addColorStop(0, def.highlight);
      bg.addColorStop(0.42, def.color);
      bg.addColorStop(1, '#1e1310');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle sunlit diagonal glaze sheen
    const sheen = ctx.createLinearGradient(0, 0, w * 0.72, h * 0.72);
    sheen.addColorStop(0, 'rgba(255, 250, 232, 0.28)');
    sheen.addColorStop(0.42, 'rgba(255, 245, 214, 0.04)');
    sheen.addColorStop(1, 'rgba(12, 8, 6, 0.22)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    const assets = getLoadedBakedAssets();
    if (assets) {
      const pad = w * 0.06;
      const drawS = w - pad * 2;
      if (gilded) {
        ctx.save();
        ctx.shadowColor = '#ffd24a';
        ctx.shadowBlur = Math.max(4, w * 0.09);
        drawAtlasSprite2D(ctx, assets, kind, pad, pad + w * 0.03, drawS, drawS);
        ctx.restore();
      } else {
        drawAtlasSprite2D(ctx, assets, kind, pad, pad + w * 0.03, drawS, drawS);
      }
    } else {
      this.pendingGuardians.push({ canvas, kind, gilded });
    }
    ctx.restore();

    // Beveled ceramic-bronze frame (molten gold strictly when Gild-Fused!)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, Math.max(8, r * 0.26));
    ctx.lineWidth = gilded ? Math.max(2.6, w * 0.045) : Math.max(2.0, w * 0.032);
    ctx.strokeStyle = gilded ? '#ffcb2e' : '#6c492e';
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(
      cx - r + 2,
      cy - r + 2,
      (r - 2) * 2,
      (r - 2) * 2,
      Math.max(6, r * 0.22),
    );
    ctx.lineWidth = Math.max(1, w * 0.015);
    ctx.strokeStyle = gilded ? 'rgba(255, 248, 198, 0.85)' : 'rgba(255, 232, 198, 0.34)';
    ctx.stroke();
    ctx.restore();
  }

  public renderPayloadIcon(canvas: HTMLCanvasElement, payloadId: PayloadId): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const r = Math.min(w, h) * 0.45;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const corner = Math.max(8, r * 0.28);

    // Bright sunlit ceramic glaze backdrop matching guardian portraits (warm palette per payload family!)
    const palette: Record<PayloadId, readonly [string, string, string]> = {
      crescendo_echo: ['#f5efff', '#8e73cc', '#3b2c63'],
      breaker_wedge: ['#fff4e4', '#c9935a', '#593b21'],
      seeded_burst: ['#f2ffe8', '#74b55b', '#2b5222'],
      tempo_spark: ['#fffbe6', '#d4aa55', '#614616'],
      twin_arc: ['#ebfffb', '#4eb09d', '#1c4d45'],
      resin_coat: ['#fff7dc', '#d49a3a', '#694312'],
      kiln_ember: ['#fff0e6', '#d9693b', '#632612'],
      tide_surge: ['#e8fbff', '#459ec2', '#17485c'],
    };
    const [hi, mid, rim] = palette[payloadId];

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, corner);
    ctx.clip();

    const bg = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.28, r * 0.08, cx, cy, r * 1.4);
    bg.addColorStop(0, hi);
    bg.addColorStop(0.55, mid);
    bg.addColorStop(1, rim);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const assets = getLoadedBakedAssets();
    if (assets) {
      const frame = assets.manifest.frames[payloadId];
      const img = frame ? getImageForAtlasPath(assets, frame.atlas) : null;
      if (frame && img) {
        // Inset crop cleanly removes the legacy dark/clipped brown cell border
        const [sx, sy, sw, sh] = frame.px;
        const insetX = sw * 0.125;
        const insetY = sh * 0.125;
        const pad = w * 0.08;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, Math.max(6, corner * 0.72));
        ctx.clip();
        ctx.drawImage(
          img,
          sx + insetX,
          sy + insetY,
          sw - insetX * 2,
          sh - insetY * 2,
          pad,
          pad,
          w - pad * 2,
          h - pad * 2,
        );
        ctx.restore();
      }
    } else {
      this.pendingPayloads.push({ canvas, payloadId });
    }

    // Subtle sunlit diagonal glaze sheen
    const sheen = ctx.createLinearGradient(0, 0, w * 0.74, h * 0.74);
    sheen.addColorStop(0, 'rgba(255, 252, 238, 0.30)');
    sheen.addColorStop(0.45, 'rgba(255, 245, 214, 0.03)');
    sheen.addColorStop(1, 'rgba(18, 10, 6, 0.16)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Beveled sunlit ceramic-bronze medallion rim
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - r, cy - r, r * 2, r * 2, corner);
    ctx.lineWidth = Math.max(2.0, w * 0.032);
    ctx.strokeStyle = '#7d5634';
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(cx - r + 2, cy - r + 2, (r - 2) * 2, (r - 2) * 2, Math.max(6, corner * 0.8));
    ctx.lineWidth = Math.max(1, w * 0.016);
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.52)';
    ctx.stroke();
    ctx.restore();
  }
}
