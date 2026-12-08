import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';
import { LABIB_TEX, SANDBAG_SIZE } from './assets';

const TILE = GAME.TILE_SIZE;
/** Camp props stand behind the ground tiles so their feet tuck into the pad. */
const PROP_DEPTH = DEPTH.tiles - 1.5;
/** Something hiding behind the camp props (the helper) draws here. */
export const HIDE_DEPTH = PROP_DEPTH - 0.5;

/**
 * Sandbag cover: solid for the hero, his helper, walkers and every kind of
 * shot. Chest high, so it stops the gunship's bursts; the hero can still jump
 * on top or fire up over it.
 */
export class Sandbags extends Phaser.GameObjects.Image {
  readonly zone: Phaser.GameObjects.Zone;

  constructor(scene: GameScene, x: number, y: number) {
    const floor = y + TILE / 2;
    super(scene, x, floor, LABIB_TEX.sandbags);
    this.setOrigin(0.5, 1).setDepth(DEPTH.platforms);
    scene.add.existing(this);
    this.zone = scene.add.zone(
      x,
      floor - SANDBAG_SIZE.height / 2,
      SANDBAG_SIZE.width - 4,
      SANDBAG_SIZE.height,
    );
    scene.physics.add.existing(this.zone, true);
    // Point-blank shots are stopped too (GameScene checks hero-to-muzzle).
    scene.shotBlockers.push(this.zone);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.zone.destroy());
  }
}

/**
 * The Kukichin Bahini landing zone the gunship flies from: a concrete helipad
 * with hazard edging and landing lights, a sign, a radio mast, a flag, a
 * windsock, a camo-net supply tent and fuel drums. Pure scenery: the cover
 * is the separate Sandbags object.
 *
 * `x`..`to` are the first and last pad columns; `y` is the row above the pad.
 */
export class LandingZone extends Phaser.GameObjects.Container {
  /** World x of the hiding spot behind the fuel drums at the entrance. */
  readonly hideX: number;
  /** World y of the pad surface. */
  readonly groundY: number;
  /** World x of the supply tent (the medkit comes from there). */
  readonly tentX: number;

  constructor(scene: GameScene, fromCol: number, toCol: number, groundRow: number) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(PROP_DEPTH);
    const groundY = groundRow * TILE;
    this.groundY = groundY;
    const left = fromCol * TILE;
    const width = (toCol - fromCol + 1) * TILE;
    const at = (col: number) => col * TILE + TILE / 2;

    // The pad itself sits on top of the ground tiles.
    scene.add
      .tileSprite(left, groundY, width, TILE, LABIB_TEX.concrete)
      .setOrigin(0, 0)
      .setDepth(DEPTH.tiles + 0.2);

    // Landing lights along the pad edge, chasing toward the middle.
    const mid = (fromCol + toCol) / 2;
    for (let col = fromCol + 1; col < toCol; col += 3) {
      const lamp = scene.add
        .image(at(col), groundY - 2, LABIB_TEX.lamp)
        .setScale(1.4)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(DEPTH.tiles + 0.3);
      scene.tweens.add({
        targets: lamp,
        alpha: 0.15,
        duration: 420,
        yoyo: true,
        repeat: -1,
        delay: Math.abs(col - mid) * 70,
      });
    }

    const prop = (key: string, col: number, dx = 0) =>
      scene.add.image(at(col) + dx, groundY + 4, key).setOrigin(0.5, 1);

    // Sign at the entrance.
    this.add(prop(LABIB_TEX.sign, fromCol + 2));

    // Fuel drums. The stack at the entrance is the helper's hiding spot: he
    // kneels behind it (HIDE_DEPTH) with only his helmet showing.
    const hideCol = fromCol + 5;
    this.hideX = at(hideCol);
    this.add([
      prop(LABIB_TEX.drum, hideCol, -20),
      prop(LABIB_TEX.drum, hideCol),
      prop(LABIB_TEX.drum, hideCol, 20),
      prop(LABIB_TEX.drum, hideCol, 14).setY(groundY - 22),
    ]);
    this.add([prop(LABIB_TEX.drum, toCol - 7), prop(LABIB_TEX.drum, toCol - 7, -20)]);

    // Flag pole with the Kukichin Bahini flag rippling.
    const poleCol = fromCol + 8;
    const pole = scene.add.rectangle(at(poleCol), groundY + 4, 3, 150, 0x3a3f44).setOrigin(0.5, 1);
    const flag = scene.add.image(at(poleCol) + 2, groundY - 140, LABIB_TEX.flag).setOrigin(0, 0);
    scene.tweens.add({
      targets: flag,
      scaleX: 0.86,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.add([pole, flag]);

    // Radio mast with a blinking aircraft-warning light.
    const mastCol = Math.round(mid) + 1;
    this.add(prop(LABIB_TEX.mast, mastCol));
    const beacon = scene.add
      .circle(at(mastCol), groundY + 4 - 238, 4, 0xff3b30)
      .setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({
      targets: beacon,
      alpha: 0.1,
      duration: 600,
      yoyo: true,
      repeat: -1,
      hold: 300,
    });
    this.add(beacon);

    // Windsock leaning with the evening breeze.
    const sockCol = toCol - 10;
    const sockPole = scene.add
      .rectangle(at(sockCol), groundY + 4, 3, 110, 0x3a3f44)
      .setOrigin(0.5, 1);
    const sock = scene.add
      .image(at(sockCol) + 1, groundY - 102, LABIB_TEX.windsock)
      .setOrigin(0, 0.5);
    scene.tweens.add({
      targets: sock,
      angle: 12,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.add([sockPole, sock]);

    // Supply tent under a camo net at the far end.
    this.tentX = at(toCol - 3);
    this.add(prop(LABIB_TEX.tent, toCol - 3));
  }
}
