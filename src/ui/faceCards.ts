import type Phaser from 'phaser';
import { FACES, SQUAD_CARD, SQUAD_LINEUP, type FaceCardId, type FaceSpec } from '@/content/faces';

/**
 * Paints the dialogue face cards: chunky pixel-art busts on a 50×50 grid,
 * two screen pixels per grid cell, so a card is 100×100 like the portrait slot.
 */

export const FACE_CARD_SIZE = 100;
const GRID = 50;
const CELL = FACE_CARD_SIZE / GRID;

const EYE_WHITE = '#e9e4da';
const PUPIL = '#1a1410';
const LIP = '#6b3a2e';
const BLOOD = '#8e1b17';
const FLAG_GREEN = '#006a4e';
const FLAG_RED = '#f42a41';

type Ctx = CanvasRenderingContext2D;
type Cell = (x: number, y: number, w: number, h: number, color: string) => void;

/** Lighten (amount > 0) or darken (amount < 0) a #rrggbb colour. */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => {
    const c = (n >> shift) & 0xff;
    const out = amount >= 0 ? c + (255 - c) * amount : c * (1 + amount);
    return Math.round(Math.min(255, Math.max(0, out)));
  };
  const rgb = (channel(16) << 16) | (channel(8) << 8) | channel(0);
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

function cellPainter(ctx: Ctx): Cell {
  return (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * CELL, y * CELL, w * CELL, h * CELL);
  };
}

/** Texture key of a face card. */
export function faceTextureKey(id: FaceCardId): string {
  return `face-${id}`;
}

/** Make the card's texture the first time it is needed; false if it cannot be made. */
export function ensureFaceCard(scene: Phaser.Scene, id: FaceCardId): boolean {
  const key = faceTextureKey(id);
  if (scene.textures.exists(key)) return true;
  const texture = scene.textures.createCanvas(key, FACE_CARD_SIZE, FACE_CARD_SIZE);
  if (!texture) return false;
  paintFaceCard(texture.getContext(), id);
  texture.refresh();
  return true;
}

export function paintFaceCard(ctx: Ctx, id: FaceCardId): void {
  if (id === SQUAD_CARD) paintSquad(ctx);
  else paintFace(ctx, FACES[id]);
}

/** One person, backdrop included. */
export function paintFace(ctx: Ctx, face: FaceSpec, withBackdrop = true): void {
  const r = cellPainter(ctx);
  if (withBackdrop) paintBackdrop(r, face.backdrop);
  paintShoulders(r, face);
  paintHead(r, face);
  if (face.headgear === 'balaclava') paintBalaclava(r, face);
  paintHair(r, face);
  paintEyes(r, face);
  if (face.headgear !== 'balaclava') {
    paintNoseAndMouth(r, face);
    paintFacialHair(ctx, r, face);
  }
  paintHeadgear(r, face);
  for (const extra of face.extras) paintExtra(ctx, r, face, extra);
}

/** The squad together: two behind, three in front with the hero in the middle. */
function paintSquad(ctx: Ctx): void {
  const r = cellPainter(ctx);
  paintBackdrop(r, '#22351f');
  const place = (id: keyof typeof FACES, x: number, y: number, scale: number): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    paintFace(ctx, FACES[id], false);
    ctx.restore();
  };
  SQUAD_LINEUP.back.forEach((id, i) => place(id, 6 + i * 38, 0, 0.5));
  SQUAD_LINEUP.front.forEach((id, i) => place(id, -12 + i * 34, 40, 0.6));
}

function paintBackdrop(r: Cell, color: string): void {
  r(0, 0, GRID, GRID, color);
  // A soft lit patch behind the head, stepped so it stays pixel-art.
  r(8, 6, 34, 34, shade(color, 0.08));
  r(12, 3, 26, 40, shade(color, 0.08));
  r(14, 10, 22, 26, shade(color, 0.14));
  r(0, 44, GRID, 6, shade(color, -0.25));
}

function paintShoulders(r: Cell, face: FaceSpec): void {
  const dark = shade(face.uniform, -0.3);
  const light = shade(face.uniform, 0.18);
  // Neck in shadow under the jaw.
  r(20, 34, 10, 8, shade(face.skin, -0.25));
  r(10, 40, 30, 4, face.uniform);
  r(5, 43, 40, 7, face.uniform);
  // Camo blotches.
  r(8, 45, 5, 2, dark);
  r(33, 46, 6, 2, dark);
  r(17, 47, 4, 3, dark);
  r(27, 43, 3, 2, dark);
  // Collar flaps.
  r(16, 40, 6, 3, light);
  r(28, 40, 6, 3, light);
  r(21, 41, 8, 2, shade(face.skin, -0.3));
}

function paintHead(r: Cell, face: FaceSpec): void {
  const skin = face.skin;
  const dark = shade(skin, -0.2);
  r(13, 21, 2, 6, skin);
  r(35, 21, 2, 6, dark);
  r(14, 23, 1, 2, shade(skin, -0.35));
  r(16, 11, 18, 2, skin);
  r(15, 13, 20, 19, skin);
  r(16, 32, 18, 3, skin);
  r(18, 35, 14, 2, skin);
  r(32, 13, 3, 19, dark);
  r(31, 32, 3, 3, dark);
  r(30, 35, 2, 2, dark);
  r(17, 14, 4, 2, shade(skin, 0.15));
}

