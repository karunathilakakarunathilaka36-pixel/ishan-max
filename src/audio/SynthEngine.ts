import type {EqSettings, SynthConfig} from '../types/music';

/**
 * Full-volume, studio-mastered polyphonic Web Audio API engine supporting:
 * - Crystal Bells / Chimes (FM-style shimmering overtones)
 * - Catchy Pop Beats (punchy kick, crisp clap/snare, hi-hat, bouncy bass, bright chords)
 * - Lo-Fi / Rain / Soft Piano / Synthwave
 *
 * Designed to play loudly and clearly on both phone and desktop speakers.
 */
export class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private trebleFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private rainSource: AudioBufferSourceNode | null = null;
  private rainGainNode: GainNode | null = null;
  private schedulerId: number | null = null;

  private activeConfig: SynthConfig | null = null;
  private step = 0;
  private volume = 0.9;
  private eq: EqSettings = {preset: 'flat', bass: 0, mid: 0, treble: 0};
  private playing = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      // Punchy gentle mastering limiter so output stays loud without clipping
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.34;

      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.22;

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2800;

      const delaySend = this.ctx.createGain();
      delaySend.gain.value = 0.24;

      // 3-band mastering equalizer (Bass / Vocal-Mid / Treble)
      this.bassFilter = this.ctx.createBiquadFilter();
      this.bassFilter.type = 'lowshelf';
      this.bassFilter.frequency.value = 110;
      this.bassFilter.gain.value = this.eq.bass;

      this.midFilter = this.ctx.createBiquadFilter();
      this.midFilter.type = 'peaking';
      this.midFilter.frequency.value = 1200;
      this.midFilter.Q.value = 1.0;
      this.midFilter.gain.value = this.eq.mid;

      this.trebleFilter = this.ctx.createBiquadFilter();
      this.trebleFilter.type = 'highshelf';
      this.trebleFilter.frequency.value = 5200;
      this.trebleFilter.gain.value = this.eq.treble;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.72;

      this.masterGain.connect(this.bassFilter);
      this.bassFilter.connect(this.midFilter);
      this.midFilter.connect(this.trebleFilter);
      this.trebleFilter.connect(compressor);

      this.masterGain.connect(delaySend);
      delaySend.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.bassFilter);

      compressor.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Shared white noise buffer for snare, hi-hat & rain
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return this.ctx;
  }

  private startRainTexture(ctx: AudioContext, level: number) {
    this.stopRainTexture();
    if (level <= 0 || !this.masterGain) return;

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.6;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1200;
    bandpass.Q.value = 0.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 0.6);

    src.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.rainSource = src;
    this.rainGainNode = gain;
  }

  private stopRainTexture() {
    if (this.rainGainNode && this.ctx) {
      try {
        this.rainGainNode.gain.cancelScheduledValues(this.ctx.currentTime);
        this.rainGainNode.gain.setValueAtTime(
          Math.max(this.rainGainNode.gain.value, 0.0001),
          this.ctx.currentTime,
        );
        this.rainGainNode.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.14);
      } catch {
        // Ignore
      }
    }
    if (this.rainSource) {
      const src = this.rainSource;
      this.rainSource = null;
      setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // Ignore
        }
      }, 180);
    }
    this.rainGainNode = null;
  }

  private playPadChord(
    ctx: AudioContext,
    freqs: number[],
    durationSec: number,
    gainLevel: number,
    cutoff: number,
  ) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(cutoff, 900);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel / Math.max(freqs.length * 0.65, 1), now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 1.05);

    filter.connect(env);
    env.connect(this.masterGain);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.value = (Math.random() - 0.5) * 5;
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec * 1.1);
    }
  }

  private playPopChordStab(
    ctx: AudioContext,
    freqs: number[],
    durationSec: number,
    gainLevel: number,
    cutoff: number,
  ) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 2.1, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(cutoff * 0.85, 650), now + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel / Math.max(freqs.length * 0.55, 1), now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    filter.connect(env);
    env.connect(this.masterGain);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    }
  }

  private playKeyNote(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    gainLevel: number,
    cutoff: number,
  ) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.28;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.max(cutoff * 2.0, 1400), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(cutoff * 0.65, 500), now + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + durationSec + 0.05);
    overtone.stop(now + durationSec + 0.05);
  }

  /** Sparkling FM-style metallic bell / chime voice */
  private playBellNote(ctx: AudioContext, freq: number, durationSec: number, gainLevel: number) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    const modulator = ctx.createOscillator();
    modulator.type = 'sine';
    // Classic bright tubular/handbell harmonic ratio
    modulator.frequency.setValueAtTime(freq * 2.756, now);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 1.4, now);
    modGain.gain.exponentialRampToValueAtTime(freq * 0.08, now + durationSec * 0.45);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    modulator.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this.masterGain);

    // Subtle shimmer octave partial
    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 2, now);
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(gainLevel * 0.25, now);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.65);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(this.masterGain);

    carrier.start(now);
    modulator.start(now);
    shimmer.start(now);
    carrier.stop(now + durationSec + 0.06);
    modulator.stop(now + durationSec + 0.06);
    shimmer.stop(now + durationSec + 0.06);
  }

  private playBassNote(ctx: AudioContext, freq: number, durationSec: number, gainLevel: number) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + durationSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(now);
    sub.start(now);
    osc.stop(now + durationSec + 0.05);
    sub.stop(now + durationSec + 0.05);
  }

  private playKick(ctx: AudioContext, gainLevel: number) {
    if (!this.masterGain || gainLevel <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.14);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  private playSnare(ctx: AudioContext, gainLevel: number) {
    if (!this.masterGain || !this.noiseBuffer || gainLevel <= 0) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1850;
    hp.Q.value = 0.8;

    const env = ctx.createGain();
    env.gain.setValueAtTime(gainLevel, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    noise.connect(hp);
    hp.connect(env);
    env.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 0.15);
  }

  private playHiHat(ctx: AudioContext, gainLevel: number) {
    if (!this.masterGain || !this.noiseBuffer || gainLevel <= 0) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;

    const env = ctx.createGain();
    env.gain.setValueAtTime(gainLevel, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    noise.connect(hp);
    hp.connect(env);
    env.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 0.065);
  }

  private triggerStep() {
    if (!this.playing || !this.activeConfig) return;
    const ctx = this.ensureContext();
    const cfg = this.activeConfig;
    const beatSec = 60 / cfg.bpm;
    const barIndex = Math.floor(this.step / 8) % cfg.chords.length;
    const stepInBar = this.step % 8;
    const chord = cfg.chords[barIndex];
    const bassFreq = cfg.bassline[barIndex % cfg.bassline.length];

    // Warm pad at start of bar
    if (stepInBar === 0 && cfg.padGain > 0) {
      this.playPadChord(ctx, chord, beatSec * 4.1, cfg.padGain, cfg.filterCutoff);
    }

    // Pop chord stabs on energetic rhythms
    if (cfg.style === 'pop' && (stepInBar === 0 || stepInBar === 3 || stepInBar === 6)) {
      this.playPopChordStab(ctx, chord, beatSec * 0.65, cfg.keysGain, cfg.filterCutoff);
    }

    // Punchy bassline
    if (cfg.bassGain > 0) {
      if (cfg.style === 'pop' || cfg.style === 'synthwave') {
        if (stepInBar === 0 || stepInBar === 2 || stepInBar === 4 || stepInBar === 6) {
          const octaveJump = stepInBar === 6 ? 1.5 : 1;
          this.playBassNote(ctx, bassFreq * octaveJump, beatSec * 0.48, cfg.bassGain);
        }
      } else if (stepInBar === 0 || stepInBar === 4) {
        this.playBassNote(ctx, bassFreq, beatSec * 1.9, cfg.bassGain);
      }
    }

    // Drums
    if (cfg.drumGain > 0) {
      if (cfg.style === 'pop') {
        if (stepInBar === 0 || stepInBar === 2 || stepInBar === 4 || stepInBar === 6) {
          this.playKick(ctx, cfg.drumGain);
        }
        if (stepInBar === 2 || stepInBar === 6) {
          this.playSnare(ctx, cfg.drumGain * 0.58);
        }
        if (stepInBar % 2 === 1) {
          this.playHiHat(ctx, cfg.drumGain * 0.28);
        }
      } else if (cfg.style === 'synthwave') {
        if (stepInBar === 0 || stepInBar === 4) {
          this.playKick(ctx, cfg.drumGain * 0.9);
        }
        if (stepInBar === 2 || stepInBar === 6) {
          this.playSnare(ctx, cfg.drumGain * 0.48);
        }
        this.playHiHat(ctx, cfg.drumGain * (stepInBar % 2 === 0 ? 0.16 : 0.24));
      } else if (cfg.style === 'lofi') {
        if (stepInBar === 0 || stepInBar === 5) {
          this.playKick(ctx, cfg.drumGain * 0.72);
        }
        if (stepInBar === 4) {
          this.playSnare(ctx, cfg.drumGain * 0.34);
        }
        if (stepInBar % 2 === 0) {
          this.playHiHat(ctx, cfg.drumGain * 0.14);
        }
      }
    }

    // Melody pattern (keys or bells!)
    const patIdx = cfg.melodyPattern[stepInBar];
    if (typeof patIdx === 'number' && patIdx >= 0) {
      const noteFreq = cfg.melodyScale[(patIdx + barIndex) % cfg.melodyScale.length];
      if (cfg.bellGain > 0) {
        this.playBellNote(ctx, noteFreq, beatSec * (cfg.style === 'bells' ? 3.2 : 1.5), cfg.bellGain);
      }
      if (cfg.keysGain > 0 && cfg.style !== 'pop') {
        this.playKeyNote(ctx, noteFreq, beatSec * 1.4, cfg.keysGain, cfg.filterCutoff);
      }
    }

    this.step += 1;
  }

  public async start(config: SynthConfig, seekSeconds = 0) {
    this.stop();
    const ctx = this.ensureContext();

    // Crucial: resume AudioContext before scheduling so first notes are never muted!
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume failure if browser blocked autoplay
      }
    }

    this.activeConfig = config;
    this.playing = true;

    const eighthMs = (60 / config.bpm / 2) * 1000;
    this.step = Math.floor((seekSeconds * 1000) / eighthMs);

    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);
    }

    this.startRainTexture(ctx, config.rainGain);
    this.triggerStep();
    this.schedulerId = window.setInterval(() => this.triggerStep(), eighthMs);
  }

  public setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setEq(settings: EqSettings) {
    this.eq = settings;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.bassFilter?.gain.setTargetAtTime(settings.bass, now, 0.04);
    this.midFilter?.gain.setTargetAtTime(settings.mid, now, 0.04);
    this.trebleFilter?.gain.setTargetAtTime(settings.treble, now, 0.04);
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.playing || !this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public stop() {
    this.playing = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.stopRainTexture();
  }

  public dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
