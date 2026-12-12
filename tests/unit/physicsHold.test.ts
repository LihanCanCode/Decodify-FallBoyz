import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import { holdPhysics, isHeld, releasePhysics } from '@/systems/physicsHold';

function fakeWorld() {
  const world = {
    isPaused: false,
    pause() {
      world.isPaused = true;
    },
    resume() {
      world.isPaused = false;
    },
  };
  return world as typeof world & Phaser.Physics.Arcade.World;
}

describe('physics hold', () => {
  it('pauses on hold and resumes on release', () => {
    const world = fakeWorld();
    holdPhysics(world, 'hit-stop');
    expect(world.isPaused).toBe(true);
    releasePhysics(world, 'hit-stop');
    expect(world.isPaused).toBe(false);
  });

  it('keeps the world paused until every hold is released', () => {
    const world = fakeWorld();
    holdPhysics(world, 'story');
    holdPhysics(world, 'hit-stop');
    releasePhysics(world, 'hit-stop');
    expect(world.isPaused).toBe(true);
    expect(isHeld(world, 'story')).toBe(true);
    releasePhysics(world, 'story');
    expect(world.isPaused).toBe(false);
  });

  it('ignores a release it never held', () => {
    const world = fakeWorld();
    holdPhysics(world, 'story');
    releasePhysics(world, 'hit-stop');
    expect(world.isPaused).toBe(true);
  });
});
