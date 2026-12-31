import { normalizeInputFrame } from '@game/sim-core';
import type { SimInputFrame } from '@game/sim-core';

const GAMEPAD_DEADZONE = 0.18;

/**
 * Controller-first keyboard + Gamepad sampler producing normalized SimInputFrame pulses.
 */
export class UnifiedInputSampler {
  private readonly heldKeys = new Set<string>();
  private queuedStrike = false;
  private queuedTogglePause = false;
  private queuedRestart = false;
  private prevPadStrike = false;
  private prevPadPause = false;
  private prevPadRestart = false;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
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

    if (!event.repeat) {
      if ((code === 'Space' && !onInteractiveElement) || code === 'KeyJ') {
        this.queuedStrike = true;
      } else if (code === 'KeyP' || code === 'Escape') {
        this.queuedTogglePause = true;
      } else if (code === 'KeyR') {
        this.queuedRestart = true;
      }
    }

    this.heldKeys.add(code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.heldKeys.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.heldKeys.clear();
  };

  public attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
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

  public sample(): SimInputFrame {
    let moveX = 0;
    let moveY = 0;

    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;

    let strike = this.queuedStrike;
    let togglePause = this.queuedTogglePause;
    let restart = this.queuedRestart;
    this.queuedStrike = false;
    this.queuedTogglePause = false;
    this.queuedRestart = false;

    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads.find((p): p is Gamepad => p !== null && p.connected);
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      const mag = Math.hypot(ax, ay);
      if (mag > GAMEPAD_DEADZONE) {
        const scaled = Math.min(1, (mag - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE));
        moveX += (ax / mag) * scaled;
        moveY += (ay / mag) * scaled;
      }

      // D-pad support (standard gamepad mapping buttons 12-15)
      if (pad.buttons[14]?.pressed) moveX -= 1;
      if (pad.buttons[15]?.pressed) moveX += 1;
      if (pad.buttons[12]?.pressed) moveY -= 1;
      if (pad.buttons[13]?.pressed) moveY += 1;

      const padStrike = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed);
      const padPause = Boolean(pad.buttons[9]?.pressed);
      const padRestart = Boolean(pad.buttons[3]?.pressed);

      if (padStrike && !this.prevPadStrike) strike = true;
      if (padPause && !this.prevPadPause) togglePause = true;
      if (padRestart && !this.prevPadRestart) restart = true;

      this.prevPadStrike = padStrike;
      this.prevPadPause = padPause;
      this.prevPadRestart = padRestart;
    }

    return normalizeInputFrame({
      players: [
        {
          moveX,
          moveY,
          strike,
          togglePause,
          restart,
        },
      ],
    });
  }
}
