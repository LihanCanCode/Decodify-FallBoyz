import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import { approach } from '@/utils/math';
import type { BodyBox, PlayerSpec, Pose } from '@/content/player';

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
  walk: 'player-walk',
  strike: 'player-strike',
  aim: 'player-aim',
  crouchStrike: 'player-crouch-strike',
} as const;

export type PlayerAnimName = keyof typeof PLAYER_ANIM;
type AnimName = PlayerAnimName;

/** Punch: time between punches, how long the pose holds, lunge speed. */
const STRIKE_COOLDOWN_MS = 300;
const STRIKE_POSE_MS = 220;
const STRIKE_LUNGE = 170;
/** Below this fraction of top speed the hero walks instead of running. */
const WALK_FRACTION = 0.45;

/** Time between shots while fire is held, in ms. */
const FIRE_INTERVAL_MS = 140;
/** How long the shooting pose holds after the last shot, in ms. */
const SHOOT_POSE_MS = 220;
/** How long the hurt animation owns the sprite after a hit, in ms. */
const HURT_POSE_MS = 380;
/** Crawling speed as a fraction of running speed. */
const CRAWL_SPEED = 0.35;
/** Gun length: the muzzle swings around a shoulder this far behind it, px. */
const GUN_REACH = 26;
/** Mouse aim limits, radians above (+) / below (-) horizontal. */
const AIM_LIMIT = { up: 1.45, down: -1.2, proneUp: 0.25, proneDown: -0.25 } as const;
/** The body leans into the aim by this fraction of the aim angle. */
const AIM_LEAN = 0.18;
/** Overlap (px) a pose change may make with a wall; physics pushes this much back out. */
const POSE_SLOP = 2;

type SolidBody = Phaser.Physics.Arcade.Body | Phaser.Physics.Arcade.StaticBody;

/** The physics bodies inside a collider's object: a sprite, a group or an array of them. */
function collectBodies(object: unknown, into: SolidBody[]): void {
  if (Array.isArray(object)) {
    for (const item of object) collectBodies(item, into);
    return;
  }
  if (object instanceof Phaser.GameObjects.Group) {
    for (const child of object.getChildren()) collectBodies(child, into);
    return;
  }
  const body = (object as { body?: unknown } | null)?.body;
  if (body instanceof Phaser.Physics.Arcade.Body || body instanceof Phaser.Physics.Arcade.StaticBody) {
    into.push(body);
  }
}

