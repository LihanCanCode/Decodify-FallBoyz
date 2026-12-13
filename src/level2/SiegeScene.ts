import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { wearGear } from '@/core/squadSheets';
import { animKey, frameOf, lastFrameOf, SHEETS, type SoldierAnim } from '@/content/characters';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { levelStats, rankFor } from '@/systems/levelRank';
import { save } from '@/systems/SaveManager';
import { sfx } from '@/systems/Sfx';
import type { LevelDef, RunResult } from '@/types';
import { launchFromDrag, simulate, stepShell, type ShellState, type Vec } from './ballistics';
import { blastDamage, chooseEnemyShot, hitDamage, pointInBox, type HitKind } from './combat';
import { CAST_SPOTS, LAYOUT, SIEGE, type Side } from './config';
import { BaseDamageFx, createBattlefieldBackdrop, explosion, muzzleBlast } from './effects';
import { SIEGE_HUD_KEY, type SiegeHud } from './SiegeHud';
import { CAPTIVE, LEVEL2, SPEAKERS, TINT, type Line } from './story';
import { Terrain, ridgeProfile } from './terrain';
import {
  BARREL_LENGTH,
  BARREL_ORIGIN_X,
  createLevel2Textures,
  drawTerrain,
  FLAG_ANIM,
  L2_TEX,
  type Scorch,
} from './textures';

type Phase = 'intro' | 'battle' | 'ending';
/** `full` = fly-over + briefing, `quick` = title only, `none` = straight in. */
type IntroMode = 'full' | 'quick' | 'none';

interface SiegeData {
  levelId?: string;
  intro?: IntroMode;
}

interface Shell {
  state: ShellState;
  owner: Side;
  sprite: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  trail: Phaser.GameObjects.Particles.ParticleEmitter;
  sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  /** False until the shell has cleared its own base's hitbox. */
  clearedOwnBase: boolean;
  /** Predicted landing marker, enemy shells only. */
  reticle?: Phaser.GameObjects.Image;
  /** True when an enemy shell is predicted to land on the player. */
  threat: boolean;
}

interface SideView {
  base: Phaser.GameObjects.Image;
  barrel: Phaser.GameObjects.Image;
  flag: Phaser.GameObjects.Sprite;
  fx: BaseDamageFx;
}

interface Trooper {
  sprite: Phaser.GameObjects.Sprite;
  alive: boolean;
  /** Enemy health at or below which this trooper falls. */
  diesAt: number;
  groundY: number;
}

/** The full briefing plays once per session; retries get the short version. */
let briefingSeen = false;

/** Resolution of the aim-zone table: launch angles (degrees) × power steps. */
const ZONE = { minDeg: -10, maxDeg: 85, dA: 1, dP: 0.02 } as const;

/**
 * Level 2: artillery duel across a ridge.
 *
 * Pull back from the cannon like a slingshot, a white arc previews the
 * flight, release fires. The Kalnaag Bahini outpost answers on a timer. Shells
 * dig craters into the mountain. Silence the outpost to free the captive;
 * lose your battery and you retry.
 *
 * Flight maths is in `ballistics.ts` / `combat.ts` / `terrain.ts` (pure,
 * unit-tested). Effects are in `effects.ts`, HUD in `SiegeHud.ts`.
 */
export class SiegeScene extends Phaser.Scene {
  levelDef!: LevelDef;
  terrain!: Terrain;
  hp: Record<Side, number> = { player: SIEGE.playerHp, enemy: SIEGE.enemyHp };
  shells: Shell[] = [];
  phase: Phase = 'intro';
  stats = { shots: 0, hits: 0 };

  private hud!: SiegeHud;
  private terrainTex!: Phaser.Textures.CanvasTexture;
  private scorches: Scorch[] = [];
  private views!: Record<Side, SideView>;
  private hero!: Phaser.GameObjects.Sprite;
  private ally!: Phaser.GameObjects.Sprite;
  private captive!: Phaser.GameObjects.Sprite;
  private cage!: Phaser.GameObjects.Image;
  private troopers: Trooper[] = [];

  private aimGfx!: Phaser.GameObjects.Graphics;
  private markerGfx!: Phaser.GameObjects.Graphics;
  private readyRing!: Phaser.GameObjects.Arc;
  private powerText!: Phaser.GameObjects.Text;
  private aim: {
    drag: Vec;
    vx: number;
    vy: number;
    power: number;
    path: Vec[];
    /** What this shot would do if released now. */
    kind: HitKind;
  } | null = null;
  /** Green "release here" area behind the cannon, and the target bands on the bunker. */
  private zoneGfx!: Phaser.GameObjects.Graphics;
  private targetGfx!: Phaser.GameObjects.Graphics;
  /** Set when craters change the terrain, so the zone is rebuilt. */
  private zoneDirty = true;
  /** Hit table: [power row][angle column] = 0 miss, 1 hit, 2 centre. */
  private zoneGrid = new Uint8Array(0);
  /** Lowest and highest power rows that can hit at some angle. */
  private zoneRows = { min: -1, max: -1 };

  private accumulator = 0;
  private playerReadyAt = 0;
  private enemyNextShotAt = 0;
  private enemyTelegraphing = false;
  private shellTimeScale = 1;
  private killcam = false;
  private hitStopUntil = 0;
  /** Bumped to cancel a running async sequence (intro skip, shutdown). */
  private flow = 0;

  constructor() {
    super(SCENES.SIEGE);
  }

  /* ================================================================ setup */

