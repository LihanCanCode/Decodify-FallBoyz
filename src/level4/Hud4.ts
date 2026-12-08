import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';

const BOSS_W = 380;
const BOSS_Y = 84;

/**
 * Level 4 overlay under the shared HUD: a controls reminder and the boss
 * bar. Pinned to the camera.
 */
export class Hud4 {
  private readonly bossParts: Phaser.GameObjects.GameObject[] = [];
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private bossBar?: Phaser.GameObjects.Rectangle;
  private bossLabel?: Phaser.GameObjects.Text;

  constructor(private readonly scene: Phaser.Scene) {
    // Health and grenades are in the shared HUD; this adds the controls line under them.
    const hint = scene.add
      .text(18, 92, 'F shoot  G grenade  E knife  S kneel', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#c9d6e8',
        backgroundColor: '#0b1220aa',
        padding: { x: 6, y: 3 },
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);
    this.parts.push(hint);
    // Step aside, like the shared HUD, while a dialogue box covers the top.
    const off = bus.on('dialogue:top', ({ open }) => hint.setVisible(!open));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  }

  showBoss(name: string, color = 0xd93a3a): void {
    this.hideBoss();
    const cx = GAME.WIDTH / 2 + 130;
    const y = BOSS_Y;
    const pin = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(DEPTH.hud);
      this.bossParts.push(o);
      return o;
    };
    pin(this.scene.add.rectangle(cx, y, BOSS_W + 24, 38, 0x0b0b0e, 0.8).setStrokeStyle(2, color));
    pin(this.scene.add.rectangle(cx - BOSS_W / 2, y + 7, BOSS_W, 10, 0x3a1010).setOrigin(0, 0.5));
    this.bossBar = pin(
      this.scene.add.rectangle(cx - BOSS_W / 2, y + 7, BOSS_W, 10, color).setOrigin(0, 0.5),
    );
    this.bossLabel = pin(
      this.scene.add
        .text(cx, y - 8, name.toUpperCase(), {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#ffd0c8',
        })
        .setOrigin(0.5),
    );
  }

  setBoss(hp: number, max: number): void {
    if (!this.bossBar) return;
    this.bossBar.width = BOSS_W * Phaser.Math.Clamp(hp / max, 0, 1);
  }

  setBossLabel(text: string): void {
    this.bossLabel?.setText(text.toUpperCase());
  }

  /** Hide everything during cutscenes (the dialogue box sits up here). */
  setVisible(visible: boolean): void {
    for (const p of [...this.parts, ...this.bossParts]) {
      (p as unknown as Phaser.GameObjects.Components.Visible).setVisible(visible);
    }
  }

  hideBoss(): void {
    for (const p of this.bossParts) p.destroy();
    this.bossParts.length = 0;
    this.bossBar = undefined;
    this.bossLabel = undefined;
  }
}
