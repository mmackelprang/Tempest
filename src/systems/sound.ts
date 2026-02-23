/**
 * Tempest sound system using Web Audio API.
 * Recreates the dual-POKEY chip sound of the original arcade.
 * All sounds are procedurally synthesized — no audio files.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private masterGain: GainNode | null = null;

  // Looping sounds
  private bgDroneOsc: OscillatorNode | null = null;
  private bgDroneGain: GainNode | null = null;

  ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.3;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getMaster(): GainNode {
    this.ensureContext();
    return this.masterGain!;
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopAllLoops();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Create dual-detuned oscillators for POKEY emulation */
  private dualOsc(freq: number, type: OscillatorType, duration: number, volume: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    // Two slightly detuned oscillators (dual POKEY effect)
    for (const detune of [-3, 3]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain).connect(master);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + duration);
    }
  }

  // ─── One-shot sounds ──────────────────────

  /** Player fires a shot — sharp electronic "pew" */
  playShot(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    for (const detune of [-3, 3]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.06);
      osc.detune.value = detune;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain).connect(master);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.08);
    }
  }

  /** Enemy destroyed — crunchy explosion */
  playEnemyDestroyed(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    // Noise burst
    const bufferSize = ctx.sampleRate * 0.15;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3000, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.15);

    noise.connect(filter).connect(gain).connect(master);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.15);

    // Descending tone
    this.dualOsc(600, 'sawtooth', 0.12, 0.08);
  }

  /** Player death — dramatic descending dissonance */
  playDeath(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    // Long descending tone
    for (const detune of [-5, 5]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 1.5);
      osc.detune.value = detune;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.setValueAtTime(0.12, ctx.currentTime + 1.0);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.5);
      osc.connect(gain).connect(master);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.5);
    }

    // Noise layer
    const bufferSize = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.max(0, 1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.06, ctx.currentTime);
    nGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    noise.connect(nGain).connect(master);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 1.2);
  }

  /** SuperZapper activation — ascending/descending warble */
  playSuperZapper(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    for (const detune of [-4, 4]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(200, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(2000, ctx.currentTime + 0.2);
      osc.frequency.linearRampToValueAtTime(100, ctx.currentTime + 0.5);
      osc.detune.value = detune;
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.connect(gain).connect(master);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    }
  }

  /** Warp/level transition — iconic hyperspace sound */
  playWarp(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    for (let i = 0; i < 3; i++) {
      const t = ctx.currentTime + i * 0.3;
      for (const detune of [-3, 3]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(100 + i * 200, t);
        osc.frequency.exponentialRampToValueAtTime(2000, t + 0.25);
        osc.detune.value = detune;
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        osc.connect(gain).connect(master);
        osc.start(t);
        osc.stop(t + 0.3);
      }
    }
  }

  /** Flipper flipping between segments — click/pop */
  playFlip(): void {
    this.dualOsc(800, 'square', 0.03, 0.06);
  }

  /** Pulsar pulse warning — rhythmic buzz */
  playPulse(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 120;

    // Tremolo for buzz effect
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'square';
    lfo.frequency.value = 30;
    lfoGain.gain.value = 0.1;
    lfo.connect(lfoGain).connect(gain.gain);

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

    osc.connect(gain).connect(master);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
    lfo.start(ctx.currentTime);
    lfo.stop(ctx.currentTime + 0.35);
  }

  /** Fuseball crackling — electrical static */
  playFuseballCrackle(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    const bufferSize = ctx.sampleRate * 0.05;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4000;

    noise.connect(filter).connect(gain).connect(master);
    noise.start(ctx.currentTime);
    noise.stop(ctx.currentTime + 0.05);
  }

  /** Enemy spawn alert — subtle cue */
  playEnemySpawn(): void {
    this.dualOsc(300, 'square', 0.1, 0.04);
  }

  /** Extra life awarded */
  playExtraLife(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    const notes = [523, 659, 784, 1047]; // C5 E5 G5 C6
    for (let i = 0; i < notes.length; i++) {
      const t = ctx.currentTime + i * 0.1;
      for (const detune of [-3, 3]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = notes[i];
        osc.detune.value = detune;
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain).connect(master);
        osc.start(t);
        osc.stop(t + 0.12);
      }
    }
  }

  // ─── Looping sounds ──────────────────────

  /** Background gameplay drone — low tension hum */
  startDrone(): void {
    if (this.muted || this.bgDroneOsc) return;
    const ctx = this.ensureContext();
    const master = this.getMaster();

    this.bgDroneOsc = ctx.createOscillator();
    this.bgDroneGain = ctx.createGain();
    this.bgDroneOsc.type = 'sawtooth';
    this.bgDroneOsc.frequency.value = 55;
    this.bgDroneGain.gain.value = 0.02;

    // Subtle LFO wobble
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.3;
    lfoGain.gain.value = 5;
    lfo.connect(lfoGain).connect(this.bgDroneOsc.frequency);
    lfo.start();

    this.bgDroneOsc.connect(this.bgDroneGain).connect(master);
    this.bgDroneOsc.start();
  }

  stopDrone(): void {
    if (this.bgDroneOsc) {
      this.bgDroneOsc.stop();
      this.bgDroneOsc.disconnect();
      this.bgDroneOsc = null;
      this.bgDroneGain = null;
    }
  }

  stopAllLoops(): void {
    this.stopDrone();
  }
}
