import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { animKey, frameOf, SHEETS } from '@/content/characters';
import { BOSS_NAME, CAPTIVE_TINTS, FINAL_CODE, LEVEL4 } from '@/content/story';
import { TEX } from '@/core/textures';
import { PLAYER_ANIM } from '@/entities/Player';
import type { Boss } from '@/level4/Boss';
import { CodeLock } from '@/level4/CodeLock';
import { HURT } from '@/level4/constants';
import type { Hud4 } from '@/level4/Hud4';
import { LAST_CAPTIVE, playLines } from '@/level4/speakers';
import { L4_TEX } from '@/level4/textures';
import type { L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';
import type { DialogueBox } from '@/ui/DialogueBox';

/** Feet sit this far below a soldier sprite's centre (88x72 frames). */
const FEET_OFFSET = 35;
/** Damage per squad bullet during the final volley. */
const VOLLEY_HIT = 1.6;

/** What the finale needs from the Level 4 scene. */
export interface FinaleHost {
  ctx: L4Context;
  boss: Boss;
  hud: Hud4;
  dialogue: DialogueBox;
  /** Freeze gameplay and hide the HUD (true), or hand control back. */
  setCutscene(on: boolean): void;
  /** Scripted damage that can never kill (the bomb timer running out). */
  scriptedHurt(amount: number): void;
  /** Called once the boss is gone for good. */
  complete(): void;
}

interface Mate {
  sprite: Phaser.GameObjects.Sprite;
  nextShot: number;
}

/**
 * The cage at the end of the arena, and the scripted ending of the fight:
 * code lock -> captive freed -> squad reunites -> boss rises -> the squad
 * fires together -> boss falls for good.
 */
export class Finale {
  private readonly scene: Phaser.Scene;
  private readonly bars: Phaser.GameObjects.Image;
  private readonly bomb: Phaser.GameObjects.Image;
  private readonly captive: Phaser.GameObjects.Sprite;
  private readonly cageX: number;
  private readonly feetY: number;
  private running = false;

  constructor(
    private readonly host: FinaleHost,
    cageX: number,
    feetY: number,
  ) {
    this.scene = host.ctx.scene;
    this.cageX = cageX;
    this.feetY = feetY;
    const s = this.scene;
    s.add
      .image(cageX, feetY, L4_TEX.cageBack)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.npcs - 2);
    this.captive = s.add
      .sprite(cageX, feetY - FEET_OFFSET, SHEETS.hero, frameOf('hurt', 1))
      .setTint(CAPTIVE_TINTS[LAST_CAPTIVE])
      .setFlipX(true)
      .setDepth(DEPTH.npcs - 1);
    this.bars = s.add.image(cageX, feetY, L4_TEX.cageBars).setOrigin(0.5, 1).setDepth(DEPTH.npcs);
    this.bomb = s.add.image(cageX, feetY - 18, L4_TEX.timeBomb).setDepth(DEPTH.npcs + 1);
    s.tweens.add({ targets: this.bomb, alpha: 0.55, duration: 380, yoyo: true, repeat: -1 });
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const { host } = this;
    host.setCutscene(true);
    this.clearField();
    await this.wait(1700);

    await this.walk(this.player(), this.cageX - 96, true);
    this.idle(this.player(), 1);
    // From here the camera is directed by the script, not the hero.
    this.scene.cameras.main.stopFollow();
    this.captive.play(animKey(SHEETS.hero, 'idle'));
    await playLines(host.dialogue, LEVEL4.bossDown);
    host.dialogue.hide();

    await this.defuse();
    await this.freeCaptive();
    await playLines(host.dialogue, LEVEL4.freed);
    host.dialogue.hide();

    const mates = await this.squadArrives();
    await playLines(host.dialogue, LEVEL4.reunion);
    host.dialogue.hide();

    await this.bossRises(mates);
    await playLines(host.dialogue, LEVEL4.revival);
    host.dialogue.hide();

    await this.volley(mates);
    await this.bossFalls();
    this.cheer(mates);
    await this.wait(1600);
    host.complete();
  }

  /* -------------------------------------------------------------- steps */

  private clearField(): void {
    const { combat } = this.host.ctx;
    combat.clear();
    for (const child of combat.enemies.getChildren()) {
      const enemy = child as unknown as {
        alive: boolean;
        isBoss?: boolean;
        damage: (n: number, x: number, k: 'blast') => boolean;
      };
      if (enemy.alive && !enemy.isBoss) enemy.damage(999, this.cageX, 'blast');
    }
  }

  private async defuse(): Promise<void> {
    const box = this.host.dialogue;
    for (;;) {
      const ok = await new CodeLock(this.scene, FINAL_CODE).open();
      if (ok) break;
      this.host.ctx.combat.blastFx(this.cageX - 60, this.feetY - 20, 0.7);
      this.host.scriptedHurt(HURT.bombTimer);
      await box.say(
        {
          name: 'Bomb lock',
          sheet: SHEETS.enemy,
          frame: frameOf('idle'),
          color: '#ff8a7a',
          tint: 0x333333,
        },
        'Charge vented. The timer reset: enter the code again!',
      );
      box.hide();
    }
    this.scene.tweens.killTweensOf(this.bomb);
    this.bomb.setAlpha(1).setTint(0x7ef2a0);
    sfx.blip(1400);
    await this.wait(400);
  }

  private async freeCaptive(): Promise<void> {
    sfx.explosion(0.25);
    this.host.ctx.combat.spark(this.cageX, this.feetY - 40, 0xffe08a);
    await this.tween({
      targets: [this.bars, this.bomb],
      y: '-=110',
      alpha: 0,
      duration: 700,
      ease: 'Back.easeIn',
    });
    await this.walk(this.captive, this.cageX - 44, false);
    this.idle(this.captive, -1);
  }

  /** The three captives rescued in earlier levels run in from the left. */
  private async squadArrives(): Promise<Mate[]> {
    const cam = this.scene.cameras.main;
    const startX = cam.worldView.x - 60;
    const mates: Mate[] = [];
    const arrivals: Promise<void>[] = [];
    for (let i = 0; i < LAST_CAPTIVE; i++) {
      const sprite = this.scene.add
        .sprite(startX - i * 50, this.feetY - FEET_OFFSET, SHEETS.hero, frameOf('run'))
        .setTint(CAPTIVE_TINTS[i] ?? 0xffffff)
        .setDepth(DEPTH.npcs);
      mates.push({ sprite, nextShot: 0 });
      arrivals.push(
        this.walk(sprite, this.cageX - 150 - i * 52, false).then(() => this.idle(sprite, 1)),
      );
    }
    sfx.blip(880);
    await Promise.all(arrivals);
    mates.push({ sprite: this.captive, nextShot: 0 });
    return mates;
  }

  private async bossRises(mates: Mate[]): Promise<void> {
    const { boss } = this.host;
    const cam = this.scene.cameras.main;
    cam.shake(900, 0.01);
    sfx.explosion(1.2);
    await this.wait(600);
    boss.revive();
    this.host.hud.showBoss(`${BOSS_NAME}  ·  REVIVED`, 0xff3b2e);
    this.host.hud.setBoss(boss.hp, boss.maxHealth);
    await this.wait(900);
    // He leaps back to the far side of the arena, facing the squad.
    const landX = this.host.ctx.level.tileToWorld(155, 0).x;
    boss.setFlipX(false);
    await this.tween({ targets: boss, x: landX, duration: 650, ease: 'Sine.easeInOut' });
    this.host.ctx.combat.blastFx(boss.x, boss.y + 40, 0.6);
    for (const m of mates) m.sprite.setFlipX(true);
    this.player().setFlipX(true);
    cam.pan((boss.x + this.cageX) / 2, cam.midPoint.y, 700, 'Sine.easeInOut');
    await this.wait(700);
  }

  /** Everyone fires until the boss's health is gone. The boss shoots back and misses. */
  private async volley(mates: Mate[]): Promise<void> {
    const { boss, hud } = this.host;
    hud.setVisible(true);
    boss.play(animKey(SHEETS.enemy, 'shoot'));
    const shooters: Mate[] = [{ sprite: this.player(), nextShot: 0 }, ...mates];
    for (const m of shooters) m.sprite.setFlipX(boss.x < m.sprite.x);
    let bossNext = 0;
    await new Promise<void>((resolve) => {
      const timer = this.scene.time.addEvent({
        delay: 30,
        loop: true,
        callback: () => {
          const now = this.scene.time.now;
          for (const m of shooters) {
            if (now < m.nextShot) continue;
            m.nextShot = now + 160 + Math.random() * 140;
            this.squadShot(m.sprite);
          }
          if (now >= bossNext) {
            bossNext = now + 520;
            this.bossShot(shooters);
          }
          if (boss.hp <= 0) {
            timer.remove();
            resolve();
          }
        },
      });
    });
  }

  private async bossFalls(): Promise<void> {
    const { boss, ctx, hud } = this.host;
    const cam = this.scene.cameras.main;
    boss.finalDeath();
    sfx.explosion(1.6);
    cam.flash(260, 255, 240, 220);
    cam.zoomTo(1.35, 500, 'Sine.easeOut');
    cam.pan(boss.x, boss.y, 500, 'Sine.easeOut');
    for (let i = 0; i < 6; i++) {
      await this.wait(230);
      ctx.combat.blastFx(
        boss.x + Phaser.Math.Between(-50, 50),
        boss.y + Phaser.Math.Between(-50, 40),
        0.9,
      );
    }
    hud.hideBoss();
    await this.tween({ targets: boss, alpha: 0, duration: 900 });
    cam.zoomTo(1, 700, 'Sine.easeInOut');
    cam.pan(this.cageX - 200, cam.midPoint.y, 700, 'Sine.easeInOut');
    await this.wait(700);
  }

  private cheer(mates: Mate[]): void {
    const sprites = [this.player() as Phaser.GameObjects.Sprite, ...mates.map((m) => m.sprite)];
    sprites.forEach((sprite, i) => {
      sprite.setFlipX(false);
      sprite.play(sprite === this.player() ? PLAYER_ANIM.idle : animKey(SHEETS.hero, 'idle'));
      this.scene.tweens.add({
        targets: sprite,
        y: sprite.y - 22,
        duration: 220,
        yoyo: true,
        repeat: 2,
        delay: i * 90,
        ease: 'Quad.easeOut',
      });
    });
    sfx.blip(1046);
  }

  /* ------------------------------------------------------------- volley fx */

  private squadShot(sprite: Phaser.GameObjects.Sprite): void {
    const { boss } = this.host;
    const isHero = sprite === this.player();
    sprite.play(isHero ? PLAYER_ANIM.shoot : animKey(SHEETS.hero, 'shoot'), true);
    const dir = boss.x < sprite.x ? -1 : 1;
    const fromX = sprite.x + dir * 34;
    const fromY = sprite.y + (isHero ? 4 : 2);
    const tracer = this.scene.add
      .image(fromX, fromY, TEX.bullet)
      .setDepth(DEPTH.effects)
      .setFlipX(dir < 0);
    const toX = boss.x - dir * 20 + Phaser.Math.Between(-12, 12);
    const toY = boss.y + Phaser.Math.Between(-40, 30);
    this.scene.tweens.add({
      targets: tracer,
      x: toX,
      y: toY,
      duration: Math.abs(toX - fromX) / 1.1,
      onComplete: () => {
        tracer.destroy();
        if (boss.hp <= 0) return;
        boss.scriptedHit(VOLLEY_HIT);
        this.host.ctx.combat.spark(toX, toY, 0xfff1b0);
      },
    });
    sfx.shot();
  }

  /** The boss sprays at the squad: bullets kick up dirt at their feet. */
  private bossShot(shooters: Mate[]): void {
    const { boss } = this.host;
    const target = Phaser.Utils.Array.GetRandom(shooters).sprite;
    const dir = target.x < boss.x ? -1 : 1;
    const fromX = boss.x + dir * 70;
    const fromY = boss.y + 4;
    const tracer = this.scene.add.image(fromX, fromY, L4_TEX.enemyBullet).setDepth(DEPTH.effects);
    const toX = target.x - dir * Phaser.Math.Between(30, 70);
    const toY = this.feetY - 4;
    tracer.setRotation(Math.atan2(toY - fromY, toX - fromX));
    this.scene.tweens.add({
      targets: tracer,
      x: toX,
      y: toY,
      duration: Math.abs(toX - fromX) / 0.9,
      onComplete: () => {
        tracer.destroy();
        this.host.ctx.combat.spark(toX, toY, 0xc8b89a);
      },
    });
    sfx.shot();
  }

  /* ------------------------------------------------------------- helpers */

  private player(): Phaser.Physics.Arcade.Sprite {
    return this.host.ctx.player;
  }

  /** Run a character to `x` at a soldier's jog. */
  private walk(sprite: Phaser.GameObjects.Sprite, x: number, isHero: boolean): Promise<void> {
    const dx = x - sprite.x;
    if (Math.abs(dx) < 4) return Promise.resolve();
    sprite.setFlipX(dx < 0);
    sprite.play(isHero ? PLAYER_ANIM.run : animKey(SHEETS.hero, 'run'), true);
    return this.tween({ targets: sprite, x, duration: (Math.abs(dx) / 230) * 1000 });
  }

  private idle(sprite: Phaser.GameObjects.Sprite, facing: number): void {
    sprite.setFlipX(facing < 0);
    sprite.play(sprite === this.player() ? PLAYER_ANIM.idle : animKey(SHEETS.hero, 'idle'), true);
  }

  /** Resolves after `ms`; never resolves if the scene shuts down first. */
  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.scene.time.delayedCall(ms, resolve));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) =>
      this.scene.tweens.add({ ...config, onComplete: () => resolve() }),
    );
  }
}
