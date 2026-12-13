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
  private rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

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

  /**
   * The audio context and master gain, for other generated audio (the music)
   * to play through the same mute switch. `null` if audio is unavailable.
   */
  output(): { ctx: AudioContext; out: GainNode } | null {
    const ctx = this.audio();
    return ctx && this.master ? { ctx, out: this.master } : null;
  }

  /**
   * Browsers keep audio locked until the player interacts. Resume it on the
   * first key press or click, so music queued before then starts playing.
   */
  unlockOnFirstGesture(): void {
    if (typeof window === 'undefined') return;
    const unlock = () => {
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('pointerdown', unlock);
      this.audio();
    };
    window.addEventListener('keydown', unlock);
    window.addEventListener('pointerdown', unlock);
  }

  /** Player jump: a quick rising boop. */
  jump(): void {
    this.tone(300, 0.09, 'square', 0.08, 560);
  }

  /** Coin: a two-note chime, pitch nudged each time so streaks never drone. */
  coin(): void {
    const ctx = this.audio();
    if (!ctx) return;
    const pitch = 0.94 + Math.random() * 0.14;
    this.tone(988 * pitch, 0.06, 'square', 0.07);
    window.setTimeout(() => this.tone(1319 * pitch, 0.12, 'square', 0.07), 55);
  }

  /** Stomp: a soft thud with a little crunch. */
  stomp(): void {
    this.tone(150, 0.14, 'sine', 0.4, 55);
    this.noise(0.07, 1200, 0.25);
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

  /** Sunrise: a slow, soft major chord that swells in and fades away. */
  dawn(durationS = 7): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    // D major, spread over two octaves.
    for (const [i, freq] of [146.83, 220, 293.66, 369.99, 440].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 1.8 + i * 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationS);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + durationS);
    }
  }

  /** Landmine: the pressure-plate click, then a deep thump and falling dirt. */
  mine(): void {
    this.tone(2400, 0.03, 'square', 0.12);
    window.setTimeout(() => {
      this.tone(42, 0.9, 'sine', 0.7, 24);
      this.noise(1.2, 380, 0.5);
    }, 60);
    window.setTimeout(() => this.noise(0.6, 2600, 0.08), 420);
  }

  /** Flag raised: a short bugle call over a warm swelling chord. */
  flagRaise(): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    // G4, C5, E5, G5: a rising call, the last note held.
    [392, 523.25, 659.25, 783.99].forEach((freq, i) => {
      window.setTimeout(() => this.tone(freq, i === 3 ? 0.7 : 0.16, 'triangle', 0.16), i * 150);
    });
    this.chord([130.81, 196, 261.63, 329.63], 2.8, 0.05);
  }

  /** A captive freed: the rope snaps, then a gentle three-note reunion chime. */
  freed(): void {
    this.noise(0.05, 5000, 0.3);
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      window.setTimeout(() => this.tone(freq, 0.45, 'sine', 0.14), 120 + i * 170);
    });
  }

  /** Several sines that swell in together and fade, e.g. under a fanfare. */
  private chord(freqs: number[], durationS: number, volume: number): void {
    const ctx = this.audio();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + durationS * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationS);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + durationS);
    }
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

  /** Dull thud of a punch or rifle-butt strike landing. */
  punch(): void {
    this.noise(0.09, 700, 0.5);
    this.tone(140, 0.09, 'triangle', 0.35, 70);
  }

  /** Air swish of a strike that hits nothing. */
  swish(): void {
    this.noise(0.08, 3800, 0.12);
  }

  /** Mechanical click: a pin pulled, a pressure plate pressed. */
  click(): void {
    this.tone(1900, 0.03, 'square', 0.25);
    this.tone(900, 0.05, 'square', 0.15);
  }

  /** Short electronic beep, e.g. a mine arming. */
  beep(pitch = 1200): void {
    this.tone(pitch, 0.07, 'sine', 0.18);
  }

  /** Small pickup jingle. */
  pickup(): void {
    this.tone(660, 0.08, 'square', 0.12, 990);
  }

  /** High ringing in the ears after the blast. */
  tinnitus(durationS = 3): void {
    this.tone(3200, durationS, 'sine', 0.05);
  }

  /** Thunder: a sharp crack, then a long rolling rumble. `near` 0..1. */
  thunder(near = 1): void {
    this.noise(0.18, 4000, 0.45 * near);
    this.noise(3.2, 260, 0.9 * (0.5 + near / 2));
    this.tone(42, 2.6, 'sine', 0.35 * near, 28);
  }

  /** Steady rain hiss until `stopRain()`. Fades in and out. */
  startRain(volume = 0.16): void {
    const ctx = this.audio();
    if (!ctx || !this.master || this.rain) return;
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 2.5);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.rain = { src, gain };
  }

  stopRain(fadeS = 3): void {
    if (!this.rain || !this.ctx) return;
    const { src, gain } = this.rain;
    gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, fadeS / 4);
    src.stop(this.ctx.currentTime + fadeS);
    this.rain = null;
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
