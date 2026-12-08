// Web Audio sound manager. Missing files are silent. Unlocks on the first user gesture (mobile).
import { SOUND_FALLBACK, SOUND_NAMES, soundUrl, voiceUrl, type SoundName } from '../assets';

const MUTE_KEY = 'chesslitics:muted';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundName, AudioBuffer>();
  private loading: Promise<void> | null = null;
  private listeners = new Set<(muted: boolean) => void>();
  private gain: GainNode | null = null;
  muted = readMuted();
  /** 0..1, from the settings (src/settings.ts). */
  volume = 1;

  /** Call once on startup; also attaches the first-gesture unlock. */
  init(): void {
    const unlock = () => {
      this.ensureCtx();
      if (this.ctx?.state === 'suspended') void this.ctx.resume();
      // iOS needs a sound started inside the gesture.
      if (this.ctx) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.ctx.createBuffer(1, 1, 22050);
        src.connect(this.ctx.destination);
        src.start(0);
      }
      void this.load();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }

  private ensureCtx(): void {
    if (this.ctx) return;
    try {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.gain) this.gain.gain.value = v;
  }

  private load(): Promise<void> {
    if (this.loading) return this.loading;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.loading = Promise.all(
      SOUND_NAMES.map(async (n) => {
        const url = soundUrl(n);
        if (!url) return;
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          this.buffers.set(n, await ctx.decodeAudioData(await res.arrayBuffer()));
        } catch {
          /* placeholder: silence */
        }
      }),
    ).then(() => undefined);
    return this.loading;
  }

  async play(name: SoundName): Promise<void> {
    if (this.muted || this.volume <= 0) return;
    this.ensureCtx();
    if (!this.ctx) return;
    await this.load();
    // Optional sounds fall back to a stock one until their own file is added.
    const buf = this.buffers.get(name) ?? (SOUND_FALLBACK[name] && this.buffers.get(SOUND_FALLBACK[name]!));
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.gain ?? this.ctx.destination);
    src.start();
  }

  private voice: AudioBufferSourceNode | null = null;
  private voices = new Map<string, Promise<AudioBuffer | null>>();
  /** Bumped by every play/stop, so a clip that finishes loading after a newer line was asked for stays quiet. */
  private voiceSeq = 0;
  private talkListeners = new Set<(talking: boolean) => void>();
  /** True while a voice line is playing (Verity's mouth is open). */
  talking = false;

  private setTalking(t: boolean): void {
    if (this.talking === t) return;
    this.talking = t;
    this.talkListeners.forEach((l) => l(t));
  }

  /** Fetches and decodes a voice clip once; null when the file doesn't exist. */
  private loadVoice(name: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    const url = voiceUrl(name);
    if (!ctx || !url) return Promise.resolve(null);
    let p = this.voices.get(name);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => {
          this.voices.delete(name); // let a later play try again
          return null;
        });
      this.voices.set(name, p);
    }
    return p;
  }

  /** Starts loading voice clips in the background, so they play without a delay later. */
  preloadVoices(names: string[]): void {
    this.ensureCtx();
    names.forEach((n) => void this.loadVoice(n));
  }

  /**
   * Plays a spoken line (a file in public/assets/sounds, by name): any line still being spoken stops first,
   * so voices never talk over each other. Resolves with the clip's length in ms, or 0 when nothing played
   * (muted, or no file).
   */
  async playVoice(name: string): Promise<number> {
    if (this.muted || this.volume <= 0) return 0;
    this.ensureCtx();
    if (!this.ctx) return 0;
    const my = ++this.voiceSeq;
    const buf = await this.loadVoice(name);
    if (!buf || this.muted || my !== this.voiceSeq) return 0;
    this.stopVoice();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.gain ?? this.ctx.destination);
    src.onended = () => {
      if (this.voice !== src) return;
      this.voice = null;
      this.setTalking(false);
    };
    src.start();
    this.voice = src;
    this.setTalking(true);
    return buf.duration * 1000;
  }

  private talkTimer: number | undefined;

  /** Opens the talking mouth for `ms` with no sound: for a line with no voice file, or while muted. */
  talkFor(ms: number): void {
    this.stopVoice();
    this.setTalking(true);
    this.talkTimer = window.setTimeout(() => this.setTalking(false), ms);
  }

  stopVoice(): void {
    clearTimeout(this.talkTimer);
    this.voiceSeq++;
    const v = this.voice;
    this.voice = null; // first, so its onended doesn't count as the new line ending
    try {
      v?.stop();
    } catch {
      /* already stopped */
    }
    this.setTalking(false);
  }

  onTalking(l: (talking: boolean) => void): () => void {
    this.talkListeners.add(l);
    return () => this.talkListeners.delete(l);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (m) this.stopVoice();
    try {
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    this.listeners.forEach((l) => l(m));
  }

  toggle(): void {
    this.setMuted(!this.muted);
  }

  subscribe(l: (muted: boolean) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
}

export const sound = new SoundManager();
