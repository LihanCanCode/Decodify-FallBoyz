import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/systems/Sfx';

export interface MashOptions {
  /** Keyboard key to mash, Phaser name, e.g. 'R'. */
  key: string;
  durationMs: number;
  /** Progress added per press (0..1). */
  perPress: number;
  /** Progress lost per second when you slow down. */
  decayPerSec: number;
  title: string;
}

/**
 * Quick-time "mash the key" meter. Fill the bar before the timer runs out.
 * Resolves true on success, false when time is up. Also works by tapping the
 * screen, so touch players can finish it.
 */
export class MashMeter {
  constructor(private readonly scene: Phaser.Scene) {}

  run(opts: MashOptions): Promise<boolean> {
    const scene = this.scene;
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2 + 40;
    const W = 380;
    const depth = DEPTH.overlay + 5;
    const parts: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(depth);
      parts.push(o);
      return o;
    };

    add(scene.add.rectangle(cx, cy, W + 60, 150, 0x0b1220, 0.88).setStrokeStyle(2, 0xff5a4a, 0.9));
    add(
      scene.add
        .text(cx, cy - 52, opts.title, { fontFamily: GAME.FONT, fontSize: '18px', color: '#ffd166' })
        .setOrigin(0.5),
    );
    const keycap = add(
      scene.add
        .text(cx, cy - 14, `[ ${opts.key} ]`, {
          fontFamily: GAME.MONO,
          fontSize: '30px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0.5),
    );
    add(scene.add.rectangle(cx, cy + 26, W, 22, 0x1e293b).setStrokeStyle(2, 0xffffff, 0.6));
    const fill = add(scene.add.rectangle(cx - W / 2, cy + 26, 0, 18, 0x4fc06a).setOrigin(0, 0.5));
    const timer = add(scene.add.rectangle(cx - W / 2, cy + 48, W, 5, 0xff5a4a).setOrigin(0, 0.5));

    scene.tweens.add({ targets: keycap, scale: 1.15, duration: 160, yoyo: true, repeat: -1 });

    let progress = 0;
    let elapsed = 0;
    let nextBeep = 0;

    return new Promise((resolve) => {
      const press = () => {
        if (done) return;
        progress = Math.min(1, progress + opts.perPress);
        sfx.click();
        keycap.setScale(0.85);
        // succeed on the press that fills the bar: the per-frame decay would
        // otherwise always pull a full bar back under 1 before tick checks it
        if (progress >= 1) finish(true);
      };
      const keyEvent = `keydown-${opts.key}`;
      scene.input.keyboard?.on(keyEvent, press);
      scene.input.on('pointerdown', press);

      const tick = (_t: number, delta: number) => {
        elapsed += delta;
        progress = Math.max(0, progress - (opts.decayPerSec * delta) / 1000);
        fill.width = (W - 4) * progress;
        fill.fillColor = progress > 0.7 ? 0x4fc06a : progress > 0.35 ? 0xffd166 : 0xff8a65;
        const left = Math.max(0, 1 - elapsed / opts.durationMs);
        timer.width = W * left;
        // the mine beeps faster as time runs out
        if (elapsed >= nextBeep) {
          sfx.beep(1400 + (1 - left) * 600);
          nextBeep = elapsed + 120 + 480 * left;
        }
        if (elapsed >= opts.durationMs) finish(false);
      };

      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
        scene.input.keyboard?.off(keyEvent, press);
        scene.input.off('pointerdown', press);
        parts.forEach((p) => p.destroy());
        resolve(ok);
      };

      scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => finish(false));
    });
  }
}
