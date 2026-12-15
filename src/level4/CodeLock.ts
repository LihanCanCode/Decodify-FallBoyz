import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { isTouchDevice } from '@/core/touchDevice';
import { CODE_TIME_S } from '@/level4/constants';
import { sfx } from '@/systems/Sfx';
import { buildTouchKeyboard, ERASE } from '@/ui/TouchKeyboard';

/** On phones the panel moves up to make room for the tappable keyboard. */
const TOUCH_LAYOUT = { panelY: 140, keyboardTop: 290 } as const;

/**
 * Keypad overlay on the caged captive's time bomb. The player types the code
 * word on the keyboard, or taps it on an on-screen one on phones. Wrong guesses reveal progressively stronger hints, so
 * a judge who jumped straight to this level (U on level select) never softlocks.
 *
 *   const ok = await new CodeLock(scene, 'DECODIFY').open();   // false = timer ran out
 */
export class CodeLock {
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly slots: Phaser.GameObjects.Text[] = [];
  private hintText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private typed = '';
  private failures = 0;
  private remaining = CODE_TIME_S;
  private done: ((ok: boolean) => void) | null = null;
  private ticker?: Phaser.Time.TimerEvent;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly code: string,
  ) {}

  open(): Promise<boolean> {
    this.build();
    this.scene.input.keyboard?.on('keydown', this.onKey, this);
    this.ticker = this.scene.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => this.tick(),
    });
    return new Promise((resolve) => {
      this.done = resolve;
    });
  }

  private build(): void {
    const cx = GAME.WIDTH / 2;
    const touch = isTouchDevice();
    const cy = touch ? TOUCH_LAYOUT.panelY : GAME.HEIGHT / 2;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(DEPTH.overlay + 20);
      this.parts.push(o);
      return o;
    };
    add(this.scene.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x000000, 0.55).setOrigin(0));
    add(this.scene.add.rectangle(cx, cy, 620, 250, 0x14100e, 0.97).setStrokeStyle(3, 0xd94a3a));
    add(
      this.scene.add
        .text(cx, cy - 98, 'BOMB LOCK  ·  ENTER THE CODE WORD', {
          fontFamily: GAME.MONO,
          fontSize: '18px',
          color: '#ff8a7a',
        })
        .setOrigin(0.5),
    );
    this.timerText = add(
      this.scene.add
        .text(cx, cy - 62, '', {
          fontFamily: GAME.MONO,
          fontSize: '28px',
          fontStyle: 'bold',
          color: '#ff4a3a',
        })
        .setOrigin(0.5),
    );
    const step = 58;
    const startX = cx - ((this.code.length - 1) * step) / 2;
    for (let i = 0; i < this.code.length; i++) {
      add(
        this.scene.add
          .rectangle(startX + i * step, cy + 4, 46, 54, 0x2a2320)
          .setStrokeStyle(2, 0x6a5a50),
      );
      this.slots.push(
        add(
          this.scene.add
            .text(startX + i * step, cy + 4, '', {
              fontFamily: GAME.MONO,
              fontSize: '30px',
              color: '#ffe9a8',
            })
            .setOrigin(0.5),
        ),
      );
    }
    this.hintText = add(
      this.scene.add
        .text(
          cx,
          cy + 74,
          touch
            ? `Tap the letters  ·  ${ERASE} to erase`
            : 'Type the word on your keyboard  ·  BACKSPACE to erase',
          {
            fontFamily: GAME.FONT,
            fontSize: '15px',
            color: '#d8cfc8',
            align: 'center',
            wordWrap: { width: 580 },
          },
        )
        .setOrigin(0.5),
    );
    if (touch) {
      const type = (key: string) => this.press(key === ERASE ? 'Backspace' : key);
      this.parts.push(
        ...buildTouchKeyboard(this.scene, TOUCH_LAYOUT.keyboardTop, DEPTH.overlay + 20, type),
      );
    }
    this.renderTimer();
  }

  private onKey(event: KeyboardEvent): void {
    this.press(event.key);
  }

  private press(key: string): void {
    if (!this.done) return;
    if (key === 'Backspace') {
      this.typed = this.typed.slice(0, -1);
    } else if (/^[a-zA-Z]$/.test(key) && this.typed.length < this.code.length) {
      this.typed += key.toUpperCase();
      sfx.blip(700);
    } else {
      return;
    }
    this.renderSlots();
    if (this.typed.length === this.code.length) this.check();
  }

  private check(): void {
    if (this.typed === this.code) {
      sfx.blip(1200);
      this.slots.forEach((s) => s.setColor('#7ef2a0'));
      this.scene.time.delayedCall(500, () => this.finish(true));
      return;
    }
    this.failures += 1;
    sfx.blip(160);
    this.scene.cameras.main.shake(160, 0.006);
    this.slots.forEach((s) => s.setColor('#ff6a5a'));
    this.scene.time.delayedCall(350, () => {
      this.typed = '';
      this.renderSlots();
      this.slots.forEach((s) => s.setColor('#ffe9a8'));
    });
    this.hintText.setText(this.hint()).setColor('#ffd166');
  }

  private hint(): string {
    if (this.failures === 1) return 'Wrong. Think back: the word decoded from the helicopter map.';
    if (this.failures === 2) return `Wrong. It starts with "${this.code.slice(0, 4)}"...`;
    return `The map said: ${this.code.split('').join(' ')}`;
  }

  private tick(): void {
    this.remaining -= 1;
    this.renderTimer();
    if (this.remaining <= 5) sfx.blip(900);
    if (this.remaining <= 0) this.finish(false);
  }

  private renderTimer(): void {
    const s = Math.max(0, this.remaining);
    this.timerText.setText(`00:${s.toString().padStart(2, '0')}`);
  }

  private renderSlots(): void {
    this.slots.forEach((slot, i) => slot.setText(this.typed[i] ?? ''));
  }

  private finish(ok: boolean): void {
    if (!this.done) return;
    const resolve = this.done;
    this.done = null;
    this.ticker?.remove();
    this.scene.input.keyboard?.off('keydown', this.onKey, this);
    for (const p of this.parts) p.destroy();
    resolve(ok);
  }
}
