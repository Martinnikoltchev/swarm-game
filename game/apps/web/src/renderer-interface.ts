import type {
  ChorusPreviewState,
  GuardianKind,
  PayloadId,
  RenderState,
  SimEvent,
} from '@game/sim-core';

/**
 * Clean renderer boundary decoupling `main.ts` from Canvas 2D entity drawing,
 * enabling a drop-in WebGL2 2.5D renderer without rewriting the game loop or UI.
 */
export interface ArenaRenderer {
  /** Resize viewport/backing store on container or devicePixelRatio changes. */
  resize(): void;
  /** Consume authoritative per-tick SimEvents ONCE per simulation step to drive bursts, shake, hit flashes, decals, and callouts. */
  ingestSimEvents(events: readonly SimEvent[], tick: number): void;
  /** Reset transient cosmetic state (bursts, decals, flashes, shake, callouts) on new run or replay seek. */
  resetCosmetics(): void;
  /** Render the authoritative RenderState snapshot onto the primary arena surface. */
  render(state: RenderState): void;
  /** Render the deterministic live Level-Up Chorus preview onto a secondary preview canvas. */
  renderPreview(
    targetCanvas: HTMLCanvasElement,
    previewState: ChorusPreviewState,
    hoveredPayloadId?: PayloadId,
    synergyBadgeText?: string,
  ): void;
  /** Optional teardown hook for GPU/DOM resources. */
  dispose?(): void;
}

/**
 * Portrait and glyph rendering boundary for draft cards, Chorus Line slots, and sideboard items.
 */
export interface PortraitProvider {
  renderGuardianPortrait(canvas: HTMLCanvasElement, kind: GuardianKind, gilded: boolean): void;
  renderPayloadIcon(canvas: HTMLCanvasElement, payloadId: PayloadId): void;
}
