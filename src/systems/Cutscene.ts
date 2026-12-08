import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { DialogueBox, type Speaker } from '@/ui/DialogueBox';
import type { GameScene } from '@/scenes/GameScene';
import { bus } from '@/core/EventBus';

const BAR_H = 54;

/**
 * In-level cutscenes: letterbox bars, a frozen hero, camera moves and
 * dialogue. Written as plain async steps:
 *
 *   const cs = new Cutscene(scene);
 *   await cs.begin();
 *   await cs.pan(x, y, 900);
 *   await cs.say(speaker, 'Line');
 *   await cs.end();
 *
 * While it runs, enemies hold still and R cannot restart the level.
 */
export class Cutscene {
  private readonly bars: Phaser.GameObjects.Rectangle[] = [];
  private box?: DialogueBox;

  /**
   * @param dialogue where the text box sits. `bottom` when the action is high
   *   on screen (the level is one screen tall, so the camera cannot rise).
   */
  constructor(
    private readonly scene: GameScene,
    private readonly dialogue: 'top' | 'bottom' = 'top',
  ) {}

  async begin(): Promise<void> {
    const scene = this.scene;
    scene.inCutscene = true;
    scene.player.frozen = true;
    bus.emit('toast:clear', {});
    for (const top of [true, false]) {
      const bar = scene.add
        .rectangle(0, top ? -BAR_H : GAME.HEIGHT, GAME.WIDTH, BAR_H, 0x000000, 1)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(DEPTH.overlay - 1);
      scene.tweens.add({ targets: bar, y: top ? 0 : GAME.HEIGHT - BAR_H, duration: 320, ease: 'Cubic.out' });
      this.bars.push(bar);
    }
    await this.wait(320);
  }

  /** Bars out, camera back on the hero, control returned. */
  async end(): Promise<void> {
    const scene = this.scene;
    this.box?.destroy();
    this.box = undefined;
    for (const bar of this.bars) {
      const top = bar.y < GAME.HEIGHT / 2;
      scene.tweens.add({
        targets: bar,
        y: top ? -BAR_H : GAME.HEIGHT,
        duration: 280,
        onComplete: () => bar.destroy(),
      });
    }
    this.bars.length = 0;
    await this.pan(scene.player.x, scene.player.y, 450);
    scene.cameras.main.startFollow(scene.player, true, 0.14, 0.14);
    scene.inCutscene = false;
    scene.player.frozen = false;
  }

  /** One dialogue line at the top of the screen; resolves on Enter / Space / click. */
  say(speaker: Speaker, text: string): Promise<void> {
    this.box ??= new DialogueBox(this.scene, { position: this.dialogue });
    return this.box.say(speaker, text);
  }

  hideText(): void {
    this.box?.hide();
  }

  /** Glide the camera so (x, y) is centred. */
  pan(x: number, y: number, ms: number): Promise<void> {
    const cam = this.scene.cameras.main;
    cam.stopFollow();
    return new Promise((resolve) => {
      if (ms <= 0) {
        cam.centerOn(x, y);
        resolve();
        return;
      }
      cam.pan(x, y, ms, 'Sine.easeInOut', true, (_cam: Phaser.Cameras.Scene2D.Camera, progress: number) => {
        if (progress >= 1) resolve();
      });
    });
  }

  wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.scene.time.delayedCall(ms, resolve));
  }
}
