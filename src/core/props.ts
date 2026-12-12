import type Phaser from 'phaser';
import { DEPTH } from '@/config/game';

/**
 * Baked scenery props loaded from PNG. The minefield sign is baked by
 * `scripts/bake-mine-sign.mjs`, so its Bangla lettering never depends on a
 * font being installed on the player's machine.
 */
export const PROP_TEX = {
  mineSign: 'prop-mine-sign',
} as const;

/** Portrait ids with a painted image in public/assets/faces/ (from art/faces/face/). */
export const FACE_PHOTOS = [
  'hero',
  'captive1',
  'captive2',
  'captive3',
  'captive4',
  'fallen',
  'officer',
  'sergeant',
  'commander',
  'squad',
] as const;

export function preloadProps(scene: Phaser.Scene): void {
  scene.load.image(PROP_TEX.mineSign, 'assets/props/mine-sign.png');
  for (const id of FACE_PHOTOS) scene.load.image(`face-photo-${id}`, `assets/faces/${id}.png`);
}

/** "সাবধান! মাইন" (Careful! Mines) on a post, standing on `feetY`. */
export function placeMineSign(
  scene: Phaser.Scene,
  x: number,
  feetY: number,
): Phaser.GameObjects.Image {
  return scene.add
    .image(x, feetY, PROP_TEX.mineSign)
    .setOrigin(0.5, 1)
    .setDepth(DEPTH.hazards - 1);
}
