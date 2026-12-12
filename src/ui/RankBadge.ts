import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { RANK_COLORS, type Rank } from '@/systems/levelRank';
import { sfx } from '@/systems/Sfx';

const SIZE = 132;
const STAMP_DELAY_MS = 450;

/**
 * The level rank, stamped onto the results: a big letter in a framed square
 * that slams down from large to its place.
 */
export function showRankBadge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  rank: Rank,
  depth: number,
): Phaser.GameObjects.Container {
  const color = RANK_COLORS[rank];
  const accent = Phaser.Display.Color.HexStringToColor(color).color;
  const frame = scene.add.graphics();
  frame.fillStyle(0x0b1118, 0.9).fillRoundedRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE, 14);
  frame.lineStyle(4, accent, 1).strokeRoundedRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE, 14);
  const label = scene.add
    .text(0, -SIZE / 2 + 16, 'RANK', { fontFamily: GAME.MONO, fontSize: '14px', color: '#c9d6e8' })
    .setOrigin(0.5);
  const letter = scene.add
    .text(0, 10, rank, {
      fontFamily: GAME.FONT,
      fontSize: '86px',
      fontStyle: 'bold',
      color,
      stroke: '#05070b',
      strokeThickness: 8,
    })
    .setOrigin(0.5);

  const badge = scene.add
    .container(x, y, [frame, label, letter])
    .setDepth(depth)
    .setScale(2.4)
    .setAlpha(0);
  scene.tweens.add({
    targets: badge,
    scale: 1,
    alpha: 1,
    angle: { from: -14, to: -6 },
    duration: 260,
    delay: STAMP_DELAY_MS,
    ease: 'Back.easeOut',
    onStart: () => sfx.blip(rank === 'S' ? 880 : 520),
    onComplete: () => scene.cameras.main.shake(120, 0.004),
  });
  return badge;
}
