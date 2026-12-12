import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { wearGear } from '@/core/squadSheets';
import { animKey, frameOf, SHEETS, type SheetKey } from '@/content/characters';
import { CAPTIVE_TINTS, CAST, INTRO, LEVEL4 } from '@/content/story';
import { L4_SCENES } from '@/level4/constants';
import { EndingScenery, groundY, lerpColor, mulColor, RIDGE } from '@/level4/EndingScenery';
import type { EndingData } from '@/level4/Level4Scene';
import { playLines } from '@/level4/speakers';
import { sfx } from '@/systems/Sfx';
import { DialogueBox } from '@/ui/DialogueBox';
import { showRankBadge } from '@/ui/RankBadge';

const FEET_OFFSET = 35;
/** Characters' light: moonlit blue at night, white (plus a warm touch) at dawn. */
const NIGHT_TINT = 0x5d6c9e;
const DAWN_TINT = 0xfff0e0;
const WALK_SPEED = 92;
const SUNRISE_MS = 7000;
/** Where the hero stops, a few steps short of the grave; the squad lines up behind. */
const HERO_STOP = RIDGE.flagX - 52;
const SPACING = 54;
const CREDITS = [
  'DECODIFY',
  '',
  'A game by Team FallBoyz',
  'Decode December 2026',
  '',
  'Built with Phaser 3, TypeScript and Vite',
  'Every sprite, sound and backdrop made in code or by hand',
  '',
  `In memory of ${CAST.fallen}`,
];

interface Walker {
  sprite: Phaser.GameObjects.Sprite;
  sheet: SheetKey;
  /** The character's own tint, multiplied by the light. */
  tint: number;
}

/** Lihan leads; Labib, Jehad, Multazam and Neel follow. */
const SQUAD: { sheet: SheetKey; tint: number }[] = [
  { sheet: SHEETS.hero, tint: 0xffffff },
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[0] },
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[1] },
  { sheet: SHEETS.hero, tint: CAPTIVE_TINTS[2] },
  { sheet: SHEETS.heroUnarmed, tint: CAPTIVE_TINTS[3] },
];

/**
 * The ending: the last hour of the night. The squad climbs to the ridge where
 * Hamidur rests, and the sun comes up the moment they reach him. Then mission
 * stats and credits. ESC skips ahead; at the end it returns to level select.
 */
export class EndingScene extends Phaser.Scene {
  private ended = false;
  private dialogue!: DialogueBox;
  private scenery!: EndingScenery;
  private squad: Walker[] = [];
  private stats: EndingData = { score: 0, lives: 0, timeMs: 0 };

  constructor() {
    super(L4_SCENES.ending);
  }

  create(data: EndingData): void {
    this.ended = false;
    this.stats = {
      score: data?.score ?? 0,
      lives: data?.lives ?? 0,
      timeMs: data?.timeMs ?? 0,
      rank: data?.rank,
    };
    this.cameras.main.fadeIn(2000, 0, 0, 0);
    this.scenery = new EndingScenery(this);
    this.squad = this.spawnSquad();
    this.dialogue = new DialogueBox(this, { position: 'top' });
    this.input.keyboard?.on('keydown-ESC', () => void this.showCredits());
    this.events.once('shutdown', () => this.dialogue.destroy());
    void this.play();
  }

  override update(time: number): void {
    this.scenery.update(time);
  }

  private async play(): Promise<void> {
    this.caption("Above the Myanmar base camp  ·  05:41");
    await this.wait(1200);
    await Promise.all(
      this.squad.map((w, i) => this.walkTo(w, HERO_STOP - i * SPACING)),
    );

    // They reach him, and the sun comes up.
    sfx.dawn();
    this.scenery.sunrise(SUNRISE_MS, (light) => this.lightSquad(light));
    this.cameras.main.zoomTo(1.06, SUNRISE_MS, 'Sine.easeInOut');
    await this.wait(2600);

    const hero = this.squad[0]?.sprite;
    hero?.anims.stop();
    hero?.setFrame(frameOf('crouchShoot', 0));
    await this.wait(1600);
    await playLines(this.dialogue, LEVEL4.ending);
    this.dialogue.hide();
    if (hero) hero.play(animKey(SHEETS.hero, 'idle'));
    await this.wait(2200);
    await this.showCredits();
  }

  /* ------------------------------------------------------------- squad */

  private spawnSquad(): Walker[] {
    return SQUAD.map((def, i) => {
      const x = -50 - i * SPACING;
      const sprite = this.add
        .sprite(x, groundY(x) - FEET_OFFSET, def.sheet, frameOf('idle'))
        .setDepth(DEPTH.player - i);
      if (i > 0) wearGear(sprite, i - 1);
      const walker = { sprite, sheet: def.sheet, tint: def.tint };
      this.tintWalker(walker, 0);
      return walker;
    });
  }

