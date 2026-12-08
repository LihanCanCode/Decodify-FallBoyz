import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * Art for the `jungle` theme: a sunlit rainforest river.
 *
 * Like the rest of the starter, everything is painted on a canvas at boot.
 * Every strip that repeats sideways is drawn "wrapped" (each shape is also
 * drawn one period to the left and right), so tiles join without seams.
 */

export const JUNGLE_TEX = {
  rock: 'tile-rock',
  rockTop: 'tile-rock-top',
  bridge: 'tile-bridge',
  /** Ferns and bushes along exposed ground, 4 frames, one per column. */
  canopy: 'jungle-canopy',
  /** A single palm that sways on the cliff tops. */
  palm: 'jungle-palm',
  /** Background rainforest trees, drawn bright and tinted per layer. */
  treeBroad: 'jungle-tree-broad',
  treeTiered: 'jungle-tree-tiered',
  vine: 'jungle-vine',
  sky: 'jungle-sky',
  ray: 'jungle-ray',
  mist: 'jungle-mist',
  leaf: 'jungle-leaf',
  fallsCliff: 'jungle-falls-cliff',
  fallsWater: 'jungle-falls-water',
} as const;

export const FALLS_SIZE = { width: 300, height: 560, chuteX: 150, chuteWidth: 64, lipY: 70 } as const;

/** The undergrowth strip is 4 frames of 32×40, one per tile column (x % 4). */
export const CANOPY_FRAMES = 4;
export const CANOPY_HEIGHT = 40;
export const PALM_HEIGHT = 120;
export const TREE_SIZE = { width: 200, height: 460 } as const;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void) {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

/** Run `fn` at x, x - period and x + period so the result tiles horizontally. */
function wrapped(period: number, fn: (dx: number) => void): void {
  fn(0);
  fn(-period);
  fn(period);
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------- rock */

const BOULDERS: Array<[number, number, number, number]> = [
  // x, y, rx, ry, chosen so the pattern also tiles vertically
  [7, 7, 8, 7],
  [23, 6, 9, 7],
  [15, 22, 9, 8],
  [31, 22, 6, 8],
  [0, 22, 6, 8],
  [7, 38, 8, 7],
  [23, 38, 9, 7],
];

/**
 * Mossy grey cobblestones. The crevices between stones are dark green, as if
 * soil and grass filled them, and each stone carries a cap of moss on top.
 */
function drawRock(ctx: Ctx): void {
  ctx.fillStyle = '#2e4a2a';
  ctx.fillRect(0, 0, 32, 32);

  const stone = (x: number, y: number, rx: number, ry: number) => {
    ellipse(ctx, x, y, rx, ry);
    ctx.fillStyle = '#5d6866';
    ctx.fill();
    ellipse(ctx, x - 1, y - 1, rx - 1.5, ry - 1.5);
    ctx.fillStyle = '#8f9a96';
    ctx.fill();
    ellipse(ctx, x - 2.5, y - 2.5, rx - 4.5, ry - 4);
    ctx.fillStyle = '#b9c3bd';
    ctx.fill();
    // moss cap: the light comes from above, so moss grows on top
    ctx.save();
    ellipse(ctx, x, y, rx - 1, ry - 1);
    ctx.clip();
    ctx.fillStyle = 'rgba(96, 160, 60, 0.75)';
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 0.55);
    ctx.fillStyle = 'rgba(150, 210, 90, 0.6)';
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 0.22);
    ctx.restore();
  };

  for (const [bx, by, rx, ry] of BOULDERS) {
    for (const dy of [0, -32]) wrapped(32, (dx) => stone(bx + dx, by + dy, rx, ry));
  }

  // little grass tufts poking out of the cracks between stones
  const tufts: Array<[number, number]> = [
    [15, 14],
    [1, 13],
    [24, 30],
    [8, 29],
    [31, 14],
  ];
  for (const [tx, ty] of tufts) {
    wrapped(32, (dx) => {
      const x = tx + dx;
      ctx.fillStyle = '#4fae3c';
      ctx.fillRect(x - 2, ty - 3, 1, 3);
      ctx.fillRect(x, ty - 4, 1, 4);
      ctx.fillRect(x + 2, ty - 3, 1, 3);
      ctx.fillStyle = '#8fdc5a';
      ctx.fillRect(x, ty - 4, 1, 1);
    });
  }

  // speckle so the stones read as stone, not blobs
  const rand = seededRandom(41);
  ctx.fillStyle = 'rgba(30, 40, 36, 0.35)';
  for (let i = 0; i < 22; i++) ctx.fillRect(Math.floor(rand() * 32), Math.floor(rand() * 32), 1, 1);
}

