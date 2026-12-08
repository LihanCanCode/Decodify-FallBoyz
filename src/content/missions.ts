import { SHEETS, frameOf } from '@/content/characters';
import { PLAYER_SPEC } from '@/content/player';
import { CAPTIVE_TINTS, CAST } from '@/content/story';
import { bus } from '@/core/EventBus';
import { Mine } from '@/entities/combat/Mine';
import { Captive } from '@/entities/combat/Captive';
import type { Gate } from '@/entities/combat/Gate';
import type { Gunner } from '@/entities/enemies/Gunner';
import { Cutscene } from '@/systems/Cutscene';
import { gameState } from '@/systems/GameState';
import { sfx } from '@/systems/Sfx';
import { MashMeter } from '@/ui/MashMeter';
import type { Speaker } from '@/ui/DialogueBox';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Level story scripts. A level's `trigger` objects name an event; when the
 * hero walks into one, `onTrigger(event)` runs here. Objects the script needs
 * are looked up by their `"id"` in the level JSON.
 */
export interface Mission {
  onTrigger(event: string): void;
}

const CAPTIVE = CAST.captives[0];

// the hero portrait is the unarmed soldier the player controls
const HERO: Speaker = { name: CAST.hero, sheet: PLAYER_SPEC.texture, frame: PLAYER_SPEC.anims.idle[0] ?? 0, color: '#9be07a' };
const FRIEND: Speaker = {
  name: CAPTIVE,
  sheet: SHEETS.heroUnarmed,
  frame: frameOf('hurt', 1),
  color: '#ffd166',
  tint: CAPTIVE_TINTS[0],
};
/** Tanvir once he is free: on his feet, no ropes. */
const FRIEND_FREE: Speaker = { ...FRIEND, frame: frameOf('idle') };
const SERGEANT: Speaker = {
  name: `${CAST.enemyFaction} Sergeant`,
  sheet: SHEETS.enemy,
  frame: frameOf('idle'),
  color: '#ff6b81',
  tint: 0xffd0c8,
};

/** Story flags (kept across deaths in the same attempt). */
const FLAG = {
  ridgeSeen: 'ridge-seen',
  gunnerDown: 'gunner-down',
  mineDefused: 'mine-defused',
} as const;

/**
 * Level 1, Boga Lake Minefield:
 *   ridge        a sergeant with the only rifle holds Tanvir on a tower;
 *                grenades are the only way to reach him
 *   (defeated)   Tanvir is freed and opens the gate
 *   hidden-mine  a pressure mine clicks under the hero right at the end;
 *                mash R to jam it
 */
class RiverMission implements Mission {
  private busy = false;

  constructor(private readonly scene: GameScene) {
    const gunner = scene.level.find<Gunner>('gunner');
    gunner?.once('defeated', () => void this.gunnerDown());
    // respawning after the rescue: Tanvir is still with you
    if (gameState.flags.has(FLAG.gunnerDown)) {
      const hero = scene.player;
      Captive.companion(scene, hero.x - 40, hero.body.bottom, CAPTIVE);
    }
  }

  onTrigger(event: string): void {
    if (this.busy) return;
    if (event === 'ridge') void this.run(() => this.ridge());
    if (event === 'hidden-mine') void this.run(() => this.hiddenMine());
  }

  private async run(script: () => Promise<void>): Promise<void> {
    this.busy = true;
    try {
      await script();
    } finally {
      this.busy = false;
    }
  }

  /* ---------------------------------------------------------- the ridge */

