import { simulate, speedForAngle, velocityToward, type Vec } from './ballistics';

/** Axis-aligned box, used for base hitboxes. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function pointInBox(p: Vec, b: Box): boolean {
  return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
}

/** Distance from a point to the nearest edge of a box (0 if inside). */
export function distanceToBox(p: Vec, b: Box): number {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.width));
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

/**
 * Damage a blast at `impact` does to a base. Full damage inside the box,
 * falling off linearly to zero at `radius` from its edge.
 */
export function blastDamage(impact: Vec, base: Box, maxDamage: number, radius: number): number {
  const d = distanceToBox(impact, base);
  if (d >= radius) return 0;
  return Math.round(maxDamage * (1 - d / radius));
}

export type HitKind = 'center' | 'hit' | 'graze' | 'miss';

export interface HitDamageOptions {
  /** Damage for a shell landing dead centre. */
  center: number;
  /** Damage for a shell landing on the very edge of the base. */
  edge: number;
  /** Most damage a near miss (outside the base) can do. */
  graze: number;
  /** Near misses farther than this from the base do nothing, px. */
  grazeRadius: number;
  /** Fraction of the half-width around the middle that counts as "center". */
  centerBand: number;
}

/**
 * How hard a shell landing at `impact` hits a base, rewarding accuracy:
 * on the base, damage falls from `center` in the middle to `edge` at the
 * sides; just outside it, a graze does up to `graze`, fading to nothing.
 */
export function hitDamage(
  impact: Vec,
  base: Box,
  opts: HitDamageOptions,
): { damage: number; kind: HitKind } {
  if (pointInBox(impact, base)) {
    const half = base.width / 2;
    const off = Math.min(1, Math.abs(impact.x - (base.x + half)) / half);
    const damage = Math.round(opts.center + (opts.edge - opts.center) * off);
    return { damage, kind: off <= opts.centerBand ? 'center' : 'hit' };
  }
  const d = distanceToBox(impact, base);
  if (d >= opts.grazeRadius) return { damage: 0, kind: 'miss' };
  const damage = Math.round(opts.graze * (1 - d / opts.grazeRadius));
  return damage > 0 ? { damage, kind: 'graze' } : { damage: 0, kind: 'miss' };
}

export interface EnemyShotOptions {
  gravity: number;
  dt: number;
  /** Angles to try, degrees, in order of preference. */
  angles: number[];
  /** Fractional speed error, e.g. 0.08 for ±8%. */
  speedError: number;
  /** True when a point is blocked (terrain). */
  blocked: (x: number, y: number) => boolean;
  /** Returns a number in [0, 1). Injected so tests are deterministic. */
  random: () => number;
  /** How close the simulated impact must land to count as a clear shot, px. */
  tolerance?: number;
}

/**
 * Pick the enemy's shot. For each preferred angle, solve the speed that
 * would hit the target, then fly it against the current terrain. The first
 * angle whose shell actually lands near the target wins, so the enemy adapts
 * as the mountain gets dug away. Then a random error is applied: the enemy
 * is good, not perfect.
 */
export function chooseEnemyShot(
  origin: Vec,
  target: Vec,
  opts: EnemyShotOptions,
): { vx: number; vy: number; angle: number } {
  const tolerance = opts.tolerance ?? 40;
  let fallback: { angle: number; speed: number } | null = null;

  for (const angle of opts.angles) {
    const speed = speedForAngle(origin, target, angle, opts.gravity);
    if (speed === null) continue;
    fallback ??= { angle, speed };

    const v = velocityToward(origin, target, angle, speed);
    const path = simulate(
      { x: origin.x, y: origin.y, vx: v.vx, vy: v.vy },
      {
        gravity: opts.gravity,
        dt: opts.dt,
        hits: (x, y) => opts.blocked(x, y) || Math.hypot(x - target.x, y - target.y) < 12,
      },
    );
    const end = path[path.length - 1];
    if (Math.hypot(end.x - target.x, end.y - target.y) <= tolerance) {
      fallback = { angle, speed };
      break;
    }
  }

  const pick = fallback ?? { angle: 60, speed: 600 };
  const error = 1 + (opts.random() * 2 - 1) * opts.speedError;
  const v = velocityToward(origin, target, pick.angle, pick.speed * error);
  return { ...v, angle: pick.angle };
}
