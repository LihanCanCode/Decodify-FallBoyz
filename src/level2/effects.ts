import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { L2_TEX } from './textures';

/**
 * Visual effects for Level 2: explosions, muzzle blasts, burning bases and
 * the living afternoon backdrop. Pure presentation; nothing here touches rules.
 */

const ADD = Phaser.BlendModes.ADD;

/** Destroy a batch of emitters once their particles have died out. */
function cleanup(
  scene: Phaser.Scene,
  ms: number,
  ...objects: Phaser.GameObjects.GameObject[]
): void {
  scene.time.delayedCall(ms, () => objects.forEach((o) => o.destroy()));
}

/**
 * A layered shell explosion: light flash, shockwave ring, fireball, embers,
 * flying rock chips, a ground dust skirt and a slow smoke plume.
 * `size` scales everything (1 = a normal shell).
 */
export function explosion(scene: Phaser.Scene, x: number, y: number, size = 1): void {
  const depth = DEPTH.effects;

  const light = scene.add
    .image(x, y, L2_TEX.glow)
    .setBlendMode(ADD)
    .setTint(0xffc27a)
    .setScale(0.6 * size)
    .setDepth(depth + 3);
  scene.tweens.add({
    targets: light,
    scale: 4.2 * size,
    alpha: 0,
    duration: 320,
    ease: 'Cubic.easeOut',
    onComplete: () => light.destroy(),
  });

  const ring = scene.add
    .image(x, y, L2_TEX.ring)
    .setBlendMode(ADD)
    .setTint(0xfff0d0)
    .setScale(0.08)
    .setDepth(depth + 2);
  scene.tweens.add({
    targets: ring,
    scale: 1.15 * size,
    alpha: 0,
    duration: 460,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });

  const fire = scene.add.particles(x, y, L2_TEX.glow, {
    speed: { min: 30, max: 200 * size },
    lifespan: { min: 280, max: 700 },
    scale: { start: 0.55 * size, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: [0xfff2b0, 0xffb347, 0xff6a2b, 0xd8322a],
    blendMode: ADD,
    emitting: false,
  });
  const embers = scene.add.particles(x, y, L2_TEX.glow, {
    speed: { min: 220 * size, max: 480 * size },
    angle: { min: 195, max: 345 },
    lifespan: { min: 500, max: 900 },
    gravityY: 650,
    scale: { start: 0.09, end: 0.02 },
    tint: [0xffe08a, 0xff9f43],
    blendMode: ADD,
    emitting: false,
  });
  const debris = scene.add.particles(x, y, L2_TEX.debris, {
    frame: [0, 1, 2],
    speed: { min: 120, max: 360 * size },
    angle: { min: 200, max: 340 },
    gravityY: 950,
    lifespan: { min: 800, max: 1300 },
    rotate: { start: 0, end: 540 },
    scale: { min: 0.7, max: 1.4 },
    emitting: false,
  });
  const dust = scene.add.particles(x, y, L2_TEX.puff, {
    speedX: { min: -170, max: 170 },
    speedY: { min: -40, max: 0 },
    lifespan: 800,
    scale: { start: 0.5 * size, end: 1.6 * size },
    alpha: { start: 0.55, end: 0 },
    tint: 0x9a8470,
    emitting: false,
  });
  const smoke = scene.add.particles(x, y - 8, L2_TEX.puff, {
    speed: { min: 8, max: 55 },
    angle: { min: 240, max: 300 },
    lifespan: { min: 1500, max: 2400 },
    scale: { start: 0.8 * size, end: 3 * size },
    alpha: { start: 0.6, end: 0 },
    tint: [0x2e2628, 0x3b3335, 0x4a4040],
    emitting: false,
  });

  smoke.setDepth(depth - 1);
  dust.setDepth(depth);
  debris.setDepth(depth + 1);
  fire.setDepth(depth + 1);
  embers.setDepth(depth + 2);

  smoke.explode(Math.round(9 * size));
  dust.explode(10);
  debris.explode(Math.round(12 * size));
  fire.explode(Math.round(26 * size));
  embers.explode(Math.round(14 * size));

  cleanup(scene, 2600, fire, embers, debris, dust, smoke);
}

/** Flash, forward smoke cone and a spray of sparks at a gun's muzzle. */
export function muzzleBlast(scene: Phaser.Scene, x: number, y: number, angle: number): void {
  const deg = Phaser.Math.RadToDeg(angle);
  const flash = scene.add
    .image(x, y, L2_TEX.glow)
    .setBlendMode(ADD)
    .setTint(0xffe9a8)
    .setScale(0.9, 0.55)
    .setRotation(angle)
    .setDepth(DEPTH.effects + 2);
  scene.tweens.add({
    targets: flash,
    scaleX: 1.8,
    scaleY: 0.2,
    alpha: 0,
    duration: 140,
    onComplete: () => flash.destroy(),
  });

  const smoke = scene.add.particles(x, y, L2_TEX.puff, {
    angle: { min: deg - 25, max: deg + 25 },
    speed: { min: 40, max: 160 },
    lifespan: { min: 600, max: 1100 },
    scale: { start: 0.4, end: 1.6 },
    alpha: { start: 0.55, end: 0 },
    tint: 0xd8d0c8,
    emitting: false,
  });
  const sparks = scene.add.particles(x, y, L2_TEX.glow, {
    angle: { min: deg - 18, max: deg + 18 },
    speed: { min: 200, max: 420 },
    lifespan: 260,
    scale: { start: 0.08, end: 0 },
    tint: 0xffd27a,
    blendMode: ADD,
    emitting: false,
  });
  smoke.setDepth(DEPTH.effects);
  sparks.setDepth(DEPTH.effects + 1);
  smoke.explode(8);
  sparks.explode(10);
  cleanup(scene, 1300, smoke, sparks);
}

/**
 * Smoke and fire that build up on a base as it loses health.
 * Call `update(fraction)` with health left (0..1).
 */
export class BaseDamageFx {
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  private fire: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(scene: Phaser.Scene, x: number, y: number, width: number) {
    const zone = { min: -width / 2, max: width / 2 };
    this.smoke = scene.add.particles(x, y, L2_TEX.puff, {
      x: zone,
      speedY: { min: -60, max: -25 },
      speedX: { min: -8, max: 22 },
      lifespan: { min: 1800, max: 2800 },
      scale: { start: 0.6, end: 2.8 },
      alpha: { start: 0.5, end: 0 },
      tint: [0x222022, 0x34302f],
      frequency: 140,
      emitting: false,
    });
    this.fire = scene.add.particles(x, y + 6, L2_TEX.glow, {
      x: { min: zone.min * 0.7, max: zone.max * 0.7 },
      speedY: { min: -80, max: -35 },
      lifespan: { min: 350, max: 650 },
      scale: { start: 0.32, end: 0 },
      alpha: { start: 0.95, end: 0 },
      tint: [0xffd166, 0xff8c42, 0xff4d2e],
      blendMode: ADD,
      frequency: 45,
      emitting: false,
    });
    this.sparks = scene.add.particles(x, y, L2_TEX.glow, {
      x: zone,
      speedY: { min: -140, max: -60 },
      speedX: { min: -30, max: 30 },
      lifespan: 900,
      gravityY: 60,
      scale: { start: 0.06, end: 0 },
      tint: 0xffc06a,
      blendMode: ADD,
      frequency: 120,
      emitting: false,
    });
    this.smoke.setDepth(DEPTH.enemies - 4);
    this.fire.setDepth(DEPTH.enemies + 1);
    this.sparks.setDepth(DEPTH.enemies + 2);
  }

  update(healthFraction: number): void {
    if (healthFraction < 0.66 && !this.smoke.emitting) this.smoke.start();
    if (healthFraction < 0.4 && !this.fire.emitting) {
      this.fire.start();
      this.sparks.start();
    }
    if (healthFraction < 0.2) {
      this.smoke.frequency = 70;
      this.fire.frequency = 25;
    }
  }

  /** Full blaze for a destroyed base. */
  inferno(): void {
    this.update(0);
    this.smoke.frequency = 45;
    this.fire.frequency = 14;
    this.sparks.frequency = 50;
  }
}

/* ------------------------------------------------------------- backdrop */

/**
 * Early afternoon over the hill tracts (Level 2 is set 1pm to 3pm): blue sky,
 * a high sun, fair-weather clouds, two layers of hills that drift with camera
 * moves, distant smoke from other fights, dust motes and the odd flock of birds.
 */
export function createBattlefieldBackdrop(scene: Phaser.Scene): void {
  const bg = DEPTH.background;
  scene.add.image(0, 0, L2_TEX.sky).setOrigin(0).setScrollFactor(0.05).setDepth(bg).setScale(1.1);

  // High afternoon sun: white-hot disc inside a broad warm glow that breathes.
  const sunX = 770;
  const sunY = 70;
  const halo = scene.add
    .image(sunX, sunY, L2_TEX.glow)
    .setBlendMode(ADD)
    .setTint(0xfff0c0)
    .setScale(8)
    .setAlpha(0.5)
    .setScrollFactor(0.12)
    .setDepth(bg + 1);
  scene.add
    .image(sunX, sunY, L2_TEX.glow)
    .setBlendMode(ADD)
    .setTint(0xffffff)
    .setScale(2.6)
    .setAlpha(0.9)
    .setScrollFactor(0.12)
    .setDepth(bg + 1);
  scene.add
    .circle(sunX, sunY, 24, 0xfffbea)
    .setScrollFactor(0.12)
    .setDepth(bg + 1);
  scene.tweens.add({
    targets: halo,
    scale: 8.8,
    alpha: 0.4,
    duration: 3600,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // Fair-weather clouds drifting left, wrapping around.
  for (let i = 0; i < 6; i++) {
    const cloud = scene.add
      .image(i * 190 + 40, 60 + (i % 3) * 36, L2_TEX.puff)
      .setScale(7 + (i % 3) * 2, 2)
      .setTint(i % 2 ? 0xffffff : 0xf1f6ff)
      .setAlpha(0.8)
      .setScrollFactor(0.15)
      .setDepth(bg + 2);
    const travel = () => {
      const duration = ((cloud.x + 200) / (6 + (i % 3) * 3)) * 1000;
      scene.tweens.add({
        targets: cloud,
        x: -200,
        duration,
        onComplete: () => {
          cloud.x = GAME.WIDTH + 200;
          travel();
        },
      });
    };
    travel();
  }

  scene.add
    .image(-120, 300, L2_TEX.hillsFar)
    .setOrigin(0)
    .setScrollFactor(0.3)
    .setDepth(bg + 3);

  // Distant fighting: grey smoke columns leaning in the wind.
  for (const [x, y] of [
    [210, 330],
    [770, 320],
  ]) {
    const column = scene.add.particles(x, y, L2_TEX.puff, {
      speedY: { min: -26, max: -14 },
      speedX: { min: 4, max: 12 },
      lifespan: 6000,
      scale: { start: 0.5, end: 3.2 },
      alpha: { start: 0.35, end: 0 },
      tint: 0x5f5c5a,
      frequency: 260,
    });
    column.setScrollFactor(0.4).setDepth(bg + 4);
    column.fastForward(6000);
  }

  scene.add
    .image(-100, 350, L2_TEX.hillsMid)
    .setOrigin(0)
    .setScrollFactor(0.5)
    .setDepth(bg + 5);

  // Dust and pollen glinting in the sunlight.
  const motes = scene.add.particles(0, 0, L2_TEX.glow, {
    x: { min: 0, max: GAME.WIDTH },
    y: { min: 60, max: GAME.HEIGHT - 60 },
    speedY: { min: -8, max: 6 },
    speedX: { min: -14, max: 6 },
    lifespan: 7000,
    scale: { start: 0.04, end: 0.015 },
    alpha: { start: 0.6, end: 0 },
    tint: [0xfff6d0, 0xffffff],
    blendMode: ADD,
    frequency: 260,
  });
  motes.setDepth(DEPTH.effects - 5);
  motes.fastForward(5000);

  scheduleBirds(scene);
}

function scheduleBirds(scene: Phaser.Scene): void {
  scene.time.delayedCall(Phaser.Math.Between(4000, 9000), () => {
    const count = Phaser.Math.Between(3, 5);
    const y = Phaser.Math.Between(80, 170);
    for (let i = 0; i < count; i++) {
      const bird = scene.add
        .sprite(GAME.WIDTH + 30 + i * 18, y + (i % 2) * 10 + i * 3, L2_TEX.bird, 0)
        .setScrollFactor(0.2)
        .setDepth(DEPTH.background + 2)
        .play({ key: 'l2-bird-flap', startFrame: i % 2 });
      scene.tweens.add({
        targets: bird,
        x: -60,
        y: bird.y - Phaser.Math.Between(10, 40),
        duration: Phaser.Math.Between(9000, 12000),
        onComplete: () => bird.destroy(),
      });
    }
    scheduleBirds(scene);
  });
}
