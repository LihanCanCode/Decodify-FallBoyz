import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { input, type TouchAction } from '@/systems/InputManager';

interface ButtonSpec {
  x: number;
  y: number;
  radius: number;
  glyph: string;
  /** The keyboard key it stands for, so hints like "F shoot" make sense on a phone. */
  key?: string;
}

const BUTTONS: Record<TouchAction, ButtonSpec> = {
  left: { x: 76, y: GAME.HEIGHT - 76, radius: 42, glyph: '◀' },
  right: { x: 176, y: GAME.HEIGHT - 76, radius: 42, glyph: '▶' },
  down: { x: 126, y: GAME.HEIGHT - 164, radius: 32, glyph: '▼', key: 'S' },
  jump: { x: GAME.WIDTH - 84, y: GAME.HEIGHT - 92, radius: 46, glyph: '⤒' },
  fire: { x: GAME.WIDTH - 190, y: GAME.HEIGHT - 70, radius: 38, glyph: '✷', key: 'F' },
  grenade: { x: GAME.WIDTH - 110, y: GAME.HEIGHT - 190, radius: 30, glyph: '●', key: 'G' },
  knife: { x: GAME.WIDTH - 200, y: GAME.HEIGHT - 160, radius: 30, glyph: '†', key: 'E' },
};

/** What the on-foot levels need; Level 4 adds the knife, the forest walk only walks. */
export const WALK_BUTTONS: readonly TouchAction[] = ['left', 'right'];
export const COMBAT_BUTTONS: readonly TouchAction[] = [
  ...WALK_BUTTONS,
  'down',
  'jump',
  'fire',
  'grenade',
];

/**
 * On-screen controls for touch devices.
 *
 * They talk to the same InputManager as the keyboard, so the player code does
 * not know or care which one is in use. Add buttons here for new actions.
 */
export class TouchControls {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private scene: Phaser.Scene,
    actions: readonly TouchAction[] = COMBAT_BUTTONS,
  ) {
    // Four fingers in total. Pointers belong to the whole game, so do not pile
    // up new ones every time a level starts.
    const missing = 4 - scene.input.manager.pointersTotal;
    if (missing > 0) scene.input.addPointer(missing);
    actions.forEach((action) => this.makeButton(action, BUTTONS[action]));
  }

  private makeButton(action: TouchAction, { x, y, radius, glyph, key }: ButtonSpec): void {
    const circle = this.scene.add
      .circle(x, y, radius, 0xffffff, 0.16)
      .setStrokeStyle(2, 0xffffff, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: false });

    const label = this.scene.add
      .text(x, key ? y - radius * 0.22 : y, glyph, {
        fontFamily: GAME.FONT,
        fontSize: `${Math.round(radius * 0.8)}px`,
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    const press = (down: boolean) => {
      input.setTouch(action, down);
      circle.setFillStyle(0xffffff, down ? 0.34 : 0.16);
    };

    circle.on('pointerdown', () => press(true));
    circle.on('pointerup', () => press(false));
    circle.on('pointerout', () => press(false));
    circle.on('pointerupoutside', () => press(false));

    this.objects.push(circle, label);
    if (!key) return;
    this.objects.push(
      this.scene.add
        .text(x, y + radius * 0.5, key, {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#ffe08a',
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(DEPTH.hud),
    );
  }

  destroy(): void {
    input.releaseTouch();
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }
}