  /** Walk up the meadow and the slope, following the ground. */
  private walkTo(w: Walker, x: number): Promise<void> {
    const { sprite, sheet } = w;
    // The friend sheets have a real walk in their crawl row; the hero sheets
    // (rifle and unarmed main hero) have a true crawl there, so they jog slowly.
    const armed = sheet !== SHEETS.friendGreen && sheet !== SHEETS.friendTan;
    sprite.play(animKey(sheet, armed ? 'run' : 'crawl'));
    if (armed) sprite.anims.timeScale = 0.55;
    const from = sprite.x;
    return new Promise((resolve) =>
      this.tweens.addCounter({
        from,
        to: x,
        duration: ((x - from) / WALK_SPEED) * 1000,
        onUpdate: (t) => {
          const nx = t.getValue() ?? x;
          sprite.setPosition(nx, groundY(nx) - FEET_OFFSET);
        },
        onComplete: () => {
          sprite.anims.timeScale = 1;
          sprite.play(animKey(sheet, 'idle'));
          resolve();
        },
      }),
    );
  }

  private lightSquad(light: number): void {
    for (const w of this.squad) this.tintWalker(w, light);
  }

  private tintWalker(w: Walker, light: number): void {
    w.sprite.setTint(mulColor(w.tint, lerpColor(NIGHT_TINT, DAWN_TINT, light)));
  }

  /** A quiet time-and-place caption, bottom left. */
  private caption(text: string): void {
    const label = this.add
      .text(28, GAME.HEIGHT - 34, text, {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#c8d4f0',
      })
      .setDepth(DEPTH.overlay - 1)
      .setAlpha(0);
    this.tweens.chain({
      targets: label,
      tweens: [
        { alpha: 0.9, duration: 1400 },
        { alpha: 0.9, duration: 4200 },
        { alpha: 0, duration: 1400 },
      ],
      onComplete: () => label.destroy(),
    });
  }

  /* ------------------------------------------------------------- credits */

  private async showCredits(): Promise<void> {
    if (this.ended) return;
    this.ended = true;
    this.dialogue.hide();
    sfx.blip(660);

    const shade = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05040a, 0)
      .setOrigin(0)
      .setDepth(DEPTH.overlay);
    await this.tween({ targets: shade, fillAlpha: 0.72, duration: 900 });

    const title = this.text(GAME.WIDTH / 2, 92, 'MISSION COMPLETE', '52px', '#ffe08a').setAlpha(0);
    const sub = this.text(GAME.WIDTH / 2, 142, INTRO.titleCard, '18px', '#d8cfc8').setAlpha(0);
    const minutes = Math.floor(this.stats.timeMs / 60000);
    const seconds = Math.floor((this.stats.timeMs % 60000) / 1000);
    const lines = [
      `Squad rescued      ${CAST.captives.length} / ${CAST.captives.length}`,
      `Final score        ${this.stats.score}`,
      `Lives remaining    ${this.stats.lives}`,
      `Final stage time   ${minutes}:${seconds.toString().padStart(2, '0')}`,
      // The rank's own time line is the final stage's play time; the line above covers it.
      ...(this.stats.rank?.lines.slice(1) ?? []),
    ];
    const stats = this.text(
      GAME.WIDTH / 2,
      228,
      lines.join('\n'),
      '17px',
      '#eaf3ff',
      GAME.MONO,
    ).setAlpha(0);
    stats.setAlign('left');
    await this.tween({ targets: [title, sub], alpha: 1, duration: 700 });
    await this.tween({ targets: stats, alpha: 1, duration: 600 });
    const rank = this.stats.rank;
    const badge = rank
      ? showRankBadge(this, GAME.WIDTH / 2 + 340, 290, rank.rank, DEPTH.overlay + 1)
      : undefined;
    await this.wait(rank ? 4200 : 3200);
    await this.tween({ targets: [title, sub, stats, ...(badge ? [badge] : [])], alpha: 0, duration: 700 });

    const credits = this.text(
      GAME.WIDTH / 2,
      GAME.HEIGHT + 20,
      CREDITS.join('\n'),
      '18px',
      '#c9d6e8',
    );
    credits.setOrigin(0.5, 0);
    await this.tween({
      targets: credits,
      y: (GAME.HEIGHT - credits.height) / 2 - 10,
      duration: 5200,
      ease: 'Sine.easeOut',
    });

    const prompt = this.text(
      GAME.WIDTH / 2,
      GAME.HEIGHT - 26,
      'Press ENTER to return',
      '15px',
      '#ffe08a',
    );
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    let leaving = false;
    const leave = (): void => {
      if (leaving) return;
      leaving = true;
      this.cameras.main.fadeOut(600, 0, 0, 0);
      this.time.delayedCall(650, () => this.scene.start(SCENES.TITLE));
    };
    this.input.keyboard?.once('keydown-ENTER', leave);
    this.input.keyboard?.once('keydown-SPACE', leave);
    this.input.once('pointerdown', leave);
  }

  /* ------------------------------------------------------------- helpers */

  private text(
    x: number,
    y: number,
    content: string,
    size: string,
    color: string,
    font: string = GAME.FONT,
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, content, {
        fontFamily: font,
        fontSize: size,
        fontStyle: font === GAME.FONT ? 'bold' : 'normal',
        color,
        align: 'center',
        lineSpacing: 8,
        stroke: '#05040a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay + 1);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  private tween(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((resolve) => this.tweens.add({ ...config, onComplete: () => resolve() }));
  }
}
