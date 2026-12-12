/**
 * Story names and lines in one place, so the cast can be renamed without
 * touching any scene code.
 */

export const CAST = {
  hero: 'Lihan',
  fallen: 'Jessan',
  /** Captured in the ambush; one is rescued per level. */
  captives: ['Labib', 'Jehad', 'Multazam', 'Neel'],
  enemyFaction: 'Kukichin Bahini',
} as const;

/** The squad's name: on the truck in the intro and in every squad line. */
export const TEAM_NAME = 'Team FallBoyz';

export interface StoryLine {
  speaker: 'hero' | 'fallen' | 'enemy' | 'captive' | 'squad';
  text: string;
}

export const INTRO = {
  caption: 'Bandarban hill tracts  ·  04:00 hrs',
  warning: 'RPG! GET DOWN!',
  enemyOrder: [{ speaker: 'enemy', text: 'Take the living ones. Leave the dead.' }] as StoryLine[],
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

/* ------------------------------------------------------------ level 4 */

/** The final boss. Change the name here and every scene follows. */
export const BOSS_NAME = 'Kukichin Commandar';

/** Same tints the captives wear in the intro, in CAST.captives order. */
export const CAPTIVE_TINTS = [0xffe6cc, 0xd9e8ff, 0xe3ffd6, 0xffd9e2] as const;

/** A captive's tint by name, so he looks the same in every level. */
export function captiveTint(name: string): number | undefined {
  const index = (CAST.captives as readonly string[]).indexOf(name);
  return index >= 0 ? CAPTIVE_TINTS[index] : undefined;
}

/** The word decoded from the helicopter map in Level 3. */
export const FINAL_CODE = 'DECODIFY';

export const LEVEL4 = {
  bossIntro: [
    { speaker: 'enemy', text: `So the lone survivor crawls into my camp.` },
    { speaker: 'enemy', text: `I am the ${BOSS_NAME}. This jungle answers to me.` },
    { speaker: 'hero', text: `I'm here for my brother. Step aside or go down.` },
    { speaker: 'enemy', text: 'Then come and take him!' },
  ] as StoryLine[],
  bossDown: [
    { speaker: 'captive', text: `${CAST.hero}! The cage is wired to a bomb!` },
    { speaker: 'captive', text: 'The lock wants a code word. Hurry!' },
    { speaker: 'hero', text: 'The map from the helicopter... I know the word.' },
  ] as StoryLine[],
  freed: [
    { speaker: 'captive', text: `You came back for me... ${CAST.fallen} would be proud.` },
    { speaker: 'hero', text: `Every one of you is going home. That was the promise.` },
    { speaker: 'hero', text: 'Can you still fight?' },
    { speaker: 'captive', text: 'They took my rifle. Give me something to throw.' },
  ] as StoryLine[],
  reunion: [{ speaker: 'squad', text: `${TEAM_NAME}, all present!` }] as StoryLine[],
  revival: [
    { speaker: 'enemy', text: 'You think a few bullets can end me?!' },
    { speaker: 'enemy', text: 'I will bury ALL of you in this jungle!' },
    { speaker: 'hero', text: `${TEAM_NAME}... together. OPEN FIRE!` },
  ] as StoryLine[],
  aftermath: [
    { speaker: 'hero', text: "It's over." },
    { speaker: 'captive', text: `${CAST.hero}... the storm's passing. Dawn is close.` },
    { speaker: 'hero', text: `Then let's go and see ${CAST.fallen}.` },
  ] as StoryLine[],
  ending: [
    { speaker: 'hero', text: `${CAST.fallen}... we kept the promise.` },
    { speaker: 'hero', text: 'All four of them. Every one is going home.' },
    { speaker: 'captive', text: `Six went into that jungle. Five walk out. ${CAST.fallen} walks with us.` },
    { speaker: 'hero', text: "Rest now, brother. Let's go home." },
  ] as StoryLine[],
} as const;
