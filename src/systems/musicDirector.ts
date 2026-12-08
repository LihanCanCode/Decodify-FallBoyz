import Phaser from 'phaser';
import { SCENES } from '@/config/game';
import { gameState } from '@/systems/GameState';
import { music } from '@/systems/Music';
import { trackForScene } from '@/systems/musicMap';
import { sfx } from '@/systems/Sfx';

/**
 * Wires music to the game in one place, so no level scene needs to know
 * about it: every time a scene starts, the matching track plays (see
 * `musicMap.ts`); the pause menu ducks the music while it is open.
 */
export function installMusicDirector(game: Phaser.Game): void {
  sfx.unlockOnFirstGesture();
  for (const scene of game.scene.getScenes(false)) {
    const key = scene.scene.key;
    scene.events.on(Phaser.Scenes.Events.CREATE, () => {
      if (key === SCENES.PAUSE) {
        music.duck(true);
        return;
      }
      const levelId =
        (scene as { levelDef?: { id?: string } }).levelDef?.id ?? gameState.currentLevelId;
      const track = trackForScene(key, levelId);
      if (track !== undefined) music.play(track);
    });
    if (key === SCENES.PAUSE) {
      scene.events.on(Phaser.Scenes.Events.SHUTDOWN, () => music.duck(false));
    }
  }
}
