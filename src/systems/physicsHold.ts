import type Phaser from 'phaser';

/**
 * Shared physics pausing. A story beat and a hit-stop can both pause the same
 * world; it only runs again once every reason to hold it has been released,
 * so a hit-stop ending mid-dialogue never sets the world going under it.
 */
type World = Phaser.Physics.Arcade.World;

const holds = new WeakMap<World, Set<string>>();

export function holdPhysics(world: World, reason: string): void {
  const reasons = holds.get(world) ?? new Set<string>();
  reasons.add(reason);
  holds.set(world, reasons);
  world.pause();
}

export function releasePhysics(world: World, reason: string): void {
  const reasons = holds.get(world);
  if (!reasons?.delete(reason)) return;
  if (reasons.size === 0) world.resume();
}

export function isHeld(world: World, reason: string): boolean {
  return holds.get(world)?.has(reason) ?? false;
}
