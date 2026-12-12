import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { CAST } from '@/content/story';

/** Landmarks on the ridge, in screen pixels. */
export const RIDGE = {
  flatY: 478,
  topY: 418,
  slopeFrom: 360,
  slopeTo: 620,
  flagX: 716,
  graveX: 792,
  treeX: 900,
  sunX: 806,
} as const;

/** Height of the ground at `x`: a meadow that climbs to the memorial on the ridge. */
export function groundY(x: number): number {
  if (x <= RIDGE.slopeFrom) return RIDGE.flatY;
  if (x >= RIDGE.slopeTo) return RIDGE.topY;
  const t = (x - RIDGE.slopeFrom) / (RIDGE.slopeTo - RIDGE.slopeFrom);
  return RIDGE.flatY - (RIDGE.flatY - RIDGE.topY) * t * t * (3 - 2 * t);
}

/** Blend two 0xRRGGBB colours. */
export function lerpColor(a: number, b: number, t: number): number {
  const ch = (shift: number): number => {
    const x = (a >> shift) & 0xff;
    const y = (b >> shift) & 0xff;
    return Math.round(x + (y - x) * t) << shift;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Multiply two colours, e.g. a character's own tint by the light. */
export function mulColor(a: number, b: number): number {
  const ch = (shift: number): number =>
    Math.round((((a >> shift) & 0xff) * ((b >> shift) & 0xff)) / 255) << shift;
  return ch(16) | ch(8) | ch(0);
}

/** Night colour, sunrise colour. */
type Pair = readonly [number, number];
const C = {
  farHills: [0x18203c, 0x9a7392],
  midHills: [0x101830, 0x5c4766],
  ground: [0x0a101c, 0x2a3424],
  grass: [0x152238, 0x6d8a3c],
  tree: [0x05080f, 0x1a1512],
  leaves: [0x08101a, 0x2e3a1e],
  mound: [0x121824, 0x5e4430],
  stone: [0x1e2430, 0x9a9284],
  rifle: [0x0b0f16, 0x34372f],
  helmet: [0x111a14, 0x55663e],
  tags: [0x2a3040, 0xe8e4d8],
  plank: [0x1a1612, 0x7a5636],
  flagGreen: [0x07261d, 0x006a4e],
  flagRed: [0x2c0f12, 0xf42a41],
  pole: [0x10141c, 0x9c9488],
  mist: [0x8fa0c8, 0xffcfae],
} as const satisfies Record<string, Pair>;

const FLAG = { w: 66, h: 40, pole: 150 } as const;
const FLOWERS = [0xf5b018, 0xe8432c, 0xfff4e0, 0xf5b018, 0xe8432c] as const;

interface Branch {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
}

/**
 * The ridge where Hamidur rests: night sky, stars and moon, hills, mist, a lone
 * tree, a grave with his rifle, helmet and dog tags, flowers and a waving
 * Bangladesh flag. `sunrise()` brings the dawn in over a few seconds.
 */
export class EndingScenery {
  private light = 0;
  private readonly dawnSky: Phaser.GameObjects.Graphics;
  private readonly stars: Phaser.GameObjects.Arc[] = [];
  private readonly moon: Phaser.GameObjects.Container;
  private readonly sun: Phaser.GameObjects.Container;
  private readonly rays: Phaser.GameObjects.Graphics;
  private readonly land: Phaser.GameObjects.Graphics;
  private readonly memorial: Phaser.GameObjects.Graphics;
  private readonly flag: Phaser.GameObjects.Graphics;
  private readonly tagGlint: Phaser.GameObjects.Star;
  private readonly plaque: Phaser.GameObjects.Text;
  private readonly mist: Phaser.GameObjects.Image[] = [];
  private readonly fireflies: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly branches: Branch[] = [];
  private readonly leaves: { x: number; y: number; r: number }[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    const s = scene;
    // Layers, back to front.
    const night = s.add.graphics().setDepth(0);
    night.fillGradientStyle(0x02040e, 0x02040e, 0x121c3e, 0x121c3e, 1);
    night.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    this.dawnSky = s.add.graphics().setDepth(1).setAlpha(0);
    this.dawnSky.fillGradientStyle(0x22336e, 0x22336e, 0xc07490, 0xc07490, 1);
    this.dawnSky.fillRect(0, 0, GAME.WIDTH, 250);
    this.dawnSky.fillGradientStyle(0xc07490, 0xc07490, 0xffb468, 0xffb468, 1);
    this.dawnSky.fillRect(0, 250, GAME.WIDTH, GAME.HEIGHT - 250);

    this.makeStars();
    this.moon = this.makeMoon();
    this.sun = this.makeSun();
    this.rays = s.add.graphics().setDepth(6).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.rays.setPosition(RIDGE.sunX, 300);
    this.drawRays();

    this.land = s.add.graphics().setDepth(5);
    this.makeMist(5.5, 4, 330, 0.22);
    this.growTree();
    this.memorial = s.add.graphics().setDepth(8);
    this.flag = s.add.graphics().setDepth(8);
    this.tagGlint = s.add
      .star(RIDGE.graveX + 9, RIDGE.topY - 46, 4, 1, 6, 0xffffff)
      .setDepth(9)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.plaque = s.add
      .text(RIDGE.graveX - 40, RIDGE.topY - 4, CAST.fallen.toUpperCase(), {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#000000',
      })
      .setOrigin(0.5)
      .setDepth(9);
    this.makeMist(20, 2, 486, 0.12);
    this.fireflies = this.makeFireflies();
    this.setLight(0);
  }

  /** Redraw the waving flag; call from the scene's update. */
  update(time: number): void {
    this.drawFlag(time);
    this.rays.rotation = Math.sin(time / 9000) * 0.08;
    this.rays.y = this.sun.y;
  }

  /** The sun comes up behind the ridge over `ms` milliseconds. */
  sunrise(ms: number, onLight?: (light: number) => void): void {
    const s = this.scene;
    s.tweens.addCounter({
      from: 0,
      to: 1,
      duration: ms,
      ease: 'Sine.easeInOut',
      onUpdate: (t) => {
        this.setLight(t.getValue() ?? 1);
        onLight?.(this.light);
      },
    });
    s.tweens.add({ targets: this.sun, alpha: 1, duration: ms * 0.3 });
    s.tweens.add({ targets: this.sun, y: 300, duration: ms * 1.1, ease: 'Sine.easeOut' });
    s.tweens.add({ targets: this.sun, y: 250, duration: 30000, delay: ms * 1.1 });
    s.tweens.add({ targets: this.dawnSky, alpha: 1, duration: ms * 0.8 });
    s.tweens.add({ targets: this.rays, alpha: 0.2, duration: ms, delay: ms * 0.35 });
    s.tweens.add({ targets: this.moon, alpha: 0.12, y: '+=40', duration: ms * 1.2 });
    for (const star of this.stars) {
      s.tweens.killTweensOf(star);
      s.tweens.add({ targets: star, alpha: 0, duration: ms * (0.4 + Math.random() * 0.5) });
    }
    this.fireflies.stop();
    s.time.delayedCall(ms * 0.6, () => this.glintTags());
    s.time.delayedCall(ms * 0.4, () => this.birds());
  }

  /* ------------------------------------------------------------- sky */

  private makeStars(): void {
    for (let i = 0; i < 150; i++) {
      const star = this.scene.add
        .circle(
          Phaser.Math.Between(0, GAME.WIDTH),
          Phaser.Math.Between(0, 340),
          Math.random() < 0.12 ? 1.6 : 0.9,
          0xffffff,
          Phaser.Math.FloatBetween(0.3, 0.95),
        )
        .setDepth(2);
      this.scene.tweens.add({
        targets: star,
        alpha: 0.15,
        duration: Phaser.Math.Between(900, 2600),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 2000),
      });
      this.stars.push(star);
    }
  }

  private makeMoon(): Phaser.GameObjects.Container {
    const s = this.scene;
    const halo = s.add.circle(0, 0, 70, 0xbcd0ff, 0.08);
    const halo2 = s.add.circle(0, 0, 40, 0xdfe8ff, 0.12);
    const disc = s.add.circle(0, 0, 22, 0xf2f4ff);
    const shade = s.add.circle(7, -4, 19, 0xd6dcf0, 0.6);
    return s.add.container(150, 92, [halo, halo2, disc, shade]).setDepth(2);
  }

  private makeSun(): Phaser.GameObjects.Container {
    const s = this.scene;
    const soft = softTexture(s);
    const glowFar = s.add
      .image(0, 0, soft)
      .setDisplaySize(620, 620)
      .setTint(0xff9a50)
      .setAlpha(0.35)
      .setBlendMode(Phaser.BlendModes.ADD);
    const glow = s.add
      .image(0, 0, soft)
      .setDisplaySize(260, 260)
      .setTint(0xffc070)
      .setAlpha(0.8)
      .setBlendMode(Phaser.BlendModes.ADD);
    const disc = s.add.circle(0, 0, 44, 0xfff1c4);
    // Hidden until dawn: even its glow must not show at midnight.
    return s.add.container(RIDGE.sunX, 560, [glowFar, glow, disc]).setDepth(3).setAlpha(0);
  }

  private drawRays(): void {
    const g = this.rays;
    for (let i = 0; i < 14; i++) {
      // Upward fan only: a ray lying flat would show its cut edge at the horizon.
      const a = -Math.PI + 0.3 + (i / 13) * (Math.PI - 0.6) + Phaser.Math.FloatBetween(-0.05, 0.05);
      const len = Phaser.Math.Between(520, 820);
      const spread = Phaser.Math.FloatBetween(0.025, 0.06);
      g.fillStyle(0xffd9a0, Phaser.Math.FloatBetween(0.35, 0.8));
      g.fillTriangle(
        0,
        0,
        Math.cos(a - spread) * len,
        Math.sin(a - spread) * len,
        Math.cos(a + spread) * len,
        Math.sin(a + spread) * len,
      );
    }
  }

  private birds(): void {
    for (let i = 0; i < 5; i++) {
      const bird = this.scene.add.graphics().setDepth(4);
      bird.lineStyle(2, 0x2a1e2a, 0.9);
      bird.beginPath();
      bird.moveTo(-7, -3);
      bird.lineTo(0, 1);
      bird.lineTo(7, -3);
      bird.strokePath();
      bird.setPosition(GAME.WIDTH + 30 + i * 34, 210 + Math.sin(i * 1.7) * 26);
      this.scene.tweens.add({
        targets: bird,
        scaleY: -0.6,
        duration: 180 + i * 20,
        yoyo: true,
        repeat: -1,
      });
      this.scene.tweens.add({
        targets: bird,
        x: -60,
        y: `-=${40 + i * 10}`,
        duration: 9000 + i * 600,
        delay: i * 260,
        onComplete: () => bird.destroy(),
      });
    }
  }

  /* ------------------------------------------------------------- land */

  private setLight(t: number): void {
    this.light = t;
    const c = (pair: Pair): number => lerpColor(pair[0], pair[1], t);
    const g = this.land;
    g.clear();
    this.hills(g, c(C.farHills), 330, 0.006, 40);
    this.hills(g, c(C.midHills), 392, 0.011, 26);
    // The meadow and the ridge.
    g.fillStyle(c(C.ground), 1);
    g.beginPath();
    g.moveTo(0, GAME.HEIGHT);
    for (let x = 0; x <= GAME.WIDTH; x += 8) g.lineTo(x, groundY(x));
    g.lineTo(GAME.WIDTH, GAME.HEIGHT);
    g.closePath();
    g.fillPath();
    g.lineStyle(4, c(C.grass), 1);
    g.beginPath();
    g.moveTo(0, groundY(0));
    for (let x = 8; x <= GAME.WIDTH; x += 8) g.lineTo(x, groundY(x));
    g.strokePath();
    this.drawTree(g, c(C.tree), c(C.leaves));
    this.drawMemorial(c);
    for (const m of this.mist) m.setTint(c(C.mist));
    this.plaque.setColor(Phaser.Display.Color.IntegerToColor(lerpColor(0x05060a, 0x2a1a0e, t)).rgba);
  }

  private hills(
    g: Phaser.GameObjects.Graphics,
    color: number,
    baseY: number,
    freq: number,
    amp: number,
  ): void {
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(0, GAME.HEIGHT);
    for (let x = 0; x <= GAME.WIDTH; x += 12) {
      g.lineTo(x, baseY + Math.sin(x * freq + baseY) * amp + Math.sin(x * freq * 2.9) * amp * 0.4);
    }
    g.lineTo(GAME.WIDTH, GAME.HEIGHT);
    g.closePath();
    g.fillPath();
  }

  /** Soft drifting banks of mist (a radial-gradient texture, squashed flat). */
  private makeMist(depth: number, count: number, y: number, alpha: number): void {
    const key = softTexture(this.scene);
    for (let i = 0; i < count; i++) {
      const m = this.scene.add
        .image(i * (GAME.WIDTH / count) + 80, y + Phaser.Math.Between(-14, 14), key)
        .setDisplaySize(520, 90)
        .setAlpha(alpha)
        .setDepth(depth);
      this.scene.tweens.add({
        targets: m,
        x: `+=${Phaser.Math.Between(50, 110)}`,
        duration: Phaser.Math.Between(9000, 15000),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      this.mist.push(m);
    }
  }

  private makeFireflies(): Phaser.GameObjects.Particles.ParticleEmitter {
    const key = 'ending-firefly';
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({}, false);
      g.fillStyle(0xffffff, 1).fillCircle(4, 4, 4);
      g.generateTexture(key, 8, 8);
      g.destroy();
    }
    const flies = this.scene.add.particles(0, 0, key, {
      x: { min: 0, max: GAME.WIDTH },
      y: { min: 380, max: 500 },
      speedX: { min: -12, max: 12 },
      speedY: { min: -14, max: 6 },
      scale: { min: 0.25, max: 0.5 },
      // glow in, hang, glow out over each firefly's life
      alpha: {
        onEmit: () => 0,
        onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.9,
      },
      tint: [0xd8ff7a, 0xfff08a],
      blendMode: Phaser.BlendModes.ADD,
      lifespan: 3200,
      frequency: 260,
    });
    return flies.setDepth(21);
  }

  /* ---------------------------------------------------------- the tree */

  /** A lone, wind-bent tree: branches computed once, redrawn with the light. */
  private growTree(): void {
    const rng = new Phaser.Math.RandomDataGenerator([CAST.fallen]);
    const grow = (x: number, y: number, angle: number, len: number, w: number, depth: number): void => {
      const x2 = x + Math.cos(angle) * len;
      const y2 = y + Math.sin(angle) * len;
      this.branches.push({ x1: x, y1: y, x2, y2, w });
      // Keep every branch reaching upward, so nothing droops onto the grave.
      const turn = (a: number): number => Phaser.Math.Clamp(a, -Math.PI + 0.45, -0.3);
      if (depth === 0 || len < 8) {
        this.leaves.push({ x: x2, y: y2, r: rng.between(9, 16) });
        return;
      }
      const lean = -0.12;
      grow(x2, y2, turn(angle - rng.realInRange(0.25, 0.6) + lean), len * rng.realInRange(0.66, 0.8), w * 0.68, depth - 1);
      grow(x2, y2, turn(angle + rng.realInRange(0.2, 0.55) + lean), len * rng.realInRange(0.62, 0.78), w * 0.66, depth - 1);
    };
    grow(RIDGE.treeX, RIDGE.topY + 4, -Math.PI / 2 - 0.08, 62, 12, 6);
  }

  private drawTree(g: Phaser.GameObjects.Graphics, bark: number, leaf: number): void {
    for (const l of this.leaves) {
      g.fillStyle(leaf, 0.95);
      g.fillCircle(l.x, l.y, l.r);
    }
    for (const b of this.branches) {
      g.lineStyle(Math.max(1.4, b.w), bark, 1);
      g.lineBetween(b.x1, b.y1, b.x2, b.y2);
    }
  }

  /* ------------------------------------------------------- the memorial */

  private drawMemorial(c: (pair: Pair) => number): void {
    const g = this.memorial;
    const x = RIDGE.graveX;
    const y = RIDGE.topY;
    g.clear();
    // Mound of earth ringed with stones.
    g.fillStyle(c(C.mound), 1);
    g.fillEllipse(x, y + 2, 112, 30);
    g.fillStyle(c(C.stone), 1);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      g.fillEllipse(x + Math.cos(a) * 58, y + 4 + Math.sin(a) * 4, 12, 7);
    }
    // His rifle, planted barrel-down, with his helmet on the stock.
    g.fillStyle(c(C.rifle), 1);
    g.fillRect(x - 3, y - 64, 6, 62);
    g.fillRect(x - 8, y - 70, 16, 16);
    g.fillRect(x + 3, y - 46, 9, 5);
    g.fillRect(x - 11, y - 34, 8, 14);
    g.fillStyle(c(C.helmet), 1);
    g.fillEllipse(x, y - 78, 34, 22);
    g.fillRect(x - 19, y - 76, 38, 4);
    // Dog tags on their chain.
    g.lineStyle(1, c(C.tags), 0.9);
    g.lineBetween(x - 2, y - 56, x + 7, y - 46);
    g.lineBetween(x + 2, y - 56, x + 11, y - 46);
    g.fillStyle(c(C.tags), 1);
    g.fillRoundedRect(x + 4, y - 47, 7, 11, 2);
    g.fillRoundedRect(x + 8, y - 45, 7, 11, 2);
    // A plank with his name, and marigolds.
    g.fillStyle(c(C.plank), 1);
    g.fillRect(x - 41, y - 6, 3, 18);
    g.fillRect(x - 58, y - 12, 36, 16);
    FLOWERS.forEach((petal, i) => {
      const fx = x - 24 + i * 13;
      const fy = y + 10 + (i % 2) * 4;
      g.lineStyle(2, c(C.grass), 1);
      g.lineBetween(fx, fy, fx + 1, fy - 10);
      g.fillStyle(lerpColor(0x1a1e2a, petal, this.light), 1);
      g.fillCircle(fx + 1, fy - 12, 4);
    });
  }

  /** The flag of Bangladesh on a bamboo pole, rippling in the dawn wind. */
  private drawFlag(time: number): void {
    const g = this.flag;
    const t = this.light;
    const px = RIDGE.flagX;
    const top = groundY(px) - FLAG.pole;
    g.clear();
    g.fillStyle(lerpColor(C.pole[0], C.pole[1], t), 1);
    g.fillRect(px - 2, top - 4, 4, FLAG.pole + 4);
    g.fillCircle(px, top - 5, 3);
    const green = lerpColor(C.flagGreen[0], C.flagGreen[1], t);
    const red = lerpColor(C.flagRed[0], C.flagRed[1], t);
    // Disc: radius a fifth of the length, centred nine-twentieths from the hoist.
    const r = FLAG.w / 5;
    const cx = (FLAG.w * 9) / 20;
    const cy = FLAG.h / 2;
    const step = 3;
    for (let x = 0; x < FLAG.w; x += step) {
      const wave = Math.sin(time / 260 - x / 9) * (x / FLAG.w) * 6;
      const shade = 1 - Math.max(0, Math.sin(time / 260 - x / 9)) * 0.18 * (x / FLAG.w);
      const y0 = top + wave;
      g.fillStyle(lerpColor(0x000000, green, shade), 1);
      g.fillRect(px + 2 + x, y0, step, FLAG.h);
      const dx = x + step / 2 - cx;
      if (Math.abs(dx) < r) {
        const half = Math.sqrt(r * r - dx * dx);
        g.fillStyle(lerpColor(0x000000, red, shade), 1);
        g.fillRect(px + 2 + x, y0 + cy - half, step, half * 2);
      }
    }
  }

  private glintTags(): void {
    this.scene.tweens.add({
      targets: this.tagGlint,
      alpha: 1,
      angle: 90,
      scale: 1.6,
      duration: 380,
      yoyo: true,
      repeat: 2,
      repeatDelay: 2600,
    });
  }
}

/** A white radial blob, faded to transparent at the rim: mist and glows. */
function softTexture(scene: Phaser.Scene): string {
  const key = 'ending-soft';
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 128, 128);
  const ctx = tex?.getContext();
  if (!tex || !ctx) return key;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  tex.refresh();
  return key;
}
