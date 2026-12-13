import { sfx } from '@/systems/Sfx';

/**
 * Procedural background music (Challenge 11). Every track is a short loop
 * played by a tiny Web Audio step sequencer: a chord progression, a bass
 * line, an arpeggio and a drum pattern. No audio files, so nothing can fail
 * to load, and it all runs through the Sfx master gain, so `M` mutes it too.
 *
 * Usage: `music.play('siege')`, `music.play(null)` for silence,
 * `music.duck(true)` to lower it (pause menu).
 */

export interface Track {
  /** Tempo in beats per minute. One step is a sixteenth note. */
  bpm: number;
  /** One chord per bar, as MIDI note numbers, root first. */
  chords: number[][];
  /** 16 steps: `x` root, `o` root an octave up, `5` the fifth, `.` rest. */
  bass: string;
  /** 16 steps: a digit picks a chord tone (wrapping up an octave), `.` rest. */
  arp: string;
  /** Semitones added to the arpeggio (12 = one octave up). */
  arpOctave: number;
  /** Arpeggio waveform. */
  lead: OscillatorType;
  kick: string;
  snare: string;
  hat: string;
  /** Sustained chord pad under the bar. */
  pad: boolean;
  /** Overall loudness, 0..1. */
  volume: number;
}

/** One loop per mood. Chords are written root-position, around middle C. */
export const TRACKS = {
  /** Main menu: "Homecoming". Slow, hopeful D minor. */
  menu: {
    bpm: 88,
    chords: [
      [50, 53, 57],
      [46, 50, 53],
      [53, 57, 60],
      [48, 52, 55],
    ],
    bass: 'x.......x...o...',
    arp: '0..2..1..2..0.1.',
    arpOctave: 12,
    lead: 'triangle',
    kick: 'x.......x.......',
    snare: '................',
    hat: '....x.......x...',
    pad: true,
    volume: 0.9,
  },
  /** Level 1, morning jungle: light and bouncy A minor. */
  jungle: {
    bpm: 112,
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ],
    bass: 'x..x..x.x..x..o.',
    arp: '0.1.2.1.0.1.2.1.',
    arpOctave: 12,
    lead: 'square',
    kick: 'x...x...x...x...',
    snare: '........x.......',
    hat: '..x...x...x...x.',
    pad: false,
    volume: 0.7,
  },
  /** Level 2 forest walk, afternoon: a steady field march in G minor. */
  march: {
    bpm: 100,
    chords: [
      [55, 58, 62],
      [51, 55, 58],
      [46, 50, 53],
      [53, 57, 60],
    ],
    bass: 'x...x...x...x...',
    arp: '0...1...2...1...',
    arpOctave: 12,
    lead: 'triangle',
    kick: 'x.......x.......',
    snare: '....x.x.....x.xx',
    hat: '..x...x...x...x.',
    pad: true,
    volume: 0.8,
  },
  /** Level 2 siege: driving E minor battle loop. */
  siege: {
    bpm: 124,
    chords: [
      [52, 55, 59],
      [48, 52, 55],
      [45, 48, 52],
      [47, 51, 54],
    ],
    bass: 'x.x.x.x.x.x.x.o.',
    arp: '0.2.1.2.0.2.1.2.',
    arpOctave: 12,
    lead: 'square',
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '.x.x.x.x.x.x.x.x',
    pad: false,
    volume: 0.65,
  },
  /** Level 3 at dawn: urgent C minor chase for the gunship fight. */
  gunship: {
    bpm: 138,
    chords: [
      [48, 51, 55],
      [44, 48, 51],
      [46, 50, 53],
      [43, 47, 50],
    ],
    bass: 'xx.xx.xx.x.xx.x.',
    arp: '0.1.2.0.1.2.0.1.',
    arpOctave: 12,
    lead: 'sawtooth',
    kick: 'x..x..x.x..x..x.',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    pad: false,
    volume: 0.55,
  },
  /** Level 4 at night: dark, slow F minor for the commander's den. */
  finale: {
    bpm: 78,
    chords: [
      [53, 56, 60],
      [49, 53, 56],
      [46, 49, 53],
      [48, 52, 55],
    ],
    bass: 'x.......x.....o.',
    arp: '0...2...1...2...',
    arpOctave: 12,
    lead: 'triangle',
    kick: 'x.........x.....',
    snare: '........x.......',
    hat: '................',
    pad: true,
    volume: 0.85,
  },
} satisfies Record<string, Track>;

export type TrackName = keyof typeof TRACKS;

export interface StepEvents {
  bass?: number;
  arp?: number;
  pad?: number[];
  kick: boolean;
  snare: boolean;
  hat: boolean;
}

/**
 * What a track plays on a given step (pure, so it is unit-tested).
 * `step` counts sixteenth notes from the start of the loop.
 */
export function stepEvents(track: Track, step: number): StepEvents {
  const bar = Math.floor(step / 16) % track.chords.length;
  const s = step % 16;
  const chord = track.chords[bar];
  const root = chord[0];
  // Bass sits two octaves below the chord, kept in a low register.
  let bassRoot = root - 24;
  while (bassRoot < 33) bassRoot += 12;

  const events: StepEvents = {
    kick: track.kick[s] === 'x',
    snare: track.snare[s] === 'x',
    hat: track.hat[s] === 'x',
  };
  const b = track.bass[s];
  if (b === 'x') events.bass = bassRoot;
  else if (b === 'o') events.bass = bassRoot + 12;
  else if (b === '5') events.bass = bassRoot + 7;

  const a = track.arp[s];
  if (a >= '0' && a <= '9') {
    const i = Number(a);
    events.arp = chord[i % chord.length] + 12 * Math.floor(i / chord.length) + track.arpOctave;
  }
  if (track.pad && s === 0) events.pad = chord;
  return events;
}

