import { SHEETS, SOLDIER_FRAME, frameOf, type SoldierAnim, SOLDIER_ANIMS } from '@/content/characters';
import { Player } from '@/entities/Player';
import soldier from './soldier.json';
import soldierKnife from './soldier-knife.json';
import type { GameScene } from '@/scenes/GameScene';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR CHARACTER LIVES HERE                                       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * The hero is the unarmed soldier from art/hero/soldier-source.png (the
 * green-camo "main hero", the same soldier as the knife and rifle sheets): he
 * has no gun and fights with his fists. That hand-drawn
 * sheet is cleaned, aligned and packed by:
 *
 *   python3 scripts/build-hero-sheet.py
 *
 * which writes public/assets/hero/soldier.png (loaded in PreloadScene) and
 * ./soldier.json (frame size + the frames of each row). Re-run it after you
 * change the source art; the frame lists below pick from those rows.
 *
 * To change abilities, subclass Player and return it from `createPlayer`.
 * docs/EXTENDING.md walks through it.
 */

/** A physics box in frame pixels. Feet sit on the bottom edge of the frame. */
export interface BodyBox {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

export type Pose = 'stand' | 'crouch' | 'prone';

export interface Weapon {
  name: string;
  /** Damage per hit (knifers have 3 hp). */
  damage: number;
  /** How far in front of the hero a hit lands, px. */
  reach: number;
}

export interface PlayerSpec {
  texture: string;
  /** Prefix of this sheet's animation keys, e.g. `player` -> `player-run`. */
  animPrefix: string;
  weapon: Weapon;
  frameWidth: number;
  frameHeight: number;
  /** Collision box for each pose: kneeling and crawling make you smaller. */
  bodies: Record<Pose, BodyBox>;
  /** Where bullets leave the gun, relative to the sprite centre, facing right. */
  muzzle: Record<Pose, { x: number; y: number }>;
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
    die: number[];
    shoot: number[];
    crouch: number[];
    crouchShoot: number[];
    crawl: number[];
    walk: number[];
    strike: number[];
    /** Attack while kneeling; without it the hero stands up to strike. */
    crouchStrike?: number[];
    aim: number[];
  };
  runFrameRate: number;
}

const F = soldier.frames;

/** A box of the given size, centred horizontally, standing on the frame floor. */
function boxIn(frame: { frameWidth: number; frameHeight: number }) {
  return (width: number, height: number): BodyBox => ({
    width,
    height,
    offsetX: (frame.frameWidth - width) / 2,
    offsetY: frame.frameHeight - height,
  });
}
const box = boxIn(soldier);

/** The hero as the level starts: no gun, bare fists. */
export const PLAYER_SPEC: PlayerSpec = {
  texture: 'soldier',
  animPrefix: 'player',
  weapon: { name: 'fists', damage: 1, reach: 50 },
  frameWidth: soldier.frameWidth,
  frameHeight: soldier.frameHeight,
  bodies: {
    stand: box(20, 46),
    crouch: box(22, 36),
    // moving while low is a belly crawl, so the box is long and flat
    prone: box(40, 20),
  },
  muzzle: {
    stand: { x: 34, y: 4 },
    crouch: { x: 36, y: 1 },
    prone: { x: 43, y: 17 },
  },
  anims: {
    idle: F.idle,
    run: F.run,
    // jump row: 0 stand, 1 step, 2 crouch to launch, 3 tuck, 4 stretch, 5 land
    jump: [F.jump[2]!, F.jump[3]!],
    fall: [F.jump[4]!],
    hurt: F.hurt,
    die: F.die,
    // no gun: the "shoot" slots fall back to the punch and the guard crouch
    shoot: F.punch,
    crouch: [F.crouch[0]!],
    crouchShoot: F.crouch,
    crawl: F.crawl,
    // no walk row: the run row, played slower
    walk: F.run,
    // punch row: guard, then the jab thrown out
    strike: F.punch,
    // grenade wind-up: crouch low and steady
    aim: [F.crouch[0]!],
  },
  runFrameRate: 14,
};

