import { frameOf, SHEETS } from '@/content/characters';
import { CAPTIVE_TINTS, CAST } from '@/content/story';
import type { Speaker } from '@/ui/DialogueBox';

/**
 * Level 2 story beats. Names come from `src/content/story.ts`, so renaming
 * the cast there renames it here too.
 *
 * Labib was freed in Level 1 and brought the intel that leads here; Jehad
 * is held in a cage behind the Kalnaag Bahini outpost.
 */
export const ALLY = CAST.captives[0];
export const CAPTIVE = CAST.captives[1];

/** Tints that tell the squad apart on the shared hero sheet. */
export const TINT = {
  ally: CAPTIVE_TINTS[0],
  captive: CAPTIVE_TINTS[1],
} as const;

export const SPEAKERS = {
  hero: { name: CAST.hero, sheet: SHEETS.heroUnarmed, frame: frameOf('idle'), color: '#9be07a' },
  ally: {
    name: ALLY,
    sheet: SHEETS.heroUnarmed,
    frame: frameOf('idle', 1),
    color: '#ffd9a0',
    tint: TINT.ally,
  },
  captive: {
    name: CAPTIVE,
    sheet: SHEETS.heroUnarmed,
    frame: frameOf('idle', 2),
    color: '#9fd0ff',
    tint: TINT.captive,
  },
} satisfies Record<string, Speaker>;

export interface Line {
  who: keyof typeof SPEAKERS;
  text: string;
}

export const LEVEL2 = {
  caption: `${CAST.enemyFaction} outpost  ·  Ruma  ·  14:40 hrs`,
  title: 'SIEGE OF RUMA',
  subtitle: `SILENCE THE GUN  ·  FREE ${CAPTIVE.toUpperCase()}`,
  /** Short tactical briefing at the battery. The "where and how" talk happens on the walk. */
  briefing: [
    {
      who: 'ally',
      text: `The old gun still works. That's their outpost across the ridge, and ${CAPTIVE}'s cage is right behind it.`,
    },
    { who: 'hero', text: 'Aim for the middle of the bunker. Keep the shells off the cage.' },
    {
      who: 'ally',
      text: 'Pull back on the cannon to aim. Green means a hit. When their barrel glows red, brace!',
    },
  ] as Line[],
  rescue: [
    { who: 'captive', text: `${CAST.hero}! ${ALLY}! I knew you'd come for me.` },
    { who: 'hero', text: `Can you still fight, ${CAPTIVE}?` },
    {
      who: 'captive',
      text: `Give me my launcher back. And listen: their helicopter patrols the Sangu river at Thanchi at dawn.`,
    },
  ] as Line[],
  reward: {
    heading: `${CAPTIVE.toUpperCase()} RESCUED`,
    weapon: `${CAPTIVE}'s RPG launcher`,
    intel: `A ${CAST.enemyFaction} helicopter patrols the Sangu river at Thanchi at dawn`,
  },
  victory: 'OUTPOST DESTROYED',
  defeat: 'YOUR BATTERY HAS FALLEN',
} as const;

/** Lines spoken during the afternoon walk through the forest, before the siege. */
export interface Talk {
  /** World x where the conversation starts. */
  atX: number;
  lines: Line[];
}

export const LEVEL2_WALK = {
  caption: 'Forest trail to Ruma  ·  13:10 hrs',
  title: 'LEVEL 2',
  subtitle: 'THE ROAD TO RUMA',
  objective: `Reach Ruma with ${ALLY}`,
  controls: 'A / D  or  ← →  walk      ESC  skip to the siege',
  touchControls: 'Hold  ▶  to walk',
  talks: [
    {
      atX: 360,
      lines: [
        {
          who: 'hero',
          text: `${ALLY}, back at their camp you said they moved ${CAPTIVE}. Where to?`,
        },
        {
          who: 'ally',
          text: `I heard the guards talking. A ${CAST.enemyFaction} outpost at Ruma, past this forest.`,
        },
        { who: 'hero', text: 'Is he hurt?' },
        {
          who: 'ally',
          text: "They're keeping him alive in a cage behind the bunker. He knows our radio codes. That's why.",
        },
      ],
    },
    {
      atX: 820,
      lines: [
        {
          who: 'ally',
          text: `That Ruma outpost is a fortress, ${CAST.hero}. A mortar, lookouts, armed guards. We would never get close on foot.`,
        },
        {
          who: 'hero',
          text: "Then we don't get close. Our old battery is dug in on the near hill. If the gun is still there...",
        },
        {
          who: 'ally',
          text: 'We shell them from across the ridge. But the cage is right behind the bunker!',
        },
        {
          who: 'hero',
          text: `So we hit the middle of the bunker, never the cage. Their gun goes quiet, we walk in and get him. Hang on, ${CAPTIVE}.`,
        },
      ],
    },
  ] as Talk[],
} as const;
