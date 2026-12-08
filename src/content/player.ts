import { Player } from '@/entities/Player';
import soldier from './soldier.json';
import type { GameScene } from '@/scenes/GameScene';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR CHARACTER LIVES HERE                                       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * The hero is the soldier from art/hero/soldier-source.png. That hand-drawn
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

export interface PlayerSpec {
  texture: string;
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
  };
  runFrameRate: number;
}

const F = soldier.frames;
const W = soldier.frameWidth;
const H = soldier.frameHeight;

/** A box of the given size, centred horizontally, standing on the frame floor. */
function box(width: number, height: number): BodyBox {
  return { width, height, offsetX: (W - width) / 2, offsetY: H - height };
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: 'soldier',
  frameWidth: W,
  frameHeight: H,
  bodies: {
    stand: box(20, 46),
    crouch: box(22, 36),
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
    shoot: F.shoot,
    crouch: [F.crouchShoot[0]!],
    crouchShoot: F.crouchShoot,
    crawl: F.crawl,
  },
  runFrameRate: 14,
};

/** Swap this for your own subclass to change how the hero moves. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  // TODO(workshop): return your own Player subclass here (challenge 8).
  return new Player(scene, x, y, PLAYER_SPEC);
}
