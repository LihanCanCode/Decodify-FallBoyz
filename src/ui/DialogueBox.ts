import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { faceFor } from '@/content/faces';
import { bus } from '@/core/EventBus';
import { sfx } from '@/systems/Sfx';
import { ensureFaceCard, FACE_CARD_SIZE, faceTextureKey } from '@/ui/faceCards';

/**
 * Story dialogue box: portrait, name, typewriter text.
 *
 * The portrait is the speaker's painted face card (`content/faces.ts`), found by
 * name; a speaker without one shows a crop of its sprite sheet instead.
 *
 *   const box = new DialogueBox(scene);
 *   await box.say(speaker, 'Hello.');   // resolves when the player advances
 *   box.destroy();
 *
 * ENTER / SPACE / click finishes the current line, then advances.
 * Everything is pinned to the camera, so it works in scrolling scenes.
 */
export interface Speaker {
  name: string;
  /** Spritesheet key and frame used for the portrait. */
  sheet: string;
  frame: number;
  /** Name colour, CSS string. */
  color: string;
  /** Optional portrait tint. */
  tint?: number;
  /** Head crop in source-frame pixels, for sheets that are not 88x72 soldiers. */
  crop?: { x: number; y: number; w: number; h: number };
}

export interface DialogueOptions {
  /** `top` keeps action on the ground visible (cutscenes). Default `bottom`. */
  position?: 'top' | 'bottom';
}

const BOX_H = 132;
const BOX_MARGIN = 40;
const PORTRAIT_SIZE = 100;
const TYPE_MS = 26;
/** Portrait crop around the head, in source-frame pixels. */
const HEAD_CROP = { x: 22, y: 2, w: 38, h: 36 } as const;
const PORTRAIT_SCALE = 2.6;

/** How many top-of-screen boxes are showing right now (the HUD checks it when it starts). */
let topBoxesOpen = 0;
export function isTopDialogueOpen(): boolean {
  return topBoxesOpen > 0;
}

export class DialogueBox {
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly portrait: Phaser.GameObjects.Sprite;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly bodyText: Phaser.GameObjects.Text;
  private readonly prompt: Phaser.GameObjects.Text;
  private typing: Phaser.Time.TimerEvent | null = null;
  private fullText = '';
  private resolveLine: (() => void) | null = null;
  private readonly box: { x: number; y: number; w: number; h: number };
  private readonly pic: { x: number; y: number; size: number };
  private readonly atTop: boolean;
  private shown = false;

