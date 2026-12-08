import Phaser from 'phaser';

/**
 * Procedural art for combat objects: grenades, mines, the enemy tracer,
 * checkpoints, the gate and the strike swoosh. Same approach as textures.ts:
 * painted on a canvas at boot, no files to load.
 */

export const COMBAT_TEX = {
  grenade: 'grenade',
  /** 2 frames: light off, light on. */
  mine: 'mine',
  enemyBullet: 'enemy-bullet',
  knife: 'thrown-knife',
  /** 2 frames: lowered, raised. */
  checkpoint: 'checkpoint',
  gate: 'gate',
  swoosh: 'swoosh',
  rope: 'rope',
} as const;

export const MINE_SIZE = { width: 30, height: 14 } as const;
export const CHECKPOINT_SIZE = { width: 28, height: 56 } as const;
export const GATE_SIZE = { width: 30, height: 64 } as const;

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

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.closePath();
}

function drawGrenade(ctx: Ctx): void {
  // body
  ellipse(ctx, 8, 11, 6, 7);
  ctx.fillStyle = '#3e5a2a';
  ctx.fill();
  ellipse(ctx, 6.5, 9.5, 3, 3.5);
  ctx.fillStyle = '#6f8f45';
  ctx.fill();
  // segment grooves
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(2, 10, 12, 1);
  ctx.fillRect(2, 13, 12, 1);
  ctx.fillRect(7, 5, 1, 12);
  // fuse head, lever and pin ring
  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(5, 2, 6, 3);
  ctx.fillStyle = '#c8ccd4';
  ctx.fillRect(10, 3, 5, 2);
  ctx.strokeStyle = '#e0c25a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(3.5, 3, 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawMine(ctx: Ctx): void {
  const { width: W, height: H } = MINE_SIZE;
  for (let f = 0; f < 2; f++) {
    const ox = f * W;
    // dirt mound
    ellipse(ctx, ox + W / 2, H - 2, W / 2, 4);
    ctx.fillStyle = '#4a3a22';
    ctx.fill();
    // casing
    ctx.fillStyle = '#2e3436';
    ctx.fillRect(ox + 5, 6, W - 10, H - 8);
    ctx.fillStyle = '#4b5457';
    ctx.fillRect(ox + 5, 6, W - 10, 2);
    // pressure plate
    ctx.fillStyle = '#6c7578';
    ctx.fillRect(ox + 10, 3, W - 20, 3);
    // indicator light
    ellipse(ctx, ox + W / 2, 2.5, 2.2, 2.2);
    ctx.fillStyle = f === 1 ? '#ff3b30' : '#5a1a16';
    ctx.fill();
    if (f === 1) {
      ellipse(ctx, ox + W / 2, 2.5, 4, 3);
      ctx.fillStyle = 'rgba(255, 60, 48, 0.35)';
      ctx.fill();
    }
  }
}

/** A combat knife, point to the right: black grip, steel guard, bright blade. */
function drawKnife(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 8);
  ctx.fillStyle = '#1a1a1f'; // grip
  ctx.fillRect(1, 2.5, 8, 3);
  ctx.fillStyle = '#3a3a44';
  ctx.fillRect(2, 3, 6, 1);
  ctx.fillStyle = '#9aa0a8'; // guard
  ctx.fillRect(9, 1, 2, 6);
  ctx.fillStyle = '#d8dde3'; // blade
  ctx.beginPath();
  ctx.moveTo(11, 2);
  ctx.lineTo(19, 2);
  ctx.lineTo(23.5, 4);
  ctx.lineTo(19, 6);
  ctx.lineTo(11, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff'; // edge glint
  ctx.fillRect(12, 2.5, 7, 1);
  ctx.fillStyle = '#7d848c'; // spine
  ctx.fillRect(12, 5, 7, 1);
}

