import Phaser from 'phaser';

/**
 * The painted soldier sheets in `public/assets/sprites/`, produced from the
 * 2048×2048 source art by `scripts/slice_sprites.py`.
 *
 * Both sheets share one layout: 8 columns × 8 rows of 88×72 frames.
 * Frame index = row * 8 + column. Each row is one animation.
 */
export const SOLDIER_FRAME = { width: 88, height: 72 } as const;

export const SHEETS = {
  hero: 'sheet-hero',
  enemy: 'sheet-enemy',
} as const;

export type SheetKey = (typeof SHEETS)[keyof typeof SHEETS];

interface AnimRow {
  row: number;
  count: number;
  frameRate: number;
  repeat: number;
}

/** Row layout shared by both sheets. */
export const SOLDIER_ANIMS = {
  idle: { row: 0, count: 4, frameRate: 6, repeat: -1 },
  run: { row: 1, count: 8, frameRate: 14, repeat: -1 },
  shoot: { row: 2, count: 4, frameRate: 14, repeat: 0 },
  crouchShoot: { row: 3, count: 4, frameRate: 14, repeat: 0 },
  crawl: { row: 4, count: 6, frameRate: 10, repeat: -1 },
  jump: { row: 5, count: 6, frameRate: 10, repeat: 0 },
  hurt: { row: 6, count: 3, frameRate: 10, repeat: 0 },
  death: { row: 7, count: 6, frameRate: 10, repeat: 0 },
} as const satisfies Record<string, AnimRow>;

export type SoldierAnim = keyof typeof SOLDIER_ANIMS;

/** First frame index of an animation row. */
export function frameOf(anim: SoldierAnim, index = 0): number {
  const def = SOLDIER_ANIMS[anim];
  return def.row * 8 + Math.min(index, def.count - 1);
}

/** Last frame of an animation, e.g. the "lying on the ground" death pose. */
export function lastFrameOf(anim: SoldierAnim): number {
  return frameOf(anim, SOLDIER_ANIMS[anim].count - 1);
}

/** Animation key, e.g. `animKey(SHEETS.hero, 'run')` -> `sheet-hero-run`. */
export function animKey(sheet: SheetKey, anim: SoldierAnim): string {
  return `${sheet}-${anim}`;
}

export function preloadSoldierSheets(scene: Phaser.Scene): void {
  for (const [name, key] of Object.entries(SHEETS)) {
    scene.load.spritesheet(key, `assets/sprites/${name}.png`, {
      frameWidth: SOLDIER_FRAME.width,
      frameHeight: SOLDIER_FRAME.height,
    });
  }
}

/**
 * Registers `<sheet>-<anim>` animations for every sheet that loaded. Painted
 * art looks better with smooth filtering than with the global pixel-art mode.
 */
export function registerSoldierAnimations(scene: Phaser.Scene): void {
  for (const sheet of Object.values(SHEETS)) {
    if (!scene.textures.exists(sheet)) continue;
    scene.textures.get(sheet).setFilter(Phaser.Textures.FilterMode.LINEAR);
    for (const [anim, def] of Object.entries(SOLDIER_ANIMS)) {
      const key = animKey(sheet, anim as SoldierAnim);
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(sheet, {
          start: def.row * 8,
          end: def.row * 8 + def.count - 1,
        }),
        frameRate: def.frameRate,
        repeat: def.repeat,
      });
    }
  }
}
