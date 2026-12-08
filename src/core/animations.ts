import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));
  // each hero sheet gets its own keys: `player-run`, `pknife-run`, ...
  const create = (s: Phaser.Scene, key: string, f: Phaser.Types.Animations.AnimationFrame[], rate: number, repeat: number) =>
    createAnim(s, key.replace(/^player-/, `${spec.animPrefix}-`), f, rate, repeat);

  create(scene, 'player-idle', frames(spec.anims.idle), 6, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 12, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 1, 0);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 12, 0);
  create(scene, 'player-die', frames(spec.anims.die), 9, 0);
  create(scene, 'player-shoot', frames(spec.anims.shoot), 16, -1);
  create(scene, 'player-crouch', frames(spec.anims.crouch), 1, 0);
  create(scene, 'player-crouch-shoot', frames(spec.anims.crouchShoot), 16, -1);
  create(scene, 'player-crawl', frames(spec.anims.crawl), 10, -1);
  create(scene, 'player-walk', frames(spec.anims.walk), 10, -1);
  create(scene, 'player-strike', frames(spec.anims.strike), 18, 0);
  create(scene, 'player-aim', frames(spec.anims.aim), 1, 0);
  if (spec.anims.crouchStrike) create(scene, 'player-crouch-strike', frames(spec.anims.crouchStrike), 14, 0);

  createAnim(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );
}

function createAnim(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
