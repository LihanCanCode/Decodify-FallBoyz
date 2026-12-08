/**
 * Destructible terrain as a heightmap: for every pixel column we store the
 * y of the ground surface. Everything below the surface is solid.
 *
 * A heightmap cannot hold overhangs or tunnels, but it makes collision a
 * single array lookup and craters a short loop, which is all an artillery
 * duel needs. Pure logic, no Phaser, so it is unit-tested.
 */
export interface TerrainOptions {
  /** Craters never dig below this y. */
  bedrockY: number;
  /** Column ranges [x0, x1] that craters never touch (the bases). */
  protectedZones: [number, number][];
}

export class Terrain {
  readonly width: number;
  readonly height: number;
  /** Surface y for each integer column. */
  readonly surface: Float32Array;
  /** The surface before any digging, so the renderer can colour craters. */
  readonly original: Float32Array;
  private opts: TerrainOptions;

  constructor(width: number, height: number, profile: (x: number) => number, opts: TerrainOptions) {
    this.width = width;
    this.height = height;
    this.opts = opts;
    this.surface = new Float32Array(width);
    for (let x = 0; x < width; x++) this.surface[x] = profile(x);
    this.original = this.surface.slice();
  }

  /** Ground surface y at column `x` (clamped to the edges). */
  surfaceAt(x: number): number {
    const col = Math.max(0, Math.min(this.width - 1, Math.round(x)));
    return this.surface[col];
  }

  /** True when the point is inside the ground. Off-screen sides are empty. */
  isSolid(x: number, y: number): boolean {
    if (x < 0 || x >= this.width) return false;
    return y >= this.surfaceAt(x);
  }

  private isProtected(x: number): boolean {
    return this.opts.protectedZones.some(([a, b]) => x >= a && x <= b);
  }

  /**
   * Dig a circular crater. Returns true if any column changed, so the caller
   * only redraws the terrain when it has to.
   */
  carve(cx: number, cy: number, r: number): boolean {
    let changed = false;
    const x0 = Math.max(0, Math.ceil(cx - r));
    const x1 = Math.min(this.width - 1, Math.floor(cx + r));
    for (let x = x0; x <= x1; x++) {
      if (this.isProtected(x)) continue;
      const dy = Math.sqrt(Math.max(0, r * r - (x - cx) * (x - cx)));
      const top = cy - dy;
      const bottom = cy + dy;
      const current = this.surface[x];
      // The circle must reach the surface; a heightmap cannot hold a tunnel.
      if (top > current || bottom <= current) continue;
      const next = Math.min(this.opts.bedrockY, bottom);
      if (next > current) {
        this.surface[x] = next;
        changed = true;
      }
    }
    return changed;
  }
}

/** Small deterministic wobble so the mountain does not look machine-made. */
function wobble(x: number): number {
  return Math.sin(x * 0.045) * 5 + Math.sin(x * 0.13 + 1.7) * 2.5 + Math.sin(x * 0.31) * 1.2;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export interface RidgeLayout {
  /** Surface y of the player's plateau (left). */
  playerY: number;
  /** Surface y of the enemy plateau (right). */
  enemyY: number;
  /** Valley floor between plateau and mountain. */
  valleyY: number;
  /** Mountain centre x and peak y. */
  peakX: number;
  peakY: number;
  /** Half-width of the mountain's base, px. */
  halfWidth: number;
}

export const DEFAULT_RIDGE: RidgeLayout = {
  playerY: 440,
  enemyY: 432,
  valleyY: 474,
  peakX: 480,
  peakY: 210,
  halfWidth: 200,
};

/**
 * The Level 2 battlefield: a low plateau for each base and a big mountain
 * in the middle that both sides have to lob shells over.
 */
export function ridgeProfile(layout: RidgeLayout = DEFAULT_RIDGE): (x: number) => number {
  return (x) => {
    // Plateaus that ease down into the valley.
    const leftDrop = smoothstep(200, 260, x);
    const rightRise = smoothstep(700, 760, x);
    let y = layout.playerY + (layout.valleyY - layout.playerY) * leftDrop;
    y += (layout.enemyY - layout.valleyY) * rightRise;

    // Mountain: a cosine bump, slightly rough.
    const d = Math.abs(x - layout.peakX);
    if (d < layout.halfWidth) {
      const bump = (Math.cos((Math.PI * d) / layout.halfWidth) + 1) / 2;
      const mountainY = layout.valleyY - (layout.valleyY - layout.peakY) * bump + wobble(x) * bump;
      y = Math.min(y, mountainY);
    }
    return y;
  };
}