  create(data: SiegeData): void {
    const def = getLevel(data.levelId ?? gameState.currentLevelId);
    if (!def) {
      this.scene.start(SCENES.TITLE);
      return;
    }
    this.levelDef = def;
    gameState.startLevel(def.id);
    // the rank grades the siege itself: every start of it is a fresh attempt
    levelStats.reset();

    this.hp = { player: SIEGE.playerHp, enemy: SIEGE.enemyHp };
    this.shells = [];
    this.scorches = [];
    this.troopers = [];
    this.phase = 'intro';
    this.stats = { shots: 0, hits: 0 };
    this.aim = null;
    this.accumulator = 0;
    this.playerReadyAt = 0;
    this.enemyTelegraphing = false;
    this.shellTimeScale = 1;
    this.killcam = false;
    this.hitStopUntil = 0;
    this.flow += 1;

    createLevel2Textures(this);
    createBattlefieldBackdrop(this);
    this.createTerrain();
    this.views = { player: this.createSide('player'), enemy: this.createSide('enemy') };
    this.createCast();

    this.aimGfx = this.add.graphics().setDepth(DEPTH.effects + 5);
    this.markerGfx = this.add.graphics().setDepth(DEPTH.effects + 5);
    this.zoneGfx = this.add
      .graphics()
      .setDepth(DEPTH.effects + 4)
      .setAlpha(0);
    this.targetGfx = this.add
      .graphics()
      .setDepth(DEPTH.effects + 4)
      .setAlpha(0);
    this.drawTargetBands();
    this.zoneDirty = true;
    this.readyRing = this.add
      .circle(LAYOUT.player.pivot.x, LAYOUT.player.pivot.y, 26)
      .setStrokeStyle(2, 0xffffff, 0.85)
      .setDepth(DEPTH.effects)
      .setVisible(false);
    this.tweens.add({
      targets: this.readyRing,
      scale: 1.35,
      alpha: 0.2,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.powerText = this.add
      .text(0, 0, '', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    if (this.renderer.type === Phaser.WEBGL) {
      this.cameras.main.postFX.addVignette(0.5, 0.5, 0.95, 0.16);
    }

    this.bindInput();

    const mode: IntroMode = data.intro ?? (briefingSeen ? 'quick' : 'full');
    this.scene.launch(SIEGE_HUD_KEY);
    this.hud = this.scene.get(SIEGE_HUD_KEY) as SiegeHud;
    this.hud.events.once(Phaser.Scenes.Events.CREATE, () => {
      this.hud.setMax('player', SIEGE.playerHp);
      this.hud.setMax('enemy', SIEGE.enemyHp);
      void this.runIntro(mode);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.flow += 1;
      this.scene.stop(SIEGE_HUD_KEY);
    });
  }

  private createTerrain(): void {
    this.terrain = new Terrain(GAME.WIDTH, GAME.HEIGHT, ridgeProfile(), {
      bedrockY: SIEGE.bedrockY,
      protectedZones: SIEGE.protectedZones,
    });
    if (this.textures.exists(L2_TEX.terrain)) this.textures.remove(L2_TEX.terrain);
    const tex = this.textures.createCanvas(L2_TEX.terrain, GAME.WIDTH, GAME.HEIGHT);
    if (!tex) throw new Error('Could not create terrain canvas');
    this.terrainTex = tex;
    this.redrawTerrain();
    this.add.image(0, 0, L2_TEX.terrain).setOrigin(0).setDepth(DEPTH.tiles);
  }

  private redrawTerrain(): void {
    drawTerrain(this.terrainTex.getContext(), this.terrain, this.scorches);
    this.terrainTex.refresh();
  }

  private createSide(side: Side): SideView {
    const def = LAYOUT[side];
    const isPlayer = side === 'player';
    const base = this.add
      .image(def.baseX, def.baseY, isPlayer ? L2_TEX.playerBase : L2_TEX.enemyBase)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.enemies);
    const barrel = this.add
      .image(def.pivot.x, def.pivot.y, isPlayer ? L2_TEX.playerBarrel : L2_TEX.enemyBarrel)
      .setOrigin(BARREL_ORIGIN_X, 0.5)
      .setRotation(def.restAngle)
      .setDepth(DEPTH.enemies - 1);
    const flag = this.add
      .sprite(def.flag.x, def.flag.y, isPlayer ? L2_TEX.flagBd : L2_TEX.flagCobra, 0)
      .setOrigin(isPlayer ? 0 : 1, 0)
      .setDepth(DEPTH.enemies + 1)
      .play({ key: FLAG_ANIM[side], startFrame: isPlayer ? 0 : 3 });
    const fx = new BaseDamageFx(
      this,
      def.box.x + def.box.width / 2,
      def.box.y + 8,
      def.box.width - 20,
    );
    return { base, barrel, flag, fx };
  }

  private soldier(
    sheet: string,
    x: number,
    y: number,
    opts: { flip?: boolean; tint?: number; anim?: SoldierAnim; depth?: number } = {},
  ): Phaser.GameObjects.Sprite {
    const sprite = this.add
      .sprite(x, y, sheet, frameOf('idle'))
      .setOrigin(0.5, 1)
      .setFlipX(opts.flip ?? false)
      .setDepth(opts.depth ?? DEPTH.player);
    if (opts.tint !== undefined) sprite.setTint(opts.tint);
    sprite.play({
      key: animKey(sheet as typeof SHEETS.heroUnarmed, opts.anim ?? 'idle'),
      startFrame: Phaser.Math.Between(0, 3),
    });
    return sprite;
  }

  private createCast(): void {
    this.hero = this.soldier(SHEETS.heroUnarmed, CAST_SPOTS.hero.x, CAST_SPOTS.hero.y);
    this.ally = this.soldier(SHEETS.heroUnarmed, CAST_SPOTS.ally.x, CAST_SPOTS.ally.y, {
      tint: TINT.ally,
      depth: DEPTH.player - 1,
    });

    // Jehad, slumped in a cage behind the outpost.
    this.captive = this.soldier(SHEETS.heroUnarmed, CAST_SPOTS.captive.x, CAST_SPOTS.captive.y, {
      flip: true,
      tint: TINT.captive,
      depth: DEPTH.enemies - 2,
    });
    this.captive.anims.timeScale = 0.5;
    wearGear(this.ally, 0);
    wearGear(this.captive, 1);
    this.cage = this.add
      .image(CAST_SPOTS.captive.x, CAST_SPOTS.captive.y + 3, L2_TEX.cage)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.enemies + 2);
    // Now and then he rattles the bars.
    this.time.addEvent({
      delay: 5200,
      loop: true,
      callback: () => {
        if (!this.cage.active) return;
        this.tweens.add({ targets: this.cage, x: '+=1.5', duration: 50, yoyo: true, repeat: 3 });
        this.playOnce(this.captive, SHEETS.heroUnarmed, 'hurt');
      },
    });

    // Kalnaag Bahini troopers. They fall one by one as the outpost breaks.
    const [lookoutAt, guardAt, gunnerAt] = SIEGE.trooperDeathsAt;
    const spots: Array<[Vec, number, number]> = [
      [CAST_SPOTS.lookout, lookoutAt, LAYOUT.enemy.baseY - 4],
      [CAST_SPOTS.guard, guardAt, CAST_SPOTS.guard.y],
      [CAST_SPOTS.gunner, gunnerAt, LAYOUT.enemy.baseY - 4],
    ];
    for (const [spot, diesAt, groundY] of spots) {
      const sprite = this.soldier(SHEETS.enemy, spot.x, spot.y, {
        flip: true,
        depth: DEPTH.enemies + 1,
      });
      this.troopers.push({ sprite, alive: true, diesAt, groundY });
    }
    // The lookout scans both ways; the guard paces by the cage.
    const [lookout, guard] = this.troopers;
    this.time.addEvent({
      delay: 2600,
      loop: true,
      callback: () => {
        if (lookout.alive && this.phase !== 'ending') lookout.sprite.toggleFlipX();
      },
    });
    this.time.addEvent({
      delay: 4300,
      loop: true,
      callback: () => this.pace(guard),
    });
  }

  private pace(t: Trooper): void {
    if (!t.alive || this.phase === 'ending') return;
    const home = CAST_SPOTS.guard.x;
    const target = t.sprite.x > home ? home : home + 14;
    t.sprite.setFlipX(target < t.sprite.x).play(animKey(SHEETS.enemy, 'run'));
    t.sprite.anims.timeScale = 0.55;
    this.tweens.add({
      targets: t.sprite,
      x: target,
      duration: 700,
      onComplete: () => {
        if (!t.alive) return;
        t.sprite.anims.timeScale = 1;
        t.sprite.setFlipX(true).play(animKey(SHEETS.enemy, 'idle'));
      },
    });
  }

  /** Play a one-shot animation, then fall back to idle. */
  private playOnce(sprite: Phaser.GameObjects.Sprite, sheet: string, anim: SoldierAnim): void {
    const key = animKey(sheet as typeof SHEETS.heroUnarmed, anim);
    sprite.play(key);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE_KEY + key, () => {
      if (sprite.active) sprite.play(animKey(sheet as typeof SHEETS.heroUnarmed, 'idle'));
    });
  }

  /* ======================================================== async helpers */

  /** Resolve after `ms`, unless the flow was cancelled meanwhile. */
  private wait(ms: number): Promise<void> {
    return this.step(new Promise((resolve) => this.time.delayedCall(ms, resolve)));
  }

  /** Wrap a promise so it never resolves if the flow was cancelled. */
  private step<T>(promise: Promise<T>): Promise<T> {
    const id = this.flow;
    return new Promise((resolve) => {
      void promise.then((value) => {
        if (this.flow === id) resolve(value);
      });
    });
  }

