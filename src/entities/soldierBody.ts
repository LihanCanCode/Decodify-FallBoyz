import type Phaser from 'phaser';

/**
 * Collision box shared by every painted soldier on the 88×72 sheets
 * (src/content/characters.ts), in frame pixels. Feet sit on the frame floor.
 */
export const SOLDIER_FRAME = { width: 88, height: 72 } as const;
export const SOLDIER_BODY = { width: 20, height: 46 } as const;

/**
 * Give a soldier sprite its box and stand it on `feetY` at `x`. `frame` is
 * the size of one sheet frame (feet on its bottom edge, body centred).
 */
export function fitSoldier(
  sprite: Phaser.Physics.Arcade.Sprite,
  x: number,
  feetY: number,
  frame: { width: number; height: number } = SOLDIER_FRAME,
): void {
  const body = sprite.body as Phaser.Physics.Arcade.Body;
  const offsetX = (frame.width - SOLDIER_BODY.width) / 2;
  const offsetY = frame.height - SOLDIER_BODY.height;
  body.setSize(SOLDIER_BODY.width, SOLDIER_BODY.height, false);
  body.setOffset(offsetX, offsetY);
  const feetBelowCentre = sprite.scaleY * (offsetY + SOLDIER_BODY.height - sprite.displayOriginY);
  body.reset(x, feetY - feetBelowCentre);
}

/** Bottom edge of the tile whose centre is `tileCentreY`. */
export function tileFloor(tileCentreY: number, tileSize = 32): number {
  return tileCentreY + tileSize / 2;
}
