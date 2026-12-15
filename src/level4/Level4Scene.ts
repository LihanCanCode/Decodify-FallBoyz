import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { BOSS_NAME, LEVEL4 } from '@/content/story';
import { createBackground } from '@/core/background';
import { placeMineSign } from '@/core/props';
import { bus } from '@/core/EventBus';
import { createPlayer, RIFLE_SPEC } from '@/content/player';
import type { Player } from '@/entities/Player';
import { Ambush } from '@/level4/Ambush';
import { Boss } from '@/level4/Boss';
import { Combat } from '@/level4/Combat';
import { ARENA, CHECKPOINTS, HERO, HURT, L4_SCENES } from '@/level4/constants';
import { spawnEnemy } from '@/level4/enemies';
import { Finale } from '@/level4/Finale';
import { Hud4 } from '@/level4/Hud4';
import { LandMines } from '@/level4/LandMines';
import { slashFx } from '@/level4/Soldier';
import { playLines } from '@/level4/speakers';
import {
  ARENA_TRIGGER_COL,
  BOSS_COL,
  ENEMIES,
  GROUND_ROW,
  MINE_SIGN_COL,
  MINES,
  PICKUP_VALUE,
  PICKUPS,
  type PickupKind,
} from '@/level4/spawns';
import { createLevel4Textures, L4_TEX } from '@/level4/textures';
import type { Damageable, L4Context } from '@/level4/types';
import { Weather } from '@/level4/Weather';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { HitFeel } from '@/systems/HitFeel';
import { levelStats, rankFor, type RankReport } from '@/systems/levelRank';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { godMode } from '@/systems/GodMode';
import { sfx } from '@/systems/Sfx';
import { DialogueBox } from '@/ui/DialogueBox';
import { RaisableFlag } from '@/ui/RaisableFlag';
import type { GameScene, WorldGroups } from '@/scenes/GameScene';
import type { LevelDef, RunResult } from '@/types';
import level4Json from '@/level4/level4.json';

export interface Level4Data {
  levelId?: string;
  /** Index into CHECKPOINTS to respawn at. */
  checkpoint?: number;
}

export interface EndingData {
  score: number;
  lives: number;
  timeMs: number;
  /** How the final stage was played; the ending shows it with the stats. */
  rank?: RankReport;
}

/** Checkpoint pole art: 36x64, pole on the left, flag hoisted at x 6. */
const POLE = { width: 36, height: 64, hoistX: 6, topY: 4, lowY: 40, flagLength: 30 } as const;

const DEATH_PAUSE_MS = 1600;
const PICKUP_RADIUS = 30;
const CRATE_DROP_MS = 15000;

/** Survives checkpoint restarts within one attempt at the level. */
const run = { startedAt: 0, bossIntroSeen: false };

interface Pickup {
  kind: PickupKind;
  image: Phaser.GameObjects.Image;
}

/**
 * The final stage, "Kalnaag Stronghold". It reuses the shared level loader, jungle
 * theme, hero and HUD, and adds health, grenades, a knife, checkpoints,
 * an ambush, the boss arena and the scripted finale.
 */
export class Level4Scene extends Phaser.Scene {
  private def!: LevelDef;
  private level!: LevelManager;
  private player!: Player;
  private combat!: Combat;
  private ctx!: L4Context;
  private hud!: Hud4;
  private dialogue!: DialogueBox;
  private ambush!: Ambush;
  private mines!: LandMines;
  private boss!: Boss;
  private finale!: Finale;
  private weather!: Weather;
  private walls!: Phaser.Physics.Arcade.StaticGroup;

  /** Health and grenades live in the shared run state, so the shared HUD shows them. */
  private get hp(): number {
    return gameState.hp;
  }
  private set hp(value: number) {
    gameState.setHp(value);
  }
  private get grenades(): number {
    return gameState.grenades;
  }
  private set grenades(value: number) {
    gameState.setGrenades(Math.min(HERO.maxGrenades, value));
  }
  private checkpoint = 0;
  private flags: RaisableFlag[] = [];
  private hitFeel!: HitFeel;
  private pickups: Pickup[] = [];
  private cutscene = false;
  private dying = false;
  private finished = false;
  private bossPhase: 'idle' | 'intro' | 'fight' | 'finale' = 'idle';
  private nextKnife = 0;
  private nextGrenade = 0;
  private crateTimer?: Phaser.Time.TimerEvent;

