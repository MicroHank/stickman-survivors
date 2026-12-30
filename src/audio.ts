const MUTE_KEY = 'stickman_survivors_muted_v1';
const BGM_MUTE_KEY = 'stickman_survivors_bgm_muted_v1';

export type SfxName =
  | 'shoot'
  | 'staple'
  | 'boomerang'
  | 'eraser'
  | 'ricochet'
  | 'dash'
  | 'dashReady'
  | 'jump'
  | 'land'
  | 'hit'
  | 'meleeHit'
  | 'woodSwing'
  | 'woodHitSword'
  | 'woodFinisher'
  | 'hammerSlam'
  | 'kill'
  | 'xp'
  | 'coin'
  | 'levelUp'
  | 'hurt'
  | 'lightning'
  | 'bomb'
  | 'scissor'
  | 'tape'
  | 'wave'
  | 'laser'
  | 'heal'
  | 'magnet'
  | 'bossWarn'
  | 'bossDash'
  | 'bossShoot'
  | 'woodHit'
  | 'deskBreak'
  | 'boing'
  | 'splash'
  | 'bookshelf'
  | 'bowling'
  | 'bossDefeat'
  | 'chestOpen'
  | 'chestReveal'
  | 'evolve'
  | 'schoolBell'
  | 'feverStart'
  | 'achievement'
  | 'vending'
  | 'victory'
  | 'buy'
  | 'gameOver'
  | 'click';

