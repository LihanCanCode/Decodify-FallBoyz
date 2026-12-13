import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { CREDIT_LINES, type CreditStyle } from '@/content/credits';

const STYLES: Record<CreditStyle, { size: number; color: string; gap: number }> = {
  title: { size: 34, color: '#ffd166', gap: 14 },
  heading: { size: 16, color: '#ffd166', gap: 8 },
  name: { size: 19, color: '#f4f8ff', gap: 6 },
  note: { size: 14, color: '#a9b8cc', gap: 6 },
  memory: { size: 21, color: '#f3e3b5', gap: 6 },
  gap: { size: 0, color: '', gap: 18 },
};

/**
 * The credits block, centred on x with its top at y. Returns the container
 * and its height so callers can scroll or centre it.
 */
export function buildCredits(
  scene: Phaser.Scene,
  x: number,
  y: number,
): { container: Phaser.GameObjects.Container; height: number } {
  const container = scene.add.container(x, y).setDepth(DEPTH.overlay + 1);
  let cursor = 0;
  for (const line of CREDIT_LINES) {
    const style = STYLES[line.style];
    if (line.style !== 'gap') {
      const text = scene.add
        .text(0, cursor, line.text, {
          fontFamily: GAME.FONT,
          fontSize: `${style.size}px`,
          fontStyle: line.style === 'note' ? 'normal' : 'bold',
          color: style.color,
          stroke: '#05040a',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0);
      if (line.style === 'heading' || line.style === 'title') text.setLetterSpacing(3);
      container.add(text);
      cursor += text.height;
    }
    cursor += style.gap;
  }
  return { container, height: cursor };
}

/** Credits over a dimmed screen; any click, ENTER or ESC closes them. */
export function openCreditsOverlay(scene: Phaser.Scene, onClose: () => void): void {
  const shade = scene.add
    .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05070c, 0.98)
    .setOrigin(0)
    .setDepth(DEPTH.overlay)
    .setInteractive();
  const { container, height } = buildCredits(scene, GAME.WIDTH / 2, 0);
  container.setY((GAME.HEIGHT - height) / 2 - 12);
  const hint = scene.add
    .text(GAME.WIDTH / 2, GAME.HEIGHT - 22, 'Click or press ESC to close', {
      fontFamily: GAME.FONT,
      fontSize: '13px',
      color: '#ffe08a',
    })
    .setOrigin(0.5)
    .setDepth(DEPTH.overlay + 1);
  const parts = [shade, container, hint];
  parts.forEach((part) => part.setAlpha(0));
  scene.tweens.add({ targets: parts, alpha: 1, duration: 250 });

  const keyboard = scene.input.keyboard;
  const close = (): void => {
    keyboard?.off('keydown-ESC', close);
    keyboard?.off('keydown-ENTER', close);
    parts.forEach((part) => part.destroy());
    onClose();
  };
  shade.once('pointerdown', close);
  keyboard?.once('keydown-ESC', close);
  keyboard?.once('keydown-ENTER', close);
}
