import { BOSS_NAME, CAST, TEAM_NAME } from '@/content/story';

/**
 * Face cards: the painted portrait each speaker shows in the dialogue box.
 * The faces belong to roles, not names (the hero, the first captive, ...), so
 * renaming the cast in `story.ts` keeps every face on the right person.
 */

export type Headgear =
  | 'none'
  | 'helmet'
  | 'beret'
  | 'cap'
  | 'bandana'
  | 'boonie'
  | 'balaclava'
  | 'headwrap'
  | 'commander';
export type HairStyle = 'none' | 'crop' | 'parted' | 'long';
export type FacialHair = 'none' | 'stubble' | 'beard' | 'mustache';
export type Mood = 'steady' | 'fierce' | 'warm' | 'weak';
export type FaceExtra =
  'glasses' | 'headset' | 'scar' | 'eyepatch' | 'bandage' | 'blood' | 'dirt' | 'flagPatch';

export interface FaceSpec {
  skin: string;
  hair: string;
  /** Shirt and collar. */
  uniform: string;
  /** Headgear colour (helmet, beret, wrap...). */
  gear: string;
  /** Card background. */
  backdrop: string;
  headgear: Headgear;
  hairStyle: HairStyle;
  facialHair: FacialHair;
  mood: Mood;
  extras: readonly FaceExtra[];
}

const GREEN_CAMO = '#4f6a36';
const ENEMY_MAROON = '#4a2430';

export const FACES = {
  /** The hero: olive helmet, stubble, a hard stare. */
  hero: {
    skin: '#b07a52',
    hair: '#1b1512',
    uniform: GREEN_CAMO,
    gear: '#5b6b30',
    backdrop: '#22351f',
    headgear: 'helmet',
    hairStyle: 'crop',
    facialHair: 'stubble',
    mood: 'fierce',
    extras: ['flagPatch'],
  },
  /** First captive: green bandana over long hair, the easy smile. */
  captive1: {
    skin: '#c08a5e',
    hair: '#20160f',
    uniform: '#5a6b3a',
    gear: '#2f5a33',
    backdrop: '#33301c',
    headgear: 'bandana',
    hairStyle: 'long',
    facialHair: 'none',
    mood: 'warm',
    extras: ['flagPatch'],
  },
  /** Second captive: the radio man, full beard and a headset. */
  captive2: {
    skin: '#8d5a3b',
    hair: '#141010',
    uniform: '#6b6040',
    gear: '#6a7078',
    backdrop: '#1f2b38',
    headgear: 'none',
    hairStyle: 'crop',
    facialHair: 'beard',
    mood: 'steady',
    extras: ['headset', 'flagPatch'],
  },
  /** Third captive: glasses under a boonie hat. */
  captive3: {
    skin: '#c99b72',
    hair: '#16110d',
    uniform: GREEN_CAMO,
    gear: '#6d6a43',
    backdrop: '#1d3033',
    headgear: 'boonie',
    hairStyle: 'parted',
    facialHair: 'none',
    mood: 'steady',
    extras: ['glasses', 'flagPatch'],
  },
  /** Fourth captive: navy beret and a moustache. */
  captive4: {
    skin: '#a8734c',
    hair: '#1a1411',
    uniform: '#55663a',
    gear: '#24376a',
    backdrop: '#1c2340',
    headgear: 'beret',
    hairStyle: 'crop',
    facialHair: 'mustache',
    mood: 'warm',
    extras: ['flagPatch'],
  },
  /** The fallen friend: no helmet, bandaged and bleeding. */
  fallen: {
    skin: '#b89a82',
    hair: '#1b1512',
    uniform: '#4a5a35',
    gear: '#4d5a2c',
    backdrop: '#3a1f1f',
    headgear: 'none',
    hairStyle: 'crop',
    facialHair: 'stubble',
    mood: 'weak',
    extras: ['bandage', 'blood', 'dirt', 'flagPatch'],
  },
  officer: {
    skin: '#9c6b48',
    hair: '#120d0b',
    uniform: ENEMY_MAROON,
    gear: '#6a1f2c',
    backdrop: '#2a1416',
    headgear: 'headwrap',
    hairStyle: 'none',
    facialHair: 'mustache',
    mood: 'fierce',
    extras: ['scar'],
  },
  sergeant: {
    skin: '#a0704c',
    hair: '#120d0b',
    uniform: ENEMY_MAROON,
    gear: '#1d1b20',
    backdrop: '#2a1416',
    headgear: 'balaclava',
    hairStyle: 'none',
    facialHair: 'none',
    mood: 'fierce',
    extras: [],
  },
  /** The final boss: peaked cap, grey beard, one eye. */
  commander: {
    skin: '#8a5a3c',
    hair: '#5c5650',
    uniform: '#3a2a22',
    gear: '#2b2b26',
    backdrop: '#3a1010',
    headgear: 'commander',
    hairStyle: 'crop',
    facialHair: 'beard',
    mood: 'fierce',
    extras: ['eyepatch'],
  },
} as const satisfies Record<string, FaceSpec>;

export type FaceId = keyof typeof FACES;
/** The whole squad together, for lines the team says as one. */
export const SQUAD_CARD = 'squad';
export type FaceCardId = FaceId | typeof SQUAD_CARD;

/** Who stands where on the squad card: back row first, then the front row. */
export const SQUAD_LINEUP: { back: readonly FaceId[]; front: readonly FaceId[] } = {
  back: ['captive1', 'captive3'],
  front: ['captive2', 'hero', 'captive4'],
};

const CAPTIVE_FACES: readonly FaceId[] = ['captive1', 'captive2', 'captive3', 'captive4'];

const FACE_BY_NAME: ReadonlyMap<string, FaceCardId> = new Map<string, FaceCardId>([
  [CAST.hero, 'hero'],
  [CAST.fallen, 'fallen'],
  ...CAST.captives.map((name, i): [string, FaceCardId] => [name, CAPTIVE_FACES[i] ?? 'captive1']),
  [`${CAST.enemyFaction} Officer`, 'officer'],
  [`${CAST.enemyFaction} Sergeant`, 'sergeant'],
  [BOSS_NAME, 'commander'],
  [TEAM_NAME, SQUAD_CARD],
]);

/** The face card for a speaker's name, or undefined to fall back to the sprite. */
export function faceFor(name: string): FaceCardId | undefined {
  return FACE_BY_NAME.get(name);
}
