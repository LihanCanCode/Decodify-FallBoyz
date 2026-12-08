import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec, Pose } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
  die: 'player-die',
  shoot: 'player-shoot',
  crouch: 'player-crouch',
  crouchShoot: 'player-crouch-shoot',
  crawl: 'player-crawl',
} as const;

/** Time between shots while fire is held, in ms. */
const FIRE_INTERVAL_MS = 140;
/** How long the shooting pose holds after the last shot, in ms. */
const SHOOT_POSE_MS = 220;
/** How long the hurt animation owns the sprite after a hit, in ms. */
const HURT_POSE_MS = 380;
/** Crawling speed as a fraction of running speed. */
const CRAWL_SPEED = 0.35;

/**
 * The reference character controller.
 *
 * The feel comes from four things working together:
 *   1. acceleration toward a target speed (not instant velocity)
 *   2. a variable-height jump (release early to cut the jump)
 *   3. coyote time (jump shortly after leaving a ledge)
 *   4. a jump buffer (press slightly before landing)
 *
 * All numbers live in src/config/physics.ts and are live-editable with `~`.
 *
 * Want your own hero? Subclass this in src/content/player.ts and override
 * `update()` — see docs/EXTENDING.md.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  private facing = 1;
  private pose: Pose = 'stand';
  private fireCooldown = 0;
  private shootingUntil = 0;
  private hurtUntil = 0;

  /**
   * Called for every shot with the muzzle position and direction (1 or -1).
   * The scene sets this and owns the bullets.
   */
  onFire?: (x: number, y: number, dir: number) => void;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.applyPose('stand', true);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  /** Move so the bottom of the collision box rests at `feetY`. */
  placeFeetAt(x: number, feetY: number): void {
    const box = this.spec.bodies[this.pose];
    const feetBelowCentre = box.offsetY + box.height - this.displayOriginY;
    this.body.reset(x, feetY - feetBelowCentre);
  }

  /** Current pose: standing, kneeling, or crawling flat. */
  get currentPose(): Pose {
    return this.pose;
  }

  /**
   * Resize the collision box for a pose. The box grows and shrinks from the
   * feet, so changing pose never pushes the hero into the floor.
   */
  private applyPose(pose: Pose, force = false): void {
    if (pose === this.pose && !force) return;
    this.pose = pose;
    const box = this.spec.bodies[pose];
    this.body.setSize(box.width, box.height, false);
    this.body.setOffset(box.offsetX, box.offsetY);
  }

  override update(time: number, delta: number): void {
    if (this.dead) {
      // let the body slide to a stop while the death animation plays
      if (this.body.blocked.down) this.body.setVelocityX(this.body.velocity.x * 0.85);
      return;
    }

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- pose ------------------------------------------------------------
    // Hold down on the ground: kneel when still, crawl when moving.
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const low = input.down && onGround;
    this.applyPose(low ? (dir !== 0 ? 'prone' : 'crouch') : 'stand');

    // --- horizontal movement -------------------------------------------
    const speed = this.pose === 'prone' ? CRAWL_SPEED : this.pose === 'crouch' ? 0 : 1;
    const target = dir * TUNING.maxRun * speed;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    // --- jump ------------------------------------------------------------
    // A grounded jump wins. If there is no coyote time left, the subclass gets
    // a chance to spend the press on an air jump instead.
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-TUNING.jumpVelocity);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- shooting --------------------------------------------------------
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    if (input.fire && this.fireCooldown === 0) {
      this.fireCooldown = FIRE_INTERVAL_MS;
      this.shootingUntil = time + SHOOT_POSE_MS;
      const muzzle = this.spec.muzzle[this.pose];
      this.onFire?.(this.x + muzzle.x * this.facing, this.y + muzzle.y, this.facing);
    }
    const shooting = time < this.shootingUntil;

    // --- animation -------------------------------------------------------
    // Highest priority first. Running and jumping have no shooting frames in
    // the art, so the bullets still fly but the body keeps its motion pose.
    const vx = Math.abs(this.body.velocity.x);
    if (time < this.hurtUntil) {
      this.play(PLAYER_ANIM.hurt, true);
    } else if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (this.pose === 'prone') {
      this.play(PLAYER_ANIM.crawl, true);
    } else if (this.pose === 'crouch') {
      this.play(shooting ? PLAYER_ANIM.crouchShoot : PLAYER_ANIM.crouch, true);
    } else if (vx > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else if (shooting) {
      this.play(PLAYER_ANIM.shoot, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
  }

  /** A stomp bounce. Refills the jump so chaining feels good. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  /**
   * Extension hook for extra air jumps.
   *
   * The default does nothing. Override it in a `Player` subclass, apply your
   * own upward velocity, and return `true` when you have handled the press.
   * See docs/CHALLENGES.md, challenge 8.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
  }

  /**
   * Take a hit. Returns false when still invulnerable (nothing happened).
   */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    this.hurtUntil = time + HURT_POSE_MS;
    this.applyPose('stand');
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => this.clearTint());
    return true;
  }

  /**
   * Death: the hero is knocked back, plays the fall-and-collapse animation,
   * lies still for a moment, then fades. The scene decides when to restart.
   */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.applyPose('stand');
    this.setAlpha(1);
    this.body.setVelocity(-this.facing * 110, -240);
    this.play(PLAYER_ANIM.die, true);

    this.setTint(0xff9a9a);
    this.scene.time.delayedCall(160, () => this.clearTint());

    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE_KEY + PLAYER_ANIM.die, () => {
      this.scene.tweens.add({ targets: this, alpha: 0, delay: 350, duration: 400 });
    });
  }
}