function drawRockTop(ctx: Ctx): void {
  drawRock(ctx);

  ctx.fillStyle = '#1f6a22';
  ctx.fillRect(0, 0, 32, 12);
  ctx.fillStyle = '#3f9e34';
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = '#7ad04e';
  ctx.fillRect(0, 0, 32, 3);

  // ragged fringe hanging over the rock
  ctx.fillStyle = '#1f6a22';
  for (let x = 0; x < 32; x += 4) {
    const drop = (x / 4) % 2 === 0 ? 5 : 3;
    ctx.fillRect(x, 12, 3, drop);
  }
  ctx.fillStyle = '#3f9e34';
  for (let x = 2; x < 32; x += 8) ctx.fillRect(x, 8, 2, 3);
}

/* ----------------------------------------------------------------- bridge */

function drawBridge(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // deck
  ctx.fillStyle = '#5c6270';
  ctx.fillRect(0, 2, 32, 12);
  ctx.fillStyle = '#d6dae2';
  ctx.fillRect(0, 2, 32, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 2, 32, 2);
  ctx.fillStyle = '#5c6270';
  ctx.fillRect(15, 2, 2, 8);

  // amber running light
  ctx.fillStyle = '#7a1e12';
  ctx.fillRect(5, 6, 8, 3);
  ctx.fillStyle = '#ff7a3c';
  ctx.fillRect(6, 6, 6, 2);

  // truss underneath
  ctx.strokeStyle = '#9aa0ac';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 14);
  ctx.lineTo(16, 24);
  ctx.lineTo(32, 14);
  ctx.moveTo(0, 25);
  ctx.lineTo(32, 25);
  ctx.stroke();
  ctx.fillStyle = '#d6dae2';
  ctx.fillRect(15, 14, 2, 11);
}

/* ------------------------------------------------------------ undergrowth */

function drawUndergrowth(ctx: Ctx): void {
  const W = 32 * CANOPY_FRAMES;
  const H = CANOPY_HEIGHT;
  ctx.clearRect(0, 0, W, H);
  const rand = seededRandom(11);

  // fern fronds arching out of the grass
  for (let i = 0; i < 10; i++) {
    const x = rand() * W;
    const reach = 10 + rand() * 8;
    const height = 18 + rand() * 14;
    wrapped(W, (dx) => {
      for (const dir of [-1, 1]) {
        ctx.strokeStyle = dir < 0 ? '#2c7a2a' : '#4fae3c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + dx, H);
        ctx.quadraticCurveTo(x + dx + dir * 2, H - height, x + dx + dir * reach, H - height + 8);
        ctx.stroke();
      }
    });
  }

  // round bushes along the bottom edge
  for (let x = 0; x < W; x += 9) {
    const r = 7 + ((x * 7) % 5);
    wrapped(W, (dx) => {
      ellipse(ctx, x + dx, H - 6, r, r - 2);
      ctx.fillStyle = '#1f6a22';
      ctx.fill();
      ellipse(ctx, x + dx - 2, H - 9, r - 4, r - 5);
      ctx.fillStyle = '#6fcf48';
      ctx.fill();
    });
  }
}

/* ------------------------------------------------------------------- palm */

