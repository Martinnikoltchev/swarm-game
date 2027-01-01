import { normalizeInputFrame } from '@game/sim-core';
import type { DraftCommand, SimInputFrame, SimPhase } from '@game/sim-core';

const GAMEPAD_DEADZONE = 0.18;
const GAMEPAD_OVERLAY_THRESHOLD = 0.45;
const OVERLAY_REPEAT_INITIAL_MS = 240;
const OVERLAY_REPEAT_INTERVAL_MS = 130;

export type OverlayNavAction =
  | 'nav_left'
  | 'nav_right'
  | 'nav_up'
  | 'nav_down'
  | 'confirm'
  | 'back'
  | 'action_x'
  | 'action_y'
  | 'toggle_lock'
  | 'shard_reroll'
  | 'prev_zone'
  | 'next_zone'
  | 'start'
  | 'restart_run';

function isTextEditingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'TEXTAREA') return true;
  if (target instanceof HTMLInputElement) {
    const t = target.type.toLowerCase();
    return t === 'text' || t === 'search' || t === 'url' || t === 'email' || t === 'password';
  }
  return target.isContentEditable;
}

/**
 * Modal-gated controller-first keyboard + Gamepad sampler producing normalized SimInputFrame pulses.
 * - Active `'playing'` combat strictly blocks destructive/menu hotkeys (`Enter`, `R`, `B`, `1`-`5`, `L`, `LB`/`RB`, `Y`).
 * - ALL overlays (`title`, `level_up`, `kiln`, `paused`, `lost`, `victory`) support full Gamepad
 *   Left Stick + D-pad navigation with repeat/debounce plus A/B/X/Y/LB/RB/Start bindings.
 */
export class UnifiedInputSampler {
  private readonly heldKeys = new Set<string>();
  private queuedStrike = false;
  private queuedTogglePause = false;
  private queuedRestart = false;
  private queuedInteract = false;
  private queuedStartRun = false;
  private queuedBandSelect: 0 | 1 | 2 = 0;
  private queuedDraftCmd: DraftCommand | null = null;

  private prevPadA = false;
  private prevPadB = false;
  private prevPadX = false;
  private prevPadY = false;
  private prevPadLb = false;
  private prevPadRb = false;
  private prevPadStart = false;

  private lastOverlayDir: 'left' | 'right' | 'up' | 'down' | null = null;
  private nextOverlayRepeatAt = 0;
  private currentPhase: SimPhase = 'title';

  private onUserGesture: (() => void) | null = null;
  private onToggleMute: (() => void) | null = null;
  private onOverlayAction: ((action: OverlayNavAction) => boolean) | null = null;

  private isOverlayPhase(): boolean {
    return this.currentPhase !== 'playing';
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.onUserGesture?.();
    const code = event.code;

    if (isTextEditingElement(event.target)) {
      if (code === 'Escape') {
        (event.target as HTMLElement).blur();
        event.preventDefault();
      }
      return;
    }

    const onInteractiveEl =
      event.target instanceof HTMLElement &&
      (event.target.tagName === 'BUTTON' || event.target.tagName === 'INPUT');
    const onRangeInput =
      event.target instanceof HTMLInputElement && event.target.type === 'range';

    // Global mute shortcut (non-destructive)
    if (!event.repeat && code === 'KeyM') {
      event.preventDefault();
      this.onToggleMute?.();
      return;
    }

    if (this.isOverlayPhase()) {
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'Tab'
      ) {
        event.preventDefault();
      }

      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.onOverlayAction?.('nav_left');
        return;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        this.onOverlayAction?.('nav_right');
        return;
      }
      if (code === 'ArrowUp' || code === 'KeyW') {
        this.onOverlayAction?.('nav_up');
        return;
      }
      if (code === 'ArrowDown' || code === 'KeyS') {
        this.onOverlayAction?.('nav_down');
        return;
      }

      if (event.repeat) return;

