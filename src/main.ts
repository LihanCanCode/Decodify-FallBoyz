import Phaser from 'phaser';
import { music } from '@/systems/Music';
import { installMusicDirector } from '@/systems/musicDirector';
import { sfx } from '@/systems/Sfx';
// Side-effect import: registers every entity type used by level JSON.
import '@/content';

import { GAME } from '@/config/game';
import { TUNING } from '@/config/physics';
import { gameState } from '@/systems/GameState';
import { BootScene, PreloadScene, TitleScene } from '@/scenes/BootScene';
import { GameScene } from '@/scenes/GameScene';
import { HudScene } from '@/scenes/HudScene';
import { IntroScene } from '@/scenes/IntroScene';
import { LevelSelectScene } from '@/scenes/LevelSelectScene';
import { EndingScene } from '@/level4/EndingScene';
import { Level4Scene } from '@/level4/Level4Scene';
import { LabibPuzzleScene } from '@/levels/labib/PuzzleScene';
import { installMobileShell } from '@/ui/mobileShell';
import { PauseScene } from '@/scenes/PauseScene';
import { ResultScene } from '@/scenes/ResultScene';
import { ForestWalkScene, SiegeHud, SiegeScene } from '@/level2';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.WIDTH,
  height: GAME.HEIGHT,
  backgroundColor: '#0d1117',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: TUNING.gravity },
      // Flip this to true to see every collision body. Very useful.
      debug: false,
    },
  },
  scene: [
    BootScene,
    PreloadScene,
    TitleScene,
    IntroScene,
    LevelSelectScene,
    GameScene,
    ForestWalkScene,
    SiegeScene,
    SiegeHud,
    Level4Scene,
    EndingScene,
    HudScene,
    PauseScene,
    ResultScene,
    LabibPuzzleScene,
  ],
};

const game = new Phaser.Game(config);

// Background music follows the active scene (src/systems/musicDirector.ts).
game.events.once(Phaser.Core.Events.READY, () => installMusicDirector(game));
game.events.once(Phaser.Core.Events.READY, () => installMobileShell(game));

// Stop arrows / Space from scrolling the page. Phaser prevents the default
// *after* it has read the key, so scene key handlers still fire.
game.input.keyboard?.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,W,A,S,D,Z');

declare global {
  interface Window {
    /** Exposed for Playwright and for poking at the game in devtools. */
    __DECODIFY__?: Phaser.Game;
    /** Run state (lives, grenades, story flags), for tests and devtools. */
    __DECODIFY_STATE__?: typeof gameState;
    /** Sound and music state, for tests and devtools. */
    __DECODIFY_AUDIO__?: { sfx: typeof sfx; music: typeof music };
  }
}

window.__DECODIFY__ = game;
window.__DECODIFY_STATE__ = gameState;
window.__DECODIFY_AUDIO__ = { sfx, music };

export default game;
