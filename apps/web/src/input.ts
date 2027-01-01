import { normalizeInputFrame } from '@game/sim-core';
import type { DraftCommand, SimInputFrame } from '@game/sim-core';

const GAMEPAD_DEADZONE = 0.18;

/**
 * Controller-first keyboard + Gamepad sampler producing normalized SimInputFrame pulses.
 * When a draft overlay (`level_up` or `kiln`) is active, forwards navigation keys cleanly.
 */
export class UnifiedInputSampler {
  private readonly heldKeys = new Set<string>();
  private queuedStrike = false;
  private queuedTogglePause = false;
  private queuedRestart = false;
  private queuedInteract = false;
  private queuedBandSelect: 0 | 1 | 2 = 0;
  private queuedDraftCmd: DraftCommand | null = null;
  private prevPadStrike = false;
  private prevPadPause = false;
  private prevPadRestart = false;
  private prevPadInteract = false;
  private prevPadLb = false;
  private prevPadRb = false;
  private overlayActive = false;

  private onUserGesture: (() => void) | null = null;
  private onToggleMute: (() => void) | null = null;
  private onCycleBand: (() => void) | null = null;
  private onOverlayKey: ((key: string) => boolean) | null = null;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.onUserGesture?.();
    const code = event.code;
    const target = event.target as HTMLElement | null;
    const onInteractiveElement =
      target !== null && (target.tagName === 'BUTTON' || target.tagName === 'INPUT');

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      (code === 'Space' && !onInteractiveElement)
    ) {
      event.preventDefault();
    }

    if (!event.repeat && this.overlayActive && this.onOverlayKey) {
      if (this.onOverlayKey(code)) {
        event.preventDefault();
        return;
      }
    }

    if (!event.repeat) {
      if ((code === 'Space' && !onInteractiveElement) || code === 'KeyJ') {
        this.queuedStrike = true;
      } else if (code === 'KeyE' || code === 'KeyF') {
        this.queuedInteract = true;
      } else if (code === 'KeyP' || code === 'Escape') {
        this.queuedTogglePause = true;
      } else if (code === 'KeyR' || (code === 'Enter' && !onInteractiveElement)) {
        this.queuedRestart = true;
      } else if (code === 'Digit1') {
        this.queuedBandSelect = 1;
      } else if (code === 'Digit2') {
        this.queuedBandSelect = 2;
      } else if (code === 'KeyB') {
        this.onCycleBand?.();
      } else if (code === 'KeyM') {
        this.onToggleMute?.();
      }
    }

    this.heldKeys.add(code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };

  private readonly onPointerDown = (): void => {
    this.onUserGesture?.();
  };

  private readonly onBlur = (): void => {
    this.heldKeys.clear();
  };

  public setOverlayActive(active: boolean): void {
    this.overlayActive = active;
  }

  public setCallbacks(callbacks: {
    onUserGesture?: () => void;
    onToggleMute?: () => void;
    onCycleBand?: () => void;
    onOverlayKey?: (code: string) => boolean;
  }): void {
    this.onUserGesture = callbacks.onUserGesture ?? null;
    this.onToggleMute = callbacks.onToggleMute ?? null;
    this.onCycleBand = callbacks.onCycleBand ?? null;
    this.onOverlayKey = callbacks.onOverlayKey ?? null;
  }

  public attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('blur', this.onBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('blur', this.onBlur);
  }

  public queueStrike(): void {
    this.queuedStrike = true;
  }

  public queueTogglePause(): void {
    this.queuedTogglePause = true;
  }

  public queueRestart(): void {
    this.queuedRestart = true;
  }

  public queueBandSelect(band: 1 | 2): void {
    this.queuedBandSelect = band;
  }

  public queueDraftCmd(cmd: DraftCommand): void {
    this.queuedDraftCmd = cmd;
  }

  public sample(): SimInputFrame {
    let moveX = 0;
    let moveY = 0;

    if (!this.overlayActive) {
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;
    }

    let strike = this.queuedStrike;
    let togglePause = this.queuedTogglePause;
    let restart = this.queuedRestart;
    let interact = this.queuedInteract;
    let bandSelect: 0 | 1 | 2 = this.queuedBandSelect;
    const draftCmd = this.queuedDraftCmd;
    this.queuedStrike = false;
    this.queuedTogglePause = false;
    this.queuedRestart = false;
    this.queuedInteract = false;
    this.queuedBandSelect = 0;
    this.queuedDraftCmd = null;

    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
    if (pad) {
      if (!this.overlayActive) {
        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        const mag = Math.hypot(ax, ay);
        if (mag > GAMEPAD_DEADZONE) {
          const scaled = Math.min(1, (mag - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE));
          moveX += (ax / mag) * scaled;
          moveY += (ay / mag) * scaled;
        }
        if (pad.buttons[14]?.pressed) moveX -= 1;
        if (pad.buttons[15]?.pressed) moveX += 1;
        if (pad.buttons[12]?.pressed) moveY -= 1;
        if (pad.buttons[13]?.pressed) moveY += 1;
      }

      const padStrike = Boolean(pad.buttons[0]?.pressed);
      const padInteract = Boolean(pad.buttons[2]?.pressed);
      const padPause = Boolean(pad.buttons[9]?.pressed);
      const padRestart = Boolean(pad.buttons[3]?.pressed);
      const padLb = Boolean(pad.buttons[4]?.pressed);
      const padRb = Boolean(pad.buttons[5]?.pressed);

      if (padStrike && !this.prevPadStrike) {
        if (this.overlayActive) this.onOverlayKey?.('Enter');
        else strike = true;
      }
      if (padInteract && !this.prevPadInteract) {
        if (this.overlayActive) this.onOverlayKey?.('KeyX');
        else interact = true;
      }
      if (padPause && !this.prevPadPause) togglePause = true;
      if (padRestart && !this.prevPadRestart && !this.overlayActive) restart = true;
      if (padLb && !this.prevPadLb && !this.overlayActive) bandSelect = 1;
      if (padRb && !this.prevPadRb && !this.overlayActive) bandSelect = 2;

      this.prevPadStrike = padStrike;
      this.prevPadInteract = padInteract;
      this.prevPadPause = padPause;
      this.prevPadRestart = padRestart;
      this.prevPadLb = padLb;
      this.prevPadRb = padRb;
    }

    return normalizeInputFrame({
      players: [
        {
          moveX,
          moveY,
          strike,
          togglePause,
          restart,
          bandSelect,
          interact,
          draftCmd,
        },
      ],
    });
  }
}
