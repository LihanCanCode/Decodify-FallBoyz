/**
 * Tiny Web Audio synth. Every sound is generated, so there are no audio files
 * to license or fail to load. If audio is unavailable every call is a no-op.
 *
 * Usage: `sfx.blip()`, `sfx.explosion()`. Toggle with `sfx.toggleMute()`.
 */

const MUTE_KEY = 'decodify.muted';

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = readMuted();
  private engine: { osc: OscillatorNode; gain: GainNode } | null = null;

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // storage can be blocked (private mode); muting still works this session
    }
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  /** Short UI tick, used by the dialogue typewriter. */
  blip(pitch = 660): void {
    this.tone(pitch, 0.04, 'square', 0.08);
  }

  /** Falling whistle of an incoming rocket. */
  whistle(durationS = 1.2): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(380, ctx.currentTime + durationS);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationS);
    osc.connect(gain).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + durationS);
  }

  /** Big low boom made from filtered noise. */
  explosion(durationS = 1.6): void {
    this.noise(durationS, 900, 0.9);
    this.tone(55, durationS * 0.7, 'sine', 0.6, 30);
  }

  /** Short gunshot crack. */
  shot(): void {
    this.noise(0.12, 2600, 0.35);
  }

  /** High ringing in the ears after the blast. */
  tinnitus(durationS = 3): void {
    this.tone(3200, durationS, 'sine', 0.05);
  }

  /** Continuous engine rumble until `stopEngine()`. */
  startEngine(): void {
    const ctx = this.audio();
    if (!ctx || !this.master || this.engine) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 48;
    gain.gain.value = 0.05;
    osc.connect(gain).connect(this.master);
    osc.start();
    this.engine = { osc, gain };
  }

  stopEngine(): void {
    if (!this.engine || !this.ctx) return;
    const { osc, gain } = this.engine;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    osc.stop(this.ctx.currentTime + 0.3);
    this.engine = null;
  }

  private audio(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private tone(freq: number, durationS: number, type: OscillatorType, volume: number, endFreq?: number): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + durationS);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationS);
    osc.connect(gain).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + durationS);
  }

  private noise(durationS: number, cutoff: number, volume: number): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    const length = Math.floor(ctx.sampleRate * durationS);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export const sfx = new Sfx();
