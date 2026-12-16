import Phaser from 'phaser';
import { isTouchDevice } from '@/core/touchDevice';

/** Keyboard Lock is missing from TypeScript's DOM types, and from Firefox and Safari. */
type LockableKeyboard = { lock?: (keys: string[]) => Promise<void> };

/**
 * Shown as a button on computers only: phones already go fullscreen on the
 * first tap (src/ui/mobileShell.ts).
 */
export function canToggleFullscreen(): boolean {
  return document.fullscreenEnabled && !isTouchDevice();
}

export function isFullscreen(): boolean {
  return Boolean(document.fullscreenElement);
}

let isSwitching = false;

/** Call from a click or key press: browsers refuse fullscreen at any other time. */
export async function toggleFullscreen(): Promise<void> {
  if (isSwitching) return;
  isSwitching = true;
  try {
    if (isFullscreen()) {
      await document.exitFullscreen();
      return;
    }
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Keep a tap of Esc for the game (pause, skip); holding it leaves fullscreen.
    await (navigator as { keyboard?: LockableKeyboard }).keyboard?.lock?.(['Escape']);
  } catch {
    // Refused by the browser or an embedding page: the game plays on in its window.
  } finally {
    isSwitching = false;
  }
}

/** Run `onChange` now and whenever fullscreen starts or ends, until the scene shuts down. */
export function watchFullscreen(scene: Phaser.Scene, onChange: (isOn: boolean) => void): void {
  const sync = (): void => onChange(isFullscreen());
  document.addEventListener('fullscreenchange', sync);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
    document.removeEventListener('fullscreenchange', sync),
  );
  sync();
}
