import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { animKey, frameOf, SHEETS } from '@/content/characters';
import { CAPTIVE_TINTS, CAST, INTRO, LEVEL4 } from '@/content/story';
import { L4_SCENES } from '@/level4/constants';
import type { EndingData } from '@/level4/Level4Scene';
import { playLines } from '@/level4/speakers';
import { sfx } from '@/systems/Sfx';
import { DialogueBox } from '@/ui/DialogueBox';

const GROUND_Y = 452;
const FEET_OFFSET = 35;
const MEMORIAL_X = 610;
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

/**
 * The ending: dawn over the hills, the squad walks home and stops at a marker
 * for their fallen friend. Then mission stats and credits.
 * ENTER skips ahead; at the end it returns to level select.
 */
export class EndingScene extends Phaser.Scene {
  private ended = false;
  private dialogue!: DialogueBox;
  private stats: EndingData = { score: 0, lives: 0, timeMs: 0 };

  constructor() {
    super(L4_SCENES.ending);
  }

  create(data: EndingData): void {
    this.ended = false;
    this.stats = { score: data?.score ?? 0, lives: data?.lives ?? 0, timeMs: data?.timeMs ?? 0 };
    this.cameras.main.fadeIn(1200, 0, 0, 0);
    this.paintDawn();
    this.dialogue = new DialogueBox(this, { position: 'top' });
    this.input.keyboard?.on('keydown-ESC', () => void this.showCredits());
    this.events.once('shutdown', () => this.dialogue.destroy());
    void this.play();
  }

  private async play(): Promise<void> {
    const squad = this.spawnSquad();
    await Promise.all(
      squad.map((sprite, i) =>
        this.tween({
          targets: sprite,
          x: MEMORIAL_X - 90 - i * 58,
          duration: 4200,
          ease: 'Sine.easeOut',
        }),
      ),
    );
    for (const sprite of squad) sprite.play(animKey(SHEETS.hero, 'idle'));
    await this.wait(600);
    await playLines(this.dialogue, LEVEL4.ending);
    this.dialogue.hide();
    await this.wait(400);
    await this.showCredits();
  }

  /* ------------------------------------------------------------- scenery */

  private paintDawn(): void {
    const g = this.add.graphics().setDepth(DEPTH.background);
    g.fillGradientStyle(0x2a1f4a, 0x2a1f4a, 0xff9a6a, 0xff9a6a, 1);
    g.fillRect(0, 0, GAME.WIDTH, GROUND_Y);

    const sun = this.add
      .circle(GAME.WIDTH * 0.72, GROUND_Y + 40, 70, 0xffd38a)
      .setDepth(DEPTH.background + 1);
    this.tweens.add({ targets: sun, y: GROUND_Y - 150, duration: 14000, ease: 'Sine.easeOut' });
    const glow = this.add.circle(sun.x, sun.y, 130, 0xffb070, 0.25).setDepth(DEPTH.background + 1);
    this.tweens.add({ targets: glow, y: GROUND_Y - 150, duration: 14000, ease: 'Sine.easeOut' });

    this.hills(0x4a3a5a, 330, 0.004, DEPTH.hills);
    this.hills(0x2c2a3a, 390, 0.007, DEPTH.hills + 1);

    const ground = this.add.graphics().setDepth(DEPTH.tiles);
    ground.fillStyle(0x1c1a24, 1);
    ground.fillRect(0, GROUND_Y, GAME.WIDTH, GAME.HEIGHT - GROUND_Y);

    // A rifle planted in the ground with a helmet: the marker for the fallen friend.
    const marker = this.add.graphics().setDepth(DEPTH.items);
    marker.fillStyle(0x15131c, 1);
    marker.fillRect(MEMORIAL_X - 2, GROUND_Y - 58, 4, 58);
    marker.fillRect(MEMORIAL_X - 9, GROUND_Y - 40, 18, 3);
    marker.fillEllipse(MEMORIAL_X, GROUND_Y - 60, 26, 14);
    this.add
      .text(MEMORIAL_X, GROUND_Y + 14, CAST.fallen.toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9b8a8',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.items);
  }

  private hills(color: number, baseY: number, freq: number, depth: number): void {
    const g = this.add.graphics().setDepth(depth);
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(0, GROUND_Y);
    for (let x = 0; x <= GAME.WIDTH; x += 16) {
      g.lineTo(x, baseY + Math.sin(x * freq + baseY) * 34 + Math.sin(x * freq * 2.7) * 14);
    }
    g.lineTo(GAME.WIDTH, GROUND_Y);
    g.closePath();
    g.fillPath();
  }

  private spawnSquad(): Phaser.GameObjects.Sprite[] {
    const tints = [undefined, ...CAPTIVE_TINTS];
    return tints.map((tint, i) => {
      const sprite = this.add
        .sprite(-60 - i * 58, GROUND_Y - FEET_OFFSET, SHEETS.hero, frameOf('run'))
        .setDepth(DEPTH.player - i)
        .play(animKey(SHEETS.hero, 'run'));
      if (tint !== undefined) sprite.setTint(tint);
      return sprite;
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
    await this.wait(3200);
    await this.tween({ targets: [title, sub, stats], alpha: 0, duration: 700 });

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
      this.time.delayedCall(650, () => this.scene.start(SCENES.LEVEL_SELECT));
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
