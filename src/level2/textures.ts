import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';
import type { Terrain } from './terrain';

/**
 * Canvas-painted art for Level 2. The soldiers come from the painted sprite
 * sheets (`src/content/characters.ts`); everything else is drawn here.
 *
 * Every texture has a stable key and `makeCanvas` skips keys that already
 * exist, so a real PNG loaded under the same key in PreloadScene wins.
 */
export const L2_TEX = {
  playerBase: 'l2-base-player',
  enemyBase: 'l2-base-enemy',
  playerBarrel: 'l2-barrel-player',
  enemyBarrel: 'l2-barrel-enemy',
  playerShell: 'l2-shell-player',
  enemyShell: 'l2-shell-enemy',
  flagBd: 'l2-flag-bd',
  flagCobra: 'l2-flag-cobra',
  cage: 'l2-cage',
  glow: 'l2-glow',
  puff: 'l2-puff',
  ring: 'l2-ring',
  debris: 'l2-debris',
  reticle: 'l2-reticle',
  bird: 'l2-bird',
  sky: 'l2-sky',
  hillsFar: 'l2-hills-far',
  hillsMid: 'l2-hills-mid',
  terrain: 'l2-terrain',
} as const;

/** Where the barrel pivots on its texture (fraction of width). */
export const BARREL_ORIGIN_X = 0.14;
/** Pivot-to-muzzle distance, px. */
export const BARREL_LENGTH = 44;
export const FLAG_FRAMES = 6;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): Phaser.Textures.CanvasTexture | null {
  if (scene.textures.exists(key)) return null;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return null;
  const ctx = texture.getContext();
  draw(ctx);
  texture.refresh();
  return texture;
}

/** Slice a horizontal strip texture into numbered frames. */
function addFrames(
  texture: Phaser.Textures.CanvasTexture | null,
  count: number,
  w: number,
  h: number,
): void {
  if (!texture) return;
  for (let i = 0; i < count; i++) texture.add(i, 0, i * w, 0, w, h);
}

/* ------------------------------------------------------------------ bases */

