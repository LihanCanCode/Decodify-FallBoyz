import { describe, expect, it } from 'vitest';
import { launchFromDrag, simulate, speedForAngle, velocityToward } from '@/level2/ballistics';
import { blastDamage, chooseEnemyShot, distanceToBox, hitDamage } from '@/level2/combat';
import { DEFAULT_RIDGE, Terrain, ridgeProfile } from '@/level2/terrain';

const G = 620;
const DT = 1 / 120;

describe('launchFromDrag', () => {
  it('fires opposite to the pull, with power proportional to its length', () => {
    const shot = launchFromDrag({ x: -70, y: 0 }, 140, 800);
    expect(shot.power).toBeCloseTo(0.5);
    expect(shot.vx).toBeCloseTo(400);
    expect(shot.vy).toBeCloseTo(0);
  });

  it('caps power at the max pull', () => {
    const shot = launchFromDrag({ x: -300, y: 400 }, 140, 800);
    expect(shot.power).toBe(1);
    expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(800);
    // Pulled down-left, so it flies up-right.
    expect(shot.vx).toBeGreaterThan(0);
    expect(shot.vy).toBeLessThan(0);
  });

  it('returns zero power for no pull', () => {
    expect(launchFromDrag({ x: 0, y: 0 }, 140, 800).power).toBe(0);
  });
});

describe('speedForAngle', () => {
  it('lands the simulated shell on a flat target', () => {
    const origin = { x: 100, y: 400 };
    const target = { x: 800, y: 400 };
    const speed = speedForAngle(origin, target, 55, G);
    expect(speed).not.toBeNull();
    const v = velocityToward(origin, target, 55, speed!);
    const path = simulate({ ...origin, ...v }, { gravity: G, dt: DT, hits: (_x, y) => y > 400 });
    const end = path[path.length - 1];
    // Discrete steps drift a little from the closed form; a few px is fine.
    expect(Math.abs(end.x - target.x)).toBeLessThan(12);
  });

  it('aims left when the target is to the left', () => {
    const v = velocityToward({ x: 800, y: 400 }, { x: 100, y: 400 }, 60, 500);
    expect(v.vx).toBeLessThan(0);
    expect(v.vy).toBeLessThan(0);
  });

  it('returns null for an unreachable angle', () => {
    // A target far above at a very flat angle cannot be reached.
    expect(speedForAngle({ x: 0, y: 500 }, { x: 100, y: 0 }, 5, G)).toBeNull();
  });
});

describe('Terrain', () => {
  const make = () =>
    new Terrain(960, 540, ridgeProfile(), {
      bedrockY: 505,
      protectedZones: [
        [0, 205],
        [755, 960],
      ],
    });

  it('builds a mountain taller than both plateaus', () => {
    const t = make();
    expect(t.surfaceAt(DEFAULT_RIDGE.peakX)).toBeLessThan(260);
    expect(t.surfaceAt(100)).toBeCloseTo(DEFAULT_RIDGE.playerY);
    expect(t.surfaceAt(860)).toBeCloseTo(DEFAULT_RIDGE.enemyY);
  });

  it('reports solid below the surface only', () => {
    const t = make();
    const y = t.surfaceAt(480);
    expect(t.isSolid(480, y + 2)).toBe(true);
    expect(t.isSolid(480, y - 2)).toBe(false);
    expect(t.isSolid(-5, 539)).toBe(false);
  });

  it('digs a crater and never below bedrock', () => {
    const t = make();
    const before = t.surfaceAt(480);
    expect(t.carve(480, before, 30)).toBe(true);
    expect(t.surfaceAt(480)).toBeCloseTo(before + 30, 0);
    for (let i = 0; i < 40; i++) t.carve(480, t.surfaceAt(480), 30);
    expect(t.surfaceAt(480)).toBeLessThanOrEqual(505);
  });

  it('leaves protected base zones untouched', () => {
    const t = make();
    const before = t.surfaceAt(100);
    expect(t.carve(100, before, 30)).toBe(false);
    expect(t.surfaceAt(100)).toBe(before);
  });
});

describe('combat', () => {
  const base = { x: 100, y: 100, width: 50, height: 30 };

  it('measures distance to a box', () => {
    expect(distanceToBox({ x: 120, y: 110 }, base)).toBe(0);
    expect(distanceToBox({ x: 160, y: 110 }, base)).toBe(10);
  });

  it('does full damage inside, falls off to zero at the radius', () => {
    expect(blastDamage({ x: 120, y: 110 }, base, 25, 50)).toBe(25);
    expect(blastDamage({ x: 175, y: 110 }, base, 25, 50)).toBe(13);
    expect(blastDamage({ x: 210, y: 110 }, base, 25, 50)).toBe(0);
  });

  it('enemy finds a shot over the mountain that lands near the target', () => {
    const t = new Terrain(960, 540, ridgeProfile(), { bedrockY: 505, protectedZones: [] });
    const origin = { x: 842, y: 383 };
    const target = { x: 103, y: 418 };
    const shot = chooseEnemyShot(origin, target, {
      gravity: G,
      dt: DT,
      angles: [62, 56, 68, 50, 72, 45],
      speedError: 0,
      blocked: (x, y) => t.isSolid(x, y),
      random: () => 0.5,
    });
    const path = simulate(
      { ...origin, vx: shot.vx, vy: shot.vy },
      {
        gravity: G,
        dt: DT,
        hits: (x, y) => t.isSolid(x, y) || Math.hypot(x - target.x, y - target.y) < 12,
      },
    );
    const end = path[path.length - 1];
    expect(Math.hypot(end.x - target.x, end.y - target.y)).toBeLessThan(45);
  });
});

describe('hitDamage (accuracy-based damage)', () => {
  const box = { x: 0, y: 0, width: 100, height: 50 };
  const opts = { center: 34, edge: 17, graze: 8, grazeRadius: 56, centerBand: 0.3 };

  it('does the most damage dead centre', () => {
    expect(hitDamage({ x: 50, y: 10 }, box, opts)).toEqual({ damage: 34, kind: 'center' });
  });

  it('falls off toward the edge of the base', () => {
    expect(hitDamage({ x: 100, y: 10 }, box, opts)).toEqual({ damage: 17, kind: 'hit' });
    const mid = hitDamage({ x: 75, y: 10 }, box, opts);
    expect(mid.kind).toBe('hit');
    expect(mid.damage).toBeGreaterThan(17);
    expect(mid.damage).toBeLessThan(34);
  });

  it('grazes just outside and misses far away', () => {
    expect(hitDamage({ x: 114, y: 10 }, box, opts)).toEqual({ damage: 6, kind: 'graze' });
    expect(hitDamage({ x: 200, y: 10 }, box, opts)).toEqual({ damage: 0, kind: 'miss' });
  });

  it('downs a 100 HP bunker in 3 centre hits or 6 edge hits', () => {
    expect(3 * opts.center).toBeGreaterThanOrEqual(100);
    expect(2 * opts.center).toBeLessThan(100);
    expect(6 * opts.edge).toBeGreaterThanOrEqual(100);
    expect(5 * opts.edge).toBeLessThan(100);
  });
});
