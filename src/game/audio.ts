/**
 * Pure Web Audio API synthesizer: 92-BPM boom-bap streetball beat loop + procedural SFX.
 * Unlocks lazily on the first user gesture so browsers never block autoplay.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private beatTimer: number | null = null;
  private step = 0;
  private intensified = false;

  get isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.startBeatLoop();
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setIntensified(on: boolean): void {
    this.intensified = on;
  }

  dispose(): void {
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startBeatLoop(): void {
    if (this.beatTimer !== null) return;
    // 92 BPM -> sixteenth note ≈ 163ms
    const stepMs = 163;
    this.beatTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      const now = this.ctx.currentTime + (this.step % 2 === 1 ? 0.018 : 0); // subtle swing
      const s = this.step % 16;

      // Boom-bap kick
      if (s === 0 || s === 7 || s === 10 || (this.intensified && s === 14)) {
        this.playKick(now, this.intensified ? 0.16 : 0.12);
      }
      // Crisp snare
      if (s === 4 || s === 12) {
        this.playSnare(now, this.intensified ? 0.11 : 0.08);
      }
      // Swung hi-hat
      if (s % 2 === 0 || (this.intensified && s % 4 === 3)) {
        this.playHat(now, s % 4 === 0 ? 0.032 : 0.018);
      }
      // Groovy bassline (A minor pentatonic)
      const bassMap: Record<number, number> = { 0: 55, 3: 55, 6: 65.4, 8: 73.4, 11: 65.4, 14: 49 };
      if (bassMap[s]) {
        this.playBass(now, bassMap[s], this.intensified ? 0.095 : 0.068);
      }
      // Warm Rhodes chord stab every bar
      if (s === 0) {
        this.playChord(now, [220, 261.6, 329.6, 392], 0.024);
      } else if (s === 8) {
        this.playChord(now, [196, 246.9, 293.7, 349.2], 0.022);
      }
      this.step = (this.step + 1) % 32;
    }, stepMs);
  }

  private playKick(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  private playSnare(t: number, vol: number): void {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.16);
  }

  private playHat(t: number, vol: number): void {
    const ctx = this.ctx!;
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7500, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.05);
  }

  private playBass(t: number, freq: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  private playChord(t: number, freqs: number[], vol: number): void {
    const ctx = this.ctx!;
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    }
  }

  playDribble(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Deep leather basketball thump + crisp hardwood slap
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 148 + Math.random() * 18;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.085);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.11);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, t);
      bp.Q.setValueAtTime(2.0, t);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.06, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + 0.04);
    }
  }

  playSqueak(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Authentic rubber-on-hardwood sneaker chirp (subtle double-chirp)
    const chirps = Math.random() > 0.45 ? [0, 0.055] : [0];
    for (const off of chirps) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const f0 = 2150 + Math.random() * 520;
      osc.frequency.setValueAtTime(f0, t + off);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.32, t + off + 0.035);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, t + off + 0.065);
      gain.gain.setValueAtTime(0.042, t + off);
      gain.gain.exponentialRampToValueAtTime(0.001, t + off + 0.07);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2700, t + off);
      bp.Q.setValueAtTime(4.2, t + off);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t + off);
      osc.stop(t + off + 0.075);
    }
  }

  playTrick(isHeezay = false): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (isHeezay) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.12);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.11);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      this.playSqueak();
    }
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playSwish(isChain = false): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isChain ? 5200 : 3600, t);
    bp.frequency.exponentialRampToValueAtTime(isChain ? 2600 : 1700, t + 0.22);
    bp.Q.setValueAtTime(isChain ? 2.8 : 1.5, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.28);

    if (isChain) {
      for (let i = 0; i < 4; i++) {
        const osc = this.ctx.createOscillator();
        const cg = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(2800 + i * 620, t + i * 0.032);
        cg.gain.setValueAtTime(0.025, t + i * 0.032);
        cg.gain.exponentialRampToValueAtTime(0.001, t + i * 0.032 + 0.08);
        osc.connect(cg);
        cg.connect(this.ctx.destination);
        osc.start(t + i * 0.032);
        osc.stop(t + i * 0.032 + 0.09);
      }
    }
  }

  playRimClang(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Heavy steel breakaway-rim ring + spring rattle
    for (const [freq, dur, vol] of [
      [295, 0.24, 0.075],
      [485, 0.2, 0.06],
      [790, 0.16, 0.045],
      [1240, 0.12, 0.03],
    ]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  playDunkBoom(isGamebreaker = false): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Sub-bass arena slam + breakaway rim rattle + swelling crowd roar!
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isGamebreaker ? 128 : 155, t);
    osc.frequency.exponentialRampToValueAtTime(26, t + (isGamebreaker ? 0.52 : 0.36));
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);
    gain.gain.setValueAtTime(isGamebreaker ? 0.42 : 0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isGamebreaker ? 0.56 : 0.38));
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.58);

    // Backboard glass thud
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(92, t + 0.02);
    thud.frequency.exponentialRampToValueAtTime(34, t + 0.2);
    tg.gain.setValueAtTime(0.28, t + 0.02);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    thud.connect(tg);
    tg.connect(this.ctx.destination);
    thud.start(t + 0.02);
    thud.stop(t + 0.24);

    this.playRimClang();
    this.playSwish(false);
    this.playCrowdRoar(isGamebreaker ? 0.32 : 0.22);
  }

  playBlock(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.16);
    this.playCrowdRoar(0.16);
  }

  playAnkleBreaker(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(75, t + 0.26);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
    this.playSqueak();
    this.playCrowdRoar(0.18);
  }

  playGamebreaker(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, t);
    sub.frequency.exponentialRampToValueAtTime(32, t + 0.65);
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    sub.connect(g);
    g.connect(this.ctx.destination);
    sub.start(t);
    sub.stop(t + 0.75);
    this.playCrowdRoar(0.32);
  }

  playCrowdRoar(vol = 0.2): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    // Dual-band arena crowd swell (low stadium rumble + cheering upper vocal band!)
    for (const [freq, q, scale, dur] of [
      [540, 0.75, 0.7, 1.15],
      [1180, 0.9, 1.0, 1.05],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, t);
      bp.Q.setValueAtTime(q, t);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol * scale, t + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.05);
    }
  }

  playGlassShatter(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running' || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    // Sparkling high-frequency glass crash + heavy sub boom
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2800, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.34, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + 0.68);
    for (let i = 0; i < 6; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.045;
      osc.frequency.setValueAtTime(2200 + Math.random() * 2400, st);
      g.gain.setValueAtTime(0.06, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.14);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(st);
      osc.stop(st + 0.16);
    }
    this.playDunkBoom(true);
  }

  playShove(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.18);
    gain.gain.setValueAtTime(0.26, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.22);
    this.playBlock();
  }

  playOnFire(): void {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = [261.6, 329.6, 392.0, 523.25];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const st = t + idx * 0.06;
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.11, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(st);
      osc.stop(st + 0.3);
    });
    this.playCrowdRoar(0.24);
  }

  private lastAnnounceAt = 0;

  /** Hyped NBA Jam-style arcade announcer callouts (safely guarded for browsers without SpeechSynthesis). */
  speakAnnouncer(line: string, priority = false): void {
    if (this.muted) return;
    const now = performance.now();
    if (!priority && now - this.lastAnnounceAt < 1300) return;
    this.lastAnnounceAt = now;
    try {
      const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.rate = 1.2;
      utter.pitch = 0.85;
      utter.volume = 0.92;
      synth.speak(utter);
    } catch {
      // Ignore if speech synthesis is unavailable in headless/restricted browsers
    }
  }
}
