import React from 'react';
import {
  Folder,
  FolderPlus,
  Heart,
  ListMusic,
  Loader2,
  Music,
} from 'lucide-react';
import { GothamLogo } from './GothamLogo';

export type NavTab = 'tracks' | 'folders' | 'playlists' | 'favorites';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onAddFolder: () => void;
  isScanning: boolean;
  counts: {
    tracks: number;
    folders: number;
    playlists: number;
    favorites: number;
  };
  accentRgb: [number, number, number];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onAddFolder,
  isScanning,
  counts,
  accentRgb,
}) => {
  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    count: number;
  }[] = [
    { id: 'tracks', label: 'All Tracks', icon: <Music size={15} />, count: counts.tracks },
    { id: 'folders', label: 'Folders', icon: <Folder size={15} />, count: counts.folders },
    { id: 'playlists', label: 'Playlists', icon: <ListMusic size={15} />, count: counts.playlists },
    { id: 'favorites', label: 'Favorites', icon: <Heart size={15} />, count: counts.favorites },
  ];

  return (
    <aside className="w-52 shrink-0 border-r border-white/[0.08] bg-white/[0.015] flex flex-col justify-between p-3 select-none">
      <div className="space-y-5">
        {/* Gotham Header */}
        <div className="flex items-center gap-2.5 px-2 pt-1">
          <GothamLogo size={28} showBadge />
          <div className="min-w-0">
            <div className="text-xs font-semibold tracking-[0.16em] text-slate-100">
              LIBRARY
            </div>
            <div className="text-[10px] text-slate-500 truncate">
              Obsidian Audio
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="space-y-1" aria-label="Library sections">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
                  active
                    ? 'text-slate-100 bg-white/[0.08] border-white/[0.12] shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border-transparent'
                }`}
                style={
                  active
                    ? {
                        boxShadow: `inset 2px 0 0 rgb(${accentRgb.join(',')})`,
                      }
                    : undefined
                }
              >
                <span className="flex items-center gap-2.5">
                  <span
                    style={
                      active ? { color: `rgb(${accentRgb.join(',')})` } : undefined
                    }
                  >
                    {item.icon}
                  </span>
                  {item.label}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] text-slate-400 tabular-nums">
                  {item.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Add Folder CTA */}
      <div className="pt-3 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={onAddFolder}
          disabled={isScanning}
          className="w-full h-9 px-3 rounded-lg flex items-center justify-center gap-2 text-xs font-medium text-slate-100 bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-60 border border-white/[0.1] transition-all cursor-pointer"
        >
          {isScanning ? (
            <>
              <Loader2 size={14} className="animate-spin text-cyan-400" />
              <span>Scanning...</span>
            </>
          ) : (
            <>
              <FolderPlus size={14} className="text-cyan-400" />
              <span>Add Folder</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
};
