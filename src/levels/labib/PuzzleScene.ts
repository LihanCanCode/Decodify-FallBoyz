import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import { shiftLetter } from './cipher';
import { ANSWER, CIPHER_TEXT } from './story';

export const PUZZLE_SCENE = 'LabibPuzzle';

/** Emitted on the Game scene's event emitter when the puzzle closes. */
export const PUZZLE_RESULT = 'labib:puzzle-result';

export interface PuzzleResult {
  solved: boolean;
  attempts: number;
}

interface PuzzleData {
  /** Text of each recovered intel page, in page order. */
  pages: string[];
}

const DIAL_W = 66;
const DIAL_H = 84;
const DIAL_GAP = 14;
const DIAL_Y = 214;
const GREEN = '#5cf29a';

/**
 * The Kukichin Bahini cipher lock. Eight letter wheels start on the intercepted
 * text; the hero turns each one back three places to read the password.
 *
 * Keyboard: ← → choose a wheel, ↑ ↓ turn it, or just type letters.
 * ENTER tries the code, ESC walks away. Wheels are clickable too.
 *
 * Runs over the paused Game scene and reports back with PUZZLE_RESULT.
 */
export class LabibPuzzleScene extends Phaser.Scene {
  private letters: string[] = [];
  private selected = 0;
  private attempts = 0;
  private done = false;
  private dials: { frame: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text }[] = [];
  private status!: Phaser.GameObjects.Text;

  constructor() {
    super(PUZZLE_SCENE);
  }

  create(data: PuzzleData): void {
    this.letters = [...CIPHER_TEXT];
    this.selected = 0;
    this.attempts = 0;
    this.done = false;
    this.dials = [];
    input.clearTransient();

    const cx = GAME.WIDTH / 2;
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x020507, 0.82)
      .setOrigin(0)
      .setDepth(DEPTH.overlay - 2);
    const panel = this.add.graphics().setDepth(DEPTH.overlay - 1);
    panel.fillStyle(0x07150f, 0.97).fillRoundedRect(36, 26, GAME.WIDTH - 72, GAME.HEIGHT - 52, 12);
    panel
      .lineStyle(3, 0x5cf29a, 0.9)
      .strokeRoundedRect(36, 26, GAME.WIDTH - 72, GAME.HEIGHT - 52, 12);

    this.text(cx, 52, 'KUKICHIN BAHINI  ·  CIPHER LOCK', 24, GREEN, true);
    this.text(cx, 92, `INTERCEPTED PASSWORD:   ${[...CIPHER_TEXT].join(' ')}`, 17, '#ff6b6b', true);
    this.text(cx, 122, 'Turn each wheel to decode it.', 14, '#9fc8b0');

    const total = ANSWER.length * DIAL_W + (ANSWER.length - 1) * DIAL_GAP;
    for (let i = 0; i < ANSWER.length; i++) {
      const x = cx - total / 2 + DIAL_W / 2 + i * (DIAL_W + DIAL_GAP);
      this.createDial(i, x);
    }

    this.status = this.text(cx, 292, '', 16, GREEN, true);

    this.text(cx, 322, 'RECOVERED INTEL', 13, '#ffd166', true);
    const pages = data.pages.map((page, i) => `${i + 1}.  ${page}`).join('\n');
    this.add
      .text(68, 340, pages, {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#d6f5e3',
        lineSpacing: 5,
        wordWrap: { width: GAME.WIDTH - 136 },
      })
      .setDepth(DEPTH.overlay);

    this.text(
      cx,
      GAME.HEIGHT - 44,
      '← →  choose wheel     ↑ ↓  turn     A-Z  type     ENTER  unlock     ESC  back',
      12,
      '#9fc8b0',
    );

    this.refresh();
    this.input.keyboard?.on('keydown', this.onKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.input.keyboard?.off('keydown', this.onKey, this),
    );
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    bold = false,
  ): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, value, {
        fontFamily: GAME.MONO,
        fontSize: `${size}px`,
        color,
        fontStyle: bold ? 'bold' : 'normal',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
  }

  private createDial(index: number, x: number): void {
    const frame = this.add
      .rectangle(x, DIAL_Y, DIAL_W, DIAL_H, 0x0d2318)
      .setStrokeStyle(2, 0x2f6b4a)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.select(index));
    const text = this.add
      .text(x, DIAL_Y, '', {
        fontFamily: GAME.MONO,
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#e8fff1',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 1);
    const arrow = (dy: number, glyph: string, step: number) =>
      this.add
        .text(x, DIAL_Y + dy, glyph, { fontFamily: GAME.MONO, fontSize: '20px', color: GREEN })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 1)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          this.select(index);
          this.turn(step);
        });
    arrow(-DIAL_H / 2 - 16, '▲', 1);
    arrow(DIAL_H / 2 + 16, '▼', -1);
    this.dials.push({ frame, text });
  }

  private onKey(event: KeyboardEvent): void {
    if (this.done) return;
    switch (event.code) {
      case 'ArrowLeft':
        this.select(this.selected - 1);
        return;
      case 'ArrowRight':
      case 'Tab':
        this.select(this.selected + 1);
        return;
      case 'ArrowUp':
        this.turn(1);
        return;
      case 'ArrowDown':
        this.turn(-1);
        return;
      case 'Backspace':
        this.select(this.selected - 1);
        return;
      case 'Enter':
      case 'NumpadEnter':
        this.submit();
        return;
      case 'Escape':
        this.close(false);
        return;
    }
    const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
    if (letter) {
      this.letters[this.selected] = letter;
      sfx.blip(600);
      this.select(Math.min(this.selected + 1, ANSWER.length - 1));
    }
  }

  private select(index: number): void {
    this.selected = (index + ANSWER.length) % ANSWER.length;
    this.refresh();
  }

  private turn(step: number): void {
    this.letters[this.selected] = shiftLetter(this.letters[this.selected] ?? 'A', step);
    sfx.blip(step > 0 ? 700 : 520);
    this.refresh();
  }

  private refresh(): void {
    this.dials.forEach((dial, i) => {
      const active = i === this.selected;
      dial.text.setText(this.letters[i] ?? '');
      dial.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0x2f6b4a);
      dial.frame.setFillStyle(active ? 0x153a27 : 0x0d2318);
    });
  }

  private submit(): void {
    const guess = this.letters.join('');
    if (guess === ANSWER) {
      this.done = true;
      this.status.setText('ACCESS GRANTED').setColor(GREEN);
      this.dials.forEach((dial, i) => {
        this.time.delayedCall(i * 90, () => {
          dial.frame.setFillStyle(0x1f7a4a).setStrokeStyle(3, 0x5cf29a);
          sfx.blip(500 + i * 90);
        });
      });
      this.time.delayedCall(1500, () => this.close(true));
      return;
    }

    this.attempts += 1;
    const right = [...guess].filter((ch, i) => ch === ANSWER[i]).length;
    this.status
      .setText(`ACCESS DENIED  ·  ${right} of ${ANSWER.length} letters in place`)
      .setColor('#ff6b6b');
    sfx.blip(160);
    this.time.delayedCall(110, () => sfx.blip(120));
    this.cameras.main.shake(180, 0.006);
  }

  private close(solved: boolean): void {
    input.clearTransient();
    const game = this.scene.get(SCENES.GAME);
    this.scene.resume(SCENES.GAME);
    game.events.emit(PUZZLE_RESULT, { solved, attempts: this.attempts } satisfies PuzzleResult);
    this.scene.stop();
  }
}
