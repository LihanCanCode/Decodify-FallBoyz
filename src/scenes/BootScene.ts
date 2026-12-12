import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { registerAnimations } from '@/core/animations';
import { createGameTextures } from '@/core/textures';
import { createJungleTextures } from '@/core/jungleTextures';
import { createCombatTextures } from '@/core/combatTextures';
import { preloadProps } from '@/core/props';
import { KNIFE_SPEC, PLAYER_SPEC, RIFLE_SPEC } from '@/content/player';
import { preloadSoldierSheets, registerSoldierAnimations } from '@/content/characters';
import soldier from '@/content/soldier.json';
import { getLevel, sceneFor } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { buildMainMenu } from '@/menu/MainMenu';
import { INTRO } from '@/content/story';
import { preloadKnifer, registerKniferAnimations } from '@/content/knifer';
import soldierKnife from '@/content/soldier-knife.json';
import { bakeSquadGear } from '@/core/squadSheets';
import { preloadLabib, registerLabib } from '@/levels/labib/assets';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    createJungleTextures(this);
    createCombatTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    this.showProgress();

    // Painted soldier sheets (hero + enemy), sliced by scripts/slice_sprites.py.
    preloadSoldierSheets(this);

    // Level "Labib": the rescued helper's sheet (src/levels/labib/assets.ts).
    preloadLabib(this);

    // Baked props: the minefield warning sign (src/core/props.ts).
    preloadProps(this);

    // The soldier hero. Built from art/hero/soldier-source.png by
    // scripts/build-hero-sheet.py; frame size comes from the same script.
    this.load.spritesheet(PLAYER_SPEC.texture, soldier.image, {
      frameWidth: soldier.frameWidth,
      frameHeight: soldier.frameHeight,
    });

    // The hero with a knife (after the pickup), built by the same script.
    this.load.spritesheet(KNIFE_SPEC.texture, soldierKnife.image, {
      frameWidth: soldierKnife.frameWidth,
      frameHeight: soldierKnife.frameHeight,
    });

    // The Kalnaag Bahini knife fighter, built by the same script.
    preloadKnifer(this);

    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  /** A loading bar, so a first visit over a slow connection is not a black screen. */
  private showProgress(): void {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    const barWidth = 320;
    this.add
      .text(cx, cy - 42, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#f4f8ff',
      })
      .setOrigin(0.5);
    this.add.rectangle(cx, cy + 14, barWidth + 6, 16).setStrokeStyle(2, 0xffd166, 0.9);
    const bar = this.add.rectangle(cx - barWidth / 2, cy + 14, 0, 10, 0xffd166).setOrigin(0, 0.5);
    const label = this.add
      .text(cx, cy + 44, 'Loading 0%', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      bar.width = barWidth * value;
      label.setText(`Loading ${Math.round(value * 100)}%`);
    });
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    bakeSquadGear(this);
    registerAnimations(this, KNIFE_SPEC);
    registerAnimations(this, RIFLE_SPEC);
    registerSoldierAnimations(this);
    registerKniferAnimations(this);
    registerLabib(this);

    // Deep link: `?level=level-2` opens that level directly (handy for testing).
    const direct = getLevel(new URLSearchParams(window.location.search).get('level') ?? '');
    if (direct) {
      gameState.startRun(direct.id);
      this.scene.start(sceneFor(direct), { levelId: direct.id });
      return;
    }
    this.scene.start(SCENES.TITLE);
  }
}

/**
 * Title screen = the main menu. The game name below must stay "DECODIFY"
 * (hackathon rule, checked by `npm run check`); the menu itself is built in
 * src/menu/.
 */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    buildMainMenu(this, {
      title: 'DECODIFY',
      subtitle: INTRO.titleCard,
      tagline: 'Rescue all four. Leave no one behind.',
    });
  }
}
