import { BOSS_SHEET, bossFrame, frameOf, SHEETS } from '@/content/characters';
import { BOSS_NAME, CAPTIVE_TINTS, CAST, TEAM_NAME, type StoryLine } from '@/content/story';
import type { DialogueBox, Speaker } from '@/ui/DialogueBox';

/** The captive held in the final cage (the fourth one). */
export const LAST_CAPTIVE = 3;

export const L4_SPEAKERS: Record<StoryLine['speaker'], Speaker> = {
  hero: { name: CAST.hero, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
  // Hamidur, as he looks in the intro (the unarmed sheet).
  fallen: {
    name: CAST.fallen,
    sheet: SHEETS.friendGreen,
    frame: frameOf('idle'),
    color: '#ffd166',
  },
  enemy: {
    name: BOSS_NAME,
    sheet: BOSS_SHEET,
    frame: bossFrame('idle'),
    color: '#ff6b5a',
    crop: { x: 66, y: 18, w: 50, h: 47 },
  },
  // Neel wears the main hero art in his squad tint, like every captive.
  captive: {
    name: CAST.captives[LAST_CAPTIVE],
    sheet: SHEETS.heroUnarmed,
    frame: frameOf('idle'),
    color: '#8fd3ff',
    tint: CAPTIVE_TINTS[LAST_CAPTIVE],
  },
  squad: { name: TEAM_NAME, sheet: SHEETS.hero, frame: frameOf('shoot'), color: '#ffe08a' },
};

/** Play a list of story lines through a dialogue box. */
export async function playLines(box: DialogueBox, lines: readonly StoryLine[]): Promise<void> {
  for (const line of lines) await box.say(L4_SPEAKERS[line.speaker], line.text);
}
