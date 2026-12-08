import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { HURT } from '@/level4/constants';
import { SHEETS } from '@/content/characters';
import { slashFx, Soldier } from '@/level4/Soldier';
import { L4_TEX } from '@/level4/textures';
import type { HitKind, L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

/** Hints shown once per run, the first time the hero meets each counter. */
const hinted = new Set<string>();
function hintOnce(ctx: L4Context, key: string, text: string): void {
  if (hinted.has(key)) return;
  hinted.add(key);
  ctx.toast(text);
}

/* ------------------------------------------------------------------ knife */

/** Unarmed raider (masked, no rifle): rushes in and strikes up close. Fast, fragile. */
export class KnifeSoldier extends Soldier {
  private strikeAt = 0;
  private recoverUntil = 0;

  constructor(ctx: L4Context, x: number, feetY: number) {
    super(ctx, x, feetY, { hp: 3, points: 150, sheet: SHEETS.melee });
  }

  protected tick(time: number): void {
    const dx = this.heroDx();
    const adx = Math.abs(dx);
    const close = adx < 50 && this.heroDy() < 50;

    if (this.strikeAt > 0) {
      this.body.setVelocityX(0);
      if (time < this.strikeAt) return;
      this.strikeAt = 0;
      this.recoverUntil = time + 650;
      this.play(`${this.sheet}-shoot`); // the punch / stab row
      slashFx(this.scene, this.x + this.facing * 24, this.y, this.facing, 0xffd0c0);
      if (Math.abs(this.heroDx()) < 62 && this.heroDy() < 56) this.ctx.hurtHero(HURT.knife, this.x);
      return;
    }
    if (time < this.recoverUntil) {
      this.body.setVelocityX(0);
      if (time > this.recoverUntil - 350) this.playAnim('idle');
      return;
    }
    if (close) {
      this.faceHero();
      this.strikeAt = time + 240;
      this.playAnim('crouchShoot');
      return;
    }
    if (adx < 470 && this.heroDy() < 130) {
      this.faceHero();
      if (this.groundAhead(this.facing)) {
        this.body.setVelocityX(this.facing * 170);
        this.playAnim('run');
        return;
      }
    }
    this.body.setVelocityX(0);
    this.playAnim('idle');
  }
}

/* ----------------------------------------------------------------- gunner */

/** Holds position and fires aimed shots. Kneel (S) to dodge chest-high fire. */
export class Gunner extends Soldier {
  private nextShot = 0;

  constructor(ctx: L4Context, x: number, feetY: number) {
    super(ctx, x, feetY, { hp: 4, points: 200 });
  }

  protected tick(time: number): void {
    this.body.setVelocityX(0);
    if (Math.abs(this.heroDx()) > 560 || this.heroDy() > 170) {
      this.playAnim('idle');
      return;
    }
    this.faceHero();
    if (time < this.nextShot) return;
    this.nextShot = time + 1150 + Math.random() * 350;
    this.play('sheet-enemy-shoot', false);
    this.scene.time.delayedCall(120, () => {
      if (!this.alive || this.ctx.frozen()) return;
      const m = this.muzzle();
      this.ctx.combat.fireEnemy(m.x, m.y, this.ctx.player.x, this.ctx.player.y - 6);
    });
  }
}

/* ----------------------------------------------------------------- bomber */

/** Sits on a ledge out of reach and lobs bombs. Only a grenade gets him. */
export class Bomber extends Soldier {
  private nextThrow = 0;

  constructor(ctx: L4Context, x: number, feetY: number) {
    super(ctx, x, feetY, { hp: 2, points: 300, tint: 0xffe08a });
  }

  protected tick(time: number): void {
    this.body.setVelocityX(0);
    const adx = Math.abs(this.heroDx());
    if (adx > 640) {
      this.playAnim('idle');
      return;
    }
    this.faceHero();
    if (adx < 520) hintOnce(this.ctx, 'bomber', 'Bomber out of reach! Throw a grenade with G.');
    if (time < this.nextThrow) return;
    this.nextThrow = time + 2200 + Math.random() * 500;
    this.play('sheet-enemy-shoot', false);
    const player = this.ctx.player;
    const lead = Phaser.Math.Clamp(player.body.velocity.x * 0.35, -90, 90);
    this.ctx.combat.throwBomb(this.x, this.y - 16, player.x + lead, player.body.bottom);
  }

  override damage(amount: number, fromX: number, kind: HitKind): boolean {
    if (kind !== 'blast') {
      this.ctx.combat.spark(this.x, this.y, 0xc8c8c8);
      hintOnce(this.ctx, 'bomber', 'Bomber out of reach! Throw a grenade with G.');
      return false;
    }
    return super.damage(amount, fromX, kind);
  }
}

/* ------------------------------------------------------------ shield brute */

/** Heavy, slow, carries a riot shield. Bullets from the front just bounce off. */
export class ShieldBrute extends Soldier {
  private readonly shield: Phaser.GameObjects.Image;
  private shoveAt = 0;
  private recoverUntil = 0;

  constructor(ctx: L4Context, x: number, feetY: number) {
    super(ctx, x, feetY, { hp: 7, points: 400, tint: 0x9fb2cc, scale: 1.18 });
    this.shield = ctx.scene.add.image(x, this.y, L4_TEX.shield).setDepth(DEPTH.enemies + 1);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.shield.active && this.alive)
      this.shield.setPosition(this.x + this.facing * 24, this.y + 6);
  }

  protected tick(time: number): void {
    const adx = Math.abs(this.heroDx());
    if (this.shoveAt > 0) {
      this.body.setVelocityX(0);
      if (time < this.shoveAt) return;
      this.shoveAt = 0;
      this.recoverUntil = time + 900;
      if (Math.abs(this.heroDx()) < 66 && this.heroDy() < 60) this.ctx.hurtHero(HURT.shove, this.x);
      this.scene.cameras.main.shake(90, 0.004);
      return;
    }
    if (time < this.recoverUntil) {
      this.body.setVelocityX(0);
      this.playAnim('idle');
      return;
    }
    this.faceHero();
    if (adx < 52) {
      this.shoveAt = time + 380;
      this.playAnim('crouchShoot');
      return;
    }
    if (adx < 430 && this.groundAhead(this.facing)) {
      this.body.setVelocityX(this.facing * 70);
      this.playAnim('run');
      this.anims.timeScale = 0.6;
      return;
    }
    this.body.setVelocityX(0);
    this.playAnim('idle');
  }

  override damage(amount: number, fromX: number, kind: HitKind): boolean {
    const fromFront = Math.sign(fromX - this.x) === this.facing;
    if (kind === 'bullet' && fromFront) {
      this.ctx.combat.spark(this.shield.x, this.y, 0xbfd6ff);
      sfx.blip(1500);
      hintOnce(
        this.ctx,
        'shield',
        'Shield! Get close and slash with your knife (E), or use a grenade.',
      );
      return false;
    }
    return super.damage(kind === 'knife' ? amount + 1 : amount, fromX, kind);
  }

  protected override die(): void {
    super.die();
    this.scene.tweens.add({
      targets: this.shield,
      y: this.shield.y + 18,
      angle: this.facing * 80,
      alpha: 0,
      duration: 700,
      onComplete: () => this.shield.destroy(),
    });
  }
}

export type EnemyKind = 'knife' | 'gunner' | 'bomber' | 'shield';

export function spawnEnemy(ctx: L4Context, kind: EnemyKind, x: number, feetY: number): Soldier {
  switch (kind) {
    case 'knife':
      return new KnifeSoldier(ctx, x, feetY);
    case 'gunner':
      return new Gunner(ctx, x, feetY);
    case 'bomber':
      return new Bomber(ctx, x, feetY);
    case 'shield':
      return new ShieldBrute(ctx, x, feetY);
  }
}