  private async ridge(): Promise<void> {
    const scene = this.scene;
    const gunner = scene.level.find<Gunner>('gunner');
    if (!gunner || !gunner.alive || gameState.flags.has(FLAG.gunnerDown)) return;

    const cs = new Cutscene(scene, 'bottom');
    const firstTime = !gameState.flags.has(FLAG.ridgeSeen);
    gameState.flags.add(FLAG.ridgeSeen);

    await cs.begin();
    await cs.pan(gunner.x - 60, gunner.y + 60, firstTime ? 1100 : 500);
    if (firstTime) {
      await cs.say(SERGEANT, 'Well, well. The one that crawled out of the wreck.');
      await cs.say(FRIEND, `${CAST.hero}! Up here! He has a rifle and you can't climb to him!`);
      await cs.say(SERGEANT, 'Come closer, soldier. I have a bullet with your name on it.');
      await cs.pan(scene.player.x + 80, scene.player.y - 40, 700);
      await cs.say(HERO, 'No gun, no way up... but I picked up a few of these.');
    } else {
      await cs.say(SERGEANT, 'Back for more?');
    }
    await cs.end();
    gunner.activate();
    bus.emit('toast', {
      text:
        gameState.grenades > 0
          ? 'Tap G to lob a grenade up at him. Keep moving: watch for his red laser!'
          : 'Out of grenades! Grab some from the supply crate behind you.',
    });
  }

  private async gunnerDown(): Promise<void> {
    const scene = this.scene;
    gameState.flags.add(FLAG.gunnerDown);
    gameState.addScore(1000);
    // rounds already in the air are gone with him
    scene.groups.enemyBullets.clear(true, true);
    const captive = scene.level.find<Captive>('captive');
    const gate = scene.level.find<Gate>('gate');

    // let the explosion breathe before the camera moves
    await new Promise((r) => scene.time.delayedCall(900, r));
    if (scene.player.dead) return;
    this.busy = true;

    const cs = new Cutscene(scene, 'bottom');
    await cs.begin();
    if (captive) {
      await cs.pan(captive.x - 40, captive.y + 60, 800);
      captive.free();
      sfx.pickup();
      await cs.say(FRIEND_FREE, `You got him! I knew you'd come, ${CAST.hero}.`);
      await cs.say(FRIEND_FREE, "The gate rope is up here. Hold on, I'll pull it!");
    }
    if (gate) {
      await cs.pan(gate.x, gate.y, 600);
      gate.open();
      sfx.explosion(0.4);
      await cs.wait(900);
    }
    await cs.say(HERO, `Stay close, ${CAPTIVE}. Three more of ours are still out there.`);
    if (captive) await cs.say(FRIEND_FREE, "Right behind you. I'll watch your back.");
    captive?.follow();
    await cs.end();
    this.busy = false;
  }

  /* -------------------------------------------------- the hidden mine */

  private async hiddenMine(): Promise<void> {
    const scene = this.scene;
    if (gameState.flags.has(FLAG.mineDefused)) return;
    const player = scene.player;
    const cs = new Cutscene(scene);

    await cs.begin();
    sfx.click();
    const mine = new Mine(scene, player.x, player.body.bottom, false);
    mine.setAlpha(0).setY(mine.y + 8);
    scene.tweens.add({ targets: mine, alpha: 1, y: mine.y - 8, duration: 300 });
    // no camera zoom here: it would scale the dialogue box off the screen
    scene.cameras.main.shake(180, 0.004);
    await cs.pan(player.x, player.y, 600);

    await cs.say(HERO, '...click?');
    await cs.say(HERO, "Don't. Move.");
    await cs.say(FRIEND_FREE, 'Pressure mine! Jam the trigger before it arms. Hit R, fast as you can!');
    cs.hideText();

    const ok = await new MashMeter(scene).run({
      key: 'R',
      title: 'JAM THE TRIGGER! MASH',
      durationMs: 7000,
      perPress: 0.09,
      decayPerSec: 0.15,
    });
    if (!scene.scene.isActive()) return;

    if (ok) {
      mine.disarm();
      gameState.flags.add(FLAG.mineDefused);
      gameState.addScore(500);
      sfx.pickup();
      await cs.say(HERO, '...Phew. That was too close.');
      await cs.end();
      return;
    }

    scene.explode(mine.x, mine.y, 90, true);
    mine.destroy();
    // god mode: the hero survives the blast, so hand control back
    if (!scene.isDying) await cs.end();
  }
}

export function createMission(scene: GameScene): Mission | null {
  if (scene.levelDef.id === '1-1') return new RiverMission(scene);
  return null;
}
