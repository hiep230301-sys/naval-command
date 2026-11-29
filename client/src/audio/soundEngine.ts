export type SoundEffectId =
  | 'click'
  | 'place'
  | 'rotate'
  | 'error'
  | 'ready'
  | 'cannon_fire'
  | 'torpedo_launch'
  | 'hit_explosion'
  | 'armor_clang'
  | 'water_splash'
  | 'ship_sunk'
  | 'mine_blast'
  | 'crate_pickup'
  | 'sonar_ping'
  | 'napalm_burn'
  | 'victory'
  | 'defeat'
  | 'radio_beep';

export type BgmTrackId = 'lobby' | 'battle' | 'none';

const MUTE_STORAGE_KEY = 'naval_command_sound_muted';
const SFX_VOL_STORAGE_KEY = 'naval_command_sfx_vol';
const BGM_VOL_STORAGE_KEY = 'naval_command_bgm_vol';

const BGM_SOURCES: Record<Exclude<BgmTrackId, 'none'>, string> = {
  lobby: '/audio/bgm-lobby.mp3',
  battle: '/audio/bgm-battle.mp3',
};

class NavalSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private sfxVolume = 0.75;
  private bgmVolume = 0.35;
  private currentBgmTrack: BgmTrackId = 'none';
  private bgmElements: Partial<Record<Exclude<BgmTrackId, 'none'>, HTMLAudioElement>> = {};
  private unlockBound = false;
  private userUnlocked = false;
  private listeners = new Set<() => void>();

  constructor() {
    this.muted = this.readStoredMute();
    this.sfxVolume = this.readStoredNumber(SFX_VOL_STORAGE_KEY, 0.75);
    this.bgmVolume = this.readStoredNumber(BGM_VOL_STORAGE_KEY, 0.35);
    this.bindAutoplayUnlock();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  private readStoredMute(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private readStoredNumber(key: string, fallback: number): number {
    if (typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
      return fallback;
    } catch {
      return fallback;
    }
  }

  private writeStorage(key: string, val: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, val);
    } catch {
      // Ignore storage quota or privacy mode errors
    }
  }

  private bindAutoplayUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;

    const unlock = () => {
      this.userUnlocked = true;
      const ctx = this.getContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      this.syncBgmPlayback();
      if (ctx && ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private getOrCreateBgmElement(track: Exclude<BgmTrackId, 'none'>): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    let el = this.bgmElements[track];
    if (!el) {
      el = new Audio(BGM_SOURCES[track]);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.muted ? 0 : this.bgmVolume;
      this.bgmElements[track] = el;
    }
    return el;
  }

  private syncBgmPlayback(): void {
    if (typeof window === 'undefined') return;
    const tracks: Array<Exclude<BgmTrackId, 'none'>> = ['lobby', 'battle'];
    for (const key of tracks) {
      const isTarget = this.currentBgmTrack === key;
      const el = isTarget ? this.getOrCreateBgmElement(key) : this.bgmElements[key];
      if (!el) continue;

      if (!isTarget || this.muted || this.bgmVolume <= 0.001) {
        el.pause();
      } else {
        el.volume = Math.max(0, Math.min(1, this.bgmVolume));
        if (el.paused && this.userUnlocked) {
          el.play().catch(() => {});
        }
      }
    }
  }

  public setBgmTrack(track: BgmTrackId): void {
    if (this.currentBgmTrack === track) {
      this.syncBgmPlayback();
      return;
    }
    this.currentBgmTrack = track;
    this.syncBgmPlayback();
    this.notify();
  }

  public getBgmTrack(): BgmTrackId {
    return this.currentBgmTrack;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.writeStorage(SFX_VOL_STORAGE_KEY, this.sfxVolume.toFixed(2));
    if (this.sfxVolume > 0 && this.muted) {
      this.muted = false;
      this.writeStorage(MUTE_STORAGE_KEY, '0');
      this.syncBgmPlayback();
    }
    this.notify();
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setBgmVolume(vol: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    this.writeStorage(BGM_VOL_STORAGE_KEY, this.bgmVolume.toFixed(2));
    if (this.bgmVolume > 0 && this.muted) {
      this.muted = false;
      this.writeStorage(MUTE_STORAGE_KEY, '0');
    }
    this.syncBgmPlayback();
    this.notify();
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const durationSeconds = 1.5;
    const length = Math.floor(ctx.sampleRate * durationSeconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.writeStorage(MUTE_STORAGE_KEY, muted ? '1' : '0');
    this.syncBgmPlayback();
    this.notify();
  }

  public toggleMute(): boolean {
    this.userUnlocked = true;
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.play('click');
    }
    return this.muted;
  }

  public play(sfx: SoundEffectId): void {
    this.userUnlocked = true;
    this.syncBgmPlayback();
    if (this.muted || this.sfxVolume <= 0.001) return;
    const ctx = this.getContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      switch (sfx) {
        case 'click':
          this.synthClick(ctx, now);
          break;
        case 'place':
          this.synthPlace(ctx, now);
          break;
        case 'rotate':
          this.synthRotate(ctx, now);
          break;
        case 'error':
          this.synthError(ctx, now);
          break;
        case 'ready':
          this.synthReady(ctx, now);
          break;
        case 'cannon_fire':
          this.synthCannonFire(ctx, now);
          break;
        case 'torpedo_launch':
          this.synthTorpedoLaunch(ctx, now);
          break;
        case 'hit_explosion':
          this.synthHitExplosion(ctx, now);
          break;
        case 'armor_clang':
          this.synthArmorClang(ctx, now);
          break;
        case 'water_splash':
          this.synthWaterSplash(ctx, now);
          break;
        case 'ship_sunk':
          this.synthShipSunk(ctx, now);
          break;
        case 'mine_blast':
          this.synthMineBlast(ctx, now);
          break;
        case 'crate_pickup':
          this.synthCratePickup(ctx, now);
          break;
        case 'sonar_ping':
          this.synthSonarPing(ctx, now);
          break;
        case 'napalm_burn':
          this.synthNapalmBurn(ctx, now);
          break;
        case 'victory':
          this.synthVictory(ctx, now);
          break;
        case 'defeat':
          this.synthDefeat(ctx, now);
          break;
        case 'radio_beep':
          this.synthRadioBeep(ctx, now);
          break;
      }
    } catch {
      // Never break UI execution if audio hardware glitches
    }
  }

  private playTone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      startFreq: number;
      endFreq?: number;
      startTime: number;
      duration: number;
      gain: number;
      attack?: number;
    }
  ): void {
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(10, opts.startFreq), opts.startTime);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(10, opts.endFreq),
        opts.startTime + opts.duration
      );
    }

    const attack = opts.attack ?? 0.005;
    const peakGain = Math.max(0.0002, opts.gain * this.sfxVolume);
    gainNode.gain.setValueAtTime(0.0001, opts.startTime);
    gainNode.gain.linearRampToValueAtTime(peakGain, opts.startTime + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    opts: {
      filterType: BiquadFilterType;
      startCutoff: number;
      endCutoff?: number;
      q?: number;
      startTime: number;
      duration: number;
      gain: number;
      attack?: number;
    }
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(Math.max(20, opts.startCutoff), opts.startTime);
    if (opts.endCutoff !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endCutoff),
        opts.startTime + opts.duration
      );
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, opts.startTime);
    }

    const gainNode = ctx.createGain();
    const attack = opts.attack ?? 0.006;
    const peakGain = Math.max(0.0002, opts.gain * this.sfxVolume);
    gainNode.gain.setValueAtTime(0.0001, opts.startTime);
    gainNode.gain.linearRampToValueAtTime(peakGain, opts.startTime + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);

    src.start(opts.startTime);
    src.stop(opts.startTime + opts.duration + 0.02);
  }

  private synthClick(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 1150,
      endFreq: 620,
      startTime: now,
      duration: 0.045,
      gain: 0.14,
      attack: 0.002,
    });
  }

  private synthPlace(ctx: AudioContext, now: number): void {
    // Hull lock thump + mechanical latch
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 165,
      endFreq: 68,
      startTime: now,
      duration: 0.13,
      gain: 0.28,
      attack: 0.004,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 480,
      endFreq: 720,
      startTime: now + 0.03,
      duration: 0.06,
      gain: 0.14,
      attack: 0.003,
    });
  }

  private synthRotate(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 340,
      endFreq: 590,
      startTime: now,
      duration: 0.075,
      gain: 0.15,
      attack: 0.004,
    });
  }

  private synthError(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 195,
      endFreq: 155,
      startTime: now,
      duration: 0.09,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 155,
      endFreq: 118,
      startTime: now + 0.1,
      duration: 0.12,
      gain: 0.18,
    });
  }

  private synthReady(ctx: AudioContext, now: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: now + idx * 0.065,
        duration: 0.22,
        gain: 0.18,
        attack: 0.005,
      });
    });
  }

  private synthCannonFire(ctx: AudioContext, now: number): void {
    // 127mm Naval Deck Gun: sharp muzzle crack + sub punch
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 145,
      endFreq: 36,
      startTime: now,
      duration: 0.28,
      gain: 0.38,
      attack: 0.002,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'lowpass',
      startCutoff: 2400,
      endCutoff: 240,
      startTime: now,
      duration: 0.34,
      gain: 0.32,
      attack: 0.003,
    });
  }

  private synthTorpedoLaunch(ctx: AudioContext, now: number): void {
    // Compressed air tube hiss + underwater hydro-propeller sweep
    this.playFilteredNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 1600,
      endCutoff: 380,
      q: 3.5,
      startTime: now,
      duration: 0.48,
      gain: 0.26,
      attack: 0.015,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 280,
      endFreq: 85,
      startTime: now + 0.02,
      duration: 0.45,
      gain: 0.24,
      attack: 0.02,
    });
  }

  private synthHitExplosion(ctx: AudioContext, now: number): void {
    // Heavy sub-bass detonation + crunchy hull blast
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 118,
      endFreq: 26,
      startTime: now,
      duration: 0.52,
      gain: 0.45,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 88,
      endFreq: 30,
      startTime: now,
      duration: 0.35,
      gain: 0.22,
      attack: 0.004,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'lowpass',
      startCutoff: 1900,
      endCutoff: 140,
      startTime: now,
      duration: 0.58,
      gain: 0.38,
      attack: 0.004,
    });
  }

  private synthArmorClang(ctx: AudioContext, now: number): void {
    // Heavy 2-HP Armored Citadel steel clang + resonant metallic overtones
    const partials = [780, 1215, 1890, 2640];
    partials.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: idx % 2 === 0 ? 'triangle' : 'square',
        startFreq: freq,
        endFreq: freq * 0.96,
        startTime: now,
        duration: 0.38 - idx * 0.05,
        gain: 0.16 / (idx * 0.55 + 1),
        attack: 0.001,
      });
    });
    this.playFilteredNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 2800,
      endCutoff: 950,
      q: 4,
      startTime: now,
      duration: 0.18,
      gain: 0.24,
      attack: 0.002,
    });
  }

  private synthWaterSplash(ctx: AudioContext, now: number): void {
    // Plunge thud + rising/settling water plume
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 190,
      endFreq: 75,
      startTime: now,
      duration: 0.11,
      gain: 0.16,
      attack: 0.004,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 950,
      endCutoff: 360,
      q: 1.8,
      startTime: now + 0.02,
      duration: 0.42,
      gain: 0.24,
      attack: 0.025,
    });
  }

  private synthShipSunk(ctx: AudioContext, now: number): void {
    // Double catastrophic bulkhead blast + deep metallic hull groan
    this.synthHitExplosion(ctx, now);
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 132,
      endFreq: 34,
      startTime: now + 0.18,
      duration: 0.78,
      gain: 0.25,
      attack: 0.03,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'lowpass',
      startCutoff: 1200,
      endCutoff: 95,
      startTime: now + 0.2,
      duration: 0.75,
      gain: 0.34,
      attack: 0.02,
    });
  }

  private synthMineBlast(ctx: AudioContext, now: number): void {
    // Urgent proximity mine alarm sweep -> massive underwater shockwave
    this.playTone(ctx, {
      type: 'square',
      startFreq: 1480,
      endFreq: 920,
      startTime: now,
      duration: 0.065,
      gain: 0.2,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'square',
      startFreq: 1620,
      endFreq: 980,
      startTime: now + 0.07,
      duration: 0.065,
      gain: 0.22,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 105,
      endFreq: 22,
      startTime: now + 0.14,
      duration: 0.62,
      gain: 0.48,
      attack: 0.003,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'lowpass',
      startCutoff: 2200,
      endCutoff: 110,
      startTime: now + 0.14,
      duration: 0.64,
      gain: 0.4,
      attack: 0.003,
    });
  }

  private synthCratePickup(ctx: AudioContext, now: number): void {
    // Rising supply crate chime
    const arp = [587.33, 783.99, 987.77, 1174.66];
    arp.forEach((freq, idx) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: now + idx * 0.055,
        duration: 0.24,
        gain: 0.18,
        attack: 0.004,
      });
    });
  }

  private synthSonarPing(ctx: AudioContext, now: number): void {
    // High-Q resonant submarine sonar ping + distant underwater echo
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1360,
      endFreq: 1345,
      startTime: now,
      duration: 0.45,
      gain: 0.28,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 2720,
      endFreq: 2690,
      startTime: now,
      duration: 0.22,
      gain: 0.08,
      attack: 0.003,
    });
    // Echo reflection
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1350,
      endFreq: 1335,
      startTime: now + 0.28,
      duration: 0.48,
      gain: 0.11,
      attack: 0.006,
    });
  }

  private synthNapalmBurn(ctx: AudioContext, now: number): void {
    // Thermite whoosh + crackling fire swell
    this.playFilteredNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 420,
      endCutoff: 1450,
      q: 1.4,
      startTime: now,
      duration: 0.56,
      gain: 0.3,
      attack: 0.03,
    });
    this.playFilteredNoise(ctx, {
      filterType: 'highpass',
      startCutoff: 2400,
      endCutoff: 3600,
      startTime: now + 0.05,
      duration: 0.5,
      gain: 0.14,
      attack: 0.02,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 150,
      endFreq: 65,
      startTime: now,
      duration: 0.4,
      gain: 0.18,
      attack: 0.015,
    });
  }

  private synthVictory(ctx: AudioContext, now: number): void {
    const fanfare = [
      { freq: 392.0, delay: 0, dur: 0.16 },
      { freq: 523.25, delay: 0.14, dur: 0.16 },
      { freq: 659.25, delay: 0.28, dur: 0.18 },
      { freq: 783.99, delay: 0.44, dur: 0.24 },
      { freq: 1046.5, delay: 0.64, dur: 0.65 },
    ];
    for (const n of fanfare) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n.freq,
        startTime: now + n.delay,
        duration: n.dur,
        gain: 0.22,
        attack: 0.008,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: n.freq * 0.5,
        startTime: now + n.delay,
        duration: n.dur,
        gain: 0.14,
        attack: 0.01,
      });
    }
  }

  private synthDefeat(ctx: AudioContext, now: number): void {
    const motif = [
      { freq: 440.0, delay: 0, dur: 0.26 },
      { freq: 392.0, delay: 0.24, dur: 0.26 },
      { freq: 349.23, delay: 0.48, dur: 0.28 },
      { freq: 261.63, delay: 0.74, dur: 0.65 },
    ];
    for (const n of motif) {
      this.playTone(ctx, {
        type: 'sawtooth',
        startFreq: n.freq,
        endFreq: n.freq * 0.97,
        startTime: now + n.delay,
        duration: n.dur,
        gain: 0.14,
        attack: 0.015,
      });
    }
  }

  private synthRadioBeep(ctx: AudioContext, now: number): void {
    // VHF PTT squelch + crisp dual pip
    this.playFilteredNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 2200,
      q: 2.5,
      startTime: now,
      duration: 0.035,
      gain: 0.12,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1580,
      startTime: now + 0.03,
      duration: 0.05,
      gain: 0.14,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1920,
      startTime: now + 0.09,
      duration: 0.06,
      gain: 0.14,
      attack: 0.002,
    });
  }
}

export const soundEngine = new NavalSoundEngine();
