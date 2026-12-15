import type { EnemyKind } from '@/level4/enemies';
import { MEDKIT_HP } from '@/systems/GameState';

/**
 * Where everything stands in "Kalnaag Stronghold" (src/level4/level4.json).
 * `row` is the tile row of the surface the thing stands on: 13 is the ground,
 * smaller numbers are bunkers, bridges and ledges.
 */

export interface Placement {
  col: number;
  row: number;
}

export interface EnemySpawn extends Placement {
  kind: EnemyKind;
}

export type PickupKind = 'medkit' | 'grenades';

export interface PickupSpawn extends Placement {
  kind: PickupKind;
}

export const GROUND_ROW = 13;

export const ENEMIES: EnemySpawn[] = [
  // Section A: the outer perimeter
  { kind: 'knife', col: 19, row: 13 },
  { kind: 'knife', col: 27, row: 13 },
  { kind: 'gunner', col: 32, row: 11 },
  { kind: 'knife', col: 40, row: 13 },
  // Section B: the first bomber nest
  { kind: 'gunner', col: 59, row: 10 },
  { kind: 'knife', col: 66, row: 13 },
  { kind: 'bomber', col: 73, row: 8 },
  { kind: 'shield', col: 80, row: 13 },
  { kind: 'knife', col: 89, row: 13 },
  // Section C, after the ambush
  { kind: 'gunner', col: 131, row: 9 },
  { kind: 'shield', col: 135, row: 13 },
  { kind: 'bomber', col: 139, row: 7 },
];

export const PICKUPS: PickupSpawn[] = [
  { kind: 'grenades', col: 16, row: 10 },
  { kind: 'medkit', col: 36, row: 13 },
  { kind: 'grenades', col: 54, row: 13 },
  { kind: 'medkit', col: 68, row: 13 },
  { kind: 'grenades', col: 101, row: 13 },
  { kind: 'medkit', col: 116, row: 13 },
  { kind: 'medkit', col: 150, row: 13 },
  { kind: 'grenades', col: 152, row: 13 },
];

/** Knife fighters that drop out of the trees, wave by wave. */
export const AMBUSH_WAVES: EnemySpawn[][] = [
  [
    { kind: 'knife', col: 101, row: 13 },
    { kind: 'knife', col: 113, row: 13 },
    { kind: 'knife', col: 125, row: 13 },
  ],
  [
    { kind: 'knife', col: 100, row: 13 },
    { kind: 'shield', col: 117, row: 13 },
    { kind: 'knife', col: 126, row: 13 },
    { kind: 'knife', col: 109, row: 13 },
  ],
];

/** Pressure mines on the ground row, past the bamboo stakes; the sign warns first. */
export const MINES = [129, 133, 137] as const;
export const MINE_SIGN_COL = 126;

/** Boss start column and where the arena trigger fires. */
export const BOSS_COL = 172;
export const ARENA_TRIGGER_COL = 151;

/** Medkits healed and grenades given by a pickup. */
export const PICKUP_VALUE = { medkit: MEDKIT_HP, grenades: 3 } as const;
