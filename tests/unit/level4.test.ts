import { describe, expect, it } from 'vitest';
import level4 from '@/level4/level4.json';
import { ARENA, AMBUSH, CHECKPOINTS } from '@/level4/constants';
import { AMBUSH_WAVES, ENEMIES, PICKUPS } from '@/level4/spawns';
import { validateLevel } from '@/utils/validateLevel';

const TILE_SOLID = '#';
const isSolid = (col: number, row: number): boolean => level4.map[row]?.[col] === TILE_SOLID;
const isStandable = (col: number, row: number): boolean => {
  const char = level4.map[row]?.[col];
  return char === '#' || char === '=';
};

describe("Level 4: Kalnaag Stronghold", () => {
  it('passes the shared level validator', () => {
    const { errors } = validateLevel(level4, 'level4.json');
    expect(errors).toEqual([]);
  });

  it('runs in its own scene', () => {
    expect(level4.scene).toBe('Level4');
  });

  it('puts every checkpoint on solid ground', () => {
    for (const col of CHECKPOINTS) expect(isSolid(col, 13), `checkpoint ${col}`).toBe(true);
  });

  it('stands every enemy and pickup on a surface', () => {
    for (const spec of [...ENEMIES, ...PICKUPS, ...AMBUSH_WAVES.flat()]) {
      expect(isStandable(spec.col, spec.row), `${spec.kind} at ${spec.col},${spec.row}`).toBe(true);
      expect(level4.map[spec.row - 1]?.[spec.col], `${spec.kind} buried at ${spec.col}`).not.toBe(
        TILE_SOLID,
      );
    }
  });

  it('keeps the ambush lock exactly one screen wide', () => {
    expect((AMBUSH.right - AMBUSH.left) * 32).toBe(960);
  });

  it('keeps the cage inside the arena walls', () => {
    expect(ARENA.cageCol).toBeGreaterThan(ARENA.left);
    expect(ARENA.cageCol).toBeLessThanOrEqual(ARENA.right);
    expect(isSolid(ARENA.cageCol, 13)).toBe(true);
  });
});