function drawEnemyBullet(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(255, 90, 60, 0.5)';
  ctx.fillRect(0, 1, 8, 2);
  ctx.fillStyle = '#ff6b4a';
  ctx.fillRect(5, 0, 5, 4);
  ctx.fillStyle = '#fff1c4';
  ctx.fillRect(8, 1, 3, 2);
}

function drawCheckpoint(ctx: Ctx): void {
  const { width: W, height: H } = CHECKPOINT_SIZE;
  for (let f = 0; f < 2; f++) {
    const ox = f * W;
    ctx.fillStyle = '#5a4a32';
    ctx.fillRect(ox + 4, 4, 3, H - 4);
    ctx.fillStyle = '#8a7650';
    ctx.fillRect(ox + 4, 4, 1, H - 4);
    ctx.fillStyle = '#3a3226';
    ctx.fillRect(ox + 1, H - 4, 9, 4);
    // flag: grey and low when unvisited, green and high once reached
    const top = f === 1 ? 4 : 30;
    ctx.fillStyle = f === 1 ? '#4fc06a' : '#7a8088';
    ctx.beginPath();
    ctx.moveTo(ox + 7, top);
    ctx.lineTo(ox + W - 1, top + 7);
    ctx.lineTo(ox + 7, top + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(ox + 7, top + 2, 10, 2);
  }
}

function drawGate(ctx: Ctx): void {
  const { width: W, height: H } = GATE_SIZE;
  // sharpened logs lashed together
  for (let x = 0; x < W; x += 6) {
    ctx.fillStyle = (x / 6) % 2 ? '#6b4a24' : '#7d5a2e';
    ctx.fillRect(x, 6, 5, H - 6);
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x + 2.5, 0);
    ctx.lineTo(x + 5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x + 1, 8, 1, H - 10);
  }
  ctx.fillStyle = '#c9a66b';
  for (const y of [16, H - 18]) {
    ctx.fillRect(0, y, W, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(0, y + 3, W, 1);
    ctx.fillStyle = '#c9a66b';
  }
}

function drawSwoosh(ctx: Ctx): void {
  ctx.lineCap = 'round';
  for (const [r, w, a] of [
    [16, 6, 0.35],
    [16, 3, 0.9],
  ] as const) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(8, 20, r, -1.1, 1.1);
    ctx.stroke();
  }
}

function drawRope(ctx: Ctx): void {
  ctx.strokeStyle = '#b8935a';
  ctx.lineWidth = 2;
  for (let y = 2; y < 18; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(24, y + 3);
    ctx.stroke();
  }
}

export function createCombatTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, COMBAT_TEX.grenade, 16, 18, drawGrenade);
  makeCanvas(scene, COMBAT_TEX.mine, MINE_SIZE.width * 2, MINE_SIZE.height, drawMine);
  makeCanvas(scene, COMBAT_TEX.enemyBullet, 12, 4, drawEnemyBullet);
  makeCanvas(scene, COMBAT_TEX.knife, 24, 8, drawKnife);
  makeCanvas(scene, COMBAT_TEX.checkpoint, CHECKPOINT_SIZE.width * 2, CHECKPOINT_SIZE.height, drawCheckpoint);
  makeCanvas(scene, COMBAT_TEX.gate, GATE_SIZE.width, GATE_SIZE.height, drawGate);
  makeCanvas(scene, COMBAT_TEX.swoosh, 26, 40, drawSwoosh);
  makeCanvas(scene, COMBAT_TEX.rope, 24, 22, drawRope);

  for (const [key, w, h] of [
    [COMBAT_TEX.mine, MINE_SIZE.width, MINE_SIZE.height],
    [COMBAT_TEX.checkpoint, CHECKPOINT_SIZE.width, CHECKPOINT_SIZE.height],
  ] as const) {
    const texture = scene.textures.get(key);
    if (texture.frameTotal <= 1) {
      texture.add(0, 0, 0, 0, w, h);
      texture.add(1, 0, w, 0, w, h);
    }
  }
}
