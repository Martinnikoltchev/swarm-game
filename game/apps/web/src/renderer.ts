import type { GuardianKind, PayloadId } from '@game/sim-core';
import { BakedPortraitProvider } from './baked-assets.js';
import { SunlitWebGL2Renderer } from './webgl2-renderer.js';

export { BakedPortraitProvider as CanvasPortraitProvider } from './baked-assets.js';
export { SunlitWebGL2Renderer as SunlitArenaRenderer } from './webgl2-renderer.js';

let defaultPortraits: BakedPortraitProvider | null = null;
function getPortraits(): BakedPortraitProvider {
  if (!defaultPortraits) defaultPortraits = new BakedPortraitProvider();
  return defaultPortraits;
}

export function drawGuardianPortrait(
  canvas: HTMLCanvasElement,
  kind: GuardianKind,
  gilded: boolean,
): void {
  getPortraits().renderGuardianPortrait(canvas, kind, gilded);
}

export function drawPayloadGlyph(
  ctx: CanvasRenderingContext2D,
  id: PayloadId,
  x: number,
  y: number,
  r: number,
): void {
  const temp = document.createElement('canvas');
  const sz = Math.max(24, Math.round(r * 2.4));
  temp.width = sz;
  temp.height = sz;
  getPortraits().renderPayloadIcon(temp, id);
  ctx.drawImage(temp, x - sz * 0.5, y - sz * 0.5, sz, sz);
}

export function isWebGL2RendererAvailable(): boolean {
  return typeof SunlitWebGL2Renderer === 'function';
}