  constructor() {
    super(L4_SCENES.level);
  }

  create(data: Level4Data): void {
    this.def = getLevel(data.levelId ?? '') ?? (level4Json as unknown as LevelDef);
    this.checkpoint = Phaser.Math.Clamp(data.checkpoint ?? 0, 0, CHECKPOINTS.length - 1);
    if (data.checkpoint === undefined) {
      run.startedAt = Date.now();
      run.bossIntroSeen = false;
      levelStats.reset();
    }
    this.resetState();
    this.hitFeel = new HitFeel(this);
    gameState.startLevel(this.def.id);
    input.clearTransient();
    createLevel4Textures(this);
    this.physics.world.gravity.y = TUNING.gravity;

    this.buildWorld();
    this.weather = new Weather(this);
    this.buildHero();
    this.buildContext();
    this.spawnEnemies();
    this.spawnPickups();
    this.buildMinefield();
    this.buildCheckpoints();
    this.buildOverlay();
    this.buildArena();
    this.setupCollisions();
    this.setupCamera();
    this.launchHud();
    this.bindKeys();

    this.events.once('shutdown', () => {
      this.crateTimer?.remove();
      this.scene.stop(SCENES.HUD);
      this.dialogue.destroy();
    });
  }

  private resetState(): void {
    this.hp = HERO.maxHp;
    this.grenades = HERO.grenades;
    this.flags = [];
    this.pickups = [];
    this.cutscene = false;
    this.dying = false;
    this.finished = false;
    this.bossPhase = 'idle';
    this.nextKnife = 0;
    this.nextGrenade = 0;
  }

  /* ------------------------------------------------------------- build */

