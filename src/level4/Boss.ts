import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { animKey, lastFrameOf, SHEETS } from '@/content/characters';
import { BOSS_NAME } from '@/content/story';
import { BOSS, HURT } from '@/level4/constants';
import { KnifeSoldier } from '@/level4/enemies';
import { Soldier } from '@/level4/Soldier';
import { L4_TEX } from '@/level4/textures';
import type { HitKind, L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

type BossState =
  'dormant' | 'walk' | 'aim' | 'bombs' | 'windup' | 'charge' | 'stunned' | 'down' | 'scripted';
type Attack = 'burst' | 'bombs' | 'charge';

const ATTACK_CYCLE: Attack[] = ['burst', 'bombs', 'burst', 'charge'];
const BOSS_TINT = 0xffc2b8;
const RAGE_TINT = 0xff7a6a;

/**
 * The final boss. A giant soldier with three attacks:
 *  - burst:  a chest-high spray, kneel (S) to duck under it
 *  - bombs:  a spread of lobbed bombs with landing markers
 *  - charge: telegraphed rush across the arena; he is stunned (double
 *            damage) when he hits the wall
 * At half health he enrages: faster, more bullets, calls two knife soldiers.
 */
export class Boss extends Soldier {
  readonly isBoss = true;
  phase: BossState = 'dormant';
  onHpChange?: (hp: number, max: number) => void;
  onDefeated?: () => void;

  private stateUntil = 0;
  private attackIndex = 0;
  private enraged = false;
  private maxHpNow: number;
  private aura?: Phaser.GameObjects.Particles.ParticleEmitter;
  private lastFlash = 0;

  constructor(
    ctx: L4Context,
    x: number,
    feetY: number,
    private readonly arena: { left: number; right: number },
  ) {
    super(ctx, x, feetY, { hp: BOSS.hp, points: 5000, tint: BOSS_TINT, scale: BOSS.scale });
    this.maxHpNow = BOSS.hp;
    this.setDepth(DEPTH.enemies + 2);
  }

  get maxHealth(): number {
    return this.maxHpNow;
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
      case 'bombs':
      case 'stunned':
        this.body.setVelocityX(0);
        if (time >= this.stateUntil) this.toWalk(time);
        return;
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
    const keepAway = 170;
    if (Math.abs(dx) > keepAway) {
      this.body.setVelocityX(Math.sign(dx) * BOSS.walkSpeed * (this.enraged ? 1.4 : 1));
      this.playAnim('run');
    } else {
      this.body.setVelocityX(0);
      this.playAnim('idle');
    }
    if (time < this.stateUntil) return;
    const attack = ATTACK_CYCLE[this.attackIndex % ATTACK_CYCLE.length]!;
    this.attackIndex += 1;
    this.body.setVelocityX(0);
    if (attack === 'burst') this.startBurst(time);
    else if (attack === 'bombs') this.startBombs(time);
    else this.startWindup(time);
  }

  private toWalk(time: number): void {
    this.phase = 'walk';
    this.stateUntil = time + (this.enraged ? 700 : 1300);
    this.clearStatusTint();
  }

  private startBurst(time: number): void {
    this.phase = 'aim';
    this.stateUntil = time + 480;
    this.playAnim('idle');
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
    this.phase = 'bombs'; // reuse "busy" state until the burst ends
    this.stateUntil = time + shots * 110 + 300;
    for (let i = 0; i < shots; i++) {
      this.scene.time.delayedCall(i * 110, () => {
        if (!this.alive || this.phase === 'down' || this.ctx.frozen()) return;
        this.play(animKey(SHEETS.enemy, 'shoot'), false);
        const m = this.muzzle();
        // Chest height of a standing hero: kneeling ducks under it.
        const chestY = this.ctx.player.body.bottom - 34;
        this.ctx.combat.fireEnemy(m.x, chestY, this.ctx.player.x, chestY, HURT.bossBullet);
      });
    }
  }

  private startBombs(time: number): void {
    this.phase = 'bombs';
    const count = this.enraged ? 5 : 3;
    this.stateUntil = time + 600 + count * 180;
    const player = this.ctx.player;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 105;
      this.scene.time.delayedCall(i * 180, () => {
        if (!this.alive || this.phase === 'down') return;
        this.play(animKey(SHEETS.enemy, 'shoot'), false);
        const tx = Phaser.Math.Clamp(
          player.x + offset,
          this.arena.left + 40,
          this.arena.right - 40,
        );
        this.ctx.combat.throwBomb(this.x, this.y - 60, tx, player.body.bottom, 0.95);
      });
    }
  }

  private startWindup(time: number): void {
    this.phase = 'windup';
    this.stateUntil = time + 750;
    this.faceHero();
    this.setTint(0xff4a3a);
    this.playAnim('crouchShoot');
    this.scene.cameras.main.shake(300, 0.006);
    const warn = this.scene.add
      .text(this.x, this.y - 110, '!', {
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
    this.body.setVelocityX(this.facing * BOSS.chargeSpeed);
    this.playAnim('run');
    this.anims.timeScale = 1.8;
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
    this.playAnim('hurt');
    this.setTint(0x9ad0ff);
    this.ctx.toast('Stunned! Hit him now: double damage!');
  }

  /* ------------------------------------------------------------ damage */

  override damage(amount: number, fromX: number, kind: HitKind): boolean {
    if (
      !this.alive ||
      this.phase === 'dormant' ||
      this.phase === 'down' ||
      this.phase === 'scripted'
    )
      return false;
    const dealt = this.phase === 'stunned' ? amount * 2 : amount;
    this.hp = Math.max(0, this.hp - dealt);
    this.flash();
    this.onHpChange?.(this.hp, this.maxHpNow);
    if (!this.enraged && this.hp <= this.maxHpNow / 2) this.enrage();
    if (this.hp <= 0) this.goDown();
    void fromX;
    void kind;
    return true;
  }

  private enrage(): void {
    this.enraged = true;
    sfx.explosion(0.4);
    this.ctx.toast(`${BOSS_NAME} is ENRAGED!`);
    this.aura = this.scene.add.particles(0, 0, L4_TEX.puff, {
      follow: this,
      followOffset: { x: 0, y: 10 },
      speedY: { min: -80, max: -30 },
      speedX: { min: -30, max: 30 },
      scale: { start: 1.1, end: 0 },
      alpha: { start: 0.6, end: 0 },
      tint: [0xff3b2e, 0xff8c42],
      blendMode: Phaser.BlendModes.ADD,
      lifespan: 600,
      frequency: 45,
    });
    this.aura.setDepth(this.depth - 1);
    const edge = [this.arena.left + 60, this.arena.right - 60];
    for (const x of edge) new KnifeSoldier(this.ctx, x, this.ctx.player.body.bottom);
  }

  private goDown(): void {
    this.phase = 'down';
    this.body.setVelocity(0, 0);
    this.anims.timeScale = 1;
    this.aura?.stop();
    this.play(animKey(SHEETS.enemy, 'death'));
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () =>
      this.setFrame(lastFrameOf('death')),
    );
    this.ctx.combat.blastFx(this.x, this.y, 1.2);
    this.onDefeated?.();
  }

  /** Finale: rise again with a fresh health pool, controlled by the script. */
  revive(): void {
    this.phase = 'scripted';
    this.hp = BOSS.revivedHp;
    this.maxHpNow = BOSS.revivedHp;
    this.enraged = true;
    this.setTint(RAGE_TINT);
    this.playReverse(animKey(SHEETS.enemy, 'death'));
    this.aura?.start();
    this.onHpChange?.(this.hp, this.maxHpNow);
  }

  /** Scripted damage during the squad's final volley (ignores state). */
  scriptedHit(amount: number): void {
    this.hp = Math.max(0, this.hp - amount);
    // Many hits land per second in the volley: flash at a readable rate.
    const now = this.scene.time.now;
    if (now - this.lastFlash > 180) {
      this.lastFlash = now;
      this.flash();
    }
    this.onHpChange?.(this.hp, this.maxHpNow);
  }

  /** Final death, no revival. */
  finalDeath(): void {
    this.phase = 'down';
    this.alive = false;
    this.aura?.stop();
    this.play(animKey(SHEETS.enemy, 'death'));
  }

  /* ------------------------------------------------------------ helpers */

  private faceIfFree(): void {
    if (this.phase === 'walk' || this.phase === 'aim' || this.phase === 'bombs') this.faceHero();
  }

  private contactDamage(): void {
    if (this.phase === 'dormant' || this.phase === 'down' || this.phase === 'scripted') return;
    const close = Math.abs(this.heroDx()) < 46 && Math.abs(this.ctx.player.y - (this.y + 30)) < 90;
    if (!close) return;
    this.ctx.hurtHero(this.phase === 'charge' ? HURT.bossCharge : HURT.bossTouch, this.x);
  }

  private clearStatusTint(): void {
    this.clearTint();
    this.setTint(this.enraged ? RAGE_TINT : BOSS_TINT);
  }

  /** Lying down or under script control: keep the current pose in cutscenes. */
  protected override idleWhenFrozen(): boolean {
    return this.phase !== 'down' && this.phase !== 'scripted';
  }

  protected override die(): void {
    // The boss never uses the generic soldier death: see goDown / finalDeath.
    this.goDown();
  }
}
