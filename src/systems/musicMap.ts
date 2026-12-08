import type { TrackName } from '@/systems/Music';

/**
 * Which music plays in which scene (pure, so it is unit-tested).
 *
 * Returns a track, `null` for silence (scenes with their own sound design),
 * or `undefined` to leave the current music playing (overlays like the HUD).
 */
export function trackForScene(sceneKey: string, levelId?: string): TrackName | null | undefined {
  switch (sceneKey) {
    case 'Title':
      return 'menu';
    case 'Game':
      // Level 3 (Labib) runs in the main game scene at dawn; Level 1 in the jungle.
      return levelId === 'labib' ? 'gunship' : 'jungle';
    case 'Level2Walk':
      return 'march';
    case 'Siege':
      return 'siege';
    case 'Level4':
      return 'finale';
    case 'Intro':
    case 'Ending':
      return null;
    default:
      return undefined;
  }
}
