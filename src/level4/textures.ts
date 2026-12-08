import Phaser from 'phaser';

/** Canvas-painted props for the final stage. Same approach as the rest of the game. */
export const L4_TEX = {
  grenade: 'l4-grenade',
  bomb: 'l4-bomb',
  enemyBullet: 'l4-enemy-bullet',
  medkit: 'l4-medkit',
  crate: 'l4-crate',
  shield: 'l4-shield',
  cageBack: 'l4-cage-back',
  cageBars: 'l4-cage-bars',
  timeBomb: 'l4-time-bomb',
  flag: 'l4-flag',
  puff: 'l4-puff',
  ring: 'l4-ring',
} as const;

type Ctx = CanvasRenderingContext2D;

function make(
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

function circle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawGrenade(ctx: Ctx): void {
  circle(ctx, 7, 9, 6, '#4a5a2a');
  ctx.fillStyle = '#2f3a18';
  ctx.fillRect(3, 7, 8, 1);
  ctx.fillRect(3, 10, 8, 1);
  ctx.fillStyle = '#9a9a8a';
  ctx.fillRect(5, 1, 5, 3);
  ctx.fillStyle = '#c9b25a';
  ctx.fillRect(10, 0, 3, 2);
}

function drawBomb(ctx: Ctx): void {
  circle(ctx, 9, 10, 8, '#1d1d22');
  circle(ctx, 6, 7, 2, '#55556a');
  ctx.fillStyle = '#8a6a3a';
  ctx.fillRect(9, 0, 2, 4);
  circle(ctx, 10, 1, 2, '#ffb347');
}

function drawMedkit(ctx: Ctx): void {
  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(1, 4, 22, 17);
  ctx.strokeStyle = '#9b9b95';
  ctx.strokeRect(1.5, 4.5, 21, 16);
  ctx.fillStyle = '#d93a3a';
  ctx.fillRect(9, 7, 6, 11);
  ctx.fillRect(6, 10, 12, 5);
  ctx.fillStyle = '#6b6b65';
  ctx.fillRect(8, 1, 8, 3);
}

function drawCrate(ctx: Ctx): void {
  ctx.fillStyle = '#56652f';
  ctx.fillRect(0, 2, 26, 20);
  ctx.fillStyle = '#3b4620';
  ctx.fillRect(0, 2, 26, 3);
  ctx.fillRect(0, 19, 26, 3);
  ctx.fillStyle = '#e8d98a';
  ctx.font = 'bold 9px monospace';
  ctx.fillText('GRN', 5, 15);
}

function drawShield(ctx: Ctx): void {
  ctx.fillStyle = '#5d6b7a';
  ctx.fillRect(0, 0, 10, 44);
  ctx.fillStyle = '#8ea0b3';
  ctx.fillRect(2, 2, 3, 40);
  ctx.fillStyle = '#2d3540';
  ctx.fillRect(4, 18, 4, 6);
}

function drawCageBack(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(20,24,28,0.55)';
  ctx.fillRect(0, 0, 70, 84);
}

function drawCageBars(ctx: Ctx): void {
  ctx.fillStyle = '#3a3f44';
  ctx.fillRect(0, 0, 70, 6);
  ctx.fillRect(0, 78, 70, 6);
  for (let x = 2; x < 70; x += 11) {
    ctx.fillStyle = '#4b5157';
    ctx.fillRect(x, 6, 4, 72);
    ctx.fillStyle = '#7d858c';
    ctx.fillRect(x, 6, 1, 72);
  }
  ctx.fillStyle = '#b8902f';
  ctx.fillRect(30, 36, 12, 14);
}

function drawTimeBomb(ctx: Ctx): void {
  ctx.fillStyle = '#7a2b22';
  ctx.fillRect(0, 6, 44, 18);
  ctx.fillStyle = '#111';
  ctx.fillRect(6, 9, 32, 12);
  ctx.strokeStyle = '#e0c040';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.quadraticCurveTo(10, 0, 20, 6);
  ctx.stroke();
}

function drawFlag(ctx: Ctx): void {
  ctx.fillStyle = '#5a4a32';
  ctx.fillRect(2, 0, 4, 64);
  ctx.fillStyle = '#2f9e5a';
  ctx.beginPath();
  ctx.moveTo(6, 4);
  ctx.lineTo(34, 12);
  ctx.lineTo(6, 22);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 16, 13, 4, '#d33b3b');
}

function drawPuff(ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
}

function drawRing(ctx: Ctx): void {
  ctx.strokeStyle = 'rgba(255,80,60,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(32, 10, 30, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function createLevel4Textures(scene: Phaser.Scene): void {
  make(scene, L4_TEX.grenade, 14, 16, drawGrenade);
  make(scene, L4_TEX.bomb, 18, 18, drawBomb);
  make(scene, L4_TEX.enemyBullet, 12, 4, (ctx) => {
    ctx.fillStyle = '#ff5a4a';
    ctx.fillRect(0, 0, 12, 4);
    ctx.fillStyle = '#ffd2c8';
    ctx.fillRect(6, 1, 6, 2);
  });
  make(scene, L4_TEX.medkit, 24, 22, drawMedkit);
  make(scene, L4_TEX.crate, 26, 22, drawCrate);
  make(scene, L4_TEX.shield, 10, 44, drawShield);
  make(scene, L4_TEX.cageBack, 70, 84, drawCageBack);
  make(scene, L4_TEX.cageBars, 70, 84, drawCageBars);
  make(scene, L4_TEX.timeBomb, 44, 26, drawTimeBomb);
  make(scene, L4_TEX.flag, 36, 64, drawFlag);
  make(scene, L4_TEX.puff, 32, 32, drawPuff);
  make(scene, L4_TEX.ring, 64, 20, drawRing);
}
