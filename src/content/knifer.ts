import type Phaser from 'phaser';
import knifer from './knifer.json';

/**
 * The Kukichin Bahini knife fighter (the level's `enemy.brawler`). Built from
 * art/enemies/knifer-source.png by `python3 scripts/build-hero-sheet.py knifer`,
 * which also writes ./knifer.json: frame size + the frames of each row.
 */
export const KNIFER = {
  texture: 'knifer',
  frameWidth: knifer.frameWidth,
  frameHeight: knifer.frameHeight,
  frames: knifer.frames,
} as const;

type Row = keyof typeof knifer.frames;

/** Looping / one-shot animations made from the rows. */
const ANIMS: Record<string, { row: Row; rate: number; repeat: number }> = {
  idle: { row: 'idle', rate: 6, repeat: -1 },
  run: { row: 'run', rate: 14, repeat: -1 },
  walk: { row: 'walk', rate: 9, repeat: -1 },
  hurt: { row: 'hurt', rate: 12, repeat: 0 },
  die: { row: 'die', rate: 10, repeat: 0 },
};

export type KniferAnim = 'idle' | 'run' | 'walk' | 'hurt' | 'die';

export const kniferAnim = (name: KniferAnim): string => `knifer-${name}`;

/** Frame `i` of a row, e.g. `kniferFrame('throw', 0)` = knife raised overhead. */
export function kniferFrame(row: Row, i = 0): number {
  const frames = KNIFER.frames[row];
  return frames[Math.min(i, frames.length - 1)]!;
}

export function preloadKnifer(scene: Phaser.Scene): void {
  scene.load.spritesheet(KNIFER.texture, knifer.image, {
    frameWidth: KNIFER.frameWidth,
    frameHeight: KNIFER.frameHeight,
  });
}

export function registerKniferAnimations(scene: Phaser.Scene): void {
  if (!scene.textures.exists(KNIFER.texture)) return;
  for (const [name, def] of Object.entries(ANIMS)) {
    const key = kniferAnim(name as KniferAnim);
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: KNIFER.frames[def.row].map((frame) => ({ key: KNIFER.texture, frame })),
      frameRate: def.rate,
      repeat: def.repeat,
    });
  }
}
