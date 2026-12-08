import Phaser from 'phaser';
import bossMeta from './boss.json';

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
  /**
   * The main hero's own art, unarmed (sliced from art/hero/soldier-source.png).
   * Every captive you rescue wears it, tinted in his squad colour.
   */
  heroUnarmed: 'sheet-heroUnarmed',
  enemy: 'sheet-enemy',
  /** Unarmed enemy: punches and knife work (Level 4 knife fighters). */
  melee: 'sheet-melee',
  /** Unarmed squad mates, green and desert camo (Level 4 finale, ending). */
  friendGreen: 'sheet-friendGreen',
  friendTan: 'sheet-friendTan',
} as const;

export type SheetKey = (typeof SHEETS)[keyof typeof SHEETS];

interface AnimRow {
  row: number;
  count: number;
  frameRate: number;
  repeat: number;
}

/**
 * Row layout shared by every soldier sheet. On the unarmed sheets the same rows
 * hold a punch (`shoot`), a crouch (`crouchShoot`) and a walk (`crawl`).
 */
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
  scene.load.spritesheet(BOSS_SHEET, 'assets/sprites/boss.png', {
    frameWidth: BOSS_FRAME.width,
    frameHeight: BOSS_FRAME.height,
  });
}

/**
 * Registers `<sheet>-<anim>` animations for every sheet that loaded. Painted
 * art looks better with smooth filtering than with the global pixel-art mode.
 */
export function registerSoldierAnimations(scene: Phaser.Scene): void {
  registerBossAnimations(scene);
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

/* ------------------------------------------------------------------ boss */

/**
 * The final boss sheet, built by `scripts/slice_boss.py` from
 * images/final_boss.png. Rows have different frame counts, so the frame
 * indices of each animation come from `boss.json`.
 */
export const BOSS_SHEET = 'sheet-boss';
export const BOSS_FRAME = { width: bossMeta.frameWidth, height: bossMeta.frameHeight } as const;

export type BossAnim = keyof typeof bossMeta.anims;

const BOSS_TIMING: Record<BossAnim, { frameRate: number; repeat: number }> = {
  idle: { frameRate: 7, repeat: -1 },
  walk: { frameRate: 10, repeat: -1 },
  run: { frameRate: 15, repeat: -1 },
  shoot: { frameRate: 18, repeat: -1 },
  throw: { frameRate: 10, repeat: 0 },
  slash: { frameRate: 14, repeat: 0 },
  roll: { frameRate: 12, repeat: 0 },
  hurt: { frameRate: 10, repeat: 0 },
  death: { frameRate: 7, repeat: 0 },
};

export function bossAnimKey(anim: BossAnim): string {
  return `${BOSS_SHEET}-${anim}`;
}

/** A single frame of a boss animation, e.g. the last death frame. */
export function bossFrame(anim: BossAnim, index = 0): number {
  const frames = bossMeta.anims[anim];
  return frames[Math.min(Math.max(index, 0), frames.length - 1)] ?? 0;
}

export function bossFrameCount(anim: BossAnim): number {
  return bossMeta.anims[anim].length;
}

function registerBossAnimations(scene: Phaser.Scene): void {
  if (!scene.textures.exists(BOSS_SHEET)) return;
  scene.textures.get(BOSS_SHEET).setFilter(Phaser.Textures.FilterMode.LINEAR);
  for (const anim of Object.keys(BOSS_TIMING) as BossAnim[]) {
    const key = bossAnimKey(anim);
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: bossMeta.anims[anim].map((frame) => ({ key: BOSS_SHEET, frame })),
      ...BOSS_TIMING[anim],
    });
  }
}
