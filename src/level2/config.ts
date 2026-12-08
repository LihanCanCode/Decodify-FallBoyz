/**
 * Level 2 (artillery siege) tuning and layout. Every number that decides how
 * the duel feels or where things stand lives here, so balancing never means
 * hunting through the scene.
 *
 * Distances are in pixels, speeds in px/s, times in ms unless noted.
 */
import type { Vec } from './ballistics';
import type { Box } from './combat';
import { DEFAULT_RIDGE } from './terrain';

export const SIEGE = {
  /** Downward pull on shells, px/s². Lower = floatier, longer arcs. */
  gravity: 620,
  /** Fixed physics step for shells and the aim preview, seconds. */
  stepSec: 1 / 120,

  /* ------------------------------------------------------- player aiming */
  /** How far the slingshot can be pulled back, px. Full pull = max power. */
  maxDrag: 140,
  /** Launch speed at full pull, px/s. */
  maxLaunchSpeed: 860,
  /** Pulls shorter than this fraction of maxDrag cancel the shot. */
  minPower: 0.12,
  /** Press within this radius of the cannon to start aiming, px. */
  grabRadius: 110,
  /** Fraction of the predicted flight shown as the white aim arc (0..1). */
  previewFraction: 0.4,
  /** Pause after the player's shell lands before they can fire again. */
  playerReloadMs: 450,

  /* ------------------------------------------------------------- health */
  playerHp: 100,
  enemyHp: 100,

  /* ------------------------------------------------------------- shells */
  /**
   * Player shells on the enemy bunker: dead centre does `center`, the
   * sides do `edge`. With 100 HP that is 3 shots at best, 6 at worst.
   * A near miss grazes for up to `graze`.
   */
  playerHit: { center: 34, edge: 17, graze: 8, grazeRadius: 56, centerBand: 0.3 },
  /** Damage of an enemy shell landing right on the player base. */
  enemyDamage: 12,
  /** Shells still hurt a base this far from the blast, falling off to 0, px. */
  splashRadius: 56,
  /** Radius of the hole a shell digs in the terrain, px. */
  craterRadius: 30,

  /* -------------------------------------------------------------- enemy */
  /** Delay before the enemy's first shot, counted from when the battle starts. */
  enemyFirstShotMs: 3500,
  /** Random wait between enemy shots, picked in [min, max]. */
  enemyFireMinMs: 3800,
  enemyFireMaxMs: 6000,
  /** How long the enemy telegraphs (barrel glows) before it fires. */
  enemyTelegraphMs: 700,
  /** Random error on the enemy's launch speed, as a fraction (0.08 = ±8%). */
  enemySpeedError: 0.08,
  /** Launch angles the enemy tries, degrees above horizontal, in order. */
  enemyAngles: [62, 56, 68, 50, 72, 45],
  /** Enemy health at which each outpost trooper falls (one per value). */
  trooperDeathsAt: [66, 33, 0],

  /* ------------------------------------------------------------- juice */
  /** Shell slow-motion factor for the kill-cam on the final shot. */
  killcamTimeScale: 0.28,
  /** Camera zoom during the kill-cam. */
  killcamZoom: 1.45,
  /** Freeze frame on a direct base hit, ms. */
  hitStopMs: 70,

  /* ------------------------------------------------------------- terrain */
  /** Terrain can never be dug deeper than this y (keeps a floor). */
  bedrockY: 505,
  /** No craters inside the base plateaus: [x0, x1] ranges, px. */
  protectedZones: [
    [0, 205],
    [755, 960],
  ] as [number, number][],
};

export type Side = 'player' | 'enemy';

export interface SideLayout {
  /** Where the base sprite stands (bottom-centre). */
  baseX: number;
  baseY: number;
  /** Barrel pivot. Shells launch from here, hidden behind the barrel. */
  pivot: Vec;
  /** Damage hitbox. */
  box: Box;
  /** Barrel angle at rest, radians. */
  restAngle: number;
  /** Top of the flag pole (the flag hangs from here). */
  flag: Vec;
}

const deg = (d: number) => (d * Math.PI) / 180;

/** Plateau heights and the mountain, shared with the terrain profile. */
export const RIDGE = DEFAULT_RIDGE;

export const LAYOUT: Record<Side, SideLayout> = {
  player: {
    baseX: 100,
    baseY: RIDGE.playerY + 6,
    pivot: { x: 112, y: 394 },
    box: { x: 58, y: 392, width: 90, height: 52 },
    restAngle: deg(-40),
    flag: { x: 53, y: 369 },
  },
  enemy: {
    baseX: 836,
    baseY: RIDGE.enemyY + 6,
    pivot: { x: 812, y: 383 },
    box: { x: 786, y: 380, width: 100, height: 52 },
    restAngle: deg(-140),
    flag: { x: 885, y: 360 },
  },
};

/** Where the characters stand. Feet positions. */
export const CAST_SPOTS = {
  hero: { x: 70, y: 398 },
  heroEntryX: -40,
  ally: { x: 24, y: 442 },
  gunner: { x: 846, y: 386 },
  lookout: { x: 872, y: 386 },
  guard: { x: 905, y: 435 },
  captive: { x: 938, y: 434 },
  /** Where the freed captive runs to after the rescue. */
  captiveFreeX: 900,
};