function sandbags(ctx: Ctx, x0: number, x1: number, y: number, rows: number): void {
  for (let row = 0; row < rows; row++) {
    const offset = row % 2 === 0 ? 0 : 8;
    for (let x = x0 + offset; x < x1; x += 16) {
      const cy = y - row * 9;
      ctx.fillStyle = '#4a3b22';
      ctx.beginPath();
      ctx.ellipse(x + 8, cy + 1.5, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = row % 2 === 0 ? '#c4a66e' : '#b8995f';
      ctx.beginPath();
      ctx.ellipse(x + 8, cy, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + 4, cy - 3, 7, 1.5);
    }
  }
}

/** Bangladesh Army battery: olive bunker behind sandbags, flag pole. */
function drawPlayerBase(ctx: Ctx): void {
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(12, 0, 3, 46);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(11, 0, 5, 3);

  ctx.fillStyle = '#26331d';
  ctx.fillRect(20, 30, 84, 30);
  ctx.fillStyle = '#4e6b3a';
  ctx.fillRect(22, 32, 80, 26);
  ctx.fillStyle = '#668a4b';
  ctx.fillRect(22, 32, 80, 5);
  ctx.fillStyle = '#0d1409';
  ctx.fillRect(40, 42, 44, 6);
  ctx.fillStyle = 'rgba(255,214,120,0.35)';
  ctx.fillRect(42, 43, 6, 4);
  ctx.fillStyle = '#3c5530';
  ctx.fillRect(28, 50, 10, 4);
  ctx.fillRect(70, 38, 12, 4);
  ctx.fillRect(90, 50, 8, 5);
  // Ammo crates.
  ctx.fillStyle = '#5b4325';
  ctx.fillRect(100, 52, 16, 12);
  ctx.fillStyle = '#7d5c33';
  ctx.fillRect(101, 53, 14, 3);
  ctx.fillStyle = '#e2c044';
  ctx.fillRect(105, 58, 6, 2);

  sandbags(ctx, 4, 116, 72, 2);
}

/** Kukichin Bahini outpost: concrete pillbox, hazard stripes, wire, lamp, pole. */
function drawEnemyBase(ctx: Ctx): void {
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(103, 0, 3, 46);

  ctx.fillStyle = '#26282c';
  ctx.fillRect(10, 26, 92, 36);
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(12, 28, 88, 32);
  ctx.fillStyle = '#717780';
  ctx.fillRect(12, 28, 88, 5);
  ctx.fillStyle = '#0a0b0c';
  ctx.fillRect(26, 40, 48, 7);
  ctx.fillStyle = 'rgba(255,60,60,0.45)';
  ctx.fillRect(60, 41, 6, 5);
  // Concrete cracks.
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(84, 30);
  ctx.lineTo(80, 38);
  ctx.lineTo(86, 44);
  ctx.moveTo(18, 48);
  ctx.lineTo(24, 52);
  ctx.stroke();
  for (let x = 12; x < 100; x += 12) {
    ctx.fillStyle = '#9b1c24';
    ctx.fillRect(x, 54, 6, 6);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(x + 6, 54, 6, 6);
  }
  // Barbed wire.
  ctx.strokeStyle = '#8f8f8f';
  ctx.beginPath();
  for (let x = 12; x <= 100; x += 4) ctx.lineTo(x, 24 + (x % 8 === 0 ? -2 : 1));
  ctx.stroke();
  // Lookout lamp (off in daylight).
  ctx.fillStyle = '#1b1c1f';
  ctx.fillRect(88, 16, 12, 10);
  ctx.fillStyle = '#9aa4aa';
  ctx.fillRect(88, 18, 3, 6);

  sandbags(ctx, 0, 112, 72, 2);
}

function drawBarrel(ctx: Ctx, body: string, light: string, band: string): void {
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 2, 52, 10);
  ctx.fillStyle = body;
  ctx.fillRect(1, 3, 50, 8);
  ctx.fillStyle = light;
  ctx.fillRect(1, 3, 50, 2);
  ctx.fillStyle = '#111';
  ctx.fillRect(46, 1, 6, 12);
  ctx.fillStyle = band;
  ctx.fillRect(47, 2, 4, 10);
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(7, 7, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(7, 7, 5.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawShell(ctx: Ctx, body: string, light: string): void {
  ctx.fillStyle = '#0c0c0c';
  ctx.beginPath();
  ctx.ellipse(8, 6, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(8, 6, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.fillRect(7, 3, 5, 1.5);
  ctx.fillStyle = '#e2c044';
  ctx.fillRect(2, 4, 2, 4);
}

/* ------------------------------------------------------------------ flags */

/**
 * A waving flag as a strip of frames. The flat design is painted once, then
 * every column is shifted by a travelling sine wave (zero at the pole) and
 * shaded by its slope, which reads as cloth rippling in the wind.
 */
function makeFlag(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  poleOnRight: boolean,
  paint: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key) || typeof document === 'undefined') return;
  const flat = document.createElement('canvas');
  flat.width = w;
  flat.height = h;
  const flatCtx = flat.getContext('2d');
  if (!flatCtx) return;
  paint(flatCtx);

  const pad = 4;
  const fh = h + pad * 2;
  const texture = makeCanvas(scene, key, w * FLAG_FRAMES, fh, (ctx) => {
    for (let f = 0; f < FLAG_FRAMES; f++) {
      const phase = (f / FLAG_FRAMES) * Math.PI * 2;
      for (let x = 0; x < w; x++) {
        const fromPole = poleOnRight ? w - 1 - x : x;
        const amp = 2.8 * (fromPole / w);
        const wave = phase - fromPole * 0.32;
        const dy = Math.sin(wave) * amp;
        ctx.drawImage(flat, x, 0, 1, h, f * w + x, pad + dy, 1, h);
        const shade = Math.cos(wave) * (fromPole / w);
        ctx.fillStyle =
          shade > 0 ? `rgba(0,0,0,${shade * 0.25})` : `rgba(255,255,255,${-shade * 0.12})`;
        ctx.fillRect(f * w + x, pad + dy, 1, h);
      }
    }
  });
  addFrames(texture, FLAG_FRAMES, w, fh);
}

function paintBangladesh(ctx: Ctx): void {
  ctx.fillStyle = '#006a4e';
  ctx.fillRect(0, 0, 30, 18);
  ctx.fillStyle = '#f42a41';
  ctx.beginPath();
  ctx.arc(13.5, 9, 5.6, 0, Math.PI * 2);
  ctx.fill();
}

function paintCobra(ctx: Ctx): void {
  ctx.fillStyle = '#140708';
  ctx.fillRect(0, 0, 30, 20);
  ctx.strokeStyle = '#b3202c';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 28, 18);
  // A coiled serpent: an S-curve with a hooded head.
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(8, 16);
  ctx.bezierCurveTo(22, 16, 22, 10, 15, 10);
  ctx.bezierCurveTo(8, 10, 8, 5, 18, 5);
  ctx.stroke();
  ctx.fillStyle = '#d33a44';
  ctx.beginPath();
  ctx.ellipse(20, 5, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.fillRect(21, 4, 1, 1);
}

/* ------------------------------------------------------------------ props */

function drawCage(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(2, 46, 40, 4);
  // Wooden frame.
  ctx.fillStyle = '#4a3320';
  ctx.fillRect(0, 2, 44, 5);
  ctx.fillRect(0, 42, 44, 5);
  ctx.fillRect(0, 2, 4, 45);
  ctx.fillRect(40, 2, 4, 45);
  ctx.fillStyle = '#6e4d2f';
  ctx.fillRect(0, 2, 44, 2);
  // Iron bars.
  for (let x = 8; x < 40; x += 6) {
    ctx.fillStyle = '#1f2124';
    ctx.fillRect(x, 7, 2.5, 35);
    ctx.fillStyle = '#5d6168';
    ctx.fillRect(x, 7, 1, 35);
  }
  // Padlock.
  ctx.fillStyle = '#c99a2e';
  ctx.fillRect(2, 22, 6, 6);
  ctx.strokeStyle = '#c99a2e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(5, 22, 2.5, Math.PI, 0);
  ctx.stroke();
}

function drawGlow(ctx: Ctx): void {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
}

function drawPuff(ctx: Ctx): void {
  // A lumpy smoke ball: several soft blobs, so it does not read as a disc.
  const rand = seededRandom(7);
  for (let i = 0; i < 7; i++) {
    const x = 16 + (rand() - 0.5) * 12;
    const y = 16 + (rand() - 0.5) * 12;
    const r = 7 + rand() * 6;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  }
}

function drawRing(ctx: Ctx): void {
  const g = ctx.createRadialGradient(64, 64, 40, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
}

function drawDebris(ctx: Ctx): void {
  const shapes = [
    [1, 3, 5, 0, 9, 2, 8, 7, 3, 8],
    [0, 2, 6, 1, 8, 6, 2, 9],
    [2, 0, 8, 3, 6, 8, 0, 6],
  ];
  const colors = ['#6e5438', '#8b7b67', '#4a3522'];
  shapes.forEach((pts, i) => {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.moveTo(i * 10 + pts[0], pts[1]);
    for (let p = 2; p < pts.length; p += 2) ctx.lineTo(i * 10 + pts[p], pts[p + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(i * 10 + 3, 2, 3, 1);
  });
}

function drawReticle(ctx: Ctx): void {
  ctx.strokeStyle = '#ff4d4d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(32, 32, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (const [x1, y1, x2, y2] of [
    [32, 0, 32, 12],
    [32, 52, 32, 64],
    [0, 32, 12, 32],
    [52, 32, 64, 32],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawBirds(ctx: Ctx): void {
  ctx.strokeStyle = '#1a1022';
  ctx.lineWidth = 1.5;
  // Frame 0: wings up. Frame 1: wings down.
  ctx.beginPath();
  ctx.moveTo(1, 6);
  ctx.lineTo(6, 2);
  ctx.lineTo(11, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 2);
  ctx.lineTo(18, 5);
  ctx.lineTo(23, 2);
  ctx.stroke();
}

/* --------------------------------------------------------------- backdrop */

/** Early-afternoon sky: deep blue overhead, pale and hazy at the horizon. */
function drawSky(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, GAME.HEIGHT);
  g.addColorStop(0, '#3a7fcc');
  g.addColorStop(0.35, '#64a3df');
  g.addColorStop(0.62, '#a4cdee');
  g.addColorStop(0.82, '#d6e9f2');
  g.addColorStop(1, '#efe8d2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
  // Thin high cirrus streaks.
  const rand = seededRandom(11);
  for (let i = 0; i < 9; i++) {
    const x = rand() * GAME.WIDTH;
    const y = 30 + rand() * 120;
    const w = 120 + rand() * 180;
    const streak = ctx.createLinearGradient(x, 0, x + w, 0);
    streak.addColorStop(0, 'rgba(255,255,255,0)');
    streak.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    streak.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = streak;
    ctx.fillRect(x, y, w, 2 + rand() * 2);
  }
}

/** Layered hill silhouettes for parallax depth. */
function drawHills(
  ctx: Ctx,
  w: number,
  h: number,
  color: string,
  seed: number,
  rough: number,
): void {
  const rand = seededRandom(seed);
  const waves = Array.from({ length: 4 }, () => ({
    f: 0.004 + rand() * 0.012,
    a: 14 + rand() * 30,
    p: rand() * Math.PI * 2,
  }));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    let y = h * 0.45;
    for (const wv of waves) y += Math.sin(x * wv.f + wv.p) * wv.a;
    y += (rand() - 0.5) * rough;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

export function createLevel2Textures(scene: Phaser.Scene): void {
  makeCanvas(scene, L2_TEX.playerBase, 120, 80, drawPlayerBase);
  makeCanvas(scene, L2_TEX.enemyBase, 112, 80, drawEnemyBase);
  makeCanvas(scene, L2_TEX.playerBarrel, 52, 14, (ctx) =>
    drawBarrel(ctx, '#46603a', '#6c8c56', '#e2c044'),
  );
  makeCanvas(scene, L2_TEX.enemyBarrel, 52, 14, (ctx) =>
    drawBarrel(ctx, '#3a3e45', '#5d636c', '#b3202c'),
  );
  makeCanvas(scene, L2_TEX.playerShell, 16, 12, (ctx) => drawShell(ctx, '#3d3d3d', '#a8a8a8'));
  makeCanvas(scene, L2_TEX.enemyShell, 16, 12, (ctx) => drawShell(ctx, '#7a1c22', '#e06a6a'));
  makeFlag(scene, L2_TEX.flagBd, 30, 18, false, paintBangladesh);
  makeFlag(scene, L2_TEX.flagCobra, 30, 20, true, paintCobra);
  makeCanvas(scene, L2_TEX.cage, 44, 50, drawCage);
  makeCanvas(scene, L2_TEX.glow, 64, 64, drawGlow);
  makeCanvas(scene, L2_TEX.puff, 32, 32, drawPuff);
  makeCanvas(scene, L2_TEX.ring, 128, 128, drawRing);
  addFrames(makeCanvas(scene, L2_TEX.debris, 30, 10, drawDebris), 3, 10, 10);
  makeCanvas(scene, L2_TEX.reticle, 64, 64, drawReticle);
  addFrames(makeCanvas(scene, L2_TEX.bird, 24, 8, drawBirds), 2, 12, 8);
  makeCanvas(scene, L2_TEX.sky, GAME.WIDTH, GAME.HEIGHT, drawSky);
  makeCanvas(scene, L2_TEX.hillsFar, 1400, 220, (ctx) =>
    drawHills(ctx, 1400, 220, '#93b3c2', 3, 3),
  );
  makeCanvas(scene, L2_TEX.hillsMid, 1300, 200, (ctx) =>
    drawHills(ctx, 1300, 200, '#5e8a68', 9, 5),
  );

  for (const [key, flag] of [
    ['l2-flag-bd-wave', L2_TEX.flagBd],
    ['l2-flag-cobra-wave', L2_TEX.flagCobra],
  ] as const) {
    if (scene.anims.exists(key) || !scene.textures.exists(flag)) continue;
    scene.anims.create({
      key,
      frames: Array.from({ length: FLAG_FRAMES }, (_, i) => ({ key: flag, frame: i })),
      frameRate: 10,
      repeat: -1,
    });
  }
  if (!scene.anims.exists('l2-bird-flap') && scene.textures.exists(L2_TEX.bird)) {
    scene.anims.create({
      key: 'l2-bird-flap',
      frames: [
        { key: L2_TEX.bird, frame: 0 },
        { key: L2_TEX.bird, frame: 1 },
      ],
      frameRate: 7,
      repeat: -1,
    });
  }
}

export const FLAG_ANIM = { player: 'l2-flag-bd-wave', enemy: 'l2-flag-cobra-wave' } as const;

/** A crater's scorch mark, painted into the terrain. */
export interface Scorch {
  x: number;
  y: number;
  r: number;
}

/**
 * Paint the terrain heightmap: rock high up, earth lower down, grass on the
 * untouched low slopes, a raw dirt rim wherever a shell has dug in, and soot
 * around every crater.
 */
export function drawTerrain(ctx: Ctx, terrain: Terrain, scorches: Scorch[] = []): void {
  const { width, height, surface, original } = terrain;
  ctx.clearRect(0, 0, width, height);

  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x < width; x++) ctx.lineTo(x, surface[x]);
  ctx.lineTo(width, height);
  ctx.closePath();

  const fill = ctx.createLinearGradient(0, 200, 0, height);
  fill.addColorStop(0, '#7d6a63');
  fill.addColorStop(0.3, '#5e4436');
  fill.addColorStop(1, '#22160f');
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Strata lines and speckles, seeded so redraws do not flicker.
  const rand = seededRandom(42);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y0 = 250 + i * 32;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 12) ctx.lineTo(x, y0 + Math.sin(x * 0.02 + i) * 6);
    ctx.stroke();
  }
  for (let i = 0; i < 1000; i++) {
    const x = rand() * width;
    const y = 190 + rand() * (height - 190);
    ctx.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.2)' : 'rgba(255,230,200,0.10)';
    ctx.fillRect(Math.floor(x), Math.floor(y), 2 + Math.floor(rand() * 3), 2);
  }
  // Warm afternoon light catching the slopes.
  const rim = ctx.createLinearGradient(0, 0, width, 0);
  rim.addColorStop(0, 'rgba(255,220,150,0.03)');
  rim.addColorStop(1, 'rgba(255,220,150,0.07)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, width, height);
  for (const s of scorches) {
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 1.6);
    g.addColorStop(0, 'rgba(10,6,4,0.75)');
    g.addColorStop(0.6, 'rgba(20,12,8,0.35)');
    g.addColorStop(1, 'rgba(20,12,8,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x - s.r * 2, s.y - s.r * 2, s.r * 4, s.r * 4);
  }
  ctx.restore();

  for (let x = 0; x < width; x++) {
    const y = surface[x];
    const dug = y - original[x] > 1.5;
    if (dug) {
      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(x, y - 1, 1, 3);
      ctx.fillStyle = '#ff7a3a';
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, y - 1, 1, 1);
      ctx.globalAlpha = 1;
    } else if (y > 330) {
      ctx.fillStyle = '#3e6229';
      ctx.fillRect(x, y - 2, 1, 5);
      ctx.fillStyle = '#6f9a44';
      ctx.fillRect(x, y - 2, 1, 2);
      if (x % 7 === 0) {
        ctx.fillStyle = '#4f7a34';
        ctx.fillRect(x, y - 5, 1, 3);
      }
    } else {
      ctx.fillStyle = '#c9a98e';
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
}
