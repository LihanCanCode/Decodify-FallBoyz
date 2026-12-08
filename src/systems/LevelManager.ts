import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { createEntity } from '@/core/Registry';
import { TEX } from '@/core/textures';
import { resolveTheme } from '@/config/theme';
import { CANOPY_FRAMES, CANOPY_HEIGHT, PALM_HEIGHT } from '@/core/jungleTextures';
import { sway } from '@/core/background';
import { levelHeight, levelWidth, kindForChar } from '@/data/legend';
import { Spring } from '@/entities/Spring';
import { Spikes } from '@/entities/Spikes';
import { tileCenter } from '@/utils/math';
import { gameState } from '@/systems/GameState';
import type { GameScene } from '@/scenes/GameScene';
import type { Goal } from '@/entities/Goal';
import type { LevelDef, Theme, TileKind } from '@/types';

/**
 * Turns a level definition into a playable world.
 *
 * Responsibilities:
 *  - draw tiles
 *  - build *merged* static bodies for solid and one-way runs
 *  - place objects through the entity registry
 *  - answer `isSolidAt()` for enemies and other systems
 *
 * It knows nothing about the player, HUD, or scoring.
 */
export class LevelManager {
  readonly tileSize: number;
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly widthPx: number;
  readonly heightPx: number;

  readonly solids: Phaser.Physics.Arcade.StaticGroup;
  readonly oneways: Phaser.Physics.Arcade.StaticGroup;

  goal?: Goal;

  private solidGrid = new Set<string>();
  private theme: Theme;
  private spawned: Phaser.GameObjects.GameObject[] = [];
  /** Objects that have an `"id"` in the level JSON, for story scripts. */
  private byId = new Map<string, Phaser.GameObjects.GameObject>();

  constructor(
    private scene: GameScene,
    private def: LevelDef,
  ) {
    this.tileSize = def.tileSize ?? GAME.TILE_SIZE;
    this.widthTiles = levelWidth(def);
    this.heightTiles = levelHeight(def);
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;

    this.solids = scene.physics.add.staticGroup();
    this.oneways = scene.physics.add.staticGroup();
    this.theme = resolveTheme(def.theme);
  }

  build(): void {
    this.buildTiles();
    this.buildBodies();
    this.spawnObjects();

    this.scene.physics.world.setBounds(0, 0, this.widthPx, this.heightPx);
  }

  /** An object placed with `"id": "..."` in the level JSON, if it was spawned. */
  find<T extends Phaser.GameObjects.GameObject>(id: string): T | undefined {
    const object = this.byId.get(id);
    return object && object.active ? (object as T) : undefined;
  }

