import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { frameOf, SHEETS } from '@/content/characters';
import { CAST } from '@/content/story';
import { DialogueBox } from '@/ui/DialogueBox';
import type { Side } from './config';

export const SIEGE_HUD_KEY = 'SiegeHud';

/** Head crop on a soldier frame, in frame pixels (matches the dialogue box). */
const HEAD = { x: 22, y: 2, w: 38, h: 36 } as const;
const BAR_W = 270;
const BAR_H = 14;
const BAR_TOP = 30;
const LETTERBOX_H = 54;

interface Panel {
  container: Phaser.GameObjects.Container;
  bar: Phaser.GameObjects.Graphics;
  hpText: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Sprite;
  hp: number;
  max: number;
  shownHp: number;
  /** Bar's left edge inside the container. */
  barX: number;
  rightAligned: boolean;
}

/**
 * Screen-space overlay for Level 2. It runs as its own scene on top of the
 * siege so camera zooms (intro fly-over, kill-cam) never distort the HUD.
 */
export class SiegeHud extends Phaser.Scene {
  dialogue!: DialogueBox;
  private panels!: Record<Side, Panel>;
  private bars: Phaser.GameObjects.Rectangle[] = [];
  private incomingText!: Phaser.GameObjects.Text;
  private incomingEdge!: Phaser.GameObjects.Graphics;
  private hintText!: Phaser.GameObjects.Text;
  private keysText!: Phaser.GameObjects.Text;

  constructor() {
    super(SIEGE_HUD_KEY);
  }

