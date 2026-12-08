import Phaser from 'phaser';

/**
 * Art for level "Labib".
 *
 * - The helper soldier is painted art: `art/helper/helper1.png`
 *   (2048×2048) sliced by `scripts/slice_sprites.py` into
 *   `public/assets/labib/helper.png`, 8×8 frames of 88×72. His sheet has no
 *   crawl row, so `scripts/build-helper-crawl.py` makes
 *   `public/assets/labib/helper-crawl.png` (6 frames, same size).
 * - Everything else (gunship, intel pages, terminal, gates) is drawn here on a
 *   canvas at boot, like the rest of the game's generated art.
 */

export const LABIB_TEX = {
  helper: 'labib-helper',
  gunship: 'labib-gunship',
  rotor: 'labib-rotor',
  intel: 'labib-intel',
  terminal: 'labib-terminal',
  laserPost: 'labib-laser-post',
  vault: 'labib-vault',
  bomb: 'labib-bomb',
  tracer: 'labib-tracer',
  puff: 'labib-puff',
  medkit: 'labib-medkit',
  helperCrawl: 'labib-helper-crawl',
  sandbags: 'labib-sandbags',
  concrete: 'labib-concrete',
  drum: 'labib-drum',
  tent: 'labib-tent',
  mast: 'labib-mast',
  flag: 'labib-flag',
  windsock: 'labib-windsock',
  sign: 'labib-sign',
  lamp: 'labib-lamp',
} as const;

/** Animation key for the helper's crawl strip. */
export const HELPER_CRAWL_ANIM = 'labib-helper-crawl-loop';

/** Sandbag cover size in px; its body matches the texture. */
export const SANDBAG_SIZE = { width: 64, height: 54 } as const;

export const HELPER_FRAME = { width: 88, height: 72 } as const;

/** Row layout of the helper sheet: one animation per row. */
export const HELPER_ANIMS = {
  idle: { row: 0, count: 4, frameRate: 6, repeat: -1 },
  run: { row: 1, count: 8, frameRate: 14, repeat: -1 },
  punch: { row: 2, count: 4, frameRate: 12, repeat: 0 },
  kneel: { row: 3, count: 4, frameRate: 6, repeat: -1 },
  walk: { row: 4, count: 6, frameRate: 10, repeat: -1 },
  jump: { row: 5, count: 6, frameRate: 12, repeat: 0 },
  hurt: { row: 6, count: 3, frameRate: 10, repeat: 0 },
  death: { row: 7, count: 6, frameRate: 10, repeat: 0 },
} as const;

export type HelperAnim = keyof typeof HELPER_ANIMS;

export function helperAnim(anim: HelperAnim): string {
  return `${LABIB_TEX.helper}-${anim}`;
}

/** Call from PreloadScene.preload(). */
export function preloadLabib(scene: Phaser.Scene): void {
  scene.load.spritesheet(LABIB_TEX.helper, 'assets/labib/helper.png', {
    frameWidth: HELPER_FRAME.width,
    frameHeight: HELPER_FRAME.height,
  });
  scene.load.spritesheet(LABIB_TEX.helperCrawl, 'assets/labib/helper-crawl.png', {
    frameWidth: HELPER_FRAME.width,
    frameHeight: HELPER_FRAME.height,
  });
}

/** Call from PreloadScene.create(): animations plus the generated art. */
export function registerLabib(scene: Phaser.Scene): void {
  if (scene.textures.exists(LABIB_TEX.helper)) {
    scene.textures.get(LABIB_TEX.helper).setFilter(Phaser.Textures.FilterMode.LINEAR);
    for (const [name, def] of Object.entries(HELPER_ANIMS)) {
      const key = helperAnim(name as HelperAnim);
      if (scene.anims.exists(key)) continue;
      scene.anims.create({
        key,
        frames: scene.anims.generateFrameNumbers(LABIB_TEX.helper, {
          start: def.row * 8,
          end: def.row * 8 + def.count - 1,
        }),
        frameRate: def.frameRate,
        repeat: def.repeat,
      });
    }
  }
  if (scene.textures.exists(LABIB_TEX.helperCrawl) && !scene.anims.exists(HELPER_CRAWL_ANIM)) {
    scene.textures.get(LABIB_TEX.helperCrawl).setFilter(Phaser.Textures.FilterMode.LINEAR);
    scene.anims.create({
      key: HELPER_CRAWL_ANIM,
      frames: scene.anims.generateFrameNumbers(LABIB_TEX.helperCrawl, { start: 0, end: 5 }),
      frameRate: 10,
      repeat: -1,
    });
  }
  createLabibTextures(scene);
  createLandingZoneTextures(scene);
}

/* ------------------------------------------------------------ drawing */

type Ctx = CanvasRenderingContext2D;

function canvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return;
  draw(texture.getContext());
  texture.refresh();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Gunship dimensions; the body box in Helicopter.ts is set against these. */
export const GUNSHIP_SIZE = { width: 168, height: 72 } as const;

export function createLabibTextures(scene: Phaser.Scene): void {
  // Black Cobra gunship, nose facing LEFT. Flip X to face right.
  canvas(scene, LABIB_TEX.gunship, GUNSHIP_SIZE.width, GUNSHIP_SIZE.height, (ctx) => {
    const olive = '#3d4a2b';
    const dark = '#262e1b';
    // tail boom
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(96, 24);
    ctx.lineTo(156, 26);
    ctx.lineTo(156, 33);
    ctx.lineTo(96, 40);
    ctx.closePath();
    ctx.fill();
    // tail fin
    ctx.fillStyle = olive;
    ctx.beginPath();
    ctx.moveTo(146, 30);
    ctx.lineTo(160, 6);
    ctx.lineTo(166, 6);
    ctx.lineTo(162, 34);
    ctx.closePath();
    ctx.fill();
    // tail rotor disc
    ctx.fillStyle = 'rgba(200,200,190,0.45)';
    ctx.beginPath();
    ctx.arc(157, 18, 10, 0, Math.PI * 2);
    ctx.fill();
    // fuselage
    ctx.fillStyle = olive;
    ctx.beginPath();
    ctx.ellipse(62, 34, 52, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // belly shade
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(64, 44, 46, 9, 0, 0, Math.PI);
    ctx.fill();
    // cockpit glass
    const glass = ctx.createLinearGradient(14, 18, 40, 40);
    glass.addColorStop(0, '#bfeaf2');
    glass.addColorStop(1, '#3e7f93');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.moveTo(14, 36);
    ctx.quadraticCurveTo(16, 18, 42, 17);
    ctx.lineTo(46, 36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Black Cobra band and emblem
    ctx.fillStyle = '#b3262f';
    ctx.fillRect(58, 27, 34, 11);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(62, 35);
    ctx.bezierCurveTo(68, 26, 74, 40, 80, 31);
    ctx.bezierCurveTo(83, 27, 88, 29, 88, 32);
    ctx.stroke();
    // rotor mast
    ctx.fillStyle = dark;
    ctx.fillRect(56, 8, 8, 8);
    ctx.fillRect(44, 13, 34, 4);
    // skids
    ctx.strokeStyle = '#1a1f13';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(30, 50);
    ctx.lineTo(34, 62);
    ctx.moveTo(86, 50);
    ctx.lineTo(82, 62);
    ctx.moveTo(18, 63);
    ctx.lineTo(100, 63);
    ctx.stroke();
    // chin gun
    ctx.fillStyle = '#15190f';
    ctx.fillRect(18, 44, 14, 8);
    ctx.fillRect(2, 46, 18, 4);
    // rivets
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let x = 50; x < 104; x += 9) ctx.fillRect(x, 22, 2, 2);
  });

  // Main rotor: a blurred blade, stretched with scaleX to fake the spin.
  canvas(scene, LABIB_TEX.rotor, 176, 8, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 176, 0);
    g.addColorStop(0, 'rgba(30,30,30,0)');
    g.addColorStop(0.15, 'rgba(30,30,30,0.75)');
    g.addColorStop(0.5, 'rgba(20,20,20,0.95)');
    g.addColorStop(0.85, 'rgba(30,30,30,0.75)');
    g.addColorStop(1, 'rgba(30,30,30,0)');
    ctx.fillStyle = g;
    roundRect(ctx, 0, 2, 176, 4, 2);
    ctx.fill();
  });

  // Intel page: a manila folder with a red Cobra stamp.
  canvas(scene, LABIB_TEX.intel, 26, 30, (ctx) => {
    ctx.fillStyle = '#f4f1e6';
    ctx.fillRect(5, 2, 17, 22);
    ctx.fillStyle = '#9aa3ad';
    for (let y = 6; y < 20; y += 3) ctx.fillRect(8, y, 11, 1);
    ctx.fillStyle = '#d9a94e';
    roundRect(ctx, 2, 8, 22, 20, 3);
    ctx.fill();
    ctx.fillStyle = '#c4923c';
    ctx.fillRect(2, 8, 10, 4);
    ctx.strokeStyle = '#b3262f';
    ctx.lineWidth = 2;
    ctx.strokeRect(7, 14, 12, 9);
    ctx.fillStyle = '#b3262f';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('TOP', 8, 21);
  });

  // Cipher terminal: a field console with a green screen.
  canvas(scene, LABIB_TEX.terminal, 52, 68, (ctx) => {
    ctx.fillStyle = '#2b333d';
    roundRect(ctx, 4, 6, 44, 62, 4);
    ctx.fill();
    ctx.fillStyle = '#1b2128';
    ctx.fillRect(4, 44, 44, 4);
    ctx.fillStyle = '#071a10';
    ctx.fillRect(9, 11, 34, 26);
    ctx.fillStyle = '#5cf29a';
    for (let y = 15; y < 34; y += 5) ctx.fillRect(12, y, 8 + ((y * 7) % 20), 2);
    ctx.fillStyle = '#b3262f';
    ctx.beginPath();
    ctx.arc(40, 55, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#56606c';
    for (let i = 0; i < 4; i++) ctx.fillRect(10 + i * 6, 52, 4, 3);
    ctx.fillStyle = '#56606c';
    ctx.fillRect(22, 0, 3, 7);
  });

  // Laser fence post (the beams are drawn as rectangles in Gate.ts).
  canvas(scene, LABIB_TEX.laserPost, 14, 24, (ctx) => {
    ctx.fillStyle = '#39424e';
    ctx.fillRect(1, 4, 12, 20);
    ctx.fillStyle = '#ffcf33';
    for (let y = 6; y < 24; y += 6) ctx.fillRect(1, y, 12, 3);
    ctx.fillStyle = '#ff4a5a';
    ctx.fillRect(3, 0, 8, 5);
  });

  // Vault door: riveted steel, cipher text is a Text object on top of it.
  canvas(scene, LABIB_TEX.vault, 56, 160, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 56, 0);
    g.addColorStop(0, '#4a525c');
    g.addColorStop(0.5, '#6d7681');
    g.addColorStop(1, '#3d444d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 56, 160);
    ctx.strokeStyle = '#252a30';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 52, 156);
    ctx.fillStyle = '#ffcf33';
    for (let x = -10; x < 60; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 160);
      ctx.lineTo(x + 7, 160);
      ctx.lineTo(x + 15, 146);
      ctx.lineTo(x + 8, 146);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#2a2f35';
    for (let y = 8; y < 140; y += 16) {
      ctx.fillRect(6, y, 3, 3);
      ctx.fillRect(47, y, 3, 3);
    }
    ctx.fillStyle = '#b3262f';
    ctx.beginPath();
    ctx.arc(28, 120, 8, 0, Math.PI * 2);
    ctx.fill();
  });

  canvas(scene, LABIB_TEX.bomb, 14, 20, (ctx) => {
    ctx.fillStyle = '#1c2117';
    ctx.beginPath();
    ctx.ellipse(7, 12, 6, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3d4a2b';
    ctx.fillRect(3, 0, 8, 5);
    ctx.fillStyle = '#ff4a5a';
    ctx.fillRect(5, 11, 4, 3);
  });

  canvas(scene, LABIB_TEX.tracer, 16, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 16, 0);
    g.addColorStop(0, '#ff3b30');
    g.addColorStop(1, '#ffe08a');
    ctx.fillStyle = g;
    roundRect(ctx, 0, 0, 16, 4, 2);
    ctx.fill();
  });

  canvas(scene, LABIB_TEX.puff, 24, 24, (ctx) => {
    const g = ctx.createRadialGradient(12, 12, 1, 12, 12, 12);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 24);
  });

  canvas(scene, LABIB_TEX.medkit, 22, 18, (ctx) => {
    ctx.fillStyle = '#f4f1e6';
    roundRect(ctx, 1, 3, 20, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#56606c';
    ctx.fillRect(8, 0, 6, 4);
    ctx.fillStyle = '#d7263d';
    ctx.fillRect(9, 6, 4, 9);
    ctx.fillRect(6, 9, 10, 3);
  });
}

