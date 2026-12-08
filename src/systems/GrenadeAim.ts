import Phaser from 'phaser';
import { bus } from '@/core/EventBus';
import { GRENADE_GRAVITY, Grenade } from '@/entities/combat/Grenade';
import type { Enemy } from '@/entities/Enemy';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

/** How far ahead (and how far up or down) a grenade looks for a target, px. */
const RANGE_X = 560;
const RANGE_Y = 360;
/** The lob peaks this far above the higher of hand and target, so it clears ledges. */
const LOB_CLEARANCE = 70;
/** With nothing to aim at: a fixed lob straight ahead. */
const DEFAULT_ANGLE = 55;
const DEFAULT_SPEED = 520;
/** Rock closer than this in the throw direction counts as "hugging a wall", px. */
const WALL_PROBE = 14;
/** Highest a grenade is lifted over the hero's head to clear that wall, px. */
const OVERHEAD_MAX = 96;

/**
 * Grenades, the same in every level: tap G (or K) and the hero lobs one at the
 * nearest enemy in front of him, high enough to clear ledges and walls. With
 * no enemy in range he throws a standard arc forward. Grenades still bounce
 * off rock and burst on the first enemy they touch (see Grenade).
 */
export class GrenadeAim {
  constructor(private readonly scene: GameScene) {}

  update(time: number, _delta: number): void {
    const player = this.scene.player;
    const pressed = input.consumeGrenade();
    if (!pressed || player.dead || player.frozen) return;
    if (gameState.grenades <= 0) {
      bus.emit('toast', { text: 'No grenades! Pick some up first.' });
      return;
    }
    this.throw(time);
  }

  /** Drop a press made during a cutscene, so it doesn't fire one afterwards. */
  cancel(): void {
    input.consumeGrenade();
  }

  private throw(time: number): void {
    const player = this.scene.player;
    const dir = player.direction;
    const { x, y } = this.releasePoint(dir);
    const target = this.target(x, y, dir);
    const v = target ? lob(x, y, target.x, target.y) : forward(dir);
    if (!gameState.useGrenade()) return;
    new Grenade(this.scene, x, y, v.vx, v.vy);
    player.playThrow(time);
    sfx.swish();
  }

  /**
   * Where the grenade leaves his hand. Pressed against a wall or ledge, he
   * throws it up over his head instead, so it clears the rock rather than
   * bouncing straight back off it.
   */
  private releasePoint(dir: number): { x: number; y: number } {
    const { player, level } = this.scene;
    const x = player.x + dir * 12;
    let y = player.y - 12;
    for (let lift = 0; lift < OVERHEAD_MAX && level.isSolidAt(x + dir * WALL_PROBE, y); lift += 8) y -= 8;
    return { x: level.isSolidAt(x, y) ? player.x : x, y };
  }

  /** The nearest living enemy ahead of the hero, within range. */
  private target(x: number, y: number, dir: number): { x: number; y: number } | undefined {
    let best: { x: number; y: number } | undefined;
    let bestDist = Infinity;
    for (const child of this.scene.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive || !enemy.active) continue;
      const dx = (enemy.x - x) * dir;
      const dy = Math.abs(enemy.y - y);
      if (dx < 10 || dx > RANGE_X || dy > RANGE_Y) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: enemy.x, y: enemy.y };
      }
    }
    return best;
  }
}

/** Velocity for a lob from (x, y) that peaks above both ends and lands on (tx, ty). */
export function lob(x: number, y: number, tx: number, ty: number): { vx: number; vy: number } {
  const apexY = Math.min(y, ty) - LOB_CLEARANCE;
  const vy = -Math.sqrt(2 * GRENADE_GRAVITY * (y - apexY));
  const flight = -vy / GRENADE_GRAVITY + Math.sqrt((2 * (ty - apexY)) / GRENADE_GRAVITY);
  return { vx: (tx - x) / flight, vy };
}

function forward(dir: number): { vx: number; vy: number } {
  const rad = Phaser.Math.DegToRad(DEFAULT_ANGLE);
  return { vx: Math.cos(rad) * DEFAULT_SPEED * dir, vy: -Math.sin(rad) * DEFAULT_SPEED };
}
