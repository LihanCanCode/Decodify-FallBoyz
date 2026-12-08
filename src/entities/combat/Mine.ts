import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX, MINE_SIZE } from '@/core/combatTextures';
import { tileFloor } from '@/entities/soldierBody';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A landmine half-buried in the ground. Its light blinks faster the closer
 * the hero gets; stepping on it (hero or enemy) sets it off.
 */
export class Mine extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;
  armed = true;
  private nextBlink = 0;
  private lit = false;

  /**
   * @param inGroup false for a scripted mine that only a cutscene controls
   *   (the hidden one at the end): it never triggers on contact.
   */
  constructor(scene: GameScene, x: number, feetY: number, inGroup = true) {
    super(scene, x, feetY - MINE_SIZE.height / 2 + 2, COMBAT_TEX.mine, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);
    // only the pressure plate counts, so brushing the edge is forgiven
    this.body.setSize(18, 8);
    this.body.setOffset((MINE_SIZE.width - 18) / 2, 2);
    if (inGroup) scene.groups.mines.add(this);
  }

  static fromSpec(scene: GameScene, x: number, y: number): Mine {
    return new Mine(scene, x, tileFloor(y));
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.armed) return;
    const player = (this.scene as GameScene).player;
    const dist = player ? Math.abs(player.x - this.x) + Math.abs(player.y - this.y) * 0.5 : 999;
    if (time < this.nextBlink) return;
    this.lit = !this.lit;
    this.setFrame(this.lit ? 1 : 0);
    // a short flash, then 900 ms dark far away, down to 110 ms right next to it
    this.nextBlink = time + (this.lit ? 90 : Phaser.Math.Clamp(dist * 3, 110, 900));
    if (this.lit && dist < 110) sfx.beep(1700);
  }

  /** Make safe: light goes dark, nothing triggers it any more. */
  disarm(): void {
    this.armed = false;
    this.setFrame(0);
    this.setTint(0x88ff88);
    this.body.enable = false;
  }
}
