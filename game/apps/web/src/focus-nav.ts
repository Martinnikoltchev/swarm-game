export interface FocusStateSnapshot {
  overlayId: string | null;
  activeZone: string | null;
  zones: string[];
  focusedIndex: number;
  focusedElementId: string | null;
  focusedItemKey: string | null;
  focusedLabel: string | null;
  itemCount: number;
}

interface ZoneBucket {
  name: string;
  axis: 'x' | 'y';
  items: HTMLElement[];
}

function isElementVisibleInOverlay(el: HTMLElement, root: HTMLElement): boolean {
  if (el.hidden) return false;
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  if (el instanceof HTMLInputElement && el.disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;

  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    if (cur.hidden) return false;
    cur = cur.parentElement;
  }
  if (root.hidden) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return true;
}

function getElementCenter(el: HTMLElement): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width * 0.5,
    y: rect.top + rect.height * 0.5,
  };
}

/**
 * Reusable 2D Focus-Zone navigation manager synchronizing keyboard, mouse, and Gamepad focus
 * across all modal overlays (`title`, `level_up`, `kiln`, `paused`, `lost`, `victory`).
 */
export class FocusNavManager {
  private overlayEl: HTMLElement | null = null;
  private overlayId: string | null = null;
  private activeZone: string | null = null;
  private focusedItemKey: string | null = null;
  private focusedEl: HTMLElement | null = null;
  private onFocusChange: ((el: HTMLElement, zone: string, key: string) => void) | null = null;

  public setOnFocusChange(
    cb: ((el: HTMLElement, zone: string, key: string) => void) | null,
  ): void {
    this.onFocusChange = cb;
  }

  private collectZones(): ZoneBucket[] {
    if (!this.overlayEl || this.overlayEl.hidden) return [];
    const nodes = Array.from(this.overlayEl.querySelectorAll<HTMLElement>('[data-focus-item]'));
    const map = new Map<string, ZoneBucket>();
    const order: string[] = [];

    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      if (!el || !isElementVisibleInOverlay(el, this.overlayEl)) continue;
      const zoneHost = el.closest<HTMLElement>('[data-focus-zone]');
      const zoneName = el.dataset['focusZone'] ?? zoneHost?.dataset['focusZone'] ?? 'default';
      const rawAxis = el.dataset['focusAxis'] ?? zoneHost?.dataset['focusAxis'] ?? 'x';
      const axis: 'x' | 'y' = rawAxis === 'y' ? 'y' : 'x';

      let bucket = map.get(zoneName);
      if (!bucket) {
        bucket = { name: zoneName, axis, items: [] };
        map.set(zoneName, bucket);
        order.push(zoneName);
      }
      bucket.items.push(el);
    }

