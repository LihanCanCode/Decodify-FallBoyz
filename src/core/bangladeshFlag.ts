/**
 * The flag of Bangladesh, drawn the same way everywhere in the game (it
 * matches the flag over the Level 4 ending): a bottle-green field with a red
 * disc. Official proportions, length to height 10:6; the disc's radius is a
 * fifth of the length and its centre sits nine-twentieths of the length from
 * the hoist (the pole side), at half height.
 */
export const BD_FLAG = {
  green: '#006a4e',
  red: '#f42a41',
  /** Height for a given length. */
  heightFor: (length: number): number => (length * 6) / 10,
} as const;

/** A lowered, not-yet-reached flag: the same design in faded greys. */
const MUTED = { green: '#6f7a76', red: '#9b8a8d' } as const;

export interface FlagOptions {
  /** The pole is on the right, so the disc sits nearer the right edge. */
  hoistOnRight?: boolean;
  /** Draw it faded (an unvisited checkpoint). */
  muted?: boolean;
}

/** Paint the flag into the rectangle (x, y, w, h) of a canvas. */
export function paintBangladeshFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  options: FlagOptions = {},
): void {
  const colors = options.muted ? MUTED : BD_FLAG;
  ctx.fillStyle = colors.green;
  ctx.fillRect(x, y, w, h);
  const fromHoist = (w * 9) / 20;
  const cx = options.hoistOnRight ? x + w - fromHoist : x + fromHoist;
  ctx.fillStyle = colors.red;
  ctx.beginPath();
  ctx.arc(cx, y + h / 2, w / 5, 0, Math.PI * 2);
  ctx.fill();
}
