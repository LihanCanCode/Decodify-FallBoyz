import { bus } from '@/core/EventBus';

/**
 * Run state that must survive a scene restart: lives, health, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
/** Health of the hero in every on-foot level. Hits drain it; an empty bar costs a life. */
export const MAX_HP = 100;
/** Health a hit takes, shared by every level built on the shared scene. */
export const DAMAGE = { bullet: 25, strike: 30, touch: 20, blast: 40 } as const;
/** Health a medkit gives back, in every level that has them. */
export const MEDKIT_HP = 35;

class GameState {
  lives = 3;
  /** Current health, 0..MAX_HP. Refilled at the start of a level and after each lost life. */
  hp = MAX_HP;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  /** Grenades carried. Kept across deaths within a level, reset on a fresh start. */
  grenades = 0;
  /**
   * Story progress inside the current level ("gunner-down", "ridge-seen"...).
   * Survives deaths so a beaten boss stays beaten; cleared on a fresh start.
   */
  flags = new Set<string>();
  /** Where to respawn after a death, if a checkpoint was reached. */
  checkpoint: { levelId: string; x: number; feetY: number } | null = null;

  startRun(levelId: string): void {
    this.checkpoint = null;
    this.lives = 3;
    this.hp = MAX_HP;
    this.coins = 0;
    this.score = 0;
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
  }

  /** A fresh attempt at a level: no checkpoint, no grenades, no story flags. */
  freshLevel(): void {
    this.checkpoint = null;
    this.flags.clear();
    this.setGrenades(0);
  }

  saveCheckpoint(levelId: string, x: number, feetY: number): boolean {
    const cp = this.checkpoint;
    if (cp && cp.levelId === levelId && cp.x >= x) return false;
    this.checkpoint = { levelId, x, feetY };
    return true;
  }

  setGrenades(count: number): void {
    this.grenades = Math.max(0, count);
    bus.emit('grenades:changed', { grenades: this.grenades });
  }

  addGrenade(count = 1): void {
    this.setGrenades(this.grenades + count);
  }

  /** Spend one grenade. Returns false when there are none. */
  useGrenade(): boolean {
    if (this.grenades <= 0) return false;
    this.setGrenades(this.grenades - 1);
    return true;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  setHp(hp: number): void {
    this.hp = Math.max(0, Math.min(MAX_HP, hp));
    bus.emit('hp:changed', { hp: this.hp, max: MAX_HP });
  }

  /** A hit on the hero. Returns true while he still has health left. */
  damage(amount: number): boolean {
    this.setHp(this.hp - amount);
    return this.hp > 0;
  }

  heal(amount: number): void {
    this.setHp(this.hp + amount);
  }

  healFull(): void {
    this.setHp(MAX_HP);
  }

  /** Back to full lives (checkpoints do this, the level is long). */
  refillLives(): void {
    if (this.lives >= 3) return;
    this.lives = 3;
    bus.emit('lives:changed', { lives: this.lives });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.hp = MAX_HP;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.grenades = 0;
    this.flags.clear();
    this.checkpoint = null;
  }
}

export const gameState = new GameState();