      if (code === 'Tab') {
        this.onOverlayAction?.(event.shiftKey ? 'prev_zone' : 'next_zone');
        return;
      }
      if (code === 'BracketLeft') {
        this.onOverlayAction?.('prev_zone');
        return;
      }
      if (code === 'BracketRight') {
        this.onOverlayAction?.('next_zone');
        return;
      }
      if (code === 'Enter' || (code === 'Space' && !onRangeInput)) {
        event.preventDefault();
        this.onOverlayAction?.('confirm');
        return;
      }
      if (code === 'Escape' || code === 'Backspace') {
        event.preventDefault();
        this.onOverlayAction?.('back');
        return;
      }
      if (code === 'KeyP') {
        if (this.currentPhase === 'paused' || this.currentPhase === 'kiln') {
          event.preventDefault();
          this.onOverlayAction?.('back');
        }
        return;
      }
      if (code === 'KeyX') {
        event.preventDefault();
        this.onOverlayAction?.('action_x');
        return;
      }
      if (code === 'KeyQ') {
        event.preventDefault();
        this.onOverlayAction?.('shard_reroll');
        return;
      }
      if (code === 'KeyL') {
        event.preventDefault();
        this.onOverlayAction?.('toggle_lock');
        return;
      }
      if (code === 'KeyY') {
        event.preventDefault();
        this.onOverlayAction?.('action_y');
        return;
      }
      if (code === 'KeyR' && (this.currentPhase === 'lost' || this.currentPhase === 'victory')) {
        event.preventDefault();
        this.onOverlayAction?.('restart_run');
        return;
      }
      return;
    }

    // Active `'playing'` combat phase: strictly modal-gate destructive & menu hotkeys!
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      (code === 'Space' && !onInteractiveEl)
    ) {
      event.preventDefault();
    }

    if (!event.repeat) {
      if ((code === 'Space' && !onInteractiveEl) || code === 'KeyJ') {
        this.queuedStrike = true;
      } else if (code === 'KeyE' || code === 'KeyF') {
        this.queuedInteract = true;
      } else if (code === 'KeyP' || code === 'Escape') {
        event.preventDefault();
        this.queuedTogglePause = true;
      }
      // Deliberately ignore Enter, KeyR, KeyB, Digit1-5, KeyL, KeyX, KeyY during `'playing'`!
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
    this.lastOverlayDir = null;
  };

  public setPhase(phase: SimPhase): void {
    if (this.currentPhase !== phase) {
      this.currentPhase = phase;
      this.lastOverlayDir = null;
      this.nextOverlayRepeatAt = 0;
      if (phase !== 'playing') {
        this.heldKeys.clear();
      }
    }
  }

  public setOverlayActive(active: boolean): void {
    if (!active && this.currentPhase !== 'playing') {
      this.setPhase('playing');
    }
  }

  public setCallbacks(callbacks: {
    onUserGesture?: () => void;
    onToggleMute?: () => void;
    onOverlayAction?: (action: OverlayNavAction) => boolean;
  }): void {
    this.onUserGesture = callbacks.onUserGesture ?? null;
    this.onToggleMute = callbacks.onToggleMute ?? null;
    this.onOverlayAction = callbacks.onOverlayAction ?? null;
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

  public queueStartRun(): void {
    this.queuedStartRun = true;
  }

  public queueBandSelect(band: 1 | 2): void {
    this.queuedBandSelect = band;
  }

  public queueDraftCmd(cmd: DraftCommand): void {
    this.queuedDraftCmd = cmd;
  }

  private getConnectedGamepad(): Gamepad | null {
    if (typeof navigator.getGamepads !== 'function') return null;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i += 1) {
      const p = pads[i];
      if (p && p.connected) return p;
    }
    return null;
  }

  private pollGamepadButtonsAndNav(nowMs: number): {
    moveX: number;
    moveY: number;
    strike: boolean;
    interact: boolean;
    togglePause: boolean;
  } {
    let moveX = 0;
    let moveY = 0;
    let strike = false;
    let interact = false;
    let togglePause = false;

    const pad = this.getConnectedGamepad();
    if (!pad) {
      this.prevPadA = false;
      this.prevPadB = false;
      this.prevPadX = false;
      this.prevPadY = false;
      this.prevPadLb = false;
      this.prevPadRb = false;
      this.prevPadStart = false;
      this.lastOverlayDir = null;
      return { moveX, moveY, strike, interact, togglePause };
    }

    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const dpadUp = Boolean(pad.buttons[12]?.pressed);
    const dpadDown = Boolean(pad.buttons[13]?.pressed);
    const dpadLeft = Boolean(pad.buttons[14]?.pressed);
    const dpadRight = Boolean(pad.buttons[15]?.pressed);

    const padA = Boolean(pad.buttons[0]?.pressed);
    const padB = Boolean(pad.buttons[1]?.pressed);
    const padX = Boolean(pad.buttons[2]?.pressed);
    const padY = Boolean(pad.buttons[3]?.pressed);
    const padLb = Boolean(pad.buttons[4]?.pressed);
    const padRb = Boolean(pad.buttons[5]?.pressed);
    const padStart = Boolean(pad.buttons[9]?.pressed);

    if (
      padA ||
      padB ||
      padX ||
      padY ||
      padLb ||
      padRb ||
      padStart ||
      dpadUp ||
      dpadDown ||
      dpadLeft ||
      dpadRight
    ) {
      this.onUserGesture?.();
    }

    const inOverlay = this.isOverlayPhase();

    if (inOverlay) {
      // Full Left Stick + D-pad navigation with repeat/debounce in ALL overlays!
      let dir: 'left' | 'right' | 'up' | 'down' | null = null;
      if (dpadLeft) dir = 'left';
      else if (dpadRight) dir = 'right';
      else if (dpadUp) dir = 'up';
      else if (dpadDown) dir = 'down';
      else if (Math.abs(ax) >= GAMEPAD_OVERLAY_THRESHOLD || Math.abs(ay) >= GAMEPAD_OVERLAY_THRESHOLD) {
        if (Math.abs(ax) >= Math.abs(ay)) {
          dir = ax < 0 ? 'left' : 'right';
        } else {
          dir = ay < 0 ? 'up' : 'down';
        }
      }

      if (dir === null) {
        this.lastOverlayDir = null;
        this.nextOverlayRepeatAt = 0;
      } else if (dir !== this.lastOverlayDir) {
        this.lastOverlayDir = dir;
        this.nextOverlayRepeatAt = nowMs + OVERLAY_REPEAT_INITIAL_MS;
        this.onOverlayAction?.(
          dir === 'left'
            ? 'nav_left'
            : dir === 'right'
              ? 'nav_right'
              : dir === 'up'
                ? 'nav_up'
                : 'nav_down',
        );
      } else if (nowMs >= this.nextOverlayRepeatAt) {
        this.nextOverlayRepeatAt = nowMs + OVERLAY_REPEAT_INTERVAL_MS;
        this.onOverlayAction?.(
          dir === 'left'
            ? 'nav_left'
            : dir === 'right'
              ? 'nav_right'
              : dir === 'up'
                ? 'nav_up'
                : 'nav_down',
        );
      }

      if (padA && !this.prevPadA) this.onOverlayAction?.('confirm');
      if (padB && !this.prevPadB) this.onOverlayAction?.('back');
      if (padX && !this.prevPadX) this.onOverlayAction?.('action_x');
      if (padY && !this.prevPadY) this.onOverlayAction?.('action_y');
      if (padLb && !this.prevPadLb) this.onOverlayAction?.('prev_zone');
      if (padRb && !this.prevPadRb) this.onOverlayAction?.('next_zone');
      if (padStart && !this.prevPadStart) this.onOverlayAction?.('start');
    } else {
      // Active `'playing'` combat controls (strictly non-destructive: no Y/LB/RB resets!)
      const mag = Math.hypot(ax, ay);
      if (mag > GAMEPAD_DEADZONE) {
        const scaled = Math.min(1, (mag - GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE));
        moveX += (ax / mag) * scaled;
        moveY += (ay / mag) * scaled;
      }
      if (dpadLeft) moveX -= 1;
      if (dpadRight) moveX += 1;
      if (dpadUp) moveY -= 1;
      if (dpadDown) moveY += 1;

      if (padA && !this.prevPadA) strike = true;
      if (padX && !this.prevPadX) interact = true;
      if (padStart && !this.prevPadStart) togglePause = true;
    }

    this.prevPadA = padA;
    this.prevPadB = padB;
    this.prevPadX = padX;
    this.prevPadY = padY;
    this.prevPadLb = padLb;
    this.prevPadRb = padRb;
    this.prevPadStart = padStart;

    return { moveX, moveY, strike, interact, togglePause };
  }

  /**
   * Poll Gamepad navigation even when simulation ticks are frozen or paused in an overlay.
   */
  public pollOverlayGamepad(nowMs = performance.now()): void {
    if (!this.isOverlayPhase()) return;
    this.pollGamepadButtonsAndNav(nowMs);
  }

  public sample(): SimInputFrame {
    const padRes = this.pollGamepadButtonsAndNav(performance.now());

    let moveX = 0;
    let moveY = 0;

    if (!this.isOverlayPhase()) {
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;
      moveX += padRes.moveX;
      moveY += padRes.moveY;
    }

    let strike = this.queuedStrike;
    let togglePause = this.queuedTogglePause;
    const restart = this.queuedRestart;
    let interact = this.queuedInteract;
    const startRun = this.queuedStartRun;
    const bandSelect: 0 | 1 | 2 = this.queuedBandSelect;
    const draftCmd = this.queuedDraftCmd;

    this.queuedStrike = false;
    this.queuedTogglePause = false;
    this.queuedRestart = false;
    this.queuedInteract = false;
    this.queuedStartRun = false;
    this.queuedBandSelect = 0;
    this.queuedDraftCmd = null;

    if (!this.isOverlayPhase()) {
      if (padRes.strike) strike = true;
      if (padRes.interact) interact = true;
      if (padRes.togglePause) togglePause = true;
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
          startRun,
          draftCmd,
        },
      ],
    });
  }
}
