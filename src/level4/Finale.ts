import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { wearGear } from '@/core/squadSheets';
import { animKey, frameOf, SHEETS, type SheetKey } from '@/content/characters';
import { BOSS_NAME, CAPTIVE_TINTS, FINAL_CODE, LEVEL4 } from '@/content/story';
import { TEX } from '@/core/textures';
import type { Player } from '@/entities/Player';
import type { Boss } from '@/level4/Boss';
import { CodeLock } from '@/level4/CodeLock';
import { HURT } from '@/level4/constants';
import type { Hud4 } from '@/level4/Hud4';
import { LAST_CAPTIVE, playLines } from '@/level4/speakers';
import { L4_TEX } from '@/level4/textures';
import type { L4Context } from '@/level4/types';
import type { Weather } from '@/level4/Weather';
import { sfx } from '@/systems/Sfx';
import type { DialogueBox } from '@/ui/DialogueBox';

/** Feet sit this far below a soldier sprite's centre (88x72 frames). */
const FEET_OFFSET = 35;
/** Damage per squad bullet and per grenade during the final volley. */
const VOLLEY_HIT = 1.6;
const GRENADE_HIT = 6;
/** The volley stops here: the hero fires the last shot himself. */
const LAST_STAND_HP = 8;
/** Speed of the world while the last bullet flies. */
const SLOW_MO = 0.3;
const GRENADE_ARC = 110;
/** Where the revived boss lands, far enough from the arena wall for the camera to frame him. */
const BOSS_STAND_COL = 160;

/** What the finale needs from the Level 4 scene. */
export interface FinaleHost {
  ctx: L4Context;
  boss: Boss;
  hud: Hud4;
  dialogue: DialogueBox;
  weather: Weather;
  /** Freeze gameplay and hide the HUD (true), or hand control back. */
  setCutscene(on: boolean): void;
  /** Scripted damage that can never kill (the bomb timer running out). */
  scriptedHurt(amount: number): void;
  /** Called once the boss is gone for good. */
  complete(): void;
}

type Role = 'rifle' | 'grenadier';

interface Mate {
  sprite: Phaser.GameObjects.Sprite;
  sheet: SheetKey;
  role: Role;
  nextShot: number;
}

/**
 * The three captives rescued in Levels 1-3, dressed as in their own levels:
 * Labib and Multazam with rifles, Jehad with the grenade launcher he got back in Level 2.
 */
const SQUAD: { sheet: SheetKey; tint?: number; role: Role }[] = [
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[0], role: 'rifle' },
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[1], role: 'grenadier' },
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[2], role: 'rifle' },
];