  private tweenTo(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return this.step(
      new Promise((resolve) => this.tweens.add({ ...config, onComplete: () => resolve() })),
    );
  }

  private async say(lines: readonly Line[]): Promise<void> {
    for (const line of lines) await this.step(this.hud.dialogue.say(SPEAKERS[line.who], line.text));
    this.hud.dialogue.hide();
  }

  /* ================================================================ intro */

  private async runIntro(mode: IntroMode): Promise<void> {
    const cam = this.cameras.main;
    if (mode === 'none') {
      this.startBattle(false);
      return;
    }
    if (mode === 'quick') {
      await this.hud.letterbox(true, 0);
      await this.wait(250);
      void this.hud.letterbox(false, 400);
      await this.step(this.hud.stamp(LEVEL2.title, LEVEL2.subtitle, '#ffffff'));
      this.startBattle(true);
      return;
    }

    briefingSeen = true;
    this.hero.setPosition(CAST_SPOTS.heroEntryX, CAST_SPOTS.ally.y);
    void this.hud.letterbox(true, 0);
    cam.setZoom(1.9).centerOn(CAST_SPOTS.gunner.x - 10, CAST_SPOTS.gunner.y - 20);
    cam.fadeIn(900, 0, 0, 0);
    this.hud.caption(LEVEL2.caption);
    await this.wait(1700);

    // Fly back over the ridge to our battery.
    cam.pan(GAME.WIDTH / 2, GAME.HEIGHT / 2, 2000, 'Sine.easeInOut');
    cam.zoomTo(1, 2000, 'Sine.easeInOut');
    await this.wait(1500);

    // Lihan sprints in and vaults onto the bunker.
    this.hero.play(animKey(SHEETS.heroUnarmed, 'run'));
    await this.tweenTo({ targets: this.hero, x: 34, duration: 520, ease: 'Linear' });
    this.hero.play(animKey(SHEETS.heroUnarmed, 'jump'));
    const from = { x: this.hero.x, y: this.hero.y };
    const arc = { t: 0 };
    await this.tweenTo({
      targets: arc,
      t: 1,
      duration: 480,
      onUpdate: () => {
        this.hero.x = Phaser.Math.Linear(from.x, CAST_SPOTS.hero.x, arc.t);
        this.hero.y =
          Phaser.Math.Linear(from.y, CAST_SPOTS.hero.y, arc.t) - Math.sin(Math.PI * arc.t) * 46;
      },
    });
    this.dust(this.hero.x, this.hero.y);
    this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
    await this.wait(300);

    await this.say(LEVEL2.briefing);
    void this.hud.letterbox(false);
    await this.step(this.hud.stamp(LEVEL2.title, LEVEL2.subtitle, '#ffffff'));
    this.startBattle(true);
  }

  /** ESC during the intro jumps straight to the fight. */
  private skipIntro(): void {
    if (this.phase !== 'intro') return;
    this.flow += 1;
    const cam = this.cameras.main;
    cam.panEffect.reset();
    cam.zoomEffect.reset();
    cam.setZoom(1).centerOn(GAME.WIDTH / 2, GAME.HEIGHT / 2);
    cam.resetFX();
    this.tweens.killTweensOf(this.hero);
    this.hero.setPosition(CAST_SPOTS.hero.x, CAST_SPOTS.hero.y).play(animKey(SHEETS.heroUnarmed, 'idle'));
    this.hud.dialogue.hide();
    void this.hud.letterbox(false, 200);
    this.startBattle(true);
  }

  private startBattle(announce: boolean): void {
    if (this.phase !== 'intro') return;
    this.phase = 'battle';
    this.enemyNextShotAt = this.time.now + SIEGE.enemyFirstShotMs;
    this.readyRing.setVisible(true);
    this.hud.showPanels();
    if (announce) this.hud.callout('OPEN FIRE!');
    this.hud.hint('Drag back from your cannon to aim  ·  release to fire');
  }

  /* ================================================================ input */

  private bindInput(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.beginAim(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.updateAim(p));
    this.input.on('pointerup', () => this.releaseAim());
    this.input.on('pointerupoutside', () => this.releaseAim());

    this.input.keyboard?.on('keydown-ESC', () =>
      this.phase === 'intro' ? this.skipIntro() : this.pause(),
    );
    this.input.keyboard?.on('keydown-P', () => this.pause());
    this.input.keyboard?.on('keydown-M', () => sfx.toggleMute());
    this.input.keyboard?.on('keydown-R', () => {
      if (this.phase === 'battle')
        this.scene.restart({ levelId: this.levelDef.id, intro: 'quick' });
    });
  }

  private playerCanFire(): boolean {
    return (
      this.phase === 'battle' &&
      this.time.now >= this.playerReadyAt &&
      !this.shells.some((shell) => shell.owner === 'player')
    );
  }

  private beginAim(pointer: Phaser.Input.Pointer): void {
    if (!this.playerCanFire()) return;
    const pivot = LAYOUT.player.pivot;
    if (
      Phaser.Math.Distance.Between(pointer.worldX, pointer.worldY, pivot.x, pivot.y) >
      SIEGE.grabRadius
    )
      return;
    this.readyRing.setVisible(false);
    // Lihan braces beside the gun.
    this.hero.stop().setFrame(frameOf('crouchShoot'));
    this.aim = { drag: { x: 0, y: 0 }, vx: 0, vy: 0, power: 0, path: [], kind: 'miss' };
    if (this.zoneDirty) this.buildAimZone();
    this.tweens.killTweensOf([this.zoneGfx, this.targetGfx]);
    this.tweens.add({ targets: [this.zoneGfx, this.targetGfx], alpha: 1, duration: 200 });
    this.updateAim(pointer);
  }

  /** Fly a player shell with this launch and report where and how it lands. */
  private predictPlayerShot(vx: number, vy: number): { path: Vec[]; kind: HitKind } {
    const pivot = LAYOUT.player.pivot;
    const path = simulate(
      { x: pivot.x, y: pivot.y, vx, vy },
      {
        gravity: SIEGE.gravity,
        dt: SIEGE.stepSec,
        hits: (x, y) =>
          this.outOfPlay(x, y) ||
          this.terrain.isSolid(x, y) ||
          pointInBox({ x, y }, LAYOUT.enemy.box),
      },
    );
    const end = path[path.length - 1];
    if (this.outOfPlay(end.x, end.y)) return { path, kind: 'miss' };
    return { path, kind: hitDamage(end, LAYOUT.enemy.box, SIEGE.playerHit).kind };
  }

