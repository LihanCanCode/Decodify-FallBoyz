import { CAST, FINAL_CODE, type StoryLine } from '@/content/story';
import { encode } from './cipher';

/**
 * Level "Labib": every name, line and clue for this level lives here, so the
 * story can be retuned without touching any gameplay code.
 *
 * Where we are in the story: the prologue ambush took four captives, one
 * rescued per level (Level 1 Labib, Level 2 Jehad, Level 3 Multazam, Level 4
 * Neel). Jehad, freed at the end of Level 2, starts this level with Lihan.
 * Lihan shoots down a Kukichin Bahini gunship, recovers four torn intel pages that
 * explain the cipher on the vault, and frees Multazam from it. The vault code is
 * the same FINAL_CODE that Level 4's lock asks for.
 */

/** The friend rescued in the previous level (Level 2). */
export const HELPER_NAME = CAST.captives[1];
/** The captive held in this level's vault. */
export const RESCUED_HERE = CAST.captives[2];
/** Still held after this level (freed in Level 4). */
export const LAST_CAPTIVE = CAST.captives[3];

/** The vault password. The player has to decode it from CIPHER_TEXT. */
export const ANSWER = FINAL_CODE;
/** Caesar wheel shift Kukichin Bahini uses. */
export const CIPHER_SHIFT = 3;
/** What is painted on the vault door and shown on the terminal: GHFRGLIB. */
export const CIPHER_TEXT = encode(ANSWER, CIPHER_SHIFT);

export type LabibSpeaker = StoryLine['speaker'] | 'helper';

export interface LabibLine {
  speaker: LabibSpeaker;
  text: string;
}

export const LINES = {
  opening: [
    {
      speaker: 'helper',
      text: `${CAST.hero}... I thought I'd never see daylight again. Thank you, brother.`,
    },
    {
      speaker: 'hero',
      text: `I made ${CAST.fallen} a promise. ${RESCUED_HERE} and ${LAST_CAPTIVE} are next.`,
    },
    {
      speaker: 'helper',
      text: `I heard the guards talking. ${RESCUED_HERE} is locked in a ${CAST.enemyFaction} cipher vault at Thanchi, beyond their helicopter landing zone.`,
    },
    {
      speaker: 'helper',
      text: 'Their codebook was torn into four INTEL pages and stashed around these hills. Find all four and we can crack the lock.',
    },
    {
      speaker: 'hero',
      text: "Then I'll find them before the sun goes down. You're still weak from the cage: stay here, out of sight.",
    },
    { speaker: 'helper', text: "Copy. I'll hold this spot and keep the radio on." },
  ] as LabibLine[],

  gunshipArrives: [
    {
      speaker: 'helper',
      text: `${CAST.hero}, rotor noise on the radio! That clearing is their landing zone... it's a GUNSHIP!`,
    },
    { speaker: 'hero', text: `I see it. Stay down, ${HELPER_NAME}. I'll bring it down.` },
  ] as LabibLine[],

  gunshipDown: [
    {
      speaker: 'helper',
      text: "I heard that from here! It's going down! That's for the truck, you snakes!",
    },
    {
      speaker: 'hero',
      text: 'Something flew out of the wreck... the pilot was carrying a codebook page!',
    },
    {
      speaker: 'helper',
      text: 'Grab it! Light is fading, and more will come once they miss that bird.',
    },
  ] as LabibLine[],

  vaultOpen: [
    { speaker: 'helper', text: `${ANSWER}... it worked! The vault is open!` },
    { speaker: 'captive', text: `${CAST.hero}! I heard the gunfire... I knew it was you.` },
    {
      speaker: 'hero',
      text: `Let's go, ${RESCUED_HERE}. ${HELPER_NAME} is waiting. Remember that code, ${ANSWER}: ${LAST_CAPTIVE} is still out there.`,
    },
  ] as LabibLine[],
} as const;

/** Short shouts in a speech bubble over the helper's head. */
export const SHOUTS = {
  cover: 'Use the sandbags, aim with your mouse!',
  smoking: "It's smoking! Keep firing!",
  medkit: 'Their supply tent has a medkit! Grab it!',
  intelFound: [
    'Good, keep it safe!',
    'Another page!',
    "That's the key we needed!",
    'Last one! To the terminal!',
  ],
  needIntel: (missing: number) =>
    `We still need ${missing} more intel page${missing === 1 ? '' : 's'}. Search high and low!`,
  terminal: 'That terminal opens the vault. Press E!',
  wrongCode: 'Not that... slide each letter BACK three.',
  catchUp: 'Wait for me!',
} as const;

/** Toast tips for the hero, shown at the bottom of the screen. */
export const TIPS = {
  start: `Find the 4 INTEL pages hidden in the hills. ${HELPER_NAME} stays here on the radio.`,
  fight:
    'Mouse aiming is on for this fight: aim with the mouse, click to shoot. Duck behind the sandbags when the "!" flashes.',
  terminalLocked: 'The cipher terminal needs all 4 INTEL pages.',
} as const;

/**
 * The four intel pages, in order. Together they teach a Caesar shift of
 * three, including the wrap-around that the last letter (B -> Y) needs.
 */
export const INTEL_PAGES: string[] = [
  `${CAST.enemyFaction} locks its doors with a Caesar wheel: every letter of the password is slid along the alphabet.`,
  `Wheel key is ${CIPHER_SHIFT}. To ENCODE, slide each letter FORWARD ${CIPHER_SHIFT} (A becomes D, B becomes E).`,
  `To DECODE, slide each letter BACK ${CIPHER_SHIFT}. Test word: ${encode('THANCHI', CIPHER_SHIFT)} decodes to THANCHI.`,
  'The wheel wraps around: going back from A lands on Z. (Back three from A is X.)',
];