  create(): void {
    this.panels = {
      player: this.createPanel('player'),
      enemy: this.createPanel('enemy'),
    };

    this.bars = [
      this.add.rectangle(0, -LETTERBOX_H, GAME.WIDTH, LETTERBOX_H, 0x000000).setOrigin(0),
      this.add.rectangle(0, GAME.HEIGHT, GAME.WIDTH, LETTERBOX_H, 0x000000).setOrigin(0),
    ];
    this.bars.forEach((b) => b.setDepth(DEPTH.overlay - 2));

    this.incomingEdge = this.add
      .graphics()
      .setDepth(DEPTH.hud - 1)
      .setAlpha(0);
    for (let i = 0; i < 14; i++) {
      const a = 0.2 * (1 - i / 14);
      this.incomingEdge.lineStyle(2, 0xff2a2a, a);
      this.incomingEdge.strokeRect(i * 2, i * 2, GAME.WIDTH - i * 4, GAME.HEIGHT - i * 4);
    }
    this.incomingText = this.add
      .text(GAME.WIDTH / 2, 78, '⚠  INCOMING  ⚠', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ff5a5a',
        stroke: '#1a0505',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.hintText = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 24, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#fff4d6',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.keysText = this.add
      .text(GAME.WIDTH / 2, 10, 'ESC pause  ·  R restart  ·  M mute', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.dialogue = new DialogueBox(this, { position: 'top' });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.dialogue.destroy());
  }

  /* ------------------------------------------------------------ panels */

  private createPanel(side: Side): Panel {
    const isPlayer = side === 'player';
    const container = this.add.container(0, -90).setDepth(DEPTH.hud);
    const iconX = isPlayer ? 16 : GAME.WIDTH - 16 - 44;
    const barX = isPlayer ? iconX + 54 : iconX - 10 - BAR_W;

    const frame = this.add.graphics();
    frame.fillStyle(0x0b1118, 0.9).fillRoundedRect(iconX, 10, 44, 44, 8);
    frame.lineStyle(2, isPlayer ? 0x9be07a : 0xff6b81, 1).strokeRoundedRect(iconX, 10, 44, 44, 8);

    const scale = 1.05;
    const icon = this.add
      .sprite(0, 0, isPlayer ? SHEETS.heroUnarmed : SHEETS.enemy, frameOf('idle'))
      .setOrigin(0, 0)
      .setScale(scale)
      .setCrop(HEAD.x, HEAD.y, HEAD.w, HEAD.h);
    icon.setPosition(
      iconX + (44 - HEAD.w * scale) / 2 - HEAD.x * scale,
      10 + (44 - HEAD.h * scale) / 2 - HEAD.y * scale,
    );

    const name = this.add
      .text(
        isPlayer ? barX : barX + BAR_W,
        10,
        isPlayer
          ? `${CAST.hero.toUpperCase()}'S BATTERY`
          : `${CAST.enemyFaction.toUpperCase()} OUTPOST`,
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: isPlayer ? '#b7f0c8' : '#ffb4b4',
          stroke: '#0b1220',
          strokeThickness: 4,
        },
      )
      .setOrigin(isPlayer ? 0 : 1, 0);

    const bar = this.add.graphics();
    const hpText = this.add
      .text(isPlayer ? barX + BAR_W - 4 : barX + 4, BAR_TOP + 1, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(isPlayer ? 1 : 0, 0);

    container.add([frame, icon, name, bar, hpText]);
    const panel: Panel = {
      container,
      bar,
      hpText,
      icon,
      hp: 100,
      max: 100,
      shownHp: 100,
      barX,
      rightAligned: !isPlayer,
    };
    this.drawPanel(panel);
    return panel;
  }

  private drawPanel(p: Panel): void {
    const g = p.bar;
    const x = p.barX;
    const real = Phaser.Math.Clamp(p.hp / p.max, 0, 1);
    const lag = Phaser.Math.Clamp(p.shownHp / p.max, 0, 1);
    g.clear();
    g.fillStyle(0x0b1118, 0.9).fillRoundedRect(x - 3, BAR_TOP - 3, BAR_W + 6, BAR_H + 6, 5);
    g.fillStyle(0x2a1416, 1).fillRect(x, BAR_TOP, BAR_W, BAR_H);
    const lagW = BAR_W * lag;
    g.fillStyle(0xfff1c4, 0.95).fillRect(
      p.rightAligned ? x + BAR_W - lagW : x,
      BAR_TOP,
      lagW,
      BAR_H,
    );
    const color = real > 0.5 ? 0x4ccf7a : real > 0.25 ? 0xf2c14e : 0xe5484d;
    const w = BAR_W * real;
    g.fillStyle(color, 1).fillRect(p.rightAligned ? x + BAR_W - w : x, BAR_TOP, w, BAR_H);
    // Glossy top half and segment ticks.
    g.fillStyle(0xffffff, 0.18).fillRect(x, BAR_TOP, BAR_W, BAR_H / 2 - 1);
    g.fillStyle(0x0b1118, 0.45);
    for (let i = 1; i < 10; i++) g.fillRect(x + (BAR_W * i) / 10, BAR_TOP, 1, BAR_H);
    p.hpText.setText(`${Math.max(0, Math.ceil(p.hp))}`);
  }

  setMax(side: Side, max: number): void {
    const p = this.panels[side];
    p.max = max;
    p.hp = max;
    p.shownHp = max;
    this.drawPanel(p);
  }

  /** Drop a bar to `hp`: the colour falls at once, a pale chunk drains after. */
  setHp(side: Side, hp: number): void {
    const p = this.panels[side];
    p.hp = hp;
    this.drawPanel(p);
    this.tweens.killTweensOf(p);
    this.tweens.add({
      targets: p,
      shownHp: hp,
      delay: 70,
      duration: 260,
      ease: 'Cubic.easeOut',
      onUpdate: () => this.drawPanel(p),
    });
    // Jolt the panel and flash the portrait.
    this.tweens.add({
      targets: p.container,
      x: { from: side === 'player' ? -6 : 6, to: 0 },
      duration: 260,
      ease: 'Elastic.easeOut',
    });
    p.icon.setTintFill(0xffffff);
    this.time.delayedCall(90, () => p.icon.setTint(0xff6060));
    this.time.delayedCall(260, () => p.icon.clearTint());
  }

  showPanels(): void {
    for (const [i, p] of Object.values(this.panels).entries()) {
      this.tweens.add({
        targets: p.container,
        y: 0,
        duration: 520,
        delay: i * 120,
        ease: 'Back.easeOut',
      });
    }
    this.tweens.add({ targets: this.keysText, alpha: 0.7, duration: 400, delay: 300 });
  }

  /* --------------------------------------------------------- cinematic */

  letterbox(on: boolean, ms = 500): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({
        targets: this.bars[0],
        y: on ? 0 : -LETTERBOX_H,
        duration: ms,
        ease: 'Cubic.easeInOut',
      });
      this.tweens.add({
        targets: this.bars[1],
        y: on ? GAME.HEIGHT - LETTERBOX_H : GAME.HEIGHT,
        duration: ms,
        ease: 'Cubic.easeInOut',
        onComplete: () => resolve(),
      });
    });
  }

  /** Typewriter caption, top-left, that fades away on its own. */
  caption(text: string): void {
    const t = this.add
      .text(24, LETTERBOX_H + 12, '', {
        fontFamily: GAME.MONO,
        fontSize: '15px',
        color: '#ffffff',
        backgroundColor: '#00000088',
        padding: { x: 10, y: 6 },
      })
      .setDepth(DEPTH.overlay);
    let shown = 0;
    this.time.addEvent({
      delay: 32,
      repeat: text.length - 1,
      callback: () => t.setText(text.slice(0, ++shown)),
    });
    this.tweens.add({
      targets: t,
      alpha: 0,
      delay: 3600,
      duration: 600,
      onComplete: () => t.destroy(),
    });
  }

  /**
   * Title slam: big text drops in from huge to normal size, shakes the view,
   * then the subtitle sweeps in. Resolves when it has faded (or stays if
   * `hold` is true).
   */
  stamp(title: string, subtitle: string, color: string, hold = false): Promise<void> {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2 - 40;
    const main = this.add
      .text(cx, cy, title, {
        fontFamily: GAME.FONT,
        fontSize: '56px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(3)
      .setAlpha(0);
    main.setShadow(0, 6, '#000000', 14, true, true);
    const sub = this.add
      .text(cx, cy + 50, subtitle, {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#fff4d6',
        stroke: '#0b1220',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setAlpha(0)
      .setLetterSpacing(18);
    const streak = this.add
      .rectangle(cx, cy, GAME.WIDTH, 4, 0xffffff, 0.9)
      .setDepth(DEPTH.overlay - 1)
      .setScale(0, 1);

    return new Promise((resolve) => {
      this.tweens.add({
        targets: main,
        scale: 1,
        alpha: 1,
        duration: 320,
        ease: 'Cubic.easeIn',
        onComplete: () => {
          this.cameras.main.shake(180, 0.006);
          this.tweens.add({
            targets: streak,
            scaleX: 1,
            alpha: 0,
            duration: 420,
            ease: 'Cubic.easeOut',
            onComplete: () => streak.destroy(),
          });
          this.tweens.add({
            targets: sub,
            alpha: 1,
            letterSpacing: 4,
            duration: 520,
            ease: 'Cubic.easeOut',
          });
          if (hold) {
            this.time.delayedCall(600, () => resolve());
            return;
          }
          this.tweens.add({
            targets: [main, sub],
            alpha: 0,
            y: '-=20',
            delay: 1300,
            duration: 450,
            onComplete: () => {
              main.destroy();
              sub.destroy();
              resolve();
            },
          });
        },
      });
    });
  }

  /** Short "OPEN FIRE!" style callout. */
  callout(text: string, color = '#ffd166'): void {
    const t = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 30, text, {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(0.3)
      .setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: t,
      scale: 1.3,
      alpha: 0,
      delay: 750,
      duration: 300,
      onComplete: () => t.destroy(),
    });
  }

  incoming(on: boolean): void {
    this.tweens.killTweensOf([this.incomingText, this.incomingEdge]);
    if (on) {
      this.incomingText.setAlpha(1).setScale(1);
      this.tweens.add({
        targets: this.incomingText,
        alpha: 0.35,
        scale: 1.08,
        duration: 220,
        yoyo: true,
        repeat: -1,
      });
      this.incomingEdge.setAlpha(1);
      this.tweens.add({
        targets: this.incomingEdge,
        alpha: 0.3,
        duration: 220,
        yoyo: true,
        repeat: -1,
      });
    } else {
      this.tweens.add({ targets: [this.incomingText, this.incomingEdge], alpha: 0, duration: 200 });
    }
  }

  hint(text: string | null): void {
    this.tweens.killTweensOf(this.hintText);
    if (text) {
      this.hintText.setText(text);
      this.tweens.add({ targets: this.hintText, alpha: 1, duration: 400 });
      this.tweens.add({
        targets: this.hintText,
        y: GAME.HEIGHT - 28,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.tweens.add({ targets: this.hintText, alpha: 0, duration: 400 });
    }
  }

  /** Slide the health panels away (end of the battle). */
  hidePanels(): void {
    for (const p of Object.values(this.panels)) {
      this.tweens.add({ targets: p.container, y: -90, duration: 400, ease: 'Back.easeIn' });
    }
    this.tweens.add({ targets: this.keysText, alpha: 0, duration: 300 });
  }

  /**
   * Reward card: who was rescued and what they bring. Resolves when the
   * player presses ENTER / SPACE or clicks.
   */
  rewardCard(heading: string, weapon: string, intel: string, portraitTint: number): Promise<void> {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2 + 10;
    const w = 560;
    const h = 220;
    const card = this.add.container(cx, GAME.HEIGHT + h).setDepth(DEPTH.overlay + 2);

    const bg = this.add.graphics();
    bg.fillStyle(0x0b1118, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.lineStyle(3, 0x9fd0ff, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    bg.fillStyle(0x1c2733, 1).fillRect(-w / 2 + 22, -h / 2 + 52, 110, 110);
    bg.lineStyle(2, 0x9fd0ff, 0.8).strokeRect(-w / 2 + 22, -h / 2 + 52, 110, 110);

    const s = 2.7;
    const face = this.add
      .sprite(0, 0, SHEETS.heroUnarmed, frameOf('idle', 2))
      .setOrigin(0, 0)
      .setScale(s)
      .setCrop(HEAD.x, HEAD.y, HEAD.w, HEAD.h)
      .setTint(portraitTint);
    face.setPosition(
      -w / 2 + 22 + (110 - HEAD.w * s) / 2 - HEAD.x * s,
      -h / 2 + 52 + (110 - HEAD.h * s) / 2 - HEAD.y * s,
    );

    const title = this.add
      .text(0, -h / 2 + 24, heading, {
        fontFamily: GAME.FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#9fd0ff',
        stroke: '#0b1220',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    const rowStyle = {
      fontFamily: GAME.FONT,
      fontSize: '17px',
      color: '#f1f5f9',
      wordWrap: { width: 380 },
    };
    const labelStyle = { fontFamily: GAME.MONO, fontSize: '12px', color: '#ffd166' };
    const left = -w / 2 + 152;
    const parts: Phaser.GameObjects.GameObject[] = [
      this.add.text(left, -h / 2 + 58, 'WEAPON ACQUIRED', labelStyle),
      this.add.text(left, -h / 2 + 76, weapon, rowStyle),
      this.add.text(left, -h / 2 + 112, 'INTEL', labelStyle),
      this.add.text(left, -h / 2 + 130, intel, rowStyle),
    ];
    const prompt = this.add
      .text(w / 2 - 18, h / 2 - 14, 'ENTER ▶ continue', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffd166',
      })
      .setOrigin(1, 1);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });

    card.add([bg, face, title, ...parts, prompt]);
    parts.forEach((p, i) => {
      (p as Phaser.GameObjects.Text).setAlpha(0);
      this.tweens.add({ targets: p, alpha: 1, delay: 500 + i * 180, duration: 300 });
    });

    return new Promise((resolve) => {
      this.tweens.add({ targets: card, y: cy, duration: 600, ease: 'Back.easeOut' });
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.input.keyboard?.off('keydown-ENTER', finish);
        this.input.keyboard?.off('keydown-SPACE', finish);
        this.input.off('pointerdown', finish);
        this.tweens.add({
          targets: card,
          y: GAME.HEIGHT + h,
          duration: 380,
          ease: 'Back.easeIn',
          onComplete: () => resolve(),
        });
      };
      // Small delay so the key press that closed the dialogue does not skip the card.
      this.time.delayedCall(450, () => {
        this.input.keyboard?.on('keydown-ENTER', finish);
        this.input.keyboard?.on('keydown-SPACE', finish);
        this.input.on('pointerdown', finish);
      });
    });
  }
}
