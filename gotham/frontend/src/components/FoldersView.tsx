import React from 'react';
import { Folder, FolderPlus, Play, Trash2 } from 'lucide-react';
import type { Track } from '../../bindings/gotham/internal/audio/models';

interface FoldersViewProps {
  folders: string[];
  tracks: Track[];
  onAddFolder: () => void;
  onRemoveFolder: (folderPath: string) => void;
  onPlayFolder: (folderTracks: Track[]) => void;
  onFilterFolder: (folderPath: string) => void;
}

export const FoldersView: React.FC<FoldersViewProps> = ({
  folders,
  tracks,
  onAddFolder,
  onRemoveFolder,
  onPlayFolder,
  onFilterFolder,
}) => {
  const getFolderTracks = (folderPath: string): Track[] => {
    const norm = folderPath.toLowerCase().replace(/[\\/]+$/, '');
    return tracks.filter((t) => {
      const tp = t.path.toLowerCase();
      return tp === norm || tp.startsWith(norm + '\\') || tp.startsWith(norm + '/');
    });
  };

  if (folders.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] max-w-sm space-y-4">
          <div className="w-12 h-12 rounded-xl bg-cyan-400/10 border border-cyan-400/20 flex items-center justify-center mx-auto text-cyan-300">
            <FolderPlus size={22} />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-100">No Music Folders</h2>
            <p className="text-xs text-slate-400">
              Add a local music folder to index FLAC, MP3, WAV, OPUS, ALAC, and WMA tracks.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddFolder}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-400/35 text-cyan-200 transition-colors cursor-pointer"
          >
            Add Music Folder
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 custom-scroll">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {folders.map((folder) => {
          const folderTracks = getFolderTracks(folder);
          const name = folder.split(/[\\/]/).filter(Boolean).pop() ?? folder;

          return (
            <div
              key={folder}
              className="group p-3.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.08] transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onFilterFolder(folder)}
                  className="flex items-start gap-3 min-w-0 text-left cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-cyan-400/10 border border-cyan-400/20 flex items-center justify-center shrink-0 text-cyan-300">
                    <Folder size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate" title={folder}>
                      {folder}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveFolder(folder)}
                  title="Remove folder"
                  aria-label={`Remove ${name}`}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {folderTracks.length} {folderTracks.length === 1 ? 'track' : 'tracks'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onFilterFolder(folder)}
                    className="px-2.5 py-1 rounded-md text-[11px] text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] transition-colors cursor-pointer"
                  >
                    Browse
                  </button>
                  <button
                    type="button"
                    disabled={folderTracks.length === 0}
                    onClick={() => onPlayFolder(folderTracks)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium text-cyan-200 bg-cyan-400/15 hover:bg-cyan-400/25 disabled:opacity-40 border border-cyan-400/25 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Play size={11} />
                    Play
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