  constructor(
    private readonly scene: Phaser.Scene,
    options: DialogueOptions = {},
  ) {
    this.atTop = options.position === 'top';
    const boxY = options.position === 'top' ? 20 : GAME.HEIGHT - BOX_H - 20;
    this.box = { x: BOX_MARGIN, y: boxY, w: GAME.WIDTH - BOX_MARGIN * 2, h: BOX_H };
    this.pic = { x: this.box.x + 16, y: this.box.y + 16, size: PORTRAIT_SIZE };
    const BOX = this.box;
    const PORTRAIT = this.pic;
    const depth = DEPTH.overlay;
    this.frame = scene.add.graphics().setScrollFactor(0).setDepth(depth);
    this.portrait = scene.add.sprite(0, 0, '__DEFAULT').setScrollFactor(0).setDepth(depth + 1);
    this.nameText = scene.add
      .text(PORTRAIT.x + PORTRAIT.size + 20, BOX.y + 14, '', {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
      })
      .setScrollFactor(0)
      .setDepth(depth + 1);
    this.bodyText = scene.add
      .text(PORTRAIT.x + PORTRAIT.size + 20, BOX.y + 44, '', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#f1f5f9',
        lineSpacing: 6,
        wordWrap: { width: BOX.w - PORTRAIT.size - 60 },
      })
      .setScrollFactor(0)
      .setDepth(depth + 1);
    this.prompt = scene.add
      .text(BOX.x + BOX.w - 16, BOX.y + BOX.h - 12, 'ENTER ▶', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffd166',
      })
      .setOrigin(1, 1)
      .setScrollFactor(0)
      .setDepth(depth + 1);
    scene.tweens.add({ targets: this.prompt, alpha: 0.25, duration: 500, yoyo: true, repeat: -1 });

    this.parts.push(this.frame, this.portrait, this.nameText, this.bodyText, this.prompt);
    this.setVisible(false);

    scene.input.keyboard?.on('keydown-ENTER', this.advance, this);
    scene.input.keyboard?.on('keydown-SPACE', this.advance, this);
    scene.input.on('pointerdown', this.advance, this);
    // A scene that stops with its box still up must not leave the HUD hidden.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.shown) this.setVisible(false);
    });
  }

  /** Show one line; resolves when the player dismisses it. */
  say(speaker: Speaker, text: string): Promise<void> {
    this.setVisible(true);
    this.drawFrame(speaker.color);
    this.showPortrait(speaker);
    this.nameText.setText(speaker.name).setColor(speaker.color);
    this.startTyping(text);
    return new Promise((resolve) => {
      this.resolveLine = resolve;
    });
  }

  hide(): void {
    this.setVisible(false);
  }

  destroy(): void {
    this.typing?.remove();
    this.scene.input.keyboard?.off('keydown-ENTER', this.advance, this);
    this.scene.input.keyboard?.off('keydown-SPACE', this.advance, this);
    this.scene.input.off('pointerdown', this.advance, this);
    if (this.shown) this.setVisible(false);
    for (const part of this.parts) part.destroy();
  }

  private advance(): void {
    if (!this.resolveLine) return;
    if (this.typing) {
      this.finishTyping();
      return;
    }
    const resolve = this.resolveLine;
    this.resolveLine = null;
    resolve();
  }

  private startTyping(text: string): void {
    this.typing?.remove();
    this.fullText = text;
    this.bodyText.setText('');
    this.prompt.setVisible(false);
    let shown = 0;
    this.typing = this.scene.time.addEvent({
      delay: TYPE_MS,
      repeat: text.length - 1,
      callback: () => {
        shown += 1;
        this.bodyText.setText(text.slice(0, shown));
        if (shown % 3 === 0 && text[shown - 1] !== ' ') sfx.blip(520 + (shown % 5) * 40);
        if (shown >= text.length) this.finishTyping();
      },
    });
  }

  private finishTyping(): void {
    this.typing?.remove();
    this.typing = null;
    this.bodyText.setText(this.fullText);
    this.prompt.setVisible(true);
  }

  private drawFrame(color: string): void {
    const BOX = this.box;
    const PORTRAIT = this.pic;
    const accent = Phaser.Display.Color.HexStringToColor(color).color;
    this.frame.clear();
    this.frame.fillStyle(0x0b1118, 0.92).fillRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 10);
    this.frame.lineStyle(3, accent, 1).strokeRoundedRect(BOX.x, BOX.y, BOX.w, BOX.h, 10);
    this.frame.fillStyle(0x1c2733, 1).fillRect(PORTRAIT.x, PORTRAIT.y, PORTRAIT.size, PORTRAIT.size);
    this.frame.lineStyle(2, accent, 0.8).strokeRect(PORTRAIT.x, PORTRAIT.y, PORTRAIT.size, PORTRAIT.size);
  }

  private showPortrait(speaker: Speaker): void {
    const PORTRAIT = this.pic;
    const face = faceFor(speaker.name);
    const photo = face && `face-photo-${face}`;
    if (photo && this.scene.textures.exists(photo)) {
      this.portrait
        .setTexture(photo)
        .setCrop()
        .clearTint()
        .setOrigin(0, 0)
        .setDisplaySize(PORTRAIT.size, PORTRAIT.size)
        .setPosition(PORTRAIT.x, PORTRAIT.y);
      return;
    }
    if (face && ensureFaceCard(this.scene, face)) {
      this.portrait
        .setTexture(faceTextureKey(face))
        .setCrop()
        .clearTint()
        .setOrigin(0, 0)
        .setScale(PORTRAIT.size / FACE_CARD_SIZE)
        .setPosition(PORTRAIT.x, PORTRAIT.y);
      return;
    }
    const crop = speaker.crop ?? HEAD_CROP;
    // A larger crop is scaled down so the head fills the same square.
    const s = (PORTRAIT_SCALE * HEAD_CROP.w) / crop.w;
    this.portrait.setTexture(speaker.sheet, speaker.frame).setScale(s).setOrigin(0, 0);
    this.portrait.setCrop(crop.x, crop.y, crop.w, crop.h);
    // Place the cropped head in the middle of the portrait square.
    const cropW = crop.w * s;
    const cropH = crop.h * s;
    this.portrait.setPosition(
      PORTRAIT.x + (PORTRAIT.size - cropW) / 2 - crop.x * s,
      PORTRAIT.y + (PORTRAIT.size - cropH) / 2 - crop.y * s,
    );
    if (speaker.tint !== undefined) this.portrait.setTint(speaker.tint);
    else this.portrait.clearTint();
  }

  private setVisible(visible: boolean): void {
    for (const part of this.parts) (part as unknown as Phaser.GameObjects.Components.Visible).setVisible(visible);
    // A box at the top sits where the HUD is, so the HUD steps aside for it.
    if (this.atTop && visible !== this.shown) {
      topBoxesOpen = Math.max(0, topBoxesOpen + (visible ? 1 : -1));
      bus.emit('dialogue:top', { open: visible });
    }
    this.shown = visible;
  }
}
