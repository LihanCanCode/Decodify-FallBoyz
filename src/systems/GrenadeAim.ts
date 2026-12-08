import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { GRENADE_FUSE_MS, GRENADE_GRAVITY, Grenade } from '@/entities/combat/Grenade';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';

const MIN_ANGLE = 15;
const MAX_ANGLE = 82;
const START_ANGLE = 58;
/** Degrees per second while W/S (or ↑/↓) is held. */
const ANGLE_SPEED = 75;
const MIN_SPEED = 250;
const MAX_SPEED = 820;
/** Power swings low → high → low this many times per second while aiming. */
const CHARGE_HZ = 0.55;

/**
 * Grenade throwing, the projectile part of the game.
 *
 *   hold G      kneel and aim: a dotted arc shows exactly where it will fly
 *   W / S       raise or lower the angle (A / D turns around)
 *   the power   swings up and down on its own; release G at the right moment
 *
 * The preview runs the same gravity as the real grenade, so what you see is
 * what you get (until it bounces).
 */
export class GrenadeAim {
  private aiming = false;
  private held = false;
  private angle = START_ANGLE;
  private charge = 0;
  private readonly arc: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: GameScene) {
    this.arc = scene.add.graphics().setDepth(DEPTH.effects + 1);
  }

  private get power(): number {
    return 0.5 - 0.5 * Math.cos(this.charge * Math.PI * 2 * CHARGE_HZ);
  }

  update(time: number, delta: number): void {
    const player = this.scene.player;
    const held = input.grenade;
    const pressed = held && !this.held;
    this.held = held;

    if (!this.aiming) {
      if (!pressed || player.dead || player.frozen) return;
      if (gameState.grenades <= 0) {
        bus.emit('toast', { text: 'No grenades! Pick some up first.' });
        return;
      }
      if (!player.body.blocked.down) return;
      this.aiming = true;
      this.charge = 0.15;
      player.aiming = true;
      sfx.click();
    }

    if (player.dead || player.frozen) {
      this.cancel();
      return;
    }

    const dt = delta / 1000;
    this.charge += dt;
    if (input.up) this.angle += ANGLE_SPEED * dt;
    if (input.down) this.angle -= ANGLE_SPEED * dt;
    this.angle = Phaser.Math.Clamp(this.angle, MIN_ANGLE, MAX_ANGLE);

    if (!held) {
      this.throw(time);
      return;
    }
    this.drawPreview();
  }

  private launch(): { x: number; y: number; vx: number; vy: number } {
    const player = this.scene.player;
    const dir = player.direction;
    const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * this.power;
    const rad = Phaser.Math.DegToRad(this.angle);
    // Leave from the hand, unless that spot is inside rock (hugging a wall):
    // then from the body, so the grenade never starts embedded in the level.
    const handX = player.x + dir * 12;
    const y = player.y - 12;
    return {
      x: this.scene.level.isSolidAt(handX, y) ? player.x : handX,
      y,
      vx: Math.cos(rad) * speed * dir,
      vy: -Math.sin(rad) * speed,
    };
  }

  private drawPreview(): void {
    const level = this.scene.level;
    const shot = this.launch();
    const g = this.arc;
    g.clear();

    let { x, y, vx, vy } = shot;
    const step = 1 / 60;
    let landed = false;
    for (let t = 0, i = 0; t < GRENADE_FUSE_MS / 1000; t += step, i++) {
      x += vx * step;
      vy += GRENADE_GRAVITY * step;
      y += vy * step;
      if (level.isSolidAt(x, y)) {
        landed = true;
        break;
      }
      if (i % 4 === 0) {
        const alpha = Math.max(0.35, 0.95 - t * 0.35);
        g.fillStyle(0x10202a, alpha * 0.8);
        g.fillCircle(x, y, 4);
        g.fillStyle(0xffffff, alpha);
        g.fillCircle(x, y, 2.6);
      }
    }
    // where it comes down, or where the fuse runs out
    g.lineStyle(2, landed ? 0xffd166 : 0xff8a65, 0.9);
    g.strokeCircle(x, y, 7);

    // power gauge above the hero
    const player = this.scene.player;
    const bx = player.x - 22;
    const by = player.body.top - 16;
    g.fillStyle(0x0b1220, 0.75);
    g.fillRect(bx - 1, by - 1, 46, 7);
    g.fillStyle(Phaser.Display.Color.GetColor(255, Math.round(230 - 150 * this.power), 80), 1);
    g.fillRect(bx, by, 44 * this.power, 5);
  }

  private throw(time: number): void {
    const shot = this.launch();
    this.cancel();
    if (!gameState.useGrenade()) return;
    new Grenade(this.scene, shot.x, shot.y, shot.vx, shot.vy);
    this.scene.player.playThrow(time);
    sfx.swish();
    input.clearTransient();
  }

  cancel(): void {
    this.aiming = false;
    this.scene.player.aiming = false;
    this.arc.clear();
  }
}
