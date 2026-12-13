import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { KNIFE_SPEC, RIFLE_SPEC, createPlayer } from '@/content/player';
import { HAS_KNIFE, KnifePickup } from '@/entities/combat/KnifePickup';
import { createMission, type Mission } from '@/content/missions';
import { COMBAT_TEX } from '@/core/combatTextures';
import type { Checkpoint } from '@/entities/combat/Checkpoint';
import type { Grenade } from '@/entities/combat/Grenade';
import type { Mine } from '@/entities/combat/Mine';
import type { Trigger } from '@/entities/combat/Trigger';
import { godMode } from '@/systems/GodMode';
import { GrenadeAim } from '@/systems/GrenadeAim';
import { HitFeel } from '@/systems/HitFeel';
import { levelStats, rankFor } from '@/systems/levelRank';
import { sfx } from '@/systems/Sfx';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { DAMAGE, gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  bullets: Phaser.Physics.Arcade.Group;
  enemyBullets: Phaser.Physics.Arcade.Group;
  grenades: Phaser.Physics.Arcade.Group;
  pickups: Phaser.Physics.Arcade.Group;
  mines: Phaser.Physics.Arcade.StaticGroup;
  gates: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  triggers: Phaser.Physics.Arcade.StaticGroup;
}

/** Thrown knife speed, px/s. */
const KNIFE_SPEED = 330;

/**
 * Scene event emitted once the level, player, camera and collisions exist.
 * Level scripts (see src/levels/labib) listen for it to wire themselves up.
 */
export const WORLD_READY = 'world-ready';

/** Bullet speed in px/s, and how long one flies before it fizzles, in ms. */
const BULLET_SPEED = 780;
const BULLET_LIFE_MS = 650;
/** Time between death and restart: long enough to see the death animation. */
const DEATH_PAUSE_MS = 1600;
/** Health each kind of hit costs (of 100). An empty bar costs a life. */
const HIT = DAMAGE;

interface GameSceneData {
  levelId?: string;
  /** Set after a death: respawn at the checkpoint and keep story progress. */
  respawn?: boolean;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;
  /** True while a cutscene runs: enemies hold, R does not restart. */
  inCutscene = false;
  private hitFeel!: HitFeel;
  /** True when this run of the scene is a restart after a death. */
  respawned = false;
  /**
   * Cover that stops the hero's shots (sandbags, for example), even at
   * point-blank range. Level scripts push their objects here.
   */
  shotBlockers: Phaser.GameObjects.Zone[] = [];
  private mission: Mission | null = null;
  private aim?: GrenadeAim;

