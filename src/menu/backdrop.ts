import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { animKey, SHEETS } from '@/content/characters';
import { MENU_TEX, SKIES } from './menuTextures';

/**
 * The main-menu backdrop: a time-lapse of the mission. The sky cycles through
 * each level's time of day (morning, afternoon, dawn, night) while the squad
 * walks home along the ridge in silhouette.
 */

interface Phase {
  sun: { x: number; y: number; color: number; glow: number; size: number };
  far: number;
  near: number;
  ground: number;
  stars: number;
}

/** One entry per level, in level order. */
const PHASES: Phase[] = [
  // Level 1: morning.
  {
    sun: { x: 858, y: 196, color: 0xfff3c4, glow: 0xfff0b0, size: 28 },
    far: 0x86ad9c,
    near: 0x45704a,
    ground: 0x1c2e1c,
    stars: 0,
  },
  // Level 2: afternoon.
  {
    sun: { x: 872, y: 120, color: 0xfffbea, glow: 0xfff6d0, size: 24 },
    far: 0x93b3c2,
    near: 0x5e8a68,
    ground: 0x223822,
    stars: 0,
  },
  // Level 3: dawn.
  {
    sun: { x: 110, y: 306, color: 0xffc27a, glow: 0xff9a5a, size: 36 },
    far: 0x5c4170,
    near: 0x2e2342,
    ground: 0x15101f,
    stars: 0.25,
  },
  // Level 4: night (the "sun" is the moon).
  {
    sun: { x: 868, y: 130, color: 0xe8eefc, glow: 0x8fb0ff, size: 20 },
    far: 0x1c2744,
    near: 0x0f162b,
    ground: 0x070a14,
    stars: 1,
  },
];

const HOLD_MS = 5200;
const FADE_MS = 2600;

export interface MenuBackdrop {
  /** Which time of day is showing (0..3). */
  readonly phase: number;
}

