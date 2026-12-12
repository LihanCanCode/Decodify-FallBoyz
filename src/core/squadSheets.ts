import Phaser from 'phaser';
import { SHEETS } from '@/content/characters';

/**
 * Headgear for the four teammates. Every friend runs on Lihan's sheets, so a
 * tint alone leaves them all in his black helmet. At boot each sheet is copied
 * once per teammate with the dark pixels at the top of each frame repainted in
 * that teammate's gear colour (Labib's bandana, Jehad's cap, Multazam's boonie,
 * Neel's beret); `wearGear` keeps a sprite on its copy while its animations,
 * keyed by the base sheet, play as before.
 */

/** Gear colour per teammate, in CAST.captives order. */
export const GEAR_COLORS = [0x2f5a33, 0x4b5a32, 0x6d6a43, 0x24376a] as const;

const GEAR_SHEETS = [SHEETS.hero, SHEETS.heroUnarmed];
const FRAME = { width: 88, height: 72 };
/** How many rows below the top of the head count as headgear. */
const GEAR_ROWS = 7;
/** Pixels darker than this (0–255 luma) are the helmet. */
const DARK_LUMA = 60;

export function gearKey(sheet: string, mate: number): string {
  return `${sheet}#gear${mate}`;
}

/** Bake every teammate's copy of the hero sheets (once, after loading). */
export function bakeSquadGear(scene: Phaser.Scene): void {
  for (const sheet of GEAR_SHEETS) {
    if (!scene.textures.exists(sheet)) continue;
    const source = scene.textures.get(sheet).getSourceImage() as HTMLImageElement;
    GEAR_COLORS.forEach((color, mate) => {
      const key = gearKey(sheet, mate);
      if (scene.textures.exists(key)) return;
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(source, 0, 0);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      paintGear(image, color);
      ctx.putImageData(image, 0, 0);
      scene.textures.addSpriteSheet(key, canvas as unknown as HTMLImageElement, {
        frameWidth: FRAME.width,
        frameHeight: FRAME.height,
      });
    });
  }
}

function paintGear(image: ImageData, color: number): void {
  const cols = Math.floor(image.width / FRAME.width);
  const rows = Math.floor(image.height / FRAME.height);
  for (let fy = 0; fy < rows; fy++) {
    for (let fx = 0; fx < cols; fx++) paintFrame(image, fx * FRAME.width, fy * FRAME.height, color);
  }
}

function paintFrame(image: ImageData, x0: number, y0: number, color: number): void {
  const { data, width } = image;
  const alphaAt = (x: number, y: number): number => data[(y * width + x) * 4 + 3];
  let top = -1;
  for (let y = y0; y < y0 + FRAME.height && top < 0; y++) {
    for (let x = x0; x < x0 + FRAME.width; x++) {
      if (alphaAt(x, y) > 0) {
        top = y;
        break;
      }
    }
  }
  if (top < 0) return;
  const [r, g, b] = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  for (let y = top; y < Math.min(top + GEAR_ROWS, y0 + FRAME.height); y++) {
    for (let x = x0; x < x0 + FRAME.width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (luma >= DARK_LUMA) continue;
      const shade = 0.65 + (luma / DARK_LUMA) * 0.7;
      data[i] = Math.min(255, r * shade);
      data[i + 1] = Math.min(255, g * shade);
      data[i + 2] = Math.min(255, b * shade);
    }
  }
}

/** Keep `sprite` in teammate `mate`'s headgear for as long as it lives. */
export function wearGear(sprite: Phaser.GameObjects.Sprite, mate: number): void {
  if (mate < 0 || mate >= GEAR_COLORS.length) return;
  const scene = sprite.scene;
  const swap = (): void => {
    const key = gearKey(sprite.texture.key, mate);
    if (scene.textures.exists(key)) sprite.setTexture(key, sprite.frame.name);
  };
  swap();
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, swap);
  sprite.once(Phaser.GameObjects.Events.DESTROY, () =>
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, swap),
  );
}
