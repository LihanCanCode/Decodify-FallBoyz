import type Phaser from 'phaser';
import type { Player } from '@/entities/Player';
import type { LevelManager } from '@/systems/LevelManager';
import type { Combat } from '@/level4/Combat';

export type HitKind = 'bullet' | 'knife' | 'blast';

/** Anything the hero can damage: soldiers and the boss. */
export interface Damageable {
  x: number;
  y: number;
  alive: boolean;
  /** Returns false when the hit was blocked (shield, too high, invulnerable). */
  damage(amount: number, fromX: number, kind: HitKind): boolean;
}

/** What enemies and systems may use from the Level 4 scene. */
export interface L4Context {
  scene: Phaser.Scene;
  level: LevelManager;
  player: Player;
  combat: Combat;
  hurtHero(amount: number, fromX: number): void;
  toast(text: string): void;
  /** True during cutscenes: enemies hold still and do not attack. */
  frozen(): boolean;
}
