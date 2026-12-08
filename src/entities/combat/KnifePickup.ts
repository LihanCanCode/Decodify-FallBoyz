import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX } from '@/core/combatTextures';
import { KNIFE_SPEC } from '@/content/player';
import { bus } from '@/core/EventBus';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

/** Story flag: the hero has a knife (kept across deaths in this attempt). */
export const HAS_KNIFE = 'has-knife';

/**
 * A combat knife stuck in the dirt. Walk over it and the hero swaps his fists
 * for it. The first knife fighter he beats drops one (`GameScene.onKniferDown`);
 * it can also be placed in a level as `pickup.knife`.
 */
export class KnifePickup extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  private readonly glow: Phaser.GameObjects.Arc;

  /** `feetY` is the ground the knife lands on; `fromY` lets it drop in from above. */
  constructor(scene: GameScene, x: number, feetY: number, fromY = feetY - 10) {
    super(scene, x, fromY, COMBAT_TEX.knife);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.pickups.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(26, 22);
    this.setDepth(DEPTH.items).setScale(1.4);

    const restY = feetY - 10;
    this.glow = scene.add.circle(x, restY, 15, 0xffffff, 0.22).setDepth(DEPTH.items - 1);
    // tossed out of the fallen fighter's hand, spinning, then it sticks
    scene.tweens.add({
      targets: this,
      y: restY,
      angle: 360 + 120,
      duration: 520,
      ease: 'Quad.in',
      onComplete: () => {
        this.setAngle(120);
        scene.tweens.add({ targets: [this, this.glow], y: restY - 4, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      },
    });
    scene.tweens.add({ targets: this.glow, scale: 1.35, alpha: 0.08, duration: 650, yoyo: true, repeat: -1 });
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.glow.destroy());
  }

  collect(): void {
    if (!this.body.enable) return;
    this.body.enable = false;
    const scene = this.scene as GameScene;
    gameState.flags.add(HAS_KNIFE);
    scene.player.equip(KNIFE_SPEC);
    sfx.pickup();
    scene.cameras.main.flash(120, 255, 255, 255);
    bus.emit('toast', { text: 'Knife! F slashes (double damage) · S + F: low stab · crouch and move to crawl' });
    this.destroy();
  }
}
