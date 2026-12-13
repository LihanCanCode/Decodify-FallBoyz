import Phaser from 'phaser';
import { BD_FLAG, paintBangladeshFlag } from '@/core/bangladeshFlag';
import { music } from '@/systems/Music';
import { sfx } from '@/systems/Sfx';

/**
 * The flag of Bangladesh on a checkpoint pole. It waits low and faded at the
 * foot of the pole, and runs up to the top when the checkpoint is reached.
 */

const RAISE_MS = 750;
const WAITING_TINT = 0x8a8a8a;
const WAITING_ALPHA = 0.85;
const SPARKS = 8;

export interface FlagPlacement {
  /** Left edge of the flag, where it meets the pole. */
  hoistX: number;
  /** Top of the flag when raised. */
  topY: number;
  /** Top of the flag while it waits. */
  lowY: number;
  /** Flag length, px; the height follows the official 10:6. */
  length: number;
  depth: number;
}

function flagTexture(scene: Phaser.Scene, length: number): string {
  const key = `bd-flag-${length}`;
  if (scene.textures.exists(key)) return key;
  const height = BD_FLAG.heightFor(length);
  const texture = scene.textures.createCanvas(key, length, height);
  if (texture) {
    paintBangladeshFlag(texture.getContext(), 0, 0, length, height);
    texture.refresh();
  }
  return key;
}

export class RaisableFlag {
  private readonly flag: Phaser.GameObjects.Image;
  private raised = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly at: FlagPlacement,
    raised = false,
  ) {
    this.flag = scene.add.image(
      at.hoistX,
      raised ? at.topY : at.lowY,
      flagTexture(scene, at.length),
    );
    this.flag.setOrigin(0, 0).setDepth(at.depth);
    if (raised) this.raised = true;
    else this.flag.setTint(WAITING_TINT).setAlpha(WAITING_ALPHA);
  }

  get isRaised(): boolean {
    return this.raised;
  }

  /** Run the flag up the pole, with a flutter and a few sparks at the top. */
  raise(): void {
    if (this.raised) return;
    this.raised = true;
    sfx.flagRaise();
    music.swell();
    const flag = this.flag.clearTint().setAlpha(1);
    this.scene.tweens.add({
      targets: flag,
      y: this.at.topY,
      duration: RAISE_MS,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.sparkle();
        this.scene.tweens.add({
          targets: flag,
          scaleY: 0.82,
          duration: 110,
          yoyo: true,
          repeat: 2,
        });
      },
    });
  }

  destroy(): void {
    this.flag.destroy();
  }

  private sparkle(): void {
    const height = BD_FLAG.heightFor(this.at.length);
    const cx = this.at.hoistX + this.at.length / 2;
    const cy = this.at.topY + height / 2;
    for (let i = 0; i < SPARKS; i += 1) {
      const angle = (Math.PI * 2 * i) / SPARKS;
      const spark = this.scene.add
        .rectangle(cx, cy, 3, 3, i % 2 ? 0xffd166 : 0xffffff)
        .setDepth(this.at.depth + 1);
      this.scene.tweens.add({
        targets: spark,
        x: cx + Math.cos(angle) * 26,
        y: cy + Math.sin(angle) * 20,
        alpha: 0,
        duration: 500,
        ease: 'Cubic.easeOut',
        onComplete: () => spark.destroy(),
      });
    }
  }
}
