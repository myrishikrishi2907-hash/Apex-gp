export class RaceAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineOsc3: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineLowFilter: BiquadFilterNode | null = null;
  private engineFormantFilter: BiquadFilterNode | null = null;
  private engineShaper: WaveShaperNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private skidSource: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;
  private muted = false;
  private unlocked = false;
  private prevGear = 1;
  private prevThrottle = false;
  private shiftCutTimer = 0;
  private lastPopTime = 0;
  private radioDuckUntil = 0;
  private lastSpokenText = '';
  private lastSpokenAt = 0;
  private radioSpeaking = false;
  private onRadioSpeakingChange?: (speaking: boolean) => void;

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, now, 0.04);
      }
      if (this.skidGain && muted) {
        this.skidGain.gain.setTargetAtTime(0, now, 0.04);
      }
      if (this.windGain && muted) {
        this.windGain.gain.setTargetAtTime(0, now, 0.04);
      }
    }
  }

  private stopSpeech(): void {
    this.radioDuckUntil = 0;
    if (this.radioSpeaking) {
      this.radioSpeaking = false;
      this.onRadioSpeakingChange?.(false);
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Safe ignore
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

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Multi-harmonic F1 power unit chain:
      // 3 detuned oscillators -> WaveShaper exhaust bark -> Formant peak -> Dynamic RPM lowpass -> Gain
      this.engineShaper = this.ctx.createWaveShaper();
      this.engineShaper.curve = this.makeDistortionCurve(28);
      this.engineShaper.oversample = '2x';

      this.engineFormantFilter = this.ctx.createBiquadFilter();
      this.engineFormantFilter.type = 'peaking';
      this.engineFormantFilter.frequency.value = 680;
      this.engineFormantFilter.Q.value = 2.0;
      this.engineFormantFilter.gain.value = 7.5;

      this.engineLowFilter = this.ctx.createBiquadFilter();
      this.engineLowFilter.type = 'lowpass';
      this.engineLowFilter.frequency.value = 640;
      this.engineLowFilter.Q.value = 2.8;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      // Fundamental cylinder roar
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 75;
      const g1 = this.ctx.createGain();
      g1.gain.value = 0.65;

      // 2nd harmonic rich exhaust growl
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 150;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.55;

      // 3rd harmonic screaming F1 upper note
      this.engineOsc3 = this.ctx.createOscillator();
      this.engineOsc3.type = 'sawtooth';
      this.engineOsc3.frequency.value = 225;
      this.engineOsc3.detune.value = 9;
      const g3 = this.ctx.createGain();
      g3.gain.value = 0.28;

      this.engineOsc1.connect(g1);
      this.engineOsc2.connect(g2);
      this.engineOsc3.connect(g3);
      g1.connect(this.engineShaper);
      g2.connect(this.engineShaper);
      g3.connect(this.engineShaper);
      this.engineShaper.connect(this.engineFormantFilter);
      this.engineFormantFilter.connect(this.engineLowFilter);
      this.engineLowFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      // Subtle turbo / ERS high-frequency whine
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.engineOsc3.start();
      this.turboOsc.start();

      // Shared procedural noise buffer for aero wind rush & tire screech
      const bufSize = this.ctx.sampleRate * 1.5;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // High-speed wind / aero rush bed
      this.windSource = this.ctx.createBufferSource();
      this.windSource.buffer = noiseBuf;
      this.windSource.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 520;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.windSource.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      this.windSource.start();

      // Handbrake / hard-turn tire screech
      this.skidSource = this.ctx.createBufferSource();
      this.skidSource.buffer = noiseBuf;
      this.skidSource.loop = true;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.frequency.value = 1480;
      this.skidFilter.Q.value = 4.4;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSource.connect(this.skidFilter);
      this.skidFilter.connect(this.skidGain);
      this.skidGain.connect(this.masterGain);
      this.skidSource.start();

      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  private playExhaustPop(volume = 0.06, pitch = 135): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastPopTime < 0.06) return;
    this.lastPopTime = now;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch + Math.random() * 60, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.065);
      g.gain.setValueAtTime(volume, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
    } catch {
      // Safe ignore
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
    if (
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineOsc3 ||
      !this.turboOsc ||
      !this.turboGain ||
      !this.engineGain ||
      !this.engineLowFilter ||
      !this.engineFormantFilter ||
      !this.windGain ||
      !this.windFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    if (this.engineOsc1.type !== wave) {
      this.engineOsc1.type = wave;
    }

    if (this.muted || !racing) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (inPit) {
      const idleFreq = (58 + Math.sin(now * 28) * 2.5) * pitchMult;
      this.engineOsc1.frequency.setTargetAtTime(idleFreq, now, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(idleFreq * 2.0, now, 0.05);
      this.engineOsc3.frequency.setTargetAtTime(idleFreq * 3.01, now, 0.05);
      this.engineLowFilter.frequency.setTargetAtTime(340, now, 0.08);
      this.engineFormantFilter.frequency.setTargetAtTime(420, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.032, now, 0.08);
      this.turboGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    // Simulated 8-gear F1 RPM saw-wave with crisp upshift bark & pop
    const gearFloat = Math.min(7.99, Math.max(0, clamped * 7.2));
    const currentGear = Math.floor(gearFloat) + 1;
    const gearFrac = gearFloat - Math.floor(gearFloat);
    const rpmNorm = 0.28 + gearFrac * 0.72 * (0.68 + clamped * 0.32);

    if (currentGear > this.prevGear && throttle && clamped > 0.14) {
      this.shiftCutTimer = 0.055;
      this.playExhaustPop(0.075, 165);
    } else if (this.prevThrottle && !throttle && clamped > 0.32) {
      // Lift-off exhaust crackle
      this.playExhaustPop(0.055, 120);
      window.setTimeout(() => this.playExhaustPop(0.038, 102), 85);
    }
    this.prevGear = currentGear;
    this.prevThrottle = throttle;

    const cutMult = this.shiftCutTimer > 0 ? 0.35 : 1.0;
    if (this.shiftCutTimer > 0) this.shiftCutTimer = Math.max(0, this.shiftCutTimer - 0.016);

    const baseFreq = (74 + rpmNorm * 165 + clamped * 68 + (drsActive ? 26 : 0)) * pitchMult;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.025);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.025);
    this.engineOsc3.frequency.setTargetAtTime(baseFreq * 3.01, now, 0.025);

    this.engineFormantFilter.frequency.setTargetAtTime(
      520 + rpmNorm * 880 + (drsActive ? 220 : 0),
      now,
      0.04
    );
    this.engineLowFilter.frequency.setTargetAtTime(
      480 + filterBoost + rpmNorm * 1750 + (throttle ? 620 : -120) + (drsActive ? 350 : 0),
      now,
      0.035
    );

    const radioDuck =
      this.radioSpeaking || performance.now() < this.radioDuckUntil ? 0.42 : 1.0;

    const targetGain =
      (throttle ? 0.078 + rpmNorm * 0.035 : 0.03 + clamped * 0.02) * cutMult * radioDuck;
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.03);

    // Turbo / ERS whistle tracks high RPM under load
    const turboFreq = (1400 + rpmNorm * 2200 + clamped * 800) * (0.9 + pitchMult * 0.1);
    this.turboOsc.frequency.setTargetAtTime(turboFreq, now, 0.05);
    this.turboGain.gain.setTargetAtTime(throttle ? clamped * 0.0085 * radioDuck : 0, now, 0.06);

    // High-speed aero wind rush
    this.windFilter.frequency.setTargetAtTime(380 + clamped * 920, now, 0.08);
    this.windGain.gain.setTargetAtTime(
      clamped > 0.2 ? (clamped - 0.2) * 0.036 * radioDuck : 0,
      now,
      0.08
    );
  }

  public updateSkid(active: boolean, intensity: number): void {
    if (!this.ctx || !this.skidGain || !this.skidFilter) return;
    const now = this.ctx.currentTime;
    if (this.muted || !active || intensity <= 0.08) {
      this.skidGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }
    const clamped = Math.min(1, intensity);
    this.skidFilter.frequency.setTargetAtTime(1280 + clamped * 560, now, 0.04);
    this.skidGain.gain.setTargetAtTime(0.038 + clamped * 0.055, now, 0.04);
  }

  public playWallThud(intensity = 1.0): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125 * Math.min(1.3, 0.8 + intensity * 0.4), now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
      gain.gain.setValueAtTime(Math.min(0.22, 0.08 + intensity * 0.1), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {
      // Safe ignore
    }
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

  private playRadioSquelch(volume = 0.045): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const dur = 0.06;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    } catch {
      // Safe ignore
    }
  }

  public playRadioChirp(): void {
    this.playRadioSquelch(0.05);
    this.beep(1040, 62, 'sine', 0.06);
    window.setTimeout(() => this.beep(1420, 58, 'sine', 0.05), 68);
  }

  private formatRadioSpeech(raw: string): string {
    return raw
      .replace(/·|—|–/g, ', ')
      .replace(/\b1:00\b/g, '1 minute')
      .replace(/(\d+)s\b/g, '$1 seconds')
      .replace(/\bkm\/h\b/gi, 'kilometers per hour')
      .replace(/\bP(\d+)\b/g, 'P $1')
      .replace(/\bDRS\b/g, 'D R S')
      .replace(/\(\+/g, '(plus ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  public speakRadio(
    rawText: string,
    pitch = 1.0,
    rate = 1.08,
    onSpeakingChange?: (speaking: boolean) => void
  ): void {
    this.onRadioSpeakingChange = onSpeakingChange;
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const spoken = this.formatRadioSpeech(rawText);
    if (!spoken) return;

    const nowMs = performance.now();
    if (spoken === this.lastSpokenText && nowMs - this.lastSpokenAt < 1800) {
      return;
    }
    this.lastSpokenText = spoken;
    this.lastSpokenAt = nowMs;
    this.radioDuckUntil = nowMs + 2800;

    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(spoken);
      utter.pitch = Math.max(0.7, Math.min(1.45, pitch));
      utter.rate = Math.max(0.85, Math.min(1.3, rate));
      utter.volume = 0.95;

      const voices = synth.getVoices();
      const enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('en') && v.localService) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (enVoice) {
        utter.voice = enVoice;
      }

      const finishSpeech = () => {
        this.radioDuckUntil = 0;
        if (this.radioSpeaking) {
          this.radioSpeaking = false;
          this.onRadioSpeakingChange?.(false);
        }
        this.playRadioSquelch(0.038);
      };

      utter.onstart = () => {
        this.radioSpeaking = true;
        this.radioDuckUntil = performance.now() + 5000;
        this.onRadioSpeakingChange?.(true);
      };
      utter.onend = finishSpeech;
      utter.onerror = () => {
        this.radioDuckUntil = 0;
        if (this.radioSpeaking) {
          this.radioSpeaking = false;
          this.onRadioSpeakingChange?.(false);
        }
      };

      window.setTimeout(() => {
        if (!this.muted) {
          try {
            synth.speak(utter);
          } catch {
            // Safe ignore
          }
        }
      }, 95);
    } catch {
      // Safe ignore if browser blocks speech
    }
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
    this.stopSpeech();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineOsc3?.stop();
      this.turboOsc?.stop();
      this.windSource?.stop();
      this.skidSource?.stop();
      void this.ctx?.close();
    } catch {
      // Safe disposal
    }
    this.ctx = null;
    this.masterGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineOsc3 = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.engineGain = null;
    this.engineLowFilter = null;
    this.engineFormantFilter = null;
    this.engineShaper = null;
    this.windSource = null;
    this.windGain = null;
    this.windFilter = null;
    this.skidSource = null;
    this.skidGain = null;
    this.skidFilter = null;
    this.unlocked = false;
  }
}
