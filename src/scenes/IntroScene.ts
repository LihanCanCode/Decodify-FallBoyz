import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { wearGear } from '@/core/squadSheets';
import { animKey, frameOf, lastFrameOf, SHEETS, type SheetKey } from '@/content/characters';
import { CAPTIVE_TINTS, CAST, INTRO, TEAM_NAME, type StoryLine } from '@/content/story';
import { createBackground } from '@/core/background';
import {
  createIntroTextures,
  INTRO_TEX,
  TRUCK_BED,
  TRUCK_SIZE,
  TRUCK_WHEELS,
} from '@/core/introTextures';
import { allLevels, sceneFor } from '@/levels/worlds';
import { sfx } from '@/systems/Sfx';
import { DialogueBox, type Speaker } from '@/ui/DialogueBox';

/**
 * Opening cutscene: the squad's truck is ambushed, four soldiers are taken,
 * and a dying friend asks the hero to bring them home. ESC skips at any time.
 * Ends by starting the first level.
 */

const INTRO_SEEN_KEY = 'decodify.introSeen';
const WORLD_W = 3200;
const GROUND_Y = 470;
const TRUCK_START_X = 120;
const AMBUSH_X = 1500;
const DRIVE_MS = 6500;
const ENEMY_RUN_SPEED = 230;
const DRAG_SPEED = 120;

/** Seats in the truck bed, left to right, as x offsets from the truck's left edge. */
const SEATS = [40, 74, 108, 142, 176, 196] as const;

interface Soldier {
  sprite: Phaser.GameObjects.Sprite;
  seat: number;
  /** Landing offset from the truck's left edge after the blast. */
  landing: number;
  role: 'hero' | 'fallen' | 'captive';
  sheet: SheetKey;
}

export function hasSeenIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // storage blocked: the intro simply plays again next time
  }
}

