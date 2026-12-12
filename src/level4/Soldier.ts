import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { SHEETS, type SoldierAnim } from '@/content/characters';
import { gameState } from '@/systems/GameState';
import type { Damageable, HitKind, L4Context } from '@/level4/types';

/** Feet sit this many px below the sprite centre in a 72 px frame. */
const FEET_BELOW_CENTRE = 35;

export interface SoldierOptions {
  hp: number;
  points: number;
  tint?: number;
  scale?: number;
  /** Spritesheet; defaults to the armed enemy. */
  sheet?: string;
  /** Collision box in frame pixels (defaults fit the 88x72 soldier frames). */
  body?: { width: number; height: number; offsetX: number; offsetY: number };
  /** Distance from the frame centre down to the feet, in frame pixels. */
  feetBelowCentre?: number;
}

/**
 * Base for every Level 4 enemy: health, hit flash, death animation, facing,
 * and small helpers for distance and ledges. Subclasses implement `tick`.
 */
export abstract class Soldier extends Phaser.Physics.Arcade.Sprite implements Damageable {
  declare body: Phaser.Physics.Arcade.Body;

  alive = true;
  hp: number;
  readonly maxHp: number;
  protected facing = -1;
  private readonly points: number;
  private readonly baseTint: number | undefined;
  protected readonly sheet: string;

  constructor(
    protected readonly ctx: L4Context,
    x: number,
    feetY: number,
    options: SoldierOptions,
  ) {
    super(ctx.scene, x, feetY, options.sheet ?? SHEETS.enemy, 0);
    this.sheet = options.sheet ?? SHEETS.enemy;
    this.hp = options.hp;
    this.maxHp = options.hp;
    this.points = options.points;
    this.baseTint = options.tint;

    ctx.scene.add.existing(this);
    ctx.scene.physics.add.existing(this);
    const scale = options.scale ?? 1;
    this.setScale(scale).setDepth(DEPTH.enemies);
    this.y = feetY - (options.feetBelowCentre ?? FEET_BELOW_CENTRE) * scale;
    const box = options.body ?? { width: 22, height: 46, offsetX: 33, offsetY: 24 };
    this.body.setSize(box.width, box.height).setOffset(box.offsetX, box.offsetY);
    if (options.tint !== undefined) this.setTint(options.tint);
    ctx.combat.enemies.add(this);
    this.playAnim('idle');
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.alive) return;
    if (this.ctx.frozen()) {
      this.body.setVelocityX(0);
      if (this.idleWhenFrozen()) this.playAnim('idle');
      return;
    }
    this.tick(time, delta);
    this.setFlipX(this.facing < 0);
  }

  protected abstract tick(time: number, delta: number): void;

  /** Whether to fall back to the idle pose while a cutscene runs. */
  protected idleWhenFrozen(): boolean {
    return true;
  }

  damage(amount: number, _fromX: number, _kind: HitKind): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    this.flash();
    if (this.hp <= 0) this.die();
    this.ctx.onEnemyHit(this, amount, { killed: !this.alive, points: this.points });
    return true;
  }

  protected die(): void {
    this.alive = false;
    this.body.setVelocity(0, 0);
    this.body.setAllowGravity(false);
    this.body.checkCollision.none = true;
    this.clearTint();
    if (this.baseTint !== undefined) this.setTint(this.baseTint);
    this.play(`${this.sheet}-death`);
    gameState.addScore(this.points);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: 1100,
      duration: 500,
      onComplete: () => this.destroy(),
    });
  }

  protected flash(): void {
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (!this.active) return;
      this.clearTint();
      if (this.baseTint !== undefined) this.setTint(this.baseTint);
    });
  }

  protected playAnim(anim: SoldierAnim): void {
    this.play(`${this.sheet}-${anim}`, true);
  }

  protected heroDx(): number {
    return this.ctx.player.x - this.x;
  }

  protected heroDy(): number {
    return Math.abs(this.ctx.player.y - this.y);
  }

  protected faceHero(): void {
    this.facing = this.heroDx() < 0 ? -1 : 1;
  }

  /** Is there floor one step ahead? Keeps walkers from running off ledges. */
  protected groundAhead(dir: number): boolean {
    return this.ctx.level.isSolidAt(this.x + dir * 18, this.body.bottom + 6);
  }

  protected muzzle(): { x: number; y: number } {
    return { x: this.x + this.facing * 38 * this.scaleX, y: this.y + 2 * this.scaleY };
  }
}

/** A quick white crescent in front of a fighter: the knife swipe. */
export function slashFx(
  scene: Phaser.Scene,
  x: number,
  y: number,
  dir: number,
  color = 0xffffff,
): void {
  const g = scene.add.graphics().setDepth(DEPTH.effects);
  g.lineStyle(4, color, 0.95);
  g.beginPath();
  g.arc(x, y, 26, dir > 0 ? -1.2 : Math.PI - 1.2, dir > 0 ? 1.2 : Math.PI + 1.2, false);
  g.strokePath();
  scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
}
