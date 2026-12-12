import { describe, expect, it } from 'vitest';
import {
  accuracyOf,
  emptyTally,
  formatTime,
  levelStats,
  PAR_MS,
  rankFor,
  type LevelTally,
} from '@/systems/levelRank';

const PAR = PAR_MS['1-1'] ?? 0;

function tally(overrides: Partial<LevelTally>): LevelTally {
  return { ...emptyTally(), ...overrides };
}

describe('level rank', () => {
  it('gives S for a fast, accurate, clean run', () => {
    const report = rankFor(
      '1-1',
      tally({ timeMs: PAR - 1000, attacks: 10, hits: 8, damageTaken: 20 }),
    );
    expect(report.rank).toBe('S');
    expect(report.points).toBe(6);
  });

  it('never gives S to a run with a death', () => {
    const report = rankFor('1-1', tally({ timeMs: PAR - 1000, attacks: 10, hits: 8, deaths: 1 }));
    expect(report.rank).not.toBe('S');
  });

  it('gives C for a slow, wild, battered run', () => {
    const report = rankFor(
      '1-1',
      tally({ timeMs: PAR * 2, attacks: 20, hits: 2, damageTaken: 90, deaths: 2 }),
    );
    expect(report.rank).toBe('C');
  });

  it('scores time within 1.5x par, accuracy from 25%, and up to 150 damage as one point each', () => {
    const report = rankFor(
      '1-1',
      tally({ timeMs: PAR * 1.4, attacks: 4, hits: 1, damageTaken: 120 }),
    );
    expect(report.points).toBe(3);
    expect(report.rank).toBe('B');
  });

  it('does not punish a level cleared without attacking', () => {
    expect(accuracyOf(emptyTally())).toBeNull();
    const report = rankFor('1-1', tally({ timeMs: PAR - 1000 }));
    expect(report.points).toBe(5);
    expect(report.lines[1]).toContain('--');
  });

  it('caps accuracy at 100% when one blast hits several enemies', () => {
    expect(accuracyOf(tally({ attacks: 1, hits: 3 }))).toBe(1);
  });

  it('uses a default par for an unknown level', () => {
    expect(rankFor('unknown', tally({ timeMs: 1000 })).lines[0]).toContain('par 3:00');
  });

  it('formats minutes and seconds', () => {
    expect(formatTime(125_000)).toBe('2:05');
    expect(formatTime(-5)).toBe('0:00');
  });

  it('counts one attempt and resets on a fresh start', () => {
    levelStats.reset();
    levelStats.tick(500);
    levelStats.attack();
    levelStats.hit();
    levelStats.hurt(25);
    levelStats.hurt(-10);
    levelStats.died();
    expect(levelStats.snapshot()).toEqual({
      timeMs: 500,
      attacks: 1,
      hits: 1,
      damageTaken: 25,
      deaths: 1,
    });
    levelStats.reset();
    expect(levelStats.snapshot()).toEqual(emptyTally());
  });
});
