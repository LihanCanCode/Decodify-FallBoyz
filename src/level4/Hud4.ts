import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { HERO } from '@/level4/constants';
import { L4_TEX } from '@/level4/textures';

const BAR_W = 180;
const BOSS_W = 380;
const BOSS_Y = 84;

/**
 * Level 4 overlay under the shared top HUD: hero health, grenades, controls
 * reminder, and the boss bar. Pinned to the camera.
 */
export class Hud4 {
  private readonly hpBar: Phaser.GameObjects.Rectangle;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly grenadeText: Phaser.GameObjects.Text;
  private readonly bossParts: Phaser.GameObjects.GameObject[] = [];
  private readonly parts: Phaser.GameObjects.GameObject[] = [];
  private bossBar?: Phaser.GameObjects.Rectangle;
  private bossLabel?: Phaser.GameObjects.Text;
  private readonly damageFlash: Phaser.GameObjects.Rectangle;

  constructor(private readonly scene: Phaser.Scene) {
    const d = DEPTH.hud;
    const pin = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(d);
      this.parts.push(o);
      return o;
    };
    pin(scene.add.rectangle(16, 64, BAR_W + 150, 46, 0x0b1220, 0.55).setOrigin(0));
    pin(
      scene.add.text(24, 70, 'HP', { fontFamily: GAME.MONO, fontSize: '13px', color: '#ffb4b4' }),
    );
    pin(scene.add.rectangle(52, 72, BAR_W, 12, 0x3a1414).setOrigin(0));
    this.hpBar = pin(scene.add.rectangle(52, 72, BAR_W, 12, 0x4ad66d).setOrigin(0));
    this.hpText = pin(
      scene.add.text(52 + BAR_W + 6, 69, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffffff',
      }),
    );
    pin(scene.add.image(30, 96, L4_TEX.grenade));
    this.grenadeText = pin(
      scene.add.text(42, 89, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#e8f0c0' }),
    );
    pin(
      scene.add.text(96, 89, 'F shoot  G grenade  E knife  S kneel', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#c9d6e8',
      }),
    );
    this.damageFlash = pin(
      scene.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0xff0000, 0).setOrigin(0),
    ).setDepth(DEPTH.overlay - 5);
  }

  setHealth(hp: number): void {
    const ratio = Phaser.Math.Clamp(hp / HERO.maxHp, 0, 1);
    this.hpBar.width = BAR_W * ratio;
    this.hpBar.fillColor = ratio > 0.5 ? 0x4ad66d : ratio > 0.25 ? 0xffc145 : 0xff4a3a;
    this.hpText.setText(`${Math.ceil(Math.max(0, hp))}`);
  }

  setGrenades(count: number): void {
    this.grenadeText.setText(`x${count}`);
  }

  hurtFlash(): void {
    this.damageFlash.setAlpha(0.28);
    this.scene.tweens.add({ targets: this.damageFlash, alpha: 0, duration: 260 });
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
    this.damageFlash.setVisible(true);
  }

  hideBoss(): void {
    for (const p of this.bossParts) p.destroy();
    this.bossParts.length = 0;
    this.bossBar = undefined;
    this.bossLabel = undefined;
  }
}