export function createMenuBackdrop(
  scene: Phaser.Scene,
  phaseCount: number,
  onPhase: (phase: number) => void,
): MenuBackdrop {
  const count = Phaser.Math.Clamp(phaseCount, 1, PHASES.length);
  const bg = DEPTH.background;
  const skies = SKIES.map((key, i) =>
    scene.add
      .image(0, 0, key)
      .setOrigin(0)
      .setDepth(bg)
      .setAlpha(i === 0 ? 1 : 0),
  );
  const stars = scene.add
    .image(0, 0, MENU_TEX.stars)
    .setOrigin(0)
    .setDepth(bg + 1)
    .setAlpha(0);
  scene.tweens.add({ targets: stars, scaleX: 1.002, duration: 900, yoyo: true, repeat: -1 });

  const p0 = PHASES[0];
  const sunGlow = scene.add
    .image(p0.sun.x, p0.sun.y, MENU_TEX.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setScale(6)
    .setAlpha(0.6)
    .setTint(p0.sun.glow)
    .setDepth(bg + 2);
  // Kept clear of the title so it is never under the title shade.
  const sun = scene.add.circle(p0.sun.x, p0.sun.y, p0.sun.size, p0.sun.color).setDepth(bg + 2);
  scene.tweens.add({
    targets: sunGlow,
    scale: 6.8,
    alpha: 0.45,
    duration: 2600,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Distant artillery flashes along the horizon: the war is still going on.
  const flash = scene.add
    .image(0, 0, MENU_TEX.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffa050)
    .setAlpha(0)
    .setDepth(bg + 3);
  const scheduleFlash = () => {
    scene.time.delayedCall(Phaser.Math.Between(1800, 4200), () => {
      flash.setPosition(Phaser.Math.Between(80, GAME.WIDTH - 80), Phaser.Math.Between(318, 340));
      flash.setScale(Phaser.Math.FloatBetween(2, 4)).setAlpha(0.7);
      scene.tweens.add({ targets: flash, alpha: 0, duration: 600, ease: 'Cubic.easeOut' });
      scheduleFlash();
    });
  };
  scheduleFlash();

  const far = scene.add
    .image(-120, 250, MENU_TEX.hillsFar)
    .setOrigin(0)
    .setTint(p0.far)
    .setDepth(bg + 4);
  const near = scene.add
    .image(-60, 330, MENU_TEX.hillsNear)
    .setOrigin(0)
    .setTint(p0.near)
    .setDepth(bg + 5);
  scene.tweens.add({
    targets: far,
    x: -40,
    duration: 26000,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  scene.tweens.add({
    targets: near,
    x: -150,
    duration: 22000,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Low mist drifting between the hills.
  for (let i = 0; i < 4; i++) {
    const mist = scene.add
      .image(i * 300, 400 + (i % 2) * 20, MENU_TEX.glow)
      .setScale(9, 1.2)
      .setAlpha(0.12)
      .setDepth(bg + 6);
    scene.tweens.add({
      targets: mist,
      x: mist.x + 140,
      duration: 14000 + i * 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  const ground = scene.add
    .image(0, GAME.HEIGHT - 80, MENU_TEX.ground)
    .setOrigin(0)
    .setTint(p0.ground)
    .setDepth(bg + 8);

  // The squad heading home, in silhouette: Lihan leads, the rescued follow.
  const squad: Phaser.GameObjects.Sprite[] = [];
  for (let i = 0; i < 5; i++) {
    const s = scene.add
      .sprite(-40 - i * 46, GAME.HEIGHT - 56, SHEETS.hero, 0)
      .setOrigin(0.5, 1)
      .setScale(0.9)
      .setTint(0x05070c)
      .setDepth(bg + 9)
      .play({ key: animKey(SHEETS.hero, 'run'), startFrame: (i * 3) % 8 });
    s.anims.timeScale = 0.55;
    squad.push(s);
  }
  const march = (_t: number, delta: number) => {
    for (const s of squad) {
      s.x += 34 * (delta / 1000);
      if (s.x > GAME.WIDTH + 60) s.x -= GAME.WIDTH + 300;
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, march);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
    scene.events.off(Phaser.Scenes.Events.UPDATE, march),
  );

  // Darken the top so the title always reads.
  scene.add
    .image(0, 0, MENU_TEX.topShade)
    .setOrigin(0)
    .setDepth(bg + 10);

  const state = { phase: 0 };
  const tintTween = (img: Phaser.GameObjects.Image, from: number, to: number) => {
    const a = Phaser.Display.Color.ValueToColor(from);
    const b = Phaser.Display.Color.ValueToColor(to);
    scene.tweens.addCounter({
      from: 0,
      to: 100,
      duration: FADE_MS,
      onUpdate: (tw) => {
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, tw.getValue() ?? 0);
        img.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
      },
    });
  };

  const advance = () => {
    if (count < 2) return;
    const from = PHASES[state.phase];
    const nextIndex = (state.phase + 1) % count;
    const to = PHASES[nextIndex];
    const nextSky = skies[nextIndex];
    nextSky.setDepth(bg + 0.5).setAlpha(0);
    scene.tweens.add({
      targets: nextSky,
      alpha: 1,
      duration: FADE_MS,
      onComplete: () => {
        skies.forEach((s, i) => s.setAlpha(i === nextIndex ? 1 : 0).setDepth(bg));
      },
    });
    scene.tweens.add({ targets: stars, alpha: to.stars, duration: FADE_MS });
    scene.tweens.add({
      targets: [sun, sunGlow],
      x: to.sun.x,
      y: to.sun.y,
      duration: FADE_MS,
      ease: 'Sine.easeInOut',
    });
    scene.tweens.add({ targets: sun, radius: to.sun.size, duration: FADE_MS });
    sun.setFillStyle(to.sun.color);
    sunGlow.setTint(to.sun.glow);
    tintTween(far, from.far, to.far);
    tintTween(near, from.near, to.near);
    tintTween(ground, from.ground, to.ground);
    state.phase = nextIndex;
    onPhase(nextIndex);
    scene.time.delayedCall(HOLD_MS + FADE_MS, advance);
  };
  onPhase(0);
  scene.time.delayedCall(HOLD_MS, advance);

  return state;
}
