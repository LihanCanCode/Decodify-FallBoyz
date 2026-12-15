import type Phaser from 'phaser';
import { isTouchDevice } from '@/core/touchDevice';

/** `lock` is missing from TypeScript's DOM types and from iPhones. */
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>;
};

/**
 * Phone extras around the canvas: fullscreen in landscape on the first tap, and
 * a paused game while the phone is upright. The "rotate your phone" message
 * itself is `#rotate` in index.html, shown by CSS alone.
 */
export function installMobileShell(game: Phaser.Game): void {
  if (!isTouchDevice()) return;

  window.addEventListener('contextmenu', (event) => event.preventDefault());
  // Once only, so a player who leaves fullscreen is not forced back into it.
  window.addEventListener('pointerup', () => void enterFullscreen(), { once: true });
  document.getElementById('rotate')?.addEventListener('click', () => void enterFullscreen());

  const portrait = window.matchMedia('(orientation: portrait)');
  const sync = (): void => {
    if (portrait.matches) game.pause();
    else game.resume();
  };
  portrait.addEventListener('change', sync);
  if (portrait.matches) sync();
}

/** Best effort: browsers may refuse either step, and the game plays on without them. */
async function enterFullscreen(): Promise<void> {
  const root = document.documentElement;
  try {
    if (!document.fullscreenElement) await root.requestFullscreen?.({ navigationUI: 'hide' });
    await (screen.orientation as LockableOrientation | undefined)?.lock?.('landscape');
  } catch {
    // Not allowed here (iPhone, embedded page): the rotate message still guides the player.
  }
}
