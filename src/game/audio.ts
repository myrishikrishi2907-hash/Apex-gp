export class RaceAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private skidSource: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(muted ? 0 : 0.04, now, 0.05);
      }
      if (this.skidGain && muted) {
        this.skidGain.gain.setTargetAtTime(0, now, 0.04);
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 420;
      this.engineFilter.Q.value = 2.5;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 65;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.value = 130;

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.45;

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(subGain);
      subGain.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start();
      this.engineSubOsc.start();

      // Procedural filtered noise for handbrake tire screech
      const bufSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = noiseBuf;
      this.skidSource.loop = true;

      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1450;
      this.skidFilter.Q.value = 4.2;

      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;

      this.skidSource.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.ctx.destination);
      this.skidSource.start();

      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  public updateEngine(
    speedRatio: number,
    throttle: boolean,
    drsActive: boolean,
    inPit: boolean,
    racing: boolean,
    pitchMult = 1.0,
    filterBoost = 0,
    wave: OscillatorType = 'sawtooth'
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (this.engineOsc.type !== wave) {
      this.engineOsc.type = wave;
    }

    if (this.muted || !racing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (inPit) {
      this.engineOsc.frequency.setTargetAtTime(52 * pitchMult, now, 0.08);
      this.engineSubOsc.frequency.setTargetAtTime(104 * pitchMult, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(220, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.018, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.35, speedRatio));
    const gearFreq = (68 + clamped * 195 + (drsActive ? 28 : 0)) * pitchMult;
    this.engineOsc.frequency.setTargetAtTime(gearFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(gearFreq * 1.98, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(
      360 + filterBoost + clamped * 1450 + (throttle ? 420 : 0),
      now,
      0.06
    );
    const targetGain = throttle ? 0.05 + clamped * 0.024 : 0.022 + clamped * 0.014;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  public updateSkid(active: boolean, intensity: number): void {
    if (!this.ctx || !this.skidGain || !this.skidFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active || intensity <= 0.08) {
      this.skidGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const clamped = Math.min(1, intensity);
    this.skidFilter.frequency.setTargetAtTime(1250 + clamped * 550, now, 0.04);
    this.skidGain.gain.setTargetAtTime(0.035 + clamped * 0.05, now, 0.04);
  }

  public beep(freq: number, durationMs: number, type: OscillatorType = 'sine', volume = 0.07): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    } catch {
      // Audio playback errors are safely ignored
    }
  }

  public playStartLight(): void {
    this.beep(580, 120, 'square', 0.05);
  }

  public playLightsOut(): void {
    this.beep(1080, 280, 'triangle', 0.09);
  }

  public playRadioChirp(): void {
    this.beep(980, 65, 'sine', 0.055);
    window.setTimeout(() => this.beep(1320, 55, 'sine', 0.045), 70);
  }

  public playPitGun(): void {
    this.beep(180, 90, 'sawtooth', 0.04);
    window.setTimeout(() => this.beep(260, 110, 'sawtooth', 0.04), 140);
  }

  public playFinishFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.beep(n, 180, 'triangle', 0.07), idx * 120);
    });
  }

  public playPurchase(): void {
    this.beep(784, 80, 'triangle', 0.065);
    window.setTimeout(() => this.beep(1046.5, 130, 'triangle', 0.07), 75);
  }

  public playChampagnePop(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      // Crisp cork pop
      const popOsc = this.ctx.createOscillator();
      const popGain = this.ctx.createGain();
      popOsc.type = 'sine';
      popOsc.frequency.setValueAtTime(240, now);
      popOsc.frequency.exponentialRampToValueAtTime(680, now + 0.04);
      popOsc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.18, now + 0.01);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      popOsc.connect(popGain);
      popGain.connect(this.ctx.destination);
      popOsc.start(now);
      popOsc.stop(now + 0.15);

      // Fizzy spray hiss
      const dur = 1.4;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 3200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + 0.05);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now + 0.05);
    } catch {
      // Audio playback errors are safely ignored
    }
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.skidSource?.stop();
      void this.ctx?.close();
    } catch {
      // Safe disposal
    }
    this.ctx = null;
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.skidSource = null;
    this.skidGain = null;
    this.skidFilter = null;
    this.unlocked = false;
  }
}
