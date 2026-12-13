import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { COMBAT_TEX } from '@/core/combatTextures';
import { SHEETS, animKey, frameOf } from '@/content/characters';
import { SOLDIER_FRAME, fitSoldier, tileFloor } from '@/entities/soldierBody';
import { sfx } from '@/systems/Sfx';
import { CAST, captiveTint } from '@/content/story';
import { wearGear } from '@/core/squadSheets';
import type { GameScene } from '@/scenes/GameScene';

/** How far behind the hero the friend likes to keep, in px. */
const KEEP_BEHIND = 54;
/** Walking and catching-up speeds, in px/s. */
const WALK_SPEED = 150;
const HURRY_SPEED = 250;
/** Further than this (or stuck/fallen) and he just regroups next to the hero. */
const TELEPORT_DIST = 460;

/**
 * A captured squadmate. Tied up and kneeling until rescued; once freed he
 * follows the hero for the rest of the level: runs after him, hops gaps and
 * ledges, and catches up if he ever falls too far behind. He never fights
 * and nothing can hurt him.
 */
export class Captive extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly captiveName: string;
  /** His squad tint (the same in every level). */
  private readonly squadTint?: number;
  private rope?: Phaser.GameObjects.Image;
  private following = false;
  private stuckMs = 0;

  constructor(scene: GameScene, x: number, y: number, name: string) {
    super(scene, x, tileFloor(y) - SOLDIER_FRAME.height / 2, SHEETS.heroUnarmed, frameOf('hurt', 1));
    this.captiveName = name;
    this.squadTint = captiveTint(name);
    scene.add.existing(this);
    this.setDepth(DEPTH.npcs).setFlipX(true);
    if (this.squadTint !== undefined) this.setTint(this.squadTint);
    wearGear(this, (CAST.captives as readonly string[]).indexOf(name));
    this.rope = scene.add.image(x, this.y + 6, COMBAT_TEX.rope).setDepth(DEPTH.npcs + 1);
  }

  /** An already-freed friend standing at (x, feetY), e.g. after a respawn. */
  static companion(scene: GameScene, x: number, feetY: number, name: string): Captive {
    const friend = new Captive(scene, x, feetY - 16, name);
    friend.free(false);
    friend.follow();
    fitSoldier(friend, x, feetY);
    return friend;
  }

  /** Ropes off, back on his feet. */
  free(hop = true): void {
    this.rope?.destroy();
    this.rope = undefined;
    this.play(animKey(SHEETS.heroUnarmed, 'idle'));
    if (hop) sfx.freed();
    if (hop) this.scene.tweens.add({ targets: this, y: this.y - 10, duration: 160, yoyo: true });
  }

  /** From now on, stick with the hero. */
  follow(): void {
    if (this.following) return;
    this.following = true;
    const scene = this.scene as GameScene;
    scene.physics.add.existing(this);
    fitSoldier(this, this.x, this.y + SOLDIER_FRAME.height / 2);
    scene.addAlly(this);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (this.following && this.body) this.think(delta);
  }

  private think(delta: number): void {
    const scene = this.scene as GameScene;
    const hero = scene.player;
    const body = this.body;
    const onGround = body.blocked.down;

    if (hero.dead || scene.inCutscene) {
      body.setVelocityX(0);
      if (onGround) this.anim('idle');
      if (!hero.dead) this.setFlipX(hero.x < this.x);
      return;
    }

    // fell in the river, left far behind, or stuck on a wall: regroup
    const far = Math.abs(hero.x - this.x) > TELEPORT_DIST || Math.abs(hero.y - this.y) > 260;
    const fell = this.y > scene.level.heightPx + 40;
    this.stuckMs = Math.abs(body.velocity.x) < 10 && Math.abs(hero.x - this.x) > 140 ? this.stuckMs + delta : 0;
    if ((far || fell || this.stuckMs > 1600) && hero.body.blocked.down) {
      this.regroup();
      return;
    }

    const targetX = hero.x - hero.direction * KEEP_BEHIND;
    const dx = targetX - this.x;
    const dir = Math.sign(dx);
    const speed = Math.abs(hero.x - this.x) > 180 ? HURRY_SPEED : WALK_SPEED;
    body.setVelocityX(Math.abs(dx) < 12 ? 0 : dir * speed);

    if (onGround && dir !== 0 && Math.abs(dx) >= 12) {
      const wall = dir > 0 ? body.blocked.right : body.blocked.left;
      const heroAbove = hero.y < this.y - 40 && Math.abs(hero.x - this.x) < 160;
      if (wall || heroAbove || this.gapAhead(dir)) body.setVelocityY(-TUNING.jumpVelocity);
    }

    if (Math.abs(body.velocity.x) > 5) this.setFlipX(body.velocity.x < 0);
    else this.setFlipX(hero.x < this.x);

    if (!onGround) this.setFrame(frameOf('jump', body.velocity.y < 0 ? 2 : 4));
    else if (Math.abs(body.velocity.x) > 20) this.anim('run');
    else this.anim('idle');
  }

  /** No floor just ahead of his feet. */
  private gapAhead(dir: number): boolean {
    const probeX = this.x + dir * 24;
    const hits = this.scene.physics.overlapRect(probeX - 3, this.body.bottom + 2, 6, 12, false, true);
    return hits.length === 0;
  }

  /** Puff back in right behind the hero. */
  private regroup(): void {
    const hero = (this.scene as GameScene).player;
    this.stuckMs = 0;
    this.body.setVelocity(0, 0);
    fitSoldier(this, hero.x - hero.direction * 30, hero.body.bottom);
    this.setAlpha(0);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 300 });
  }

  private anim(name: 'idle' | 'run'): void {
    this.play(animKey(SHEETS.heroUnarmed, name), true);
  }

  /** Runs off to regroup (kept for scripts that want him gone). */
  leave(toX: number): void {
    this.following = false;
    this.setFlipX(toX < this.x);
    this.play(animKey(SHEETS.heroUnarmed, 'run'));
    this.scene.tweens.add({
      targets: this,
      x: toX,
      alpha: 0,
      duration: 1400,
      onComplete: () => this.destroy(),
    });
  }

  override destroy(fromScene?: boolean): void {
    this.rope?.destroy();
    super.destroy(fromScene);
  }
}