const K = soldierKnife.frames;
const kbox = boxIn(soldierKnife);

/**
 * The hero after he picks up a knife (the first knife fighter he beats drops
 * one). Built from art/hero/soldier-knife-source.png by
 * `python3 scripts/build-hero-sheet.py hero-knife`. Twice the damage and a
 * longer reach than fists, a low stab when kneeling, and a real crawl.
 */
export const KNIFE_SPEC: PlayerSpec = {
  texture: 'soldier-knife',
  animPrefix: 'pknife',
  weapon: { name: 'knife', damage: 2, reach: 58 },
  frameWidth: soldierKnife.frameWidth,
  frameHeight: soldierKnife.frameHeight,
  bodies: {
    stand: kbox(20, 46),
    crouch: kbox(22, 36),
    prone: kbox(40, 20),
  },
  muzzle: PLAYER_SPEC.muzzle,
  anims: {
    idle: K.idle,
    run: K.run,
    jump: [K.jump[2]!, K.jump[3]!],
    fall: [K.jump[4]!],
    hurt: K.hurt,
    die: K.die,
    shoot: K.slash,
    crouch: [K.crouchStab[0]!],
    crouchShoot: K.crouchStab,
    crawl: K.crawl,
    // no walk row: the run row, played slower
    walk: K.run,
    // slash row: knife raised, slash down (the arc is painted), thrust, recover
    strike: K.slash,
    // kneeling: guard, guard, stab out, guard
    crouchStrike: K.crouchStab.slice(1),
    aim: [K.crouchStab[0]!],
  },
  runFrameRate: 14,
};

/** Every frame of one row of the 88x72 squad sheet. */
function row(anim: SoldierAnim): number[] {
  return Array.from({ length: SOLDIER_ANIMS[anim].count }, (_, i) => frameOf(anim, i));
}

/** The figure stands 57 px tall, feet one pixel above the bottom of the frame. */
const rbox = (width: number, height: number): BodyBox => ({
  width,
  height,
  offsetX: (SOLDIER_FRAME.width - width) / 2,
  offsetY: SOLDIER_FRAME.height - 1 - height,
});

/**
 * The hero from Level 2 on: Team FallBoyz green with his rifle, the same sheet
 * the squad wears in every cutscene (public/assets/sprites/hero.png, from
 * images/hero.png). F shoots.
 */
export const RIFLE_SPEC: PlayerSpec = {
  texture: SHEETS.hero,
  animPrefix: 'prifle',
  weapon: { name: 'rifle', damage: 1, reach: 50 },
  frameWidth: SOLDIER_FRAME.width,
  frameHeight: SOLDIER_FRAME.height,
  bodies: {
    stand: rbox(22, 52),
    crouch: rbox(24, 38),
    prone: rbox(44, 20),
  },
  // the rifle's muzzle in the shooting frames, from the frame centre
  muzzle: {
    stand: { x: 41, y: 2 },
    crouch: { x: 38, y: 6 },
    prone: { x: 38, y: 22 },
  },
  anims: {
    idle: row('idle'),
    run: row('run'),
    jump: [frameOf('jump', 1), frameOf('jump', 2)],
    fall: [frameOf('jump', 3)],
    hurt: row('hurt'),
    die: row('death'),
    shoot: row('shoot'),
    crouch: [frameOf('crouchShoot', 0)],
    crouchShoot: row('crouchShoot'),
    crawl: row('crawl'),
    // no walk row: the run row, played slower
    walk: row('run'),
    // rifle-butt strike and the grenade throw use the firing pose
    strike: row('shoot'),
    aim: [frameOf('crouchShoot', 0)],
  },
  runFrameRate: 14,
};

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  // TODO(workshop): return your own Player subclass here (challenge 8).
  return new Player(scene, x, y, PLAYER_SPEC);
}
