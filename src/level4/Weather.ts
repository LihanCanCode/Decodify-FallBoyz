import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { L4_TEX } from '@/level4/textures';
import { sfx } from '@/systems/Sfx';

const RAIN_TEX = 'l4-rain';
/** Multiply tints: the world goes moonlit blue, characters a little less. */
const NIGHT_WORLD = 0x3a4878;
const NIGHT_ACTORS = 0xaab6e0;
const STORM_WORLD = 0x2a3460;

/**
 * Midnight over Kalnaag Stronghold. Darkens the jungle with multiply layers, adds a
 * moon, stars and fireflies, and on cue a storm: rain, lightning and thunder.
 * Everything here is pinned to the camera, so it follows any camera move.
 */
export class Weather {
  private readonly world: Phaser.GameObjects.Rectangle;
  private readonly flash: Phaser.GameObjects.Rectangle;
  private rain?: Phaser.GameObjects.Particles.ParticleEmitter;
  private lightning?: Phaser.Time.TimerEvent;
  private readonly sky: Phaser.GameObjects.GameObject[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    makeRainTexture(scene);
    const pin = <T extends Phaser.GameObjects.Components.ScrollFactor>(o: T): T => {
      o.setScrollFactor(0);
      return o;
    };
    this.world = pin(
      scene.add
        .rectangle(0, 0, GAME.WIDTH * 2, GAME.HEIGHT * 2, NIGHT_WORLD)
        .setOrigin(0.25)
        .setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setDepth(DEPTH.oneway + 0.5),
    );
    pin(
      scene.add
        .rectangle(0, 0, GAME.WIDTH * 2, GAME.HEIGHT * 2, NIGHT_ACTORS)
        .setOrigin(0.25)
        .setBlendMode(Phaser.BlendModes.MULTIPLY)
        .setDepth(DEPTH.player + 2),
    );
    this.flash = pin(
      scene.add
        .rectangle(0, 0, GAME.WIDTH * 2, GAME.HEIGHT * 2, 0xdfe8ff, 0)
        .setOrigin(0.25)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(DEPTH.effects + 3),
    );
    this.buildSky();
    this.fireflies();
    scene.events.once('shutdown', () => sfx.stopRain(0.3));
  }

  /** Rain, a darker sky and lightning every few seconds. */
  startStorm(): void {
    if (this.rain) return;
    this.world.fillColor = STORM_WORLD;
    this.rain = this.scene.add.particles(0, 0, RAIN_TEX, {
      x: { min: -120, max: GAME.WIDTH + 160 },
      y: -30,
      speedY: { min: 900, max: 1150 },
      speedX: { min: -230, max: -180 },
      rotate: 11,
      lifespan: 700,
      alpha: { start: 0.55, end: 0.25 },
      quantity: 5,
      frequency: 14,
    });
    this.rain.setScrollFactor(0).setDepth(DEPTH.effects + 2);
    sfx.startRain();
    this.scheduleLightning();
  }

  /** The storm passes: rain thins out, lightning stops, thunder goes distant. */
  calm(): void {
    this.lightning?.remove();
    this.lightning = undefined;
    sfx.stopRain(5);
    const rain = this.rain;
    if (!rain) return;
    this.rain = undefined;
    this.scene.tweens.addCounter({
      from: 14,
      to: 140,
      duration: 4000,
      onUpdate: (t) => rain.setFrequency(t.getValue() ?? 140, 3),
      onComplete: () => {
        rain.stop();
        this.scene.time.delayedCall(900, () => rain.destroy());
      },
    });
    this.world.fillColor = NIGHT_WORLD;
    this.scene.time.delayedCall(2500, () => sfx.thunder(0.25));
  }

