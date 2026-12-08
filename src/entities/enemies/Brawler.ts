import Phaser from 'phaser';
import { KNIFER, kniferAnim, kniferFrame, type KniferAnim } from '@/content/knifer';
import { Enemy } from '@/entities/Enemy';
import { fitSoldier, tileFloor } from '@/entities/soldierBody';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

type State = 'patrol' | 'chase' | 'windup' | 'strike' | 'aim' | 'throw' | 'recover' | 'stagger';

/** How far a knifer notices the hero, px. */
const SIGHT_X = 270;
const SIGHT_Y = 60;
/** Distance at which it stops chasing and winds up a stab, px. */
const REACH = 46;
const WINDUP_MS = 400;
const STRIKE_MS = 180;
const RECOVER_MS = 600;
const STAGGER_MS = 380;
const PATROL_SPEED = 46;
const CHASE_SPEED = 108;

/** Knife throw: only from this far, with this tell, and this often. */
const THROW_MIN_X = 120;
const THROW_AIM_MS = 520;
const THROW_RELEASE_MS = 90; // the slash frame, then the knife leaves the hand
const THROW_FOLLOW_MS = 260;
const THROW_COOLDOWN_MS = 2300;
/** Knives fly at head height: above a crouching hero, into a standing one. */
const KNIFE_HEIGHT = 41;

/**
 * Kukichin Bahini knife fighter: no gun.
 *
 * Patrols until the hero is in sight. From range it raises the knife and
 * flashes (the tell), then throws it flat at head height: crouch (S) under
 * it, jump it, or close the gap. Up close it flashes and lunges with a stab;
 * only that lunge hurts, so a sharp player can punch first or back off.
 * Three punches, a stomp, a mine or a grenade put it down.
 */