// Cheerful upbeat notebook-arcade pentatonic melody & bassline (in Hz)
const BGM_LEAD = [
  523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 440.0,
  523.25, 0, 783.99, 659.25, 587.33, 0, 523.25, 0,
  440.0, 0, 523.25, 587.33, 659.25, 0, 783.99, 659.25,
  587.33, 523.25, 440.0, 392.0, 440.0, 0, 392.0, 0,
];
const BGM_BASS = [
  130.81, 0, 130.81, 0, 146.83, 0, 146.83, 0,
  164.81, 0, 164.81, 0, 196.0, 0, 196.0, 0,
  174.61, 0, 174.61, 0, 164.81, 0, 164.81, 0,
  146.83, 0, 146.83, 0, 130.81, 0, 196.0, 0,
];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private bus: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private bgmMuted: boolean;
  private bgmActive = false;
  private feverMode = false;
  private bgmTimer = 0;
  private bgmStep = 0;
  private xpStreak = 0;
  private lastXpTime = 0;
  private lastPlayed: Partial<Record<SfxName, number>> = {};

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
      this.bgmMuted = localStorage.getItem(BGM_MUTE_KEY) === '1';
    } catch {
      this.muted = false;
      this.bgmMuted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public unlock(): void {
    this.ensureContext();
    this.syncBgmLoop();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.syncBgmLoop();
    if (!this.muted) this.play('click');
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    try {
      localStorage.setItem(BGM_MUTE_KEY, this.bgmMuted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.syncBgmLoop();
    if (!this.muted) this.play('click');
    return this.bgmMuted;
  }

  public setBgmActive(active: boolean): void {
    if (this.bgmActive === active) return;
    this.bgmActive = active;
    this.syncBgmLoop();
  }

  public setFeverMode(active: boolean): void {
    if (this.feverMode === active) return;
    this.feverMode = active;
    if (this.bgmTimer) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = 0;
    }
    this.syncBgmLoop();
  }

  private syncBgmLoop(): void {
    const shouldRun = this.bgmActive && !this.muted && !this.bgmMuted;
    if (shouldRun && !this.bgmTimer) {
      const interval = this.feverMode ? 115 : 160;
      this.bgmTimer = window.setInterval(() => this.tickBgm(), interval);
    } else if (!shouldRun && this.bgmTimer) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = 0;
    }
  }

  private tickBgm(): void {
    if (this.muted || this.bgmMuted || !this.bgmActive) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const pitchBoost = this.feverMode ? 1.12246 : 1; // +2 semitones during Fever!
    const leadFreq = BGM_LEAD[this.bgmStep % BGM_LEAD.length] * pitchBoost;
    const bassFreq = BGM_BASS[this.bgmStep % BGM_BASS.length] * pitchBoost;
    if (leadFreq > 0) {
      this.tone(leadFreq, leadFreq * 0.995, this.feverMode ? 0.1 : 0.13, 'triangle', this.feverMode ? 0.036 : 0.028);
    }
    if (bassFreq > 0) {
      this.tone(bassFreq, bassFreq, this.feverMode ? 0.1 : 0.14, 'sine', this.feverMode ? 0.044 : 0.036);
    }
    if (this.bgmStep % (this.feverMode ? 2 : 4) === (this.feverMode ? 1 : 2)) {
      this.noiseBurst(0.035, 'highpass', 5200, 4200, this.feverMode ? 0.02 : 0.014);
    }
    this.bgmStep++;
  }

  public destroy(): void {
    if (this.bgmTimer) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = 0;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
        comp.knee.setValueAtTime(18, this.ctx.currentTime);
        comp.ratio.setValueAtTime(6, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.004, this.ctx.currentTime);
        comp.release.setValueAtTime(0.12, this.ctx.currentTime);

        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0.9, this.ctx.currentTime);

        comp.connect(master);
        master.connect(this.ctx.destination);
        this.bus = comp;

        // Cached 1-second white noise buffer for whooshes/snips/explosions
        const sampleCount = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < sampleCount; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private canPlay(name: SfxName, minGapMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed[name] ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed[name] = now;
    return true;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainValue = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainValue, now + Math.min(0.01, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.bus);
      osc.start(now);
      osc.stop(now + duration + 0.025);
    } catch {
      // ignore
    }
  }

  private noiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    gainValue = 0.08,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.bus || !this.noiseBuffer) return;
    try {
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(60, freqStart), now);
      if (freqEnd !== freqStart) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), now + duration);
      }
      filter.Q.setValueAtTime(1.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainValue, now + Math.min(0.012, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.bus);
      src.start(now);
      src.stop(now + duration + 0.03);
    } catch {
      // ignore
    }
  }

  public play(name: SfxName): void {
    if (this.muted) return;
    switch (name) {
      case 'click':
        this.tone(720, 480, 0.05, 'triangle', 0.085);
        break;
      case 'buy':
        this.tone(587.33, 587.33, 0.07, 'triangle', 0.11, 0);
        this.tone(880, 1174.66, 0.16, 'sine', 0.12, 0.06);
        this.tone(1174.66, 1567.98, 0.14, 'triangle', 0.07, 0.12);
        break;
      case 'dash':
        this.noiseBurst(0.18, 'bandpass', 1800, 480, 0.13, 0);
        this.tone(560, 180, 0.16, 'triangle', 0.095, 0);
        this.tone(920, 340, 0.11, 'sine', 0.045, 0.02);
        break;
      case 'dashReady':
        this.tone(784, 1046.5, 0.09, 'sine', 0.065, 0);
        this.tone(1046.5, 1318.5, 0.12, 'triangle', 0.055, 0.055);
        break;
      case 'jump':
        this.tone(260, 620, 0.16, 'triangle', 0.1, 0);
        this.noiseBurst(0.11, 'bandpass', 900, 2200, 0.06, 0);
        break;
      case 'land':
        this.tone(150, 58, 0.1, 'sine', 0.09, 0);
        this.noiseBurst(0.08, 'lowpass', 720, 240, 0.065, 0);
        break;
      case 'shoot':
        if (!this.canPlay('shoot', 70)) return;
        this.tone(600, 240, 0.06, 'triangle', 0.065);
        this.noiseBurst(0.035, 'highpass', 2800, 1800, 0.03);
        break;
      case 'staple':
        if (!this.canPlay('staple', 65)) return;
        this.noiseBurst(0.04, 'bandpass', 3400, 1600, 0.075);
        this.tone(980, 420, 0.035, 'square', 0.035);
        break;
      case 'boomerang':
        if (!this.canPlay('boomerang', 90)) return;
        this.noiseBurst(0.12, 'bandpass', 720, 1400, 0.06);
        this.tone(320, 560, 0.11, 'triangle', 0.065);
        break;
      case 'eraser':
        this.noiseBurst(0.14, 'bandpass', 900, 1800, 0.07);
        this.tone(280, 620, 0.14, 'sine', 0.075);
        break;
      case 'ricochet':
        if (!this.canPlay('ricochet', 65)) return;
        this.tone(1120, 1680, 0.07, 'sine', 0.06);
        this.tone(1680, 920, 0.06, 'triangle', 0.035, 0.04);
        break;
      case 'scissor':
        if (!this.canPlay('scissor', 80)) return;
        this.noiseBurst(0.09, 'highpass', 2600, 4800, 0.095, 0);
        this.tone(1040, 320, 0.095, 'sawtooth', 0.055, 0);
        this.tone(1320, 540, 0.07, 'triangle', 0.04, 0.035);
        break;
      case 'tape':
        if (!this.canPlay('tape', 95)) return;
        this.noiseBurst(0.13, 'bandpass', 1800, 900, 0.09);
        this.tone(340, 210, 0.09, 'sine', 0.06);
        break;
      case 'wave':
        if (!this.canPlay('wave', 100)) return;
        this.tone(260, 760, 0.19, 'triangle', 0.075);
        this.noiseBurst(0.14, 'bandpass', 600, 1900, 0.055);
        break;
      case 'laser':
        this.tone(1200, 190, 0.3, 'sawtooth', 0.09);
        this.noiseBurst(0.24, 'bandpass', 2200, 520, 0.08);
        break;
      case 'hit':
        if (!this.canPlay('hit', 58)) return;
        this.tone(260, 115, 0.045, 'square', 0.035);
        break;
      case 'meleeHit':
        if (!this.canPlay('meleeHit', 45)) return;
        this.tone(185, 62, 0.09, 'triangle', 0.11, 0);
        this.noiseBurst(0.05, 'bandpass', 2200, 900, 0.095, 0);
        this.tone(540, 180, 0.045, 'square', 0.04, 0.01);
        break;
      case 'woodSwing':
        this.noiseBurst(0.11, 'bandpass', 1400, 520, 0.09, 0);
        this.tone(290, 160, 0.09, 'triangle', 0.055, 0);
        break;
      case 'woodHitSword':
        if (!this.canPlay('woodHitSword', 40)) return;
        // Crisp kendo wooden THWACK / POCK!
        this.tone(640, 250, 0.068, 'triangle', 0.14, 0);
        this.noiseBurst(0.055, 'bandpass', 1800, 950, 0.14, 0);
        this.tone(125, 55, 0.09, 'sine', 0.13, 0);
        break;
      case 'woodFinisher':
        // Heavy 3rd-hit KACK-BOOM!
        this.tone(780, 180, 0.13, 'triangle', 0.17, 0);
        this.tone(140, 42, 0.2, 'sine', 0.2, 0);
        this.noiseBurst(0.11, 'bandpass', 2200, 680, 0.17, 0);
        this.noiseBurst(0.14, 'lowpass', 900, 200, 0.12, 0.02);
        break;
      case 'hammerSlam':
        this.tone(135, 36, 0.28, 'sine', 0.18, 0);
        this.tone(220, 58, 0.19, 'sawtooth', 0.095, 0);
        this.noiseBurst(0.24, 'lowpass', 1400, 220, 0.16, 0);
        this.noiseBurst(0.09, 'highpass', 2800, 1200, 0.09, 0.01);
        break;
      case 'kill':
        if (!this.canPlay('kill', 65)) return;
        this.tone(380, 140, 0.085, 'sawtooth', 0.045);
        this.noiseBurst(0.06, 'lowpass', 1200, 400, 0.045);
        break;
      case 'xp': {
        if (!this.canPlay('xp', 48)) return;
        const now = performance.now();
        if (now - this.lastXpTime < 380) {
          this.xpStreak = Math.min(8, this.xpStreak + 1);
        } else {
          this.xpStreak = 0;
        }
        this.lastXpTime = now;
        const pitch = 1 + this.xpStreak * 0.055;
        this.tone(780 * pitch, 1120 * pitch, 0.06, 'sine', 0.055);
        break;
      }
      case 'coin':
        if (!this.canPlay('coin', 50)) return;
        this.tone(1046.5, 1396.9, 0.08, 'triangle', 0.08, 0);
        this.tone(1567.98, 1567.98, 0.12, 'sine', 0.07, 0.045);
        break;
      case 'levelUp':
        this.tone(523.25, 523.25, 0.09, 'triangle', 0.11, 0);
        this.tone(659.25, 659.25, 0.09, 'triangle', 0.11, 0.07);
        this.tone(783.99, 783.99, 0.09, 'triangle', 0.11, 0.14);
        this.tone(1046.5, 1046.5, 0.28, 'triangle', 0.13, 0.21);
        this.tone(1318.5, 1318.5, 0.22, 'sine', 0.08, 0.26);
        break;
      case 'hurt':
        if (!this.canPlay('hurt', 160)) return;
        this.noiseBurst(0.14, 'lowpass', 900, 260, 0.12);
        this.tone(190, 68, 0.18, 'sawtooth', 0.11);
        break;
      case 'lightning':
        this.noiseBurst(0.24, 'bandpass', 3200, 420, 0.12);
        this.tone(1320, 160, 0.18, 'sawtooth', 0.075);
        this.tone(680, 82, 0.22, 'square', 0.045, 0.03);
        break;
      case 'bomb':
        this.noiseBurst(0.28, 'lowpass', 980, 180, 0.16);
        this.tone(160, 42, 0.26, 'sawtooth', 0.12);
        break;
      case 'heal':
        this.tone(523.25, 783.99, 0.13, 'sine', 0.1, 0);
        this.tone(659.25, 1046.5, 0.2, 'sine', 0.1, 0.08);
        break;
      case 'magnet':
        this.tone(420, 980, 0.18, 'triangle', 0.1, 0);
        this.tone(980, 1380, 0.18, 'sine', 0.08, 0.12);
        break;
      case 'bossWarn':
        this.tone(220, 175, 0.24, 'sawtooth', 0.11, 0);
        this.tone(220, 175, 0.24, 'sawtooth', 0.11, 0.28);
        this.tone(310, 148, 0.42, 'sawtooth', 0.13, 0.56);
        this.noiseBurst(0.32, 'lowpass', 600, 220, 0.08, 0.56);
        break;
      case 'bossDash':
        this.noiseBurst(0.22, 'bandpass', 1100, 320, 0.12);
        this.tone(240, 92, 0.22, 'sawtooth', 0.09);
        break;
      case 'bossShoot':
        if (!this.canPlay('bossShoot', 120)) return;
        this.tone(380, 180, 0.12, 'square', 0.06);
        this.noiseBurst(0.08, 'bandpass', 1600, 700, 0.06);
        break;
      case 'woodHit':
        if (!this.canPlay('woodHit', 65)) return;
        this.tone(190, 95, 0.055, 'triangle', 0.07);
        this.noiseBurst(0.035, 'bandpass', 950, 520, 0.055);
        break;
      case 'deskBreak':
        this.noiseBurst(0.26, 'lowpass', 1350, 260, 0.15);
        this.tone(180, 58, 0.2, 'sawtooth', 0.1);
        this.tone(420, 180, 0.11, 'square', 0.055, 0.03);
        break;
      case 'boing':
        this.tone(180, 540, 0.16, 'sine', 0.12, 0);
        this.tone(540, 320, 0.12, 'triangle', 0.08, 0.09);
        break;
      case 'splash':
        this.noiseBurst(0.32, 'bandpass', 1600, 480, 0.14, 0);
        this.tone(520, 210, 0.2, 'sine', 0.08, 0);
        this.tone(720, 960, 0.1, 'sine', 0.05, 0.08);
        break;
      case 'bookshelf':
        this.noiseBurst(0.36, 'lowpass', 950, 160, 0.16, 0);
        this.tone(140, 46, 0.28, 'sawtooth', 0.13, 0);
        this.tone(260, 110, 0.14, 'square', 0.05, 0.09);
        this.tone(190, 95, 0.12, 'triangle', 0.06, 0.18);
        break;
      case 'bowling':
        if (!this.canPlay('bowling', 70)) return;
        this.noiseBurst(0.08, 'bandpass', 1400, 600, 0.1);
        this.tone(320, 120, 0.11, 'triangle', 0.1);
        break;
      case 'bossDefeat':
        this.noiseBurst(0.3, 'lowpass', 1400, 220, 0.12, 0);
        this.tone(392, 523.25, 0.13, 'triangle', 0.12, 0);
        this.tone(523.25, 659.25, 0.13, 'triangle', 0.12, 0.11);
        this.tone(659.25, 783.99, 0.13, 'triangle', 0.12, 0.22);
        this.tone(783.99, 1046.5, 0.45, 'triangle', 0.14, 0.33);
        break;
      case 'chestOpen':
        this.tone(523.25, 659.25, 0.1, 'triangle', 0.11, 0);
        this.tone(659.25, 783.99, 0.1, 'triangle', 0.11, 0.09);
        this.tone(783.99, 1046.5, 0.14, 'sine', 0.12, 0.18);
        break;
      case 'chestReveal':
        this.tone(880, 1174.66, 0.16, 'triangle', 0.13, 0);
        this.tone(1174.66, 1567.98, 0.28, 'sine', 0.12, 0.1);
        break;
      case 'evolve':
        this.tone(392, 523.25, 0.11, 'triangle', 0.13, 0);
        this.tone(523.25, 659.25, 0.11, 'triangle', 0.13, 0.09);
        this.tone(659.25, 783.99, 0.11, 'triangle', 0.13, 0.18);
        this.tone(783.99, 1046.5, 0.14, 'triangle', 0.14, 0.27);
        this.tone(1046.5, 1567.98, 0.48, 'sine', 0.16, 0.37);
        this.noiseBurst(0.28, 'highpass', 2400, 6200, 0.09, 0.36);
        break;
      case 'schoolBell':
        // Classic Taiwanese school chime (Mi-Do-Re-Sol)
        this.tone(659.25, 659.25, 0.24, 'sine', 0.13, 0);
        this.tone(523.25, 523.25, 0.24, 'sine', 0.12, 0.26);
        this.tone(587.33, 587.33, 0.24, 'sine', 0.12, 0.52);
        this.tone(392.0, 392.0, 0.42, 'sine', 0.13, 0.78);
        break;
      case 'feverStart':
        this.tone(440, 880, 0.16, 'sawtooth', 0.09, 0);
        this.tone(587.33, 1174.66, 0.18, 'triangle', 0.12, 0.08);
        this.tone(880, 1760, 0.32, 'sine', 0.13, 0.18);
        this.noiseBurst(0.22, 'bandpass', 1800, 4800, 0.1, 0.16);
        break;
      case 'achievement':
        this.tone(783.99, 783.99, 0.09, 'triangle', 0.12, 0);
        this.tone(1046.5, 1046.5, 0.09, 'triangle', 0.12, 0.08);
        this.tone(1318.5, 1318.5, 0.1, 'triangle', 0.12, 0.16);
        this.tone(1567.98, 1567.98, 0.32, 'sine', 0.14, 0.24);
        break;
      case 'vending':
        this.noiseBurst(0.14, 'bandpass', 1200, 600, 0.11, 0);
        this.tone(240, 140, 0.12, 'triangle', 0.11, 0.06);
        this.tone(660, 990, 0.18, 'sine', 0.11, 0.16);
        break;
      case 'victory':
        this.tone(523.25, 523.25, 0.12, 'triangle', 0.12, 0);
        this.tone(659.25, 659.25, 0.12, 'triangle', 0.12, 0.1);
        this.tone(783.99, 783.99, 0.12, 'triangle', 0.12, 0.2);
        this.tone(1046.5, 1046.5, 0.5, 'triangle', 0.15, 0.3);
        this.tone(1318.5, 1318.5, 0.44, 'sine', 0.1, 0.42);
        break;
      case 'gameOver':
        this.tone(293.66, 260, 0.22, 'sawtooth', 0.1, 0);
        this.tone(261.63, 220, 0.24, 'sawtooth', 0.1, 0.2);
        this.tone(220, 125, 0.45, 'sawtooth', 0.11, 0.42);
        break;
    }
  }
}