  /**
   * Test-fire every angle/power combination and paint the ones that hit the
   * bunker, on the pull side of the cannon: drag the handle into the green
   * and the shot lands. Bright green = centre hit, soft green = edge hit.
   * Rebuilt only when craters change the terrain.
   */
  private buildAimZone(): void {
    const g = this.zoneGfx;
    g.clear();
    const pivot = LAYOUT.player.pivot;
    const handle = (deg: number, power: number) => {
      const r = (deg * Math.PI) / 180;
      const len = power * SIEGE.maxDrag;
      return new Phaser.Math.Vector2(pivot.x - Math.cos(r) * len, pivot.y + Math.sin(r) * len);
    };
    const { minDeg, maxDeg, dA, dP } = ZONE;
    const cols = Math.round((maxDeg - minDeg) / dA) + 1;
    const rows = Math.round((1 - SIEGE.minPower) / dP) + 1;
    this.zoneGrid = new Uint8Array(cols * rows);
    this.zoneRows = { min: -1, max: -1 };
    for (let c = 0; c < cols; c++) {
      const deg = minDeg + c * dA;
      const rad = (deg * Math.PI) / 180;
      for (let r = 0; r < rows; r++) {
        const power = SIEGE.minPower + r * dP;
        const speed = power * SIEGE.maxLaunchSpeed;
        const { kind } = this.predictPlayerShot(Math.cos(rad) * speed, -Math.sin(rad) * speed);
        if (kind !== 'center' && kind !== 'hit') continue;
        this.zoneGrid[r * cols + c] = kind === 'center' ? 2 : 1;
        if (this.zoneRows.min < 0 || r < this.zoneRows.min) this.zoneRows.min = r;
        this.zoneRows.max = Math.max(this.zoneRows.max, r);
        g.fillStyle(kind === 'center' ? 0x5dff7a : 0x2fbf5a, kind === 'center' ? 0.6 : 0.3);
        const a0 = deg - dA / 2 - 0.1;
        const a1 = deg + dA / 2 + 0.1;
        const p0 = Math.max(0, power - dP / 2 - 0.002);
        const p1 = Math.min(1, power + dP / 2 + 0.002);
        g.fillPoints([handle(a0, p0), handle(a1, p0), handle(a1, p1), handle(a0, p1)], true);
      }
    }
    this.zoneDirty = false;
  }

  /**
   * The green angle: for the power you are pulling right now, an arc in front
   * of the barrel covering every angle that hits. Swing the barrel into it.
   */
  private drawGreenAngle(g: Phaser.GameObjects.Graphics, power: number, time: number): void {
    const { minDeg, maxDeg, dA, dP } = ZONE;
    const cols = Math.round((maxDeg - minDeg) / dA) + 1;
    const rows = this.zoneGrid.length / cols;
    const row = Math.round((power - SIEGE.minPower) / dP);
    if (row < 0 || row >= rows) return;
    const pivot = LAYOUT.player.pivot;
    const r0 = 36;
    const r1 = 92 + Math.sin(time / 120) * 3;
    const at = (deg: number, r: number) => {
      const rad = (deg * Math.PI) / 180;
      return new Phaser.Math.Vector2(pivot.x + Math.cos(rad) * r, pivot.y - Math.sin(rad) * r);
    };
    for (let c = 0; c < cols; c++) {
      const kind = this.zoneGrid[row * cols + c];
      if (!kind) continue;
      const deg = minDeg + c * dA;
      g.fillStyle(kind === 2 ? 0x5dff7a : 0x2fbf5a, kind === 2 ? 0.75 : 0.4);
      const a0 = deg - dA / 2 - 0.15;
      const a1 = deg + dA / 2 + 0.15;
      g.fillPoints([at(a0, r0), at(a1, r0), at(a1, r1), at(a0, r1)], true);
      // Outline the band's edges so even a narrow window stands out.
      const prev = c > 0 ? this.zoneGrid[row * cols + c - 1] : 0;
      const next = c < cols - 1 ? this.zoneGrid[row * cols + c + 1] : 0;
      g.lineStyle(2, 0xb8ffc8, 0.9);
      if (!prev) g.lineBetween(at(a0, r0).x, at(a0, r0).y, at(a0, r1).x, at(a0, r1).y);
      if (!next) g.lineBetween(at(a1, r0).x, at(a1, r0).y, at(a1, r1).x, at(a1, r1).y);
    }
  }

  /** Coaching when the shot will miss: too weak, too strong, or wrong angle. */
  private aimAdvice(power: number): string {
    const row = Math.round((power - SIEGE.minPower) / ZONE.dP);
    if (this.zoneRows.min < 0) return '';
    if (row < this.zoneRows.min) return '   ▲ more power';
    if (row > this.zoneRows.max) return '   ▼ less power';
    return '   ◆ match the green angle';
  }

  /** Green bands over the bunker: brighter in the middle, where hits hurt most. */
  private drawTargetBands(): void {
    const g = this.targetGfx;
    const box = LAYOUT.enemy.box;
    const half = box.width / 2;
    const band = half * SIEGE.playerHit.centerBand;
    const cx = box.x + half;
    g.fillStyle(0x2fbf5a, 0.18).fillRect(box.x, box.y, box.width, box.height);
    g.fillStyle(0x5dff7a, 0.32).fillRect(cx - band, box.y, band * 2, box.height);
    g.lineStyle(2, 0x7dff9a, 0.9);
    const c = 10;
    for (const [x, y, sx, sy] of [
      [box.x, box.y, 1, 1],
      [box.x + box.width, box.y, -1, 1],
      [box.x, box.y + box.height, 1, -1],
      [box.x + box.width, box.y + box.height, -1, -1],
    ]) {
      g.lineBetween(x, y, x + c * sx, y);
      g.lineBetween(x, y, x, y + c * sy);
    }
  }

  private hideAimZone(): void {
    this.tweens.killTweensOf([this.zoneGfx, this.targetGfx]);
    this.tweens.add({ targets: [this.zoneGfx, this.targetGfx], alpha: 0, duration: 200 });
  }

  private updateAim(pointer: Phaser.Input.Pointer): void {
    if (!this.aim) return;
    const pivot = LAYOUT.player.pivot;
    const drag = { x: pointer.worldX - pivot.x, y: pointer.worldY - pivot.y };
    const launch = launchFromDrag(drag, SIEGE.maxDrag, SIEGE.maxLaunchSpeed);
    const shot =
      launch.power >= SIEGE.minPower
        ? this.predictPlayerShot(launch.vx, launch.vy)
        : { path: [], kind: 'miss' as HitKind };
    const wasOn = this.aim.kind === 'center' || this.aim.kind === 'hit';
    const isOn = shot.kind === 'center' || shot.kind === 'hit';
    if (isOn && (!wasOn || shot.kind !== this.aim.kind))
      sfx.blip(shot.kind === 'center' ? 990 : 780);
    this.aim = { drag, ...launch, ...shot };
  }

  private releaseAim(): void {
    const aim = this.aim;
    if (!aim) return;
    this.aim = null;
    this.aimGfx.clear();
    this.powerText.setVisible(false);
    this.hideAimZone();

    if (aim.power < SIEGE.minPower || !this.playerCanFire()) {
      this.views.player.barrel.setRotation(LAYOUT.player.restAngle);
      this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
      this.readyRing.setVisible(this.phase === 'battle');
      return;
    }
    this.fire('player', aim.vx, aim.vy);
    if (this.stats.shots === 1) this.hud.hint(null);
  }

