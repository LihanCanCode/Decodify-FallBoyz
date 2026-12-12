import { wearGear } from '@/core/squadSheets';
import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { approach } from '@/utils/math';
import type { GameScene } from '@/scenes/GameScene';
import {
  HELPER_FRAME,
  HELPER_SHEET,
  HELPER_TINT,
  helperAnim,
  helperFrame,
  type HelperAnim,
} from './assets';
import { HIDE_DEPTH } from './landingZone';
import { HELPER_NAME } from './story';

const WALK_SPEED = 150;
const RUN_SPEED = 290;
const ACCEL = 1600;
const JUMP_VELOCITY = 640;
/** Stay about this far behind the hero. */
const FOLLOW_GAP = 64;
/** Further than this from the hero, or lost below the map: catch up instantly. */
const LOST_DISTANCE = 560;
const STUCK_MS = 2200;
const CRAWL_SPEED = 95;
/** Frames of the jump row (0 crouch, 1 launch, 2 rise, 3 peak, 4 fall, 5 land). */
const JUMP_FRAMES = { rise: 2, peak: 3, fall: 4 } as const;
const BODY = { width: 20, height: 46 } as const;
/** Lying flat: low enough for a one-tile crawlspace. Bottom matches the crawl art. */
const PRONE_BODY = { width: 40, height: 20, bottom: 69 } as const;

/** What the helper needs to know about the hero each frame. */
export interface HeroInfo {
  x: number;
  y: number;
  feetY: number;
  facing: number;
  grounded: boolean;
  /** Hero is crawling flat. */
  prone: boolean;
}

export type HelperMode = 'follow' | 'cover' | 'hold';

/**
 * The friend rescued in the previous level. In level "Labib" he holds his
 * starting spot (mode `hold`) for the whole level and talks over the radio
 * once the hero is out of sight. The `follow` (walk behind, hop gaps, crawl
 * along) and `cover` (run to a spot and kneel out of sight) modes are kept
 * for other scenes.
 *
 * He cannot be hurt: losing him to a stray walker would only frustrate. If he
 * ever falls behind (springs, moving platforms) he catches up off-screen.
 */
