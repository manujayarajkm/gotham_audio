import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Minus,
  PictureInPicture2,
  Search,
  Square,
  X,
} from 'lucide-react';
import { GothamLogo } from './GothamLogo';
import {
  CloseApp,
  IsMaximised,
  MaximizeMain,
  MinimizeMain,
  ToggleMiniPlayer,
} from '../../bindings/gotham/windowservice';

interface TitleBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  searchQuery,
  onSearchChange,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    const syncMaxState = async () => {
      try {
        const maximized = await IsMaximised();
        if (mounted) setIsMaximized(maximized);
      } catch {
        // Ignore when running outside Wails runtime (e.g. Vite browser preview)
      }
    };
    syncMaxState();

    const onResize = () => {
      void syncMaxState();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mounted = false;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleMaximize = async () => {
    await MaximizeMain();
    try {
      setIsMaximized(await IsMaximised());
    } catch {
      setIsMaximized((prev) => !prev);
    }
  };

  return (
    <header
      className="wails-caption-drag h-11 px-3 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-white/[0.02] shrink-0"
      onDoubleClick={handleMaximize}
    >
      {/* Brand */}
      <div className="flex items-center gap-2.5 min-w-[140px]">
        <GothamLogo size={24} showBadge />
        <div className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-semibold tracking-[0.18em] text-slate-100">
            GOTHAM
          </span>
          <span className="text-[10px] font-medium tracking-widest text-cyan-400/80 uppercase">
            Audio
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="wails-no-drag flex-1 max-w-md">
        <div className="relative flex items-center">
          <Search
            size={14}
            className="absolute left-3 text-slate-400 pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tracks, albums, artists..."
            aria-label="Search library"
            className="w-full h-7 pl-8 pr-14 rounded-lg bg-white/[0.05] hover:bg-white/[0.07] focus:bg-white/[0.09] border border-white/[0.08] focus:border-cyan-400/50 text-xs text-slate-100 placeholder:text-slate-500 outline-none transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 p-0.5 rounded text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X size={12} />
            </button>
          ) : (
            <kbd className="absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-500 bg-white/[0.04] border border-white/[0.06] rounded pointer-events-none">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {/* Window & Mini-Player Controls */}
      <div className="wails-no-drag flex items-center gap-1 min-w-[140px] justify-end">
        <button
          type="button"
          onClick={() => void ToggleMiniPlayer()}
          title="Pin Mini-Player"
          aria-label="Pin Mini-Player"
          className="h-7 px-2 rounded-md flex items-center gap-1.5 text-[11px] font-medium text-slate-300 hover:text-cyan-300 hover:bg-cyan-400/10 border border-transparent hover:border-cyan-400/20 transition-all cursor-pointer"
        >
          <PictureInPicture2 size={14} />
          <span className="hidden sm:inline">Mini</span>
        </button>

        <div className="w-px h-4 bg-white/[0.08] mx-1" />

        <button
          type="button"
          onClick={() => void MinimizeMain()}
          title="Minimize"
          aria-label="Minimize window"
          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          <Minus size={14} />
        </button>

        <button
          type="button"
          onClick={() => void handleMaximize()}
          title={isMaximized ? 'Restore' : 'Maximize'}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-white/[0.08] transition-colors cursor-pointer"
        >
          {isMaximized ? <Copy size={12} /> : <Square size={12} />}
        </button>

        <button
          type="button"
          onClick={() => void CloseApp()}
          title="Close"
          aria-label="Close application"
          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-500/80 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
};