function paintBalaclava(r: Cell, face: FaceSpec): void {
  const gear = face.gear;
  const dark = shade(gear, -0.3);
  r(14, 9, 22, 4, gear);
  r(13, 13, 24, 22, gear);
  r(15, 35, 20, 3, gear);
  r(20, 38, 10, 4, gear);
  r(33, 13, 4, 22, dark);
  // Eye slit.
  r(17, 20, 16, 6, face.skin);
  r(17, 20, 16, 1, shade(face.skin, -0.3));
}

function paintHair(r: Cell, face: FaceSpec): void {
  const c = face.hair;
  if (face.hairStyle === 'none' || face.headgear === 'balaclava') return;
  if (face.hairStyle === 'parted') {
    r(15, 9, 20, 5, c);
    r(14, 11, 2, 9, c);
    r(34, 11, 2, 9, c);
    r(16, 14, 9, 2, c);
    r(21, 9, 1, 3, shade(c, 0.25));
    return;
  }
  r(15, 10, 20, 4, c);
  r(14, 12, 2, 8, c);
  r(34, 12, 2, 8, c);
  r(16, 14, 3, 1, c);
  r(31, 14, 3, 1, c);
  if (face.hairStyle === 'long') {
    r(12, 13, 3, 17, c);
    r(35, 13, 3, 17, c);
  }
}

function paintEyes(r: Cell, face: FaceSpec): void {
  const lid = shade(face.skin, -0.3);
  r(18, 22, 5, 2, EYE_WHITE);
  r(27, 22, 5, 2, EYE_WHITE);
  r(20, 22, 2, 2, PUPIL);
  r(29, 22, 2, 2, PUPIL);
  r(18, 21, 5, 1, lid);
  r(27, 21, 5, 1, lid);
  if (face.mood === 'weak') {
    // Heavy lids: the eyes are half shut.
    r(18, 22, 5, 1, lid);
    r(27, 22, 5, 1, lid);
  }
  const brow = face.headgear === 'balaclava' ? shade(face.gear, -0.4) : face.hair;
  const brows: Record<FaceSpec['mood'], [number, number, number, number][]> = {
    steady: [
      [18, 19, 5, 1],
      [27, 19, 5, 1],
    ],
    fierce: [
      [18, 19, 3, 1],
      [21, 20, 2, 1],
      [27, 20, 2, 1],
      [29, 19, 3, 1],
    ],
    warm: [
      [18, 18, 5, 1],
      [27, 18, 5, 1],
    ],
    weak: [
      [18, 20, 2, 1],
      [20, 19, 3, 1],
      [27, 19, 3, 1],
      [30, 20, 2, 1],
    ],
  };
  for (const [x, y, w, h] of brows[face.mood]) r(x, y, w, h, brow);
}

function paintNoseAndMouth(r: Cell, face: FaceSpec): void {
  const dark = shade(face.skin, -0.3);
  r(25, 24, 1, 5, dark);
  r(23, 28, 4, 1, dark);
  if (face.mood === 'warm') {
    r(21, 31, 8, 1, LIP);
    r(22, 31, 6, 1, '#efe6d6');
    r(20, 30, 1, 1, LIP);
    r(29, 30, 1, 1, LIP);
  } else if (face.mood === 'weak') {
    r(23, 31, 4, 2, LIP);
  } else {
    r(21, 31, 8, 1, LIP);
    if (face.mood === 'fierce') {
      r(20, 32, 1, 1, LIP);
      r(29, 32, 1, 1, LIP);
    }
  }
}

function paintFacialHair(ctx: Ctx, r: Cell, face: FaceSpec): void {
  const c = face.hair;
  if (face.facialHair === 'stubble') {
    ctx.save();
    ctx.globalAlpha = 0.45;
    for (let y = 29; y <= 36; y += 1) {
      for (let x = 16 + (y % 2); x <= 33; x += 2) {
        if (y >= 30 && y <= 32 && x >= 20 && x <= 29) continue;
        r(x, y, 1, 1, c);
      }
    }
    ctx.restore();
  } else if (face.facialHair === 'mustache') {
    r(20, 29, 10, 2, c);
    r(19, 30, 2, 1, c);
    r(29, 30, 2, 1, c);
  } else if (face.facialHair === 'beard') {
    r(15, 26, 3, 8, c);
    r(32, 26, 3, 8, c);
    r(16, 32, 18, 4, c);
    r(18, 35, 14, 3, c);
    r(20, 38, 10, 1, c);
    r(20, 29, 10, 2, c);
    r(21, 31, 8, 1, LIP);
    r(17, 33, 2, 1, shade(c, 0.2));
  }
}