function drawPalm(ctx: Ctx): void {
  const W = 96;
  const H = PALM_HEIGHT;
  ctx.clearRect(0, 0, W, H);
  const baseX = 48;
  const topX = 54;
  const topY = 26;

  ctx.strokeStyle = '#5a4218';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(baseX, H);
  ctx.quadraticCurveTo(baseX - 4, (H + topY) / 2, topX, topY);
  ctx.stroke();
  ctx.strokeStyle = '#9a7a38';
  ctx.lineWidth = 1;
  for (let y = topY + 6; y < H; y += 6) {
    const t = (y - topY) / (H - topY);
    const x = topX + (baseX - topX) * t - 2 * Math.sin(t * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x - 3, y);
    ctx.lineTo(x + 3, y);
    ctx.stroke();
  }

  // fronds: a thick dark stroke with a lit edge, drooping under their weight
  const fronds = [-170, -140, -110, -80, -55, -25, 0, 20];
  for (const deg of fronds) {
    const a = (deg * Math.PI) / 180;
    const len = 34 + (Math.abs(deg + 80) % 3) * 4;
    const ex = topX + Math.cos(a) * len;
    const ey = topY + Math.sin(a) * len * 0.6 + 22;
    const cx = topX + Math.cos(a) * len * 0.5;
    const cy = topY + Math.sin(a) * len * 0.5 - 10;
    ctx.strokeStyle = '#1f6a22';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = '#7ad04e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topX, topY - 1);
    ctx.quadraticCurveTo(cx, cy - 2, ex, ey - 2);
    ctx.stroke();
  }
  circle(ctx, topX, topY + 3, 4);
  ctx.fillStyle = '#6b4a14';
  ctx.fill();
}

/* ------------------------------------------------------- background trees */

function crown(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, seed: number): void {
  const rand = seededRandom(seed);
  // dark underside, mid body, sunlit top-left: light comes from above
  const layers: Array<[string, number, number]> = [
    ['#2f6e2e', 0, 6],
    ['#4f9a3c', -4, 0],
    ['#8fcf58', -10, -8],
    ['#d4f08a', -16, -14],
  ];
  layers.forEach(([colour, ox, oy], i) => {
    ctx.fillStyle = colour;
    const blobs = 9 - i * 2;
    const shrink = 1 - i * 0.22;
    for (let b = 0; b < blobs; b++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * 0.6;
      ellipse(
        ctx,
        cx + ox + Math.cos(a) * rx * d,
        cy + oy + Math.sin(a) * ry * d * 0.7,
        rx * 0.45 * shrink,
        ry * 0.45 * shrink,
      );
      ctx.fill();
    }
  });
}

function trunk(ctx: Ctx, x: number, bottom: number, top: number, width: number): void {
  // flared buttress roots, typical of rainforest giants
  ctx.fillStyle = '#5e4a2c';
  ctx.beginPath();
  ctx.moveTo(x - width * 2.2, bottom);
  ctx.quadraticCurveTo(x - width * 0.6, bottom - 30, x - width / 2, bottom - 70);
  ctx.lineTo(x + width / 2, bottom - 70);
  ctx.quadraticCurveTo(x + width * 0.6, bottom - 30, x + width * 2.2, bottom);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x - width / 2, bottom);
  ctx.lineTo(x - width / 3, top);
  ctx.lineTo(x + width / 3, top);
  ctx.lineTo(x + width / 2, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a7650';
  ctx.fillRect(x - width / 3, top, 3, bottom - top);
}

function drawTreeBroad(ctx: Ctx): void {
  const { width: W, height: H } = TREE_SIZE;
  ctx.clearRect(0, 0, W, H);
  trunk(ctx, 100, H, 120, 16);
  ctx.strokeStyle = '#5e4a2c';
  ctx.lineWidth = 5;
  for (const [ex, ey] of [
    [50, 110],
    [150, 100],
    [100, 80],
  ]) {
    ctx.beginPath();
    ctx.moveTo(100, 180);
    ctx.lineTo(ex!, ey!);
    ctx.stroke();
  }
  crown(ctx, 100, 95, 100, 70, 3);
  vines(ctx, [60, 85, 130, 150], 120, 200);
}

function drawTreeTiered(ctx: Ctx): void {
  const { width: W, height: H } = TREE_SIZE;
  ctx.clearRect(0, 0, W, H);
  trunk(ctx, 100, H, 60, 12);
  crown(ctx, 100, 250, 70, 34, 9);
  crown(ctx, 100, 170, 82, 40, 17);
  crown(ctx, 100, 80, 66, 48, 23);
  vines(ctx, [70, 140], 260, 120);
}

