import React, { useState } from 'react';
import {
  Compass,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import {
  CloseApp,
  SnapMiniCorner,
  ToggleMiniPlayer,
} from '../../bindings/gotham/windowservice';
import { GothamLogo } from '../components/GothamLogo';
import { usePlayerStore } from '../store/usePlayerStore';

export const MiniPlayer: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    accentColor,
    togglePlay,
    next,
    prev,
  } = usePlayerStore();

  const [cornerLabel, setCornerLabel] = useState('bottom-right');

  const progress =
    duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  const handleSnapCorner = async () => {
    try {
      const nextCorner = await SnapMiniCorner();
      if (nextCorner) setCornerLabel(nextCorner);
    } catch {
      // Ignore outside Wails runtime
    }
  };

  const title = currentTrack?.title ?? 'No Track Loaded';
  const artist = currentTrack?.artist ?? 'Gotham Audio Ready';

  return (
    <div className="obsidian-glass w-full h-full rounded-2xl flex flex-col justify-between p-2.5 pb-3 relative overflow-hidden select-none">
      {/* Dynamic ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -left-10 w-40 h-40 rounded-full blur-2xl opacity-25 transition-colors duration-700"
        style={{ background: accentColor }}
      />

      {/* Top Drag Bar + Quick Actions */}
      <div className="wails-caption-drag flex items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-1.5 min-w-0">
          <GothamLogo size={16} />
          <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-300 truncate">
            GOTHAM
          </span>

          {/* Mini Frequency Wave */}
          <div className="flex items-end gap-[2px] h-2.5 ml-1" aria-hidden="true">
            {[0, 150, 300, 100, 250].map((delay, i) => (
              <span
                key={i}
                className={`w-[2px] h-full rounded-full transition-opacity ${
                  isPlaying ? 'animate-gotham-wave opacity-90' : 'opacity-30 scale-y-[0.3]'
                }`}
                style={{
                  backgroundColor: accentColor,
                  animationDelay: `${delay}ms`,
                }}
              />
            ))}
          </div>
        </div>

        <div className="wails-no-drag flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => void handleSnapCorner()}
            title={`Snap Corner (${cornerLabel})`}
            aria-label="Snap Mini-Player to next screen corner"
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Compass size={12} />
          </button>
          <button
            type="button"
            onClick={() => void ToggleMiniPlayer()}
            title="Expand to Main Window"
            aria-label="Expand to Main Window"
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Maximize2 size={12} />
          </button>
          <button
            type="button"
            onClick={() => void CloseApp()}
            title="Close Gotham"
            aria-label="Close Gotham"
            className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-500/80 transition-colors cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {/* Main Content: Thumbnail + Marquee + Transport */}
      <div className="flex items-center justify-between gap-2.5 relative z-10">
        <div
          className="w-11 h-11 rounded-xl overflow-hidden bg-white/[0.05] border border-white/[0.1] shrink-0 flex items-center justify-center shadow-lg"
          style={{ boxShadow: `0 0 12px ${accentColor}28` }}
        >
          {currentTrack?.artUrl ? (
            <img
              src={currentTrack.artUrl}
              alt={title}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <GothamLogo size={22} />
          )}
        </div>

        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="overflow-hidden whitespace-nowrap">
            <p
              className={`text-xs font-semibold text-slate-100 ${
                title.length > 20 ? 'animate-gotham-marquee' : 'truncate'
              }`}
            >
              {title}
            </p>
          </div>
          <div className="overflow-hidden whitespace-nowrap">
            <p
              className={`text-[11px] text-slate-400 ${
                artist.length > 24 ? 'animate-gotham-marquee' : 'truncate'
              }`}
            >
              {artist}
            </p>
          </div>
        </div>

        <div className="wails-no-drag flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => void prev()}
            aria-label="Previous track"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipBack size={13} />
          </button>
          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white border border-white/20 transition-transform active:scale-95 cursor-pointer"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 14px ${accentColor}66`,
            }}
          >
            {isPlaying ? (
              <Pause size={14} />
            ) : (
              <Play size={14} className="translate-x-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void next()}
            aria-label="Next track"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipForward size={13} />
          </button>
        </div>
      </div>

      {/* Thin Bottom Progress Bar */}
      <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-white/[0.08]">
        <div
          className="h-full transition-[width] duration-150"
          style={{
            width: `${progress * 100}%`,
            backgroundColor: accentColor,
          }}
        />
      </div>
    </div>
  );
};
