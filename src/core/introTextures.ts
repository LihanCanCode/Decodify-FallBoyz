import Phaser from 'phaser';
import { TEAM_NAME } from '@/content/story';

/**
 * Canvas-painted props for the intro cutscene: a military truck with an open
 * troop bed, its wheels, an RPG rocket and a soft puff used for fire/smoke.
 */
export const INTRO_TEX = {
  truck: 'intro-truck',
  wheel: 'intro-wheel',
  rocket: 'intro-rocket',
  puff: 'intro-puff',
} as const;

export const TRUCK_SIZE = { width: 300, height: 110 } as const;
/** Wheel centres relative to the truck's top-left corner. */
export const TRUCK_WHEELS = [
  { x: 58, y: 98 },
  { x: 104, y: 98 },
  { x: 248, y: 98 },
] as const;
/** Top of the bed's side panel; troops sit behind it. */
export const TRUCK_BED = { left: 14, right: 208, panelTop: 52, seatY: 78 } as const;

type Ctx = CanvasRenderingContext2D;

const OLIVE = '#56652f';
const OLIVE_DARK = '#3b4620';
const OLIVE_LIGHT = '#6f8040';
const STEEL = '#2a2d2f';

function makeCanvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  draw(tex.getContext());
  tex.refresh();
}

function drawTruck(ctx: Ctx): void {
  // Chassis rail.
  ctx.fillStyle = STEEL;
  ctx.fillRect(8, 86, 290, 10);

  // Troop bed side panel with slats and rivets.
  ctx.fillStyle = OLIVE;
  ctx.fillRect(TRUCK_BED.left, TRUCK_BED.panelTop, TRUCK_BED.right - TRUCK_BED.left, 36);
  ctx.fillStyle = OLIVE_DARK;
  for (let x = 30; x < TRUCK_BED.right; x += 24) ctx.fillRect(x, TRUCK_BED.panelTop + 2, 3, 32);
  ctx.fillStyle = OLIVE_LIGHT;
  ctx.fillRect(TRUCK_BED.left, TRUCK_BED.panelTop, TRUCK_BED.right - TRUCK_BED.left, 4);
  ctx.fillStyle = '#c8b46a';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(TEAM_NAME.toUpperCase(), (TRUCK_BED.left + TRUCK_BED.right) / 2, 78);
  ctx.textAlign = 'left';

  // Roll bars over the bed.
  ctx.strokeStyle = OLIVE_DARK;
  ctx.lineWidth = 4;
  for (const x of [22, 112, 200]) {
    ctx.beginPath();
    ctx.moveTo(x, TRUCK_BED.panelTop);
    ctx.lineTo(x, 8);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(22, 8);
  ctx.lineTo(200, 8);
  ctx.stroke();

  drawCab(ctx);
}

function drawCab(ctx: Ctx): void {
  ctx.fillStyle = OLIVE;
  ctx.beginPath();
  ctx.moveTo(212, 88);
  ctx.lineTo(212, 20);
  ctx.lineTo(250, 20);
  ctx.lineTo(268, 48);
  ctx.lineTo(296, 52);
  ctx.lineTo(298, 88);
  ctx.closePath();
  ctx.fill();

  // Windshield and door.
  ctx.fillStyle = '#a9cbd6';
  ctx.beginPath();
  ctx.moveTo(232, 26);
  ctx.lineTo(248, 26);
  ctx.lineTo(262, 48);
  ctx.lineTo(232, 48);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OLIVE_DARK;
  ctx.lineWidth = 2;
  ctx.strokeRect(218, 24, 40, 56);

  // Grille, headlight, bumper.
  ctx.fillStyle = OLIVE_DARK;
  ctx.fillRect(288, 56, 8, 26);
  ctx.fillStyle = '#ffe38a';
  ctx.fillRect(290, 58, 6, 7);
  ctx.fillStyle = STEEL;
  ctx.fillRect(282, 84, 18, 6);
}

function drawWheel(ctx: Ctx): void {
  ctx.fillStyle = '#151515';
  ctx.beginPath();
  ctx.arc(20, 20, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4b4f45';
  ctx.beginPath();
  ctx.arc(20, 20, 9, 0, Math.PI * 2);
  ctx.fill();
  // Spokes make the rotation readable.
  ctx.strokeStyle = '#1f211c';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(20, 20);
    ctx.lineTo(20 + Math.cos(a) * 9, 20 + Math.sin(a) * 9);
    ctx.stroke();
  }
}

function drawRocket(ctx: Ctx): void {
  ctx.fillStyle = '#6b6f66';
  ctx.fillRect(6, 3, 22, 6);
  ctx.fillStyle = '#b8402e';
  ctx.beginPath();
  ctx.moveTo(28, 2);
  ctx.lineTo(36, 6);
  ctx.lineTo(28, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3d403a';
  ctx.fillRect(2, 0, 6, 3);
  ctx.fillRect(2, 9, 6, 3);
}

function drawPuff(ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
}

export function createIntroTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, INTRO_TEX.truck, TRUCK_SIZE.width, TRUCK_SIZE.height, drawTruck);
  makeCanvas(scene, INTRO_TEX.wheel, 40, 40, drawWheel);
  makeCanvas(scene, INTRO_TEX.rocket, 38, 12, drawRocket);
  makeCanvas(scene, INTRO_TEX.puff, 32, 32, drawPuff);
}
