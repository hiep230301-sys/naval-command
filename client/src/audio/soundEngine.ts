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
  | 'rock_bonk'
  | 'ship_sunk'
  | 'mine_blast'
  | 'crate_pickup'
  | 'sonar_ping'
  | 'napalm_burn'
  | 'victory'
  | 'defeat'
  | 'radio_beep'
  | 'your_turn';

export type BgmScene = 'lobby' | 'battle';
export type BgmChoiceId = 'auto' | 'harbor' | 'tiki' | 'arcade' | 'groove';
export type ConcreteTrackId = Exclude<BgmChoiceId, 'auto'>;

export const BGM_TRACK_LIST: Array<{ id: BgmChoiceId; label: string }> = [
  { id: 'auto', label: 'Tự động đổi theo màn' },
  { id: 'harbor', label: 'Ra khơi vui nhộn' },
  { id: 'tiki', label: 'Đảo nhiệt đới Tiki' },
  { id: 'arcade', label: 'Đại chiến Arcade' },
  { id: 'groove', label: 'Nhịp điệu Chiến thuật' },
];

const TRACK_FILES: Record<ConcreteTrackId, string> = {
  harbor: '/audio/bgm-harbor-adventure.mp3',
  tiki: '/audio/bgm-island-tiki.mp3',
  arcade: '/audio/bgm-arcade-awake.mp3',
  groove: '/audio/bgm-tactical-groove.mp3',
};

type SampleKey = 'cannon_fire' | 'ship_hit' | 'ship_sunk' | 'heavy_blast';

const SAMPLE_FILES: Record<SampleKey, string> = {
  cannon_fire: '/audio/sfx-cannon-fire.ogg',
  ship_hit: '/audio/sfx-ship-hit.ogg',
  ship_sunk: '/audio/sfx-ship-sunk.ogg',
  heavy_blast: '/audio/sfx-heavy-blast.wav',
};

const MUTE_STORAGE_KEY = 'naval_command_sound_muted';
const SFX_VOL_STORAGE_KEY = 'naval_command_sfx_vol';
const BGM_VOL_STORAGE_KEY = 'naval_command_bgm_vol';
const BGM_CHOICE_STORAGE_KEY = 'naval_command_bgm_choice';

class NavalSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private sfxVolume = 0.8;
  private bgmVolume = 0.4;
  private currentScene: BgmScene = 'lobby';
  private bgmChoice: BgmChoiceId = 'auto';
  private bgmElements: Partial<Record<ConcreteTrackId, HTMLAudioElement>> = {};
  private sampleBuffers: Partial<Record<SampleKey, AudioBuffer>> = {};
  private samplesLoading = false;
  private bgmDucked = false;
  private duckTimer: number | null = null;
  private unlockBound = false;
  private userUnlocked = false;
  private listeners = new Set<() => void>();

  constructor() {
    this.muted = this.readStoredMute();
    this.sfxVolume = this.readStoredNumber(SFX_VOL_STORAGE_KEY, 0.8);
    this.bgmVolume = this.readStoredNumber(BGM_VOL_STORAGE_KEY, 0.4);
    this.bgmChoice = this.readStoredBgmChoice();
    this.bindAutoplayUnlock();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private readStoredMute(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private readStoredBgmChoice(): BgmChoiceId {
    if (typeof window === 'undefined') return 'auto';
    try {
      const val = window.localStorage.getItem(BGM_CHOICE_STORAGE_KEY) as BgmChoiceId | null;
      if (val && BGM_TRACK_LIST.some((t) => t.id === val)) return val;
    } catch {
      // ignore
    }
    return 'auto';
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
      // ignore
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
      this.preloadSamples();
      this.syncBgmPlayback();
      if (ctx && ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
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
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private resolveTargetTrack(): ConcreteTrackId {
    if (this.bgmChoice !== 'auto') return this.bgmChoice;
    return this.currentScene === 'lobby' ? 'harbor' : 'arcade';
  }

  private getOrCreateBgmElement(track: ConcreteTrackId): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    let el = this.bgmElements[track];
    if (!el) {
      el = new Audio(TRACK_FILES[track]);
      el.loop = true;
      el.preload = 'auto';
      el.volume = this.muted ? 0 : this.bgmVolume;
      this.bgmElements[track] = el;
    }
    return el;
  }

  private syncBgmPlayback(): void {
    if (typeof window === 'undefined') return;
    const activeTrack = this.resolveTargetTrack();
    const allTracks: ConcreteTrackId[] = ['harbor', 'tiki', 'arcade', 'groove'];

    for (const id of allTracks) {
      const isTarget = id === activeTrack;
      const el = isTarget ? this.getOrCreateBgmElement(id) : this.bgmElements[id];
      if (!el) continue;

      if (!isTarget || this.muted || this.bgmVolume <= 0.001) {
        el.pause();
      } else {
        const duckFactor = this.bgmDucked ? 0.22 : 1.0;
        el.volume = Math.max(0, Math.min(1, this.bgmVolume * duckFactor));
        if (el.paused && this.userUnlocked) {
          el.play().catch(() => {});
        }
      }
    }
  }

  private duckBgm(durationMs = 680): void {
    if (typeof window === 'undefined') return;
    this.bgmDucked = true;
    this.syncBgmPlayback();
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
    }
    this.duckTimer = window.setTimeout(() => {
      this.bgmDucked = false;
      this.duckTimer = null;
      this.syncBgmPlayback();
    }, durationMs);
  }

  private preloadSamples(): void {
    if (typeof window === 'undefined' || this.samplesLoading) return;
    const ctx = this.getContext();
    if (!ctx) return;
    this.samplesLoading = true;

    (Object.keys(SAMPLE_FILES) as SampleKey[]).forEach(async (key) => {
      try {
        const res = await fetch(SAMPLE_FILES[key]);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.sampleBuffers[key] = decoded;
      } catch {
        // Fallback synth still plays if sample decode fails
      }
    });
  }

  private playSample(
    ctx: AudioContext,
    key: SampleKey,
    gainMultiplier = 1.0,
    playbackRate = 1.0,
    delaySec = 0
  ): boolean {
    const buf = this.sampleBuffers[key];
    if (!buf) {
      this.preloadSamples();
      if (typeof Audio !== 'undefined') {
        try {
          const el = new Audio(SAMPLE_FILES[key]);
          el.volume = Math.max(0, Math.min(1, this.sfxVolume * Math.min(1, gainMultiplier)));
          el.playbackRate = playbackRate;
          if (delaySec > 0) {
            setTimeout(() => el.play().catch(() => {}), delaySec * 1000);
          } else {
            el.play().catch(() => {});
          }
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0.01, this.sfxVolume * gainMultiplier);

    src.connect(gainNode);
    gainNode.connect(ctx.destination);
    src.start(ctx.currentTime + delaySec);
    return true;
  }

  public setBgmTrack(scene: BgmScene): void {
    this.currentScene = scene;
    this.syncBgmPlayback();
    this.notify();
  }

  public getBgmChoice(): BgmChoiceId {
    return this.bgmChoice;
  }

  public setBgmChoice(choice: BgmChoiceId): void {
    this.userUnlocked = true;
    this.bgmChoice = choice;
    this.writeStorage(BGM_CHOICE_STORAGE_KEY, choice);
    this.syncBgmPlayback();
    this.notify();
  }

  public cycleNextBgmTrack(): void {
    const idx = BGM_TRACK_LIST.findIndex((t) => t.id === this.bgmChoice);
    const next = BGM_TRACK_LIST[(idx + 1) % BGM_TRACK_LIST.length].id;
    this.setBgmChoice(next);
    this.play('click');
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
    this.userUnlocked = true;
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    this.writeStorage(BGM_VOL_STORAGE_KEY, this.bgmVolume.toFixed(2));
    if (this.bgmVolume > 0 && this.muted) {
      this.muted = false;
      this.writeStorage(MUTE_STORAGE_KEY, '0');
    }
    this.syncBgmPlayback();
    this.notify();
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
    if (!this.muted) this.play('click');
    return this.muted;
  }

  /**
   * Plays playful arcade SFX. Optional comboCount (1..6+) scales pitch upward on consecutive hits!
   */
  public play(sfx: SoundEffectId, comboCount = 1): void {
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
          this.synthHitExplosion(ctx, now, comboCount);
          break;
        case 'armor_clang':
          this.synthArmorClang(ctx, now);
          break;
        case 'water_splash':
          this.synthWaterSplash(ctx, now);
          break;
        case 'rock_bonk':
          this.synthRockBonk(ctx, now);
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
          this.synthNapalmBurn(ctx, now, comboCount);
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
        case 'your_turn':
          this.synthYourTurn(ctx, now);
          break;
      }
    } catch {
      // ignore hardware audio errors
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
    osc.frequency.setValueAtTime(Math.max(15, opts.startFreq), opts.startTime);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(15, opts.endFreq),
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

  private playNoise(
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
    if (opts.q !== undefined) filter.Q.setValueAtTime(opts.q, opts.startTime);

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

  // Bubbly marimba UI pop
  private synthClick(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 660,
      endFreq: 990,
      startTime: now,
      duration: 0.055,
      gain: 0.16,
      attack: 0.003,
    });
  }

  // Bouncy two-note snap-in chord (C5 -> G5)
  private synthPlace(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 523.25,
      endFreq: 587.33,
      startTime: now,
      duration: 0.07,
      gain: 0.2,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 783.99,
      endFreq: 1046.5,
      startTime: now + 0.045,
      duration: 0.09,
      gain: 0.2,
    });
  }

  // Playful upward swish-blip
  private synthRotate(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 480,
      endFreq: 860,
      startTime: now,
      duration: 0.075,
      gain: 0.16,
    });
  }

  // Quirky cartoon "uh-uh" buzz
  private synthError(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 250,
      endFreq: 190,
      startTime: now,
      duration: 0.09,
      gain: 0.14,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 190,
      endFreq: 145,
      startTime: now + 0.095,
      duration: 0.12,
      gain: 0.14,
    });
  }

  // Cheerful "Anchors Aweigh!" 4-note fanfare
  private synthReady(ctx: AudioContext, now: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: freq,
        startTime: now + i * 0.065,
        duration: i === 3 ? 0.22 : 0.09,
        gain: 0.2,
      });
    });
  }

  // Real CC0 Naval Cannon + crisp whistle arc!
  private synthCannonFire(ctx: AudioContext, now: number): void {
    this.playSample(ctx, 'cannon_fire', 0.85, 1.02);
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 220,
      endFreq: 55,
      startTime: now,
      duration: 0.16,
      gain: 0.24,
      attack: 0.003,
    });
  }

  // Submarine bubbly *BLOOP-ZING* launch
  private synthTorpedoLaunch(ctx: AudioContext, now: number): void {
    const bubbles = [360, 520, 740, 980];
    bubbles.forEach((f, i) => {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: f,
        endFreq: f * 1.25,
        startTime: now + i * 0.035,
        duration: 0.06,
        gain: 0.16,
      });
    });
    this.playNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 500,
      endCutoff: 1800,
      q: 3,
      startTime: now + 0.03,
      duration: 0.22,
      gain: 0.18,
    });
  }

  // Real Heavy Naval Explosion + BGM Ducking + Rising Musical Combo Chime!
  private synthHitExplosion(ctx: AudioContext, now: number, comboCount = 1): void {
    this.duckBgm(650);
    // Real CC0 ship explosion impact + heavy blast punch!
    this.playSample(ctx, 'ship_hit', 1.25, 0.98 + Math.min(0.18, (comboCount - 1) * 0.04));
    this.playSample(ctx, 'heavy_blast', 1.15, 1.0);

    // Sub-bass thump for visceral chest punch
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 165,
      endFreq: 36,
      startTime: now,
      duration: 0.34,
      gain: 0.42,
      attack: 0.002,
    });

    // Musical pitch escalation per consecutive hit in the streak!
    const scaleMultipliers = [1, 1.122, 1.26, 1.498, 1.682, 2.0];
    const mult = scaleMultipliers[Math.min(scaleMultipliers.length - 1, Math.max(0, comboCount - 1))];

    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 587.33 * mult,
      startTime: now + 0.08,
      duration: 0.12,
      gain: 0.24,
    });
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 880 * mult,
      startTime: now + 0.15,
      duration: 0.22,
      gain: 0.26,
    });

    if (comboCount >= 3) {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: 1174.66 * mult,
        startTime: now + 0.22,
        duration: 0.24,
        gain: 0.22,
      });
    }
  }

  // Bouncy metallic shield *TING-DONG!* + combo sparkle
  private synthArmorClang(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'square',
      startFreq: 1046.5,
      endFreq: 987.77,
      startTime: now,
      duration: 0.14,
      gain: 0.14,
      attack: 0.002,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1567.98,
      endFreq: 2093,
      startTime: now + 0.05,
      duration: 0.22,
      gain: 0.2,
      attack: 0.002,
    });
  }

  // Playful cartoon "BÕM! blub-blub-blub" water splash!
  private synthWaterSplash(ctx: AudioContext, now: number): void {
    // Plop drop
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 420,
      endFreq: 135,
      startTime: now,
      duration: 0.11,
      gain: 0.22,
      attack: 0.003,
    });
    // Rising cute water bubbles!
    const bloops = [330, 490, 680];
    bloops.forEach((f, idx) => {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: f,
        endFreq: f * 1.38,
        startTime: now + 0.08 + idx * 0.05,
        duration: 0.065,
        gain: 0.16,
        attack: 0.003,
      });
    });
  }

  // Funny hollow rock "CỐC! pew-twang" when hitting a Hidden Submerged Reef!
  private synthRockBonk(ctx: AudioContext, now: number): void {
    // Hollow stone knock
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 310,
      endFreq: 140,
      startTime: now,
      duration: 0.09,
      gain: 0.28,
      attack: 0.002,
    });
    // Cartoon ricochet twang!
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 980,
      endFreq: 440,
      startTime: now + 0.045,
      duration: 0.16,
      gain: 0.18,
      attack: 0.003,
    });
  }

  // Catastrophic Real Ship-Destruction Blast + Secondary Boom + Arcade Fanfare!
  private synthShipSunk(ctx: AudioContext, now: number): void {
    this.duckBgm(1100);
    this.playSample(ctx, 'heavy_blast', 1.35, 0.88);
    this.playSample(ctx, 'ship_sunk', 1.35, 1.0, 0.06);

    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 150,
      endFreq: 32,
      startTime: now,
      duration: 0.55,
      gain: 0.45,
    });
    const fanfare = [
      { f: 523.25, t: 0.18, d: 0.09 },
      { f: 659.25, t: 0.26, d: 0.09 },
      { f: 783.99, t: 0.34, d: 0.09 },
      { f: 1046.5, t: 0.43, d: 0.13 },
      { f: 783.99, t: 0.55, d: 0.08 },
      { f: 1046.5, t: 0.63, d: 0.34 },
    ];
    for (const n of fanfare) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n.f,
        startTime: now + n.t,
        duration: n.d,
        gain: 0.26,
      });
    }
  }

  // Comical "WEE-OO WEE-OO" + Massive Underwater Mine Explosion!
  private synthMineBlast(ctx: AudioContext, now: number): void {
    this.duckBgm(1000);
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 880,
      endFreq: 440,
      startTime: now,
      duration: 0.11,
      gain: 0.2,
    });
    this.playTone(ctx, {
      type: 'sawtooth',
      startFreq: 880,
      endFreq: 320,
      startTime: now + 0.11,
      duration: 0.13,
      gain: 0.2,
    });
    this.playSample(ctx, 'heavy_blast', 1.4, 0.75, 0.2);
    this.playSample(ctx, 'ship_hit', 1.2, 0.85, 0.22);
    this.playTone(ctx, {
      type: 'triangle',
      startFreq: 180,
      endFreq: 32,
      startTime: now + 0.2,
      duration: 0.5,
      gain: 0.44,
    });
  }

  // Joyful RPG Treasure Chest Sparkle Arpeggio!
  private synthCratePickup(ctx: AudioContext, now: number): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(ctx, {
        type: 'sine',
        startFreq: f,
        startTime: now + i * 0.05,
        duration: i === notes.length - 1 ? 0.28 : 0.1,
        gain: 0.22,
        attack: 0.003,
      });
    });
  }

  // Bright crystal submarine Sonar Ping + harmonic fifth echo
  private synthSonarPing(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1174.66,
      startTime: now,
      duration: 0.26,
      gain: 0.22,
      attack: 0.003,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1760,
      startTime: now + 0.14,
      duration: 0.3,
      gain: 0.14,
      attack: 0.004,
    });
  }

  // Spicy fire whoosh + hit chime
  private synthNapalmBurn(ctx: AudioContext, now: number, comboCount = 1): void {
    this.synthHitExplosion(ctx, now, comboCount);
    this.playNoise(ctx, {
      filterType: 'bandpass',
      startCutoff: 900,
      endCutoff: 2400,
      q: 2,
      startTime: now + 0.06,
      duration: 0.32,
      gain: 0.2,
    });
  }

  // Joyful Arcade Victory Jingle!
  private synthVictory(ctx: AudioContext, now: number): void {
    const melody = [
      { f: 523.25, t: 0.0, d: 0.11 },
      { f: 659.25, t: 0.11, d: 0.11 },
      { f: 783.99, t: 0.22, d: 0.11 },
      { f: 1046.5, t: 0.34, d: 0.22 },
      { f: 783.99, t: 0.56, d: 0.11 },
      { f: 1046.5, t: 0.68, d: 0.45 },
    ];
    for (const m of melody) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: m.f,
        startTime: now + m.t,
        duration: m.d,
        gain: 0.26,
      });
    }
  }

  // Light-hearted playful cartoon "wah-wah-waaah" defeat melody
  private synthDefeat(ctx: AudioContext, now: number): void {
    const notes = [
      { f: 392.0, e: 380, t: 0.0, d: 0.2 },
      { f: 369.99, e: 358, t: 0.22, d: 0.2 },
      { f: 349.23, e: 338, t: 0.44, d: 0.2 },
      { f: 329.63, e: 270, t: 0.66, d: 0.5 },
    ];
    for (const n of notes) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n.f,
        endFreq: n.e,
        startTime: now + n.t,
        duration: n.d,
        gain: 0.22,
      });
    }
  }

  // Friendly upbeat chirp
  private synthRadioBeep(ctx: AudioContext, now: number): void {
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 880,
      startTime: now,
      duration: 0.055,
      gain: 0.16,
    });
    this.playTone(ctx, {
      type: 'sine',
      startFreq: 1174.66,
      startTime: now + 0.06,
      duration: 0.08,
      gain: 0.16,
    });
  }

  // Distinct bright 3-note "Your Turn!" bell chime (G5 -> B5 -> E6) with light BGM ducking
  private synthYourTurn(ctx: AudioContext, now: number): void {
    this.duckBgm(420);
    const notes = [
      { f: 783.99, t: 0.0, d: 0.11 },
      { f: 987.77, t: 0.085, d: 0.11 },
      { f: 1318.51, t: 0.17, d: 0.28 },
    ];
    for (const n of notes) {
      this.playTone(ctx, {
        type: 'triangle',
        startFreq: n.f,
        startTime: now + n.t,
        duration: n.d,
        gain: 0.28,
        attack: 0.004,
      });
      this.playTone(ctx, {
        type: 'sine',
        startFreq: n.f * 2,
        startTime: now + n.t,
        duration: n.d * 0.7,
        gain: 0.1,
        attack: 0.004,
      });
    }
  }
}

export const soundEngine = new NavalSoundEngine();