const SPEAKERS: Record<StoryLine['speaker'], Speaker> = {
  hero: { name: CAST.hero, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
  // The dying friend: the unarmed sheet with the blood on it.
  fallen: {
    name: CAST.fallen,
    sheet: SHEETS.friendGreen,
    frame: frameOf('hurt', 1),
    color: '#ffd166',
  },
  enemy: {
    name: `${CAST.enemyFaction} Officer`,
    sheet: SHEETS.enemy,
    frame: frameOf('idle'),
    color: '#ff6b81',
  },
  // Not used by the intro itself; the shared StoryLine type includes them for Level 4.
  captive: {
    name: CAST.captives[0],
    sheet: SHEETS.hero,
    frame: frameOf('idle'),
    color: '#8fd3ff',
    tint: CAPTIVE_TINTS[0],
  },
  squad: { name: TEAM_NAME, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
};

export class IntroScene extends Phaser.Scene {
  private ended = false;
  private truck = { x: TRUCK_START_X, y: GROUND_Y - TRUCK_SIZE.height - 8, bob: 0 };
  private truckBody!: Phaser.GameObjects.Image;
  private wheels: Phaser.GameObjects.Image[] = [];
  private soldiers: Soldier[] = [];
  private ridingTruck = true;
  private dialogue!: DialogueBox;

  constructor() {
    super(SCENES.INTRO);
  }

  create(): void {
    this.ended = false;
    this.ridingTruck = true;
    this.truck = { x: TRUCK_START_X, y: GROUND_Y - TRUCK_SIZE.height - 8, bob: 0 };
    this.wheels = [];
    this.soldiers = [];

    createIntroTextures(this);
    // The jungle look without its river, so the road stays dry.
    createBackground(this, { ...resolveTheme('jungle'), water: undefined }, WORLD_W);
    this.drawRoad();
    this.buildTruck();
    this.buildSquad();
    this.dialogue = new DialogueBox(this, { position: 'top' });
    this.addSkipHint();

    this.cameras.main.setBounds(0, 0, WORLD_W, GAME.HEIGHT);
    this.cameras.main.fadeIn(800, 0, 0, 0);
    this.input.keyboard?.on('keydown-ESC', () => this.finish());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ended = true;
      sfx.stopEngine();
      this.dialogue.destroy();
    });

    void this.play();
  }

  override update(_time: number, delta: number): void {
    if (!this.ridingTruck) return;
    this.truck.bob += delta;
    const bob = Math.sin(this.truck.bob / 90) * 1.5;
    this.truckBody.setPosition(this.truck.x, this.truck.y + bob);
    this.wheels.forEach((wheel, i) => {
      wheel.setPosition(this.truck.x + TRUCK_WHEELS[i].x, this.truck.y + TRUCK_WHEELS[i].y);
      wheel.rotation += delta * 0.012;
    });
    for (const s of this.soldiers) {
      s.sprite.setPosition(this.truck.x + s.seat, this.truck.y + TRUCK_BED.seatY + bob);
    }
  }

  /* ------------------------------------------------------------ script */

  private async play(): Promise<void> {
    await this.drive();
    await this.ambush();
    await this.blast();
    await this.capture();
    await this.farewell();
    await this.titleCard();
    this.finish();
  }

  private async drive(): Promise<void> {
    sfx.startEngine();
    this.cameras.main.startFollow(this.truckBody, true, 0.08, 0.08, -TRUCK_SIZE.width / 2, 0);
    this.caption(INTRO.caption);
    await this.tween({
      targets: this.truck,
      x: AMBUSH_X,
      duration: DRIVE_MS,
      ease: 'Sine.easeOut',
    });
  }

  private async ambush(): Promise<void> {
    const shooterX = this.truck.x + TRUCK_SIZE.width + 180;
    const shooter = this.add
      .sprite(shooterX, GROUND_Y + 4, SHEETS.enemy, frameOf('crouchShoot'))
      .setOrigin(0.5, 1)
      .setFlipX(true)
      .setDepth(DEPTH.enemies);
    const hero = this.soldierByRole('hero');
    this.shout(hero.sprite, INTRO.warning);
    await this.wait(500);

    shooter.play(animKey(SHEETS.enemy, 'crouchShoot'));
    sfx.whistle(0.9);
    const rocket = this.add
      .image(shooterX - 40, GROUND_Y - 40, INTRO_TEX.rocket)
      .setFlipX(true)
      .setDepth(DEPTH.effects);
    const trail = this.add.particles(0, 0, INTRO_TEX.puff, {
      follow: rocket,
      lifespan: 500,
      speed: 10,
      scale: { start: 0.4, end: 1.1 },
      alpha: { start: 0.6, end: 0 },
      tint: 0xb8b8b0,
      frequency: 20,
    });
    trail.setDepth(DEPTH.effects - 1);
    await this.tween({
      targets: rocket,
      x: this.truck.x + 150,
      y: this.truck.y + 60,
      duration: 900,
      ease: 'Quad.easeIn',
    });
    rocket.destroy();
    trail.stop();
    this.time.delayedCall(600, () => trail.destroy());
    void this.tween({ targets: shooter, alpha: 0, x: shooterX + 120, duration: 900 });
  }

  private async blast(): Promise<void> {
    sfx.stopEngine();
    sfx.explosion();
    this.ridingTruck = false;
    this.cameras.main.stopFollow();
    this.cameras.main.flash(350, 255, 236, 200);
    this.cameras.main.shake(900, 0.02);

    const cx = this.truck.x + TRUCK_SIZE.width / 2;
    const cy = this.truck.y + 60;
    this.explode(cx, cy);
    this.truckBody.setTint(0x3c3c3c);
    this.wheels.forEach((w) => w.setTint(0x2a2a2a));
    void this.tween({ targets: this.truckBody, angle: -6, y: this.truck.y + 6, duration: 300 });
    this.burn(cx);

    await Promise.all(this.soldiers.map((s, i) => this.throwSoldier(s, i)));
    await this.wait(900);

    // Dazed: a slow black-out with ringing ears, then the world fades back.
    sfx.tinnitus(3.2);
    this.cameras.main.fadeOut(500, 0, 0, 0);
    await this.wait(1300);
    this.cameras.main.pan(this.truck.x + 40, GAME.HEIGHT / 2, 10);
    this.cameras.main.fadeIn(1600, 0, 0, 0);
    await this.wait(1400);
  }

  private async capture(): Promise<void> {
    const captives = this.soldiers.filter((s) => s.role === 'captive');
    const enterX = this.cameras.main.scrollX + GAME.WIDTH + 60;
    const enemies = captives.map((c, i) =>
      this.add
        .sprite(enterX + i * 50, GROUND_Y + 4, SHEETS.enemy, frameOf('run'))
        .setOrigin(0.5, 1)
        .setFlipX(true)
        .setDepth(DEPTH.enemies)
        .play(animKey(SHEETS.enemy, 'run')),
    );

    await Promise.all(
      enemies.map((enemy, i) => this.walkTo(enemy, captives[i].sprite.x + 36, ENEMY_RUN_SPEED)),
    );
    enemies.forEach((e) => e.play(animKey(SHEETS.enemy, 'idle')));

    for (const line of INTRO.enemyOrder) await this.dialogue.say(SPEAKERS[line.speaker], line.text);
    this.dialogue.hide();

    const exitX = this.cameras.main.scrollX + GAME.WIDTH + 140;
    await Promise.all(enemies.map((enemy, i) => this.drag(enemy, captives[i].sprite, exitX)));
    await this.wait(700);
  }

  private async farewell(): Promise<void> {
    const hero = this.soldierByRole('hero').sprite;
    const fallen = this.soldierByRole('fallen').sprite;

    hero.playReverse(animKey(SHEETS.hero, 'death'));
    await this.wait(900);
    hero.setFlipX(true).play(animKey(SHEETS.hero, 'run'));
    await this.walkTo(hero, fallen.x + 46, 150);
    hero.stop().setFrame(frameOf('crouchShoot'));
    await this.wait(400);

    for (const line of INTRO.farewell) await this.dialogue.say(SPEAKERS[line.speaker], line.text);
    this.dialogue.hide();

    // He is gone.
    void this.tween({ targets: fallen, alpha: 0.55, duration: 1200 });
    fallen.setTint(0x9a9a9a);
    await this.wait(1300);
    hero.setFlipX(false).play(animKey(SHEETS.hero, 'idle'));
    await this.wait(1100);
    this.cameras.main.fadeOut(1200, 0, 0, 0);
    await this.wait(1300);
  }

  private async titleCard(): Promise<void> {
    const cx = GAME.WIDTH / 2;
    const style = { fontFamily: GAME.FONT, color: '#ffffff' };
    const texts = [
      this.add.text(cx, 220, 'DECODIFY', { ...style, fontSize: '64px', fontStyle: 'bold' }),
      this.add.text(cx, 290, INTRO.titleCard, { ...style, fontSize: '22px', color: '#ffd166' }),
      this.add.text(cx, 330, 'Rescue all four. Leave no one behind.', {
        ...style,
        fontSize: '18px',
      }),
    ];
    // The camera is faded out, so draw the card on a fresh, un-faded camera.
    this.cameras.main.resetFX();
    this.cameras.main.setBackgroundColor(0x000000);
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x000000)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 5);
    for (const t of texts)
      t.setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.overlay + 6)
        .setAlpha(0);

    await this.tween({ targets: texts, alpha: 1, duration: 900 });
    await this.wait(1800);
    await this.tween({ targets: texts, alpha: 0, duration: 700 });
  }

  /* ------------------------------------------------------------ set dressing */

  private drawRoad(): void {
    const g = this.add.graphics().setDepth(DEPTH.tiles);
    g.fillStyle(0x4f7a32).fillRect(0, GROUND_Y - 6, WORLD_W, 10);
    g.fillStyle(0x7a5a33).fillRect(0, GROUND_Y + 4, WORLD_W, GAME.HEIGHT - GROUND_Y);
    g.fillStyle(0x5e4426);
    for (let x = 0; x < WORLD_W; x += 46) g.fillRect(x, GROUND_Y + 22, 26, 4);
    g.fillStyle(0x8c6a3e);
    for (let x = 20; x < WORLD_W; x += 70) g.fillRect(x, GROUND_Y + 44, 12, 3);
  }

  private buildTruck(): void {
    this.truckBody = this.add
      .image(this.truck.x, this.truck.y, INTRO_TEX.truck)
      .setOrigin(0, 0)
      .setDepth(DEPTH.player + 1);
    for (const w of TRUCK_WHEELS) {
      this.wheels.push(
        this.add
          .image(this.truck.x + w.x, this.truck.y + w.y, INTRO_TEX.wheel)
          .setDepth(DEPTH.player + 2),
      );
    }
  }

  private buildSquad(): void {
    // [role, tint, landing offset]. The hero and the fallen land to the left.
    // Captives wear the tints they keep for the rest of the game; the fallen
    // friend is on the unarmed, bloodied sheet.
    const roster: Array<[Soldier['role'], number | null, number]> = [
      ['captive', CAPTIVE_TINTS[0], -150],
      ['fallen', null, -420],
      ['captive', CAPTIVE_TINTS[1], -90],
      ['hero', null, -330],
      ['captive', CAPTIVE_TINTS[2], 250],
      ['captive', CAPTIVE_TINTS[3], 300],
    ];
    roster.forEach(([role, tint, landing], i) => {
      const sheet = role === 'fallen' ? SHEETS.friendGreen : SHEETS.hero;
      const sprite = this.add
        .sprite(0, 0, sheet, frameOf('idle', i % 4))
        .setOrigin(0.5, 1)
        .setFlipX(i % 2 === 1)
        .setDepth(DEPTH.player);
      if (tint !== null) {
        sprite.setTint(tint);
        wearGear(sprite, (CAPTIVE_TINTS as readonly number[]).indexOf(tint));
      }
      this.soldiers.push({ sprite, seat: SEATS[i], landing, role, sheet });
    });
  }

  private addSkipHint(): void {
    this.add
      .text(GAME.WIDTH - 12, GAME.HEIGHT - 12, 'ESC  skip    M  mute', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: '#000000aa',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay + 10);
  }

  private caption(text: string): void {
    const t = this.add
      .text(28, 24, text, {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#00000088',
        padding: { x: 10, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, duration: 600, hold: 3200, yoyo: true });
  }

  private shout(target: Phaser.GameObjects.Sprite, text: string): void {
    const bubble = this.add
      .text(target.x, target.y - 70, text, {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#1b1b1b',
        backgroundColor: '#ffffff',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.overlay - 1);
    this.time.delayedCall(1300, () => bubble.destroy());
  }

  /* ------------------------------------------------------------ effects */

  private explode(x: number, y: number): void {
    const burst = this.add.particles(x, y, INTRO_TEX.puff, {
      speed: { min: 90, max: 420 },
      angle: { min: 180, max: 360 },
      scale: { start: 1.8, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: { min: 500, max: 1100 },
      tint: [0xfff1a8, 0xffb347, 0xff6a2b, 0x5a5a5a],
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    burst.setDepth(DEPTH.effects);
    burst.explode(60);
    this.time.delayedCall(1300, () => burst.destroy());
  }

  private burn(cx: number): void {
    const zone = { x: -90, y: -10, width: 180, height: 20 };
    const smoke = this.add.particles(cx, this.truck.y + 40, INTRO_TEX.puff, {
      x: { min: zone.x, max: zone.x + zone.width },
      y: { min: zone.y, max: zone.y + zone.height },
      speedY: { min: -70, max: -30 },
      speedX: { min: -10, max: 25 },
      scale: { start: 0.8, end: 2.6 },
      alpha: { start: 0.55, end: 0 },
      tint: 0x2f2f2f,
      lifespan: 2200,
      frequency: 70,
    });
    smoke.setDepth(DEPTH.effects - 2);
    const fire = this.add.particles(cx, this.truck.y + 55, INTRO_TEX.puff, {
      x: { min: zone.x, max: zone.x + zone.width },
      y: { min: zone.y, max: zone.y + zone.height },
      speedY: { min: -90, max: -40 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffd166, 0xff8c42, 0xff4d2e],
      blendMode: Phaser.BlendModes.ADD,
      lifespan: 600,
      frequency: 35,
    });
    fire.setDepth(DEPTH.effects - 1);
  }

  /* ------------------------------------------------------------ motion helpers */

  private throwSoldier(s: Soldier, index: number): Promise<void> {
    const sprite = s.sprite;
    const fromX = sprite.x;
    const fromY = sprite.y;
    const toX = this.truck.x + s.seat + s.landing;
    const toY = GROUND_Y + 4;
    const height = 120 + (index % 3) * 40;
    sprite.setDepth(DEPTH.player + 3).setFlipX(s.landing < 0);
    sprite.play(animKey(s.sheet, 'death'));
    const t = { v: 0 };
    return this.tween({
      targets: t,
      v: 1,
      duration: 750 + index * 60,
      ease: 'Linear',
      onUpdate: () => {
        sprite.x = Phaser.Math.Linear(fromX, toX, t.v);
        sprite.y = Phaser.Math.Linear(fromY, toY, t.v) - Math.sin(Math.PI * t.v) * height;
      },
    }).then(() => {
      sprite.setDepth(DEPTH.player).setFrame(lastFrameOf('death'));
    });
  }

  private walkTo(sprite: Phaser.GameObjects.Sprite, x: number, speed: number): Promise<void> {
    const duration = (Math.abs(sprite.x - x) / speed) * 1000;
    return this.tween({ targets: sprite, x, duration, ease: 'Linear' });
  }

  private async drag(
    enemy: Phaser.GameObjects.Sprite,
    captive: Phaser.GameObjects.Sprite,
    exitX: number,
  ): Promise<void> {
    enemy.setFlipX(false).play(animKey(SHEETS.enemy, 'run'));
    enemy.anims.timeScale = 0.6;
    captive.setFlipX(true);
    const offset = captive.x - enemy.x;
    const duration = (Math.abs(exitX - enemy.x) / DRAG_SPEED) * 1000;
    await this.tween({
      targets: enemy,
      x: exitX,
      duration,
      ease: 'Linear',
      onUpdate: () => {
        captive.x = enemy.x + offset;
      },
    });
  }

  private soldierByRole(role: Soldier['role']): Soldier {
    const found = this.soldiers.find((s) => s.role === role);
    if (!found) throw new Error(`Intro: no soldier with role ${role}`);
    return found;
  }

  /* ------------------------------------------------------------ flow control */

  /** Resolves after `ms`, or never if the scene has ended (skip). */
  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.time.delayedCall(ms, () => {
        if (!this.ended) resolve();
      });
    });
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({
        ...config,
        onComplete: () => {
          if (!this.ended) resolve();
        },
      });
    });
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    markIntroSeen();
    const first = allLevels()[0];
    if (first) this.scene.start(sceneFor(first), { levelId: first.id });
    else this.scene.start(SCENES.TITLE);
  }
}
