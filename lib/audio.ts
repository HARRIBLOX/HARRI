// Procedural UI sound-effect synthesizer ONLY (no background drone — looping music uses the uploaded MP3 track).

class ArchiveAudio {
  private ctx: AudioContext | null = null;

  private ensureContext() {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    return this.ctx;
  }

  /**
   * Crisp crystalline disc selection & arrow-key navigation chime.
   */
  public playGlassChime(baseFreq = 680, muted = false) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const t = ctx.currentTime;

    // Fundamental bell tone
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, t);
    osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.04, t + 0.08);
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.linearRampToValueAtTime(0.068, t + 0.01);
    g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    osc1.connect(g1);
    g1.connect(ctx.destination);
    osc1.start(t);
    osc1.stop(t + 0.56);

    // Subtle harmonic overtone
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(baseFreq * 2.004, t);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.linearRampToValueAtTime(0.022, t + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc2.connect(g2);
    g2.connect(ctx.destination);
    osc2.start(t);
    osc2.stop(t + 0.32);
  }

  /**
   * Mirror fracture burst shimmer during the opening sequence.
   */
  public playFractureImpact(muted = false) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const freqs = [1080, 1440, 1820, 2240, 2680];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f + Math.random() * 120, t + idx * 0.018);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.28 + idx * 0.02);
      gain.gain.setValueAtTime(0.0001, t + idx * 0.018);
      gain.gain.linearRampToValueAtTime(0.02, t + idx * 0.018 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34 + idx * 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + idx * 0.018);
      osc.stop(t + 0.4 + idx * 0.03);
    });
  }

  /**
   * Realistic glass window break & cascading shard particle shimmer triggered by user click.
   */
  public playGlassShatter(muted = false) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const t = ctx.currentTime;

    // 1. Crisp impact crack noise burst (band-passed white noise)
    const sampleRate = ctx.sampleRate;
    const burstLen = Math.floor(sampleRate * 0.22);
    const buffer = ctx.createBuffer(1, burstLen, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      const env = Math.pow(1 - i / burstLen, 2.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1900, t);
    filter.Q.setValueAtTime(1.4, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);

    // 2. Low glass pane thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(180, t);
    thump.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    thumpGain.gain.setValueAtTime(0.14, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(t);
    thump.stop(t + 0.18);

    // 3. Cascading crystalline shard tinkles
    const freqs = [1640, 2180, 2760, 3280, 3920, 4480, 2940, 3580, 5120, 2410];
    freqs.forEach((f, idx) => {
      const delay = 0.015 + idx * 0.028 + Math.random() * 0.03;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      const jitter = f + (Math.random() - 0.5) * 320;
      osc.frequency.setValueAtTime(jitter, t + delay);
      osc.frequency.exponentialRampToValueAtTime(jitter * (0.86 + Math.random() * 0.1), t + delay + 0.28);
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.linearRampToValueAtTime(0.028 - idx * 0.0018, t + delay + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.36 + Math.random() * 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 0.62);
    });
  }

  public dispose() {
    try {
      void this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}

export const archiveAudio = new ArchiveAudio();
