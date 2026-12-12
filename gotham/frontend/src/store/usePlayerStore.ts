import { useSyncExternalStore } from 'react';
import { Events } from '@wailsio/runtime';
import type { Playlist, Track } from '../../bindings/gotham/internal/audio/models';
import {
  AddFolder as bindAddFolder,
  AddToPlaylist as bindAddToPlaylist,
  CreatePlaylist as bindCreatePlaylist,
  GetFolders as bindGetFolders,
  GetPlaylists as bindGetPlaylists,
  GetTracks as bindGetTracks,
  RemoveFolder as bindRemoveFolder,
} from '../../bindings/gotham/libraryservice';
import {
  EQ_PRESETS,
  type EQPresetName,
  sharedAudioEngine,
} from '../audio/AudioEngine';

export type LoopMode = 'off' | 'all' | 'one';

export interface PlayerState {
  tracks: Track[];
  folders: string[];
  playlists: Playlist[];
  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  loopMode: LoopMode;
  eqBands: number[];
  eqPreset: EQPresetName | 'Custom';
  favorites: string[];
  accentColor: string;
  isScanning: boolean;
  error: string | null;
}

interface MiniSyncPayload {
  track: Track | null;
  isPlaying: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  accentColor: string;
}

interface MiniCommandPayload {
  action: 'toggle' | 'next' | 'prev';
}

