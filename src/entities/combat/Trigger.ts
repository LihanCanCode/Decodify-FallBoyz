import Phaser from 'phaser';
import type { GameScene } from '@/scenes/GameScene';

/**
 * An invisible zone. When the hero walks into it, the scene runs the story
 * event named `event` (see src/content/missions.ts). Fires once per life.
 */
export class Trigger extends Phaser.GameObjects.Zone {
  declare body: Phaser.Physics.Arcade.StaticBody;
  fired = false;

  constructor(scene: GameScene, x: number, y: number, w: number, h: number, readonly event: string) {
    super(scene, x, y, w, h);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.triggers.add(this);
  }
}