function vines(ctx: Ctx, xs: number[], top: number, length: number): void {
  ctx.strokeStyle = '#3f7a2a';
  ctx.lineWidth = 2;
  for (const x of xs) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x + 6, top + length / 2, x - 2, top + length);
    ctx.stroke();
  }
}

function drawVine(ctx: Ctx): void {
  const W = 24;
  const H = 220;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = '#2f6a22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  for (let y = 0; y <= H; y += 10) ctx.lineTo(12 + Math.sin(y / 18) * 3, y);
  ctx.stroke();
  for (let y = 12; y < H - 4; y += 14) {
    const side = (y / 14) % 2 < 1 ? -1 : 1;
    const x = 12 + Math.sin(y / 18) * 3 + side * 5;
    ellipse(ctx, x, y, 5, 3);
    ctx.fillStyle = side < 0 ? '#3f8f30' : '#7ad04e';
    ctx.fill();
  }
}

/* ------------------------------------------------------------ light & air */

function drawSky(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, 540);
  g.addColorStop(0, '#f2f9c8');
  g.addColorStop(0.3, '#b8de84');
  g.addColorStop(0.65, '#6aa85a');
  g.addColorStop(1, '#2f6a40');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 540);
}

function drawRay(ctx: Ctx): void {
  const W = 140;
  const H = 720;
  const across = ctx.createLinearGradient(0, 0, W, 0);
  across.addColorStop(0, 'rgba(255, 250, 200, 0)');
  across.addColorStop(0.5, 'rgba(255, 250, 200, 0.9)');
  across.addColorStop(1, 'rgba(255, 250, 200, 0)');
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, W, H);

  // fade out towards the forest floor
  ctx.globalCompositeOperation = 'destination-in';
  const down = ctx.createLinearGradient(0, 0, 0, H);
  down.addColorStop(0, 'rgba(0, 0, 0, 1)');
  down.addColorStop(0.7, 'rgba(0, 0, 0, 0.35)');
  down.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = down;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
}

