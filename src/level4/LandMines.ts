import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { COMBAT_TEX, MINE_SIZE } from '@/core/combatTextures';
import { BLAST, HURT } from '@/level4/constants';
import type { Damageable, L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

/**
 * Pressure mines for the final stage. Same mine as Level 1, but this stage has
 * a health bar: a blast costs a big chunk of health instead of a life. The
 * hero and the Kalnaag soldiers both set them off.
 */

/** How close (px) feet must come to the plate to press it. */
const TRIGGER = { dx: 12, dy: 18 } as const;
/** Blink: a short flash, then dark for longer the further away the hero is. */
const BLINK = { litMs: 90, minDarkMs: 110, maxDarkMs: 900, beepRange: 110 } as const;

interface LiveMine {
  sprite: Phaser.GameObjects.Sprite;
  nextBlink: number;
  lit: boolean;
}

export class LandMines {
  private mines: LiveMine[];

  constructor(
    private readonly ctx: L4Context,
    spots: readonly { x: number; feetY: number }[],
  ) {
    this.mines = spots.map(({ x, feetY }) => ({
      sprite: ctx.scene.add
        .sprite(x, feetY - MINE_SIZE.height / 2 + 2, COMBAT_TEX.mine, 0)
        .setDepth(DEPTH.hazards),
      nextBlink: 0,
      lit: false,
    }));
  }

  update(time: number): void {
    if (this.ctx.frozen()) return;
    const player = this.ctx.player;
    for (const mine of [...this.mines]) {
      const { x, y } = mine.sprite;
      if (this.pressed(x, y, player.x, player.body.bottom) || this.enemyOn(x, y)) {
        this.detonate(mine);
        continue;
      }
      this.blink(mine, time, Math.abs(player.x - x) + Math.abs(player.y - y) * 0.5);
    }
  }

  private pressed(x: number, y: number, feetX: number, feetY: number): boolean {
    return Math.abs(feetX - x) <= TRIGGER.dx && Math.abs(feetY - y) <= TRIGGER.dy;
  }

  private enemyOn(x: number, y: number): boolean {
    return this.ctx.combat.enemies.getChildren().some((child) => {
      const enemy = child as Phaser.Physics.Arcade.Sprite & Damageable;
      return enemy.alive && this.pressed(x, y, enemy.x, enemy.body?.bottom ?? enemy.y);
    });
  }

  private blink(mine: LiveMine, time: number, distance: number): void {
    if (time < mine.nextBlink) return;
    mine.lit = !mine.lit;
    mine.sprite.setFrame(mine.lit ? 1 : 0);
    const dark = Phaser.Math.Clamp(distance * 3, BLINK.minDarkMs, BLINK.maxDarkMs);
    mine.nextBlink = time + (mine.lit ? BLINK.litMs : dark);
    if (mine.lit && distance < BLINK.beepRange) sfx.beep(1700);
  }

  private detonate(mine: LiveMine): void {
    this.mines = this.mines.filter((m) => m !== mine);
    const { x, y } = mine.sprite;
    mine.sprite.destroy();
    sfx.mine();
    sfx.explosion(0.9);
    this.ctx.scene.cameras.main.shake(240, 0.012);
    this.ctx.combat.blastFx(x, y - 6, 0.9);

    const player = this.ctx.player;
    if (Phaser.Math.Distance.Between(x, y, player.x, player.body.bottom) <= BLAST.radius * 0.8) {
      this.ctx.hurtHero(HURT.mine, x);
    }
    for (const child of [...this.ctx.combat.enemies.getChildren()]) {
      const enemy = child as Phaser.Physics.Arcade.Sprite & Damageable;
      if (!enemy.alive) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.body?.bottom ?? enemy.y) > BLAST.radius)
        continue;
      enemy.damage(BLAST.grenadeDamage, x, 'blast');
    }
  }
}