export class Brawler extends Enemy {
  private dir = -1;
  private mode: State = 'patrol';
  private modeUntil = 0;
  private struck = false;
  private released = false;
  private nextThrowAt = 0;
  private lastHitDir = 1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, KNIFER.texture, kniferFrame('idle'));
    fitSoldier(this, x, tileFloor(y), { width: KNIFER.frameWidth, height: KNIFER.frameHeight });
    this.hp = 3;
    this.points = 150;
    this.contactDamage = false;
    // don't open with a throw the instant the hero walks into view
    this.nextThrowAt = scene.time.now + 900;
    this.loop('walk');
    scene.groups.enemies.add(this);
  }

  private get game(): GameScene {
    return this.scene as GameScene;
  }

  private enter(state: State, time: number, ms = 0): void {
    this.mode = state;
    this.modeUntil = time + ms;
    this.clearTint();
  }

  private loop(anim: KniferAnim): void {
    this.play(kniferAnim(anim), true);
  }

  /** The warning flicker before a stab or a throw. */
  private flicker(time: number): void {
    if (Math.floor(time / 70) % 2) this.setTintFill(0xffffff);
    else this.clearTint();
  }

  /** No floor one step ahead: do not walk off it. */
  private ledgeAhead(): boolean {
    const level = this.game.level;
    const aheadX = this.x + this.dir * (this.body.halfWidth + 6);
    return !level.isSolidAt(aheadX, this.body.bottom + 4);
  }

  /** An armed mine right in front: patrols steer clear (a chase does not look). */
  private mineAhead(): boolean {
    const aheadX = this.x + this.dir * 26;
    for (const child of this.game.groups.mines.getChildren()) {
      const mine = child as Phaser.Physics.Arcade.Sprite;
      if (Math.abs(mine.x - aheadX) < 16 && Math.abs(mine.y - this.body.bottom) < 24) return true;
    }
    return false;
  }

  protected tick(time: number, _delta: number): void {
    const game = this.game;
    const player = game.player;

    if (game.inCutscene) {
      this.setVelocityX(0);
      this.clearTint();
      this.loop('idle');
      return;
    }

    const dx = player.x - this.x;
    const dy = player.body.bottom - this.body.bottom;
    const sees = !player.dead && Math.abs(dx) < SIGHT_X && Math.abs(dy) < SIGHT_Y;

    switch (this.mode) {
      case 'stagger':
        if (time >= this.modeUntil) this.enter('chase', time);
        return;

      // ---- close range: flash, then a low lunging stab
      case 'windup':
        this.setVelocityX(0);
        this.flicker(time);
        if (time >= this.modeUntil) {
          this.enter('strike', time, STRIKE_MS);
          this.struck = false;
          this.stop();
          this.setFrame(kniferFrame('stab', 1));
          this.setVelocityX(this.dir * 200);
          sfx.swish();
        }
        return;

      case 'strike':
        if (!this.struck && Math.abs(dx) < REACH + 16 && Math.abs(dy) < 40 && Math.sign(dx) === this.dir) {
          this.struck = true;
          game.strikePlayer(this.x);
        }
        if (time >= this.modeUntil) {
          this.setVelocityX(0);
          this.enter('recover', time, RECOVER_MS);
          this.setFrame(kniferFrame('stab', 2));
        }
        return;

      // ---- range: knife up and flashing, then thrown flat
      case 'aim':
        this.setVelocityX(0);
        this.flicker(time);
        if (time >= this.modeUntil) {
          this.enter('throw', time, THROW_RELEASE_MS + THROW_FOLLOW_MS);
          this.released = false;
          this.setFrame(kniferFrame('throw', 1));
          sfx.swish();
        }
        return;

      case 'throw':
        if (!this.released && time >= this.modeUntil - THROW_FOLLOW_MS) {
          this.released = true;
          this.setFrame(kniferFrame('throw', 2));
          game.spawnThrownKnife(this.x + this.dir * 22, this.body.bottom - KNIFE_HEIGHT, this.dir);
        }
        if (time >= this.modeUntil) {
          this.nextThrowAt = time + THROW_COOLDOWN_MS;
          this.enter('recover', time, RECOVER_MS);
          this.setFrame(kniferFrame('throw', 3));
        }
        return;

      case 'recover':
        this.setVelocityX(0);
        if (time >= this.modeUntil) this.enter(sees ? 'chase' : 'patrol', time);
        return;

      default:
        break;
    }

    if (sees) {
      this.mode = 'chase';
      this.dir = Math.sign(dx) || this.dir;
      this.setFlipX(this.dir < 0);
      const level = Math.abs(dy) < 40;
      if (Math.abs(dx) < REACH && level) {
        this.enter('windup', time, WINDUP_MS);
        this.stop();
        this.setFrame(kniferFrame('stab', 0));
        return;
      }
      if (Math.abs(dx) > THROW_MIN_X && level && time >= this.nextThrowAt && this.body.blocked.down) {
        this.enter('aim', time, THROW_AIM_MS);
        this.stop();
        this.setFrame(kniferFrame('throw', 0));
        return;
      }
      if (this.ledgeAhead()) {
        this.setVelocityX(0);
        this.loop('idle');
      } else {
        this.setVelocityX(this.dir * CHASE_SPEED);
        this.loop('run');
      }
      return;
    }

    // patrol: walk, turn at walls, ledges and mines
    this.mode = 'patrol';
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    if (this.ledgeAhead() || this.mineAhead()) this.dir *= -1;
    this.setVelocityX(this.dir * PATROL_SPEED);
    this.setFlipX(this.dir < 0);
    this.loop('walk');
  }

  protected override onHurt(fromDir: number): void {
    this.lastHitDir = fromDir;
    this.enter('stagger', this.scene.time.now, STAGGER_MS);
    this.setVelocity(fromDir * 230, -150);
    this.play(kniferAnim('hurt'), true);
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => this.alive && this.clearTint());
  }

  override takeHit(fromDir: number, damage = 1): void {
    this.lastHitDir = fromDir;
    super.takeHit(fromDir, damage);
  }

  /** Falls with the painted death animation (the knife flies), lies still, fades. */
  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.clearTint();
    this.setVelocity(this.lastHitDir * 120, -120);
    this.play(kniferAnim('die'), true);
    this.emit('defeated', this);
    this.game.onKniferDown(this.x, this.body.bottom);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.body.setVelocityX(0);
      this.scene.tweens.add({
        targets: this,
        alpha: 0,
        delay: 500,
        duration: 500,
        onComplete: () => this.destroy(),
      });
    });
  }
}
