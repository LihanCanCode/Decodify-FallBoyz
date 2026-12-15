import { COMBAT_TEX } from '@/core/combatTextures';
import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { gameState, MAX_HP } from '@/systems/GameState';
import { godMode } from '@/systems/GodMode';
import { isTopDialogueOpen } from '@/ui/DialogueBox';
import { isTouchDevice } from '@/core/touchDevice';
import { input } from '@/systems/InputManager';
import { COMBAT_BUTTONS, TouchControls } from '@/ui/TouchControls';

const HP_BAR_W = 180;

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private grenadeText!: Phaser.GameObjects.Text;
  private hpBar!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private damageFlash!: Phaser.GameObjects.Rectangle;
  private shownHp = MAX_HP;
  private toast!: Phaser.GameObjects.Text;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  /** The gameplay scene this HUD belongs to (pause targets it). */
  private target: string = SCENES.GAME;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string; target?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    this.target = data.target ?? SCENES.GAME;
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b1220, 0.5)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(48, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(136, 27, '', { fontFamily: GAME.MONO, fontSize: '14px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 16, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    // Grenades: the same counter in every on-foot level.
    this.add.image(268, 27, COMBAT_TEX.grenade).setScale(1.3).setDepth(DEPTH.hud);
    this.grenadeText = this.add
      .text(282, 27, '', { fontFamily: GAME.FONT, fontSize: '18px', color: '#c9f29b' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.buildHealth();

    const godBadge = this.add
      .text(GAME.WIDTH - 62, 52, 'GOD MODE', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffe066',
        backgroundColor: '#0b1220cc',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.hud)
      .setVisible(godMode.on);
    this.unsubscribers.push(bus.on('god:changed', ({ on }) => godBadge.setVisible(on)));

    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '16px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 74, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#ffffff',
        backgroundColor: '#0b1220cc',
        padding: { x: 14, y: 8 },
        align: 'center',
        wordWrap: { width: 620 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('grenades:changed', () => this.refreshStats()),
      bus.on('hp:changed', ({ hp }) => this.refreshHealth(hp)),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('toast:clear', () => this.hideToast()),
      bus.on('dialogue:top', ({ open }) => this.stepAside(open)),
    );
    // A box may already be up (a level that opens with dialogue).
    if (isTopDialogueOpen()) this.cameras.main.setAlpha(0);

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (isTouchDevice()) {
      // Level 4 has its own knife key; elsewhere fire strikes when unarmed.
      const inLevel4 = this.target !== SCENES.GAME;
      this.touch = new TouchControls(this, inLevel4 ? [...COMBAT_BUTTONS, 'knife'] : COMBAT_BUTTONS);
      // The bottom of the screen belongs to the buttons (and thumbs).
      this.toast.setY(118);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  /** Health bar under the top bar, the same in every on-foot level. */
  private buildHealth(): void {
    this.add.rectangle(16, 60, HP_BAR_W + 76, 24, 0x0b1220, 0.55).setOrigin(0).setDepth(DEPTH.hud - 1);
    this.add
      .text(24, 72, 'HP', { fontFamily: GAME.MONO, fontSize: '13px', color: '#ffb4b4' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.add.rectangle(50, 66, HP_BAR_W, 12, 0x3a1414).setOrigin(0).setDepth(DEPTH.hud);
    this.hpBar = this.add.rectangle(50, 66, HP_BAR_W, 12, 0x4ad66d).setOrigin(0).setDepth(DEPTH.hud);
    this.hpText = this.add
      .text(56 + HP_BAR_W, 72, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#ffffff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.damageFlash = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0xff0000, 0)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 2);
    this.shownHp = gameState.hp;
    this.refreshHealth(gameState.hp);
  }

  private refreshHealth(hp: number): void {
    const ratio = Phaser.Math.Clamp(hp / MAX_HP, 0, 1);
    this.hpBar.width = HP_BAR_W * ratio;
    this.hpBar.fillColor = ratio > 0.5 ? 0x4ad66d : ratio > 0.25 ? 0xffc145 : 0xff4a3a;
    this.hpText.setText(`${Math.ceil(hp)}`);
    // a red flash on every hit
    if (hp < this.shownHp) {
      this.tweens.killTweensOf(this.damageFlash);
      this.damageFlash.setAlpha(0.26);
      this.tweens.add({ targets: this.damageFlash, alpha: 0, duration: 260 });
    }
    this.shownHp = hp;
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    this.grenadeText.setText(`× ${gameState.grenades}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private hideToast(): void {
    this.tweens.killTweensOf(this.toast);
    this.tweens.add({ targets: this.toast, alpha: 0, duration: 200 });
  }

  /** Fade the HUD out while a dialogue box covers the top of the screen. */
  /** A hidden HUD must not swallow taps meant for the dialogue or the code lock. */
  override update(): void {
    const showing = this.sys.isVisible() && this.cameras.main.alpha > 0.1;
    if (this.input.enabled === showing) return;
    this.input.enabled = showing;
    if (!showing) input.releaseTouch();
  }

  private stepAside(open: boolean): void {
    const camera = this.cameras.main;
    this.tweens.killTweensOf(camera);
    this.tweens.add({ targets: camera, alpha: open ? 0 : 1, duration: 160 });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(this.target)) return;
    this.scene.pause(this.target);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId, sceneKey: this.target });
  }
}
