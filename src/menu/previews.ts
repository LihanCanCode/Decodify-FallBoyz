import Phaser from 'phaser';
import { animKey, frameOf, SHEETS } from '@/content/characters';
import { PLAYER_SPEC } from '@/content/player';
import { JUNGLE_TEX } from '@/core/jungleTextures';
import { createLevel2Textures, L2_TEX } from '@/level2/textures';
import { MENU_TEX } from './menuTextures';

/**
 * Live miniature of each level in its own setting and time of day, used on
 * the main-menu cards. Each builder fills a `w`×`h` container whose origin is
 * the preview's top-left corner; the caller masks it to the card.
 */
export type PreviewBuilder = (
  scene: Phaser.Scene,
  c: Phaser.GameObjects.Container,
  w: number,
  h: number,
) => void;

export interface TimeOfDay {
  label: string;
  /** Chip colour on the card. */
  color: number;
}

/** Index = level order. Level 1 morning, 2 afternoon, 3 dawn, 4 night. */
export const LEVEL_TIMES: TimeOfDay[] = [
  { label: 'MORNING', color: 0xffd166 },
  { label: 'AFTERNOON', color: 0xffb347 },
  { label: 'DAWN', color: 0xff8fa3 },
  { label: 'NIGHT', color: 0x8fb0ff },
];

/** Run a sprite across the preview, looping. */
function patrol(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  fromX: number,
  toX: number,
  ms: number,
): void {
  scene.tweens.add({ targets: sprite, x: { from: fromX, to: toX }, duration: ms, repeat: -1 });
}

/* ----------------------------------------------------- Level 1: morning */