export class Helper extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  /**
   * `follow` the hero, or `cover`: run to `coverX`, then kneel there out of
   * sight and stay put until told otherwise.
   */
  mode: HelperMode = 'follow';
  /** World x of his hiding spot when the mode is `cover`. */
  coverX = 0;

  private stuckFor = 0;
  private prone = false;
  private bubble?: Phaser.GameObjects.Text;
  private bubbleTimer?: Phaser.Time.TimerEvent;
  private readonly label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, HELPER_SHEET, helperFrame('idle'));
    this.setTint(HELPER_TINT);
    wearGear(this, 1);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.player - 1);
    this.body.setSize(BODY.width, BODY.height, false);
    this.body.setOffset(
      (HELPER_FRAME.width - BODY.width) / 2,
      HELPER_FRAME.height - 1 - BODY.height,
    );
    this.body.setMaxVelocity(RUN_SPEED, 900);
    this.placeFeetAt(x, y + GAME.TILE_SIZE / 2);
    this.play(helperAnim('idle'));

    this.label = scene.add
      .text(x, y, HELPER_NAME, { fontFamily: GAME.FONT, fontSize: '11px', color: '#bfe3ff' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.player - 1)
      .setShadow(0, 1, '#000000aa', 2);

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.label.destroy();
      this.bubble?.destroy();
      this.bubbleTimer?.remove();
    });
  }

  /** Move so his feet rest at `feetY`. */
  placeFeetAt(x: number, feetY: number): void {
    const feetBelowCentre = this.body.offset.y + this.body.height - this.displayOriginY;
    this.body.reset(x, feetY - feetBelowCentre);
  }

  /**
   * Show a short line over his head for a few seconds. With `radio`, a line
   * said while he is off-screen (in his hiding spot) comes over the radio as
   * a toast instead, so the hero still hears it.
   */
  shout(text: string, ms = 2600, radio = false): void {
    if (!this.scene.cameras.main.worldView.contains(this.x, this.y)) {
      if (radio) bus.emit('toast', { text: `${HELPER_NAME} (radio): ${text}` });
      return;
    }
    this.bubble?.destroy();
    this.bubbleTimer?.remove();
    this.bubble = this.scene.add
      .text(this.x, this.y - 40, text, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#0d1117',
        backgroundColor: '#e8f4ff',
        padding: { x: 7, y: 5 },
        align: 'center',
        wordWrap: { width: 210 },
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.effects);
    this.bubbleTimer = this.scene.time.delayedCall(ms, () => {
      this.bubble?.destroy();
      this.bubble = undefined;
    });
  }

  /**
   * Stand still on the spot (kneel if in cover). Used while story dialogue is
   * up: physics is paused then, so the follow brain would think he is airborne.
   */
  holdStill(): void {
    this.body.setVelocityX(0);
    if (this.prone) {
      this.anims.stop();
      this.setFrame(helperFrame('crawl'));
    } else {
      this.play(helperAnim(this.mode === 'cover' ? 'kneel' : 'idle'), true);
    }
    this.syncText();
  }

  /** Run the follow / cover brain. Called by the director every frame. */
  tick(delta: number, target: HeroInfo): void {
    const scene = this.scene as GameScene;
    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down || this.body.touching.down;
    const dx = target.x - this.x;
    const distance = Math.hypot(dx, target.y - this.y);

    // Lost: fell in the river, or the hero sprang somewhere he cannot follow.
    if (
      this.mode === 'follow' &&
      target.grounded &&
      (distance > LOST_DISTANCE || this.y > scene.level.heightPx || this.stuckFor > STUCK_MS)
    ) {
      this.catchUp(target);
      return;
    }

    // Crawl when the hero crawls nearby, and stay flat while there is rock
    // overhead (never stand up inside the crawlspace).
    const heroCrawlingNear =
      target.prone && Math.abs(dx) < 260 && Math.abs(target.feetY - this.body.bottom) < 24;
    this.setProne(
      onGround && (this.roofOverhead() || (this.mode === 'follow' && heroCrawlingNear)),
    );

    let speed = 0;
    if (this.mode === 'cover') {
      const toCover = this.coverX - this.x;
      if (Math.abs(toCover) > 10) speed = Math.sign(toCover) * RUN_SPEED;
    } else if (this.mode === 'follow') {
      const gap = Math.abs(dx);
      if (gap > FOLLOW_GAP) speed = Math.sign(dx) * (gap > 200 ? RUN_SPEED : WALK_SPEED);
    }
    if (this.prone && speed !== 0) speed = Math.sign(speed) * CRAWL_SPEED;

    this.body.setVelocityX(approach(this.body.velocity.x, speed, ACCEL * dt));
    if (speed !== 0) this.setFlipX(speed < 0);
    else if (this.mode !== 'cover') this.setFlipX(dx < 0);

    // Hop over walls and gaps, and up to ledges the hero is standing on.
    if (onGround && speed !== 0 && !this.prone) {
      const dir = Math.sign(speed);
      const wall = dir < 0 ? this.body.blocked.left : this.body.blocked.right;
      const aheadX = this.x + dir * (BODY.width / 2 + 10);
      const gapAhead = !scene.level.isSolidAt(aheadX, this.body.bottom + 4);
      const heroAbove = target.feetY < this.body.bottom - 40 && Math.abs(dx) < 160;
      if (wall || heroAbove || (gapAhead && this.mode === 'follow' && Math.abs(dx) > FOLLOW_GAP)) {
        this.body.setVelocityY(-JUMP_VELOCITY);
      }
    }

    // Crawling behind the hero is slow, not stuck.
    const tryingToMove = !this.prone && speed !== 0 && Math.abs(this.body.velocity.x) < 20;
    this.stuckFor = tryingToMove ? this.stuckFor + delta : 0;

    // Hiding: once in place, tuck in behind the props in front of him.
    const hidden = this.mode === 'cover' && speed === 0 && onGround;
    this.setDepth(hidden ? HIDE_DEPTH : DEPTH.player - 1);

    this.animate(onGround, speed);
    this.syncText();
  }

  /** Solid tile above head height anywhere over his body? */
  private roofOverhead(): boolean {
    const level = (this.scene as GameScene).level;
    const headY = this.body.bottom - BODY.height + 4;
    const half = BODY.width / 2 + 6;
    return level.isSolidAt(this.x - half, headY) || level.isSolidAt(this.x + half, headY);
  }

  /** Switch between standing and lying flat, keeping the feet in place. */
  private setProne(prone: boolean): void {
    if (prone === this.prone) return;
    this.prone = prone;
    const feetY = this.body.bottom;
    if (prone) {
      this.body.setSize(PRONE_BODY.width, PRONE_BODY.height, false);
      this.body.setOffset(
        (HELPER_FRAME.width - PRONE_BODY.width) / 2,
        PRONE_BODY.bottom - PRONE_BODY.height,
      );
    } else {
      this.body.setSize(BODY.width, BODY.height, false);
      this.body.setOffset(
        (HELPER_FRAME.width - BODY.width) / 2,
        HELPER_FRAME.height - 1 - BODY.height,
      );
    }
    this.placeFeetAt(this.x, feetY);
  }

  private catchUp(target: HeroInfo): void {
    this.stuckFor = 0;
    // Arrive lying flat if the hero is crawling: never standing inside rock.
    this.setProne(target.prone);
    const x = target.x - target.facing * 44;
    this.body.setVelocity(0, 0);
    this.placeFeetAt(x, target.feetY);
    this.setAlpha(0);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 260 });
    this.syncText();
  }

  private animate(onGround: boolean, speed: number): void {
    if (this.prone) {
      if (Math.abs(this.body.velocity.x) > 10) this.play(helperAnim('crawl'), true);
      else {
        this.anims.stop();
        this.setFrame(helperFrame('crawl'));
      }
      return;
    }
    if (!onGround) {
      // Pose follows the motion: rising, top of the arc, falling.
      const vy = this.body.velocity.y;
      const frame = vy < -140 ? JUMP_FRAMES.rise : vy > 140 ? JUMP_FRAMES.fall : JUMP_FRAMES.peak;
      this.anims.stop();
      this.setFrame(helperFrame('jump', frame));
      return;
    }
    let anim: HelperAnim;
    if (this.mode === 'cover' && speed === 0) anim = 'kneel';
    else if (Math.abs(this.body.velocity.x) > 200) anim = 'run';
    else if (Math.abs(this.body.velocity.x) > 15) anim = 'walk';
    else anim = 'idle';
    this.play(helperAnim(anim), true);
  }

  private syncText(): void {
    this.label.setPosition(this.x, this.body.bottom + 2);
    this.bubble?.setPosition(this.x, this.body.top - 8);
  }
}