/**
 * The cage at the end of the arena, and the scripted ending of the fight:
 * code lock -> captive freed -> squad reunites -> the boss rises in the storm
 * -> rifles and grenades together -> the hero's last shot under the lightning
 * -> the storm passes.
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
    // Neel, hands empty, crouched in the corner of the cage.
    this.captive = s.add
      .sprite(cageX, feetY - FEET_OFFSET, SHEETS.heroUnarmed, frameOf('crouchShoot', 0))
      .setTint(CAPTIVE_TINTS[LAST_CAPTIVE])
      .setFlipX(true)
      .setDepth(DEPTH.npcs - 1);
    wearGear(this.captive, LAST_CAPTIVE);
    this.bars = s.add.image(cageX, feetY, L4_TEX.cageBars).setOrigin(0.5, 1).setDepth(DEPTH.npcs);
    this.bomb = s.add.image(cageX, feetY - 18, L4_TEX.timeBomb).setDepth(DEPTH.npcs + 1);
    s.tweens.add({ targets: this.bomb, alpha: 0.55, duration: 380, yoyo: true, repeat: -1 });
    // Slow motion is global to the animation manager: never leak it out of the scene.
    s.events.once('shutdown', () => this.setSlowMotion(false));
  }

  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    const { host } = this;
    host.setCutscene(true);
    this.clearField();
    await this.wait(1700);

    await this.walk(this.player(), this.cageX - 96, 'hero');
    this.idle(this.player(), 'hero', 1);
    // From here the camera is directed by the script, not the hero.
    this.scene.cameras.main.stopFollow();
    this.captive.play(animKey(SHEETS.heroUnarmed, 'idle'));
    await this.say(LEVEL4.bossDown);

    await this.defuse();
    await this.freeCaptive();
    await this.say(LEVEL4.freed);
    await this.handGrenades();

    const mates = await this.squadArrives();
    await this.say(LEVEL4.reunion);

    await this.bossRises(mates);
    await this.say(LEVEL4.revival);

    await this.volley(mates);
    await this.lastShot(mates);
    await this.aftermath(mates);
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
    sfx.freed();
    this.host.ctx.combat.spark(this.cageX, this.feetY - 40, 0xffe08a);
    await this.tween({
      targets: [this.bars, this.bomb],
      y: '-=110',
      alpha: 0,
      duration: 700,
      ease: 'Back.easeIn',
    });
    await this.walk(this.captive, this.cageX - 44, SHEETS.heroUnarmed);
    this.idle(this.captive, SHEETS.heroUnarmed, -1);
  }

  /** The hero tosses Neel a bandolier of grenades. */
  private async handGrenades(): Promise<void> {
    const hero = this.player();
    const nade = this.scene.add
      .image(hero.x + 14, hero.y - 6, L4_TEX.grenade)
      .setDepth(DEPTH.effects);
    sfx.blip(660);
    await this.arc(nade, this.captive.x - 6, this.captive.y - 6, 60, 520);
    nade.destroy();
    this.captive.play(animKey(SHEETS.heroUnarmed, 'crouchShoot'));
    sfx.blip(990);
    await this.wait(600);
    this.idle(this.captive, SHEETS.heroUnarmed, -1);
  }

  /** The three captives rescued in earlier levels run in from the left. */
  private async squadArrives(): Promise<Mate[]> {
    const cam = this.scene.cameras.main;
    const startX = cam.worldView.x - 60;
    const mates: Mate[] = [];
    const arrivals: Promise<void>[] = [];
    SQUAD.forEach((def, i) => {
      const sprite = this.scene.add
        .sprite(startX - i * 50, this.feetY - FEET_OFFSET, def.sheet, frameOf('run'))
        .setDepth(DEPTH.npcs);
      if (def.tint !== undefined) sprite.setTint(def.tint);
      wearGear(sprite, i);
      mates.push({ sprite, sheet: def.sheet, role: def.role, nextShot: 0 });
      arrivals.push(
        this.walk(sprite, this.cageX - 150 - i * 52, def.sheet).then(() =>
          this.idle(sprite, def.sheet, 1),
        ),
      );
    });
    sfx.blip(880);
    await Promise.all(arrivals);
    mates.push({
      sprite: this.captive,
      sheet: SHEETS.heroUnarmed,
      role: 'grenadier',
      nextShot: 0,
    });
    return mates;
  }

  /** Lightning, and the giant drags himself up out of the mud. */
  private async bossRises(mates: Mate[]): Promise<void> {
    const { boss, weather } = this.host;
    const cam = this.scene.cameras.main;
    weather.strike(1);
    cam.shake(700, 0.008);
    await this.wait(500);
    boss.revive();
    this.host.hud.showBoss(`${BOSS_NAME}  ·  REVIVED`, 0xff3b2e);
    this.host.hud.setBoss(boss.hp, boss.maxHealth);
    await this.wait(1200);
    // He rolls back to the far side of the arena, facing the squad.
    const landX = this.host.ctx.level.tileToWorld(BOSS_STAND_COL, 0).x;
    boss.setFlipX(false);
    boss.anim('roll', false);
    await this.tween({ targets: boss, x: landX, duration: 620, ease: 'Sine.easeInOut' });
    this.dust(boss.x, this.feetY, 14);
    sfx.thunder(0.4);
    boss.anim('idle');
    for (const m of mates) m.sprite.setFlipX(true);
    this.player().setFlipX(true);
    cam.pan((boss.x + this.cageX) / 2, cam.midPoint.y, 700, 'Sine.easeInOut');
    await this.wait(700);
  }

  /**
   * Everyone fires: rifles spray, the two grenadiers lob. The boss shoots back
   * and misses. Stops just short of the end; the hero finishes it.
   */
  private async volley(mates: Mate[]): Promise<void> {
    const { boss, hud } = this.host;
    hud.setVisible(true);
    boss.anim('shoot', false);
    const hero: Mate = { sprite: this.player(), sheet: SHEETS.hero, role: 'rifle', nextShot: 0 };
    const shooters = [hero, ...mates];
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
            if (m.role === 'rifle') {
              m.nextShot = now + 160 + Math.random() * 140;
              this.squadShot(m);
            } else {
              m.nextShot = now + 900 + Math.random() * 500;
              this.squadGrenade(m);
            }
          }
          if (now >= bossNext) {
            bossNext = now + 520;
            this.bossShot(shooters);
          }
          if (boss.hp <= LAST_STAND_HP) {
            timer.remove();
            resolve();
          }
        },
      });
    });
  }

  /**
   * The rifles fall silent. He staggers, still trying to raise his gun. The
   * hero fires once; the world slows; lightning splits the sky as he falls.
   */
  private async lastShot(mates: Mate[]): Promise<void> {
    const { boss, hud, weather } = this.host;
    const cam = this.scene.cameras.main;
    const hero = this.player();
    for (const m of mates) this.idle(m.sprite, m.sheet, boss.x < m.sprite.x ? -1 : 1);
    this.idle(hero, 'hero', boss.x < hero.x ? -1 : 1);
    // The HUD lives in this camera: hide it before the close-up zooms in.
    hud.setVisible(false);
    boss.anim('hurt', false);
    await this.wait(900);
    boss.anim('idle');

    const midX = (boss.x + hero.x) / 2;
    cam.zoomTo(1.25, 900, 'Sine.easeInOut');
    cam.pan(midX, hero.y - 20, 900, 'Sine.easeInOut');
    await this.wait(1000);

    this.setSlowMotion(true);
    hero.play(hero.animKey('shoot'), false);
    sfx.shot();
    const dir = boss.x < hero.x ? -1 : 1;
    const tracer = this.scene.add
      .image(hero.x + dir * 34, hero.y + 4, TEX.bullet)
      .setDepth(DEPTH.effects)
      .setScale(1.6)
      .setFlipX(dir < 0);
    // Tweens run at SLOW_MO here, so this short flight takes about 1.5 s.
    await this.tween({ targets: tracer, x: boss.x - dir * 18, y: boss.y - 16, duration: 460 });
    tracer.destroy();

    weather.strike(1);
    boss.scriptedHit(boss.hp, hero.x);
    boss.finalDeath(hero.x);
    hud.hideBoss();
    cam.zoomTo(1.5, 1600, 'Sine.easeOut');
    cam.pan(boss.x, boss.y, 1600, 'Sine.easeOut');
    await this.wait(2600);

    this.setSlowMotion(false);
    this.dust(boss.x, this.feetY, 10);
    await this.wait(1400);
  }

  /** The storm passes. The squad gathers in the quiet. */
  private async aftermath(mates: Mate[]): Promise<void> {
    const { weather } = this.host;
    const cam = this.scene.cameras.main;
    const hero = this.player();
    weather.calm();
    cam.zoomTo(1, 1600, 'Sine.easeInOut');
    cam.pan(hero.x + 60, cam.midPoint.y, 1600, 'Sine.easeInOut');
    const gathering = mates.map((m, i) =>
      this.walk(m.sprite, hero.x - 56 - i * 44, m.sheet, 120).then(() =>
        this.idle(m.sprite, m.sheet, 1),
      ),
    );
    await Promise.all(gathering);
    this.idle(hero, 'hero', 1);
    await this.wait(1200);
    await this.say(LEVEL4.aftermath);
    await this.wait(800);
  }

  /* ------------------------------------------------------------- volley fx */

  private squadShot(m: Mate): void {
    const { boss } = this.host;
    const { sprite } = m;
    const isHero = sprite === this.player();
    sprite.play(isHero ? this.player().animKey('shoot') : animKey(m.sheet, 'shoot'), true);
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
        if (boss.hp <= LAST_STAND_HP) return;
        boss.scriptedHit(VOLLEY_HIT, sprite.x);
        this.host.ctx.combat.spark(toX, toY, 0xfff1b0);
      },
    });
    sfx.shot();
  }

  /** A grenadier lobs one over: Jehad fires his launcher, Neel throws by hand (punch row). */
  private squadGrenade(m: Mate): void {
    const { boss, ctx } = this.host;
    const { sprite } = m;
    sprite.play(animKey(m.sheet, 'shoot'), true);
    const nade = this.scene.add.image(sprite.x, sprite.y - 14, L4_TEX.grenade).setDepth(DEPTH.effects);
    const toX = boss.x + Phaser.Math.Between(-24, 24);
    const toY = this.feetY - 24;
    void this.arc(nade, toX, toY, GRENADE_ARC, 700).then(() => {
      nade.destroy();
      ctx.combat.blastFx(toX, toY, 0.5);
      sfx.explosion(0.3);
      if (boss.hp <= LAST_STAND_HP) return;
      boss.scriptedHit(Math.min(GRENADE_HIT, boss.hp - LAST_STAND_HP), sprite.x);
    });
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

  /** Mud kicked up at someone's feet. */
  private dust(x: number, y: number, amount: number): void {
    const puff = this.scene.add.particles(x, y - 6, L4_TEX.puff, {
      speedX: { min: -160, max: 160 },
      speedY: { min: -120, max: -20 },
      gravityY: 260,
      scale: { start: 0.5, end: 0.15 },
      alpha: { start: 0.7, end: 0 },
      lifespan: { min: 400, max: 800 },
      tint: [0x4a3f33, 0x5e5142, 0x3a3229],
      emitting: false,
    });
    puff.setDepth(DEPTH.effects);
    puff.explode(amount);
    this.scene.time.delayedCall(1000, () => puff.destroy());
  }

  /* ------------------------------------------------------------- helpers */

  private player(): Player {
    return this.host.ctx.player;
  }

  private async say(lines: Parameters<typeof playLines>[1]): Promise<void> {
    await playLines(this.host.dialogue, lines);
    this.host.dialogue.hide();
  }

  /** Slow the world down (tweens and animations; timers stay real-time). */
  private setSlowMotion(on: boolean): void {
    this.scene.tweens.timeScale = on ? SLOW_MO : 1;
    this.scene.anims.globalTimeScale = on ? SLOW_MO : 1;
    if (on) sfx.thunder(0.2);
  }

  /** Run a character to `x`. `speed` in px/s; the default is a soldier's jog. */
  private walk(
    sprite: Phaser.GameObjects.Sprite,
    x: number,
    sheet: SheetKey | 'hero',
    speed = 230,
  ): Promise<void> {
    const dx = x - sprite.x;
    if (Math.abs(dx) < 4) return Promise.resolve();
    sprite.setFlipX(dx < 0);
    sprite.play(sheet === 'hero' ? this.player().animKey('run') : animKey(sheet, 'run'), true);
    if (speed < 200) sprite.anims.timeScale = speed / 230;
    return this.tween({ targets: sprite, x, duration: (Math.abs(dx) / speed) * 1000 }).then(
      () => {
        sprite.anims.timeScale = 1;
      },
    );
  }

  private idle(sprite: Phaser.GameObjects.Sprite, sheet: SheetKey | 'hero', facing: number): void {
    sprite.setFlipX(facing < 0);
    sprite.play(sheet === 'hero' ? this.player().animKey('idle') : animKey(sheet, 'idle'), true);
  }

  /** Throw an object along a parabola to (x, y). */
  private arc(
    obj: Phaser.GameObjects.Image,
    x: number,
    y: number,
    height: number,
    duration: number,
  ): Promise<void> {
    const x0 = obj.x;
    const y0 = obj.y;
    return new Promise((resolve) =>
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration,
        onUpdate: (t) => {
          const p = t.getValue() ?? 1;
          obj.setPosition(x0 + (x - x0) * p, y0 + (y - y0) * p - Math.sin(p * Math.PI) * height);
          obj.rotation += 0.2;
        },
        onComplete: () => resolve(),
      }),
    );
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
