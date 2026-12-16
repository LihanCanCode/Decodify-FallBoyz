import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { WORLDS, sceneFor } from '@/levels/worlds';
import { openCreditsOverlay } from '@/ui/Credits';
import { canToggleFullscreen, toggleFullscreen, watchFullscreen } from '@/ui/fullscreen';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import type { LevelDef } from '@/types';
import { createMenuBackdrop } from './backdrop';
import { createMenuTextures, MENU_TEX } from './menuTextures';
import { LEVEL_TIMES, PREVIEWS } from './previews';

/**
 * The main menu: animated game name, project title, "start story",
 * "continue", and one live preview card per level.
 *
 * Built by `TitleScene` (src/scenes/BootScene.ts), which owns the title text.
 */
export interface MainMenuOptions {
  /** The game name, decoded letter by letter. */
  title: string;
  /** Project title under the name. */
  subtitle: string;
  tagline: string;
}

const INTRO_SEEN_KEY = 'decodify.introSeen';
const CARD_W = 206;
const PREVIEW_H = 116;
const INFO_H = 48;
const CARD_H = PREVIEW_H + INFO_H + 8;
const CARD_TOP = 258;
const BUTTON_Y = 200;
/** Width of each menu button, and the distance between button centres. */
const BUTTON_W = 236;
const BUTTON_STEP = 250;
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$';

interface Focusable {
  row: 0 | 1;
  setFocus(on: boolean): void;
  activate(): void;
}

function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function buildMainMenu(scene: Phaser.Scene, opts: MainMenuOptions): void {
  new MainMenu(scene, opts);
}

class MainMenu {
  private items: Focusable[] = [];
  private focus = -1;
  private leaving = false;
  private creditsOpen = false;
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private chips: Phaser.GameObjects.Container[] = [];
  private readonly levels: LevelDef[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: MainMenuOptions,
  ) {
    this.levels = WORLDS.flatMap((w) => w.levels);
    createMenuTextures(scene);
    // The backdrop cycles through all four mission times of day.
    createMenuBackdrop(scene, 4, (phase) => this.onPhase(phase));
    this.buildTitle();
    this.buildButtons();
    this.buildCards();
    this.buildFooter();
    this.bindKeys();
    // ENTER starts the story on a first visit, and continues after that.
    this.setFocus(introSeen() ? 1 : 0);
    scene.cameras.main.fadeIn(600, 0, 0, 0);
  }

  /* ---------------------------------------------------------- title */

