import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { holdPhysics, isHeld, releasePhysics } from '@/systems/physicsHold';

/**
 * Makes hits land: a number pops off whatever was hit, a kill pays out its
 * points in gold, and heavy blows and kills freeze the action for a few frames
 * (hit-stop) with a short camera shake.
 */

const HIT_STOP = 'hit-stop';
/** Frozen time, ms. */
const STOP_MS = { heavy: 35, kill: 70, boss: 220 } as const;

export interface HitOutcome {
  /** The hit finished it off. */
  killed?: boolean;
  /** Score paid for the kill, shown in gold. */
  points?: number;
  /** A boss going down: a longer freeze and a bigger shake. */
  boss?: boolean;
}
const POP_RISE = 34;
const POP_MS = 700;

export class HitFeel {
  constructor(private readonly scene: Phaser.Scene) {}

  /**
   * An enemy at (x, y) lost `dealt` health. Heavy hits (2+) and kills get a
   * hit-stop; kills also shake the camera and show their points.
   */
  enemyHit(x: number, y: number, dealt: number, outcome: HitOutcome = {}): void {
    const { killed = false, points = 0, boss = false } = outcome;
    if (dealt > 0)
      this.pop(x, y, `${dealt}`, dealt >= 2 ? '#ffb347' : '#ffffff', dealt >= 2 ? 22 : 18);
    if (killed) {
      if (points > 0) this.pop(x, y - 22, `+${points}`, '#ffd166', 20, 220);
      this.hitStop(boss ? STOP_MS.boss : STOP_MS.kill);
      this.scene.cameras.main.shake(boss ? 320 : 90, boss ? 0.012 : 0.004);
    } else if (dealt >= 2) {
      this.hitStop(STOP_MS.heavy);
    }
  }

  /** The hero lost `amount` health. */
  heroHit(x: number, y: number, amount: number): void {
    if (amount > 0) this.pop(x, y, `-${Math.round(amount)}`, '#ff6b6b', 20);
  }

  private pop(x: number, y: number, text: string, color: string, size: number, delay = 0): void {
    const label = this.scene.add
      .text(x + Phaser.Math.Between(-8, 8), y, text, {
        fontFamily: GAME.FONT,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke: '#0b1118',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 5)
      .setScale(1.5)
      .setAlpha(delay > 0 ? 0 : 1);
    this.scene.tweens.add({ targets: label, scale: 1, alpha: 1, duration: 120, delay });
    this.scene.tweens.add({
      targets: label,
      y: y - POP_RISE,
      alpha: 0,
      duration: POP_MS,
      delay: delay + 140,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  /** Freeze physics for `ms`. Skipped while the world is already stopped. */
  private hitStop(ms: number): void {
    const world = this.scene.physics?.world;
    if (!world || world.isPaused) return;
    holdPhysics(world, HIT_STOP);
    this.scene.time.delayedCall(ms, () => {
      if (isHeld(world, HIT_STOP)) releasePhysics(world, HIT_STOP);
    });
  }
}
