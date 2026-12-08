import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { TEX } from '@/core/textures';
import { BLAST, HURT } from '@/level4/constants';
import { L4_TEX } from '@/level4/textures';
import type { Damageable, L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

const HERO_BULLET_SPEED = 800;
const ENEMY_BULLET_SPEED = 430;
const BULLET_LIFE_MS = 900;
/** Effective gravity for thrown objects (world gravity is very strong). */
const GRENADE_GRAVITY = 760;
const BOMB_GRAVITY = 1000;
const GRENADE_FUSE_MS = 1050;
/** How far above the higher end an aimed grenade's arc peaks, in px. */
const GRENADE_LOB_CLEARANCE = 70;

/**
 * Owns every projectile in the final stage and resolves what they hit.
 * Enemies register in `enemies`; the scene wires world colliders.
 */
export class Combat {
  readonly heroBullets: Phaser.Physics.Arcade.Group;
  readonly enemyBullets: Phaser.Physics.Arcade.Group;
  readonly bombs: Phaser.Physics.Arcade.Group;
  readonly grenades: Phaser.Physics.Arcade.Group;
  readonly enemies: Phaser.Physics.Arcade.Group;

  private ctx!: L4Context;

  constructor(private readonly scene: Phaser.Scene) {
    const physics = scene.physics;
    this.heroBullets = physics.add.group({ allowGravity: false });
    this.enemyBullets = physics.add.group({ allowGravity: false });
    this.bombs = physics.add.group();
    this.grenades = physics.add.group();
    this.enemies = physics.add.group();
  }

  /** Wire collisions once the level, player and context exist. */
  wire(ctx: L4Context): void {
    this.ctx = ctx;
    const { physics } = this.scene;
    const { solids, oneways } = ctx.level;

    for (const group of [this.heroBullets, this.enemyBullets]) {
      physics.add.collider(group, solids, (b) => this.fizzle(b as Phaser.Physics.Arcade.Image));
    }
    physics.add.collider(this.enemies, solids);
    physics.add.collider(this.enemies, oneways);
    physics.add.collider(this.grenades, solids);
    physics.add.collider(this.grenades, oneways);
    physics.add.collider(this.bombs, solids, (b) =>
      this.detonateBomb(b as Phaser.Physics.Arcade.Image),
    );
    physics.add.collider(this.bombs, oneways, (b) =>
      this.detonateBomb(b as Phaser.Physics.Arcade.Image),
    );

    physics.add.overlap(this.heroBullets, this.enemies, (b, e) => {
      const target = e as unknown as Damageable;
      if (!target.alive) return;
      const bullet = b as Phaser.Physics.Arcade.Image;
      target.damage(1, bullet.x, 'bullet');
      this.spark(bullet.x, bullet.y, 0xfff1b0);
      bullet.destroy();
    });
    physics.add.overlap(this.grenades, this.enemies, (g) => {
      this.detonateGrenade(g as Phaser.Physics.Arcade.Image);
    });
    physics.add.overlap(ctx.player, this.enemyBullets, (_p, b) => {
      const bullet = b as Phaser.Physics.Arcade.Image;
      const dmg = (bullet.getData('damage') as number | undefined) ?? HURT.bullet;
      ctx.hurtHero(dmg, bullet.x - (bullet.body?.velocity.x ?? 0));
      bullet.destroy();
    });
  }

  fireHero(x: number, y: number, dir: number): void {
    const bullet = this.heroBullets.create(x, y, TEX.bullet) as Phaser.Physics.Arcade.Image;
    bullet
      .setDepth(DEPTH.effects)
      .setFlipX(dir < 0)
      .setVelocityX(dir * HERO_BULLET_SPEED);
    (bullet.body as Phaser.Physics.Arcade.Body).setSize(14, 16, true);
    this.scene.time.delayedCall(BULLET_LIFE_MS, () => bullet.destroy());
    sfx.shot();
  }

  /** Enemy shot aimed at a point, with a little vertical aim. */
  fireEnemy(
    x: number,
    y: number,
    targetX: number,
    targetY: number,
    damage: number = HURT.bullet,
  ): void {
    const dir = targetX < x ? -1 : 1;
    // Mostly horizontal: aim up/down at most ~20 degrees so crouching still dodges.
    const tilt = Phaser.Math.Clamp(Math.atan2(targetY - y, Math.abs(targetX - x)), -0.35, 0.35);
    const bullet = this.enemyBullets.create(
      x,
      y,
      L4_TEX.enemyBullet,
    ) as Phaser.Physics.Arcade.Image;
    bullet
      .setDepth(DEPTH.effects)
      .setData('damage', damage)
      .setRotation(dir < 0 ? Math.PI - tilt : tilt);
    bullet.setVelocity(
      dir * Math.cos(tilt) * ENEMY_BULLET_SPEED,
      Math.sin(tilt) * ENEMY_BULLET_SPEED,
    );
    (bullet.body as Phaser.Physics.Arcade.Body).setSize(10, 8, true);
    this.scene.time.delayedCall(BULLET_LIFE_MS * 2, () => bullet.destroy());
    sfx.shot();
  }

  /** Lob a bomb so it lands on (targetX, targetY) after `flightS` seconds. */
  throwBomb(x: number, y: number, targetX: number, targetY: number, flightS = 1.05): void {
    const ring = this.scene.add
      .image(targetX, targetY - 4, L4_TEX.ring)
      .setDepth(DEPTH.effects - 1)
      .setAlpha(0.9);
    this.scene.tweens.add({ targets: ring, alpha: 0.25, duration: 180, yoyo: true, repeat: -1 });

    const bomb = this.bombs.create(x, y, L4_TEX.bomb) as Phaser.Physics.Arcade.Image;
    const body = bomb.body as Phaser.Physics.Arcade.Body;
    body.setGravityY(BOMB_GRAVITY - TUNING.gravity);
    body.setCircle(8, 1, 1);
    const dx = targetX - x;
    const dy = targetY - 10 - y;
    bomb.setVelocity(dx / flightS, (dy - 0.5 * BOMB_GRAVITY * flightS * flightS) / flightS);
    bomb.setAngularVelocity(360).setDepth(DEPTH.effects).setData('ring', ring);
    this.scene.time.delayedCall((flightS + 0.8) * 1000, () => this.detonateBomb(bomb));
  }

  /**
   * Throw a grenade. With a target (an enemy in front of the hero) it is lobbed
   * to land on it, so out-of-reach bombers are hittable without pixel-perfect
   * aim; otherwise it is a fixed arc that bounces and cooks off.
   */
  throwGrenade(x: number, y: number, dir: number, target?: { x: number; y: number }): void {
    const grenade = this.grenades.create(x, y, L4_TEX.grenade) as Phaser.Physics.Arcade.Image;
    const body = grenade.body as Phaser.Physics.Arcade.Body;
    body.setGravityY(GRENADE_GRAVITY - TUNING.gravity);
    body.setBounce(0.35, 0.35);
    let fuse = GRENADE_FUSE_MS;
    if (target) {
      // Lob so the arc peaks well above both ends: clears ledges and parapets.
      const apexY = Math.min(y, target.y) - GRENADE_LOB_CLEARANCE;
      const vy = -Math.sqrt(2 * GRENADE_GRAVITY * (y - apexY));
      const flight = -vy / GRENADE_GRAVITY + Math.sqrt((2 * (target.y - apexY)) / GRENADE_GRAVITY);
      grenade.setVelocity((target.x - x) / flight, vy);
      fuse = flight * 1000 + 250;
    } else {
      body.setDragX(120);
      grenade.setVelocity(dir * 340, -600);
    }
    grenade.setAngularVelocity(dir * 540).setDepth(DEPTH.effects);
    this.scene.time.delayedCall(fuse, () => this.detonateGrenade(grenade));
  }

  /** Hero-side explosion: hurts every enemy in range. */
  detonateGrenade(grenade: Phaser.Physics.Arcade.Image): void {
    if (!grenade.active) return;
    const { x, y } = grenade;
    grenade.destroy();
    this.blastFx(x, y, 1);
    for (const child of this.enemies.getChildren()) {
      const target = child as unknown as Damageable & { isBoss?: boolean };
      if (!target.alive) continue;
      if (
        Phaser.Math.Distance.Between(x, y, target.x, target.y - 24) >
        BLAST.radius + (target.isBoss ? 40 : 0)
      )
        continue;
      target.damage(target.isBoss ? BLAST.grenadeBossDamage : BLAST.grenadeDamage, x, 'blast');
    }
  }

  private detonateBomb(bomb: Phaser.Physics.Arcade.Image): void {
    if (!bomb.active) return;
    const { x, y } = bomb;
    (bomb.getData('ring') as Phaser.GameObjects.Image | undefined)?.destroy();
    bomb.destroy();
    this.blastFx(x, y, 0.8);
    const player = this.ctx.player;
    if (Phaser.Math.Distance.Between(x, y, player.x, player.y) <= BLAST.radius * 0.9) {
      this.ctx.hurtHero(HURT.bomb, x);
    }
  }

  blastFx(x: number, y: number, size: number): void {
    const burst = this.scene.add.particles(x, y, L4_TEX.puff, {
      speed: { min: 60 * size, max: 300 * size },
      scale: { start: 1.6 * size, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: { min: 350, max: 750 },
      tint: [0xfff1a8, 0xffb347, 0xff6a2b, 0x4a4a4a],
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });
    burst.setDepth(DEPTH.effects + 1);
    burst.explode(Math.round(28 * size));
    this.scene.time.delayedCall(900, () => burst.destroy());
    this.scene.cameras.main.shake(180, 0.008 * size);
    sfx.explosion(0.7 * size + 0.3);
  }

  spark(x: number, y: number, tint: number): void {
    const s = this.scene.add.particles(x, y, TEX.particle, {
      speed: { min: 40, max: 160 },
      lifespan: 260,
      scale: { start: 0.8, end: 0 },
      tint,
      emitting: false,
    });
    s.setDepth(DEPTH.effects);
    s.explode(5);
    this.scene.time.delayedCall(400, () => s.destroy());
  }

  private fizzle(bullet: Phaser.Physics.Arcade.Image): void {
    this.spark(bullet.x, bullet.y, 0xd8d0b0);
    bullet.destroy();
  }

  /** Remove all live projectiles (cutscenes, checkpoint restarts). */
  clear(): void {
    for (const g of [this.heroBullets, this.enemyBullets, this.grenades]) g.clear(true, true);
    for (const b of this.bombs.getChildren()) {
      (
        (b as Phaser.GameObjects.Image).getData('ring') as Phaser.GameObjects.Image | undefined
      )?.destroy();
    }
    this.bombs.clear(true, true);
  }
}
