/**
 * Shell physics for the artillery siege. Pure maths, no Phaser, so the
 * aim preview, the live shells, the enemy AI and the unit tests all share
 * one integrator and always agree.
 */

export interface Vec {
  x: number;
  y: number;
}

export interface ShellState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** One fixed step of semi-implicit Euler. Screen coordinates: +y is down. */
export function stepShell(s: ShellState, gravity: number, dt: number): void {
  s.vy += gravity * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

/**
 * Launch velocity for a slingshot pull. `drag` is the vector from the
 * cannon to the pointer; the shell flies the opposite way. The pull length
 * is clamped to `maxDrag`, and power scales linearly with it.
 */
export function launchFromDrag(
  drag: Vec,
  maxDrag: number,
  maxSpeed: number,
): { vx: number; vy: number; power: number } {
  const len = Math.hypot(drag.x, drag.y);
  if (len < 1e-6) return { vx: 0, vy: 0, power: 0 };
  const power = Math.min(len, maxDrag) / maxDrag;
  const speed = power * maxSpeed;
  return { vx: (-drag.x / len) * speed, vy: (-drag.y / len) * speed, power };
}

export interface SimOptions {
  gravity: number;
  dt: number;
  /** Stop when this returns true (terrain, a base, the screen edge…). */
  hits: (x: number, y: number) => boolean;
  /** Safety cap on steps. */
  maxSteps?: number;
}

/**
 * Fly a shell until it hits something and return every position along the
 * way. The last point is the impact point (or where the cap stopped it).
 */
export function simulate(start: ShellState, opts: SimOptions): Vec[] {
  const s = { ...start };
  const points: Vec[] = [{ x: s.x, y: s.y }];
  const maxSteps = opts.maxSteps ?? 2400;
  for (let i = 0; i < maxSteps; i++) {
    stepShell(s, opts.gravity, opts.dt);
    points.push({ x: s.x, y: s.y });
    if (opts.hits(s.x, s.y)) break;
  }
  return points;
}

/**
 * Speed needed to hit `target` from `origin` when launched at `angleDeg`
 * above horizontal (towards the target's side). Uses the closed-form
 * projectile equation, so it ignores obstacles. Returns null when that
 * angle cannot reach the target.
 */
export function speedForAngle(
  origin: Vec,
  target: Vec,
  angleDeg: number,
  gravity: number,
): number | null {
  const dx = Math.abs(target.x - origin.x);
  // Height of the target above the origin (screen y is flipped).
  const h = origin.y - target.y;
  const theta = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const denom = 2 * cos * cos * (dx * Math.tan(theta) - h);
  if (dx < 1e-6 || denom <= 0) return null;
  return Math.sqrt((gravity * dx * dx) / denom);
}

/** Velocity for a launch at `angleDeg` and `speed`, aimed toward `target`. */
export function velocityToward(
  origin: Vec,
  target: Vec,
  angleDeg: number,
  speed: number,
): { vx: number; vy: number } {
  const theta = (angleDeg * Math.PI) / 180;
  const dir = target.x >= origin.x ? 1 : -1;
  return { vx: dir * Math.cos(theta) * speed, vy: -Math.sin(theta) * speed };
}
