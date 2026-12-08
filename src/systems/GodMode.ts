import { bus } from '@/core/EventBus';

const STORAGE_KEY = 'decodify.god';

/**
 * Dev-only god mode for playtesting: the hero takes hits (knockback, blink)
 * but never loses a life, and anything that would kill him (pits, spikes,
 * mines) puts him back on the last safe ground instead.
 *
 * Turn on with `?god` in the URL or the 0 key in a level; `?god=0` or 0 again
 * turns it off. It sticks across reloads (localStorage). Production builds
 * ignore all of this.
 */
function initial(): boolean {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return false;
  const param = new URLSearchParams(window.location.search).get('god');
  if (param !== null) {
    const on = param !== '0' && param !== 'off' && param !== 'false';
    save(on);
    return on;
  }
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function save(on: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* private mode: it just won't persist */
  }
}

export const godMode = {
  /** Only dev builds can use it at all. */
  available: Boolean(import.meta.env?.DEV),
  on: initial(),

  toggle(): void {
    if (!this.available) return;
    this.on = !this.on;
    save(this.on);
    bus.emit('god:changed', { on: this.on });
    bus.emit('toast', { text: this.on ? 'God mode ON: you cannot die (0 to turn off)' : 'God mode OFF' });
  },
};
