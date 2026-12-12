import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { Playlist, Track } from '../bindings/gotham/internal/audio/models';
import { EqualizerModal } from './components/EqualizerModal';
import { FoldersView } from './components/FoldersView';
import { NowPlayingStage } from './components/NowPlayingStage';
import { PlaylistsView } from './components/PlaylistsView';
import { type NavTab, Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { TrackList } from './components/TrackList';
import { useCoverTheme } from './hooks/useCoverTheme';
import { MiniPlayer } from './mini/MiniPlayer';
import { usePlayerStore } from './store/usePlayerStore';

export function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('tracks');
  const [folderFilter, setFolderFilter] = useState<string | null>(null);
  const [playlistFilter, setPlaylistFilter] = useState<Playlist | null>(null);
  const [eqOpen, setEqOpen] = useState(false);

  const {
    tracks,
    folders,
    playlists,
    favorites,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    loopMode,
    eqBands,
    eqPreset,
    isScanning,
    error,
    loadLibrary,
    addFolder,
    removeFolder,
    createPlaylist,
    addToPlaylist,
    playTrack,
    playNext,
    toggleFavorite,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleLoopMode,
    setEQBand,
    setEQPreset,
    setAccentColor,
  } = usePlayerStore();

  const theme = useCoverTheme(currentTrack?.artUrl);

  const isMiniMode = useMemo(() => {
    return new URLSearchParams(window.location.search).get('mode') === 'mini';
  }, []);

  useEffect(() => {
    if (!isMiniMode) {
      void loadLibrary();
    }
  }, [isMiniMode]);

  useEffect(() => {
    if (!isMiniMode) {
      setAccentColor(theme.dominant);
    }
  }, [isMiniMode, theme.dominant]);

  const displayedTracks = useMemo(() => {
    let base: Track[] = tracks;

    if (activeTab === 'favorites') {
      const favSet = new Set(favorites);
      base = tracks.filter((t) => favSet.has(t.id));
    } else if (folderFilter) {
      const norm = folderFilter.toLowerCase().replace(/[\\/]+$/, '');
      base = tracks.filter((t) => {
        const tp = t.path.toLowerCase();
        return tp === norm || tp.startsWith(norm + '\\') || tp.startsWith(norm + '/');
      });
    } else if (playlistFilter) {
      const byId = new Map(tracks.map((t) => [t.id, t]));
      base = (playlistFilter.trackIds ?? [])
        .map((id) => byId.get(id))
        .filter((t): t is Track => Boolean(t));
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.codec.toLowerCase().includes(q),
    );
  }, [tracks, favorites, activeTab, folderFilter, playlistFilter, searchQuery]);

  if (isMiniMode) {
    return <MiniPlayer />;
  }

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setFolderFilter(null);
    setPlaylistFilter(null);
  };

  const showTrackList =
    activeTab === 'tracks' ||
    activeTab === 'favorites' ||
    Boolean(folderFilter) ||
    Boolean(playlistFilter);

  const paneTitle = folderFilter
    ? folderFilter.split(/[\\/]/).filter(Boolean).pop() ?? 'Folder'
    : playlistFilter
      ? playlistFilter.name
      : activeTab === 'favorites'
        ? 'Favorites'
        : activeTab === 'folders'
          ? 'Music Folders'
          : activeTab === 'playlists'
            ? 'Playlists'
            : 'All Tracks';

  return (
    <div className="obsidian-glass w-full h-full rounded-xl flex flex-col relative overflow-hidden">
      {/* Dynamic ambient glass glow extracted from active cover art */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/4 w-96 h-96 rounded-full blur-3xl transition-colors duration-700"
        style={{ background: `rgba(${theme.dominantRgb.join(',')}, 0.14)` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/5 w-96 h-96 rounded-full blur-3xl transition-colors duration-700"
        style={{ background: `rgba(${theme.accentRgb.join(',')}, 0.12)` }}
      />

      <TitleBar searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      {/* 3-Zone Main Layout */}
      <div className="flex-1 flex min-h-0 relative z-10">
        {/* Left Glass Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          onAddFolder={() => void addFolder()}
          isScanning={isScanning}
          counts={{
            tracks: tracks.length,
            folders: folders.length,
            playlists: playlists.length,
            favorites: favorites.length,
          }}
          accentRgb={theme.dominantRgb}
        />

        {/* Center Content Pane */}
        <section className="flex-1 flex flex-col min-w-0 min-h-0">
          <div className="h-11 px-4 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xs font-semibold tracking-wider uppercase text-slate-200 truncate">
                {paneTitle}
              </h1>
              {(folderFilter || playlistFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setFolderFilter(null);
                    setPlaylistFilter(null);
                  }}
                  className="px-2 py-0.5 rounded-full text-[10px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 flex items-center gap-1 cursor-pointer"
                >
                  Clear <X size={10} />
                </button>
              )}
            </div>

            {showTrackList && (
              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                {displayedTracks.length}{' '}
                {displayedTracks.length === 1 ? 'track' : 'tracks'}
              </span>
            )}
          </div>

          {error && (
            <div className="mx-4 mt-2 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200">
              {error}
            </div>
          )}

          {showTrackList ? (
            <TrackList
              tracks={displayedTracks}
              currentTrackId={currentTrack?.id}
              isPlaying={isPlaying}
              favorites={favorites}
              playlists={playlists}
              accentRgb={theme.dominantRgb}
              emptyMessage={
                activeTab === 'favorites'
                  ? 'No favorite tracks yet. Click the heart icon on any track.'
                  : 'No tracks found. Click "Add Folder" in the sidebar to scan your music.'
              }
              onPlayTrack={(track, list) => void playTrack(track, list)}
              onPlayNext={(track) => void playNext(track)}
              onToggleFavorite={toggleFavorite}
              onAddToPlaylist={(plId, trackId) => void addToPlaylist(plId, trackId)}
            />
          ) : activeTab === 'folders' ? (
            <FoldersView
              folders={folders}
              tracks={tracks}
              onAddFolder={() => void addFolder()}
              onRemoveFolder={(p) => void removeFolder(p)}
              onPlayFolder={(folderTracks) => {
                if (folderTracks.length > 0) {
                  void playTrack(folderTracks[0], folderTracks);
                }
              }}
              onFilterFolder={(folderPath) => {
                setFolderFilter(folderPath);
              }}
            />
          ) : (
            <PlaylistsView
              playlists={playlists}
              tracks={tracks}
              onCreatePlaylist={createPlaylist}
              onSelectPlaylist={(pl) => setPlaylistFilter(pl)}
              onPlayPlaylist={(plTracks) => {
                if (plTracks.length > 0) {
                  void playTrack(plTracks[0], plTracks);
                }
              }}
            />
          )}
        </section>

        {/* Right / Now-Playing Glass Stage */}
        <NowPlayingStage
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          isMuted={isMuted}
          shuffle={shuffle}
          loopMode={loopMode}
          theme={theme}
          onTogglePlay={() => void togglePlay()}
          onNext={() => void next()}
          onPrev={() => void prev()}
          onSeek={seek}
          onVolumeChange={setVolume}
          onToggleMute={toggleMute}
          onToggleShuffle={toggleShuffle}
          onCycleLoop={cycleLoopMode}
          onOpenEQ={() => setEqOpen(true)}
        />
      </div>

      {/* 10-Band Equalizer Modal */}
      <EqualizerModal
        open={eqOpen}
        bands={eqBands}
        activePreset={eqPreset}
        onBandChange={setEQBand}
        onSelectPreset={setEQPreset}
        onClose={() => setEqOpen(false)}
      />
    </div>
  );
}

export default App;