const jungleMorning: PreviewBuilder = (scene, c, w, h) => {
  c.add(scene.add.image(0, 0, JUNGLE_TEX.sky).setOrigin(0).setDisplaySize(w, h));
  const layers = [
    { tint: 0xd8ecb0, scale: 0.2, y: h - 18, step: 34 },
    { tint: 0x9cc884, scale: 0.26, y: h - 12, step: 46 },
    { tint: 0x6f9e5e, scale: 0.32, y: h - 6, step: 70 },
  ];
  layers.forEach((layer, li) => {
    for (let x = -10 + li * 12; x < w + 30; x += layer.step) {
      const tree = scene.add
        .image(x, layer.y, li % 2 ? JUNGLE_TEX.treeTiered : JUNGLE_TEX.treeBroad)
        .setOrigin(0.5, 1)
        .setScale(layer.scale)
        .setTint(layer.tint);
      c.add(tree);
      scene.tweens.add({
        targets: tree,
        angle: { from: -1.2, to: 1.2 },
        duration: 2200 + x * 7,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  });
  const ray = scene.add
    .image(w * 0.65, -10, JUNGLE_TEX.ray)
    .setOrigin(0.5, 0)
    .setScale(0.35, 0.25)
    .setAngle(20)
    .setAlpha(0.35)
    .setBlendMode(Phaser.BlendModes.ADD);
  c.add(ray);
  scene.tweens.add({ targets: ray, alpha: 0.6, duration: 1800, yoyo: true, repeat: -1 });
  c.add(
    scene.add
      .tileSprite(0, h - 14, w, 14, JUNGLE_TEX.rockTop)
      .setOrigin(0)
      .setTileScale(0.5),
  );
  const hero = scene.add
    .sprite(0, h - 12, PLAYER_SPEC.texture, 0)
    .setOrigin(0.5, 1)
    .setScale(0.9);
  if (scene.anims.exists('player-run')) hero.play('player-run');
  c.add(hero);
  patrol(scene, hero, -20, w + 20, 5200);
};

/* --------------------------------------------------- Level 2: afternoon */

const ridgeAfternoon: PreviewBuilder = (scene, c, w, h) => {
  createLevel2Textures(scene);
  c.add(scene.add.image(0, 0, L2_TEX.sky).setOrigin(0).setDisplaySize(w, h));
  c.add(
    scene.add
      .image(w * 0.78, h * 0.18, MENU_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xfff2c4)
      .setScale(1.4)
      .setAlpha(0.7),
  );
  c.add(
    scene.add
      .image(-20, h * 0.5, L2_TEX.hillsFar)
      .setOrigin(0)
      .setScale(0.22),
  );

  // The ridge: a cosine mountain between two plateaus.
  const g = scene.add.graphics();
  const peak = w / 2;
  const ground = (x: number) => {
    const d = Math.abs(x - peak);
    const bump = d < w * 0.24 ? (Math.cos((Math.PI * d) / (w * 0.24)) + 1) / 2 : 0;
    return h - 18 - bump * (h * 0.48);
  };
  g.fillStyle(0x5e4436);
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 3) g.lineTo(x, ground(x));
  g.lineTo(w, h);
  g.closePath();
  g.fillPath();
  g.lineStyle(2, 0x6f9a44);
  g.beginPath();
  g.moveTo(0, ground(0));
  for (let x = 0; x <= w; x += 3) g.lineTo(x, ground(x));
  g.strokePath();
  c.add(g);

  c.add(
    scene.add
      .image(26, h - 16, L2_TEX.playerBase)
      .setOrigin(0.5, 1)
      .setScale(0.32),
  );
  c.add(
    scene.add
      .image(w - 26, h - 16, L2_TEX.enemyBase)
      .setOrigin(0.5, 1)
      .setScale(0.32)
      .setFlipX(false),
  );

  // A shell lobbed over the ridge on a loop, bursting on the outpost.
  const shell = scene.add.circle(0, 0, 2.2, 0x2b2b2b);
  const glow = scene.add
    .image(0, 0, MENU_TEX.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xffc46a)
    .setScale(0.2);
  const boom = scene.add
    .image(w - 26, h - 26, MENU_TEX.glow)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(0xff9a43)
    .setScale(0)
    .setAlpha(0);
  c.add([glow, shell, boom]);
  const arc = { t: 0 };
  const fire = () => {
    arc.t = 0;
    scene.tweens.add({
      targets: arc,
      t: 1,
      duration: 1500,
      onUpdate: () => {
        const x = Phaser.Math.Linear(34, w - 26, arc.t);
        const y = Phaser.Math.Linear(h - 34, h - 26, arc.t) - Math.sin(Math.PI * arc.t) * h * 0.85;
        shell.setPosition(x, y);
        glow.setPosition(x, y);
      },
      onComplete: () => {
        boom.setScale(0.3).setAlpha(1);
        scene.tweens.add({ targets: boom, scale: 1.3, alpha: 0, duration: 420 });
        scene.time.delayedCall(900, fire);
      },
    });
  };
  fire();
};

/* -------------------------------------------------------- Level 3: dawn */

const riverDawn: PreviewBuilder = (scene, c, w, h) => {
  c.add(scene.add.image(0, 0, MENU_TEX.skyDawn).setOrigin(0).setDisplaySize(w, h));
  c.add(
    scene.add
      .image(w * 0.22, h * 0.72, MENU_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xffa060)
      .setScale(2.4)
      .setAlpha(0.8),
  );
  c.add(
    scene.add
      .image(-30, h * 0.42, MENU_TEX.hillsFar)
      .setOrigin(0)
      .setScale(0.25)
      .setTint(0x4a3560),
  );
  // River shimmering across the valley floor.
  c.add(
    scene.add
      .rectangle(0, h - 26, w, 14, 0x6a7fb0)
      .setOrigin(0)
      .setAlpha(0.85),
  );
  for (let i = 0; i < 6; i++) {
    const glint = scene.add
      .rectangle(10 + i * 34, h - 20, 12, 1.5, 0xffd8a8)
      .setOrigin(0)
      .setAlpha(0.6);
    c.add(glint);
    scene.tweens.add({
      targets: glint,
      alpha: 0.1,
      x: glint.x + 8,
      duration: 900 + i * 130,
      yoyo: true,
      repeat: -1,
    });
  }
  c.add(scene.add.rectangle(0, h - 12, w, 12, 0x1e1628).setOrigin(0));

  // Kukichin Bahini helicopter hunting along the river.
  const heli = scene.add
    .image(w + 40, h * 0.34, MENU_TEX.heli)
    .setTint(0x1a1424)
    .setScale(0.75)
    .setFlipX(true);
  c.add(heli);
  scene.tweens.add({ targets: heli, x: { from: w + 40, to: -40 }, duration: 6000, repeat: -1 });
  scene.tweens.add({
    targets: heli,
    y: heli.y + 5,
    angle: 3,
    duration: 500,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  const hero = scene.add
    .sprite(34, h - 10, SHEETS.hero, frameOf('shoot'))
    .setOrigin(0.5, 1)
    .setScale(0.6)
    .setTint(0x2a2035)
    .setAngle(-12);
  c.add(hero);
  scene.time.addEvent({
    delay: 1400,
    loop: true,
    callback: () => hero.play(animKey(SHEETS.hero, 'shoot')),
  });
};

/* ------------------------------------------------------- Level 4: night */

const baseNight: PreviewBuilder = (scene, c, w, h) => {
  c.add(scene.add.image(0, 0, MENU_TEX.skyNight).setOrigin(0).setDisplaySize(w, h));
  c.add(scene.add.image(0, 0, MENU_TEX.stars).setOrigin(0).setScale(0.3));
  c.add(scene.add.circle(w * 0.8, h * 0.22, 9, 0xe8eefc));
  c.add(
    scene.add
      .image(w * 0.8, h * 0.22, MENU_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x8fb0ff)
      .setScale(1.2)
      .setAlpha(0.5),
  );
  // Commander's compound: blocky silhouettes with a few lit windows.
  const g = scene.add.graphics();
  g.fillStyle(0x0c1222);
  g.fillRect(20, h - 52, 60, 40);
  g.fillRect(70, h - 68, 36, 56);
  g.fillRect(130, h - 46, 64, 34);
  g.fillStyle(0xffcf6a, 0.85);
  for (const [x, y] of [
    [30, h - 44],
    [52, h - 44],
    [80, h - 58],
    [80, h - 40],
    [146, h - 36],
  ]) {
    g.fillRect(x, y, 6, 5);
  }
  g.fillStyle(0x070a14);
  g.fillRect(0, h - 12, w, 12);
  c.add(g);

  const commander = scene.add
    .sprite(w - 40, h - 12, SHEETS.enemy, frameOf('idle'))
    .setOrigin(0.5, 1)
    .setScale(0.75)
    .setFlipX(true)
    .setTint(0xc06070)
    .play(animKey(SHEETS.enemy, 'idle'));
  c.add(commander);

  // The time bomb, counting down in red.
  c.add(scene.add.image(w / 2 + 6, h - 26, MENU_TEX.bomb).setScale(0.5));
  const timer = scene.add
    .text(w / 2 + 6, h - 30, '00:09', {
      fontFamily: 'ui-monospace, monospace',
      fontSize: '9px',
      color: '#ff3b3b',
    })
    .setOrigin(0.5);
  c.add(timer);
  let t = 9;
  scene.time.addEvent({
    delay: 1000,
    loop: true,
    callback: () => {
      t = t <= 1 ? 9 : t - 1;
      timer.setText(`00:0${t}`);
    },
  });
  scene.tweens.add({ targets: timer, alpha: 0.3, duration: 250, yoyo: true, repeat: -1 });
};

/** Preview builders in level order. */
export const PREVIEWS: PreviewBuilder[] = [jungleMorning, ridgeAfternoon, riverDawn, baseNight];
