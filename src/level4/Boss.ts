import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import {
  BOSS_FRAME,
  BOSS_SHEET,
  bossAnimKey,
  bossFrame,
  bossFrameCount,
  type BossAnim,
} from '@/content/characters';
import { BOSS_NAME } from '@/content/story';
import { BOSS, HURT } from '@/level4/constants';
import { KnifeSoldier } from '@/level4/enemies';
import { slashFx, Soldier } from '@/level4/Soldier';
import { L4_TEX } from '@/level4/textures';
import type { HitKind, L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

type BossPhase =
  | 'dormant'
  | 'walk'
  | 'aim'
  | 'busy'
  | 'windup'
  | 'charge'
  | 'stunned'
  | 'roll'
  | 'slash'
  | 'down'
  | 'scripted';
type Attack = 'burst' | 'grenades' | 'lunge' | 'charge';

const ATTACK_CYCLE: Attack[] = ['burst', 'grenades', 'lunge', 'burst', 'charge'];
/** Feet sit 2 px above the bottom of a 132 px boss frame. */
const FEET_BELOW_CENTRE = BOSS_FRAME.height / 2 - 2;
const BODY = {
  width: 46,
  height: 96,
  offsetX: (BOSS_FRAME.width - 46) / 2,
  offsetY: BOSS_FRAME.height - 2 - 96,
};
/** Muzzle of the rifle in the shooting frames, from the frame centre (facing right). */
const MUZZLE = { x: 66, y: -6 };
const SLASH_REACH = 118;
const ROLL_SPEED = 430;
const KNOCKDOWN_KEY = `${BOSS_SHEET}-knockdown`;
const GETUP_KEY = `${BOSS_SHEET}-getup`;

/**
 * The final boss, a giant of a man in a torn coat (images/final_boss.png).
 *  - burst:    a chest-high rifle spray; kneel (S) to duck under it
 *  - grenades: lobs grenades with landing markers
 *  - lunge:    rolls in and slashes with a machete; jump away
 *  - charge:   telegraphed rush across the arena; stunned (double damage)
 *              when he slams into the wall
 * He rolls through bullets (no damage while rolling). At half health he
 * enrages: faster, more shots, and calls two raiders.
 */
export class Boss extends Soldier {
  readonly isBoss = true;
  phase: BossPhase = 'dormant';
  onHpChange?: (hp: number, max: number) => void;
  onDefeated?: () => void;

  private stateUntil = 0;
  private attackIndex = 0;
  private enraged = false;
  private maxHpNow: number;
  private aura?: Phaser.GameObjects.Particles.ParticleEmitter;
  private lastFlash = 0;
  private nextSlash = 0;

  constructor(
    ctx: L4Context,
    x: number,
    feetY: number,
    private readonly arena: { left: number; right: number },
  ) {
    super(ctx, x, feetY, {
      hp: BOSS.hp,
      points: 5000,
      scale: BOSS.scale,
      sheet: BOSS_SHEET,
      body: BODY,
      feetBelowCentre: FEET_BELOW_CENTRE,
    });
    this.maxHpNow = BOSS.hp;
    this.facing = -1;
    this.setDepth(DEPTH.enemies + 2).setFlipX(true);
    this.registerExtraAnims();
    this.anim('idle');
  }

  get maxHealth(): number {
    return this.maxHpNow;
  }

  /** Play one of the boss animations. */
  anim(name: BossAnim, ignoreIfPlaying = true): void {
    this.play(bossAnimKey(name), ignoreIfPlaying);
  }

  /** Entrance: he drops out of the dark canopy into the arena. */
  dropIn(durationMs = 650): void {
    this.phase = 'scripted';
    this.setVisible(true);
    // A scripted fall, so the one-way ledges above the arena can't catch him.
    const floorY = this.y;
    this.body.setAllowGravity(false);
    this.body.reset(this.x, floorY - 340);
    this.anim('roll', false);
    this.scene.tweens.add({
      targets: this,
      y: floorY,
      duration: durationMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.body.reset(this.x, floorY);
        this.body.setAllowGravity(true);
      },
    });
  }

  /** Begin the fight (after the intro dialogue). */
  engage(time: number): void {
    this.phase = 'walk';
    this.stateUntil = time + 900;
  }

  protected tick(time: number): void {
    this.faceIfFree();
    this.contactDamage();
    switch (this.phase) {
      case 'dormant':
      case 'scripted':
      case 'down':
        this.body.setVelocityX(0);
        return;
      case 'walk':
        return this.walk(time);
      case 'aim':
        return this.aimBurst(time);
      case 'busy':
      case 'stunned':
      case 'slash':
        this.body.setVelocityX(0);
        if (time >= this.stateUntil) this.toWalk(time);
        return;
      case 'roll':
        return this.rolling(time);
      case 'windup':
        this.body.setVelocityX(0);
        if (time >= this.stateUntil) this.startCharge();
        return;
      case 'charge':
        return this.charging(time);
    }
  }

  /* ------------------------------------------------------------ states */

  private walk(time: number): void {
    const dx = this.heroDx();
    // Too close: the machete comes out.
    if (Math.abs(dx) < 80 && time >= this.nextSlash) {
      this.startSlash(time);
      return;
    }
    const keepAway = 170;
    if (Math.abs(dx) > keepAway) {
      const speed = BOSS.walkSpeed * (this.enraged ? 1.5 : 1);
      this.body.setVelocityX(Math.sign(dx) * speed);
      this.anim(this.enraged ? 'run' : 'walk');
    } else {
      this.body.setVelocityX(0);
      this.anim('idle');
    }
    if (time < this.stateUntil) return;
    const attack = ATTACK_CYCLE[this.attackIndex % ATTACK_CYCLE.length]!;
    this.attackIndex += 1;
    this.body.setVelocityX(0);
    if (attack === 'burst') this.startBurst(time);
    else if (attack === 'grenades') this.startGrenades(time);
    else if (attack === 'lunge') this.startLunge(time);
    else this.startWindup(time);
  }

  private toWalk(time: number): void {
    this.phase = 'walk';
    this.anims.timeScale = 1;
    this.stateUntil = time + (this.enraged ? 700 : 1300);
    this.clearTint();
  }

  private startBurst(time: number): void {
    this.phase = 'aim';
    this.stateUntil = time + 480;
    this.setFrame(bossFrame('shoot', 0));
    this.anims.stop();
    const m = this.muzzle();
    const glint = this.scene.add.circle(m.x, m.y, 7, 0xff3b2e, 0.9).setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: glint,
      scale: 2.2,
      alpha: 0,
      duration: 460,
      onComplete: () => glint.destroy(),
    });
  }

  private aimBurst(time: number): void {
    this.body.setVelocityX(0);
    if (time < this.stateUntil) return;
    const shots = this.enraged ? 9 : 6;
    this.phase = 'busy';
    this.stateUntil = time + shots * 110 + 300;
    this.anim('shoot', false);
    for (let i = 0; i < shots; i++) {
      this.scene.time.delayedCall(i * 110, () => {
        if (this.phase !== 'busy' || this.ctx.frozen()) return;
        const m = this.muzzle();
        // Chest height of a standing hero: kneeling ducks under it.
        const chestY = this.ctx.player.body.bottom - 34;
        this.ctx.combat.fireEnemy(m.x, chestY, this.ctx.player.x, chestY, HURT.bossBullet);
      });
    }
    this.scene.time.delayedCall(shots * 110, () => {
      if (this.phase === 'busy') this.anim('idle');
    });
  }

  private startGrenades(time: number): void {
    this.phase = 'busy';
    const count = this.enraged ? 5 : 3;
    const gap = 420;
    this.stateUntil = time + 400 + count * gap;
    const player = this.ctx.player;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 105;
      this.scene.time.delayedCall(i * gap, () => {
        if (this.phase !== 'busy') return;
        this.anim('throw', false);
        // Release on the third frame of the throw.
        this.scene.time.delayedCall(200, () => {
          if (this.phase !== 'busy') return;
          const tx = Phaser.Math.Clamp(
            player.x + offset,
            this.arena.left + 40,
            this.arena.right - 40,
          );
          this.ctx.combat.throwBomb(
            this.x + this.facing * 30,
            this.y - 40,
            tx,
            player.body.bottom,
            0.95,
          );
        });
      });
    }
  }

  /** Roll toward the hero, then slash. Bullets miss him while he rolls. */
  private startLunge(time: number): void {
    this.faceHero();
    this.phase = 'roll';
    this.stateUntil = time + 520;
    this.anim('roll', false);
    this.body.setVelocityX(this.facing * ROLL_SPEED);
    sfx.whistle(0.2);
  }

  private rolling(time: number): void {
    const nearWall =
      (this.facing < 0 && this.x <= this.arena.left + 70) ||
      (this.facing > 0 && this.x >= this.arena.right - 70);
    const reached = Math.abs(this.heroDx()) < 70;
    if (time < this.stateUntil && !nearWall && !reached) return;
    this.body.setVelocityX(0);
    this.startSlash(time);
  }

  private startSlash(time: number): void {
    this.faceHero();
    this.phase = 'slash';
    this.nextSlash = time + 1600;
    this.stateUntil = time + 700;
    this.anim('slash', false);
    // The blade lands on the second frame.
    this.scene.time.delayedCall(170, () => {
      if (this.phase !== 'slash') return;
      slashFx(this.scene, this.x + this.facing * 60, this.y + 6, this.facing, 0xe8f6ff);
      sfx.blip(220);
      const dx = this.heroDx() * this.facing;
      if (dx > -20 && dx < SLASH_REACH && this.ctx.player.body.bottom > this.body.top) {
        this.ctx.hurtHero(HURT.bossSlash, this.x);
      }
    });
  }

  private startWindup(time: number): void {
    this.phase = 'windup';
    this.stateUntil = time + 750;
    this.faceHero();
    this.setTint(0xff6a5a);
    this.anim('idle');
    this.scene.cameras.main.shake(300, 0.006);
    const warn = this.scene.add
      .text(this.x, this.body.top - 30, '!', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ff3b2e',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: warn,
      y: warn.y - 20,
      alpha: 0,
      duration: 750,
      onComplete: () => warn.destroy(),
    });
  }

  private startCharge(): void {
    this.phase = 'charge';
    this.clearTint();
    this.body.setVelocityX(this.facing * BOSS.chargeSpeed);
    this.anim('run');
    this.anims.timeScale = 1.6;
  }

  private charging(time: number): void {
    const hitWall =
      (this.facing < 0 && this.x <= this.arena.left + 70) ||
      (this.facing > 0 && this.x >= this.arena.right - 70);
    if (!hitWall) return;
    this.body.setVelocityX(0);
    this.anims.timeScale = 1;
    this.phase = 'stunned';
    this.stateUntil = time + 1500;
    this.scene.cameras.main.shake(260, 0.014);
    sfx.explosion(0.5);
    this.ctx.combat.spark(this.x + this.facing * 40, this.y, 0xffffff);
    this.anim('hurt', false);
    this.setTint(0x9ad0ff);
    this.ctx.toast('Stunned! Hit him now: double damage!');
  }

  /* ------------------------------------------------------------ damage */

  override damage(amount: number, fromX: number, kind: HitKind): boolean {
    if (!this.alive) return false;
    if (this.phase === 'dormant' || this.phase === 'down' || this.phase === 'scripted') return false;
    if (this.phase === 'roll') {
      this.ctx.combat.spark(this.x, this.y - 10, 0xc8c8c8);
      return false;
    }
    const dealt = this.phase === 'stunned' ? amount * 2 : amount;
    this.hp = Math.max(0, this.hp - dealt);
    this.flash();
    this.bleed(fromX, 3);
    this.onHpChange?.(this.hp, this.maxHpNow);
    if (!this.enraged && this.hp <= this.maxHpNow / 2) this.enrage();
    if (this.hp <= 0) this.goDown();
    this.ctx.onEnemyHit(this, dealt, { killed: this.hp <= 0, boss: true });
    void kind;
    return true;
  }

  private enrage(): void {
    this.enraged = true;
    sfx.explosion(0.4);
    this.ctx.toast(`${BOSS_NAME} is ENRAGED!`);
    this.startAura();
    const edge = [this.arena.left + 60, this.arena.right - 60];
    for (const x of edge) new KnifeSoldier(this.ctx, x, this.ctx.player.body.bottom);
  }

  private startAura(): void {
    if (this.aura) {
      this.aura.start();
      return;
    }
    this.aura = this.scene.add.particles(0, 0, L4_TEX.puff, {
      follow: this,
      followOffset: { x: 0, y: 30 },
      speedY: { min: -90, max: -30 },
      speedX: { min: -30, max: 30 },
      scale: { start: 1.2, end: 0 },
      alpha: { start: 0.5, end: 0 },
      tint: [0xff3b2e, 0xff8c42],
      blendMode: Phaser.BlendModes.ADD,
      lifespan: 650,
      frequency: 50,
    });
    this.aura.setDepth(this.depth - 1);
  }

  /** First defeat: knocked flat, not dead. A man, not a machine. */
  private goDown(): void {
    this.phase = 'down';
    this.body.setVelocity(0, 0);
    this.anims.timeScale = 1;
    this.clearTint();
    this.aura?.stop();
    this.play(KNOCKDOWN_KEY);
    this.bleed(this.x - this.facing * 40, 10);
    this.scene.cameras.main.shake(220, 0.01);
    sfx.explosion(0.35);
    this.onDefeated?.();
  }

  /** Finale: he drags himself up again, controlled by the script. */
  revive(): void {
    this.phase = 'scripted';
    this.hp = BOSS.revivedHp;
    this.maxHpNow = BOSS.revivedHp;
    this.enraged = true;
    this.play(GETUP_KEY);
    this.startAura();
    this.onHpChange?.(this.hp, this.maxHpNow);
  }

  /** Scripted damage during the squad's final volley (ignores state). */
  scriptedHit(amount: number, fromX: number): void {
    this.hp = Math.max(0, this.hp - amount);
    // Many hits land per second in the volley: react at a readable rate.
    const now = this.scene.time.now;
    if (now - this.lastFlash > 400) {
      this.lastFlash = now;
      this.flash();
      this.bleed(fromX, 2);
    }
    this.onHpChange?.(this.hp, this.maxHpNow);
  }

  /** The last shot: he staggers, drops his weapons and falls. No revival. */
  finalDeath(fromX: number): void {
    this.phase = 'down';
    this.alive = false;
    this.aura?.stop();
    this.clearTint();
    this.anims.timeScale = 1;
    this.anim('death', false);
    this.bleed(fromX, 18);
  }

  /* ------------------------------------------------------------ helpers */

  /** A short spray of blood away from where the hit came from. */
  private bleed(fromX: number, amount: number): void {
    const away = this.x >= fromX ? 1 : -1;
    const spray = this.scene.add.particles(this.x - away * 6, this.y - 18, L4_TEX.puff, {
      speedX: { min: away * 40, max: away * 220 },
      speedY: { min: -140, max: 40 },
      gravityY: 600,
      scale: { start: 0.35, end: 0.1 },
      lifespan: { min: 250, max: 520 },
      tint: [0x8a0b0b, 0xb3141a, 0x5c0606],
      emitting: false,
    });
    spray.setDepth(this.depth + 1);
    spray.explode(amount);
    this.scene.time.delayedCall(700, () => spray.destroy());
  }

  /** Lying down, getting up, or under script control: keep the pose in cutscenes. */
  protected override idleWhenFrozen(): boolean {
    return this.phase !== 'down' && this.phase !== 'scripted';
  }

  protected override muzzle(): { x: number; y: number } {
    return {
      x: this.x + this.facing * MUZZLE.x * this.scaleX,
      y: this.y + MUZZLE.y * this.scaleY,
    };
  }

  private faceIfFree(): void {
    if (this.phase === 'walk' || this.phase === 'aim' || this.phase === 'busy') this.faceHero();
  }

  private contactDamage(): void {
    if (this.phase === 'dormant' || this.phase === 'down' || this.phase === 'scripted') return;
    const close =
      Math.abs(this.heroDx()) < 40 * this.scaleX &&
      this.ctx.player.body.bottom > this.body.top &&
      this.ctx.player.body.top < this.body.bottom;
    if (!close) return;
    this.ctx.hurtHero(this.phase === 'charge' ? HURT.bossCharge : HURT.bossTouch, this.x);
  }

  /** Knock-down (first four death frames) and get-up, built from the sheet. */
  private registerExtraAnims(): void {
    const anims = this.scene.anims;
    const frames = (list: number[]) => list.map((frame) => ({ key: BOSS_SHEET, frame }));
    if (!anims.exists(KNOCKDOWN_KEY)) {
      anims.create({
        key: KNOCKDOWN_KEY,
        frames: frames([0, 1, 2, 3].map((i) => bossFrame('death', i))),
        frameRate: 8,
        repeat: 0,
      });
    }
    if (!anims.exists(GETUP_KEY)) {
      anims.create({
        key: GETUP_KEY,
        frames: frames([
          bossFrame('death', 3),
          bossFrame('hurt', 2),
          bossFrame('roll', bossFrameCount('roll') - 1),
          bossFrame('idle', 0),
        ]),
        frameRate: 4,
        repeat: 0,
      });
    }
  }

  protected override die(): void {
    // The boss never uses the generic soldier death: see goDown / finalDeath.
    this.goDown();
  }
}
