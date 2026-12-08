/**
 * Story names and lines in one place, so the cast can be renamed without
 * touching any scene code.
 */

export const CAST = {
  hero: 'Arif',
  fallen: 'Rafi',
  /** Captured in the ambush; one is rescued per level. */
  captives: ['Tanvir', 'Rahim', 'Sakib', 'Nabil'],
  enemyFaction: 'Black Cobra',
} as const;

export interface StoryLine {
  speaker: 'hero' | 'fallen' | 'enemy';
  text: string;
}

export const INTRO = {
  caption: 'Somewhere in the hill tracts  ·  04:00 hrs',
  warning: 'RPG! GET DOWN!',
  enemyOrder: [
    { speaker: 'enemy', text: 'Take the living ones. Leave the dead.' },
  ] as StoryLine[],
  farewell: [
    { speaker: 'fallen', text: `${CAST.hero}... you're alive...` },
    {
      speaker: 'fallen',
      text: `They took them... ${CAST.captives.join(', ')}... all four.`,
    },
    { speaker: 'fallen', text: 'Find them, brother. Bring them home...' },
    { speaker: 'fallen', text: 'Promise me...' },
    { speaker: 'hero', text: `I promise, ${CAST.fallen}. I'll bring every one of them back.` },
  ] as StoryLine[],
  titleCard: 'OPERATION: HOMECOMING',
} as const;
