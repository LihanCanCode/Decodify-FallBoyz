import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { FALLS_SIZE, JUNGLE_TEX } from '@/core/jungleTextures';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/**
 * Parallax backdrop. The theme's `backdrop` picks the painter:
 *  - `hills` (default): three layers of shapes at different scroll factors.
 *  - `jungle`: sunlit rainforest with swaying trees, light shafts and mist.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  heightPx: number = GAME.HEIGHT,
): void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (theme.backdrop === 'jungle') createJungleBackdrop(scene, theme, widthPx);
  else createHillsBackdrop(scene, theme, widthPx);

  if (theme.water !== undefined) createWater(scene, theme.water, widthPx, heightPx);

  // Time-of-day colour grade: multiplied over the world, under bubbles, effects and UI.
  if (theme.light?.grade !== undefined) {
    scene.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, theme.light.grade, 1)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setDepth(DEPTH.effects - 0.5);
  }
}

/** A vertical three-stop gradient texture for a lit sky. Cached by colours. */
function skyTexture(scene: Phaser.Scene, [top, middle, horizon]: [number, number, number]): string {
  const key = `sky-${top.toString(16)}-${middle.toString(16)}-${horizon.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 8, GAME.HEIGHT);
  if (!texture) return JUNGLE_TEX.sky;
  const ctx = texture.getContext();
  const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
  const g = ctx.createLinearGradient(0, 0, 0, GAME.HEIGHT);
  g.addColorStop(0, css(top));
  g.addColorStop(0.55, css(middle));
  g.addColorStop(1, css(horizon));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, GAME.HEIGHT);
  texture.refresh();
  return key;
}

function createHillsBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

interface TreeLayer {
  factor: number;
  spacing: number;
  scale: number;
  tint: number;
  depth: number;
  /** Max sway either side, in degrees. Nearer trees sway more. */
  sway: number;
  /** Haze painted over this layer and everything behind it (0 to 1). */
  haze: number;
}

/**
 * Sunlit rainforest. Back to front:
 *   sky gradient → far trees → haze → mid trees → haze → sunbeams →
 *   near trees → hanging vines → mist, pollen and falling leaves.
 * Every tree is its own sprite rotating about its roots on a slow, randomly
 * phased tween, so the canopy breathes instead of swaying in lockstep.
 */
function createJungleBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  const rand = seededRandom(23);
  const W = GAME.WIDTH;
  const H = GAME.HEIGHT;
  const light = theme.light;

  scene.add
    .image(0, 0, light ? skyTexture(scene, light.sky) : JUNGLE_TEX.sky)
    .setOrigin(0, 0)
    .setDisplaySize(W, H)
    .setScrollFactor(0)
    .setDepth(DEPTH.background);

  // A low sun with a soft glow, sinking behind the far trees.
  if (light?.sun) {
    const { x, y, radius, color } = light.sun;
    const glow = scene.add.graphics().setScrollFactor(0.02, 0).setDepth(DEPTH.background + 1);
    for (let i = 6; i >= 1; i--) {
      glow.fillStyle(color, 0.05 + (6 - i) * 0.02);
      glow.fillCircle(x, y, radius * (1 + i * 0.7));
    }
    glow.fillStyle(color, 1);
    glow.fillCircle(x, y, radius);
  }

  const treeTints = light?.trees ?? [0xd8ecb0, 0x9cc884, 0x6f9e5e];
  const hazeColour = light?.haze ?? 0xe4f4c0;
  const layers: TreeLayer[] = [
    { factor: 0.12, spacing: 80, scale: 0.85, tint: treeTints[0], depth: -90, sway: 0.8, haze: 0.45 },
    { factor: 0.3, spacing: 115, scale: 1.0, tint: treeTints[1], depth: -80, sway: 1.4, haze: 0.18 },
    { factor: 0.55, spacing: 230, scale: 1.1, tint: treeTints[2], depth: -60, sway: 2.2, haze: 0 },
  ];

  for (const layer of layers) {
    const span = widthPx * layer.factor + W + 200;
    for (let x = -80; x < span; x += layer.spacing * (0.7 + rand() * 0.6)) {
      const key = rand() < 0.55 ? JUNGLE_TEX.treeBroad : JUNGLE_TEX.treeTiered;
      const tree = scene.add
        .image(x, H + 40 + rand() * 30, key)
        .setOrigin(0.5, 1)
        .setScale(layer.scale * (0.85 + rand() * 0.3))
        .setFlipX(rand() < 0.5)
        .setTint(layer.tint)
        .setScrollFactor(layer.factor, 0)
        .setDepth(layer.depth);
      sway(scene, tree, layer.sway, rand);
    }
    if (layer.haze > 0) {
      scene.add
        .rectangle(0, 0, W, H, hazeColour, layer.haze)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(layer.depth + 1);
    }
  }

  // Waterfalls pouring out of mossy rock faces, between the mid and near trees.
  const fallsFactor = 0.3;
  const fallsSpan = widthPx * fallsFactor + W;
  for (let x = 620; x < fallsSpan; x += 900) createWaterfall(scene, x, fallsFactor, -75);

  // Sunbeams: soft slanted shafts, added on top so they brighten what they cross.
  for (let i = 0; i < 6; i++) {
    const beam = scene.add
      .image(60 + i * 170 + rand() * 60, -60, JUNGLE_TEX.ray)
      .setOrigin(0.5, 0)
      .setAngle(light ? light.beamAngle - rand() * 6 : 18 + rand() * 6)
      .setScale(0.6 + rand() * 0.7, light ? 1.3 : 1)
      .setAlpha(0.18 + rand() * 0.12)
      .setTint(light?.beams ?? 0xffffff)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScrollFactor(0.08, 0)
      .setDepth(-70);
    scene.tweens.add({
      targets: beam,
      alpha: beam.alpha + 0.18,
      duration: 2500 + rand() * 3000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
      delay: rand() * 2000,
    });
  }

  // Low mist hanging over the river, drifting slowly.
  for (let i = 0; i < 7; i++) {
    const mist = scene.add
      .image(rand() * (widthPx * 0.4 + W), 330 + rand() * 110, JUNGLE_TEX.mist)
      .setScale(2 + rand() * 1.5, 1.2)
      .setAlpha(0.35)
      .setTint(light?.mist ?? 0xffffff)
      .setScrollFactor(0.4, 0)
      .setDepth(-55);
    scene.tweens.add({
      targets: mist,
      x: mist.x + 60 + rand() * 60,
      duration: 9000 + rand() * 6000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  // Vines hanging from the canopy above the screen, swinging gently.
  const vineSpan = widthPx * 0.7 + W;
  for (let x = 30; x < vineSpan; x += 90 + rand() * 140) {
    const vine = scene.add
      .image(x, -20 - rand() * 90, JUNGLE_TEX.vine)
      .setOrigin(0.5, 0)
      .setScale(1, 0.7 + rand() * 0.6)
      .setScrollFactor(0.7, 0)
      .setDepth(-50);
    sway(scene, vine, 4, rand);
  }

  // Pollen drifting in the light, and the odd leaf falling.
  scene.add
    .particles(0, 0, 'particle', {
      x: { min: 0, max: W },
      y: { min: 40, max: H - 120 },
      lifespan: 6000,
      speedX: { min: -8, max: 8 },
      speedY: { min: -6, max: 4 },
      scale: { min: 0.15, max: 0.4 },
      alpha: { start: 0.75, end: 0 },
      tint: light?.pollen ?? 0xfff6b0,
      blendMode: Phaser.BlendModes.ADD,
      frequency: 140,
    })
    .setScrollFactor(0)
    .setDepth(-45);

  scene.add
    .particles(0, 0, JUNGLE_TEX.leaf, {
      x: { min: 0, max: W + 100 },
      y: -10,
      lifespan: 9000,
      speedX: { min: -30, max: -5 },
      speedY: { min: 25, max: 45 },
      rotate: { min: 0, max: 360 },
      scale: { min: 0.8, max: 1.3 },
      frequency: 650,
    })
    .setScrollFactor(0)
    .setDepth(DEPTH.effects);
}

/**
 * A waterfall: a rock face, a tileSprite of water scrolled every frame so it
 * flows, a curl of white where it tips over the lip, and spray where it lands.
 * Everything shares one scroll factor so it moves as a single piece.
 */
function createWaterfall(scene: Phaser.Scene, x: number, factor: number, depth: number): void {
  const { width, height, chuteX, chuteWidth, lipY } = FALLS_SIZE;
  const left = x - width / 2;
  // Lip high on screen so the water visibly falls behind and above the cliffs.
  const top = 70 - lipY;
  void height;
  const lip = top + lipY;
  const waterX = left + chuteX;
  const fallHeight = GAME.HEIGHT - lip + 40;

  scene.add
    .image(left, top, JUNGLE_TEX.fallsCliff)
    .setOrigin(0, 0)
    .setScrollFactor(factor, 0)
    .setDepth(depth);

  // main sheet of water, slightly wider than the notch so it overhangs
  const sheet = scene.add
    .tileSprite(waterX, lip, chuteWidth - 6, fallHeight, JUNGLE_TEX.fallsWater)
    .setOrigin(0.5, 0)
    .setScrollFactor(factor, 0)
    .setDepth(depth + 0.2);
  // a narrower, faster, brighter core in front gives the fall some depth
  const core = scene.add
    .tileSprite(waterX + 4, lip, chuteWidth * 0.45, fallHeight, JUNGLE_TEX.fallsWater)
    .setOrigin(0.5, 0)
    .setAlpha(0.6)
    .setScrollFactor(factor, 0)
    .setDepth(depth + 0.3);

  const flow = (_time: number, delta: number) => {
    sheet.tilePositionY -= delta * 0.22;
    core.tilePositionY -= delta * 0.34;
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, flow);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, flow);
  });

  // white curl where the water tips over the lip
  const curl = scene.add.graphics().setScrollFactor(factor, 0).setDepth(depth + 0.4);
  curl.fillStyle(0xffffff, 0.9);
  curl.fillEllipse(waterX, lip + 2, chuteWidth, 10);
  curl.fillStyle(0xdff6f8, 0.8);
  curl.fillEllipse(waterX, lip + 8, chuteWidth - 10, 8);

  // spray and mist where it lands (the river hides the very bottom)
  const splashY = GAME.HEIGHT - 70;
  scene.add
    .particles(waterX, splashY, 'particle', {
      x: { min: -chuteWidth / 2, max: chuteWidth / 2 },
      lifespan: 900,
      speedX: { min: -70, max: 70 },
      speedY: { min: -150, max: -50 },
      gravityY: 260,
      scale: { start: 0.9, end: 0.2 },
      alpha: { start: 0.8, end: 0 },
      tint: 0xeefcff,
      frequency: 25,
    })
    .setScrollFactor(factor, 0)
    .setDepth(depth + 0.5);

  const mist = scene.add
    .image(waterX, splashY + 10, JUNGLE_TEX.mist)
    .setScale(1.4, 1.6)
    .setAlpha(0.7)
    .setScrollFactor(factor, 0)
    .setDepth(depth + 0.6);
  scene.tweens.add({
    targets: mist,
    scaleX: 1.7,
    alpha: 0.45,
    duration: 1400,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.inOut',
  });
}

/** Rock an object about its origin, forever, with a random phase and speed. */
export function sway(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Image,
  degrees: number,
  rand: () => number = Math.random,
): void {
  const amount = degrees * (0.7 + rand() * 0.6);
  target.setAngle(-amount * rand());
  scene.tweens.add({
    targets: target,
    angle: amount,
    duration: 1800 + rand() * 2200,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.inOut',
    delay: rand() * 1500,
  });
}

/**
 * A river across the bottom three rows of the level. It is drawn in front of
 * the tiles so cliffs look like they stand in it, and a player who misses a
 * jump visibly sinks before the fall-out kill triggers.
 */
function createWater(scene: Phaser.Scene, colour: number, widthPx: number, heightPx: number): void {
  const top = heightPx - GAME.TILE_SIZE * 3 + 8;
  const depth = DEPTH.tiles + 3;

  const body = scene.add.graphics().setDepth(depth);
  body.fillStyle(colour, 0.94);
  body.fillRect(0, top, widthPx, heightPx - top + 200);
  body.fillStyle(0x000000, 0.18);
  body.fillRect(0, top + 30, widthPx, heightPx - top + 170);

  // Foam line along the surface, nudged back and forth so the river moves.
  const foam = scene.add.graphics().setDepth(depth + 0.1);
  foam.fillStyle(0xffffff, 0.9);
  for (let x = -32; x < widthPx + 32; x += 16) {
    foam.fillRect(x, top - 2, 8, 3);
    foam.fillRect(x + 6, top + 4, 4, 2);
  }
  foam.fillStyle(0xbfe0ff, 0.5);
  for (let x = -32; x < widthPx + 32; x += 24) foam.fillRect(x + 10, top + 14, 10, 2);
  scene.tweens.add({
    targets: foam,
    x: 8,
    duration: 900,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.inOut',
  });
}