/** One-way ledges only stop you from above: standing up under one is fine. */
function isOneWay(body: SolidBody): boolean {
  const c = body.checkCollision;
  return c.none || (!c.down && !c.left && !c.right);
}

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

  /** Current sheet + weapon. Changes when he picks up a knife (`equip`). */
  spec: PlayerSpec;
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
   * Called for every shot with the muzzle position, direction (1 or -1) and
   * the angle above horizontal in radians (0 unless mouse aiming is on;
   * negative aims down). The scene sets this and owns the bullets.
   */
  onFire?: (x: number, y: number, dir: number, angle: number) => void;
  /** Called when a punch lands its active frame. */
  onStrike?: (dir: number) => void;

  /** `melee`: F throws a punch (the hero has no gun). `rifle` would shoot. */
  loadout: 'rifle' | 'melee' = 'melee';
  /** Cutscenes freeze the hero: no input, he just stands. */
  frozen = false;
  /** Set while a grenade is being aimed: the hero kneels and holds still. */
  aiming = false;
  private firePrev = false;
  private strikeUntil = 0;
  private strikeAnim: AnimName = 'strike';

  /** Short dotted sight line from the muzzle toward the mouse. */
  private aimGuide: Phaser.GameObjects.Graphics;
  /**
   * Mouse aiming (rifle only) is off by default: F fires straight ahead. A
   * level script switches it on for one scene with `setMouseAim(true)` (the
   * Labib gunship fight); it takes over the first time the mouse moves or
   * clicks.
   */
  private mouseAimEnabled = false;
  private mouseAim = false;
  private lastPointer: { x: number; y: number } | null = null;
  /** Current aim, radians above horizontal. */
  private aimAngle = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.applyPose('stand', true);
    this.body.setCollideWorldBounds(false);
    this.play(this.anim('idle'));

    this.aimGuide = scene.add.graphics().setDepth(DEPTH.player + 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.aimGuide.destroy());
  }

  /** Drop the aim lean and sight line (cutscenes call this). */
  clearAim(): void {
    this.rotation = 0;
    this.aimGuide.clear();
  }

  /** Turn mouse aiming (and the crosshair cursor) on or off. */
  setMouseAim(enabled: boolean): void {
    this.mouseAimEnabled = enabled;
    this.mouseAim = false;
    this.lastPointer = null;
    this.aimAngle = 0;
    this.clearAim();
    this.scene.input.setDefaultCursor(enabled ? 'crosshair' : 'default');
  }

  /** The shoulder the gun swings around, in world px. */
  private shoulderPoint(): { x: number; y: number } {
    const muzzle = this.spec.muzzle[this.pose];
    return { x: this.x + (muzzle.x - GUN_REACH) * this.facing, y: this.y + muzzle.y };
  }

  /** Where the next shot leaves the gun, in world px (the spec muzzle at angle 0). */
  private muzzlePoint(): { x: number; y: number } {
    const shoulder = this.shoulderPoint();
    return {
      x: shoulder.x + Math.cos(this.aimAngle) * GUN_REACH * this.facing,
      y: shoulder.y - Math.sin(this.aimAngle) * GUN_REACH,
    };
  }

  /**
   * Mouse aiming: track the cursor in world space, turn to face it when
   * standing or firing, and work out the aim angle. Returns true while the
   * left mouse button is held (click to fire).
   */
  private updateAim(moveDir: number, wantsToFire: boolean): boolean {
    if (!this.mouseAimEnabled) {
      this.aimAngle = 0;
      return false;
    }
    const pointer = this.scene.input.activePointer;
    if (pointer.wasTouch) return false; // touch uses the on-screen buttons
    const moved =
      this.lastPointer !== null &&
      (pointer.x !== this.lastPointer.x || pointer.y !== this.lastPointer.y);
    this.lastPointer = { x: pointer.x, y: pointer.y };
    if (moved) this.mouseAim = true;
    const clicking = pointer.isDown && pointer.leftButtonDown();
    if (clicking) this.mouseAim = true;
    if (!this.mouseAim) {
      this.aimAngle = 0;
      return false;
    }

    const target = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const towardX = target.x - this.x;
    if ((moveDir === 0 || wantsToFire || clicking) && Math.abs(towardX) > 6) {
      this.facing = Math.sign(towardX);
      this.setFlipX(this.facing < 0);
    }
    const shoulder = this.shoulderPoint();
    const angle = Math.atan2(shoulder.y - target.y, Math.abs(target.x - shoulder.x));
    const prone = this.pose === 'prone';
    this.aimAngle = Phaser.Math.Clamp(
      angle,
      prone ? AIM_LIMIT.proneDown : AIM_LIMIT.down,
      prone ? AIM_LIMIT.proneUp : AIM_LIMIT.up,
    );
    return clicking;
  }

  private drawAimGuide(): void {
    this.aimGuide.clear();
    if (!this.mouseAim || this.dead) return;
    const start = this.muzzlePoint();
    const dx = Math.cos(this.aimAngle) * this.facing;
    const dy = -Math.sin(this.aimAngle);
    for (let i = 1; i <= 5; i++) {
      const d = 6 + i * 10;
      this.aimGuide.fillStyle(0xffe08a, 0.8 - i * 0.13);
      this.aimGuide.fillCircle(start.x + dx * d, start.y + dy * d, 1.8);
    }
  }

  /**
   * This sheet's key for an animation, e.g. `run` -> `pknife-run`. Cutscenes
   * should play the hero through this, so they follow whatever he holds.
   */
  animKey(name: AnimName): string {
    return PLAYER_ANIM[name].replace(/^player-/, `${this.spec.animPrefix}-`);
  }

  private anim(name: AnimName): string {
    return this.animKey(name);
  }

  /** Swap sheet and weapon (e.g. fists -> knife), keeping his feet where they are. */
  equip(spec: PlayerSpec): void {
    if (spec === this.spec) return;
    const feetY = this.body.bottom;
    this.spec = spec;
    this.setTexture(spec.texture, spec.anims.idle[0] ?? 0);
    this.applyPose(this.pose, true);
    this.placeFeetAt(this.x, feetY);
    this.play(this.anim('idle'), true);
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
   *
   * A box must never open up inside something solid: Arcade physics only
   * pushes a body out of an overlap a few px deep, so a crawl box that widens
   * into sandbags, or a standing box that grows into a low rock, would let
   * the hero walk straight through it. A wider box slides away from a wall it
   * would cut into; if there is still no room, the hero keeps his pose (he
   * stays flat under a low rock until he crawls out).
   */
  private applyPose(pose: Pose, force = false): void {
    if (pose === this.pose && !force) return;
    const box = this.spec.bodies[pose];
    if (!force) {
      const shift = this.roomFor(box);
      if (shift === null) return;
      this.x += shift;
    }
    this.pose = pose;
    this.body.setSize(box.width, box.height, false);
    this.body.setOffset(box.offsetX, box.offsetY);
  }

  /**
   * Horizontal nudge (px) that lets `box` fit without cutting into anything
   * solid: 0 if it fits where it is, null if it fits nowhere nearby.
   */
  private roomFor(box: BodyBox): number | null {
    const solids = this.solidBodies();
    if (this.boxFits(box, 0, solids)) return 0;
    const grow = Math.max(0, (box.width - this.body.width) / 2) + POSE_SLOP;
    if (grow <= POSE_SLOP) return null;
    for (const shift of [-grow, grow]) {
      if (this.boxFits(box, shift, solids)) return shift;
    }
    return null;
  }

  private boxFits(box: BodyBox, shiftX: number, solids: SolidBody[]): boolean {
    // Offsets are measured from the frame's top-left, which moves with the sprite.
    const left = this.body.x - this.body.offset.x + box.offsetX + shiftX + POSE_SLOP;
    const top = this.body.y - this.body.offset.y + box.offsetY + POSE_SLOP;
    const right = left + box.width - POSE_SLOP * 2;
    const bottom = top + box.height - POSE_SLOP * 2;
    return !solids.some(
      (b) => left < b.right && right > b.left && top < b.bottom && bottom > b.top,
    );
  }

  /** Every enabled body the hero collides with (not overlap triggers, not one-way ledges). */
  private solidBodies(): SolidBody[] {
    const found: SolidBody[] = [];
    for (const collider of this.scene.physics.world.colliders.getActive()) {
      if (collider.overlapOnly) continue;
      const other =
        collider.object1 === this ? collider.object2 : collider.object2 === this ? collider.object1 : null;
      if (other) collectBodies(other, found);
    }
    return found.filter((b) => b !== this.body && b.enable && !isOneWay(b));
  }

  override update(time: number, delta: number): void {
    if (this.dead) {
      this.clearAim();
      // let the body slide to a stop while the death animation plays
      if (this.body.blocked.down) this.body.setVelocityX(this.body.velocity.x * 0.85);
      return;
    }

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    // Frozen (cutscene) or aiming a grenade: no walking, no jumping.
    if (this.frozen || this.aiming) {
      this.clearAim();
      input.consumeJump();
      this.applyPose('stand');
      this.body.setVelocityX(approach(this.body.velocity.x, 0, TUNING.runDecel * dt));
      if (this.aiming) {
        const turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (turn !== 0) {
          this.facing = turn;
          this.setFlipX(turn < 0);
        }
      }
      if (!onGround) this.play(this.body.velocity.y < 0 ? this.anim('jump') : this.anim('fall'), true);
      else if (time < this.strikeUntil) this.play(this.anim(this.strikeAnim), true);
      else this.play(this.aiming ? this.anim('aim') : this.anim('idle'), true);
      this.setAlpha(1);
      this.firePrev = input.fire;
      return;
    }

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
        sfx.jump();
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
        sfx.jump();
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- shooting / striking -------------------------------------------
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    const firePressed = input.fire && !this.firePrev;
    this.firePrev = input.fire;
    // Rifle: F / J / X fires straight ahead. Where a level turns mouse aiming
    // on, the left mouse button fires too and every shot goes toward the mouse.
    const clickFire = this.loadout === 'rifle' ? this.updateAim(dir, input.fire) : false;
    if (this.loadout === 'melee') {
      if (firePressed && this.fireCooldown === 0) this.strike(time, onGround);
    } else if ((input.fire || clickFire) && this.fireCooldown === 0) {
      this.fireCooldown = FIRE_INTERVAL_MS;
      this.shootingUntil = time + SHOOT_POSE_MS;
      const muzzle = this.muzzlePoint();
      this.onFire?.(muzzle.x, muzzle.y, this.facing, this.aimAngle);
    }
    const shooting = time < this.shootingUntil;
    // No aiming frames in the art: lean into the aim a touch, show a sight line.
    const lean = Phaser.Math.Clamp(this.aimAngle, -0.8, 0.9) * AIM_LEAN;
    this.rotation = time >= this.hurtUntil ? -lean * this.facing : 0;
    this.drawAimGuide();

    // --- animation -------------------------------------------------------
    // Highest priority first. Running and jumping have no shooting frames in
    // the art, so the bullets still fly but the body keeps its motion pose.
    const vx = Math.abs(this.body.velocity.x);
    if (time < this.hurtUntil) {
      this.play(this.anim('hurt'), true);
    } else if (time < this.strikeUntil) {
      this.play(this.anim(this.strikeAnim), true);
    } else if (!onGround) {
      this.play(this.body.velocity.y < 0 ? this.anim('jump') : this.anim('fall'), true);
    } else if (this.pose === 'prone') {
      this.play(this.anim('crawl'), true);
    } else if (this.pose === 'crouch') {
      this.play(shooting ? this.anim('crouchShoot') : this.anim('crouch'), true);
    } else if (vx > 18) {
      this.play(vx < TUNING.maxRun * WALK_FRACTION ? this.anim('walk') : this.anim('run'), true);
    } else if (shooting) {
      this.play(this.anim('shoot'), true);
    } else {
      this.play(this.anim('idle'), true);
    }

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
  }

  /**
   * Punch or knife slash: a short lunge, then the scene checks what it hit.
   * Kneeling with a knife it is a low stab instead, without standing up.
   */
  private strike(time: number, onGround: boolean): void {
    this.fireCooldown = STRIKE_COOLDOWN_MS;
    this.strikeUntil = time + STRIKE_POSE_MS;
    const low = this.pose !== 'stand' && onGround && this.spec.anims.crouchStrike;
    this.strikeAnim = low ? 'crouchStrike' : 'strike';
    if (!low) {
      this.applyPose('stand');
      if (onGround) this.body.setVelocityX(this.facing * STRIKE_LUNGE);
    }
    this.play(this.anim(this.strikeAnim), false);
    // the blow lands on the second frame, a beat after the button
    this.scene.time.delayedCall(60, () => {
      if (!this.dead) this.onStrike?.(this.facing);
    });
  }

  /** Throw pose after a grenade leaves the hand. */
  playThrow(time: number): void {
    this.strikeUntil = time + STRIKE_POSE_MS;
    this.strikeAnim = 'strike';
    this.play(this.anim('strike'), false);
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
    this.play(this.anim('hurt'), true);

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
    this.play(this.anim('die'), true);

    this.setTint(0xff9a9a);
    this.scene.time.delayedCall(160, () => this.clearTint());

    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE_KEY + this.anim('die'), () => {
      this.scene.tweens.add({ targets: this, alpha: 0, delay: 350, duration: 400 });
    });
  }
}
