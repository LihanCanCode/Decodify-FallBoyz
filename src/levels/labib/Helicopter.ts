import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';
import { GUNSHIP_SIZE, LABIB_TEX } from './assets';

export const GUNSHIP_MAX_HP = 48;

/** Pixel layout of the gunship texture (nose facing left). */
const BODY = { width: 108, height: 46, offsetX: 8, offsetY: 16 } as const;
const MUZZLE = { x: -82, y: 12 } as const;
const MAST_X = -24;

/**
 * Hover heights, relative to the arena floor. At LOW the skids sit in the
 * hero's straight line of fire; HIGH passes need diagonal (aim-up) shots.
 */
const HIGH_ABOVE_GROUND = 240;
const LOW_ABOVE_GROUND = 58;
const PARK_MARGIN = 130;
/** Only come down for a gun duel when at least this far from the hero, px. */
const MIN_DUEL_RANGE = 300;
/** Bursts are aimed, but never steeper than this below/above level, radians. */
const MAX_AIM_DOWN = 0.6;
const MAX_AIM_UP = 0.35;
/** Small spread between the rounds of one burst, radians. */
const BURST_SPREAD = 0.04;

type State =
  'waiting' | 'entering' | 'idle' | 'strafe' | 'descend' | 'gun' | 'ascend' | 'dying' | 'dead';

export interface GunshipArena {
  /** Inner edges of the arena and its floor, in px. */
  left: number;
  right: number;
  groundY: number;
}

/**
 * Kukichin Bahini gunship boss.
 *
 * Loop: a high pass across the whole landing zone dropping bombs (the time
 * to shoot it diagonally), then, if it ended up far from the hero, drop low
 * and fire three telegraphed bursts aimed where the hero stood when the "!"
 * appeared (keep moving or get behind sandbags), climb, repeat. At half
 * health it smokes and speeds up. Moves kinematically (the body follows the sprite), so the fight
 * is fully scripted and fair.
 *
 * The director owns bullets and bombs: this class only says where to spawn.
 */
