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
   * Viscous liquid oil ripple & iridescent dissolving swell triggered on glass touch.
   */
  public playOilRipple(muted = false) {
    if (muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const t = ctx.currentTime;

    // 1. Deep viscous sub-surface pulse sweeping gently downward
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, t);
    sub.frequency.exponentialRampToValueAtTime(52, t + 0.95);
    subGain.gain.setValueAtTime(0.0001, t);
    subGain.gain.linearRampToValueAtTime(0.11, t + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 1.3);

    // 2. Soft low-pass filtered liquid wash (pink-ish smoothed noise swell)
    const sampleRate = ctx.sampleRate;
    const washLen = Math.floor(sampleRate * 1.15);
    const buffer = ctx.createBuffer(1, washLen, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < washLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.045 * white) / 1.045;
      data[i] = last * 3.0;
    }
    const wash = ctx.createBufferSource();
    wash.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(1180, t + 0.35);
    filter.frequency.exponentialRampToValueAtTime(240, t + 1.1);
    filter.Q.setValueAtTime(2.2, t);

    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.0001, t);
    wGain.gain.linearRampToValueAtTime(0.14, t + 0.14);
    wGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);

    wash.connect(filter);
    filter.connect(wGain);
    wGain.connect(ctx.destination);
    wash.start(t);

    // 3. Shimmering iridescent harmonic glide (soft water-glass overtones)
    const harmonics = [392, 523.25, 659.25, 783.99];
    harmonics.forEach((f, idx) => {
      const delay = idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.96, t + delay);
      osc.frequency.exponentialRampToValueAtTime(f * 1.03, t + delay + 0.45);
      osc.frequency.exponentialRampToValueAtTime(f * 0.99, t + delay + 1.05);
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.linearRampToValueAtTime(0.028 - idx * 0.004, t + delay + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + 1.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 1.2);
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