function drawMist(ctx: Ctx): void {
  ctx.setTransform(1, 0, 0, 0.3, 0, 0);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(240, 255, 220, 0.9)');
  g.addColorStop(1, 'rgba(240, 255, 220, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawLeaf(ctx: Ctx): void {
  ellipse(ctx, 5, 3, 5, 2.5);
  ctx.fillStyle = '#7ad04e';
  ctx.fill();
  ctx.fillStyle = '#3f8f30';
  ctx.fillRect(1, 3, 8, 1);
}

/* -------------------------------------------------------------- waterfall */

/** A mossy rock face with a notch at the top that the water pours out of. */
function drawFallsCliff(ctx: Ctx): void {
  const { width: W, height: H, chuteX, chuteWidth, lipY } = FALLS_SIZE;
  ctx.clearRect(0, 0, W, H);
  const rand = seededRandom(77);

  // outline of the rock mass: a rounded hump with a notch for the water
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(10, 160);
  ctx.quadraticCurveTo(30, 60, 90, 40);
  ctx.lineTo(chuteX - chuteWidth / 2 - 6, lipY - 10);
  ctx.lineTo(chuteX - chuteWidth / 2, lipY);
  ctx.lineTo(chuteX + chuteWidth / 2, lipY);
  ctx.lineTo(chuteX + chuteWidth / 2 + 6, lipY - 14);
  ctx.lineTo(210, 30);
  ctx.quadraticCurveTo(275, 55, 290, 150);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = '#56625e';
  ctx.fill();
  ctx.save();
  ctx.clip();

  // stacked stone blocks
  for (let y = 20; y < H; y += 26) {
    for (let x = -20 + ((y / 26) % 2) * 18; x < W; x += 36) {
      const w = 30 + rand() * 8;
      const h = 22 + rand() * 4;
      ctx.fillStyle = rand() < 0.5 ? '#7d8884' : '#919c97';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(x, y, w, 3);
      if (rand() < 0.55) {
        ctx.fillStyle = 'rgba(90, 160, 60, 0.8)';
        ctx.fillRect(x, y, w * (0.4 + rand() * 0.6), 5);
      }
    }
  }
  // the wet chute behind the falling water is darker
  ctx.fillStyle = 'rgba(20, 40, 40, 0.45)';
  ctx.fillRect(chuteX - chuteWidth / 2, lipY, chuteWidth, H);
  ctx.restore();

  // grass and ferns hanging over the top edge
  ctx.fillStyle = '#3f8f30';
  for (let x = 20; x < W - 20; x += 7) {
    if (Math.abs(x - chuteX) < chuteWidth / 2 + 4) continue;
    const top = x < chuteX ? 40 + (90 - Math.min(x, 90)) * 0.9 : 30 + Math.max(0, x - 210) * 1.1;
    ellipse(ctx, x, top + 2, 7, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#7ad04e';
  for (let x = 24; x < W - 20; x += 11) {
    if (Math.abs(x - chuteX) < chuteWidth / 2 + 4) continue;
    const top = x < chuteX ? 40 + (90 - Math.min(x, 90)) * 0.9 : 30 + Math.max(0, x - 210) * 1.1;
    ellipse(ctx, x - 1, top, 4, 3);
    ctx.fill();
  }
}

/**
 * One repeating tile of falling water. A tileSprite scrolls it downwards every
 * frame, which is what makes the water flow.
 */
function drawFallsWater(ctx: Ctx): void {
  const W = 64;
  const H = 128;
  ctx.fillStyle = 'rgba(120, 200, 210, 0.85)';
  ctx.fillRect(0, 0, W, H);
  const rand = seededRandom(91);
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rand() * W);
    const len = 12 + rand() * 40;
    const y = rand() * H;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255, 255, 255, 0.75)' : 'rgba(200, 240, 245, 0.6)';
    const w = rand() < 0.3 ? 3 : 2;
    // draw wrapped vertically so the tile repeats without a seam
    ctx.fillRect(x, y, w, len);
    ctx.fillRect(x, y - H, w, len);
  }
  // softer edges
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
  edge.addColorStop(0.15, 'rgba(255, 255, 255, 0)');
  edge.addColorStop(0.85, 'rgba(255, 255, 255, 0)');
  edge.addColorStop(1, 'rgba(255, 255, 255, 0.5)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
}

/* ------------------------------------------------------------------ entry */

export function createJungleTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, JUNGLE_TEX.rock, 32, 32, drawRock);
  makeCanvas(scene, JUNGLE_TEX.rockTop, 32, 32, drawRockTop);
  makeCanvas(scene, JUNGLE_TEX.bridge, 32, 32, drawBridge);
  makeCanvas(scene, JUNGLE_TEX.canopy, 32 * CANOPY_FRAMES, CANOPY_HEIGHT, drawUndergrowth);
  makeCanvas(scene, JUNGLE_TEX.palm, 96, PALM_HEIGHT, drawPalm);
  makeCanvas(scene, JUNGLE_TEX.treeBroad, TREE_SIZE.width, TREE_SIZE.height, drawTreeBroad);
  makeCanvas(scene, JUNGLE_TEX.treeTiered, TREE_SIZE.width, TREE_SIZE.height, drawTreeTiered);
  makeCanvas(scene, JUNGLE_TEX.vine, 24, 220, drawVine);
  makeCanvas(scene, JUNGLE_TEX.sky, 8, 540, drawSky);
  makeCanvas(scene, JUNGLE_TEX.ray, 140, 720, drawRay);
  makeCanvas(scene, JUNGLE_TEX.mist, 256, 80, drawMist);
  makeCanvas(scene, JUNGLE_TEX.leaf, 10, 6, drawLeaf);
  makeCanvas(scene, JUNGLE_TEX.fallsCliff, FALLS_SIZE.width, FALLS_SIZE.height, drawFallsCliff);
  makeCanvas(scene, JUNGLE_TEX.fallsWater, 64, 128, drawFallsWater);

  const canopy = scene.textures.get(JUNGLE_TEX.canopy);
  if (canopy.frameTotal <= 1) {
    for (let i = 0; i < CANOPY_FRAMES; i++) canopy.add(i, 0, i * 32, 0, 32, CANOPY_HEIGHT);
  }
}
