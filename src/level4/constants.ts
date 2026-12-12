/** Scene keys and tuning for the final stage. */

export const L4_SCENES = {
  level: 'Level4',
  ending: 'Ending',
} as const;

export const HERO = {
  maxHp: 100,
  grenades: 6,
  maxGrenades: 9,
  knifeDamage: 3,
  knifeRange: 58,
  knifeCooldownMs: 380,
  grenadeCooldownMs: 450,
} as const;

/** Damage dealt to the hero. */
export const HURT = {
  bullet: 9,
  knife: 15,
  bomb: 24,
  spike: 30,
  shove: 18,
  bossBullet: 8,
  bossCharge: 26,
  bossTouch: 12,
  bombTimer: 40,
  bossSlash: 22,
  /** A pressure mine underfoot. */
  mine: 45,
} as const;

export const BLAST = {
  /** Explosion radius in px. */
  radius: 92,
  grenadeDamage: 4,
  grenadeBossDamage: 7,
} as const;

/** Tiles: column where each checkpoint respawns the hero. */
export const CHECKPOINTS = [4, 52, 100, 147] as const;

export const ARENA = { left: 147, right: 185, cageCol: 181 } as const;
/** Ambush lock: exactly one screen wide (30 tiles), so the camera can sit still. */
export const AMBUSH = { triggerCol: 106, left: 98, right: 128 } as const;

export const BOSS = {
  hp: 110,
  revivedHp: 140,
  scale: 1.15,
  walkSpeed: 90,
  chargeSpeed: 560,
} as const;

export const CODE_TIME_S = 45;
