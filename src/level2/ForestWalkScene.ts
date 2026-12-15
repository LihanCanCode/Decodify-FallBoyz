import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { wearGear } from '@/core/squadSheets';
import { animKey, SHEETS } from '@/content/characters';
import { createBackground } from '@/core/background';
import { isTouchDevice } from '@/core/touchDevice';
import { CANOPY_FRAMES, JUNGLE_TEX } from '@/core/jungleTextures';
import { getLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import { DialogueBox } from '@/ui/DialogueBox';
import { TouchControls, WALK_BUTTONS } from '@/ui/TouchControls';
import { LEVEL2_WALK, SPEAKERS, TINT, type Line, type Talk } from './story';
import { createLevel2Textures, L2_TEX } from './textures';

export const WALK_SCENE_KEY = 'Level2Walk';

const WORLD_W = 1500;
const GROUND_Y = 448;
/** Walking past this x reaches the battery and starts the siege. */
const END_X = WORLD_W - 170;
const HERO_SPEED = 150;
/** How far behind Lihan his teammate keeps pace, px. */
const ALLY_GAP = 58;
/** Pixels per "metre" in the distance readout. */
const PX_PER_M = 4;

/**
 * Level 2, part one: an afternoon walk through the hill-tracts forest.
 *
 * The player walks Lihan to the right (A / D or arrows) with Labib following.
 * At set points the two stop and talk: where Jehad is held and how to get
 * him out. Reaching the end of the path leads into the siege.
 */
export class ForestWalkScene extends Phaser.Scene {
  private levelId = '';
  private hero!: Phaser.GameObjects.Sprite;
  private ally!: Phaser.GameObjects.Sprite;
  private dialogue!: DialogueBox;
  private objective!: Phaser.GameObjects.Text;
  private controls!: Phaser.GameObjects.Text;
  private canWalk = false;
  private talking = false;
  private leaving = false;
  private nextTalk = 0;
  private lastStep = 0;
  /** Bumped to cancel a running sequence (skip, shutdown). */
  private flow = 0;

  constructor() {
    super(WALK_SCENE_KEY);
  }

  create(data: { levelId?: string }): void {
    const def = getLevel(data.levelId ?? gameState.currentLevelId);
    if (!def) {
      this.scene.start(SCENES.TITLE);
      return;
    }
    this.levelId = def.id;
    gameState.startLevel(def.id);
    this.canWalk = false;
    this.talking = false;
    this.leaving = false;
    this.nextTalk = 0;
    this.lastStep = 0;
    this.flow += 1;

    // `?level=level-2&part=siege` jumps straight to the siege (for testing).
    if (new URLSearchParams(window.location.search).get('part') === 'siege') {
      this.scene.start(SCENES.SIEGE, { levelId: def.id });
      return;
    }

    createLevel2Textures(this);
    // The sunlit rainforest used across the game, without its river.
    createBackground(this, { ...resolveTheme('jungle'), water: undefined }, WORLD_W);
    this.addAfternoonLight();
    this.buildGround();
    this.buildProps();

    this.hero = this.add
      .sprite(140, GROUND_Y + 2, SHEETS.heroUnarmed, 0)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.player)
      .play(animKey(SHEETS.heroUnarmed, 'idle'));
    this.ally = this.add
      .sprite(140 - ALLY_GAP, GROUND_Y + 2, SHEETS.heroUnarmed, 0)
      .setOrigin(0.5, 1)
      .setTint(TINT.ally)
      .setDepth(DEPTH.player - 1)
      .play({ key: animKey(SHEETS.heroUnarmed, 'idle'), startFrame: 2 });
    wearGear(this.ally, 0);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_W, GAME.HEIGHT);
    cam.startFollow(this.hero, true, 0.1, 0.1, -120, 0);
    cam.fadeIn(700, 0, 0, 0);

    this.dialogue = new DialogueBox(this, { position: 'top' });
    this.buildHud();
    const touch = isTouchDevice() ? new TouchControls(this, WALK_BUTTONS) : undefined;

    input.clearTransient();
    this.input.keyboard?.on('keydown-ESC', () => this.skipToSiege());
    this.input.keyboard?.on('keydown-P', () => this.pause());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.flow += 1;
      touch?.destroy();
      this.dialogue.destroy();
    });

    void this.opening();
  }

  /* ------------------------------------------------------------ scenery */

  /** A high, warm afternoon sun and a faint golden wash over everything. */
  private addAfternoonLight(): void {
    const sun = this.add
      .image(GAME.WIDTH - 120, 40, L2_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xfff2c4)
      .setScale(7)
      .setAlpha(0.45)
      .setScrollFactor(0)
      .setDepth(DEPTH.background + 1);
    this.tweens.add({
      targets: sun,
      alpha: 0.32,
      scale: 7.6,
      duration: 3600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0xffd58a, 0.07)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.effects + 2);
  }

  /** Rock path with the same tiles and ferns as the jungle levels. */
  private buildGround(): void {
    this.add
      .tileSprite(0, GROUND_Y, WORLD_W, 32, JUNGLE_TEX.rockTop)
      .setOrigin(0)
      .setDepth(DEPTH.tiles);
    this.add
      .tileSprite(0, GROUND_Y + 32, WORLD_W, GAME.HEIGHT - GROUND_Y - 32, JUNGLE_TEX.rock)
      .setOrigin(0)
      .setDepth(DEPTH.tiles);
    for (let x = 0, i = 0; x < WORLD_W; x += 32, i++) {
      if (i % 5 === 2) continue; // leave the odd gap so the path reads as trodden
      this.add
        .image(x, GROUND_Y + 6, JUNGLE_TEX.canopy, i % CANOPY_FRAMES)
        .setOrigin(0, 1)
        .setDepth(DEPTH.tiles + 1);
    }
  }

  private buildProps(): void {
    // Palms behind the path, swaying.
    for (let x = 260; x < WORLD_W - 200; x += 380 + ((x * 7) % 160)) {
      const palm = this.add
        .image(x, GROUND_Y + 4, JUNGLE_TEX.palm)
        .setOrigin(0.5, 1)
        .setScale(1.1)
        .setDepth(DEPTH.tiles - 1);
      this.tweens.add({
        targets: palm,
        angle: { from: -1.5, to: 1.5 },
        duration: 2600 + (x % 900),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Dark foreground leaves that slide past faster than the path: depth.
    for (let x = 120; x < WORLD_W * 1.3; x += 330 + ((x * 13) % 200)) {
      this.add
        .image(x, GAME.HEIGHT + 30, JUNGLE_TEX.canopy, (x >> 4) % CANOPY_FRAMES)
        .setOrigin(0.5, 1)
        .setScale(3.2, 2.6)
        .setTint(0x1f3a1c)
        .setScrollFactor(1.3, 1)
        .setDepth(DEPTH.player + 5);
    }

    // Signpost at the end of the path.
    const signX = END_X + 60;
    const g = this.add.graphics().setDepth(DEPTH.tiles + 2);
    g.fillStyle(0x4a3320).fillRect(signX - 3, GROUND_Y - 58, 6, 60);
    g.fillStyle(0x7d5c33).fillRoundedRect(signX - 40, GROUND_Y - 70, 80, 26, 4);
    g.lineStyle(2, 0x3a2716).strokeRoundedRect(signX - 40, GROUND_Y - 70, 80, 26, 4);
    this.add
      .text(signX, GROUND_Y - 57, 'RUMA ▶', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffe9b8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.tiles + 3);
  }

  private buildHud(): void {
    this.objective = this.add
      .text(GAME.WIDTH - 20, 18, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fff4d6',
        stroke: '#1b2a14',
        strokeThickness: 4,
        align: 'right',
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);
    this.controls = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 22, isTouchDevice() ? LEVEL2_WALK.touchControls : LEVEL2_WALK.controls, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffffff',
        backgroundColor: '#00000077',
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);
  }

  private caption(text: string): void {
    const t = this.add
      .text(20, 18, '', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#00000088',
        padding: { x: 10, y: 6 },
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    let shown = 0;
    this.time.addEvent({
      delay: 32,
      repeat: text.length - 1,
      callback: () => t.setText(text.slice(0, ++shown)),
    });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 4200,
      duration: 600,
      onComplete: () => t.destroy(),
    });
  }

  /* ------------------------------------------------------------ flow */

  /** Resolve after `ms`, unless the flow was cancelled meanwhile. */
  private wait(ms: number): Promise<void> {
    const id = this.flow;
    return new Promise((resolve) => {
      this.time.delayedCall(ms, () => {
        if (this.flow === id) resolve();
      });
    });
  }

  private async opening(): Promise<void> {
    this.caption(LEVEL2_WALK.caption);
    await this.titleCard();
    this.canWalk = true;
    this.tweens.add({ targets: [this.objective, this.controls], alpha: 1, duration: 500 });
  }

  private async titleCard(): Promise<void> {
    const cx = GAME.WIDTH / 2;
    const band = this.add
      .rectangle(0, 210, GAME.WIDTH, 120, 0x000000, 0.45)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setScale(1, 0);
    const title = this.add
      .text(cx, 248, LEVEL2_WALK.title, {
        fontFamily: GAME.FONT,
        fontSize: '50px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2a14',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setAlpha(0)
      .setScale(1.6);
    const sub = this.add
      .text(cx, 298, LEVEL2_WALK.subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffe9a8',
        stroke: '#1b2a14',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setAlpha(0)
      .setLetterSpacing(16);
    this.tweens.add({ targets: band, scaleY: 1, duration: 300, ease: 'Cubic.easeOut' });
    this.tweens.add({
      targets: title,
      alpha: 1,
      scale: 1,
      duration: 420,
      ease: 'Back.easeOut',
      delay: 150,
    });
    this.tweens.add({
      targets: sub,
      alpha: 1,
      letterSpacing: 4,
      duration: 600,
      ease: 'Cubic.easeOut',
      delay: 400,
    });
    await this.wait(2300);
    this.tweens.add({
      targets: [band, title, sub],
      alpha: 0,
      duration: 450,
      onComplete: () => [band, title, sub].forEach((o) => o.destroy()),
    });
    await this.wait(300);
  }

  private async talk(t: Talk): Promise<void> {
    this.talking = true;
    this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
    this.ally.play(animKey(SHEETS.heroUnarmed, 'idle'));
    // Turn to face each other.
    this.hero.setFlipX(this.ally.x < this.hero.x);
    this.ally.setFlipX(this.hero.x < this.ally.x);
    this.tweens.add({ targets: this.controls, alpha: 0.25, duration: 300 });
    this.tweens.add({ targets: this.objective, alpha: 0, duration: 200 });

    const id = this.flow;
    for (const line of t.lines as Line[]) {
      await this.dialogue.say(SPEAKERS[line.who], line.text);
      if (this.flow !== id) return;
    }
    this.dialogue.hide();
    this.hero.setFlipX(false);
    this.tweens.add({ targets: [this.controls, this.objective], alpha: 1, duration: 300 });
    this.talking = false;
  }

  private async leave(): Promise<void> {
    this.leaving = true;
    this.cameras.main.stopFollow();
    this.tweens.add({ targets: [this.objective, this.controls], alpha: 0, duration: 300 });
    for (const s of [this.hero, this.ally]) s.setFlipX(false).play(animKey(SHEETS.heroUnarmed, 'run'));
    this.tweens.add({ targets: this.hero, x: WORLD_W + 60, duration: 1300 });
    this.tweens.add({ targets: this.ally, x: WORLD_W + 20, duration: 1500 });
    await this.wait(700);
    this.cameras.main.fadeOut(700, 0, 0, 0);
    await this.wait(720);
    this.scene.start(SCENES.SIEGE, { levelId: this.levelId, intro: 'full' });
  }

  private skipToSiege(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.flow += 1;
    this.dialogue.hide();
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.time.delayedCall(320, () =>
      this.scene.start(SCENES.SIEGE, { levelId: this.levelId, intro: 'full' }),
    );
  }

  private pause(): void {
    if (this.leaving || this.talking) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId, sceneKey: WALK_SCENE_KEY });
  }

  /* ------------------------------------------------------------ loop */

  override update(time: number, delta: number): void {
    if (!this.hero || this.leaving) return;
    const dt = delta / 1000;

    if (this.canWalk && !this.talking) {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        this.hero.x = Phaser.Math.Clamp(this.hero.x + dir * HERO_SPEED * dt, 40, WORLD_W - 40);
        this.hero.setFlipX(dir < 0);
        this.playLoop(this.hero, 'run');
        if (time - this.lastStep > 300) {
          this.lastStep = time;
          this.dust(this.hero.x - dir * 8);
        }
      } else {
        this.playLoop(this.hero, 'idle');
      }

      const talks = LEVEL2_WALK.talks;
      if (this.nextTalk < talks.length && this.hero.x >= talks[this.nextTalk].atX) {
        void this.talk(talks[this.nextTalk++]);
      } else if (this.hero.x >= END_X) {
        void this.leave();
        return;
      }
    }

    this.followAlly(dt);
    const metres = Math.max(0, Math.round((END_X - this.hero.x) / PX_PER_M));
    this.objective.setText(`${LEVEL2_WALK.objective}\nRidge  ▶  ${metres} m`);
  }

  /** Labib keeps pace a few steps behind, and stops when Lihan stops. */
  private followAlly(dt: number): void {
    if (this.talking) return;
    const behind = this.hero.flipX ? 1 : -1;
    const target = this.hero.x + behind * ALLY_GAP;
    const dx = target - this.ally.x;
    if (Math.abs(dx) > 6) {
      const speed = Math.min(HERO_SPEED * 1.15, Math.abs(dx) * 4);
      this.ally.x += Math.sign(dx) * speed * dt;
      this.ally.setFlipX(dx < 0);
      this.playLoop(this.ally, 'run');
    } else {
      this.ally.setFlipX(this.hero.flipX);
      this.playLoop(this.ally, 'idle');
    }
  }

  private playLoop(sprite: Phaser.GameObjects.Sprite, anim: 'run' | 'idle'): void {
    const key = animKey(SHEETS.heroUnarmed, anim);
    if (sprite.anims.currentAnim?.key !== key) sprite.play(key);
  }

  private dust(x: number): void {
    const puff = this.add.particles(x, GROUND_Y, L2_TEX.puff, {
      speedX: { min: -30, max: 30 },
      speedY: { min: -18, max: -4 },
      lifespan: 450,
      scale: { start: 0.15, end: 0.5 },
      alpha: { start: 0.45, end: 0 },
      tint: 0xc9b48a,
      emitting: false,
    });
    puff.setDepth(DEPTH.player - 2);
    puff.explode(3);
    this.time.delayedCall(600, () => puff.destroy());
  }
}