/* ------------------------------------------------- landing zone art */

/** Black Cobra landing zone: helipad, cover and camp props. */
function createLandingZoneTextures(scene: Phaser.Scene): void {
  // Sandbag wall, two courses high: chest-high cover.
  canvas(scene, LABIB_TEX.sandbags, SANDBAG_SIZE.width, SANDBAG_SIZE.height, (ctx) => {
    const bag = (x: number, y: number, w: number) => {
      const g = ctx.createLinearGradient(0, y, 0, y + 14);
      g.addColorStop(0, '#d8c79a');
      g.addColorStop(1, '#9c8a5e');
      ctx.fillStyle = g;
      roundRect(ctx, x, y, w, 15, 6);
      ctx.fill();
      ctx.strokeStyle = '#6e603f';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(80,68,44,0.5)';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 8);
      ctx.lineTo(x + w - 4, y + 8);
      ctx.stroke();
    };
    for (const [y, offset] of [
      [39, 0],
      [26, 10],
      [13, 0],
      [0, 10],
    ] as const) {
      for (let x = -12 + offset; x < SANDBAG_SIZE.width; x += 22) {
        bag(Math.max(0, x), y, Math.min(22, SANDBAG_SIZE.width - Math.max(0, x)));
      }
    }
  });

  // Concrete pad slab, tiled along the arena floor.
  canvas(scene, LABIB_TEX.concrete, 32, 32, (ctx) => {
    ctx.fillStyle = '#8d8f88';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#7b7d76';
    ctx.fillRect(0, 10, 32, 22);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(31, 0, 1, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 6; i++) ctx.fillRect((i * 11) % 30, 14 + ((i * 7) % 16), 2, 1);
    // yellow-black hazard edge on top
    for (let x = 0; x < 32; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? '#f2c230' : '#1c1c1c';
      ctx.fillRect(x, 0, 8, 4);
    }
  });

  canvas(scene, LABIB_TEX.drum, 20, 28, (ctx) => {
    ctx.fillStyle = '#3f5a2c';
    roundRect(ctx, 1, 1, 18, 27, 3);
    ctx.fill();
    ctx.fillStyle = '#2c4020';
    ctx.fillRect(1, 8, 18, 2);
    ctx.fillRect(1, 19, 18, 2);
    ctx.fillStyle = '#e0c040';
    ctx.fillRect(6, 11, 8, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(4, 2, 2, 25);
  });

  // Camo-net tent over a supply stack.
  canvas(scene, LABIB_TEX.tent, 170, 90, (ctx) => {
    ctx.fillStyle = '#4a3b26';
    ctx.fillRect(14, 40, 4, 50);
    ctx.fillRect(152, 40, 4, 50);
    ctx.fillStyle = '#6b5a3a';
    ctx.fillRect(40, 58, 36, 32);
    ctx.fillRect(84, 66, 28, 24);
    ctx.strokeStyle = '#3d3020';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 58, 36, 32);
    ctx.strokeRect(84, 66, 28, 24);
    ctx.fillStyle = '#4f5d33';
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.quadraticCurveTo(85, 0, 170, 46);
    ctx.lineTo(160, 52);
    ctx.quadraticCurveTo(85, 18, 10, 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6e7a44';
    for (let i = 0; i < 26; i++) {
      const x = 8 + ((i * 37) % 154);
      const y = 20 + ((i * 13) % 26);
      ctx.beginPath();
      ctx.ellipse(x, y, 7, 3, (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Radio mast: lattice tower with a red warning light (lit separately).
  canvas(scene, LABIB_TEX.mast, 30, 240, (ctx) => {
    ctx.strokeStyle = '#3a3f44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 240);
    ctx.lineTo(13, 8);
    ctx.moveTo(26, 240);
    ctx.lineTo(17, 8);
    for (let y = 230; y > 12; y -= 18) {
      const t = (240 - y) / 232;
      const l = 4 + 9 * t;
      const r = 26 - 9 * t;
      ctx.moveTo(l, y);
      ctx.lineTo(r, y - 18);
      ctx.moveTo(r, y);
      ctx.lineTo(l, y - 18);
    }
    ctx.stroke();
    ctx.fillStyle = '#3a3f44';
    ctx.fillRect(13, 0, 4, 10);
    ctx.fillRect(2, 60, 26, 3);
  });

  // Black Cobra flag: red with a yellow snake.
  canvas(scene, LABIB_TEX.flag, 44, 28, (ctx) => {
    ctx.fillStyle = '#b3262f';
    ctx.fillRect(0, 0, 44, 28);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, 44, 4);
    ctx.fillRect(0, 24, 44, 4);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, 20);
    ctx.bezierCurveTo(14, 6, 22, 24, 28, 12);
    ctx.bezierCurveTo(31, 7, 37, 8, 36, 13);
    ctx.stroke();
  });

  canvas(scene, LABIB_TEX.windsock, 42, 16, (ctx) => {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#ff7a1a' : '#f4f1e6';
      const h = 14 - i * 2;
      ctx.fillRect(i * 10, (16 - h) / 2, 10, h);
    }
  });

  // "LZ" sign board with the helipad H.
  canvas(scene, LABIB_TEX.sign, 104, 92, (ctx) => {
    ctx.fillStyle = '#4a3b26';
    ctx.fillRect(16, 50, 5, 42);
    ctx.fillRect(83, 50, 5, 42);
    ctx.fillStyle = '#2b2f2a';
    roundRect(ctx, 2, 2, 100, 54, 4);
    ctx.fill();
    ctx.strokeStyle = '#f2c230';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#f4f1e6';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(26, 29, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f4f1e6';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('H', 19, 37);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('LZ-7', 52, 24);
    ctx.fillStyle = '#d6d0bf';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('NO ENTRY', 50, 42);
  });

  canvas(scene, LABIB_TEX.lamp, 8, 8, (ctx) => {
    const g = ctx.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, '#ffd166');
    g.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 8);
  });
}