    const buckets: ZoneBucket[] = [];
    for (let i = 0; i < order.length; i += 1) {
      const name = order[i];
      if (!name) continue;
      const b = map.get(name);
      if (b && b.items.length > 0) buckets.push(b);
    }
    return buckets;
  }

  private clearFocusVisuals(): void {
    if (this.overlayEl) {
      const prev = this.overlayEl.querySelectorAll<HTMLElement>('.is-focused');
      for (let i = 0; i < prev.length; i += 1) {
        prev[i]?.classList.remove('is-focused');
      }
    }
    this.focusedEl = null;
  }

  private applyFocus(el: HTMLElement, zoneName: string, emitCallback: boolean): void {
    if (this.overlayEl) {
      const prev = this.overlayEl.querySelectorAll<HTMLElement>('.is-focused');
      for (let i = 0; i < prev.length; i += 1) {
        if (prev[i] !== el) prev[i]?.classList.remove('is-focused');
      }
    }

    el.classList.add('is-focused');
    this.activeZone = zoneName;
    const key = el.dataset['focusItem'] ?? el.id ?? '';
    this.focusedItemKey = key;
    this.focusedEl = el;

    // Preserve active text editing inside save import textarea
    const active = document.activeElement;
    const editingText =
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLInputElement && active.type === 'text');
    if (!editingText && active !== el) {
      try {
        el.focus({ preventScroll: true });
      } catch {
        // Ignore if element is detached
      }
    }

    if (emitCallback) {
      this.onFocusChange?.(el, zoneName, key);
    }
  }

  public setOverlay(
    overlayEl: HTMLElement | null,
    defaultZone?: string,
    defaultItemKey?: string,
  ): void {
    const nextId = overlayEl ? overlayEl.id || null : null;
    const sameOverlay = nextId !== null && nextId === this.overlayId && overlayEl === this.overlayEl;

    if (!sameOverlay) {
      this.clearFocusVisuals();
      this.overlayEl = overlayEl;
      this.overlayId = nextId;
      this.activeZone = defaultZone ?? null;
      this.focusedItemKey = defaultItemKey ?? null;
    }

    if (!overlayEl || overlayEl.hidden) {
      this.clearFocusVisuals();
      this.overlayEl = null;
      this.overlayId = null;
      this.activeZone = null;
      this.focusedItemKey = null;
      return;
    }

    this.refresh(!sameOverlay);
  }

  public refresh(emitCallback = false): void {
    const buckets = this.collectZones();
    if (buckets.length === 0) {
      this.clearFocusVisuals();
      this.activeZone = null;
      this.focusedItemKey = null;
      return;
    }

    // 1. Try exact focusedItemKey in activeZone (or any zone)
    if (this.focusedItemKey) {
      for (let i = 0; i < buckets.length; i += 1) {
        const b = buckets[i];
        if (!b) continue;
        for (let j = 0; j < b.items.length; j += 1) {
          const item = b.items[j];
          if (item && item.dataset['focusItem'] === this.focusedItemKey) {
            this.applyFocus(item, b.name, emitCallback);
            return;
          }
        }
      }
    }

    // 2. Fallback to first item in activeZone
    if (this.activeZone) {
      const targetBucket = buckets.find((b) => b.name === this.activeZone);
      const firstInZone = targetBucket?.items[0];
      if (targetBucket && firstInZone) {
        this.applyFocus(firstInZone, targetBucket.name, emitCallback);
        return;
      }
    }

    // 3. Fallback to first available item
    const firstBucket = buckets[0];
    const firstItem = firstBucket?.items[0];
    if (firstBucket && firstItem) {
      this.applyFocus(firstItem, firstBucket.name, emitCallback);
    }
  }

  public focusByItemKey(itemKey: string, emitCallback = false): boolean {
    const buckets = this.collectZones();
    for (let i = 0; i < buckets.length; i += 1) {
      const b = buckets[i];
      if (!b) continue;
      for (let j = 0; j < b.items.length; j += 1) {
        const item = b.items[j];
        if (item && item.dataset['focusItem'] === itemKey) {
          this.applyFocus(item, b.name, emitCallback);
          return true;
        }
      }
    }
    return false;
  }

  public focusElement(el: HTMLElement, emitCallback = true): void {
    if (!this.overlayEl || !this.overlayEl.contains(el)) return;
    if (!isElementVisibleInOverlay(el, this.overlayEl)) return;
    const zoneHost = el.closest<HTMLElement>('[data-focus-zone]');
    const zoneName = el.dataset['focusZone'] ?? zoneHost?.dataset['focusZone'] ?? 'default';
    this.applyFocus(el, zoneName, emitCallback);
  }

  public cycleZone(delta: -1 | 1): HTMLElement | null {
    const buckets = this.collectZones();
    if (buckets.length === 0) return null;
    const curIdx = buckets.findIndex((b) => b.name === this.activeZone);
    const nextIdx =
      curIdx < 0 ? 0 : (curIdx + delta + buckets.length) % buckets.length;
    const targetBucket = buckets[nextIdx];
    const first = targetBucket?.items[0];
    if (!targetBucket || !first) return null;
    this.applyFocus(first, targetBucket.name, true);
    return first;
  }

  private pickClosestInBucket(bucket: ZoneBucket, refEl: HTMLElement | null): HTMLElement | null {
    if (bucket.items.length === 0) return null;
    if (!refEl) return bucket.items[0] ?? null;
    const refCenter = getElementCenter(refEl);
    let best = bucket.items[0] ?? null;
    let bestDist = Infinity;
    for (let i = 0; i < bucket.items.length; i += 1) {
      const cand = bucket.items[i];
      if (!cand) continue;
      const c = getElementCenter(cand);
      const d =
        bucket.axis === 'x'
          ? Math.abs(c.x - refCenter.x) + Math.abs(c.y - refCenter.y) * 0.25
          : Math.abs(c.y - refCenter.y) + Math.abs(c.x - refCenter.x) * 0.25;
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    return best;
  }

  public move(dx: number, dy: number): HTMLElement | null {
    const buckets = this.collectZones();
    if (buckets.length === 0) return null;

    // Allow Left/Right to nudge focused range slider cleanly on keyboard/gamepad
    if (dx !== 0 && this.focusedEl instanceof HTMLInputElement && this.focusedEl.type === 'range') {
      const min = Number(this.focusedEl.min || '0');
      const max = Number(this.focusedEl.max || '100');
      const step = Number(this.focusedEl.step || '5');
      const cur = Number(this.focusedEl.value || '0');
      const next = Math.max(min, Math.min(max, cur + (dx > 0 ? step : -step)));
      this.focusedEl.value = String(next);
      this.focusedEl.dispatchEvent(new Event('input', { bubbles: true }));
      this.focusedEl.dispatchEvent(new Event('change', { bubbles: true }));
      return this.focusedEl;
    }

    let zIdx = buckets.findIndex((b) => b.name === this.activeZone);
    if (zIdx < 0) zIdx = 0;
    const bucket = buckets[zIdx];
    if (!bucket) return null;

    let itemIdx = this.focusedEl ? bucket.items.indexOf(this.focusedEl) : -1;
    if (itemIdx < 0 && this.focusedItemKey) {
      itemIdx = bucket.items.findIndex((el) => el.dataset['focusItem'] === this.focusedItemKey);
    }
    if (itemIdx < 0) itemIdx = 0;

    const primaryDelta = bucket.axis === 'x' ? dx : dy;
    const crossDelta = bucket.axis === 'x' ? dy : dx;

    if (primaryDelta !== 0) {
      const nextIdx = (itemIdx + (primaryDelta > 0 ? 1 : -1) + bucket.items.length) % bucket.items.length;
      const target = bucket.items[nextIdx];
      if (target) {
        this.applyFocus(target, bucket.name, true);
        return target;
      }
    }

    if (crossDelta !== 0) {
      if (buckets.length > 1) {
        const nextZoneIdx = (zIdx + (crossDelta > 0 ? 1 : -1) + buckets.length) % buckets.length;
        const nextBucket = buckets[nextZoneIdx];
        if (nextBucket) {
          const closest = this.pickClosestInBucket(nextBucket, this.focusedEl);
          if (closest) {
            this.applyFocus(closest, nextBucket.name, true);
            return closest;
          }
        }
      } else if (bucket.items.length > 1) {
        const nextIdx = (itemIdx + (crossDelta > 0 ? 1 : -1) + bucket.items.length) % bucket.items.length;
        const target = bucket.items[nextIdx];
        if (target) {
          this.applyFocus(target, bucket.name, true);
          return target;
        }
      }
    }

    return this.focusedEl;
  }

  public activateFocused(): boolean {
    if (!this.overlayEl || this.overlayEl.hidden) return false;
    if (!this.focusedEl || !isElementVisibleInOverlay(this.focusedEl, this.overlayEl)) {
      this.refresh(false);
    }
    if (!this.focusedEl || !isElementVisibleInOverlay(this.focusedEl, this.overlayEl)) {
      return false;
    }
    if (this.focusedEl instanceof HTMLInputElement && this.focusedEl.type === 'range') {
      return true;
    }
    this.focusedEl.click();
    return true;
  }

  public getFocusedElement(): HTMLElement | null {
    return this.focusedEl;
  }

  public getFocusState(): FocusStateSnapshot {
    const buckets = this.collectZones();
    const zones = buckets.map((b) => b.name);
    const activeBucket = buckets.find((b) => b.name === this.activeZone) ?? null;
    const focusedIndex =
      activeBucket && this.focusedEl ? activeBucket.items.indexOf(this.focusedEl) : -1;
    const itemCount = buckets.reduce((acc, b) => acc + b.items.length, 0);
    const rawLabel =
      this.focusedEl?.getAttribute('aria-label') ??
      this.focusedEl?.textContent?.replace(/\s+/g, ' ').trim() ??
      null;

    return {
      overlayId: this.overlayId,
      activeZone: this.activeZone,
      zones,
      focusedIndex,
      focusedElementId: this.focusedEl && this.focusedEl.id ? this.focusedEl.id : null,
      focusedItemKey: this.focusedItemKey,
      focusedLabel: rawLabel && rawLabel.length > 0 ? rawLabel : null,
      itemCount,
    };
  }
}