function paintHeadgear(r: Cell, face: FaceSpec): void {
  const g = face.gear;
  const dark = shade(g, -0.3);
  const light = shade(g, 0.2);
  switch (face.headgear) {
    case 'helmet':
      r(15, 4, 20, 2, g);
      r(13, 6, 24, 8, g);
      r(12, 13, 26, 3, dark);
      r(16, 5, 8, 2, light);
      for (const [x, y] of [
        [18, 9],
        [24, 7],
        [29, 10],
        [33, 8],
        [21, 12],
      ] as const)
        r(x, y, 1, 1, dark);
      r(14, 16, 1, 15, dark);
      r(35, 16, 1, 15, dark);
      r(18, 36, 14, 1, dark);
      return;
    case 'beret':
      r(14, 8, 22, 4, g);
      r(26, 6, 12, 4, g);
      r(29, 5, 7, 1, g);
      r(14, 11, 22, 2, dark);
      r(18, 8, 3, 3, '#d8b55a');
      r(27, 6, 6, 1, light);
      return;
    case 'cap':
      r(15, 6, 20, 7, g);
      r(14, 12, 22, 2, dark);
      r(17, 7, 6, 1, light);
      return;
    case 'bandana':
      r(14, 13, 22, 3, g);
      r(16, 13, 6, 1, light);
      r(36, 13, 3, 2, g);
      r(37, 15, 3, 4, dark);
      r(36, 19, 2, 2, g);
      return;
    case 'boonie':
      r(16, 5, 18, 8, g);
      r(9, 12, 32, 3, g);
      r(8, 14, 3, 2, dark);
      r(39, 14, 3, 2, dark);
      r(16, 11, 18, 1, dark);
      r(18, 6, 5, 1, light);
      return;
    case 'headwrap':
      r(14, 8, 22, 7, g);
      r(15, 7, 20, 1, g);
      r(16, 10, 18, 1, dark);
      r(15, 13, 20, 1, dark);
      r(11, 12, 3, 9, dark);
      r(18, 8, 6, 1, light);
      return;
    case 'commander':
      r(10, 4, 30, 3, g);
      r(12, 7, 26, 5, g);
      r(13, 11, 24, 3, '#7a1a1a');
      r(14, 14, 22, 2, '#0e0e0e');
      r(15, 14, 8, 1, '#3a3a3a');
      r(23, 6, 4, 4, '#d4af37');
      r(24, 7, 2, 2, '#b3201c');
      return;
    default:
      return;
  }
}

function paintExtra(ctx: Ctx, r: Cell, face: FaceSpec, extra: FaceSpec['extras'][number]): void {
  switch (extra) {
    case 'glasses': {
      const frame = '#1d1d1d';
      for (const x of [17, 26]) {
        r(x, 21, 7, 1, frame);
        r(x, 24, 7, 1, frame);
        r(x, 21, 1, 4, frame);
        r(x + 6, 21, 1, 4, frame);
      }
      r(24, 22, 2, 1, frame);
      r(15, 22, 2, 1, frame);
      r(33, 22, 2, 1, frame);
      ctx.save();
      ctx.globalAlpha = 0.3;
      r(18, 22, 5, 2, '#9fd3ff');
      r(27, 22, 5, 2, '#9fd3ff');
      ctx.restore();
      return;
    }
    case 'headset':
      r(14, 8, 22, 2, face.gear);
      r(13, 10, 2, 9, face.gear);
      r(35, 10, 2, 9, face.gear);
      r(11, 19, 4, 8, shade(face.gear, -0.2));
      r(35, 19, 4, 8, shade(face.gear, -0.2));
      r(13, 27, 1, 4, face.gear);
      r(14, 31, 6, 1, face.gear);
      r(20, 30, 2, 2, '#c0392b');
      return;
    case 'scar':
      for (const [x, y] of [
        [19, 25],
        [20, 26],
        [20, 27],
        [21, 28],
        [21, 29],
      ] as const) {
        r(x, y, 1, 1, '#d79b90');
      }
      return;
    case 'eyepatch':
      r(26, 21, 7, 4, '#0b0b0b');
      for (let i = 0; i < 9; i += 1) r(33 - i, 16 + Math.floor(i / 2), 1, 1, '#0b0b0b');
      r(33, 21, 3, 1, '#0b0b0b');
      return;
    case 'bandage':
      r(15, 15, 20, 3, '#e8e2d4');
      r(16, 17, 18, 1, '#c9c2b2');
      r(19, 15, 3, 2, '#a8231f');
      return;
    case 'blood':
      r(31, 17, 2, 4, BLOOD);
      r(32, 21, 1, 5, BLOOD);
      r(28, 32, 1, 3, BLOOD);
      return;
    case 'dirt':
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (const [x, y] of [
        [18, 27],
        [30, 29],
        [22, 34],
        [33, 25],
        [16, 30],
        [26, 15],
      ] as const) {
        r(x, y, 1, 1, '#3b2a1a');
      }
      ctx.restore();
      return;
    case 'flagPatch':
      r(7, 44, 7, 4, FLAG_GREEN);
      r(9, 45, 2, 2, FLAG_RED);
      return;
    default:
      return;
  }
}
