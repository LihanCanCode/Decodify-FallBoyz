import { describe, expect, it } from 'vitest';
import { FACES, faceFor, SQUAD_CARD } from '@/content/faces';
import { BOSS_NAME, CAST, TEAM_NAME } from '@/content/story';
import { FACE_CARD_SIZE, paintFaceCard, shade } from '@/ui/faceCards';

/** Records every rectangle the painter fills, so no real canvas is needed. */
function fakeContext() {
  const rects: string[] = [];
  let style = '';
  const ctx = {
    globalAlpha: 1,
    set fillStyle(value: string) {
      style = value;
    },
    fillRect: (x: number, y: number, w: number, h: number) =>
      rects.push(`${style}@${x},${y},${w},${h}`),
    save: () => undefined,
    restore: () => undefined,
    translate: () => undefined,
    scale: () => undefined,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rects };
}

describe('face cards', () => {
  it('gives the hero, the fallen friend and every captive a face of their own', () => {
    const people = [CAST.hero, CAST.fallen, ...CAST.captives];
    const faces = people.map(faceFor);
    expect(faces.every(Boolean)).toBe(true);
    expect(new Set(faces).size).toBe(people.length);
  });

  it('has cards for the enemies who speak and for the squad as a whole', () => {
    expect(faceFor(BOSS_NAME)).toBe('commander');
    expect(faceFor(`${CAST.enemyFaction} Officer`)).toBe('officer');
    expect(faceFor(`${CAST.enemyFaction} Sergeant`)).toBe('sergeant');
    expect(faceFor(TEAM_NAME)).toBe(SQUAD_CARD);
  });

  it('falls back to the sprite for a speaker without a card', () => {
    expect(faceFor('Somebody Else')).toBeUndefined();
  });

  it('fills the whole card with the backdrop first', () => {
    const { ctx, rects } = fakeContext();
    paintFaceCard(ctx, 'hero');
    expect(rects[0]).toBe(`${FACES.hero.backdrop}@0,0,${FACE_CARD_SIZE},${FACE_CARD_SIZE}`);
  });

  it('paints every face differently', () => {
    const paintings = Object.keys(FACES).map((id) => {
      const { ctx, rects } = fakeContext();
      paintFaceCard(ctx, id as keyof typeof FACES);
      return rects.join('|');
    });
    expect(new Set(paintings).size).toBe(paintings.length);
  });

  it('shades colours lighter and darker', () => {
    expect(shade('#808080', 0)).toBe('#808080');
    expect(shade('#808080', -1)).toBe('#000000');
    expect(shade('#808080', 1)).toBe('#ffffff');
  });
});
