import { frameOf, SHEETS } from '@/content/characters';
import { BOSS_NAME, CAPTIVE_TINTS, CAST, type StoryLine } from '@/content/story';
import type { DialogueBox, Speaker } from '@/ui/DialogueBox';

/** The captive held in the final cage (the fourth one). */
export const LAST_CAPTIVE = 3;

export const BOSS_TINT = 0xffc2b8;

export const L4_SPEAKERS: Record<StoryLine['speaker'], Speaker> = {
  hero: { name: CAST.hero, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
  fallen: {
    name: CAST.fallen,
    sheet: SHEETS.hero,
    frame: frameOf('idle'),
    color: '#ffd166',
    tint: 0xffe2b8,
  },
  enemy: {
    name: BOSS_NAME,
    sheet: SHEETS.enemy,
    frame: frameOf('shoot'),
    color: '#ff6b5a',
    tint: BOSS_TINT,
  },
  captive: {
    name: CAST.captives[LAST_CAPTIVE],
    sheet: SHEETS.hero,
    frame: frameOf('idle'),
    color: '#8fd3ff',
    tint: CAPTIVE_TINTS[LAST_CAPTIVE],
  },
  squad: { name: 'Team Falcon', sheet: SHEETS.hero, frame: frameOf('shoot'), color: '#ffe08a' },
};

/** Play a list of story lines through a dialogue box. */
export async function playLines(box: DialogueBox, lines: readonly StoryLine[]): Promise<void> {
  for (const line of lines) await box.say(L4_SPEAKERS[line.speaker], line.text);
}
