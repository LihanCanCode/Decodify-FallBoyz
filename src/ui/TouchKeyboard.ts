import Phaser from 'phaser';
import { GAME } from '@/config/game';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM⌫'];
const KEY = { width: 66, height: 60, gap: 8 } as const;
export const ERASE = '⌫';

/**
 * A tappable A-Z keyboard for phones, whose own keyboard cannot open over the
 * canvas. Calls `onKey` with a capital letter or `ERASE`. Returns the pieces so
 * the owner can destroy them with the rest of its panel.
 */
export function buildTouchKeyboard(
  scene: Phaser.Scene,
  top: number,
  depth: number,
  onKey: (key: string) => void,
): Phaser.GameObjects.GameObject[] {
  return ROWS.flatMap((row, r) => {
    const step = KEY.width + KEY.gap;
    const startX = GAME.WIDTH / 2 - ((row.length - 1) * step) / 2;
    const y = top + KEY.height / 2 + r * (KEY.height + KEY.gap);
    return [...row].flatMap((key, i) => {
      const x = startX + i * step;
      const cap = scene.add
        .rectangle(x, y, KEY.width, KEY.height, 0x2a2320, 0.97)
        .setStrokeStyle(2, 0x8a7668)
        .setScrollFactor(0)
        .setDepth(depth)
        .setInteractive();
      const label = scene.add
        .text(x, y, key, { fontFamily: GAME.MONO, fontSize: '28px', color: '#ffe9a8' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(depth);
      cap.on('pointerdown', () => {
        cap.setFillStyle(0x6a5a50, 1);
        onKey(key);
      });
      const release = () => cap.setFillStyle(0x2a2320, 0.97);
      cap.on('pointerup', release).on('pointerout', release);
      return [cap, label];
    });
  });
}
