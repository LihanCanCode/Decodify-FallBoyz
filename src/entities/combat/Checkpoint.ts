import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { CHECKPOINT_SIZE, COMBAT_TEX } from '@/core/combatTextures';
import { tileFloor } from '@/entities/soldierBody';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import { bus } from '@/core/EventBus';
import type { GameScene } from '@/scenes/GameScene';
import { RaisableFlag } from '@/ui/RaisableFlag';

/** Where the flag sits on the pole, from the post's top-left corner. */
const FLAG = { hoistX: 7, topY: 4, lowY: 30, length: CHECKPOINT_SIZE.width - 8 } as const;

/** A flag post. Touch it and the flag runs up; you respawn here after dying. */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;
  private readonly feetY: number;
  private readonly flag: RaisableFlag;

  constructor(scene: GameScene, x: number, y: number) {
    const feetY = tileFloor(y);
    super(scene, x, feetY - CHECKPOINT_SIZE.height / 2, COMBAT_TEX.checkpoint);
    this.feetY = feetY;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);
    this.setDepth(DEPTH.items);

    const cp = gameState.checkpoint;
    const reachedBefore = Boolean(cp && cp.levelId === scene.levelDef.id && cp.x >= x);
    const left = x - CHECKPOINT_SIZE.width / 2;
    const top = feetY - CHECKPOINT_SIZE.height;
    this.flag = new RaisableFlag(
      scene,
      {
        hoistX: left + FLAG.hoistX,
        topY: top + FLAG.topY,
        lowY: top + FLAG.lowY,
        length: FLAG.length,
        depth: DEPTH.items,
      },
      reachedBefore,
    );
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.flag.destroy());
  }

  reach(): void {
    if (this.flag.isRaised) return;
    this.flag.raise();
    sfx.pickup();
    const scene = this.scene as GameScene;
    if (gameState.saveCheckpoint(scene.levelDef.id, this.x, this.feetY)) {
      gameState.refillLives();
      bus.emit('toast', { text: 'Checkpoint: lives refilled' });
    }
  }
}