export class Helicopter extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  hp = GUNSHIP_MAX_HP;
  arena!: GunshipArena;

  /** One round from the chin gun: muzzle position and unit direction. */
  onShoot?: (x: number, y: number, dirX: number, dirY: number) => void;
  onBomb?: (x: number, y: number) => void;
  onPhaseTwo?: () => void;
  onDestroyed?: (x: number, y: number) => void;

  private mode: State = 'waiting';
  private rotor: Phaser.GameObjects.Image;
  private warn: Phaser.GameObjects.Text;
  private smoke?: Phaser.GameObjects.Particles.ParticleEmitter;
  private target = { x: 0, y: 0 };
  private speed = 0;
  private bursts = 0;
  private nextActionAt = 0;
  private nextBombAt = 0;
  private telegraphUntil = 0;
  private hero = { x: 0, y: 0 };
  /** Angle of the next burst, locked in when its warning starts. */
  private burstAngle = 0;
  private lastX = 0;
  private bobTime = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, LABIB_TEX.gunship);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies + 1);
    this.body.setAllowGravity(false);
    this.body.moves = false;
    this.body.setSize(BODY.width, BODY.height, false);
    this.rotor = scene.add.image(x, y, LABIB_TEX.rotor).setDepth(DEPTH.enemies + 2);
    this.warn = scene.add
      .text(x, y, '!', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ff4a5a',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects)
      .setVisible(false);
    this.setVisible(false);
    this.body.enable = false;
    this.face(-1);

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.rotor.destroy();
      this.warn.destroy();
      this.smoke?.destroy();
    });
  }

  get phaseTwo(): boolean {
    return this.hp <= GUNSHIP_MAX_HP / 2;
  }

  /** Shootable whenever it is in the fight. */
  get vulnerable(): boolean {
    return ['idle', 'strafe', 'descend', 'gun', 'ascend'].includes(this.mode);
  }

  /** Touching it hurts only while it hovers low. */
  get dangerous(): boolean {
    return this.vulnerable && this.y > this.lowY - 30;
  }

  get alive(): boolean {
    return this.mode !== 'dying' && this.mode !== 'dead';
  }

  private get highY(): number {
    return this.arena.groundY - HIGH_ABOVE_GROUND;
  }

  private get lowY(): number {
    return this.arena.groundY - LOW_ABOVE_GROUND;
  }

  /** Fly in from off-screen right and hold position until `engage()`. */
  enter(arena: GunshipArena): void {
    this.arena = arena;
    this.setPosition(arena.right + 420, this.highY - 80);
    this.lastX = this.x;
    this.setVisible(true);
    this.body.enable = true;
    this.moveTo((arena.left + arena.right) / 2 + 120, this.highY, 260);
    this.mode = 'entering';
  }

  /** Start attacking. */
  engage(time: number, heroX: number): void {
    this.mode = 'strafe';
    this.nextBombAt = time + 900;
    // First pass heads for the hero's side, so it flies right over him.
    const mid = (this.arena.left + this.arena.right) / 2;
    const near = heroX < mid ? this.arena.left + PARK_MARGIN : this.arena.right - PARK_MARGIN;
    this.moveTo(near, this.highY, this.cruise);
  }

  /** Parking spot on the side of the arena away from the hero, so the gun duel is at range. */
  private farSide(heroX: number): number {
    const mid = (this.arena.left + this.arena.right) / 2;
    return heroX < mid ? this.arena.right - PARK_MARGIN : this.arena.left + PARK_MARGIN;
  }

  /** The other end of the arena: a full pass that crosses over the hero. */
  private otherSide(): number {
    const mid = (this.arena.left + this.arena.right) / 2;
    return this.x < mid ? this.arena.right - PARK_MARGIN : this.arena.left + PARK_MARGIN;
  }

  /** One bullet hit. Returns true if it counted. */
  hit(): boolean {
    if (!this.vulnerable) return false;
    this.hp -= 1;
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(50, () => this.clearTint());
    if (this.hp === Math.floor(GUNSHIP_MAX_HP / 2)) this.startSmoking();
    if (this.hp <= 0) this.die();
    return true;
  }

  private get cruise(): number {
    return this.phaseTwo ? 300 : 230;
  }

  private moveTo(x: number, y: number, speed: number): void {
    this.target = { x, y };
    this.speed = speed;
  }

  /** Step toward the target. True once there. */
  private step(dt: number): boolean {
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const dist = Math.hypot(dx, dy);
    const move = this.speed * dt;
    if (dist <= move) {
      this.x = this.target.x;
      this.y = this.target.y;
      return true;
    }
    this.x += (dx / dist) * move;
    this.y += (dy / dist) * move;
    return false;
  }

  private face(dir: number): void {
    this.setFlipX(dir > 0);
    const offsetX = dir > 0 ? GUNSHIP_SIZE.width - BODY.offsetX - BODY.width : BODY.offsetX;
    this.body.setOffset(offsetX, BODY.offsetY);
  }

  private get facing(): number {
    return this.flipX ? 1 : -1;
  }

  tick(time: number, delta: number, hero: { x: number; y: number }): void {
    if (this.mode === 'waiting' || this.mode === 'dead') return;
    this.hero = hero;
    const heroX = hero.x;
    const dt = Math.min(delta, 40) / 1000;
    const arrived = this.mode === 'dying' ? false : this.step(dt);

    switch (this.mode) {
      case 'entering':
        this.face(-1);
        if (arrived) this.mode = 'idle';
        break;

      case 'strafe':
        this.face(this.target.x > this.x ? 1 : -1);
        if (time >= this.nextBombAt && Math.abs(this.x - heroX) < 240) {
          this.onBomb?.(this.x, this.y + 26);
          this.nextBombAt = time + (this.phaseTwo ? 520 : 780);
        }
        if (arrived) {
          if (Math.abs(this.x - heroX) > MIN_DUEL_RANGE) {
            this.mode = 'descend';
            this.moveTo(this.x, this.lowY, 170);
          } else {
            this.moveTo(this.otherSide(), this.highY, this.cruise); // another pass
          }
        }
        break;

      case 'descend':
        this.face(heroX > this.x ? 1 : -1);
        if (arrived) {
          this.mode = 'gun';
          this.bursts = 0;
          this.telegraph(time);
        }
        break;

      case 'gun': {
        this.face(heroX > this.x ? 1 : -1);
        const maxBursts = this.phaseTwo ? 4 : 3;
        if (time >= this.nextActionAt) {
          if (this.bursts < maxBursts) {
            this.fireBurst();
            this.bursts += 1;
            if (this.bursts < maxBursts) this.telegraph(time + 650);
            else this.nextActionAt = time + 1300; // a free window to shoot back
          } else {
            this.mode = 'ascend';
            this.moveTo(this.x, this.highY, 190);
          }
        }
        break;
      }

      case 'ascend':
        if (arrived) {
          // A full pass over the landing zone (and the hero), then down again.
          this.mode = 'strafe';
          this.moveTo(this.otherSide(), this.highY, this.cruise);
        }
        break;
    }

    this.animateParts(time, delta);
  }

  /** Warn, and lock the aim on where the hero is right now. */
  private telegraph(at: number): void {
    this.telegraphUntil = at + 600;
    this.nextActionAt = at + 600;
    const muzzleX = this.x + MUZZLE.x * -this.facing;
    const dx = Math.abs(this.hero.x - muzzleX);
    const dy = this.hero.y - (this.y + MUZZLE.y);
    this.burstAngle = Phaser.Math.Clamp(Math.atan2(dy, Math.max(dx, 1)), -MAX_AIM_UP, MAX_AIM_DOWN);
  }

  private fireBurst(): void {
    const shots = this.phaseTwo ? 6 : 5;
    for (let i = 0; i < shots; i++) {
      this.scene.time.delayedCall(i * 95, () => {
        if (!this.active || this.mode !== 'gun') return;
        const x = this.x + MUZZLE.x * -this.facing;
        const angle = this.burstAngle + (i - shots / 2) * BURST_SPREAD;
        this.onShoot?.(x, this.y + MUZZLE.y, Math.cos(angle) * this.facing, Math.sin(angle));
        sfx.shot();
      });
    }
  }

  private animateParts(time: number, delta: number): void {
    // Lean into the direction of travel, bob gently in the hover.
    const vx = (this.x - this.lastX) / Math.max(delta / 1000, 0.001);
    this.lastX = this.x;
    if (this.mode !== 'dying') {
      this.rotation = Phaser.Math.Clamp(vx / 1400, -0.2, 0.2);
      this.bobTime += delta;
    }
    const bob = Math.sin(this.bobTime / 260) * 2.5;
    const mastX = MAST_X * -this.facing;
    const cos = Math.cos(this.rotation);
    const sin = Math.sin(this.rotation);
    const ox = mastX;
    const oy = -30 + bob;
    this.rotor.setPosition(this.x + ox * cos - oy * sin, this.y + ox * sin + oy * cos);
    this.rotor.setRotation(this.rotation);
    this.rotor.scaleX = 0.25 + 0.75 * Math.abs(Math.sin(time * 0.05));

    const warning = time < this.telegraphUntil;
    this.warn.setVisible(warning && Math.floor(time / 90) % 2 === 0);
    this.warn.setPosition(this.x + MUZZLE.x * -this.facing, this.y + MUZZLE.y - 22);
  }

  private startSmoking(): void {
    this.smoke = this.scene.add.particles(0, 0, LABIB_TEX.puff, {
      follow: this,
      followOffset: { x: 20, y: -10 },
      lifespan: 900,
      speedY: { min: -60, max: -20 },
      speedX: { min: -20, max: 20 },
      scale: { start: 0.6, end: 1.8 },
      alpha: { start: 0.55, end: 0 },
      tint: 0x4a4a4a,
      frequency: 45,
    });
    this.smoke.setDepth(DEPTH.enemies);
    this.onPhaseTwo?.();
  }

  /** Spin out, trail smoke and fire, crash, then report the crash point. */
  private die(): void {
    this.mode = 'dying';
    this.warn.setVisible(false);
    if (!this.smoke) this.startSmoking();
    this.smoke?.setConfig({
      follow: this,
      lifespan: 900,
      speedY: { min: -80, max: -30 },
      scale: { start: 0.8, end: 2.2 },
      alpha: { start: 0.8, end: 0 },
      tint: [0x2b2b2b, 0xff8a3d],
      frequency: 25,
    });
    const groundY = this.arena.groundY - 24;
    this.scene.tweens.add({
      targets: this,
      rotation: this.facing * -2.6,
      duration: 1500,
      ease: 'Quad.easeIn',
    });
    this.scene.tweens.add({
      targets: this,
      y: groundY,
      x: this.x + this.facing * -90,
      duration: 1500,
      ease: 'Quad.easeIn',
      onUpdate: () => this.animateParts(this.scene.time.now, 16),
      onComplete: () => {
        this.mode = 'dead';
        this.onDestroyed?.(this.x, this.y);
        this.destroy();
      },
    });
    for (let i = 1; i <= 6; i++) {
      this.scene.time.delayedCall(i * 220, () => {
        if (!this.active) return;
        (this.scene as GameScene).burst(this.x + Phaser.Math.Between(-40, 40), this.y, 0xff9a3d, 8);
        sfx.shot();
      });
    }
  }
}
