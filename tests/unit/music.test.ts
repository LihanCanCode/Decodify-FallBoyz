import { describe, expect, it } from 'vitest';
import { midiToHz, stepEvents, TRACKS, type Track } from '@/systems/Music';
import { trackForScene } from '@/systems/musicMap';

const tracks = Object.entries(TRACKS) as [string, Track][];

describe('music tracks', () => {
  it.each(tracks)('%s has well-formed 16-step patterns', (_name, track) => {
    for (const pattern of [track.bass, track.arp, track.kick, track.snare, track.hat]) {
      expect(pattern).toHaveLength(16);
    }
    expect(track.chords.length).toBeGreaterThan(0);
    expect(track.bpm).toBeGreaterThan(40);
    expect(track.volume).toBeGreaterThan(0);
    expect(track.volume).toBeLessThanOrEqual(1);
  });

  it.each(tracks)('%s only plays notes in a sensible range', (_name, track) => {
    for (let step = 0; step < track.chords.length * 16; step++) {
      const ev = stepEvents(track, step);
      if (ev.bass !== undefined) {
        expect(ev.bass).toBeGreaterThanOrEqual(33);
        expect(ev.bass).toBeLessThanOrEqual(60);
      }
      if (ev.arp !== undefined) {
        expect(ev.arp).toBeGreaterThanOrEqual(48);
        expect(ev.arp).toBeLessThanOrEqual(96);
      }
    }
  });

  it('loops: the step after the last bar is the first bar again', () => {
    const track = TRACKS.siege;
    const loop = track.chords.length * 16;
    expect(stepEvents(track, loop)).toEqual(stepEvents(track, 0));
  });

  it('places a pad chord only on the first step of a bar', () => {
    const track = TRACKS.menu;
    expect(stepEvents(track, 0).pad).toEqual(track.chords[0]);
    expect(stepEvents(track, 1).pad).toBeUndefined();
    expect(stepEvents(track, 16).pad).toEqual(track.chords[1]);
  });

  it('converts MIDI notes to frequencies', () => {
    expect(midiToHz(69)).toBeCloseTo(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });
});

describe('trackForScene', () => {
  it('gives every level its own music', () => {
    expect(trackForScene('Title')).toBe('menu');
    expect(trackForScene('Game', '1-1')).toBe('jungle');
    expect(trackForScene('Game', 'labib')).toBe('gunship');
    expect(trackForScene('Level2Walk')).toBe('march');
    expect(trackForScene('Siege')).toBe('siege');
    expect(trackForScene('Level4')).toBe('finale');
  });

  it('stays silent where a scene has its own sound design', () => {
    expect(trackForScene('Intro')).toBeNull();
    expect(trackForScene('Ending')).toBeNull();
  });

  it('leaves the music alone for overlays', () => {
    expect(trackForScene('Hud')).toBeUndefined();
    expect(trackForScene('SiegeHud')).toBeUndefined();
    expect(trackForScene('Result')).toBeUndefined();
  });
});