  /** One lightning strike: a jagged bolt, a double flicker and thunder. */
  strike(near = 1): void {
    const x = Phaser.Math.Between(80, GAME.WIDTH - 80);
    const bolt = this.scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.oneway + 0.6);
    bolt.setBlendMode(Phaser.BlendModes.ADD);
    const points = boltPath(x, Phaser.Math.Between(260, 340));
    bolt.lineStyle(10, 0x8fb4ff, 0.25).strokePoints(points);
    bolt.lineStyle(3, 0xffffff, 1).strokePoints(points);
    this.scene.tweens.add({
      targets: bolt,
      alpha: 0,
      duration: 260,
      delay: 90,
      onComplete: () => bolt.destroy(),
    });
    this.flash.setAlpha(0.75 * near);
    this.scene.tweens.chain({
      targets: this.flash,
      tweens: [
        { alpha: 0.1, duration: 70 },
        { alpha: 0.55 * near, duration: 50 },
        { alpha: 0, duration: 420 },
      ],
    });
    this.scene.time.delayedCall(near > 0.8 ? 60 : 500, () => sfx.thunder(near));
  }

  private scheduleLightning(): void {
    this.lightning = this.scene.time.delayedCall(Phaser.Math.Between(3500, 7500), () => {
      this.strike(Phaser.Math.FloatBetween(0.5, 1));
      this.scheduleLightning();
    });
  }

  /** Moon with a halo and a field of twinkling stars, far behind everything. */
  private buildSky(): void {
    const s = this.scene;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      (o as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(DEPTH.oneway + 0.55);
      (o as unknown as Phaser.GameObjects.Components.BlendMode).setBlendMode(Phaser.BlendModes.ADD);
      this.sky.push(o);
      return o;
    };
    add(s.add.circle(770, 92, 90, 0x6f86c8, 0.12));
    add(s.add.circle(770, 92, 46, 0x9fb2e8, 0.18));
    add(s.add.circle(770, 92, 26, 0xf3f0dc, 0.95));
    add(s.add.circle(762, 86, 6, 0xd8d4bd, 0.6));
    for (let i = 0; i < 70; i++) {
      const star = add(
        s.add.circle(
          Phaser.Math.Between(0, GAME.WIDTH),
          Phaser.Math.Between(0, 210),
          Phaser.Math.FloatBetween(0.6, 1.6),
          0xffffff,
          Phaser.Math.FloatBetween(0.3, 0.8),
        ),
      );
      s.tweens.add({
        targets: star,
        alpha: 0.1,
        duration: Phaser.Math.Between(700, 2200),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 2000),
      });
    }
  }

  private fireflies(): void {
    const flies = this.scene.add.particles(0, 0, L4_TEX.puff, {
      x: { min: 0, max: GAME.WIDTH },
      y: { min: 230, max: 420 },
      speedX: { min: -14, max: 14 },
      speedY: { min: -12, max: 8 },
      scale: { start: 0.12, end: 0.05 },
      // glow in, hang, glow out over each firefly's life
      alpha: {
        onEmit: () => 0,
        onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.9,
      },
      tint: [0xd8ff7a, 0xfff2a0],
      blendMode: Phaser.BlendModes.ADD,
      lifespan: 3200,
      frequency: 260,
    });
    flies.setScrollFactor(0).setDepth(DEPTH.player + 3);
  }
}

function boltPath(x: number, bottom: number): Phaser.Math.Vector2[] {
  const points = [new Phaser.Math.Vector2(x, -10)];
  let cx = x;
  for (let y = 20; y < bottom; y += Phaser.Math.Between(18, 34)) {
    cx += Phaser.Math.Between(-26, 26);
    points.push(new Phaser.Math.Vector2(cx, y));
  }
  return points;
}

function makeRainTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(RAIN_TEX)) return;
  const canvas = scene.textures.createCanvas(RAIN_TEX, 2, 20);
  if (!canvas) return;
  const ctx = canvas.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 20);
  grad.addColorStop(0, 'rgba(200,215,255,0)');
  grad.addColorStop(1, 'rgba(200,215,255,0.9)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 20);
  canvas.refresh();
}
