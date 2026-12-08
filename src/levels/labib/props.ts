import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { sfx } from '@/systems/Sfx';
import type { GameScene } from '@/scenes/GameScene';
import { LABIB_TEX } from './assets';
import { CIPHER_TEXT } from './story';

const TILE = GAME.TILE_SIZE;

/**
 * One torn page of the Kukichin Bahini codebook. `page` is 1-4.
 *
 * A page can start `hidden` (the gunship pilot's copy): invisible and
 * untouchable until `drop()` flings it out of the wreck to its resting spot.
 */
export class IntelPage extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;
  private glow: Phaser.GameObjects.Arc;
  /** Where the page rests (and bobs) once it is out in the world. */
  private readonly home: { x: number; y: number };

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly page: number,
    public hidden = false,
  ) {
    super(scene, x, y, LABIB_TEX.intel);
    this.home = { x, y };
    this.glow = scene.add.circle(x, y, 18, 0xffe08a, 0.25).setDepth(DEPTH.items - 1);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.glow.destroy());

    if (hidden) {
      this.setVisible(false);
      this.glow.setVisible(false);
      this.body.enable = false;
    } else {
      this.idle();
    }
  }

  /** Bob and glow in place. */
  private idle(): void {
    this.scene.tweens.add({
      targets: this,
      y: this.home.y - 5,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({
      targets: this.glow,
      scale: 1.35,
      alpha: 0.08,
      duration: 900,
      yoyo: true,
      repeat: -1,
    });
  }

  /** Fling a hidden page out from (x, y) in an arc to its resting spot. */
  drop(x: number, y: number): void {
    if (!this.hidden || this.collected) return;
    this.hidden = false;
    this.setPosition(x, y).setVisible(true).setAngle(0);
    this.glow.setPosition(this.home.x, this.home.y);
    const peakY = Math.min(y, this.home.y) - 90;
    this.scene.tweens.add({ targets: this, x: this.home.x, duration: 900, ease: 'Sine.easeOut' });
    this.scene.tweens.add({ targets: this, angle: 720, duration: 900 });
    this.scene.tweens.chain({
      targets: this,
      tweens: [
        { y: peakY, duration: 420, ease: 'Quad.easeOut' },
        { y: this.home.y, duration: 480, ease: 'Quad.easeIn' },
      ],
      onComplete: () => {
        if (this.collected) return;
        this.setAngle(0);
        this.glow.setVisible(true);
        this.body.enable = true;
        this.body.reset(this.home.x, this.home.y);
        this.idle();
      },
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.glow.setVisible(false);
    sfx.blip(880);
    this.scene.time.delayedCall(90, () => sfx.blip(1320));
    this.scene.tweens.add({
      targets: this,
      y: this.y - 26,
      scale: 1.8,
      alpha: 0,
      duration: 320,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}

/** The cipher terminal that opens the vault. Shows a prompt when the hero is close. */
export class CipherTerminal extends Phaser.GameObjects.Image {
  private prompt: Phaser.GameObjects.Text;
  private screenGlow: Phaser.GameObjects.Rectangle;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y + TILE / 2, LABIB_TEX.terminal);
    this.setOrigin(0.5, 1).setDepth(DEPTH.items);
    scene.add.existing(this);
    this.screenGlow = scene.add
      .rectangle(x, this.y - 42, 40, 32, 0x5cf29a, 0.18)
      .setDepth(DEPTH.items - 1);
    scene.tweens.add({
      targets: this.screenGlow,
      alpha: 0.05,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });
    this.prompt = scene.add
      .text(x, this.y - 78, 'E  USE TERMINAL', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#5cf29a',
        backgroundColor: '#071a10dd',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects)
      .setVisible(false);
    this.setInteractive({ useHandCursor: true });
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.prompt.destroy();
      this.screenGlow.destroy();
    });
  }

  /** Is a point (the hero) close enough to use it? */
  inReach(x: number, y: number): boolean {
    return Math.abs(x - this.x) < 46 && Math.abs(y - (this.y - 32)) < 64;
  }

  showPrompt(visible: boolean, text?: string): void {
    if (text) this.prompt.setText(text);
    this.prompt.setVisible(visible);
  }

  /** Solved: the screen turns to a steady green. */
  setSolved(): void {
    this.scene.tweens.killTweensOf(this.screenGlow);
    this.screenGlow.setAlpha(0.45);
    this.showPrompt(false);
    this.disableInteractive();
  }
}

export type GateKind = 'laser' | 'vault';

/**
 * A door the director opens and closes: a Kukichin Bahini laser fence or the
 * cipher vault. Placed by the bottom tile it stands on, `height` tiles tall.
 * The body also reaches far above the map so nobody can jump over it.
 */
export class Gate extends Phaser.GameObjects.Container {
  closed: boolean;
  readonly zone: Phaser.GameObjects.Zone;
  private beams: Phaser.GameObjects.Rectangle[] = [];
  private door?: Phaser.GameObjects.Image;
  private doorLabel?: Phaser.GameObjects.Text;
  private readonly bottom: number;
  private readonly heightPx: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    readonly gateId: string,
    readonly kind: GateKind,
    heightTiles: number,
    closed: boolean,
  ) {
    super(scene, x, 0);
    scene.add.existing(this);
    // The vault sits just behind the tiles so it can slide up into the bunker wall.
    this.setDepth(kind === 'vault' ? DEPTH.tiles - 0.5 : DEPTH.platforms);
    this.closed = closed;
    this.bottom = y + TILE / 2;
    this.heightPx = heightTiles * TILE;
    const top = this.bottom - this.heightPx;

    const reach = 600; // invisible extension above the visible gate
    this.zone = scene.add.zone(
      x,
      (top - reach + this.bottom) / 2,
      kind === 'vault' ? 44 : 18,
      this.heightPx + reach,
    );
    scene.physics.add.existing(this.zone, true);

    if (kind === 'laser') {
      this.add(scene.add.image(0, this.bottom - 12, LABIB_TEX.laserPost));
      this.add(scene.add.image(0, top + 12, LABIB_TEX.laserPost).setFlipY(true));
      for (const offset of [-4, 0, 4]) {
        const beam = scene.add.rectangle(
          offset,
          (top + this.bottom) / 2,
          2,
          this.heightPx - 40,
          0xff3b4a,
          0.85,
        );
        this.beams.push(beam);
        this.add(beam);
      }
      scene.tweens.add({ targets: this.beams, alpha: 0.45, duration: 120, yoyo: true, repeat: -1 });
    } else {
      this.door = scene.add.image(0, this.bottom, LABIB_TEX.vault).setOrigin(0.5, 1);
      this.door.setDisplaySize(56, this.heightPx);
      this.doorLabel = scene.add
        .text(0, top + 26, `${CIPHER_TEXT.slice(0, 4)}\n${CIPHER_TEXT.slice(4)}`, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#ff6b6b',
          align: 'center',
          lineSpacing: 2,
        })
        .setOrigin(0.5, 0);
      this.add([this.door, this.doorLabel]);
    }

    this.apply(false);
  }

  get gateBody(): Phaser.Physics.Arcade.StaticBody {
    return this.zone.body as Phaser.Physics.Arcade.StaticBody;
  }

  open(animate = true): void {
    if (!this.closed) return;
    this.closed = false;
    this.apply(animate);
  }

  close(animate = true): void {
    if (this.closed) return;
    this.closed = true;
    this.apply(animate);
  }

  private apply(animate: boolean): void {
    this.gateBody.enable = this.closed;
    if (this.kind === 'laser') {
      for (const beam of this.beams) beam.setVisible(this.closed);
      if (animate) sfx.blip(this.closed ? 220 : 440);
      return;
    }
    // Vault: slide the door up into the bunker wall.
    const targetY = this.closed ? 0 : -this.heightPx + 10;
    if (!animate) {
      this.door?.setY(this.bottom + targetY);
      this.doorLabel?.setY(this.bottom - this.heightPx + 26 + targetY);
      return;
    }
    sfx.explosion(0.5);
    this.scene.cameras.main.shake(500, 0.004);
    this.scene.tweens.add({
      targets: [this.door, this.doorLabel],
      y: `+=${targetY}`,
      duration: 1400,
      ease: 'Sine.easeInOut',
    });
  }

  override destroy(fromScene?: boolean): void {
    this.zone.destroy();
    super.destroy(fromScene);
  }
}