  /**
   * The game name decodes itself: every letter flickers through random
   * glyphs in terminal green, then locks into place left to right with a
   * pop. After that the letters float gently and now and then one glitches.
   */
  private buildTitle(): void {
    const { scene } = this;
    const chars = this.opts.title.split('');
    const style = {
      fontFamily: GAME.FONT,
      fontSize: '72px',
      fontStyle: 'bold',
      color: '#f4f1e6',
      stroke: '#0b1220',
      strokeThickness: 10,
    };
    const widths = chars.map((ch) => {
      const t = scene.add.text(0, 0, ch, style);
      const w = t.width - 10;
      t.destroy();
      return w;
    });
    const total = widths.reduce((a, b) => a + b, 0) + (chars.length - 1) * 4;
    let x = GAME.WIDTH / 2 - total / 2;
    const y = 74;
    const letters = chars.map((ch, i) => {
      const t = scene.add
        .text(x + widths[i] / 2, y, GLYPHS[i % GLYPHS.length], { ...style, color: '#7dff9a' })
        .setOrigin(0.5)
        .setDepth(DEPTH.hud)
        .setAlpha(0);
      t.setShadow(0, 6, '#000000', 12, true, true);
      x += widths[i] + 4;
      return { t, ch, locked: false, baseY: y };
    });

    // Scramble every letter until it locks.
    const scramble = scene.time.addEvent({
      delay: 55,
      loop: true,
      callback: () => {
        for (const l of letters) {
          if (!l.locked) l.t.setText(GLYPHS[Phaser.Math.Between(0, GLYPHS.length - 1)]);
        }
      },
    });
    letters.forEach((l, i) => {
      scene.tweens.add({ targets: l.t, alpha: 1, duration: 200, delay: 200 + i * 40 });
      scene.time.delayedCall(650 + i * 120, () => {
        l.locked = true;
        l.t.setText(l.ch).setColor('#f4f1e6').setScale(1.6);
        scene.tweens.add({ targets: l.t, scale: 1, duration: 320, ease: 'Back.easeOut' });
        const spark = scene.add
          .image(l.t.x, l.t.y, MENU_TEX.glow)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(0x9dffb4)
          .setScale(0.4)
          .setDepth(DEPTH.hud - 1);
        scene.tweens.add({
          targets: spark,
          scale: 2.2,
          alpha: 0,
          duration: 380,
          onComplete: () => spark.destroy(),
        });
        sfx.blip(420 + i * 60);
      });
    });
    const lockedAt = 650 + chars.length * 120;
    scene.time.delayedCall(lockedAt, () => {
      scramble.remove();
      // A warm shine runs across the word.
      letters.forEach((l, i) =>
        scene.time.delayedCall(i * 60, () => {
          l.t.setColor('#ffe08a');
          scene.time.delayedCall(160, () => l.t.setColor('#f4f1e6'));
        }),
      );
      this.buildSubtitle();
      this.scheduleGlitch(letters);
    });

    // Idle float, each letter slightly out of phase.
    const float = (time: number) => {
      for (const [i, l] of letters.entries()) {
        if (l.locked) l.t.y = l.baseY + Math.sin(time / 520 + i * 0.6) * 3;
      }
    };
    scene.events.on(Phaser.Scenes.Events.UPDATE, float);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      scene.events.off(Phaser.Scenes.Events.UPDATE, float),
    );
  }

  private scheduleGlitch(
    letters: { t: Phaser.GameObjects.Text; ch: string; locked: boolean }[],
  ): void {
    const { scene } = this;
    scene.time.delayedCall(Phaser.Math.Between(3000, 6000), () => {
      const l = Phaser.Utils.Array.GetRandom(letters);
      const ox = l.t.x;
      let n = 0;
      scene.time.addEvent({
        delay: 50,
        repeat: 4,
        callback: () => {
          n += 1;
          const done = n >= 5;
          l.t.setText(done ? l.ch : GLYPHS[Phaser.Math.Between(0, GLYPHS.length - 1)]);
          l.t.setColor(done ? '#f4f1e6' : '#7dff9a');
          l.t.x = done ? ox : ox + Phaser.Math.Between(-3, 3);
        },
      });
      this.scheduleGlitch(letters);
    });
  }

  private buildSubtitle(): void {
    const { scene } = this;
    const sub = scene.add
      .text(GAME.WIDTH / 2, 130, '', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#0b1220',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setLetterSpacing(6)
      .setDepth(DEPTH.hud);
    const text = this.opts.subtitle;
    let shown = 0;
    scene.time.addEvent({
      delay: 38,
      repeat: text.length - 1,
      callback: () => {
        sub.setText(text.slice(0, ++shown));
        if (text[shown - 1] !== ' ') sfx.blip(760);
      },
    });
    // Rules either side of the subtitle, drawn outward.
    for (const dir of [-1, 1]) {
      const line = scene.add
        .rectangle(GAME.WIDTH / 2 + dir * 190, 130, 110, 2, 0xffd166, 0.8)
        .setOrigin(dir < 0 ? 1 : 0, 0.5)
        .setScale(0, 1)
        .setDepth(DEPTH.hud);
      scene.tweens.add({
        targets: line,
        scaleX: 1,
        duration: 700,
        delay: 300,
        ease: 'Cubic.easeOut',
      });
    }
    const tag = scene.add
      .text(GAME.WIDTH / 2, 160, this.opts.tagline, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#e8eef8',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.hud);
    scene.tweens.add({ targets: tag, alpha: 0.9, duration: 800, delay: text.length * 38 + 200 });
  }

  /* -------------------------------------------------------- buttons */

  private buildButtons(): void {
    const furthest = this.furthestUnlocked();
    this.addButton(GAME.WIDTH / 2 - BUTTON_STEP, '▶  START STORY', true, () => this.startStory());
    this.addButton(GAME.WIDTH / 2, `↻  CONTINUE  ·  LEVEL ${furthest + 1}`, false, () =>
      this.startLevel(this.levels[furthest]),
    );
    this.addButton(GAME.WIDTH / 2 + BUTTON_STEP, '☰  LEVEL SELECT', false, () =>
      this.openLevelSelect(),
    );
  }

  private addButton(x: number, label: string, primary: boolean, onClick: () => void): void {
    const { scene } = this;
    const w = BUTTON_W;
    const h = 44;
    const base = primary ? 0x2f9e6b : 0x2b3442;
    const hover = primary ? 0x3fc285 : 0x3d4a5e;
    const bg = scene.add.graphics();
    const draw = (fill: number, border: number) => {
      bg.clear();
      bg.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 3, -h / 2 + 4, w, h, 8);
      bg.fillStyle(fill, 0.95).fillRoundedRect(-w / 2, -h / 2, w, h, 8);
      bg.fillStyle(0xffffff, 0.12).fillRoundedRect(-w / 2, -h / 2, w, h / 2, {
        tl: 8,
        tr: 8,
        bl: 0,
        br: 0,
      });
      bg.lineStyle(2, border, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    };
    draw(base, 0x0b1220);
    const text = scene.add
      .text(0, 0, label, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#f4f8ff',
      })
      .setOrigin(0.5);
    const btn = scene.add
      .container(x, BUTTON_Y + 30, [bg, text])
      .setDepth(DEPTH.hud)
      .setAlpha(0);
    btn.setSize(w, h).setInteractive({ useHandCursor: true });
    scene.tweens.add({
      targets: btn,
      y: BUTTON_Y,
      alpha: 1,
      duration: 500,
      delay: 1500 + this.items.length * 120,
      ease: 'Back.easeOut',
    });

    const index = this.items.length;
    const item: Focusable = {
      row: 0,
      setFocus: (on) => {
        draw(on ? hover : base, on ? 0xffd166 : 0x0b1220);
        scene.tweens.add({ targets: btn, scale: on ? 1.06 : 1, duration: 140 });
      },
      activate: onClick,
    };
    btn.on('pointerover', () => this.setFocus(index));
    btn.on('pointerdown', () => {
      this.setFocus(index);
      item.activate();
    });
    this.items.push(item);
  }

  /* ---------------------------------------------------------- cards */

  private buildCards(): void {
    const { scene } = this;
    const n = this.levels.length;
    const gap = 22;
    const total = n * CARD_W + (n - 1) * gap;
    scene.add
      .text(GAME.WIDTH / 2, CARD_TOP - 12, 'SELECT MISSION', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#dbe7ff',
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setLetterSpacing(4)
      .setDepth(DEPTH.hud);
    this.levels.forEach((level, i) => {
      const cx = GAME.WIDTH / 2 - total / 2 + CARD_W / 2 + i * (CARD_W + gap);
      this.buildCard(level, i, cx);
    });
  }

  private buildCard(level: LevelDef, i: number, cx: number): void {
    const { scene } = this;
    const unlocked = save.isUnlocked(level.id);
    const left = cx - CARD_W / 2;
    const time = LEVEL_TIMES[i] ?? LEVEL_TIMES[0];
    /** What the card animation needs from each piece: a y to lift and an alpha. */
    type Part = Phaser.GameObjects.GameObject & {
      y: number;
      alpha: number;
      setAlpha(value: number): unknown;
    };
    /** Every piece of the card, with its resting y and its own alpha. */
    const parts: { obj: Part; y: number; alpha: number }[] = [];
    const add = <T extends Part>(obj: T): T => {
      parts.push({ obj, y: obj.y, alpha: obj.alpha });
      (obj as unknown as Phaser.GameObjects.Components.Depth).setDepth?.(DEPTH.hud);
      return obj;
    };

    const frame = add(scene.add.graphics({ x: 0, y: 0 }));
    const drawFrame = (border: number, width: number) => {
      frame.clear();
      frame.fillStyle(0x000000, 0.4).fillRoundedRect(left + 4, CARD_TOP + 6, CARD_W, CARD_H, 10);
      frame.fillStyle(0x0d1520, 0.94).fillRoundedRect(left, CARD_TOP, CARD_W, CARD_H, 10);
      frame.lineStyle(width, border, 1).strokeRoundedRect(left, CARD_TOP, CARD_W, CARD_H, 10);
    };
    drawFrame(0x3a4a60, 2);

    // Live preview, clipped to the card.
    const pw = CARD_W - 10;
    const preview = add(scene.add.container(left + 5, CARD_TOP + 5));
    const maskShape = scene.make.graphics({}, false);
    maskShape.fillStyle(0xffffff).fillRoundedRect(left + 5, CARD_TOP + 5, pw, PREVIEW_H, 7);
    parts.push({ obj: maskShape, y: 0, alpha: 1 });
    preview.setMask(maskShape.createGeometryMask());
    (PREVIEWS[i] ?? PREVIEWS[0])(scene, preview, pw, PREVIEW_H);

    // Time-of-day chip.
    const chipText = scene.add
      .text(0, 0, time.label, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#0b1220',
      })
      .setOrigin(0, 0.5);
    const chipBg = scene.add.graphics();
    chipBg.fillStyle(time.color, 1).fillRoundedRect(-6, -8, chipText.width + 22, 16, 8);
    chipBg.fillStyle(0x0b1220, 0.8).fillCircle(2, 0, 3);
    chipText.setX(9);
    const chip = add(scene.add.container(left + 14, CARD_TOP + 16, [chipBg, chipText]));
    this.chips[i] = chip;

    const label = add(
      scene.add.text(left + 12, CARD_TOP + PREVIEW_H + 12, `LEVEL ${i + 1}`, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffd166',
      }),
    );
    label.setLetterSpacing(2);
    add(
      scene.add.text(left + 12, CARD_TOP + PREVIEW_H + 27, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        wordWrap: { width: CARD_W - 24 },
      }),
    );
    const best = save.bestFor(level.id);
    if (best) {
      add(
        scene.add
          .text(left + CARD_W - 12, CARD_TOP + PREVIEW_H + 13, `★ ${best.score}`, {
            fontFamily: GAME.MONO,
            fontSize: '11px',
            color: '#b7f0c8',
          })
          .setOrigin(1, 0),
      );
    }

    // Locked: dim the preview and show what unlocks it.
    if (!unlocked) {
      add(scene.add.rectangle(left + 5, CARD_TOP + 5, pw, PREVIEW_H, 0x05080d, 0.62).setOrigin(0));
      add(scene.add.image(cx, CARD_TOP + 44, MENU_TEX.lock));
      add(
        scene.add
          .text(cx, CARD_TOP + 80, `Beat Level ${i} to unlock`, {
            fontFamily: GAME.FONT,
            fontSize: '13px',
            color: '#e8edf5',
          })
          .setOrigin(0.5),
      );
    }

    // Focus pill.
    const pill = add(
      scene.add
        .text(cx, CARD_TOP + PREVIEW_H / 2 + 5, '▶  PLAY', {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#0b1220',
          backgroundColor: '#ffd166',
          padding: { x: 12, y: 5 },
        })
        .setOrigin(0.5)
        .setAlpha(0),
    );

    // Hover zone on top.
    const zone = scene.add
      .zone(cx, CARD_TOP + CARD_H / 2, CARD_W, CARD_H)
      .setInteractive({ useHandCursor: true })
      .setDepth(DEPTH.hud + 1);

    // Cards rise in one after another.
    const lift = { v: -40, a: 0 };
    const place = () => {
      for (const p of parts) {
        p.obj.y = p.y - lift.v;
        if (p.obj !== pill) p.obj.setAlpha(p.alpha * lift.a);
      }
    };
    place();
    scene.tweens.add({
      targets: lift,
      v: 0,
      a: 1,
      duration: 600,
      delay: 1700 + i * 140,
      ease: 'Back.easeOut',
      onUpdate: place,
    });

    const index = this.items.length;
    const item: Focusable = {
      row: 1,
      setFocus: (on) => {
        drawFrame(on ? (unlocked ? 0xffd166 : 0x8a95a8) : 0x3a4a60, on ? 3 : 2);
        scene.tweens.add({
          targets: lift,
          v: on ? 8 : 0,
          duration: 160,
          ease: 'Sine.easeOut',
          onUpdate: place,
        });
        scene.tweens.add({ targets: pill, alpha: on && unlocked ? 1 : 0, duration: 160 });
      },
      activate: () => {
        if (unlocked) {
          this.startLevel(level);
          return;
        }
        sfx.blip(180);
        scene.tweens.add({
          targets: lift,
          v: 4,
          duration: 50,
          yoyo: true,
          repeat: 3,
          onUpdate: place,
        });
        scene.cameras.main.shake(120, 0.003);
      },
    };
    zone.on('pointerover', () => this.setFocus(index));
    zone.on('pointerdown', () => {
      this.setFocus(index);
      item.activate();
    });
    this.items.push(item);
  }

  /** Pulse the time chip of the level whose time of day is on screen. */
  private onPhase(phase: number): void {
    this.chips.forEach((chip, i) => {
      if (!chip) return;
      this.scene.tweens.killTweensOf(chip);
      chip.setScale(1);
      if (i === phase) {
        this.scene.tweens.add({
          targets: chip,
          scale: 1.15,
          duration: 420,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeInOut',
        });
      }
    });
  }

  /* --------------------------------------------------------- footer */

  private buildFooter(): void {
    const { scene } = this;
    this.footer = scene.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 16, this.footerText(), {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
        backgroundColor: '#00000066',
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);
    const mute = scene.add
      .text(GAME.WIDTH - 14, 12, this.muteLabel(), {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: '#00000066',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    const toggle = () => {
      sfx.toggleMute();
      mute.setText(this.muteLabel());
    };
    mute.on('pointerdown', toggle);
    scene.input.keyboard?.on('keydown-M', toggle);
    scene.add
      .text(GAME.WIDTH - 14, 42, 'CREDITS', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: '#00000066',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openCredits());
    if (canToggleFullscreen()) this.buildFullscreenButton();
  }

  private buildFullscreenButton(): void {
    const button = this.scene.add
      .text(GAME.WIDTH - 14, 72, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffffff',
        backgroundColor: '#00000066',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', () => void toggleFullscreen());
    watchFullscreen(this.scene, (isOn) =>
      button.setText(isOn ? 'EXIT FULL SCREEN' : 'FULL SCREEN'),
    );
  }

  /** The credits overlay; the menu ignores keys until it closes. */
  private openCredits(): void {
    if (this.creditsOpen) return;
    this.creditsOpen = true;
    // Let the key that closes the overlay finish before the menu listens again.
    openCreditsOverlay(this.scene, () =>
      this.scene.time.delayedCall(0, () => (this.creditsOpen = false)),
    );
  }

  private footerText(): string {
    return (
      '← → ↑ ↓  select    ENTER  play    1-9  level    L  level select    M  sound' +
      (canToggleFullscreen() ? '    V  full screen' : '') +
      '    U  unlock all    R R  reset'
    );
  }

  private muteLabel(): string {
    return sfx.isMuted ? '♪ OFF' : '♪ ON';
  }

  /* ---------------------------------------------------------- input */

  private bindKeys(): void {
    const kb = this.scene.input.keyboard;
    // Phaser re-dispatches every key event still queued this frame each time a
    // new one arrives, so LEFT then ENTER in one frame arrives as LEFT, LEFT,
    // ENTER. Handle each real key press exactly once.
    const handled = new WeakSet<KeyboardEvent>();
    const once = (fn: () => void) => (event: KeyboardEvent) => {
      if (handled.has(event) || this.creditsOpen) return;
      handled.add(event);
      fn();
    };
    kb?.on(
      'keydown-LEFT',
      once(() => this.move(-1, 0)),
    );
    kb?.on(
      'keydown-RIGHT',
      once(() => this.move(1, 0)),
    );
    kb?.on(
      'keydown-UP',
      once(() => this.move(0, -1)),
    );
    kb?.on(
      'keydown-DOWN',
      once(() => this.move(0, 1)),
    );
    kb?.on(
      'keydown-ENTER',
      once(() => this.items[this.focus]?.activate()),
    );
    kb?.on(
      'keydown-SPACE',
      once(() => this.items[this.focus]?.activate()),
    );
    if (canToggleFullscreen()) {
      kb?.on(
        'keydown-V',
        once(() => void toggleFullscreen()),
      );
    }
    kb?.on('keydown-U', () => {
      save.unlockAll(this.levels.map((l) => l.id));
      this.scene.scene.restart();
    });
    kb?.on('keydown-R', () => this.resetProgress());
    kb?.on('keydown-L', () => this.openLevelSelect());
    kb?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const i = Number(match[1]) - 1;
      const cards = this.items.filter((it) => it.row === 1);
      const card = cards[i];
      if (!card) return;
      this.setFocus(this.items.indexOf(card));
      card.activate();
    });
  }

  private move(dx: number, dy: number): void {
    const current = this.items[this.focus];
    if (!current) return this.setFocus(0);
    if (dy !== 0) {
      const row = Phaser.Math.Clamp(current.row + dy, 0, 1);
      if (row === current.row) return;
      const target = this.items.findIndex((it) => it.row === row);
      if (target >= 0) this.setFocus(target);
      return;
    }
    const sameRow = this.items
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => it.row === current.row);
    const pos = sameRow.findIndex(({ i }) => i === this.focus);
    const next = sameRow[(pos + dx + sameRow.length) % sameRow.length];
    this.setFocus(next.i);
  }

  private setFocus(index: number): void {
    if (index === this.focus || index < 0 || index >= this.items.length) return;
    this.items[this.focus]?.setFocus(false);
    this.focus = index;
    this.items[index].setFocus(true);
    sfx.blip(560);
  }

  /* ----------------------------------------------------------- flow */

  private furthestUnlocked(): number {
    let furthest = 0;
    this.levels.forEach((level, i) => {
      if (save.isUnlocked(level.id)) furthest = i;
    });
    return furthest;
  }

  /** Start the whole story from zero: the ambush, then Level 1, 2, 3, 4 in order. */
  private startStory(): void {
    const first = this.levels[0];
    if (!first || this.leaving) return;
    this.leave(() => {
      gameState.startRun(first.id);
      this.scene.scene.start(SCENES.INTRO);
    });
  }

  /** The level select screen (its U key is the judges' unlock-all shortcut). */
  private openLevelSelect(): void {
    if (this.leaving) return;
    this.leave(() => this.scene.scene.start(SCENES.LEVEL_SELECT));
  }

  private startLevel(level: LevelDef | undefined): void {
    if (!level || this.leaving) return;
    this.leave(() => {
      gameState.startRun(level.id);
      this.scene.scene.start(sceneFor(level), { levelId: level.id });
    });
  }

  private leave(then: () => void): void {
    this.leaving = true;
    sfx.blip(880);
    const cam = this.scene.cameras.main;
    cam.fadeOut(380, 0, 0, 0);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, then);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.scene.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.footer.setText(this.footerText()).setColor('#dbe7ff');
      });
      return;
    }
    save.reset();
    this.scene.scene.restart();
  }
}
