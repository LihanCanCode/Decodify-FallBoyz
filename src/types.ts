/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

import type { RankReport } from '@/systems/levelRank';

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
  /**
   * Scene that plays this level. Defaults to `Game` (the tile platformer).
   * Levels with another scene (for example `Siege`) are not tile maps, so
   * `map`, `legend`, `playerStart` and `objects` are ignored for them.
   */
  scene?: string;

  /**
   * What the hero fights with. `melee` (default) has no
   * gun, so F is a punch and grenades are the only ranged weapon; `rifle` shoots on F.
   */
  loadout?: 'rifle' | 'melee';

  /**
   * Column ranges `[from, to]` (inclusive) where no themed scenery (palms,
   * canopy) grows on the ground, e.g. a cleared camp or landing zone.
   */
  clearings?: Array<[number, number]>;
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'jungle' | 'jungleAfternoon';

/**
 * Time-of-day lighting for the jungle backdrop. Leave it out for the default
 * midday look; see the `jungleAfternoon` theme for an example.
 */
export interface ThemeLight {
  /** Sky gradient, top to horizon. */
  sky: [top: number, middle: number, horizon: number];
  /** Low sun disc, in screen pixels (it barely scrolls). */
  sun?: { x: number; y: number; radius: number; color: number };
  /** Tints for the far, middle and near tree layers. */
  trees: [far: number, mid: number, near: number];
  haze: number;
  beams: number;
  /** Sunbeam angle in degrees; negative leans away from a sun on the left. */
  beamAngle: number;
  pollen: number;
  mist: number;
  /** A colour multiplied over the playfield (not the UI) to warm or cool it. */
  grade?: number;
}

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Which backdrop painter to use. Defaults to `hills`. */
  backdrop?: 'hills' | 'jungle';
  /** Texture keys for tiles. Defaults to the grass / dirt / plank set. */
  tiles?: { top: string; fill: string; oneway: string };
  /** Optional 4-frame strip drawn above exposed ground tiles (trees, bushes). */
  topDecor?: string;
  /** Optional sprite that sways on some exposed ground tiles (palms, ferns). */
  topTrees?: string;
  /** Water colour. When set, a river fills the bottom of the level. */
  water?: number;
  /** Optional time-of-day lighting (jungle backdrop only). */
  light?: ThemeLight;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  /** Hero health in the on-foot levels; `max` for the bar. */
  'hp:changed': { hp: number; max: number };
  'score:changed': { score: number };
  'grenades:changed': { grenades: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  /** Dev god mode switched on or off. */
  'god:changed': { on: boolean };
  /** Fade out any toast, e.g. so it doesn't sit on top of cutscene dialogue. */
  'toast:clear': Record<string, never>;
  /** A top-of-screen dialogue box opened or closed: the HUD steps aside while it is up. */
  'dialogue:top': { open: boolean };
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  /** Optional heading that replaces LEVEL COMPLETE / GAME OVER. */
  title?: string;
  /** Optional stat lines that replace the default coins/score lines. */
  stats?: string[];
  /** Scene that "retry" restarts, when it is not the level's first scene. */
  retryScene?: string;
  /** How the level was played (cleared levels only); shown as a stamped rank. */
  rank?: RankReport;
}
