import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { SHEETS, animKey, frameOf } from '@/content/characters';
import { Enemy } from '@/entities/Enemy';
import { fitSoldier, tileFloor } from '@/entities/soldierBody';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

/** Laser-sight warning before each shot, ms. Long enough to step aside. */
const AIM_MS = 650;
/** Time between shots, ms. */
const SHOT_GAP_MS = 1500;
const BULLET_SPEED = 430;

/**
 * The strong enemy on the ridge. He has the only working rifle in the
 * level and the high ground. He does nothing until a cutscene calls
 * `activate()`, then aims (a red laser shows where) and fires, over and over.
 * The hero cannot reach him: only a grenade brings him down.
 */
export class Gunner extends Enemy {
  private shooting = false;
  private nextShot = 0;
  private aimUntil = 0;
  private aim = { x: 0, y: 0 };
  private readonly laser: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, SHEETS.enemy, frameOf('idle'));
    this.setScale(1.2);
    this.setTint(0xffd0c8);
    fitSoldier(this, x, tileFloor(y));
    this.hp = 1;
    this.points = 1000;
    this.contactDamage = false;
    this.stompable = false;
    this.play(animKey(SHEETS.enemy, 'idle'));
    this.laser = scene.add.graphics().setDepth(DEPTH.effects);
    scene.groups.enemies.add(this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.laser.destroy());
  }

  /** Start shooting. Called by the ridge cutscene. */
  activate(): void {
    this.shooting = true;
    this.nextShot = this.scene.time.now + 900;
  }

  private get muzzle(): { x: number; y: number } {
    const facing = this.flipX ? -1 : 1;
    return { x: this.x + facing * 34 * this.scaleX, y: this.y + 2 };
  }

  protected tick(time: number, _delta: number): void {
    const game = this.game;
    const player = game.player;
    this.setFlipX(player.x < this.x);

    if (!this.shooting || game.inCutscene || player.dead) {
      this.laser.clear();
      this.aimUntil = 0;
      return;
    }

    if (this.aimUntil > 0) {
      this.drawLaser(time);
      if (time >= this.aimUntil) this.fire(time);
      return;
    }

    if (time >= this.nextShot) {
      this.aimUntil = time + AIM_MS;
      // aim at the hero's chest, as he stands right now
      this.aim = { x: player.x, y: player.body.center.y - 4 };
      sfx.beep(1500);
    }
  }

  private get game(): GameScene {
    return this.scene as GameScene;
  }

  private drawLaser(time: number): void {
    const from = this.muzzle;
    const blink = Math.floor(time / 80) % 2 === 0;
    this.laser.clear();
    this.laser.lineStyle(blink ? 2 : 1, 0xff2a2a, blink ? 0.85 : 0.45);
    this.laser.lineBetween(from.x, from.y, this.aim.x, this.aim.y);
    this.laser.fillStyle(0xff2a2a, 0.9);
    this.laser.fillCircle(this.aim.x, this.aim.y, blink ? 3 : 2);
  }

  private fire(time: number): void {
    this.laser.clear();
    this.aimUntil = 0;
    this.nextShot = time + SHOT_GAP_MS;
    const from = this.muzzle;
    const angle = Phaser.Math.Angle.Between(from.x, from.y, this.aim.x, this.aim.y);
    this.game.spawnEnemyBullet(
      from.x,
      from.y,
      Math.cos(angle) * BULLET_SPEED,
      Math.sin(angle) * BULLET_SPEED,
    );
    this.play(animKey(SHEETS.enemy, 'shoot'), true);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.alive) this.play(animKey(SHEETS.enemy, 'idle'));
    });
    sfx.shot();
  }

  override kill(): void {
    if (!this.alive) return;
    this.alive = false;
    this.shooting = false;
    this.laser.clear();
    this.clearTint();
    this.body.setVelocity(0, -120);
    this.play(animKey(SHEETS.enemy, 'death'), true);
    this.emit('defeated', this);
  }
}