  /** Band, power ring and the marching white arc. Redrawn every frame. */
  private drawAim(time: number): void {
    const g = this.aimGfx;
    g.clear();
    const aim = this.aim;
    if (!aim) return;
    const pivot = LAYOUT.player.pivot;
    const len = Math.hypot(aim.drag.x, aim.drag.y);
    if (len < 1) return;

    const pull = Math.min(len, SIEGE.maxDrag);
    const hx = pivot.x + (aim.drag.x / len) * pull;
    const hy = pivot.y + (aim.drag.y / len) * pull;
    const weak = aim.power < SIEGE.minPower;
    const onTarget = aim.kind === 'center' || aim.kind === 'hit';
    const GREEN = 0x5dff7a;

    // Power ring: fills clockwise, amber → red; solid green when on target.
    const color = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xffd166),
      Phaser.Display.Color.ValueToColor(0xff5a4a),
      100,
      Math.round(aim.power * 100),
    );
    const ringColor = onTarget ? GREEN : Phaser.Display.Color.GetColor(color.r, color.g, color.b);
    g.lineStyle(6, 0x0b1118, 0.6).strokeCircle(pivot.x, pivot.y, 30);
    g.lineStyle(4, ringColor, 0.95);
    g.beginPath();
    g.arc(pivot.x, pivot.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * aim.power);
    g.strokePath();

    // Elastic band with a slight sag, and the grab handle.
    const sag = 6 * (1 - aim.power);
    const curve = new Phaser.Curves.QuadraticBezier(
      new Phaser.Math.Vector2(pivot.x, pivot.y),
      new Phaser.Math.Vector2((pivot.x + hx) / 2, (pivot.y + hy) / 2 + sag),
      new Phaser.Math.Vector2(hx, hy),
    );
    g.lineStyle(4, 0x1b1208, 0.85);
    curve.draw(g, 16);
    g.lineStyle(1.5, 0xc4a66e, 0.9);
    curve.draw(g, 16);
    if (onTarget) {
      const pulse = 12 + Math.sin(time / 90) * 3;
      g.fillStyle(GREEN, 0.25).fillCircle(hx, hy, pulse);
    }
    g.fillStyle(onTarget ? GREEN : 0xffffff, 1).fillCircle(hx, hy, 6);
    g.lineStyle(2, ringColor, 1).strokeCircle(hx, hy, 9);

    const angle = Math.atan2(aim.vy, aim.vx);
    const barrel = this.views.player.barrel;
    barrel.setRotation(angle + (aim.power > 0.88 ? Phaser.Math.FloatBetween(-0.015, 0.015) : 0));

    if (!weak) this.drawGreenAngle(g, aim.power, time);

    const verdict =
      aim.kind === 'center'
        ? '   ✓ CENTER'
        : aim.kind === 'hit'
          ? '   ✓ ON TARGET'
          : weak
            ? ''
            : this.aimAdvice(aim.power);
    this.powerText
      .setText(
        `${Math.round(aim.power * 100)}%   ${Math.round(-Phaser.Math.RadToDeg(angle))}°${verdict}`,
      )
      .setColor(weak ? '#ff9a9a' : onTarget ? '#7dff9a' : '#ffffff')
      .setVisible(true);
    const halfW = this.powerText.width / 2 + 6;
    this.powerText.setPosition(
      Phaser.Math.Clamp(hx, halfW, GAME.WIDTH - halfW),
      Phaser.Math.Clamp(hy + 22, 12, GAME.HEIGHT - 12),
    );
    if (weak || aim.path.length === 0) return;

    // Dots march along the first part of the predicted flight.
    const shown = Math.max(2, Math.floor(aim.path.length * SIEGE.previewFraction));
    const spacing = 7;
    const offset = Math.floor((time / 28) % spacing);
    for (let i = offset; i < shown; i += spacing) {
      const p = aim.path[i];
      if (Math.hypot(p.x - pivot.x, p.y - pivot.y) < BARREL_LENGTH) continue;
      const fade = 1 - i / shown;
      g.fillStyle(onTarget ? GREEN : 0xffffff, 0.25 + 0.7 * fade);
      g.fillCircle(p.x, p.y, 1.4 + 2 * fade);
    }

    // On target: mark the exact landing spot on the bunker.
    if (onTarget) {
      const end = aim.path[aim.path.length - 1];
      const r = 7 + Math.sin(time / 90) * 1.5;
      g.lineStyle(2, GREEN, 1).strokeCircle(end.x, end.y, r);
      g.lineBetween(end.x - r - 4, end.y, end.x - r + 2, end.y);
      g.lineBetween(end.x + r - 2, end.y, end.x + r + 4, end.y);
      g.lineBetween(end.x, end.y - r - 4, end.x, end.y - r + 2);
    }
  }

  /* =============================================================== shells */

  private fire(owner: Side, vx: number, vy: number): void {
    const def = LAYOUT[owner];
    const view = this.views[owner];
    const angle = Math.atan2(vy, vx);
    view.barrel.setRotation(angle);

    const isPlayer = owner === 'player';
    const sprite = this.add
      .image(def.pivot.x, def.pivot.y, isPlayer ? L2_TEX.playerShell : L2_TEX.enemyShell)
      .setDepth(DEPTH.enemies - 2);
    const glow = this.add
      .image(def.pivot.x, def.pivot.y, L2_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(isPlayer ? 0xffc46a : 0xff4a4a)
      .setScale(0.55)
      .setAlpha(0.8)
      .setDepth(DEPTH.enemies - 3);
    const trail = this.add.particles(0, 0, L2_TEX.puff, {
      follow: sprite,
      frequency: 22,
      lifespan: 700,
      speed: { min: 0, max: 12 },
      scale: { start: 0.35, end: 1.2 },
      alpha: { start: 0.5, end: 0 },
      tint: isPlayer ? 0xdedad2 : 0xc89a9a,
    });
    const sparks = this.add.particles(0, 0, L2_TEX.glow, {
      follow: sprite,
      frequency: 30,
      lifespan: 320,
      speed: { min: 10, max: 40 },
      scale: { start: 0.07, end: 0 },
      tint: isPlayer ? 0xffd27a : 0xff7a5a,
      blendMode: Phaser.BlendModes.ADD,
    });
    trail.setDepth(DEPTH.enemies - 4);
    sparks.setDepth(DEPTH.enemies - 3);

    const shell: Shell = {
      state: { x: def.pivot.x, y: def.pivot.y, vx, vy },
      owner,
      sprite,
      glow,
      trail,
      sparks,
      clearedOwnBase: false,
      threat: false,
    };
    this.shells.push(shell);

    const muzzleX = def.pivot.x + Math.cos(angle) * BARREL_LENGTH;
    const muzzleY = def.pivot.y + Math.sin(angle) * BARREL_LENGTH;
    muzzleBlast(this, muzzleX, muzzleY, angle);
    this.tweens.add({
      targets: view.barrel,
      x: def.pivot.x - Math.cos(angle) * 7,
      y: def.pivot.y - Math.sin(angle) * 7,
      duration: 60,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
    this.tweens.add({ targets: view.base, scaleY: 0.96, duration: 60, yoyo: true });
    this.cameras.main.shake(90, 0.003);
    sfx.shot();

    if (isPlayer) {
      this.stats.shots += 1;
      this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
      this.tweens.add({ targets: this.hero, x: CAST_SPOTS.hero.x - 4, duration: 70, yoyo: true });
    } else {
      this.markIncoming(shell);
    }
  }

  /** Predict where an enemy shell lands; mark it and make the squad duck. */
  private markIncoming(shell: Shell): void {
    const path = simulate(
      { ...shell.state },
      {
        gravity: SIEGE.gravity,
        dt: SIEGE.stepSec,
        hits: (x, y) =>
          this.outOfPlay(x, y) ||
          this.terrain.isSolid(x, y) ||
          pointInBox({ x, y }, LAYOUT.player.box),
      },
    );
    const end = path[path.length - 1];
    const box = LAYOUT.player.box;
    shell.threat = Math.abs(end.x - (box.x + box.width / 2)) < box.width / 2 + SIEGE.splashRadius;

    const ground = Math.min(end.y, this.terrain.surfaceAt(end.x));
    // Target marker lying on the ground, with a red glow under it.
    const reticle = this.add
      .image(end.x, ground - 2, L2_TEX.reticle)
      .setScale(2.2, 0.8)
      .setAlpha(0)
      .setDepth(DEPTH.effects);
    const glow = this.add
      .image(end.x, ground - 2, L2_TEX.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff2a2a)
      .setScale(1.6, 0.5)
      .setAlpha(0.7)
      .setDepth(DEPTH.effects - 1);
    reticle.once(Phaser.GameObjects.Events.DESTROY, () => glow.destroy());
    this.tweens.add({
      targets: reticle,
      alpha: 1,
      scaleX: 1.15,
      scaleY: 0.42,
      duration: 450,
      ease: 'Back.easeOut',
    });
    this.tweens.add({
      targets: [reticle, glow],
      alpha: 0.45,
      duration: 200,
      yoyo: true,
      repeat: -1,
      delay: 450,
    });
    shell.reticle = reticle;

    sfx.whistle(Math.min(3, (path.length * SIEGE.stepSec) / 1));
    if (shell.threat) {
      this.hud.incoming(true);
      for (const s of [this.hero, this.ally]) s.stop().setFrame(frameOf('crouchShoot'));
    }
  }

  private outOfPlay(x: number, y: number): boolean {
    return x < -60 || x > GAME.WIDTH + 60 || y > GAME.HEIGHT + 40;
  }

  private stepShells(dt: number): void {
    for (const shell of [...this.shells]) {
      const s = shell.state;
      stepShell(s, SIEGE.gravity, dt);

      const own = LAYOUT[shell.owner].box;
      if (!shell.clearedOwnBase && !pointInBox(s, own)) shell.clearedOwnBase = true;

      if (this.outOfPlay(s.x, s.y)) {
        this.removeShell(shell);
        continue;
      }
      const hitEnemy =
        pointInBox(s, LAYOUT.enemy.box) && (shell.owner !== 'enemy' || shell.clearedOwnBase);
      const hitPlayer =
        pointInBox(s, LAYOUT.player.box) && (shell.owner !== 'player' || shell.clearedOwnBase);
      if (hitEnemy || hitPlayer || this.terrain.isSolid(s.x, s.y)) {
        this.explode(shell, s.x, s.y);
        continue;
      }
      this.maybeKillcam(shell);
    }
  }

  /** Final shot heading for the outpost: slow time and lean in. */
  private maybeKillcam(shell: Shell): void {
    if (this.killcam || shell.owner !== 'player' || this.hp.enemy > SIEGE.playerHit.center) return;
    const box = LAYOUT.enemy.box;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    if (shell.state.vy <= 0 || Math.hypot(shell.state.x - cx, shell.state.y - cy) > 190) return;
    this.killcam = true;
    this.shellTimeScale = SIEGE.killcamTimeScale;
    const cam = this.cameras.main;
    cam.zoomTo(SIEGE.killcamZoom, 380, 'Sine.easeOut');
    cam.pan(cx - 30, cy - 40, 380, 'Sine.easeOut');
  }

  private endKillcam(): void {
    if (!this.killcam) return;
    this.killcam = false;
    this.shellTimeScale = 1;
    if (this.phase !== 'battle') return;
    this.cameras.main.zoomTo(1, 450, 'Sine.easeInOut');
    this.cameras.main.pan(GAME.WIDTH / 2, GAME.HEIGHT / 2, 450, 'Sine.easeInOut');
  }

  private removeShell(shell: Shell): void {
    this.shells = this.shells.filter((other) => other !== shell);
    shell.sprite.destroy();
    shell.glow.destroy();
    shell.trail.stop();
    shell.sparks.stop();
    this.time.delayedCall(800, () => {
      shell.trail.destroy();
      shell.sparks.destroy();
    });
    if (shell.reticle) {
      const r = shell.reticle;
      this.tweens.killTweensOf(r);
      this.tweens.add({
        targets: r,
        alpha: 0,
        scaleX: 1.6,
        duration: 200,
        onComplete: () => r.destroy(),
      });
    }
    if (shell.owner === 'player') {
      this.endKillcam();
      this.onPlayerShellDone();
    } else if (shell.threat) {
      this.hud.incoming(false);
      if (this.phase === 'battle') {
        for (const s of [this.hero, this.ally]) s.play(animKey(SHEETS.heroUnarmed, 'idle'));
      }
    }
  }

  private onPlayerShellDone(): void {
    this.playerReadyAt = this.time.now + SIEGE.playerReloadMs;
    this.time.delayedCall(SIEGE.playerReloadMs, () => {
      if (this.phase === 'battle' && !this.aim) {
        this.tweens.add({
          targets: this.views.player.barrel,
          rotation: LAYOUT.player.restAngle,
          duration: 300,
          ease: 'Sine.easeInOut',
        });
        this.readyRing.setVisible(true);
      }
    });
  }

  private explode(shell: Shell, x: number, y: number): void {
    this.removeShell(shell);

    let direct = false;
    for (const side of ['player', 'enemy'] as Side[]) {
      const box = LAYOUT[side].box;
      let damage: number;
      let kind: HitKind;
      if (shell.owner === 'player' && side === 'enemy') {
        // Accuracy pays: centre hits hurt most (see SIEGE.playerHit).
        ({ damage, kind } = hitDamage({ x, y }, box, SIEGE.playerHit));
      } else {
        const max = shell.owner === side ? SIEGE.playerHit.graze : SIEGE.enemyDamage;
        damage = blastDamage({ x, y }, box, max, SIEGE.splashRadius);
        kind = pointInBox({ x, y }, box) ? 'hit' : 'graze';
      }
      if (damage <= 0) continue;
      if (kind === 'center' || kind === 'hit') direct = true;
      this.damage(side, damage, shell.owner, x, kind);
    }

    if (this.terrain.carve(x, y, SIEGE.craterRadius)) {
      this.scorches.push({ x, y: this.terrain.surfaceAt(x), r: SIEGE.craterRadius });
      this.redrawTerrain();
      this.zoneDirty = true;
    }
    const size = direct ? 1.45 : 1;
    explosion(this, x, y, size);
    sfx.explosion(direct ? 1.2 : 0.8);
    this.cameras.main.shake(direct ? 240 : 150, direct ? 0.011 : 0.006);
    if (direct) {
      this.hitStopUntil = this.time.now + SIEGE.hitStopMs;
      this.cameras.main.flash(90, 255, 220, 180);
    }
    this.checkEnd();
  }

  damage(side: Side, amount: number, from: Side, blastX = 0, kind: HitKind = 'hit'): void {
    if (this.phase !== 'battle' || this.hp[side] <= 0) return;
    this.hp[side] = Math.max(0, this.hp[side] - amount);
    const view = this.views[side];
    const max = side === 'player' ? SIEGE.playerHp : SIEGE.enemyHp;
    this.hud.setHp(side, this.hp[side]);
    view.fx.update(this.hp[side] / max);

    if (from === 'player' && side === 'enemy') {
      if (kind !== 'graze') this.stats.hits += 1;
      gameState.addScore(amount * 10);
    }

    // The bunker flashes white, then red, then settles darker as it breaks.
    view.base.setTintFill(0xffffff);
    this.time.delayedCall(60, () => view.base.setTint(0xff7070));
    this.time.delayedCall(200, () => this.settleTint(side));
    this.tweens.add({
      targets: [view.base, view.flag],
      x: `+=${side === 'enemy' ? 3 : -3}`,
      duration: 40,
      yoyo: true,
      repeat: 2,
    });

    if (side === 'enemy') {
      for (const t of this.troopers) {
        if (!t.alive) continue;
        if (this.hp.enemy <= t.diesAt) this.killTrooper(t, blastX);
        else this.playOnce(t.sprite, SHEETS.enemy, 'hurt');
      }
    } else {
      for (const s of [this.hero, this.ally]) this.playOnce(s, SHEETS.heroUnarmed, 'hurt');
    }

    // Damage label: a centre hit gets a big gold callout, a graze a small grey one.
    const box = LAYOUT[side].box;
    const big = kind === 'center';
    const text =
      kind === 'center'
        ? `CENTER HIT!  -${amount}`
        : kind === 'graze'
          ? `graze -${amount}`
          : `-${amount}`;
    const color =
      side !== 'enemy' ? '#ff8a8a' : big ? '#ffd23f' : kind === 'graze' ? '#d8d0c8' : '#ffe08a';
    const label = this.add
      .text(box.x + box.width / 2 + Phaser.Math.Between(-14, 14), box.y - 28, text, {
        fontFamily: GAME.FONT,
        fontSize: big ? '30px' : kind === 'graze' ? '18px' : '26px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setScale(big ? 2.4 : 1.8);
    this.tweens.add({ targets: label, scale: 1, duration: 240, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: label,
      y: label.y - 42,
      alpha: 0,
      delay: big ? 650 : 300,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private settleTint(side: Side): void {
    const max = side === 'player' ? SIEGE.playerHp : SIEGE.enemyHp;
    const f = this.hp[side] / max;
    const base = this.views[side].base;
    if (f > 0.66) base.clearTint();
    else if (f > 0.33) base.setTint(0xd8c8c0);
    else base.setTint(0xa89088);
  }

  /** Blast a trooper off his feet: thrown up and away, then lies still. */
  private killTrooper(t: Trooper, blastX: number, delay = 0): void {
    t.alive = false;
    const s = t.sprite;
    this.tweens.killTweensOf(s);
    const dir = s.x >= blastX ? 1 : -1;
    const fromX = s.x;
    const fromY = s.y;
    const toX = fromX + dir * Phaser.Math.Between(26, 46);
    const arc = { t: 0 };
    this.time.delayedCall(delay, () => {
      s.setFlipX(dir < 0).play(animKey(SHEETS.enemy, 'death'));
      this.tweens.add({
        targets: arc,
        t: 1,
        duration: 620,
        onUpdate: () => {
          s.x = Phaser.Math.Linear(fromX, toX, arc.t);
          s.y = Phaser.Math.Linear(fromY, t.groundY, arc.t) - Math.sin(Math.PI * arc.t) * 50;
        },
        onComplete: () => {
          s.stop().setFrame(lastFrameOf('death')).setTint(0x8a7a7a);
          this.dust(s.x, s.y);
        },
      });
    });
  }

  private dust(x: number, y: number): void {
    const puff = this.add.particles(x, y, L2_TEX.puff, {
      speedX: { min: -60, max: 60 },
      speedY: { min: -20, max: 0 },
      lifespan: 500,
      scale: { start: 0.25, end: 0.8 },
      alpha: { start: 0.5, end: 0 },
      tint: 0xb9a58a,
      emitting: false,
    });
    puff.setDepth(DEPTH.effects);
    puff.explode(6);
    this.time.delayedCall(700, () => puff.destroy());
  }

  /* ================================================================ enemy */

  private updateEnemy(): void {
    if (this.phase !== 'battle' || this.enemyTelegraphing) return;
    if (this.time.now < this.enemyNextShotAt) return;
    if (this.shells.some((shell) => shell.owner === 'enemy')) return;

    const def = LAYOUT.enemy;
    const box = LAYOUT.player.box;
    const shot = chooseEnemyShot(
      def.pivot,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
      {
        gravity: SIEGE.gravity,
        dt: SIEGE.stepSec,
        angles: SIEGE.enemyAngles,
        speedError: SIEGE.enemySpeedError,
        blocked: (x, y) => this.terrain.isSolid(x, y),
        random: Math.random,
      },
    );

    // Telegraph: barrel swings onto the shot, blinks red, muzzle glows.
    this.enemyTelegraphing = true;
    const barrel = this.views.enemy.barrel;
    const aimAngle = Math.atan2(shot.vy, shot.vx);
    this.tweens.add({
      targets: barrel,
      rotation: aimAngle,
      duration: SIEGE.enemyTelegraphMs * 0.6,
      ease: 'Sine.easeInOut',
    });
    const glow = this.add
      .image(
        def.pivot.x + Math.cos(aimAngle) * BARREL_LENGTH,
        def.pivot.y + Math.sin(aimAngle) * BARREL_LENGTH,
        L2_TEX.glow,
      )
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff3030)
      .setScale(0.2)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: glow,
      scale: 0.9,
      duration: SIEGE.enemyTelegraphMs,
      ease: 'Cubic.easeIn',
    });
    this.time.addEvent({
      delay: 110,
      repeat: Math.floor(SIEGE.enemyTelegraphMs / 110) - 1,
      callback: () => (barrel.isTinted ? barrel.clearTint() : barrel.setTint(0xff5050)),
    });
    const gunner = this.troopers[2];
    if (gunner.alive) gunner.sprite.stop().setFrame(frameOf('crouchShoot'));

    this.time.delayedCall(SIEGE.enemyTelegraphMs, () => {
      glow.destroy();
      barrel.clearTint();
      this.enemyTelegraphing = false;
      if (this.phase !== 'battle') return;
      if (gunner.alive) this.playOnce(gunner.sprite, SHEETS.enemy, 'crouchShoot');
      this.fire('enemy', shot.vx, shot.vy);
      this.enemyNextShotAt =
        this.time.now + Phaser.Math.Between(SIEGE.enemyFireMinMs, SIEGE.enemyFireMaxMs);
    });
  }

  /* ============================================================ game loop */

  override update(time: number, delta: number): void {
    if (!this.terrain) return;
    if (this.phase === 'battle') levelStats.tick(delta);

    if (time >= this.hitStopUntil) {
      this.accumulator += (Math.min(delta, 100) / 1000) * this.shellTimeScale;
      while (this.accumulator >= SIEGE.stepSec) {
        this.stepShells(SIEGE.stepSec);
        this.accumulator -= SIEGE.stepSec;
      }
    }

    for (const shell of this.shells) {
      const { x, y, vx, vy } = shell.state;
      shell.sprite.setPosition(x, y).setRotation(Math.atan2(vy, vx));
      shell.glow.setPosition(x, y).setScale(0.5 + Math.sin(time / 40) * 0.06);
    }
    this.drawAim(time);
    this.drawOffscreenMarkers();
    this.updateEnemy();
  }

  /** Arrows on the top edge for shells that flew above the screen. */
  private drawOffscreenMarkers(): void {
    const g = this.markerGfx;
    g.clear();
    for (const shell of this.shells) {
      if (shell.state.y >= 0) continue;
      const x = Phaser.Math.Clamp(shell.state.x, 10, GAME.WIDTH - 10);
      const h = Phaser.Math.Clamp(-shell.state.y / 30, 0, 8);
      g.fillStyle(shell.owner === 'player' ? 0xffffff : 0xff6060, 0.9);
      g.fillTriangle(x, 4, x - 6, 14 + h, x + 6, 14 + h);
    }
  }

  /* ================================================================== end */

  checkEnd(): void {
    if (this.phase !== 'battle') return;
    if (this.hp.enemy <= 0) void this.win();
    else if (this.hp.player <= 0) void this.lose();
  }

  private endBattle(): void {
    this.phase = 'ending';
    this.aim = null;
    this.hideAimZone();
    this.aimGfx.clear();
    this.powerText.setVisible(false);
    this.readyRing.setVisible(false);
    this.hud.hint(null);
    this.hud.incoming(false);
    this.hud.hidePanels();
  }

  /** Chain of blasts across a base, ending in a big one. */
  private async collapse(side: Side): Promise<void> {
    const box = LAYOUT[side].box;
    const view = this.views[side];
    for (let i = 0; i < 4; i++) {
      explosion(
        this,
        box.x + Phaser.Math.Between(8, box.width - 8),
        box.y + Phaser.Math.Between(0, box.height - 10),
        1.2,
      );
      sfx.explosion(0.7);
      this.cameras.main.shake(160, 0.008);
      await this.wait(210);
    }
    explosion(this, box.x + box.width / 2, box.y + 10, 2.4);
    sfx.explosion(2);
    this.cameras.main.flash(260, 255, 210, 160);
    this.cameras.main.shake(600, 0.018);
    view.fx.inferno();
    view.base.setTint(0x4a3c38);
    this.tweens.add({
      targets: view.barrel,
      rotation: view.barrel.rotation + (side === 'enemy' ? -1.1 : 1.1),
      y: view.barrel.y + 16,
      duration: 700,
      ease: 'Bounce.easeOut',
    });
    // The flag tears loose, flutters down and burns away.
    view.flag.stop();
    this.tweens.add({
      targets: view.flag,
      angle: side === 'enemy' ? 35 : -35,
      x: view.flag.x + (side === 'enemy' ? -18 : 18),
      y: view.flag.y + 44,
      alpha: 0,
      duration: 1400,
      ease: 'Sine.easeIn',
    });
  }

  private async win(): Promise<void> {
    this.endBattle();
    const box = LAYOUT.enemy.box;
    this.troopers.forEach((t, i) => {
      if (t.alive) this.killTrooper(t, box.x + box.width / 2 - 40, i * 150);
    });

    const bonus = Math.ceil(this.hp.player) * 5;
    gameState.addScore(bonus);
    save.recordBest(this.levelDef.id, { coins: 0, score: gameState.score });
    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);
    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: 0,
      score: gameState.score,
      lives: gameState.lives,
    });

    await this.collapse('enemy');
    this.endKillcam();
    this.shellTimeScale = 1;
    const cam = this.cameras.main;
    cam.zoomTo(1, 500, 'Sine.easeInOut');
    cam.pan(GAME.WIDTH / 2, GAME.HEIGHT / 2, 500, 'Sine.easeInOut');
    this.hero.play(animKey(SHEETS.heroUnarmed, 'jump'));
    this.ally.play(animKey(SHEETS.heroUnarmed, 'jump'));
    await this.wait(700);
    void this.hud.letterbox(true);
    await this.step(this.hud.stamp(LEVEL2.victory, `Now get ${CAPTIVE} out`, '#b7f0c8'));

    // Close in on the cage. The lock gives; Jehad is free.
    cam.pan(CAST_SPOTS.captive.x - 40, CAST_SPOTS.captive.y - 40, 1100, 'Sine.easeInOut');
    cam.zoomTo(1.9, 1100, 'Sine.easeInOut');
    await this.wait(1300);
    this.breakCage();
    sfx.freed();
    await this.wait(500);
    this.captive.anims.timeScale = 1;
    this.captive.setFlipX(true).play(animKey(SHEETS.heroUnarmed, 'run'));
    await this.tweenTo({ targets: this.captive, x: CAST_SPOTS.captiveFreeX, duration: 520 });
    this.captive.play(animKey(SHEETS.heroUnarmed, 'jump'));
    await this.wait(650);
    this.captive.play(animKey(SHEETS.heroUnarmed, 'idle'));
    this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
    this.ally.play(animKey(SHEETS.heroUnarmed, 'idle'));

    await this.say(LEVEL2.rescue);
    cam.zoomTo(1, 900, 'Sine.easeInOut');
    cam.pan(GAME.WIDTH / 2, GAME.HEIGHT / 2, 900, 'Sine.easeInOut');
    await this.wait(900);
    await this.step(
      this.hud.rewardCard(
        LEVEL2.reward.heading,
        LEVEL2.reward.weapon,
        LEVEL2.reward.intel,
        TINT.captive,
      ),
    );
    this.cameras.main.fadeOut(500, 0, 0, 0);
    await this.wait(520);
    this.finish('complete');
  }

  private breakCage(): void {
    const { x, y } = CAST_SPOTS.captive;
    const splinters = this.add.particles(x, y - 24, L2_TEX.debris, {
      frame: [0, 1, 2],
      speed: { min: 80, max: 260 },
      angle: { min: 200, max: 340 },
      gravityY: 800,
      lifespan: 1000,
      rotate: { start: 0, end: 720 },
      tint: [0x6e4d2f, 0x4a3320, 0x5d6168],
      emitting: false,
    });
    splinters.setDepth(DEPTH.effects);
    splinters.explode(22);
    this.time.delayedCall(1200, () => splinters.destroy());
    this.dust(x, y);
    sfx.shot();
    this.cameras.main.shake(160, 0.006);
    this.cage.destroy();
  }

  private async lose(): Promise<void> {
    this.endBattle();
    this.endKillcam();
    await this.collapse('player');
    for (const [i, s] of [this.hero, this.ally].entries()) {
      const fromX = s.x;
      const fromY = s.y;
      const arc = { t: 0 };
      s.play(animKey(SHEETS.heroUnarmed, 'death'));
      this.tweens.add({
        targets: arc,
        t: 1,
        duration: 650 + i * 100,
        onUpdate: () => {
          s.x = Phaser.Math.Linear(fromX, fromX - 30 - i * 20, arc.t);
          s.y =
            Phaser.Math.Linear(fromY, LAYOUT.player.baseY - 4, arc.t) -
            Math.sin(Math.PI * arc.t) * 50;
        },
        onComplete: () => s.stop().setFrame(lastFrameOf('death')),
      });
    }
    if (this.renderer.type === Phaser.WEBGL) {
      const grey = this.cameras.main.postFX.addColorMatrix();
      const amount = { v: 0 };
      this.tweens.add({
        targets: amount,
        v: 0.85,
        duration: 1200,
        onUpdate: () => grey.grayscale(amount.v),
      });
    }
    void this.hud.letterbox(true);
    await this.step(this.hud.stamp(LEVEL2.defeat, 'Regroup and try again', '#ffb4b4', true));
    await this.wait(1600);
    this.cameras.main.fadeOut(400, 0, 0, 0);
    await this.wait(420);
    this.finish('gameover');
  }

  private finish(outcome: RunResult['outcome']): void {
    const accuracy =
      this.stats.shots > 0 ? Math.round((this.stats.hits / this.stats.shots) * 100) : 0;
    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: 0,
      score: gameState.score,
      lives: gameState.lives,
      title: outcome === 'complete' ? LEVEL2.victory : 'MISSION FAILED',
      retryScene: SCENES.SIEGE,
      ...(outcome === 'complete' && { rank: this.rank() }),
      stats: [
        `Shells fired      ${this.stats.shots}`,
        `Hits on target    ${this.stats.hits}  (${accuracy}%)`,
        `Battery health    ${Math.ceil(this.hp.player)}`,
        `Score             ${gameState.score}`,
      ],
    };
    this.scene.start(SCENES.RESULT, result);
  }

  /** The siege's rank: battle time, shell accuracy and battery damage. */
  private rank(): ReturnType<typeof rankFor> {
    return rankFor(this.levelDef.id, {
      ...levelStats.snapshot(),
      attacks: this.stats.shots,
      hits: this.stats.hits,
      damageTaken: SIEGE.playerHp - Math.max(0, this.hp.player),
      deaths: 0,
    });
  }

  private pause(): void {
    if (this.phase !== 'battle') return;
    if (this.aim) {
      this.aim = null;
      this.hideAimZone();
      this.aimGfx.clear();
      this.powerText.setVisible(false);
      this.views.player.barrel.setRotation(LAYOUT.player.restAngle);
      this.hero.play(animKey(SHEETS.heroUnarmed, 'idle'));
      this.readyRing.setVisible(true);
    }
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id, sceneKey: SCENES.SIEGE });
  }
}