  /** Tile coordinates -> centre of that tile, in pixels. */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tileCenter(tx, this.tileSize), y: tileCenter(ty, this.tileSize) };
  }

  /** Is the tile under this world position solid? Used for ledge detection. */
  isSolidAt(px: number, py: number): boolean {
    const col = Math.floor(px / this.tileSize);
    const row = Math.floor(py / this.tileSize);
    return this.solidGrid.has(`${col},${row}`);
  }

  private kindAt(x: number, y: number): TileKind | null {
    const row = this.def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(this.def, char);
  }

  private buildTiles(): void {
    const tiles = this.theme.tiles ?? {
      top: TEX.tileGrass,
      fill: TEX.tileDirt,
      oneway: TEX.tileOneway,
    };

    for (let y = 0; y < this.heightTiles; y++) {
      for (let x = 0; x < this.widthTiles; x++) {
        const kind = this.kindAt(x, y);
        if (!kind) continue;

        const px = tileCenter(x, this.tileSize);
        const py = tileCenter(y, this.tileSize);

        switch (kind) {
          case 'solid': {
            this.solidGrid.add(`${x},${y}`);
            const exposedTop = this.kindAt(x, y - 1) !== 'solid';
            this.scene.add.image(px, py, exposedTop ? tiles.top : tiles.fill).setDepth(DEPTH.tiles);
            if (exposedTop) this.decorateTop(x, y);
            break;
          }
          case 'oneway':
            this.scene.add.image(px, py, tiles.oneway).setDepth(DEPTH.oneway);
            break;
          case 'spike':
            this.spawned.push(new Spikes(this.scene, px, py));
            break;
          case 'spring':
            this.spawned.push(new Spring(this.scene, px, py));
            break;
        }
      }
    }
  }

  /**
   * Scenery above an exposed ground tile (the jungle canopy, for example).
   * Purely visual: it has no body and sits behind everything that moves.
   * Only drawn where the whole strip fits in open air.
   */
  private decorateTop(x: number, y: number): void {
    if (this.def.clearings?.some(([from, to]) => x >= from && x <= to)) return;
    const bottom = y * this.tileSize + 6; // tuck the plants into the grass cap

    const strip = this.theme.topDecor;
    if (strip && this.openAbove(x, y, CANOPY_HEIGHT)) {
      this.scene.add
        .image(x * this.tileSize, bottom, strip, x % CANOPY_FRAMES)
        .setOrigin(0, 1)
        .setDepth(DEPTH.tiles - 1);
    }

    // A swaying tree on roughly every third column, picked by a hash of the
    // position so the same level always grows the same forest.
    const tree = this.theme.topTrees;
    const hash = (x * 73856093) ^ (y * 19349663);
    if (tree && Math.abs(hash) % 3 === 0 && this.openAbove(x, y, PALM_HEIGHT)) {
      const palm = this.scene.add
        .image(x * this.tileSize + this.tileSize / 2, bottom, tree)
        .setOrigin(0.5, 1)
        .setFlipX(hash % 2 === 0)
        .setScale(0.85 + (Math.abs(hash) % 5) * 0.08)
        .setDepth(DEPTH.tiles - 2);
      sway(this.scene, palm, 3);
    }
  }

  /** True when the `heightPx` of air above tile (x, y) holds no tiles. */
  private openAbove(x: number, y: number, heightPx: number): boolean {
    const rows = Math.ceil(heightPx / this.tileSize);
    for (let r = 1; r <= rows; r++) {
      const kind = this.kindAt(x, y - r);
      if (kind !== null && kind !== 'spring') return false;
    }
    return true;
  }

  /**
   * One body per contiguous run of tiles, not one per tile. Fewer bodies means
   * fewer collision checks and no "catching" on seams between tiles.
   */
  private buildBodies(): void {
    for (let y = 0; y < this.heightTiles; y++) {
      this.buildRunsInRow(y, 'solid', false);
      this.buildRunsInRow(y, 'oneway', true);
    }
  }

  private buildRunsInRow(y: number, kind: TileKind, oneWay: boolean): void {
    let runStart = -1;

    const close = (endExclusive: number) => {
      if (runStart < 0) return;
      const count = endExclusive - runStart;
      const width = count * this.tileSize;
      const cx = runStart * this.tileSize + width / 2;
      const cy = y * this.tileSize + this.tileSize / 2;

      const rect = this.scene.add.rectangle(cx, cy, width, this.tileSize, 0x000000, 0);
      this.scene.physics.add.existing(rect, true);
      const body = rect.body as Phaser.Physics.Arcade.StaticBody;
      if (oneWay) {
        // Only the top face collides: jump up through it, stand on top.
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
        this.oneways.add(rect);
      } else {
        this.solids.add(rect);
      }
      runStart = -1;
    };

    for (let x = 0; x <= this.widthTiles; x++) {
      const matches = x < this.widthTiles && this.kindAt(x, y) === kind;
      if (matches && runStart < 0) runStart = x;
      if (!matches) close(x);
    }
  }

  private spawnObjects(): void {
    for (const spec of this.def.objects ?? []) {
      // `"unlessFlag": "gunner-down"`: skip once that part of the story is done.
      if (typeof spec.unlessFlag === 'string' && gameState.flags.has(spec.unlessFlag)) continue;
      const world = {
        ...spec,
        x: tileCenter(spec.x, this.tileSize),
        y: tileCenter(spec.y, this.tileSize),
      };

      const object = createEntity(this.scene, world);
      if (!object) continue;
      this.spawned.push(object);
      if (typeof spec.id === 'string') this.byId.set(spec.id, object);

      if (spec.type === 'goal') this.goal = object as Goal;
    }
  }
}
