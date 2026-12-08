import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  // TODO(workshop): add your own theme here (challenge 7).
  jungle: {
    sky: 0x9cc97a,
    hillFar: 0xd8ecb0,
    hillNear: 0x5a8a4e,
    cloud: 0xf2f9c8,
    accent: 0x58c040,
    backdrop: 'jungle',
    tiles: { top: 'tile-rock-top', fill: 'tile-rock', oneway: 'tile-bridge' },
    topDecor: 'jungle-canopy',
    topTrees: 'jungle-palm',
    water: 0x2e8a78,
  },
  // The same rainforest a few hours later: low sun in the west, long amber
  // light, peach haze. Used by level "Labib".
  jungleAfternoon: {
    sky: 0xf0a868,
    hillFar: 0xf2c79a,
    hillNear: 0x8a8a52,
    cloud: 0xffe2bf,
    accent: 0xe8a040,
    backdrop: 'jungle',
    tiles: { top: 'tile-rock-top', fill: 'tile-rock', oneway: 'tile-bridge' },
    topDecor: 'jungle-canopy',
    topTrees: 'jungle-palm',
    water: 0x2f6a68,
    light: {
      sky: [0x6d8cc2, 0xf0a868, 0xffd99e],
      sun: { x: 210, y: 190, radius: 40, color: 0xfff0c0 },
      trees: [0xf0c39a, 0xc2ad74, 0x8c8a54],
      haze: 0xffc48a,
      beams: 0xffb060,
      beamAngle: -40,
      pollen: 0xffcf80,
      mist: 0xffd0a8,
      grade: 0xffe0bc,
    },
  },
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
