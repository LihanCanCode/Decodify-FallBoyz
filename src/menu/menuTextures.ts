import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';

/**
 * Canvas art for the main menu: one sky per mission time of day, star field,
 * hill silhouettes (painted white so they can be tinted per time), and the
 * props used in the Level 3 / Level 4 previews.
 */
export const MENU_TEX = {
  skyMorning: 'menu-sky-morning',
  skyAfternoon: 'menu-sky-afternoon',
  skyDawn: 'menu-sky-dawn',
  skyNight: 'menu-sky-night',
  stars: 'menu-stars',
  hillsFar: 'menu-hills-far',
  hillsNear: 'menu-hills-near',
  ground: 'menu-ground',
  topShade: 'menu-top-shade',
  glow: 'menu-glow',
  heli: 'menu-heli',
  bomb: 'menu-bomb',
  lock: 'menu-lock',
} as const;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  draw(tex.getContext());
  tex.refresh();
}

function gradientSky(stops: [number, string][]) {
  return (ctx: Ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, GAME.HEIGHT);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
  };
}

/** Sky colours for each level's time of day. Index = level order. */
export const SKIES = [
  MENU_TEX.skyMorning,
  MENU_TEX.skyAfternoon,
  MENU_TEX.skyDawn,
  MENU_TEX.skyNight,
] as const;

function drawHills(ctx: Ctx, w: number, h: number, seed: number, base: number, amp: number): void {
  const rand = seededRandom(seed);
  const waves = Array.from({ length: 4 }, () => ({
    f: 0.004 + rand() * 0.01,
    a: amp * (0.4 + rand() * 0.6),
    p: rand() * Math.PI * 2,
  }));
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    let y = base;
    for (const wv of waves) y += Math.sin(x * wv.f + wv.p) * wv.a;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

function drawHeli(ctx: Ctx): void {
  ctx.fillStyle = '#ffffff';
  // Body.
  ctx.beginPath();
  ctx.ellipse(34, 22, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail boom and fin.
  ctx.fillRect(4, 19, 30, 5);
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(8, 12);
  ctx.lineTo(10, 24);
  ctx.lineTo(2, 24);
  ctx.closePath();
  ctx.fill();
  // Skids.
  ctx.fillRect(22, 35, 28, 2);
  ctx.fillRect(26, 31, 2, 5);
  ctx.fillRect(44, 31, 2, 5);
  // Rotor mast and blur.
  ctx.fillRect(33, 6, 3, 6);
  ctx.globalAlpha = 0.55;
  ctx.fillRect(8, 4, 52, 2);
  ctx.globalAlpha = 1;
  // Cockpit glass (cut back to transparent, tinted later by what is behind).
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.ellipse(46, 19, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

function drawBomb(ctx: Ctx): void {
  ctx.fillStyle = '#2b2f36';
  ctx.fillRect(0, 6, 52, 26);
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(4, 2, 6, 34);
  ctx.fillRect(42, 2, 6, 34);
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(14, 11, 24, 14);
  ctx.strokeStyle = '#e2c044';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, 30);
  ctx.bezierCurveTo(18, 40, 34, 26, 42, 34);
  ctx.stroke();
}

function drawLock(ctx: Ctx): void {
  ctx.strokeStyle = '#e8edf5';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(16, 14, 8, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#e8edf5';
  ctx.fillRect(4, 14, 24, 18);
  ctx.fillStyle = '#1c2733';
  ctx.fillRect(14, 20, 4, 7);
}

export function createMenuTextures(scene: Phaser.Scene): void {
  makeCanvas(
    scene,
    MENU_TEX.skyMorning,
    GAME.WIDTH,
    GAME.HEIGHT,
    gradientSky([
      [0, '#6fb4f2'],
      [0.5, '#b9e0fb'],
      [0.85, '#eaf6f4'],
      [1, '#fff4d2'],
    ]),
  );
  makeCanvas(
    scene,
    MENU_TEX.skyAfternoon,
    GAME.WIDTH,
    GAME.HEIGHT,
    gradientSky([
      [0, '#3a7fcc'],
      [0.4, '#6aa8e2'],
      [0.8, '#c8e2f2'],
      [1, '#efe8d2'],
    ]),
  );
  makeCanvas(
    scene,
    MENU_TEX.skyDawn,
    GAME.WIDTH,
    GAME.HEIGHT,
    gradientSky([
      [0, '#1b2452'],
      [0.38, '#5a3f7e'],
      [0.66, '#d9707a'],
      [0.85, '#f6a46e'],
      [1, '#ffd79a'],
    ]),
  );
  makeCanvas(
    scene,
    MENU_TEX.skyNight,
    GAME.WIDTH,
    GAME.HEIGHT,
    gradientSky([
      [0, '#03060f'],
      [0.5, '#0a1430'],
      [1, '#1b2c52'],
    ]),
  );
  makeCanvas(scene, MENU_TEX.stars, GAME.WIDTH, GAME.HEIGHT, (ctx) => {
    const rand = seededRandom(5);
    for (let i = 0; i < 160; i++) {
      const y = rand() * GAME.HEIGHT * 0.7;
      ctx.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.7})`;
      const s = rand() < 0.1 ? 2 : 1;
      ctx.fillRect(rand() * GAME.WIDTH, y, s, s);
    }
  });
  makeCanvas(scene, MENU_TEX.hillsFar, 1200, 240, (ctx) => drawHills(ctx, 1200, 240, 3, 110, 40));
  makeCanvas(scene, MENU_TEX.hillsNear, 1200, 200, (ctx) => drawHills(ctx, 1200, 200, 17, 110, 30));
  makeCanvas(scene, MENU_TEX.ground, GAME.WIDTH, 80, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 80);
    for (let x = 0; x <= GAME.WIDTH; x += 8)
      ctx.lineTo(x, 22 + Math.sin(x * 0.012) * 6 + Math.sin(x * 0.05) * 2);
    ctx.lineTo(GAME.WIDTH, 80);
    ctx.closePath();
    ctx.fill();
  });
  makeCanvas(scene, MENU_TEX.topShade, GAME.WIDTH, 220, (ctx) => {
    // Dark behind the title, fading out downward and toward the sides.
    const g = ctx.createLinearGradient(0, 0, 0, 220);
    g.addColorStop(0, 'rgba(3,6,14,0.75)');
    g.addColorStop(1, 'rgba(3,6,14,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME.WIDTH, 220);
    ctx.globalCompositeOperation = 'destination-in';
    const side = ctx.createLinearGradient(0, 0, GAME.WIDTH, 0);
    side.addColorStop(0, 'rgba(0,0,0,0.15)');
    side.addColorStop(0.25, 'rgba(0,0,0,1)');
    side.addColorStop(0.75, 'rgba(0,0,0,1)');
    side.addColorStop(1, 'rgba(0,0,0,0.15)');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, GAME.WIDTH, 220);
    ctx.globalCompositeOperation = 'source-over';
  });
  makeCanvas(scene, MENU_TEX.glow, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  makeCanvas(scene, MENU_TEX.heli, 64, 40, drawHeli);
  makeCanvas(scene, MENU_TEX.bomb, 52, 40, drawBomb);
  makeCanvas(scene, MENU_TEX.lock, 32, 34, drawLock);
}
