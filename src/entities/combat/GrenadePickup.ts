import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX } from '@/core/combatTextures';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A grenade lying in the grass. Walk over it to pick it up.
 * With `respawnMs`, it comes back after a while: a supply crate that makes
 * sure the boss fight can never run dry.
 */
export class GrenadePickup extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  private readonly glow: Phaser.GameObjects.Arc;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private readonly amount = 1,
    private readonly respawnMs = 0,
  ) {
    super(scene, x, y + 6, COMBAT_TEX.grenade);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.pickups.add(this);
    this.body.setAllowGravity(false);
    this.setDepth(DEPTH.items);

    this.glow = scene.add
      .circle(this.x, this.y, 13, respawnMs ? 0x7ef2d0 : 0xffe27a, 0.25)
      .setDepth(DEPTH.items - 1);
    scene.tweens.add({ targets: [this, this.glow], y: this.y - 5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    scene.tweens.add({ targets: this.glow, scale: 1.3, alpha: 0.1, duration: 700, yoyo: true, repeat: -1 });
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.glow.destroy());
  }

  collect(): void {
    if (!this.body.enable) return;
    gameState.addGrenade(this.amount);
    sfx.pickup();
    if (!this.respawnMs) {
      this.destroy();
      return;
    }
    this.setVisible(false);
    this.glow.setVisible(false);
    this.body.enable = false;
    this.scene.time.delayedCall(this.respawnMs, () => {
      if (!this.active) return;
      this.setVisible(true);
      this.glow.setVisible(true);
      this.body.enable = true;
    });
  }
}
