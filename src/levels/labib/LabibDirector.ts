import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { SHEETS, frameOf } from '@/content/characters';
import { CAPTIVE_TINTS, CAST, TEAM_NAME } from '@/content/story';
import { WORLD_READY, type GameScene } from '@/scenes/GameScene';
import { DAMAGE, gameState, MAX_HP, MEDKIT_HP } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import { holdPhysics, releasePhysics } from '@/systems/physicsHold';
import { DialogueBox, type Speaker } from '@/ui/DialogueBox';
import type { TilePoint } from '@/types';
import { HELPER_SHEET, HELPER_TINT, LABIB_TEX } from './assets';
import { GUNSHIP_MAX_HP } from './Helicopter';
import { Medkit } from './props';
import { PUZZLE_RESULT, PUZZLE_SCENE, type PuzzleResult } from './PuzzleScene';
import {
  HELPER_NAME,
  RESCUED_HERE,
  INTEL_PAGES,
  LINES,
  SHOUTS,
  TIPS,
  type LabibLine,
  type LabibSpeaker,
} from './story';
import {
  clearLabibWorld,
  labibWorld,
  memory,
  resetMemory,
  type Checkpoint,
  type LabibWorld,
} from './world';

const SPEAKERS: Record<LabibSpeaker, Speaker> = {
  hero: { name: CAST.hero, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
  // Jehad: his Level 2 look (squad sheet, his tint).
  helper: {
    name: HELPER_NAME,
    sheet: HELPER_SHEET,
    frame: frameOf('idle'),
    color: '#7ec8ff',
    tint: HELPER_TINT,
  },
  fallen: {
    name: CAST.fallen,
    sheet: SHEETS.friendGreen,
    frame: frameOf('hurt', 1),
    color: '#ffd166',
  },
  enemy: {
    name: `${CAST.enemyFaction} Officer`,
    sheet: SHEETS.enemy,
    frame: frameOf('idle'),
    color: '#ff6b81',
  },
  // Multazam, freed from the vault. Same tint he wears in the intro.
  captive: {
    name: RESCUED_HERE,
    sheet: SHEETS.heroUnarmed,
    frame: frameOf('idle'),
    color: '#8fd3ff',
    tint: CAPTIVE_TINTS[2],
  },
  squad: { name: TEAM_NAME, sheet: SHEETS.hero, frame: frameOf('idle'), color: '#9be07a' },
};

/** Physics hold for story beats (a hit-stop may hold it at the same time). */
const STORY_HOLD = 'story';
/** A story beat waits this long at most for a mid-jump hero to land, ms. */
const LAND_TIMEOUT_MS = 1500;
const LAND_POLL_MS = 16;
const SCORE = { intel: 250, gunshipHit: 50, gunship: 2000, vault: 1000, spareMedkit: 500 } as const;
const TRACER_SPEED = 520;
const BLAST_RADIUS = 50;

export interface DirectorOptions {
  checkpoints: Partial<Record<Checkpoint, TilePoint>>;
}

/**
 * Runs level "Labib": the story beats, the helper, the gunship fight, the
 * intel hunt and the cipher vault. It is an invisible object placed in the
 * level JSON (`"type": "labib.director"`), and it wires itself up when the
 * Game scene says the world is ready, so the engine needs no level-specific
 * code.
 */
export class LabibDirector extends Phaser.GameObjects.Zone {
  private readonly game: GameScene;
  private world!: LabibWorld;
  private ready = false;
  private cutscene = false;
  private fight: 'none' | 'intro' | 'active' | 'over' = 'none';
  private terminalHinted = false;
  private dialogue?: DialogueBox;
  private heliShots!: Phaser.Physics.Arcade.Group;
  private bombs!: Phaser.Physics.Arcade.Group;
  private intelIcons: Phaser.GameObjects.Image[] = [];
  /** Stops hiding the intel counter under top dialogue. */
  private offDialogue?: () => void;
  private bossBar?: { root: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle };

  constructor(
    scene: GameScene,
    private readonly options: DirectorOptions,
  ) {
    super(scene, 0, 0, 1, 1);
    this.game = scene;
    scene.add.existing(this);
    scene.events.once(WORLD_READY, this.setup, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.teardown, this);
  }

  /* ------------------------------------------------------------ setup */

  private setup(): void {
    const scene = this.game;
    this.world = labibWorld(scene);

    // A death restart (the Game scene's `respawn`) keeps progress; anything
    // else (level select, R, retry after game over) is a fresh attempt.
    if (!scene.respawned) resetMemory();

    this.heliShots = scene.physics.add.group({ allowGravity: false });
    this.bombs = scene.physics.add.group();

    // Labib stays where the level starts him for the whole level.
    if (this.world.helper) this.world.helper.mode = 'hold';
    this.restoreProgress();
    this.wireCollisions();
    this.buildOverlay();

    scene.input.keyboard?.on('keydown-E', this.useTerminal, this);
    scene.input.keyboard?.on('keydown-ENTER', this.useTerminal, this);
    this.world.terminal?.on('pointerdown', this.useTerminal, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.on(PUZZLE_RESULT, this.onPuzzleResult, this);
    this.ready = true;

    if (!memory.openingSeen) {
      memory.openingSeen = true;
      void this.story(LINES.opening).then(() => this.toast(TIPS.start));
    } else {
      this.toast(TIPS.start);
    }
  }

  private teardown(): void {
    this.ready = false;
    sfx.stopEngine();
    this.dialogue?.destroy();
    this.dialogue = undefined;
    this.offDialogue?.();
    this.offDialogue = undefined;
    this.game.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.game.events.off(PUZZLE_RESULT, this.onPuzzleResult, this);
    this.game.input.keyboard?.off('keydown-E', this.useTerminal, this);
    this.game.input.keyboard?.off('keydown-ENTER', this.useTerminal, this);
    clearLabibWorld(this.game);
  }

  /** Respawn at the furthest checkpoint and put the world back how it was. */
  private restoreProgress(): void {
    const { helper, gunship, intel, terminal, gates } = this.world;
    const scene = this.game;

    const point = this.options.checkpoints[memory.checkpoint];
    if (memory.checkpoint !== 'start' && point) {
      const spawn = scene.level.tileToWorld(point.x, point.y);
      const feetY = spawn.y + scene.level.tileSize / 2;
      scene.player.placeFeetAt(spawn.x, feetY);
      scene.cameras.main.centerOn(spawn.x, spawn.y);
    }

    for (const page of intel) {
      if (memory.intel.has(page.page)) page.destroy();
      else if (page.hidden && memory.gunshipDown) page.drop(page.x, page.y);
    }

    if (memory.gunshipDown) {
      gunship?.heli.destroy();
      this.world.gunship = undefined;
      gates.get('arena-left')?.open(false);
      gates.get('arena-right')?.open(false);
      this.fight = 'over';
    }
    if (memory.vaultOpen) {
      gates.get('vault')?.open(false);
      terminal?.setSolved();
    }
  }

  private wireCollisions(): void {
    const scene = this.game;
    const { player, level, groups } = scene;
    const { helper, gunship, intel, gates, cover, overhangs } = this.world;

    for (const rock of overhangs) {
      scene.physics.add.collider(player, rock.zone);
      scene.physics.add.collider(groups.enemies, rock.zone);
      if (helper) scene.physics.add.collider(helper, rock.zone);
    }

    if (helper) {
      scene.physics.add.collider(helper, level.solids);
      scene.physics.add.collider(helper, level.oneways);
      scene.physics.add.collider(helper, groups.platforms);
    }

    // Sandbags: solid for everyone, and they soak up every kind of shot.
    for (const bags of cover) {
      scene.physics.add.collider(player, bags.zone);
      scene.physics.add.collider(groups.enemies, bags.zone);
      if (helper) scene.physics.add.collider(helper, bags.zone);
      // Single object first: Phaser then passes (zone, shot) in that order.
      scene.physics.add.collider(bags.zone, groups.bullets, (_zone, bullet) => {
        const b = bullet as Phaser.Physics.Arcade.Image;
        scene.burst(b.x, b.y, 0xd8c79a, 3);
        b.destroy();
      });
      scene.physics.add.collider(bags.zone, this.heliShots, (_zone, shot) => {
        const s = shot as Phaser.Physics.Arcade.Image;
        scene.burst(s.x, s.y, 0xd8c79a, 4);
        s.destroy();
      });
      scene.physics.add.collider(bags.zone, this.bombs, (_zone, bomb) =>
        this.explodeBomb(bomb as Phaser.Physics.Arcade.Image),
      );
    }

    for (const gate of gates.values()) {
      scene.physics.add.collider(player, gate.zone);
      scene.physics.add.collider(groups.enemies, gate.zone);
    }

    for (const page of intel) {
      scene.physics.add.overlap(player, page, () => this.collectIntel(page.page));
    }

    if (gunship) {
      const heli = gunship.heli;
      heli.onShoot = (x, y, dirX, dirY) => this.fireTracer(x, y, dirX, dirY);
      heli.onBomb = (x, y) => this.dropBomb(x, y);
      heli.onPhaseTwo = () => this.onGunshipSmoking();
      heli.onDestroyed = (x, y) => void this.onGunshipDown(x, y);

      scene.physics.add.overlap(heli, groups.bullets, (_heli, bullet) => {
        if (!heli.hit()) return;
        const b = bullet as Phaser.Physics.Arcade.Image;
        scene.burst(b.x, b.y, 0xffd27a, 4);
        b.destroy();
        gameState.addScore(SCORE.gunshipHit);
        this.updateBossBar(heli.hp);
      });
      scene.physics.add.overlap(player, heli, () => {
        if (heli.dangerous) scene.hurtPlayer(heli.x, DAMAGE.strike);
      });
    }

    scene.physics.add.overlap(player, this.heliShots, (_p, shot) => {
      const s = shot as Phaser.Physics.Arcade.Image;
      s.destroy();
      scene.hurtPlayer(s.x, DAMAGE.bullet);
    });
    scene.physics.add.collider(this.heliShots, level.solids, (shot) => shot.destroy());

    const explode = (bomb: unknown) => this.explodeBomb(bomb as Phaser.Physics.Arcade.Image);
    scene.physics.add.collider(this.bombs, level.solids, explode);
    scene.physics.add.collider(this.bombs, level.oneways, explode);
    scene.physics.add.overlap(player, this.bombs, (_p, bomb) => explode(bomb));
  }

  /* ---------------------------------------------------------- per frame */

  private tick(time: number, delta: number): void {
    if (!this.ready) return;
    const scene = this.game;
    const player = scene.player;

    if (scene.isOver) return;

    if (this.cutscene) this.world.helper?.holdStill();
    else
      this.world.helper?.tick(delta, {
        x: player.x,
        y: player.y,
        feetY: player.body.bottom,
        facing: player.direction,
        grounded: player.body.blocked.down,
        prone: player.currentPose === 'prone',
      });

    const gunship = this.world.gunship;
    if (gunship) {
      if (this.fight !== 'none') {
        gunship.heli.tick(time, delta, { x: player.x, y: player.body.center.y });
      }
      if (this.fight === 'none' && !this.cutscene && player.x > gunship.triggerX)
        void this.startFight();
    }

    const terminal = this.world.terminal;
    if (terminal && !memory.vaultOpen) {
      const near = terminal.inReach(player.x, player.y);
      const missing = INTEL_PAGES.length - memory.intel.size;
      terminal.showPrompt(
        near && !this.cutscene,
        missing > 0 ? `LOCKED · ${missing} INTEL MISSING` : 'E  USE TERMINAL',
      );
      if (!this.terminalHinted && Math.abs(player.x - terminal.x) < 320) {
        this.terminalHinted = true;
        this.world.helper?.shout(
          missing > 0 ? SHOUTS.needIntel(missing) : SHOUTS.terminal,
          3200,
          true,
        );
      }
    }
  }

  /* ------------------------------------------------------------- story */

  private async story(lines: readonly LabibLine[]): Promise<void> {
    const scene = this.game;
    this.cutscene = true;
    // The team's cutscene switches: enemies hold, R can't restart, the hero
    // stands still and can't be hurt. Physics pauses under the dialogue too.
    scene.inCutscene = true;
    scene.player.frozen = true;
    // A hero caught mid-jump lands first, so he never hangs in the air.
    await this.landHero();
    if (!this.ready) return;
    holdPhysics(scene.physics.world, STORY_HOLD);
    this.dialogue ??= new DialogueBox(scene, { position: 'top' });
    for (const line of lines) {
      if (!this.ready) return;
      await this.dialogue.say(SPEAKERS[line.speaker], line.text);
    }
    if (!this.ready) return;
    this.dialogue.hide();
    input.clearTransient();
    releasePhysics(scene.physics.world, STORY_HOLD);
    scene.player.frozen = false;
    scene.inCutscene = false;
    this.cutscene = false;
  }

  /** Wait (up to LAND_TIMEOUT_MS) until the frozen hero stands on something. */
  private async landHero(): Promise<void> {
    // Counted in polls, not read off the clock: when a level has just
    // started, `scene.time.now` still holds the time of the scene's last run.
    const player = this.game.player;
    for (let waited = 0; waited < LAND_TIMEOUT_MS; waited += LAND_POLL_MS) {
      if (!this.ready || player.body.blocked.down) return;
      await this.wait(LAND_POLL_MS);
    }
  }

  private toast(text: string): void {
    bus.emit('toast', { text });
  }

  /* -------------------------------------------------------------- intel */

  private collectIntel(page: number): void {
    const object = this.world.intel.find((p) => p.page === page);
    if (!object || !object.collect()) return;
    memory.intel.add(page);
    gameState.addScore(SCORE.intel);
    const found = memory.intel.size;
    const total = INTEL_PAGES.length;
    this.toast(`INTEL ${page}/${total}: ${INTEL_PAGES[page - 1]}`);
    this.world.helper?.shout(SHOUTS.intelFound[Math.min(found, total) - 1] ?? '');
    this.refreshIntelIcons();
  }

  /* --------------------------------------------------------- gunship */

  private async startFight(): Promise<void> {
    const gunship = this.world.gunship;
    if (!gunship) return;
    const scene = this.game;
    const { arena, heli } = gunship;
    this.fight = 'intro';
    memory.checkpoint = 'arena';

    this.world.gates.get('arena-left')?.close();
    const cam = scene.cameras.main;
    cam.setBounds(
      arena.left - 60,
      0,
      arena.right - arena.left + 120,
      Math.max(scene.level.heightPx, GAME.HEIGHT),
    );
    sfx.startEngine();
    heli.enter(arena);

    await this.story(LINES.gunshipArrives);
    if (!this.ready || !heli.active) return;
    this.fight = 'active';
    heli.engage(scene.time.now, scene.player.x);
    // Mouse aiming is for this fight only.
    scene.player.setMouseAim(true);
    this.showBossBar();
    this.toast(TIPS.fight);
  }

  private fireTracer(x: number, y: number, dirX: number, dirY: number): void {
    const shot = this.heliShots.create(x, y, LABIB_TEX.tracer) as Phaser.Physics.Arcade.Image;
    shot.setDepth(DEPTH.effects).setFlipX(dirX < 0);
    shot.setRotation(Math.atan2(dirY, Math.abs(dirX)) * Math.sign(dirX));
    shot.setVelocity(dirX * TRACER_SPEED, dirY * TRACER_SPEED);
    (shot.body as Phaser.Physics.Arcade.Body).setSize(16, 6);
    this.game.time.delayedCall(2400, () => shot.destroy());
  }

  private dropBomb(x: number, y: number): void {
    const bomb = this.bombs.create(x, y, LABIB_TEX.bomb) as Phaser.Physics.Arcade.Image;
    bomb.setDepth(DEPTH.effects);
    (bomb.body as Phaser.Physics.Arcade.Body).setGravityY(-900); // a slower, readable fall
    sfx.whistle(0.5);
    this.game.time.delayedCall(4000, () => bomb.active && bomb.destroy());
  }

  private explodeBomb(bomb: Phaser.Physics.Arcade.Image): void {
    if (!bomb.active) return;
    const scene = this.game;
    const { x, y } = bomb;
    bomb.destroy();
    scene.burst(x, y, 0xff8a3d, 12);
    scene.burst(x, y, 0x5a5a5a, 6);
    sfx.explosion(0.45);
    scene.cameras.main.shake(120, 0.006);
    const player = scene.player;
    if (Phaser.Math.Distance.Between(x, y, player.x, player.body.center.y) < BLAST_RADIUS) {
      scene.hurtPlayer(x, DAMAGE.blast);
    }
  }

  /** Half health: Jehad radios about a medkit, which tumbles out of the supply tent. */
  private onGunshipSmoking(): void {
    this.toast(`${HELPER_NAME} (radio): ${SHOUTS.smoking}`);
    this.game.time.delayedCall(1600, () => {
      if (!this.ready || this.fight !== 'active') return;
      this.toast(`${HELPER_NAME} (radio): ${SHOUTS.medkit}`);
      const lz = this.world.lz;
      if (lz) this.tossMedkit(lz.tentX, lz.groundY - 30);
    });
  }

  private tossMedkit(x: number, y: number): void {
    const scene = this.game;
    const kit = new Medkit(scene, x, y);
    // Thrown from his hiding spot in an arc that lands near the hero (~0.6 s).
    const dx = Phaser.Math.Clamp(scene.player.x - x, -700, 700);
    kit.body.setVelocity(dx / 0.6, -560);
    scene.physics.add.collider(kit, scene.level.solids);
    scene.physics.add.collider(kit, scene.level.oneways);
    scene.physics.add.overlap(scene.player, kit, () => {
      if (!kit.active) return;
      kit.destroy();
      sfx.blip(990);
      // Same medkit as Level 4: it patches up health; at full health it is a spare life.
      if (gameState.hp < MAX_HP) {
        gameState.heal(MEDKIT_HP);
        this.toast(`Medkit  +${MEDKIT_HP} HP`);
      } else if (gameState.lives < 3) {
        gameState.lives += 1;
        bus.emit('lives:changed', { lives: gameState.lives });
        this.toast('+1 life');
      } else {
        gameState.addScore(SCORE.spareMedkit);
      }
      scene.burst(scene.player.x, scene.player.y, 0x7ef2d0, 10);
    });
    scene.time.delayedCall(15000, () => kit.active && kit.destroy());
  }

  private async onGunshipDown(x: number, y: number): Promise<void> {
    const scene = this.game;
    this.fight = 'over';
    memory.gunshipDown = true;
    scene.player.setMouseAim(false);
    memory.checkpoint = 'afterGunship';
    this.world.gunship = undefined;
    sfx.stopEngine();
    sfx.explosion(1.8);
    scene.burst(x, y, 0xff8a3d, 24);
    scene.burst(x - 30, y, 0xffd166, 14);
    scene.burst(x + 30, y, 0x4a4a4a, 14);
    scene.cameras.main.shake(700, 0.018);
    scene.cameras.main.flash(250, 255, 220, 170);
    gameState.addScore(SCORE.gunship);
    this.heliShots.clear(true, true);
    // The pilot was carrying a page of the codebook: it tumbles out of the wreck.
    this.game.time.delayedCall(500, () => {
      for (const page of this.world.intel) if (page.active && page.hidden) page.drop(x, y - 20);
    });
    this.bombs.clear(true, true);
    this.bossBar?.root.setVisible(false);

    await this.wait(1200);
    if (!this.ready || scene.isOver) return;
    await this.story(LINES.gunshipDown);
    if (!this.ready) return;
    this.world.gates.get('arena-right')?.open();
    this.world.gates.get('arena-left')?.open();
    scene.cameras.main.setBounds(
      0,
      0,
      scene.level.widthPx,
      Math.max(scene.level.heightPx, GAME.HEIGHT),
    );
    this.toast('The way east is open. Keep hunting for INTEL pages.');
  }

  /* ----------------------------------------------------- terminal */

  private useTerminal(): void {
    const scene = this.game;
    const terminal = this.world.terminal;
    if (!this.ready || !terminal || memory.vaultOpen || this.cutscene || scene.isOver) return;
    if (!terminal.inReach(scene.player.x, scene.player.y)) return;

    const missing = INTEL_PAGES.length - memory.intel.size;
    if (missing > 0) {
      sfx.blip(180);
      this.world.helper?.shout(SHOUTS.needIntel(missing));
      this.toast(TIPS.terminalLocked);
      return;
    }
    scene.scene.pause();
    scene.scene.launch(PUZZLE_SCENE, { pages: INTEL_PAGES });
    scene.scene.bringToTop(PUZZLE_SCENE);
  }

  private onPuzzleResult(result: PuzzleResult): void {
    if (result.solved) {
      void this.openVault();
    } else if (result.attempts > 0) {
      this.world.helper?.shout(SHOUTS.wrongCode, 3200, true);
    }
  }

  private async openVault(): Promise<void> {
    const scene = this.game;
    memory.vaultOpen = true;
    this.world.terminal?.setSolved();
    gameState.addScore(SCORE.vault);
    this.world.gates.get('vault')?.open();
    sfx.freed();
    await this.wait(1500);
    if (!this.ready || scene.isOver) return;
    await this.story(LINES.vaultOpen);
    this.toast('The vault is open. Get to the exit!');
  }

  /* -------------------------------------------------------- overlay */

  private buildOverlay(): void {
    const scene = this.game;
    // Under the shared HP bar; hidden while a dialogue box covers the top.
    const root = scene.add.container(20, 96).setScrollFactor(0).setDepth(DEPTH.hud);
    this.offDialogue?.();
    this.offDialogue = bus.on('dialogue:top', ({ open }) => root.setVisible(!open));
    const label = scene.add.text(0, 0, 'INTEL', {
      fontFamily: GAME.MONO,
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#ffe08a',
    });
    label.setShadow(0, 1, '#000000', 2);
    root.add(label);
    this.intelIcons = INTEL_PAGES.map((_, i) => {
      const icon = scene.add.image(54 + i * 24, 7, LABIB_TEX.intel).setScale(0.7);
      root.add(icon);
      return icon;
    });
    this.refreshIntelIcons();

    const bar = scene.add
      .container(GAME.WIDTH / 2, 76)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud)
      .setVisible(false);
    const title = scene.add
      .text(0, -14, `${CAST.enemyFaction.toUpperCase()} GUNSHIP`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ff8b8b',
      })
      .setOrigin(0.5);
    title.setShadow(0, 1, '#000000', 2);
    const back = scene.add
      .rectangle(0, 4, 304, 12, 0x1b0d10, 0.85)
      .setStrokeStyle(2, 0xff6b6b, 0.8);
    const fill = scene.add.rectangle(-150, 4, 300, 8, 0xff4a5a).setOrigin(0, 0.5);
    bar.add([title, back, fill]);
    this.bossBar = { root: bar, fill };
  }

  private refreshIntelIcons(): void {
    this.intelIcons.forEach((icon, i) => icon.setAlpha(memory.intel.has(i + 1) ? 1 : 0.25));
  }

  private showBossBar(): void {
    this.bossBar?.root.setVisible(true);
    this.updateBossBar(GUNSHIP_MAX_HP);
  }

  private updateBossBar(hp: number): void {
    this.bossBar?.fill.setScale(Math.max(0, hp) / GUNSHIP_MAX_HP, 1);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.game.time.delayedCall(ms, resolve));
  }
}
