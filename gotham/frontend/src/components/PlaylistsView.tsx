import React, { useState } from 'react';
import { ListMusic, Play, Plus } from 'lucide-react';
import type { Playlist, Track } from '../../bindings/gotham/internal/audio/models';

interface PlaylistsViewProps {
  playlists: Playlist[];
  tracks: Track[];
  onCreatePlaylist: (name: string) => Promise<Playlist | null>;
  onSelectPlaylist: (playlist: Playlist) => void;
  onPlayPlaylist: (playlistTracks: Track[]) => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  playlists,
  tracks,
  onCreatePlaylist,
  onSelectPlaylist,
  onPlayPlaylist,
}) => {
  const [name, setName] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreatePlaylist(name.trim());
    setName('');
  };

  const resolveTracks = (pl: Playlist): Track[] => {
    const byId = new Map(tracks.map((t) => [t.id, t]));
    return (pl.trackIds ?? []).map((id) => byId.get(id)).filter((t): t is Track => Boolean(t));
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 custom-scroll space-y-4">
      <form onSubmit={(e) => void handleCreate(e)} className="flex items-center gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New playlist name..."
          className="flex-1 h-8 px-3 rounded-lg bg-white/[0.04] border border-white/[0.08] focus:border-cyan-400/50 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="h-8 px-3 rounded-lg text-xs font-medium bg-cyan-400/20 hover:bg-cyan-400/30 disabled:opacity-40 border border-cyan-400/35 text-cyan-200 flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus size={13} />
          Create
        </button>
      </form>

      {playlists.length === 0 ? (
        <div className="p-8 rounded-2xl bg-white/[0.02] border border-white/[0.08] text-center text-xs text-slate-400">
          Create a playlist above, then right-click any track to add it.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {playlists.map((pl) => {
            const plTracks = resolveTracks(pl);
            return (
              <div
                key={pl.id}
                className="p-3.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.055] border border-white/[0.08] transition-all flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onSelectPlaylist(pl)}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-amber-400/10 border border-amber-400/20 flex items-center justify-center shrink-0 text-amber-300">
                    <ListMusic size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {pl.name}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={plTracks.length === 0}
                  onClick={() => onPlayPlaylist(plTracks)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium text-cyan-200 bg-cyan-400/15 hover:bg-cyan-400/25 disabled:opacity-40 border border-cyan-400/25 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Play size={11} />
                  Play
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
