import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX } from '@/core/combatTextures';
import type { GameScene } from '@/scenes/GameScene';

/** Gravity on a thrown grenade, px/s². Lighter than the hero's for a readable arc. */
export const GRENADE_GRAVITY = 900;
export const GRENADE_FUSE_MS = 1700;
export const GRENADE_RADIUS = 74;

/**
 * A thrown grenade: arcs, bounces off rock, and explodes when it touches an
 * enemy or when its fuse runs out.
 */
export class Grenade extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;
  private exploded = false;

  constructor(scene: GameScene, x: number, y: number, vx: number, vy: number) {
    super(scene, x, y, COMBAT_TEX.grenade);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    scene.groups.grenades.add(this);
    this.setDepth(DEPTH.effects - 1);
    this.body.setSize(12, 12);
    this.body.setGravityY(GRENADE_GRAVITY - scene.physics.world.gravity.y);
    this.body.setBounce(0.4, 0.35);
    this.body.setVelocity(vx, vy);
    this.body.setAngularVelocity(vx >= 0 ? 600 : -600);
    scene.time.delayedCall(GRENADE_FUSE_MS, () => this.explode());
  }

  /** Called when it lands on something solid: lose some roll. */
  bounced(): void {
    this.body.setVelocityX(this.body.velocity.x * 0.6);
    this.body.setAngularVelocity(this.body.angularVelocity * 0.6);
  }

  explode(): void {
    if (this.exploded || !this.active) return;
    this.exploded = true;
    (this.scene as GameScene).explode(this.x, this.y, GRENADE_RADIUS, false);
    this.destroy();
  }
}
