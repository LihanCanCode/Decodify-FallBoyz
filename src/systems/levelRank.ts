/**
 * Level rank: S / A / B / C from how fast, how accurately and how cleanly a
 * level was played. `levelStats` counts during play; `rankFor` grades it.
 *
 * Each of time, accuracy and damage scores 0-2 points:
 *   time      within par: 2, within 1.5 x par: 1
 *   accuracy  50% or better: 2, 25% or better: 1 (no attacks at all: 1)
 *   damage    50 health or less: 2, 150 or less: 1 (a death costs a full bar)
 * S needs 5+ points and no deaths, A 4+, B 2+, anything less is C.
 */

export type Rank = 'S' | 'A' | 'B' | 'C';

export interface LevelTally {
  /** Time in active play: cutscenes and the pause menu do not count. */
  timeMs: number;
  /** Shots, swings and throws. */
  attacks: number;
  /** Attacks that hurt an enemy (a blast that catches three counts three). */
  hits: number;
  /** Health lost. */
  damageTaken: number;
  deaths: number;
}

export interface RankReport {
  rank: Rank;
  /** 0-6. */
  points: number;
  /** Ready-to-print stat lines for the results screen. */
  lines: string[];
}

/** Par time per level, active play only. */
export const PAR_MS: Readonly<Record<string, number>> = {
  '1-1': 150_000,
  'level-2': 120_000,
  labib: 300_000,
  'level-4': 240_000,
};
const DEFAULT_PAR_MS = 180_000;
/** Health one death is worth when grading damage. */
const DEATH_DAMAGE = 100;

export const RANK_COLORS: Readonly<Record<Rank, string>> = {
  S: '#ffd166',
  A: '#7ef2b0',
  B: '#8fd3ff',
  C: '#c9b8b8',
};

export function emptyTally(): LevelTally {
  return { timeMs: 0, attacks: 0, hits: 0, damageTaken: 0, deaths: 0 };
}

/** Hits per attack, 0..1, or null when the hero never attacked. */
export function accuracyOf(tally: LevelTally): number | null {
  if (tally.attacks <= 0) return null;
  return Math.min(1, tally.hits / tally.attacks);
}

/** 125000 -> "2:05". */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${(total % 60).toString().padStart(2, '0')}`;
}

export function rankFor(levelId: string, tally: LevelTally): RankReport {
  const par = PAR_MS[levelId] ?? DEFAULT_PAR_MS;
  const accuracy = accuracyOf(tally);
  const damage = tally.damageTaken + tally.deaths * DEATH_DAMAGE;

  const timePoints = tally.timeMs <= par ? 2 : tally.timeMs <= par * 1.5 ? 1 : 0;
  const aimPoints = accuracy === null ? 1 : accuracy >= 0.5 ? 2 : accuracy >= 0.25 ? 1 : 0;
  const damagePoints = damage <= 50 ? 2 : damage <= 150 ? 1 : 0;
  const points = timePoints + aimPoints + damagePoints;

  const rank: Rank =
    points >= 5 && tally.deaths === 0 ? 'S' : points >= 4 ? 'A' : points >= 2 ? 'B' : 'C';

  return {
    rank,
    points,
    lines: [
      `Time          ${formatTime(tally.timeMs)}  (par ${formatTime(par)})`,
      `Accuracy      ${accuracy === null ? '--' : `${Math.round(accuracy * 100)}%`}`,
      `Damage taken  ${Math.round(tally.damageTaken)}`,
      `Deaths        ${tally.deaths}`,
    ],
  };
}

/** Counts one attempt at a level. Reset on a fresh start, kept across deaths. */
class LevelStats {
  private tally: LevelTally = emptyTally();

  reset(): void {
    this.tally = emptyTally();
  }

  tick(deltaMs: number): void {
    this.tally = { ...this.tally, timeMs: this.tally.timeMs + deltaMs };
  }

  attack(): void {
    this.tally = { ...this.tally, attacks: this.tally.attacks + 1 };
  }

  hit(): void {
    this.tally = { ...this.tally, hits: this.tally.hits + 1 };
  }

  hurt(amount: number): void {
    this.tally = { ...this.tally, damageTaken: this.tally.damageTaken + Math.max(0, amount) };
  }

  died(): void {
    this.tally = { ...this.tally, deaths: this.tally.deaths + 1 };
  }

  snapshot(): LevelTally {
    return { ...this.tally };
  }
}

export const levelStats = new LevelStats();
