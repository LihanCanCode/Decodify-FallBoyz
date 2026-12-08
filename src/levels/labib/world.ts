import type Phaser from 'phaser';
import type { Helicopter, GunshipArena } from './Helicopter';
import type { Helper } from './Helper';
import type { LandingZone, Sandbags } from './landingZone';
import type { CipherTerminal, Gate, IntelPage, Overhang } from './props';

/**
 * Everything the level's objects register so the director can find them once
 * the world is ready. One entry per Game scene run; cleared on shutdown.
 */
export interface LabibWorld {
  helper?: Helper;
  gunship?: { heli: Helicopter; triggerX: number; arena: GunshipArena };
  intel: IntelPage[];
  terminal?: CipherTerminal;
  gates: Map<string, Gate>;
  /** Sandbag cover in the landing zone, left to right. */
  cover: Sandbags[];
  /** The gunship's landing zone (scenery and the helper's hiding spot). */
  lz?: LandingZone;
  /** Rock overhangs with a crouch-height gap under them. */
  overhangs: Overhang[];
}

const worlds = new WeakMap<Phaser.Scene, LabibWorld>();

export function labibWorld(scene: Phaser.Scene): LabibWorld {
  let world = worlds.get(scene);
  if (!world) {
    world = { intel: [], gates: new Map(), cover: [], overhangs: [] };
    worlds.set(scene, world);
  }
  return world;
}

export function clearLabibWorld(scene: Phaser.Scene): void {
  worlds.delete(scene);
}

/**
 * Progress that survives a death restart (but not a fresh start from level
 * select): the furthest checkpoint, the gunship, intel found, the vault.
 */
export type Checkpoint = 'start' | 'arena' | 'afterGunship';

export const memory = {
  checkpoint: 'start' as Checkpoint,
  openingSeen: false,
  gunshipDown: false,
  vaultOpen: false,
  intel: new Set<number>(),
};

export function resetMemory(): void {
  memory.checkpoint = 'start';
  memory.openingSeen = false;
  memory.gunshipDown = false;
  memory.vaultOpen = false;
  memory.intel.clear();
}