const FAVORITES_KEY = 'gotham:favorites';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class PlayerStore {
  private state: PlayerState = {
    tracks: [],
    folders: [],
    playlists: [],
    queue: [],
    currentIndex: -1,
    currentTrack: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    isMuted: false,
    shuffle: false,
    loopMode: 'off',
    eqBands: [...EQ_PRESETS.Flat],
    eqPreset: 'Flat',
    favorites: typeof window !== 'undefined' ? loadFavorites() : [],
    accentColor: 'rgb(34, 211, 238)',
    isScanning: false,
    error: null,
  };

  private listeners = new Set<() => void>();
  private isMiniWindow =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mode') === 'mini';

  constructor() {
    sharedAudioEngine.setVolume(this.state.volume);
    sharedAudioEngine.setCallbacks({
      onTimeUpdate: (currentTime, duration) => {
        this.setState({
          currentTime,
          duration: duration || this.state.currentTrack?.duration || 0,
        });
        this.broadcastSummary();
      },
      onPlayStateChange: (isPlaying) => {
        this.setState({ isPlaying });
        this.broadcastSummary();
      },
      onEnded: () => {
        void this.handleTrackEnded();
      },
      onNext: () => {
        void this.next();
      },
      onPrev: () => {
        void this.prev();
      },
      onError: (error) => {
        this.setState({ error, isPlaying: false });
      },
    });

    if (typeof window !== 'undefined') {
      Events.On('gotham:mini-sync', (ev) => {
        if (!this.isMiniWindow) return;
        const payload = ev.data as Partial<MiniSyncPayload> | undefined;
        if (payload) {
          this.setState({
            currentTrack: payload.track !== undefined ? payload.track : this.state.currentTrack,
            isPlaying: payload.isPlaying ?? this.state.isPlaying,
            currentTime: payload.currentTime ?? this.state.currentTime,
            duration: payload.duration ?? this.state.duration,
            accentColor: payload.accentColor ?? this.state.accentColor,
          });
        }
      });

      Events.On('gotham:mini-command', (ev) => {
        if (this.isMiniWindow) return;
        const payload = ev.data as MiniCommandPayload | undefined;
        if (!payload) return;
        if (payload.action === 'toggle') void this.togglePlay();
        else if (payload.action === 'next') void this.next();
        else if (payload.action === 'prev') void this.prev();
      });

      Events.On('gotham:mini-request-sync', () => {
        if (!this.isMiniWindow) {
          this.broadcastSummary();
        }
      });

      if (this.isMiniWindow) {
        try {
          void Events.Emit('gotham:mini-request-sync', { requested: true });
        } catch {
          // Ignore outside Wails runtime
        }
      }
    }
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public getSnapshot = (): PlayerState => this.state;

  private setState(patch: Partial<PlayerState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private broadcastSummary(): void {
    if (this.isMiniWindow) return;
    const dur = this.state.duration || this.state.currentTrack?.duration || 0;
    const progress = dur > 0 ? Math.min(1, Math.max(0, this.state.currentTime / dur)) : 0;
    const payload: MiniSyncPayload = {
      track: this.state.currentTrack,
      isPlaying: this.state.isPlaying,
      progress,
      currentTime: this.state.currentTime,
      duration: dur,
      accentColor: this.state.accentColor,
    };
    try {
      void Events.Emit('gotham:mini-sync', payload);
    } catch {
      // Ignore outside Wails runtime
    }
  }

  public setAccentColor(accentColor: string): void {
    if (this.state.accentColor === accentColor) return;
    this.setState({ accentColor });
    this.broadcastSummary();
  }

  private updatePrebuffer(): void {
    const nextIdx = this.getNextIndex();
    if (nextIdx !== -1 && this.state.queue[nextIdx]) {
      sharedAudioEngine.prebufferNext(this.state.queue[nextIdx].streamUrl);
    } else {
      sharedAudioEngine.prebufferNext(null);
    }
  }

  private getNextIndex(): number {
    const { queue, currentIndex, loopMode } = this.state;
    if (queue.length === 0) return -1;
    if (loopMode === 'one') return currentIndex;
    if (currentIndex + 1 < queue.length) return currentIndex + 1;
    if (loopMode === 'all') return 0;
    return -1;
  }

  private async handleTrackEnded(): Promise<void> {
    if (this.state.loopMode === 'one' && this.state.currentTrack) {
      sharedAudioEngine.seek(0);
      await sharedAudioEngine.play();
      return;
    }
    const nextIdx = this.getNextIndex();
    if (nextIdx === -1) {
      this.setState({ isPlaying: false });
      return;
    }
    await this.playQueueIndex(nextIdx);
  }

  public async loadLibrary(): Promise<void> {
    try {
      const [tracks, folders, playlists] = await Promise.all([
        bindGetTracks(),
        bindGetFolders(),
        bindGetPlaylists(),
      ]);
      this.setState({
        tracks: tracks ?? [],
        folders: folders ?? [],
        playlists: playlists ?? [],
        queue: this.state.queue.length > 0 ? this.state.queue : (tracks ?? []),
      });
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : String(err) });
    }
  }

  public async addFolder(): Promise<void> {
    this.setState({ isScanning: true, error: null });
    try {
      const tracks = await bindAddFolder();
      const folders = await bindGetFolders();
      this.setState({
        tracks: tracks ?? [],
        folders: folders ?? [],
        queue: this.state.queue.length > 0 ? this.state.queue : (tracks ?? []),
        isScanning: false,
      });
    } catch (err) {
      this.setState({
        isScanning: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  public async removeFolder(folderPath: string): Promise<void> {
    try {
      const tracks = await bindRemoveFolder(folderPath);
      const folders = await bindGetFolders();
      this.setState({ tracks: tracks ?? [], folders: folders ?? [] });
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : String(err) });
    }
  }

  public async createPlaylist(name: string): Promise<Playlist | null> {
    try {
      const pl = await bindCreatePlaylist(name);
      const playlists = await bindGetPlaylists();
      this.setState({ playlists: playlists ?? [] });
      return pl;
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : String(err) });
      return null;
    }
  }

  public async addToPlaylist(playlistID: string, trackID: string): Promise<void> {
    try {
      await bindAddToPlaylist(playlistID, trackID);
      const playlists = await bindGetPlaylists();
      this.setState({ playlists: playlists ?? [] });
    } catch (err) {
      this.setState({ error: err instanceof Error ? err.message : String(err) });
    }
  }

  public async playTrack(track: Track, sourceList?: Track[]): Promise<void> {
    const baseList = sourceList && sourceList.length > 0 ? sourceList : this.state.tracks;
    let queue: Track[];
    let idx: number;

    if (this.state.shuffle) {
      const rest = baseList.filter((t) => t.id !== track.id);
      queue = [track, ...fisherYatesShuffle(rest)];
      idx = 0;
    } else {
      queue = [...baseList];
      idx = queue.findIndex((t) => t.id === track.id);
      if (idx === -1) {
        queue = [track, ...queue];
        idx = 0;
      }
    }

    this.setState({ queue, currentIndex: idx });
    await this.playQueueIndex(idx);
  }

  private async playQueueIndex(idx: number): Promise<void> {
    const track = this.state.queue[idx];
    if (!track) return;

    this.setState({
      currentIndex: idx,
      currentTrack: track,
      currentTime: 0,
      duration: track.duration || 0,
      error: null,
    });
    this.broadcastSummary();
    this.updatePrebuffer();

    try {
      await sharedAudioEngine.loadAndPlay(track.streamUrl, {
        title: track.title,
        artist: track.artist,
        album: track.album,
        artUrl: track.artUrl || undefined,
      });
    } catch (err) {
      this.setState({
        isPlaying: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  public async togglePlay(): Promise<void> {
    if (this.isMiniWindow) {
      void Events.Emit('gotham:mini-command', { action: 'toggle' } satisfies MiniCommandPayload);
      return;
    }
    if (!this.state.currentTrack) {
      if (this.state.tracks.length > 0) {
        await this.playTrack(this.state.tracks[0], this.state.tracks);
      }
      return;
    }
    if (this.state.isPlaying) {
      sharedAudioEngine.pause();
    } else {
      await sharedAudioEngine.play();
    }
  }

  public async next(): Promise<void> {
    if (this.isMiniWindow) {
      void Events.Emit('gotham:mini-command', { action: 'next' } satisfies MiniCommandPayload);
      return;
    }
    const { queue, currentIndex } = this.state;
    if (queue.length === 0) return;
    const nextIdx = (currentIndex + 1) % queue.length;
    if (currentIndex + 1 >= queue.length && this.state.loopMode === 'off') {
      return;
    }
    await this.playQueueIndex(nextIdx);
  }

  public async prev(): Promise<void> {
    if (this.isMiniWindow) {
      void Events.Emit('gotham:mini-command', { action: 'prev' } satisfies MiniCommandPayload);
      return;
    }
    if (this.state.currentTime > 3) {
      sharedAudioEngine.seek(0);
      return;
    }
    const { queue, currentIndex } = this.state;
    if (queue.length === 0) return;
    const prevIdx = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    await this.playQueueIndex(prevIdx);
  }

  public seek(seconds: number): void {
    sharedAudioEngine.seek(seconds);
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    sharedAudioEngine.setVolume(clamped);
    if (clamped > 0 && this.state.isMuted) {
      sharedAudioEngine.setMuted(false);
      this.setState({ volume: clamped, isMuted: false });
    } else {
      this.setState({ volume: clamped });
    }
  }

  public toggleMute(): void {
    const nextMuted = !this.state.isMuted;
    sharedAudioEngine.setMuted(nextMuted);
    this.setState({ isMuted: nextMuted });
  }

  public toggleShuffle(): void {
    const nextShuffle = !this.state.shuffle;
    const { currentTrack, tracks, queue } = this.state;
    const source = tracks.length > 0 ? tracks : queue;

    if (nextShuffle) {
      if (currentTrack) {
        const rest = source.filter((t) => t.id !== currentTrack.id);
        this.setState({
          shuffle: true,
          queue: [currentTrack, ...fisherYatesShuffle(rest)],
          currentIndex: 0,
        });
      } else {
        this.setState({
          shuffle: true,
          queue: fisherYatesShuffle(source),
          currentIndex: -1,
        });
      }
    } else {
      const idx = currentTrack ? source.findIndex((t) => t.id === currentTrack.id) : -1;
      this.setState({
        shuffle: false,
        queue: [...source],
        currentIndex: idx,
      });
    }
    this.updatePrebuffer();
  }

  public cycleLoopMode(): void {
    const order: LoopMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(this.state.loopMode) + 1) % order.length];
    this.setState({ loopMode: next });
    this.updatePrebuffer();
  }

  public setEQBand(index: number, gainDb: number): void {
    sharedAudioEngine.setEQBand(index, gainDb);
    const nextBands = [...this.state.eqBands];
    nextBands[index] = gainDb;
    this.setState({ eqBands: nextBands, eqPreset: 'Custom' });
  }

  public setEQPreset(preset: EQPresetName): void {
    const gains = [...EQ_PRESETS[preset]];
    sharedAudioEngine.applyEQPreset(gains);
    this.setState({ eqBands: gains, eqPreset: preset });
  }

  public toggleFavorite(trackId: string): void {
    const exists = this.state.favorites.includes(trackId);
    const next = exists
      ? this.state.favorites.filter((id) => id !== trackId)
      : [...this.state.favorites, trackId];
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    this.setState({ favorites: next });
  }

  public async playNext(track: Track): Promise<void> {
    if (!this.state.currentTrack || this.state.queue.length === 0) {
      await this.playTrack(track);
      return;
    }
    const { queue, currentIndex } = this.state;
    const filtered = queue.filter((t, i) => i <= currentIndex || t.id !== track.id);
    const insertAt = Math.min(currentIndex + 1, filtered.length);
    const nextQueue = [
      ...filtered.slice(0, insertAt),
      track,
      ...filtered.slice(insertAt),
    ];
    this.setState({ queue: nextQueue });
    this.updatePrebuffer();
  }
}

export const playerStore = new PlayerStore();

export function usePlayerStore() {
  const state = useSyncExternalStore(playerStore.subscribe, playerStore.getSnapshot);
  return {
    ...state,
    loadLibrary: () => playerStore.loadLibrary(),
    addFolder: () => playerStore.addFolder(),
    removeFolder: (p: string) => playerStore.removeFolder(p),
    createPlaylist: (name: string) => playerStore.createPlaylist(name),
    addToPlaylist: (plId: string, trackId: string) => playerStore.addToPlaylist(plId, trackId),
    playTrack: (t: Track, list?: Track[]) => playerStore.playTrack(t, list),
    playNext: (t: Track) => playerStore.playNext(t),
    toggleFavorite: (trackId: string) => playerStore.toggleFavorite(trackId),
    togglePlay: () => playerStore.togglePlay(),
    next: () => playerStore.next(),
    prev: () => playerStore.prev(),
    seek: (sec: number) => playerStore.seek(sec),
    setVolume: (v: number) => playerStore.setVolume(v),
    toggleMute: () => playerStore.toggleMute(),
    toggleShuffle: () => playerStore.toggleShuffle(),
    cycleLoopMode: () => playerStore.cycleLoopMode(),
    setEQBand: (idx: number, db: number) => playerStore.setEQBand(idx, db),
    setEQPreset: (preset: EQPresetName) => playerStore.setEQPreset(preset),
    setAccentColor: (color: string) => playerStore.setAccentColor(color),
  };
}
