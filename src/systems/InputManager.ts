/**
 * One global input abstraction: keyboard today, touch (and whatever you add)
 * behind the same four intents.
 *
 * Game code never asks "is Space down?" — it asks for the *intent*:
 * `input.left`, `input.right`, `input.jumpHeld`, `input.consumeJump()`.
 */

const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const DOWN_KEYS = ['ArrowDown', 'KeyS'];
const JUMP_KEYS = ['Space', 'KeyZ', 'KeyW', 'ArrowUp'];
const FIRE_KEYS = ['KeyF', 'KeyJ', 'KeyX'];
const GRENADE_KEYS = ['KeyG', 'KeyK'];
const UP_KEYS = ['ArrowUp', 'KeyW'];

const CAPTURED = new Set([...LEFT_KEYS, ...RIGHT_KEYS, ...DOWN_KEYS, ...JUMP_KEYS, ...FIRE_KEYS, ...GRENADE_KEYS]);

export type TouchAction = 'left' | 'right' | 'jump' | 'fire' | 'down' | 'grenade' | 'knife';

class InputManager {
  private held = new Set<string>();
  private jumpQueued = false;
  private grenadeQueued = false;
  private touch: Record<TouchAction, boolean> = {
    left: false,
    right: false,
    jump: false,
    fire: false,
    down: false,
    grenade: false,
    knife: false,
  };
  /** On-screen presses not yet read by `consumeTouch`. */
  private touchTaps = new Set<TouchAction>();

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  // No preventDefault here: Phaser ignores events that are already
  // default-prevented, which silently broke menu keys (arrows, Space) in every
  // scene. Page scrolling is blocked by Phaser's key capture instead (main.ts).
  private onKeyDown = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      if (event.repeat) return;
      this.held.add(event.code);
      if (JUMP_KEYS.includes(event.code)) this.jumpQueued = true;
      if (GRENADE_KEYS.includes(event.code)) this.grenadeQueued = true;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    if (CAPTURED.has(event.code)) {
      this.held.delete(event.code);
    }
  };

  private onBlur = (): void => {
    this.held.clear();
    this.releaseTouch();
  };

  get left(): boolean {
    return this.touch.left || LEFT_KEYS.some((k) => this.held.has(k));
  }

  get right(): boolean {
    return this.touch.right || RIGHT_KEYS.some((k) => this.held.has(k));
  }

  get down(): boolean {
    return this.touch.down || DOWN_KEYS.some((k) => this.held.has(k));
  }

  /** True while the grenade button is held; a fresh press throws one. */
  get grenade(): boolean {
    return this.touch.grenade || GRENADE_KEYS.some((k) => this.held.has(k));
  }

  /** Up intent, used to raise the grenade aim. Shares keys with jump. */
  get up(): boolean {
    return UP_KEYS.some((k) => this.held.has(k));
  }

  /** True while a fire button is held. The player applies its own fire rate. */
  get fire(): boolean {
    return this.touch.fire || FIRE_KEYS.some((k) => this.held.has(k));
  }

  /** True while a jump button is held — used for variable jump height. */
  get jumpHeld(): boolean {
    return this.touch.jump || JUMP_KEYS.some((k) => this.held.has(k));
  }

  /**
   * Returns true exactly once per jump press. The player calls this every
   * frame; the result feeds the jump buffer.
   */
  consumeJump(): boolean {
    if (!this.jumpQueued) return false;
    this.jumpQueued = false;
    return true;
  }

  /**
   * Returns true exactly once per grenade press, even for a tap shorter than
   * a frame (polling the held state would miss it).
   */
  consumeGrenade(): boolean {
    if (!this.grenadeQueued) return false;
    this.grenadeQueued = false;
    return true;
  }

  /** Called by on-screen touch buttons. */
  setTouch(action: TouchAction, down: boolean): void {
    this.touch[action] = down;
    if (down) this.touchTaps.add(action);
    if (action === 'jump' && down) this.jumpQueued = true;
    if (action === 'grenade' && down) this.grenadeQueued = true;
  }

  /**
   * True exactly once per tap of an on-screen button. For scenes that listen to
   * their own keys (Level 4's grenade and knife) and only miss the touch side.
   */
  consumeTouch(action: TouchAction): boolean {
    return this.touchTaps.delete(action);
  }

  /** Let go of every on-screen button, e.g. when the buttons disappear. */
  releaseTouch(): void {
    for (const action of Object.keys(this.touch) as TouchAction[]) this.touch[action] = false;
    this.touchTaps.clear();
  }

  /** Drop transient state between levels so a held key does not leak. */
  clearTransient(): void {
    this.jumpQueued = false;
    this.grenadeQueued = false;
    this.touchTaps.clear();
  }

  destroy(): void {
    if (typeof window === 'undefined') return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}

export const input = new InputManager();