  private buildWorld(): void {
    const width = (this.def.map[0]?.length ?? 0) * GAME.TILE_SIZE;
    const height = this.def.map.length * GAME.TILE_SIZE;
    createBackground(this, resolveTheme(this.def.theme), width, height);

    // The shared loader expects the GameScene's groups (spikes register as hazards).
    const groups: WorldGroups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      bullets: this.physics.add.group({ allowGravity: false }),
      // level 1's combat objects; unused here but part of the shared shape
      enemyBullets: this.physics.add.group({ allowGravity: false }),
      grenades: this.physics.add.group(),
      pickups: this.physics.add.group({ allowGravity: false }),
      mines: this.physics.add.staticGroup(),
      gates: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      triggers: this.physics.add.staticGroup(),
    };
    const host = this as unknown as GameScene;
    host.groups = groups;
    this.level = new LevelManager(host, this.def);
    this.level.build();
    // The exit is the cage at the end of the arena, not the default flag.
    this.level.goal?.setVisible(false);
    this.walls = this.physics.add.staticGroup();
  }

  private buildHero(): void {
    const col = CHECKPOINTS[this.checkpoint] ?? CHECKPOINTS[0];
    const spawn = this.level.tileToWorld(col, GROUND_ROW - 1);
    this.player = createPlayer(this as unknown as GameScene, spawn.x, spawn.y);
    // From Level 2 on the hero carries his rifle: F shoots, E is the knife.
    this.player.equip(RIFLE_SPEC);
    this.player.loadout = 'rifle';
    this.player.placeFeetAt(spawn.x, this.feetY(GROUND_ROW));
  }

  private buildContext(): void {
    this.combat = new Combat(this);
    this.ctx = {
      scene: this,
      level: this.level,
      player: this.player,
      combat: this.combat,
      hurtHero: (amount, fromX) => this.hurtHero(amount, fromX),
      onEnemyHit: (enemy, dealt, outcome) => {
        levelStats.hit();
        this.hitFeel.enemyHit(enemy.x, (enemy.body?.top ?? enemy.y) - 6, dealt, outcome);
      },
      toast: (text) => bus.emit('toast', { text }),
      frozen: () => this.cutscene,
    };
    this.combat.wire(this.ctx);
    this.player.onFire = (x, y, dir) => {
      levelStats.attack();
      this.combat.fireHero(x, y, dir);
    };
    this.ambush = new Ambush(this.ctx, this.walls);
  }

  private spawnEnemies(): void {
    const fromCol = (CHECKPOINTS[this.checkpoint] ?? 0) + 4;
    for (const spec of ENEMIES) {
      if (spec.col < fromCol) continue;
      spawnEnemy(this.ctx, spec.kind, this.colX(spec.col), this.feetY(spec.row));
    }
  }

  private spawnPickups(): void {
    const fromCol = CHECKPOINTS[this.checkpoint] ?? 0;
    for (const spec of PICKUPS) {
      if (spec.col < fromCol) continue;
      this.addPickup(spec.kind, this.colX(spec.col), this.feetY(spec.row));
    }
  }

  private addPickup(kind: PickupKind, x: number, feetY: number): Pickup {
    const image = this.add
      .image(x, feetY - 12, kind === 'medkit' ? L4_TEX.medkit : L4_TEX.crate)
      .setDepth(DEPTH.items);
    this.tweens.add({
      targets: image,
      y: image.y - 5,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const pickup = { kind, image };
    this.pickups.push(pickup);
    return pickup;
  }

  /** The warning sign and the mines past it. */
  private buildMinefield(): void {
    const feetY = this.feetY(GROUND_ROW);
    placeMineSign(this, this.colX(MINE_SIGN_COL), feetY);
    this.mines = new LandMines(
      this.ctx,
      MINES.map((col) => ({ x: this.colX(col), feetY })),
    );
  }

  private buildCheckpoints(): void {
    CHECKPOINTS.forEach((col, i) => {
      if (i === 0) return;
      const x = this.colX(col);
      const feetY = this.feetY(GROUND_ROW);
      this.add
        .image(x, feetY, L4_TEX.flag)
        .setOrigin(0.5, 1)
        .setDepth(DEPTH.items - 1);
      const left = x - POLE.width / 2;
      const top = feetY - POLE.height;
      const placement = {
        hoistX: left + POLE.hoistX,
        topY: top + POLE.topY,
        lowY: top + POLE.lowY,
        length: POLE.flagLength,
        depth: DEPTH.items - 1,
      };
      this.flags.push(new RaisableFlag(this, placement, i <= this.checkpoint));
    });
  }

  private buildArena(): void {
    const t = this.level.tileSize;
    const arena = { left: (ARENA.left - 2) * t, right: (ARENA.right + 1) * t };
    this.boss = new Boss(this.ctx, this.colX(BOSS_COL), this.feetY(GROUND_ROW), arena);
    this.boss.onHpChange = (hp, max) => this.hud.setBoss(hp, max);
    this.boss.onDefeated = () => this.startFinale();
    // He waits in the dark canopy until the hero walks into the arena.
    this.boss.setVisible(false);
    this.finale = new Finale(
      {
        ctx: this.ctx,
        boss: this.boss,
        hud: this.hud,
        dialogue: this.dialogue,
        weather: this.weather,
        setCutscene: (on) => this.setCutscene(on),
        scriptedHurt: (amount) => this.scriptedHurt(amount),
        complete: () => this.completeLevel(),
      },
      this.colX(ARENA.cageCol),
      this.feetY(GROUND_ROW),
    );
  }

  private setupCollisions(): void {
    const { solids, oneways } = this.level;
    this.physics.add.collider(this.player, solids);
    this.physics.add.collider(this.player, oneways);
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.combat.enemies, this.walls);
    const hazards = (this as unknown as GameScene).groups.hazards;
    this.physics.add.overlap(this.player, hazards, (_p, spike) => {
      this.hurtHero(HURT.spike, (spike as Phaser.GameObjects.Image).x);
    });
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(300, 0, 0, 0);
  }

  /** Boss bar and controls line, and the cutscene dialogue box, in this scene. */
  private buildOverlay(): void {
    this.hud = new Hud4(this);
    this.dialogue = new DialogueBox(this, { position: 'top' });
  }

  /** The shared top HUD (score, lives, toasts) runs as its own scene. */
  private launchHud(): void {
    this.scene.launch(SCENES.HUD, { levelId: this.def.id, target: L4_SCENES.level });
    this.scene.bringToTop(SCENES.HUD);
    bus.emit('level:started', {
      levelId: this.def.id,
      name: this.def.name,
      hint: this.def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });
    if (this.checkpoint > 0)
      this.time.delayedCall(4800, () => bus.emit('toast', { text: 'Back at the checkpoint.' }));
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    const unlessBusy = (fn: () => void) => () => {
      if (!this.cutscene && !this.dying && !this.finished) fn();
    };
    kb.on(
      'keydown-ESC',
      unlessBusy(() => this.pauseGame()),
    );
    kb.on(
      'keydown-P',
      unlessBusy(() => this.pauseGame()),
    );
    kb.on(
      'keydown-R',
      unlessBusy(() => this.scene.restart({ levelId: this.def.id, checkpoint: this.checkpoint })),
    );
    kb.on(
      'keydown-M',
      unlessBusy(() => sfx.toggleMute()),
    );
    // Dev builds only: the shared playtest god mode (0 or ?god), as in the other levels.
    if (godMode.available) kb.on('keydown-ZERO', () => godMode.toggle());
    // Events, not polled keys: a tap shorter than a frame still counts.
    kb.on(
      'keydown-G',
      unlessBusy(() => this.throwGrenade(this.time.now)),
    );
    kb.on(
      'keydown-E',
      unlessBusy(() => this.slash(this.time.now)),
    );
    kb.on(
      'keydown-K',
      unlessBusy(() => this.slash(this.time.now)),
    );
  }

  /* ------------------------------------------------------------ update */

  override update(time: number): void {
    if (!this.player || this.finished || this.dying) return;
    this.physics.world.gravity.y = TUNING.gravity;
    if (this.cutscene) return;

    levelStats.tick(this.game.loop.delta);
    this.player.update(time, this.game.loop.delta);
    if (input.consumeTouch('grenade')) this.throwGrenade(time);
    if (input.consumeTouch('knife')) this.slash(time);

    this.collectPickups();
    this.updateCheckpoints();
    this.ambush.update();
    this.mines.update(time);
    if (this.bossPhase === 'idle' && this.player.x > this.colX(ARENA_TRIGGER_COL))
      void this.startBossIntro();

    if (this.player.y > this.level.heightPx + 40) {
      if (godMode.on) this.backToCheckpoint();
      else this.heroDown();
    }
  }

  /* ----------------------------------------------------------- weapons */

  private throwGrenade(time: number): void {
    if (time < this.nextGrenade) return;
    if (this.grenades <= 0) {
      bus.emit('toast', { text: 'Out of grenades! Look for supply crates.' });
      this.nextGrenade = time + 1200;
      return;
    }
    this.nextGrenade = time + HERO.grenadeCooldownMs;
    this.grenades -= 1;
    levelStats.attack();
    const dir = this.player.direction;
    this.combat.throwGrenade(
      this.player.x + dir * 14,
      this.player.y - 22,
      dir,
      this.grenadeTarget(dir),
    );
    sfx.blip(420);
  }

  /** The nearest enemy in front of the hero, within throwing range. */
  private grenadeTarget(dir: number): { x: number; y: number } | undefined {
    let best: { x: number; y: number } | undefined;
    let bestDist = Infinity;
    for (const child of this.combat.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite & Damageable;
      if (!enemy.alive || !enemy.body) continue;
      const dx = (enemy.x - this.player.x) * dir;
      if (dx < 50 || dx > 540) continue;
      if (dx < bestDist) {
        bestDist = dx;
        best = { x: enemy.x, y: enemy.body.center.y };
      }
    }
    return best;
  }

  private slash(time: number): void {
    if (time < this.nextKnife) return;
    this.nextKnife = time + HERO.knifeCooldownMs;
    levelStats.attack();
    const dir = this.player.direction;
    slashFx(this, this.player.x + dir * 30, this.player.y - 4, dir, 0xe8f6ff);
    sfx.blip(260);
    for (const child of this.combat.enemies.getChildren()) {
      const enemy = child as Phaser.Physics.Arcade.Sprite & Damageable & { isBoss?: boolean };
      if (!enemy.alive) continue;
      const reach = HERO.knifeRange + (enemy.isBoss ? 40 : 0);
      const dx = (enemy.x - this.player.x) * dir;
      const dy = Math.abs(enemy.y - this.player.y);
      if (dx < -12 || dx > reach || dy > 40 * enemy.scaleY + 20) continue;
      if (enemy.damage(HERO.knifeDamage, this.player.x, 'knife'))
        this.combat.spark(enemy.x, enemy.y, 0xff6b6b);
    }
  }

  /* ------------------------------------------------------------ health */

  private hurtHero(amount: number, fromX: number): void {
    if (this.cutscene || this.dying || this.finished) return;
    if (!this.player.hurt(fromX, this.time.now)) return;
    const before = this.hp;
    this.hp = Math.max(0, this.hp - amount);
    levelStats.hurt(before - this.hp);
    this.hitFeel.heroHit(this.player.x, this.player.body.top - 6, before - this.hp);
    this.cameras.main.shake(90, 0.004);
    if (this.hp <= 0 && godMode.on) {
      // God mode (dev only): the hit lands, but he never goes down.
      this.hp = HERO.maxHp;
      return;
    }
    if (this.hp <= 0) this.heroDown();
  }

  /** God mode: out of a pit and back on the last checkpoint's ground. */
  private backToCheckpoint(): void {
    const col = CHECKPOINTS[this.checkpoint] ?? CHECKPOINTS[0];
    this.player.body.setVelocity(0, 0);
    this.player.placeFeetAt(this.colX(col), this.feetY(GROUND_ROW));
  }

  /** Scripted damage (bomb timer). Never kills: the finale must play out. */
  private scriptedHurt(amount: number): void {
    this.hp = Math.max(10, this.hp - amount);
  }

  private heroDown(): void {
    if (this.dying || this.finished) return;
    this.dying = true;
    this.hp = 0;
    levelStats.died();
    this.player.kill();
    this.cameras.main.shake(160, 0.01);
    const alive = gameState.loseLife();
    this.time.delayedCall(DEATH_PAUSE_MS, () => {
      if (alive) this.scene.restart({ levelId: this.def.id, checkpoint: this.checkpoint });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    this.finished = true;
    const result: RunResult = {
      outcome: 'gameover',
      levelId: this.def.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: 0,
    };
    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  /* ---------------------------------------------------- pickups, flags */

  private collectPickups(): void {
    const px = this.player.x;
    const py = this.player.body.center.y;
    this.pickups = this.pickups.filter((pickup) => {
      const { image, kind } = pickup;
      if (Phaser.Math.Distance.Between(px, py, image.x, image.y) > PICKUP_RADIUS) return true;
      if (kind === 'medkit') {
        this.hp = Math.min(HERO.maxHp, this.hp + PICKUP_VALUE.medkit);
        bus.emit('toast', { text: `Medkit  +${PICKUP_VALUE.medkit} HP` });
      } else {
        this.grenades = Math.min(HERO.maxGrenades, this.grenades + PICKUP_VALUE.grenades);
        bus.emit('toast', { text: `Grenades  +${PICKUP_VALUE.grenades}` });
      }
      this.combat.spark(image.x, image.y, kind === 'medkit' ? 0x7ef2a0 : 0xffe08a);
      sfx.blip(990);
      this.tweens.killTweensOf(image);
      image.destroy();
      return false;
    });
  }

  private updateCheckpoints(): void {
    const next = this.checkpoint + 1;
    const col = CHECKPOINTS[next];
    if (col === undefined || this.player.x < this.colX(col)) return;
    this.checkpoint = next;
    this.flags[next - 1]?.raise();
    this.hp = Math.max(this.hp, HERO.maxHp * 0.6);
    bus.emit('toast', { text: 'Checkpoint reached.' });
    sfx.blip(784);
  }

  /* -------------------------------------------------------------- boss */

  private async startBossIntro(): Promise<void> {
    this.bossPhase = 'intro';
    const t = this.level.tileSize;
    const left = (ARENA.left - 2) * t;
    const wall = this.add.rectangle(
      left - 8,
      this.level.heightPx / 2,
      16,
      this.level.heightPx * 2,
      0x000000,
      0,
    );
    this.walls.add(wall);
    const cam = this.cameras.main;
    cam.setBounds(left, 0, this.level.widthPx - left, Math.max(this.level.heightPx, GAME.HEIGHT));

    this.setCutscene(true);
    cam.stopFollow();
    cam.pan(this.boss.x - 140, cam.midPoint.y, 900, 'Sine.easeInOut');
    // The storm breaks as he arrives: rain, a strike, and he drops from the canopy.
    this.weather.startStorm();
    await this.wait(950);
    this.weather.strike(1);
    this.boss.dropIn();
    await this.wait(700);
    cam.shake(500, 0.012);
    sfx.explosion(0.6);
    this.boss.anim('idle');
    await this.wait(700);
    const lines = run.bossIntroSeen ? LEVEL4.bossIntro.slice(-1) : LEVEL4.bossIntro;
    await playLines(this.dialogue, lines);
    this.dialogue.hide();
    run.bossIntroSeen = true;

    cam.pan(this.player.x, cam.midPoint.y, 600, 'Sine.easeInOut');
    await this.wait(620);
    cam.startFollow(this.player, true, 0.14, 0.14);
    this.setCutscene(false);
    this.hud.showBoss(BOSS_NAME);
    this.hud.setBoss(this.boss.hp, this.boss.maxHealth);
    this.boss.engage(this.time.now);
    this.bossPhase = 'fight';
    bus.emit('toast', { text: 'Kneel (S) under his bullets. Grenades (G) hit him hardest!' });
    this.crateTimer = this.time.addEvent({
      delay: CRATE_DROP_MS,
      loop: true,
      callback: () => this.dropCrate(),
    });
  }

  /** Supplies parachute into the arena during the fight. */
  private dropCrate(): void {
    if (this.bossPhase !== 'fight') return;
    const kind: PickupKind = this.hp < HERO.maxHp / 2 ? 'medkit' : 'grenades';
    const col = Phaser.Math.Between(ARENA.left + 3, ARENA.cageCol - 5);
    const pickup = this.addPickup(kind, this.colX(col), this.feetY(GROUND_ROW));
    const restY = pickup.image.y;
    this.tweens.killTweensOf(pickup.image);
    pickup.image.y = this.cameras.main.worldView.y - 30;
    this.tweens.add({ targets: pickup.image, y: restY, duration: 1300, ease: 'Bounce.easeOut' });
    bus.emit('toast', {
      text: kind === 'medkit' ? 'Medkit dropped in!' : 'Grenade supplies dropped in!',
    });
  }

  private startFinale(): void {
    if (this.bossPhase === 'finale') return;
    this.bossPhase = 'finale';
    this.crateTimer?.remove();
    void this.finale.run();
  }

  private setCutscene(on: boolean): void {
    this.cutscene = on;
    this.hud.setVisible(!on);
    this.scene.setVisible(!on, SCENES.HUD);
    if (on) {
      this.player.body.setVelocityX(0);
      this.player.setAlpha(1);
      this.player.play(this.player.animKey('idle'), true);
    } else {
      input.clearTransient();
    }
  }

  /* ---------------------------------------------------------- finishing */

  private completeLevel(): void {
    if (this.finished) return;
    this.finished = true;
    const bonus = this.hp * 10 + this.grenades * 50;
    gameState.addScore(bonus);
    save.recordBest(this.def.id, { coins: gameState.levelCoins, score: gameState.score });
    const next = nextLevel(this.def.id);
    if (next) save.unlock(next.id);
    bus.emit('level:complete', {
      levelId: this.def.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });
    const ending: EndingData = {
      score: gameState.score,
      lives: gameState.lives,
      timeMs: Date.now() - run.startedAt,
      rank: rankFor(this.def.id, levelStats.snapshot()),
    };
    this.cameras.main.fadeOut(1400, 0, 0, 0);
    this.time.delayedCall(1500, () => {
      this.scene.stop(SCENES.HUD);
      this.scene.start(L4_SCENES.ending, ending);
    });
  }

  private pauseGame(): void {
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.def.id, sceneKey: L4_SCENES.level });
  }

  /* ------------------------------------------------------------ helpers */

  private colX(col: number): number {
    return (col + 0.5) * this.level.tileSize;
  }

  private feetY(row: number): number {
    return row * this.level.tileSize;
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }
}
