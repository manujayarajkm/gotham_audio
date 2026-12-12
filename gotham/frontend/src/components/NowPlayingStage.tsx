import React, { useRef, useState } from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Track } from '../../bindings/gotham/internal/audio/models';
import type { CoverTheme } from '../hooks/useCoverTheme';
import type { LoopMode } from '../store/usePlayerStore';
import { formatDuration } from './TrackList';
import { Visualizer } from './Visualizer';

interface NowPlayingStageProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  loopMode: LoopMode;
  theme: CoverTheme;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleLoop: () => void;
  onOpenEQ: () => void;
}

export const NowPlayingStage: React.FC<NowPlayingStageProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffle,
  loopMode,
  theme,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleLoop,
  onOpenEQ,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [hoverSeek, setHoverSeek] = useState<{ ratio: number; time: number } | null>(null);
  const seekBarRef = useRef<HTMLDivElement>(null);

  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  const handleCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 10, ry: nx * 10 });
  };

  const handleSeekPointer = (e: React.MouseEvent<HTMLDivElement>, commit: boolean) => {
    const el = seekBarRef.current;
    if (!el || duration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const time = ratio * duration;
    setHoverSeek({ ratio, time });
    if (commit) {
      onSeek(time);
    }
  };

  return (
    <aside className="w-80 xl:w-[340px] shrink-0 border-l border-white/[0.08] bg-white/[0.015] p-4 flex flex-col justify-between gap-4 select-none overflow-y-auto custom-scroll">
      {/* Tilting Album Art & Live Visualizer Card */}
      <div
        onMouseMove={handleCardMove}
        onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
        style={{
          transform: `perspective(800px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
          transition: 'transform 160ms ease-out',
        }}
        className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 shadow-2xl"
      >
        <Visualizer
          isPlaying={isPlaying}
          artUrl={track?.artUrl}
          title={track?.title}
          theme={theme}
        />
      </div>

      {/* Metadata */}
      <div className="space-y-1 text-center px-1">
        <div className="flex items-center justify-center gap-2">
          <h2 className="text-sm font-semibold text-slate-100 truncate">
            {track?.title ?? 'Nothing Playing'}
          </h2>
        </div>
        <p className="text-xs text-slate-400 truncate">
          {track ? `${track.artist}${track.album ? ` · ${track.album}` : ''}` : 'Select a track to play'}
        </p>
        {track && (
          <div className="pt-1 flex items-center justify-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white/[0.05] border border-white/[0.08] text-slate-300">
              {track.codec}
              {track.sampleRate ? ` · ${(track.sampleRate / 1000).toFixed(1)}kHz` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Seek Bar & Controls */}
      <div className="space-y-4">
        {/* Smooth Seek Bar with Hover Time Preview */}
        <div className="space-y-1.5">
          <div
            ref={seekBarRef}
            onMouseMove={(e) => handleSeekPointer(e, false)}
            onMouseLeave={() => setHoverSeek(null)}
            onClick={(e) => handleSeekPointer(e, true)}
            role="slider"
            aria-label="Seek track position"
            aria-valuemin={0}
            aria-valuemax={Math.floor(duration)}
            aria-valuenow={Math.floor(currentTime)}
            tabIndex={0}
            className="relative h-4 flex items-center cursor-pointer group"
          >
            {hoverSeek && (
              <div
                style={{ left: `${hoverSeek.ratio * 100}%` }}
                className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded bg-slate-900/95 border border-white/15 text-[10px] text-slate-200 tabular-nums pointer-events-none shadow-lg"
              >
                {formatDuration(hoverSeek.time)}
              </div>
            )}
            <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: `${progress * 100}%`,
                  background: `linear-gradient(90deg, ${theme.dominant}, ${theme.accent})`,
                }}
              />
            </div>
            <div
              className="absolute w-3 h-3 rounded-full bg-white shadow-md -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
              style={{ left: `${progress * 100}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onToggleShuffle}
            title="Shuffle"
            aria-label="Toggle shuffle"
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              shuffle
                ? 'text-cyan-300 bg-cyan-400/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]'
            }`}
          >
            <Shuffle size={15} />
          </button>

          <button
            type="button"
            onClick={onPrev}
            title="Previous"
            aria-label="Previous track"
            className="p-2 rounded-full text-slate-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipBack size={18} />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-12 h-12 rounded-full flex items-center justify-center text-white border border-white/20 transition-transform active:scale-95 cursor-pointer"
            style={{
              background: `linear-gradient(135deg, rgba(${theme.dominantRgb.join(',')}, 0.85), rgba(${theme.accentRgb.join(',')}, 0.75))`,
              boxShadow: `0 0 24px rgba(${theme.dominantRgb.join(',')}, ${isPlaying ? '0.45' : '0.2'})`,
            }}
          >
            {isPlaying ? <Pause size={20} /> : <Play size={20} className="translate-x-0.5" />}
          </button>

          <button
            type="button"
            onClick={onNext}
            title="Next"
            aria-label="Next track"
            className="p-2 rounded-full text-slate-200 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipForward size={18} />
          </button>

          <button
            type="button"
            onClick={onCycleLoop}
            title={`Loop: ${loopMode}`}
            aria-label={`Loop mode: ${loopMode}`}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              loopMode !== 'off'
                ? 'text-cyan-300 bg-cyan-400/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]'
            }`}
          >
            {loopMode === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
          </button>
        </div>

        {/* Volume & EQ */}
        <div className="flex items-center gap-2.5 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {isMuted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            aria-label="Volume"
            className="flex-1 h-1 accent-cyan-400 cursor-pointer"
          />

          <button
            type="button"
            onClick={onOpenEQ}
            title="10-Band Equalizer"
            aria-label="Open Equalizer"
            className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:text-cyan-300 bg-white/[0.04] hover:bg-cyan-400/10 border border-white/[0.08] flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <SlidersHorizontal size={12} />
            EQ
          </button>
        </div>
      </div>
    </aside>
  );
};
