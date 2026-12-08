import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { AMBUSH } from '@/level4/constants';
import { spawnEnemy } from '@/level4/enemies';
import type { Soldier } from '@/level4/Soldier';
import { AMBUSH_WAVES } from '@/level4/spawns';
import type { L4Context } from '@/level4/types';
import { sfx } from '@/systems/Sfx';

/** Drop height above the screen top, so fighters fall in from the canopy. */
const DROP_Y = -60;
const DROP_GAP_MS = 320;

/**
 * The jungle ambush in section C: the screen locks, knife fighters drop out
 * of the trees wave by wave, and the way on opens once they are all down.
 */
export class Ambush {
  private state: 'idle' | 'active' | 'done' = 'idle';
  private wave = 0;
  private live: Soldier[] = [];
  private spawning = false;
  private walls: Phaser.GameObjects.Rectangle[] = [];

  constructor(
    private readonly ctx: L4Context,
    private readonly wallGroup: Phaser.Physics.Arcade.StaticGroup,
  ) {}

  get active(): boolean {
    return this.state === 'active';
  }

  update(): void {
    const { player, level } = this.ctx;
    if (this.state === 'idle') {
      const t = level.tileSize;
      // Only inside the clearing: a respawn past it must not drag the camera back.
      if (player.x > AMBUSH.triggerCol * t && player.x < AMBUSH.right * t) this.start();
      return;
    }
    if (this.state !== 'active' || this.spawning) return;
    if (this.live.some((s) => s.alive)) return;
    if (this.wave < AMBUSH_WAVES.length) this.spawnWave();
    else this.finish();
  }

  private start(): void {
    this.state = 'active';
    const { scene, level } = this.ctx;
    const t = level.tileSize;
    this.walls = [AMBUSH.left, AMBUSH.right].map((col) => {
      const wall = scene.add.rectangle(
        col * t,
        level.heightPx / 2,
        16,
        level.heightPx * 2,
        0x000000,
        0,
      );
      this.wallGroup.add(wall);
      return wall;
    });
    scene.cameras.main.setBounds(
      AMBUSH.left * t,
      0,
      (AMBUSH.right - AMBUSH.left) * t,
      Math.max(level.heightPx, GAME.HEIGHT),
    );
    this.banner();
    this.spawnWave();
  }

  private spawnWave(): void {
    const specs = AMBUSH_WAVES[this.wave] ?? [];
    this.wave += 1;
    this.spawning = true;
    const t = this.ctx.level.tileSize;
    specs.forEach((spec, i) => {
      this.ctx.scene.time.delayedCall(i * DROP_GAP_MS, () => {
        const enemy = spawnEnemy(this.ctx, spec.kind, (spec.col + 0.5) * t, DROP_Y);
        this.live.push(enemy);
        sfx.whistle(0.25);
        if (i === specs.length - 1) this.spawning = false;
      });
    });
  }

  private finish(): void {
    this.state = 'done';
    const { scene, level } = this.ctx;
    for (const wall of this.walls) wall.destroy();
    this.walls = [];
    scene.cameras.main.setBounds(0, 0, level.widthPx, Math.max(level.heightPx, GAME.HEIGHT));
    this.ctx.toast('Area clear. Push on to the base camp!');
  }

  private banner(): void {
    const { scene } = this.ctx;
    const text = scene.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 60, 'AMBUSH!', {
        fontFamily: GAME.FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#ff5a4a',
        stroke: '#1a0505',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setScale(2)
      .setAlpha(0);
    scene.tweens.add({ targets: text, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    scene.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1300,
      duration: 400,
      onComplete: () => text.destroy(),
    });
    scene.cameras.main.shake(300, 0.008);
    this.ctx.toast('Knife fight! Press E to slash up close.');
  }
}
