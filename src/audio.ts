const MUTE_KEY = 'stickman_survivors_muted_v1';

export type SfxName =
  | 'shoot'
  | 'hit'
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
  | 'bossDefeat'
  | 'victory'
  | 'buy'
  | 'gameOver'
  | 'click';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private lastPlayed: Partial<Record<SfxName, number>> = {};

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (!this.muted) this.play('click');
    return this.muted;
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
    if (!ctx) return;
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
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore
    }
  }

  public play(name: SfxName): void {
    if (this.muted) return;
    switch (name) {
      case 'click':
        this.tone(680, 460, 0.045, 'triangle', 0.06);
        break;
      case 'buy':
        this.tone(587.33, 587.33, 0.07, 'triangle', 0.09, 0);
        this.tone(880, 1174.66, 0.14, 'sine', 0.09, 0.06);
        break;
      case 'shoot':
        if (!this.canPlay('shoot', 75)) return;
        this.tone(540, 260, 0.05, 'triangle', 0.042);
        break;
      case 'scissor':
        if (!this.canPlay('scissor', 80)) return;
        this.tone(920, 320, 0.09, 'sawtooth', 0.045);
        this.tone(1180, 520, 0.07, 'triangle', 0.03, 0.035);
        break;
      case 'tape':
        if (!this.canPlay('tape', 90)) return;
        this.tone(360, 220, 0.08, 'sine', 0.06);
        break;
      case 'wave':
        if (!this.canPlay('wave', 100)) return;
        this.tone(320, 740, 0.16, 'triangle', 0.055);
        break;
      case 'laser':
        this.tone(1040, 240, 0.28, 'sawtooth', 0.075);
        break;
      case 'hit':
        if (!this.canPlay('hit', 58)) return;
        this.tone(240, 120, 0.04, 'square', 0.025);
        break;
      case 'kill':
        if (!this.canPlay('kill', 65)) return;
        this.tone(360, 160, 0.07, 'sawtooth', 0.03);
        break;
      case 'xp':
        if (!this.canPlay('xp', 48)) return;
        this.tone(880, 1180, 0.05, 'sine', 0.04);
        break;
      case 'coin':
        if (!this.canPlay('coin', 50)) return;
        this.tone(1046.5, 1396.9, 0.08, 'triangle', 0.06, 0);
        this.tone(1567.98, 1567.98, 0.1, 'sine', 0.05, 0.045);
        break;
      case 'levelUp':
        this.tone(523.25, 523.25, 0.08, 'triangle', 0.09, 0);
        this.tone(659.25, 659.25, 0.08, 'triangle', 0.09, 0.07);
        this.tone(783.99, 783.99, 0.08, 'triangle', 0.09, 0.14);
        this.tone(1046.5, 1046.5, 0.24, 'triangle', 0.11, 0.21);
        break;
      case 'hurt':
        if (!this.canPlay('hurt', 160)) return;
        this.tone(190, 72, 0.16, 'sawtooth', 0.085);
        break;
      case 'lightning':
        this.tone(1200, 180, 0.16, 'sawtooth', 0.055);
        this.tone(680, 90, 0.2, 'square', 0.03, 0.03);
        break;
      case 'bomb':
        this.tone(180, 48, 0.24, 'sawtooth', 0.085);
        this.tone(320, 70, 0.18, 'triangle', 0.065, 0.02);
        break;
      case 'heal':
        this.tone(523.25, 783.99, 0.12, 'sine', 0.08, 0);
        this.tone(659.25, 1046.5, 0.18, 'sine', 0.08, 0.08);
        break;
      case 'magnet':
        this.tone(420, 980, 0.18, 'triangle', 0.08, 0);
        this.tone(980, 1320, 0.16, 'sine', 0.06, 0.12);
        break;
      case 'bossWarn':
        this.tone(220, 180, 0.22, 'sawtooth', 0.09, 0);
        this.tone(220, 180, 0.22, 'sawtooth', 0.09, 0.28);
        this.tone(310, 155, 0.38, 'sawtooth', 0.1, 0.56);
        break;
      case 'bossDefeat':
        this.tone(392, 523.25, 0.12, 'triangle', 0.1, 0);
        this.tone(523.25, 659.25, 0.12, 'triangle', 0.1, 0.11);
        this.tone(659.25, 783.99, 0.12, 'triangle', 0.1, 0.22);
        this.tone(783.99, 1046.5, 0.42, 'triangle', 0.12, 0.33);
        break;
      case 'victory':
        this.tone(523.25, 523.25, 0.12, 'triangle', 0.1, 0);
        this.tone(659.25, 659.25, 0.12, 'triangle', 0.1, 0.1);
        this.tone(783.99, 783.99, 0.12, 'triangle', 0.1, 0.2);
        this.tone(1046.5, 1046.5, 0.48, 'triangle', 0.13, 0.3);
        this.tone(1318.5, 1318.5, 0.42, 'sine', 0.08, 0.42);
        break;
      case 'gameOver':
        this.tone(293.66, 260, 0.2, 'sawtooth', 0.08, 0);
        this.tone(261.63, 220, 0.22, 'sawtooth', 0.08, 0.2);
        this.tone(220, 130, 0.42, 'sawtooth', 0.09, 0.42);
        break;
    }
  }
}