export function midiToHz(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

/** How far ahead notes are scheduled, seconds. */
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
/** Music sits under the sound effects. */
const BASE_GAIN = 0.5;
const DUCKED = 0.3;
/** How far `swell` lifts the music. */
const SWELL_BOOST = 1.8;

class Music {
  current: TrackName | null = null;
  private gain: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private ducked = false;
  private noiseBuffer: AudioBuffer | null = null;

  /** Switch to a track (crossfading), or `null` for silence. Same track: no-op. */
  play(name: TrackName | null): void {
    if (name === this.current) return;
    this.stop();
    if (!name) return;
    const out = sfx.output();
    if (!out) return;
    const { ctx } = out;
    this.current = name;
    this.gain = ctx.createGain();
    this.gain.gain.setValueAtTime(0, ctx.currentTime);
    this.gain.gain.linearRampToValueAtTime(this.level(), ctx.currentTime + 1.2);
    this.gain.connect(out.out);
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  /** Fade out and stop. */
  stop(fadeS = 0.5): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.current = null;
    const gain = this.gain;
    this.gain = null;
    const out = sfx.output();
    if (!gain || !out) return;
    const t = out.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fadeS);
    setTimeout(() => gain.disconnect(), (fadeS + 0.2) * 1000);
  }

  /** Lift the music for a moment (a flag going up), then settle back. */
  swell(durationS = 2.6): void {
    const out = sfx.output();
    if (!this.gain || !out) return;
    const t = out.ctx.currentTime;
    const base = this.level();
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setValueAtTime(base, t);
    this.gain.gain.linearRampToValueAtTime(base * SWELL_BOOST, t + 0.5);
    this.gain.gain.linearRampToValueAtTime(base, t + durationS);
  }

  /** Lower the music (e.g. while paused) or bring it back. */
  duck(on: boolean): void {
    this.ducked = on;
    const out = sfx.output();
    if (!this.gain || !out) return;
    this.gain.gain.setTargetAtTime(this.level(), out.ctx.currentTime, 0.15);
  }

  private level(): number {
    const track = this.current ? TRACKS[this.current] : null;
    return (track?.volume ?? 1) * BASE_GAIN * (this.ducked ? DUCKED : 1);
  }

  private tick(): void {
    const out = sfx.output();
    if (!out || !this.current || !this.gain) return;
    const { ctx } = out;
    const track: Track = TRACKS[this.current];
    const stepS = 60 / track.bpm / 4;
    // A background tab throttles timers: skip ahead instead of bursting notes.
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD_S) {
      this.schedule(ctx, track, stepEvents(track, this.step), this.nextTime, stepS);
      this.nextTime += stepS;
      this.step += 1;
    }
  }

  private schedule(
    ctx: AudioContext,
    track: Track,
    ev: StepEvents,
    t: number,
    stepS: number,
  ): void {
    const dest = this.gain;
    if (!dest) return;
    if (ev.bass !== undefined)
      this.voice(ctx, dest, ev.bass, t, stepS * 1.8, 'triangle', 0.24, 700);
    if (ev.arp !== undefined) {
      const loud = track.lead === 'triangle' ? 0.11 : 0.05;
      this.voice(ctx, dest, ev.arp, t, stepS * 1.5, track.lead, loud, 2600);
    }
    if (ev.pad) {
      const bar = stepS * 16;
      for (const note of ev.pad) {
        for (const detune of [-6, 6]) this.pad(ctx, dest, note, detune, t, bar);
      }
    }
    if (ev.kick) this.kick(ctx, dest, t);
    if (ev.snare) this.noiseHit(ctx, dest, t, 0.12, 'highpass', 1500, 0.16);
    if (ev.hat) this.noiseHit(ctx, dest, t, 0.03, 'highpass', 7000, 0.05);
  }

  private voice(
    ctx: AudioContext,
    dest: AudioNode,
    note: number,
    t: number,
    len: number,
    type: OscillatorType,
    vol: number,
    cutoff: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToHz(note), t);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(filter).connect(env).connect(dest);
    osc.start(t);
    osc.stop(t + len + 0.02);
  }

  private pad(
    ctx: AudioContext,
    dest: AudioNode,
    note: number,
    detune: number,
    t: number,
    len: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(note), t);
    osc.detune.value = detune;
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.018, t + 0.35);
    env.gain.setValueAtTime(0.018, t + len - 0.3);
    env.gain.linearRampToValueAtTime(0.0001, t + len);
    osc.connect(filter).connect(env).connect(dest);
    osc.start(t);
    osc.stop(t + len + 0.05);
  }

  private kick(ctx: AudioContext, dest: AudioNode, t: number): void {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    env.gain.setValueAtTime(0.45, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(env).connect(dest);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  private noiseHit(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    len: number,
    type: BiquadFilterType,
    cutoff: number,
    vol: number,
  ): void {
    if (!this.noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 0.25);
      this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = this.noiseBuffer;
    filter.type = type;
    filter.frequency.value = cutoff;
    env.gain.setValueAtTime(vol, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(filter).connect(env).connect(dest);
    src.start(t);
    src.stop(t + len + 0.02);
  }
}

export const music = new Music();
