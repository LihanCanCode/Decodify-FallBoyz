import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { canToggleFullscreen, toggleFullscreen, watchFullscreen } from '@/ui/fullscreen';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  /** The scene that was paused (Game or Siege). */
  private sceneKey: string = SCENES.GAME;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string; sceneKey?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    this.sceneKey = data.sceneKey ?? SCENES.GAME;
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '52px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    }).setDepth(DEPTH.overlay);
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', {
      onClick: () => this.restart(),
    }).setDepth(DEPTH.overlay);
    new Button(this, GAME.WIDTH / 2, 352, 'Quit to level select', {
      onClick: () => this.quit(),
    }).setDepth(DEPTH.overlay);

    const hasFullscreen = canToggleFullscreen();
    if (hasFullscreen) this.addFullscreenButton();

    // Above the buttons: the level's tip box can cover the space below them.
    const keys = 'ESC / P  resume      R  restart      Q  quit      M  sound';
    this.add
      .text(GAME.WIDTH / 2, 186, hasFullscreen ? `${keys}      V  full screen` : keys, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
  }

  private addFullscreenButton(): void {
    const button = new Button(this, GAME.WIDTH / 2, 412, '', {
      onClick: () => void toggleFullscreen(),
    }).setDepth(DEPTH.overlay);
    watchFullscreen(this, (isOn) => button.setLabel(isOn ? 'Exit full screen' : 'Full screen'));
    this.input.keyboard?.on('keydown-V', () => void toggleFullscreen());
  }

  private resume(): void {
    this.scene.resume(this.sceneKey);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(this.sceneKey);
    manager.start(this.sceneKey, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(this.sceneKey);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
