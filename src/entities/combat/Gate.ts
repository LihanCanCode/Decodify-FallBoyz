import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX, GATE_SIZE } from '@/core/combatTextures';
import { tileFloor } from '@/entities/soldierBody';
import type { GameScene } from '@/scenes/GameScene';

/** A log gate that blocks the path until the story opens it. */
export class Gate extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, tileFloor(y) - GATE_SIZE.height / 2, COMBAT_TEX.gate);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.gates.add(this);
    this.setDepth(DEPTH.tiles + 1);
  }

  /** Haul the gate up out of the way. */
  open(): void {
    this.body.enable = false;
    this.scene.tweens.add({
      targets: this,
      y: this.y - GATE_SIZE.height + 6,
      duration: 900,
      ease: 'Cubic.out',
    });
  }
}