  private finished = false;
  private dying = false;
  /** God mode: where to put the hero back when something would kill him. */
  private lastSafe = { x: 0, feetY: 0 };
  private godToastAt = -Infinity;
  /** A knife pickup has been dropped this run of the scene. */
  private knifeDropped = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.TITLE);
      return;
    }
    if (def.scene) {
      // Levels with their own rules (the final stage) run in their own scene.
      this.scene.start(def.scene, { levelId: def.id });
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.knifeDropped = false;
    this.inCutscene = false;
    this.respawned = Boolean(data.respawn);
    this.shotBlockers = [];
    if (!data.respawn) {
      gameState.freshLevel();
      levelStats.reset();
    }
    this.hitFeel = new HitFeel(this);
    this.platformPrev.clear();
    gameState.startLevel(def.id);
    // every life starts at full health
    gameState.healFull();
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(
      this,
      theme,
      (def.map[0]?.length ?? 0) * GAME.TILE_SIZE,
      def.map.length * GAME.TILE_SIZE,
    );

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      bullets: this.physics.add.group({ allowGravity: false }),
      enemyBullets: this.physics.add.group({ allowGravity: false }),
      grenades: this.physics.add.group(),
      pickups: this.physics.add.group({ allowGravity: false }),
      mines: this.physics.add.staticGroup(),
      gates: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      triggers: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const spawn = this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    // Stand the hero on the floor of the start tile (or the last checkpoint).
    const checkpoint = gameState.checkpoint;
    if (data.respawn && checkpoint && checkpoint.levelId === def.id) {
      this.player.placeFeetAt(checkpoint.x, checkpoint.feetY);
    } else {
      this.player.placeFeetAt(spawn.x, spawn.y + this.level.tileSize / 2);
    }
    this.lastSafe = { x: this.player.x, feetY: this.player.body.bottom };
    // Level 1 starts bare-handed and picks up the knife; from Level 2 on the
    // hero carries his rifle, drawn with the squad's rifle sheet.
    this.player.loadout = def.loadout ?? 'melee';
    if (this.player.loadout === 'rifle') this.player.equip(RIFLE_SPEC);
    else if (gameState.flags.has(HAS_KNIFE)) this.player.equip(KNIFE_SPEC);
    this.player.onFire = (x, y, dir, angle) => this.fireBullet(x, y, dir, angle);
    this.player.onStrike = (dir) => this.strike(dir);
    this.aim = new GrenadeAim(this);
    this.mission = createMission(this);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();

    this.events.once('shutdown', () => {
      this.input.setDefaultCursor('default');
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });

    this.events.emit(WORLD_READY, this);
  }

  /** True once the level is won or the hero is dying. */
  get isOver(): boolean {
    return this.finished || this.dying;
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;
    if (!this.inCutscene) levelStats.tick(delta);

    this.player.update(time, delta);
    if (godMode.on) this.rememberSafeGround();
    this.aim?.update(time, delta);
    this.carryRiders();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    this.physics.add.collider(this.player, this.groups.gates);
    this.physics.add.collider(this.groups.enemies, this.groups.gates);

    this.physics.add.overlap(this.player, this.groups.pickups, (_p, object) => {
      // grenades and the knife: anything with collect()
      if (!this.dying) (object as unknown as { collect(): void }).collect();
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      if (!this.dying) (object as Checkpoint).reach();
    });

    this.physics.add.overlap(this.player, this.groups.triggers, (_p, object) => {
      const trigger = object as Trigger;
      if (trigger.fired || this.dying || this.inCutscene) return;
      trigger.fired = true;
      this.mission?.onTrigger(trigger.event);
    });

    this.physics.add.overlap(this.player, this.groups.mines, (_p, object) => {
      const mine = object as Mine;
      if (mine.armed && !this.dying) this.detonate(mine);
    });

    this.physics.add.overlap(this.groups.enemies, this.groups.mines, (enemy, object) => {
      const mine = object as Mine;
      if (mine.armed && (enemy as Enemy).alive) this.detonate(mine);
    });

    // grenades bounce off rock and explode on any enemy they touch
    this.physics.add.collider(this.groups.grenades, this.level.solids, (g) => (g as Grenade).bounced());
    this.physics.add.collider(this.groups.grenades, this.level.oneways, (g) => (g as Grenade).bounced());
    this.physics.add.collider(this.groups.grenades, this.groups.gates, (g) => (g as Grenade).bounced());
    this.physics.add.overlap(this.groups.grenades, this.groups.enemies, (g, enemy) => {
      if ((enemy as Enemy).alive) (g as Grenade).explode();
    });

    this.physics.add.collider(this.groups.enemyBullets, this.level.solids, (bullet) => {
      (bullet as Phaser.Physics.Arcade.Image).destroy();
    });
    this.physics.add.overlap(this.player, this.groups.enemyBullets, (_p, bullet) => {
      const b = bullet as Phaser.Physics.Arcade.Image;
      b.destroy();
      this.hurtPlayer(b.x, HIT.bullet);
    });

    this.physics.add.collider(this.groups.bullets, this.level.solids, (bullet) => {
      const b = bullet as Phaser.Physics.Arcade.Image;
      this.burst(b.x, b.y, 0xfff1b0, 3);
      b.destroy();
    });

    this.physics.add.overlap(this.groups.bullets, this.groups.enemies, (bullet, object) => {
      const enemy = object as Enemy;
      const b = bullet as Phaser.Physics.Arcade.Image;
      // one bullet, one hit (it can touch two enemies in the same step)
      if (!enemy.alive || !b.active) return;
      // Read the bullet's direction before destroying it: a destroyed image
      // has no body, and an error here would stop the whole game loop.
      const dir = Math.sign(b.body?.velocity.x ?? 0) || 1;
      b.destroy();
      this.damageEnemy(enemy, dir, 1);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.input.keyboard?.on('keydown-R', () => {
      // R is the defuse key in the mine cutscene, so never restart mid-scene.
      if (!this.finished && !this.inCutscene) this.scene.restart({ levelId: this.levelDef.id });
    });
    if (godMode.available) this.input.keyboard?.on('keydown-ZERO', () => godMode.toggle());
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  /** `angle` is radians above horizontal (0 = straight ahead; mouse aim sets it). */
  private fireBullet(x: number, y: number, dir: number, angle = 0): void {
    levelStats.attack();
    // The muzzle sticks out past the hero: pressed up against cover or a wall
    // it would be on the other side. Check the hero-to-muzzle line first.
    const blockedAt = this.shotBlockedAt(this.player.x, y, x, y);
    if (blockedAt) {
      this.burst(blockedAt.x, blockedAt.y, 0xd8c79a, 4);
      return;
    }

    const bullet = this.groups.bullets.create(x, y, TEX.bullet) as Phaser.Physics.Arcade.Image;
    bullet.setDepth(DEPTH.effects).setFlipX(dir < 0);
    bullet.setRotation(dir > 0 ? -angle : angle);
    bullet.setVelocity(dir * Math.cos(angle) * BULLET_SPEED, -Math.sin(angle) * BULLET_SPEED);
    // The tracer is thin, but its hitbox is tall so short enemies below the
    // gun line still get hit. Feels fair; nobody sees the box. Angled shots
    // get a square box instead.
    (bullet.body as Phaser.Physics.Arcade.Body).setSize(14, angle === 0 ? 18 : 14, true);
    this.time.delayedCall(BULLET_LIFE_MS, () => bullet.destroy());
  }

  /** Where the line from (x1, y1) to (x2, y2) first hits cover or a wall, if it does. */
  private shotBlockedAt(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): { x: number; y: number } | null {
    const line = new Phaser.Geom.Line(x1, y1, x2, y2);
    for (const zone of this.shotBlockers) {
      const body = zone.body as Phaser.Physics.Arcade.StaticBody | null;
      if (!zone.active || !body?.enable) continue;
      const rect = new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
      if (Phaser.Geom.Intersects.LineToRectangle(line, rect)) {
        return { x: x2 > x1 ? rect.left : rect.right, y: Phaser.Math.Clamp(y1, rect.top, rect.bottom) };
      }
    }
    if (this.level.isSolidAt(x2, y2)) return { x: x2, y: y2 };
    return null;
  }

  private handleCoin(coin: Coin): void {
    if (this.dying) return;
    if (!coin.collect()) return;
    gameState.addCoin();
    sfx.coin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || this.dying) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping && enemy.stompable) {
      // a stomp is a heavy blow: two hits' worth
      levelStats.attack();
      this.damageEnemy(enemy, player.direction, 2);
      player.bounce();
      sfx.stomp();
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (enemy.contactDamage) this.hurtPlayer(enemy.x);
  }

  /* ------------------------------------------------------------ combat */

  /** Damage an enemy and pay out its points if that finished it. */
  private damageEnemy(enemy: Enemy, dir: number, damage: number): void {
    if (!enemy.alive) return;
    const before = enemy.hp;
    enemy.takeHit(dir, damage);
    const dealt = Math.max(0, before - Math.max(0, enemy.hp));
    if (dealt <= 0) return;
    levelStats.hit();
    const killed = !enemy.alive;
    if (killed) gameState.addScore(enemy.points);
    this.hitFeel.enemyHit(enemy.x, (enemy.body?.top ?? enemy.y) - 6, dealt, {
      killed,
      points: killed ? enemy.points : 0,
    });
  }

  /** One hit on the hero (bullet, strike, touch). Drains health; an empty bar costs a life. */
  hurtPlayer(fromX: number, damage: number = HIT.touch): void {
    if (this.dying || this.finished || this.inCutscene) return;
    const player = this.player;
    if (!player.hurt(fromX, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (godMode.on) return; // knocked back, but no health lost
    const lost = Math.min(damage, gameState.hp);
    levelStats.hurt(lost);
    this.hitFeel.heroHit(player.x, player.body.top - 6, lost);
    if (!gameState.damage(damage)) this.killPlayer();
  }

  /** A brawler's rifle butt connects. */
  strikePlayer(fromX: number): void {
    if (this.player.isInvulnerable(this.time.now)) return;
    sfx.punch();
    this.cameras.main.shake(90, 0.006);
    this.hurtPlayer(fromX, HIT.strike);
  }

  /** The hero's punch: hits every enemy in reach in front of him. */
  private strike(dir: number): void {
    const player = this.player;
    const { reach: range, damage } = player.spec.weapon;
    levelStats.attack();
    const left = dir > 0 ? player.x : player.x - range;
    const reach = new Phaser.Geom.Rectangle(left, player.body.top, range, player.body.height);

    const swoosh = this.add
      .image(player.x + dir * 30, player.body.center.y, COMBAT_TEX.swoosh)
      .setFlipX(dir < 0)
      .setDepth(DEPTH.effects);
    this.tweens.add({ targets: swoosh, alpha: 0, x: swoosh.x + dir * 10, duration: 160, onComplete: () => swoosh.destroy() });

    let hit = false;
    for (const child of this.groups.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (!enemy.alive) continue;
      const box = enemy.body;
      if (!Phaser.Geom.Intersects.RectangleToRectangle(reach, new Phaser.Geom.Rectangle(box.x, box.y, box.width, box.height))) continue;
      hit = true;
      this.damageEnemy(enemy, dir, damage);
      this.burst(enemy.x - dir * 8, box.center.y, damage > 1 ? 0xff5a5a : 0xffffff, 6);
    }
    if (hit) {
      sfx.punch();
      this.cameras.main.shake(60, 0.004);
    } else {
      sfx.swish();
    }
  }

  /** An enemy round from the ridge. */
  spawnEnemyBullet(x: number, y: number, vx: number, vy: number): void {
    const bullet = this.groups.enemyBullets.create(x, y, COMBAT_TEX.enemyBullet) as Phaser.Physics.Arcade.Image;
    bullet.setDepth(DEPTH.effects).setRotation(Math.atan2(vy, vx));
    bullet.setVelocity(vx, vy);
    (bullet.body as Phaser.Physics.Arcade.Body).setSize(10, 10, true);
    this.time.delayedCall(2500, () => bullet.destroy());
  }

  /**
   * A knife fighter went down. The first one drops his knife for the hero,
   * unless he already has one (or one is already lying around), or carries a
   * rifle (picking up the knife would swap the rifle out).
   */
  onKniferDown(x: number, feetY: number): void {
    if (this.player.loadout === 'rifle') return;
    if (gameState.flags.has(HAS_KNIFE) || this.knifeDropped) return;
    this.knifeDropped = true;
    // he may have died at a ledge or over a pit: put the knife on real ground
    const spot = this.groundNear(x, feetY) ?? { x, y: feetY };
    new KnifePickup(this, spot.x, spot.y, Math.min(spot.y, feetY) - 60);
  }

  /** Nearest walkable floor to (x, y): solid underfoot, open above. */
  private groundNear(x: number, y: number): { x: number; y: number } | null {
    const tile = this.level.tileSize;
    for (let step = 0; step <= 8; step++) {
      for (const side of step === 0 ? [0] : [-1, 1]) {
        const cx = x + side * step * (tile / 2);
        // scan down from a little above for the first floor surface
        for (let fy = y - tile * 2; fy <= y + tile * 3; fy += tile / 4) {
          if (this.level.isSolidAt(cx, fy + 2) && !this.level.isSolidAt(cx, fy - tile)) {
            return { x: cx, y: Math.floor((fy + 2) / tile) * tile };
          }
        }
      }
    }
    return null;
  }

  /**
   * A thrown knife: flies flat and spinning at head height, so the hero can
   * crouch under it or jump over it. Shares the enemy bullet group, so walls
   * stop it and it costs a life on a hit.
   */
  spawnThrownKnife(x: number, y: number, dir: number): void {
    const knife = this.groups.enemyBullets.create(x, y, COMBAT_TEX.knife) as Phaser.Physics.Arcade.Image;
    knife.setDepth(DEPTH.effects).setFlipX(dir < 0);
    knife.setVelocity(dir * KNIFE_SPEED, 0);
    knife.setAngularVelocity(dir * 1080);
    (knife.body as Phaser.Physics.Arcade.Body).setSize(14, 6, true);
    this.time.delayedCall(2200, () => knife.destroy());
  }

  private detonate(mine: Mine): void {
    mine.armed = false;
    const { x, y } = mine;
    mine.destroy();
    sfx.mine();
    this.explode(x, y - 6, 64, true);
  }

  /**
   * A blast: flash, fire, smoke, shake, and damage. Every enemy in `radius`
   * dies; the hero dies too when `hurtsHero` (mines yes, his own grenades no).
   */
  explode(x: number, y: number, radius: number, hurtsHero: boolean): void {
    // the hero's own grenade is an attack; a mine is not
    if (!hurtsHero) levelStats.attack();
    sfx.explosion(0.9);
    this.cameras.main.shake(260, 0.014);

    const flash = this.add.circle(x, y, radius * 0.7, 0xfff1b0, 0.9).setDepth(DEPTH.effects + 2);
    this.tweens.add({ targets: flash, scale: 1.6, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
    const ring = this.add.circle(x, y, radius, 0xffffff, 0).setStrokeStyle(3, 0xffd166, 0.8).setDepth(DEPTH.effects + 2);
    this.tweens.add({ targets: ring, scale: 1.25, alpha: 0, duration: 320, onComplete: () => ring.destroy() });

    for (const [tint, qty, speed, life] of [
      [0xff7a2e, 18, 260, 520],
      [0xffd166, 12, 200, 420],
      [0x5c5c5c, 12, 90, 1100],
    ] as const) {
      const emitter = this.add.particles(x, y, TEX.particle, {
        speed: { min: speed * 0.3, max: speed },
        angle: { min: 180, max: 360 },
        lifespan: life,
        gravityY: tint === 0x5c5c5c ? -60 : 300,
        scale: { start: tint === 0x5c5c5c ? 2.2 : 1.4, end: 0 },
        alpha: { start: 1, end: 0 },
        tint,
        emitting: false,
      });
      emitter.setDepth(DEPTH.effects + 1);
      emitter.explode(qty);
      this.time.delayedCall(life + 200, () => emitter.destroy());
    }

    for (const child of [...this.groups.enemies.getChildren()]) {
      const enemy = child as Enemy;
      if (!enemy.alive) continue;
      const c = enemy.body.center;
      if (Phaser.Math.Distance.Between(x, y, c.x, c.y) <= radius + 18) {
        this.damageEnemy(enemy, Math.sign(c.x - x) || 1, 99);
      }
    }

    if (hurtsHero && !this.dying) {
      const c = this.player.body.center;
      if (Phaser.Math.Distance.Between(x, y, c.x, c.y) <= radius + 18) this.killPlayer();
    }
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  killPlayer(): void {
    if (this.dying || this.finished) return;
    if (godMode.on) {
      this.godRescue();
      return;
    }
    this.dying = true;
    levelStats.died();
    this.aim?.cancel();

    this.player.kill();
    gameState.setHp(0);
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(DEATH_PAUSE_MS, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, respawn: true });
      else this.gameOver();
    });
  }

  /** A friendly soldier (a freed captive): stands on the level, walks through gates once open. */
  addAlly(ally: Phaser.Physics.Arcade.Sprite): void {
    this.physics.add.collider(ally, this.level.solids);
    this.physics.add.collider(ally, this.level.oneways);
    this.physics.add.collider(ally, this.groups.platforms);
    this.physics.add.collider(ally, this.groups.gates);
  }

  /** God mode: note solid ground that isn't a spike, to come back to. */
  private rememberSafeGround(): void {
    const body = this.player.body;
    if (this.dying || !body.blocked.down) return;
    if (this.physics.overlap(this.player, this.groups.hazards)) return;
    this.lastSafe = { x: this.player.x, feetY: body.bottom };
  }

  /** God mode: instead of dying, flash and land back on safe ground. */
  private godRescue(): void {
    const player = this.player;
    this.burst(player.x, player.y, 0xfff3a0, 8);
    this.cameras.main.shake(100, 0.006);
    player.body.setVelocity(0, 0);
    player.placeFeetAt(this.lastSafe.x, this.lastSafe.feetY);
    player.setAlpha(0.4);
    this.tweens.add({ targets: player, alpha: 1, duration: 500 });
    if (this.time.now - this.godToastAt > 2500) {
      this.godToastAt = this.time.now;
      bus.emit('toast', { text: 'God mode saved you' });
    }
  }

  /** True while the death animation plays (the scene is about to restart). */
  get isDying(): boolean {
    return this.dying;
  }

  private gameOver(): void {
    if (this.finished) return;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      ...(outcome === 'complete' && { rank: rankFor(this.levelDef.id, levelStats.snapshot()) }),
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
