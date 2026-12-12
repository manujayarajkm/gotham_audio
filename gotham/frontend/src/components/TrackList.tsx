import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  ListPlus,
  MoreHorizontal,
  Music,
  Play,
  SkipForward,
} from 'lucide-react';
import type { Playlist, Track } from '../../bindings/gotham/internal/audio/models';
import { GothamLogo } from './GothamLogo';

interface TrackListProps {
  tracks: Track[];
  currentTrackId?: string;
  isPlaying: boolean;
  favorites: string[];
  playlists: Playlist[];
  accentRgb: [number, number, number];
  emptyMessage?: string;
  onPlayTrack: (track: Track, list: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist: (playlistId: string, trackId: string) => void;
}

const ROW_HEIGHT = 56;
const OVERSCAN = 6;

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatCodecBadge(track: Track): string {
  const codec = track.codec || 'AUDIO';
  if (codec === 'FLAC' || codec === 'WAV' || codec === 'AIFF' || codec === 'ALAC') {
    if (track.sampleRate >= 88200) return `${codec} Hi-Res`;
    return codec;
  }
  if (track.bitrate > 0) {
    return `${codec} ${track.bitrate}k`;
  }
  return codec;
}

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  currentTrackId,
  isPlaying,
  favorites,
  playlists,
  accentRgb,
  emptyMessage = 'No tracks found. Add a music folder to start listening.',
  onPlayTrack,
  onPlayNext,
  onToggleFavorite,
  onAddToPlaylist,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(480);
  const [menuState, setMenuState] = useState<{
    track: Track;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setViewportHeight(el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewportHeight(entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!menuState) return;
    const close = () => setMenuState(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menuState]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(tracks.length, startIdx + visibleCount);
  const visibleTracks = tracks.slice(startIdx, endIdx);
  const totalHeight = tracks.length * ROW_HEIGHT;

  if (tracks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
        <Music size={28} className="mb-3 text-slate-600" />
        <p className="text-xs max-w-xs leading-relaxed">{emptyMessage}</p>
      </div>
    );
  }

  const openContextMenu = (e: React.MouseEvent, track: Track) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 210);
    const y = Math.min(e.clientY, window.innerHeight - 220);
    setMenuState({ track, x, y });
  };

  return (
    <div
      ref={containerRef}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      className="flex-1 overflow-y-auto px-3 py-2 custom-scroll relative"
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        {visibleTracks.map((track, offset) => {
          const index = startIdx + offset;
          const isCurrent = track.id === currentTrackId;
          const isFav = favSet.has(track.id);

          return (
            <div
              key={track.id}
              style={{
                position: 'absolute',
                top: index * ROW_HEIGHT,
                left: 0,
                right: 0,
                height: ROW_HEIGHT - 4,
              }}
              onDoubleClick={() => onPlayTrack(track, tracks)}
              onContextMenu={(e) => openContextMenu(e, track)}
              className={`group flex items-center gap-3 px-2.5 rounded-xl border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-white/[0.08] border-white/[0.14]'
                  : 'bg-transparent hover:bg-white/[0.045] border-transparent hover:border-white/[0.06]'
              }`}
            >
              {/* Cover Art Thumbnail */}
              <button
                type="button"
                onClick={() => onPlayTrack(track, tracks)}
                aria-label={`Play ${track.title}`}
                className="relative w-9 h-9 rounded-lg overflow-hidden bg-white/[0.05] border border-white/[0.08] shrink-0 flex items-center justify-center cursor-pointer"
              >
                {track.artUrl ? (
                  <img
                    src={track.artUrl}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover"
                    draggable={false}
                  />
                ) : (
                  <GothamLogo size={18} />
                )}
                <div
                  className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${
                    isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {isCurrent && isPlaying ? (
                    <span
                      className="w-2 h-2 rounded-full animate-pulse"
                      style={{ backgroundColor: `rgb(${accentRgb.join(',')})` }}
                    />
                  ) : (
                    <Play size={13} className="text-white translate-x-0.5" />
                  )}
                </div>
              </button>

              {/* Title + Artist */}
              <div className="min-w-0 flex-1" onClick={() => onPlayTrack(track, tracks)}>
                <div
                  className="text-xs font-medium truncate"
                  style={
                    isCurrent ? { color: `rgb(${accentRgb.join(',')})` } : undefined
                  }
                >
                  {track.title}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ''}
                </div>
              </div>

              {/* Codec Badge */}
              <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium tracking-wide bg-white/[0.05] border border-white/[0.08] text-slate-300 shrink-0">
                {formatCodecBadge(track)}
              </span>

              {/* Favorite */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(track.id);
                }}
                aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                className={`p-1.5 rounded-md transition-all cursor-pointer ${
                  isFav
                    ? 'text-rose-400 opacity-100'
                    : 'text-slate-500 hover:text-slate-200 opacity-0 group-hover:opacity-100'
                }`}
              >
                <Heart size={13} fill={isFav ? 'currentColor' : 'none'} />
              </button>

              {/* Duration */}
              <span className="text-[11px] text-slate-400 tabular-nums w-10 text-right shrink-0">
                {formatDuration(track.duration)}
              </span>

              {/* More / Context Trigger */}
              <button
                type="button"
                onClick={(e) => openContextMenu(e, track)}
                aria-label="Track options"
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.08] opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
              >
                <MoreHorizontal size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Floating Context Menu */}
      {menuState && (
        <div
          style={{ top: menuState.y, left: menuState.x }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-48 rounded-xl obsidian-glass shadow-2xl p-1.5 text-xs border border-white/[0.12]"
        >
          <button
            type="button"
            onClick={() => {
              onPlayNext(menuState.track);
              setMenuState(null);
            }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-slate-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipForward size={13} className="text-cyan-400" />
            Play Next
          </button>

          <div className="my-1 border-t border-white/[0.08]" />
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ListPlus size={11} />
            Add to Playlist
          </div>

          {playlists.length === 0 ? (
            <div className="px-2.5 py-1.5 text-[11px] text-slate-500">
              No playlists yet
            </div>
          ) : (
            <div className="max-h-32 overflow-y-auto custom-scroll">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onAddToPlaylist(pl.id, menuState.track.id);
                    setMenuState(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] truncate transition-colors cursor-pointer"
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