/**
 * A rock overhang with a low gap under it: too low to walk under standing,
 * just high enough for a crouched shuffle (hold S and move). Map tiles can only
 * make 32 px gaps, smaller than the hero's 36 px crouch box, so the slab is an
 * object whose underside sits `gapPx` above the floor.
 */
export class Overhang extends Phaser.GameObjects.Container {
  readonly zone: Phaser.GameObjects.Zone;

  constructor(
    scene: GameScene,
    fromCol: number,
    toCol: number,
    floorY: number,
    gapPx: number,
    thickTiles: number,
  ) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(DEPTH.tiles);
    const left = fromCol * TILE;
    const width = (toCol - fromCol + 1) * TILE;
    const bottom = floorY - gapPx;
    const top = bottom - thickTiles * TILE;
    this.add(scene.add.tileSprite(left, top, width, TILE, 'tile-rock-top').setOrigin(0, 0));
    if (thickTiles > 1) {
      this.add(
        scene.add
          .tileSprite(left, top + TILE, width, (thickTiles - 1) * TILE, 'tile-rock')
          .setOrigin(0, 0),
      );
    }
    // a shadow on the floor under the slab
    this.add(scene.add.rectangle(left, bottom, width, gapPx, 0x000000, 0.22).setOrigin(0, 0));
    this.zone = scene.add.zone(left + width / 2, (top + bottom) / 2, width, bottom - top);
    scene.physics.add.existing(this.zone, true);
  }

  override destroy(fromScene?: boolean): void {
    this.zone.destroy();
    super.destroy(fromScene);
  }
}

/** A field dressing kit the helper tosses mid-fight. +1 life. */
export class Medkit extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, LABIB_TEX.medkit);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.items);
    this.body.setBounce(0.3, 0.2);
    this.body.setDragX(200);
  }
}
