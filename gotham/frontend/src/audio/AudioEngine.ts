export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export type EQPresetName = 'Flat' | 'Bass Boost' | 'Vocal' | 'Rock' | 'Electronic';

export const EQ_PRESETS: Record<EQPresetName, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Bass Boost': [6, 5, 4, 2, 0.5, 0, 0, 0.5, 1, 1.5],
  Vocal: [-2, -1.5, -0.5, 1.5, 3.5, 4, 3.5, 2, 0.5, -0.5],
  Rock: [4.5, 3.5, 2, 0.5, -1, -0.5, 1.5, 3, 4, 4.5],
  Electronic: [5, 4, 2, 0, -1.5, 1, 2.5, 3.5, 4.5, 5],
};

export interface MediaSessionMetadataInput {
  title: string;
  artist: string;
  album: string;
  artUrl?: string;
}

export interface AudioEngineCallbacks {
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onPlayStateChange?: (playing: boolean) => void;
  onNext?: () => void;
  onPrev?: () => void;
  onError?: (message: string) => void;
}

/**
 * Web Audio API playback engine:
 * <audio> -> MediaElementAudioSourceNode -> 10-band BiquadFilterNode EQ
 * -> DynamicsCompressorNode -> AnalyserNode (fftSize=256) -> destination
 */
export class AudioEngine {
  private audio: HTMLAudioElement;
  private preloadAudio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private callbacks: AudioEngineCallbacks = {};
  private eqGains: number[] = [...EQ_PRESETS.Flat];
  private preloadedUrl = '';

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';

    // Secondary hidden audio element used to warm HTTP Range/buffer cache for the next track
    this.preloadAudio = new Audio();
    this.preloadAudio.crossOrigin = 'anonymous';
    this.preloadAudio.preload = 'auto';
    this.preloadAudio.muted = true;

    this.bindAudioEvents();
  }

  public setCallbacks(callbacks: AudioEngineCallbacks): void {
    this.callbacks = callbacks;
    this.registerMediaSessionHandlers();
  }

  private ensureAudioGraph(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(this.audio);

    const filters = EQ_FREQUENCIES.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      if (idx === 0) {
        filter.type = 'lowshelf';
      } else if (idx === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.4;
      }
      filter.frequency.value = freq;
      filter.gain.value = this.eqGains[idx] ?? 0;
      return filter;
    });

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 24;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.25;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    // Chain: source -> eq[0..9] -> compressor -> analyser -> destination
    let prev: AudioNode = source;
    for (const filter of filters) {
      prev.connect(filter);
      prev = filter;
    }
    prev.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.sourceNode = source;
    this.eqNodes = filters;
    this.compressorNode = compressor;
    this.analyserNode = analyser;
  }

  private bindAudioEvents(): void {
    this.audio.addEventListener('timeupdate', () => {
      const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.callbacks.onTimeUpdate?.(this.audio.currentTime, dur);
      this.updateMediaSessionPosition(this.audio.currentTime, dur);
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
      this.callbacks.onTimeUpdate?.(this.audio.currentTime, dur);
    });

    this.audio.addEventListener('play', () => {
      this.callbacks.onPlayStateChange?.(true);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    });

    this.audio.addEventListener('pause', () => {
      this.callbacks.onPlayStateChange?.(false);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    });

    this.audio.addEventListener('ended', () => {
      this.callbacks.onEnded?.();
    });

    this.audio.addEventListener('error', () => {
      const code = this.audio.error?.code;
      this.callbacks.onError?.(`Audio playback error${code ? ` (code ${code})` : ''}`);
    });
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  public async loadAndPlay(streamUrl: string, meta?: MediaSessionMetadataInput): Promise<void> {
    this.ensureAudioGraph();
    if (this.audio.src !== new URL(streamUrl, window.location.origin).href) {
      this.audio.src = streamUrl;
      this.audio.load();
    }
    if (meta) {
      this.updateMediaSessionMetadata(meta);
    }
    await this.audio.play();
  }

  public prebufferNext(streamUrl: string | null): void {
    if (!streamUrl) {
      this.preloadedUrl = '';
      this.preloadAudio.removeAttribute('src');
      return;
    }
    if (this.preloadedUrl === streamUrl) return;
    this.preloadedUrl = streamUrl;
    this.preloadAudio.src = streamUrl;
    this.preloadAudio.load();
  }

  public async play(): Promise<void> {
    this.ensureAudioGraph();
    await this.audio.play();
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const dur = Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
    const clamped = Math.max(0, dur > 0 ? Math.min(seconds, dur) : seconds);
    this.audio.currentTime = clamped;
    this.callbacks.onTimeUpdate?.(clamped, dur);
  }

  public setVolume(volume: number): void {
    this.audio.volume = Math.max(0, Math.min(1, volume));
  }

  public setMuted(muted: boolean): void {
    this.audio.muted = muted;
  }

  public setEQBand(index: number, gainDb: number): void {
    if (index < 0 || index >= EQ_FREQUENCIES.length) return;
    const clamped = Math.max(-12, Math.min(12, gainDb));
    this.eqGains[index] = clamped;
    const node = this.eqNodes[index];
    if (node && this.ctx) {
      node.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.015);
    }
  }

  public applyEQPreset(gains: number[]): void {
    for (let i = 0; i < EQ_FREQUENCIES.length; i++) {
      this.setEQBand(i, gains[i] ?? 0);
    }
  }

  public updateMediaSessionMetadata(meta: MediaSessionMetadataInput): void {
    if (!('mediaSession' in navigator)) return;
    const artwork: MediaImage[] = meta.artUrl
      ? [{ src: new URL(meta.artUrl, window.location.origin).href, sizes: '400x400', type: 'image/jpeg' }]
      : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      artwork,
    });
  }

  private updateMediaSessionPosition(position: number, duration: number): void {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!Number.isFinite(duration) || duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position: Math.min(position, duration),
      });
    } catch {
      // Ignore transient invalid position states during track switches
    }
  }

  private registerMediaSessionHandlers(): void {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => void this.play());
    ms.setActionHandler('pause', () => this.pause());
    ms.setActionHandler('previoustrack', () => this.callbacks.onPrev?.());
    ms.setActionHandler('nexttrack', () => this.callbacks.onNext?.());
    ms.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) this.seek(details.seekTime);
    });
    ms.setActionHandler('seekbackward', (details) => {
      this.seek(this.audio.currentTime - (details.seekOffset ?? 10));
    });
    ms.setActionHandler('seekforward', (details) => {
      this.seek(this.audio.currentTime + (details.seekOffset ?? 10));
    });
  }

  public dispose(): void {
    this.audio.pause();
    this.sourceNode?.disconnect();
    this.compressorNode?.disconnect();
    this.analyserNode?.disconnect();
    void this.ctx?.close();
  }
}

export const sharedAudioEngine = new AudioEngine();
