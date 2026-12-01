export type AmbientPulseMode = 'none' | 'normal' | 'overdrive' | 'return';

/**
 * Original procedural Web Audio API synthesizer for Neon Labyrinth.
 * Zero external assets; remains silenced until unlocked by a user gesture
 * and cleanly releases audio resources on pause, background, or teardown.
 */
export class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isMuted = false;
  private isUnlocked = false;
  private shardStep = 0;

  // Ambient rhythmic synth-pulse loop nodes
  private ambientMode: AmbientPulseMode = 'none';
  private ambientTier = 0;
  private ambientOsc: OscillatorNode | null = null;
  private ambientSubOsc: OscillatorNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  // Original D-Dorian pentatonic frequencies for crystalline shard chimes
  private readonly shardScale = [
    587.33, // D5
    659.25, // E5
    698.46, // F5
    880.0,  // A5
    987.77, // B5
    1174.66, // D6
    987.77, // B5
    880.0,  // A5
  ] as const;

  constructor(initialMuted = false) {
    this.isMuted = initialMuted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.2;
      this.masterGain.connect(this.ctx.destination);
    }

    this.isUnlocked = true;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.stopAmbientLoop();
    }
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.2, now, 0.015);
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public suspend(): void {
    this.stopAmbientLoop();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  private ensureReady(): { ctx: AudioContext; out: GainNode } | null {
    if (this.isMuted || !this.isUnlocked) return null;
    if (!this.ctx || !this.masterGain) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
      return null;
    }
    if (this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  /** Original Neon Labyrinth sector boot arpeggio (D minor 9th). */
  public playSectorBoot(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const t0 = ctx.currentTime + 0.03;

    const lead = [293.66, 349.23, 440.0, 523.25, 659.25, 587.33, 880.0];
    lead.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const st = t0 + i * 0.085;
      const dur = i === lead.length - 1 ? 0.36 : 0.11;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.32, st + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, st + dur);

      osc.connect(gain);
      gain.connect(out);
      osc.start(st);
      osc.stop(st + dur + 0.02);
    });

    // Warm sub-chord pad beneath the arpeggio
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(146.83, t0);
    bass.frequency.setValueAtTime(174.61, t0 + 0.34);
    bassGain.gain.setValueAtTime(0.001, t0);
    bassGain.gain.linearRampToValueAtTime(0.28, t0 + 0.04);
    bassGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
    bass.connect(bassGain);
    bassGain.connect(out);
    bass.start(t0);
    bass.stop(t0 + 0.88);
  }

  /** Subtle crystalline chime stepping gently along D-Dorian scale. */
  public playShardPickup(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const freq = this.shardScale[this.shardStep % this.shardScale.length] ?? 587.33;
    this.shardStep = (this.shardStep + 1) % this.shardScale.length;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  /** Shimmering Overdrive activation chord sweep. */
  public playOverdriveStart(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const tones = [220, 329.63, 440, 659.25];
    tones.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const st = now + idx * 0.03;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, st);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, st + 0.18);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.12, st + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.22);

      osc.connect(gain);
      gain.connect(out);
      osc.start(st);
      osc.stop(st + 0.24);
    });
  }

  /** Crisp digital neutralization zap when capturing a glitched Sentinel. */
  public playSentinelCapture(comboIndex: number): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const pitchBoost = 1 + Math.min(comboIndex, 3) * 0.18;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(330 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(990 * pitchBoost, now + 0.16);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /** Sparkling triad for bonus sci-fi Relic pickup. */
  public playRelicPickup(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [587.33, 880.0, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const st = now + idx * 0.06;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.3, st + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.14);

      osc.connect(gain);
      gain.connect(out);
      osc.start(st);
      osc.stop(st + 0.15);
    });
  }

  /** Warm ascending fanfare for earning a Bonus Core (extra life). */
  public playBonusCore(): void {
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const notes = [440, 587.33, 659.25, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const st = now + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.3, st + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.18);

      osc.connect(gain);
      gain.connect(out);
      osc.start(st);
      osc.stop(st + 0.2);
    });
  }

  /** Original power-down core shatter effect on Sentinel collision. */
  public playCoreShatter(): void {
    this.stopAmbientLoop();
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.72);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.72);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  /** Bright sci-fi resolution chord for Sector Clear. */
  public playSectorClear(): void {
    this.stopAmbientLoop();
    const audio = this.ensureReady();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const chord = [440, 554.37, 659.25, 987.77];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const st = now + idx * 0.075;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);

      gain.gain.setValueAtTime(0.001, st);
      gain.gain.linearRampToValueAtTime(0.24, st + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.45);

      osc.connect(gain);
      gain.connect(out);
      osc.start(st);
      osc.stop(st + 0.48);
    });
  }

  /** Subtle rhythmic ambient bass pulse (distinct from any siren). */
  public updateAmbientLoop(mode: AmbientPulseMode, tier: number): void {
    if (mode === 'none' || this.isMuted) {
      this.stopAmbientLoop();
      return;
    }

    if (mode === this.ambientMode && tier === this.ambientTier && this.ambientOsc) {
      return;
    }

    const audio = this.ensureReady();
    if (!audio) {
      this.stopAmbientLoop();
      return;
    }
    const { ctx, out } = audio;

    if (
      !this.ambientOsc ||
      !this.ambientSubOsc ||
      !this.ambientLfo ||
      !this.ambientLfoGain ||
      !this.ambientGain
    ) {
      this.ambientOsc = ctx.createOscillator();
      this.ambientSubOsc = ctx.createOscillator();
      this.ambientLfo = ctx.createOscillator();
      this.ambientLfoGain = ctx.createGain();
      this.ambientGain = ctx.createGain();

      this.ambientLfo.connect(this.ambientLfoGain);
      this.ambientLfoGain.connect(this.ambientGain.gain);
      this.ambientOsc.connect(this.ambientGain);
      this.ambientSubOsc.connect(this.ambientGain);
      this.ambientGain.connect(out);

      this.ambientOsc.start();
      this.ambientSubOsc.start();
      this.ambientLfo.start();
    }

    this.ambientMode = mode;
    this.ambientTier = tier;

    const now = ctx.currentTime;
    if (mode === 'return') {
      this.ambientOsc.type = 'sine';
      this.ambientSubOsc.type = 'triangle';
      this.ambientOsc.frequency.setTargetAtTime(293.66, now, 0.04);
      this.ambientSubOsc.frequency.setTargetAtTime(440.0, now, 0.04);
      this.ambientLfo.type = 'sine';
      this.ambientLfo.frequency.setTargetAtTime(7.0, now, 0.04);
      this.ambientLfoGain.gain.setTargetAtTime(0.035, now, 0.04);
      this.ambientGain.gain.setTargetAtTime(0.075, now, 0.04);
    } else if (mode === 'overdrive') {
      this.ambientOsc.type = 'triangle';
      this.ambientSubOsc.type = 'sine';
      this.ambientOsc.frequency.setTargetAtTime(196.0, now, 0.04);
      this.ambientSubOsc.frequency.setTargetAtTime(293.66, now, 0.04);
      this.ambientLfo.type = 'sine';
      this.ambientLfo.frequency.setTargetAtTime(5.5, now, 0.04);
      this.ambientLfoGain.gain.setTargetAtTime(0.04, now, 0.04);
      this.ambientGain.gain.setTargetAtTime(0.085, now, 0.04);
    } else {
      const clamped = Math.max(0, Math.min(3, tier));
      const rootHz = 110 + clamped * 14;
      const pulseHz = 2.2 + clamped * 0.65;
      this.ambientOsc.type = 'sine';
      this.ambientSubOsc.type = 'triangle';
      this.ambientOsc.frequency.setTargetAtTime(rootHz, now, 0.05);
      this.ambientSubOsc.frequency.setTargetAtTime(rootHz * 1.5, now, 0.05);
      this.ambientLfo.type = 'sine';
      this.ambientLfo.frequency.setTargetAtTime(pulseHz, now, 0.05);
      this.ambientLfoGain.gain.setTargetAtTime(0.025, now, 0.05);
      this.ambientGain.gain.setTargetAtTime(0.06, now, 0.05);
    }
  }

  public stopAmbientLoop(): void {
    const nodes: Array<OscillatorNode | null> = [
      this.ambientOsc,
      this.ambientSubOsc,
      this.ambientLfo,
    ];
    for (const osc of nodes) {
      if (!osc) continue;
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.ambientOsc = null;
    this.ambientSubOsc = null;
    this.ambientLfo = null;

    if (this.ambientLfoGain) {
      this.ambientLfoGain.disconnect();
      this.ambientLfoGain = null;
    }
    if (this.ambientGain) {
      this.ambientGain.disconnect();
      this.ambientGain = null;
    }
    this.ambientMode = 'none';
    this.ambientTier = 0;
  }

  public dispose(): void {
    this.stopAmbientLoop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
    this.isUnlocked = false;
  }
}
