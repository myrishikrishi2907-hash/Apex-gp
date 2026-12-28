export class RaceAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private muted = false;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.engineGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(muted ? 0 : 0.04, now, 0.05);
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
      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  public updateEngine(speedRatio: number, throttle: boolean, drsActive: boolean, inPit: boolean, racing: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (this.muted || !racing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (inPit) {
      this.engineOsc.frequency.setTargetAtTime(52, now, 0.08);
      this.engineSubOsc.frequency.setTargetAtTime(104, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(220, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.018, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    // Simulate realistic multi-gear pitch cadence
    const gearFreq = 68 + clamped * 195 + (drsActive ? 28 : 0);
    this.engineOsc.frequency.setTargetAtTime(gearFreq, now, 0.05);
    this.engineSubOsc.frequency.setTargetAtTime(gearFreq * 1.98, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(360 + clamped * 1450 + (throttle ? 420 : 0), now, 0.06);
    const targetGain = throttle ? 0.052 + clamped * 0.025 : 0.024 + clamped * 0.015;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.06);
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

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // Safe disposal
    }
    this.ctx = null;
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.unlocked = false;
  }
}
