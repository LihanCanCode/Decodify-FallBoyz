import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { CHECKPOINT_SIZE, COMBAT_TEX } from '@/core/combatTextures';
import { tileFloor } from '@/entities/soldierBody';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import { bus } from '@/core/EventBus';
import type { GameScene } from '@/scenes/GameScene';

/** A flag post. Touch it and you respawn here after dying. */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  private readonly feetY: number;
  private reached = false;

  constructor(scene: GameScene, x: number, y: number) {
    const feetY = tileFloor(y);
    super(scene, x, feetY - CHECKPOINT_SIZE.height / 2, COMBAT_TEX.checkpoint, 0);
    this.feetY = feetY;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);
    this.setDepth(DEPTH.items);

    const cp = gameState.checkpoint;
    if (cp && cp.levelId === scene.levelDef.id && cp.x >= x) this.raise(false);
  }

  reach(): void {
    if (this.reached) return;
    this.raise(true);
    const scene = this.scene as GameScene;
    if (gameState.saveCheckpoint(scene.levelDef.id, this.x, this.feetY)) {
      gameState.refillLives();
      bus.emit('toast', { text: 'Checkpoint: lives refilled' });
    }
  }

  private raise(fanfare: boolean): void {
    this.reached = true;
    this.setFrame(1);
    if (fanfare) sfx.pickup();
  }
}
