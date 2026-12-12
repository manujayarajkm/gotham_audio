# Gotham Audio Player

A lightweight, Stellio-inspired dark obsidian glass desktop audio player for Windows 10/11 built with **Wails v3**, **Go (pure Go, `CGO_ENABLED=0`)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and the **Web Audio API**.

## Features

- **Windows Acrylic Glass & Dual-Window Architecture**
  - Frameless Main Window (`960×640`, min `780×520`) with native Windows Acrylic backdrop (`BackgroundTypeTranslucent`) and custom `--wails-non-client-region: caption` titlebar (`TitleBar.tsx`).
  - Dedicated Always-On-Top Mini-Player (`340×110`) with scrolling marquee metadata, mini frequency wave bars, corner-snapping (`Top-Right` → `Bottom-Right` → `Bottom-Left` → `Top-Left`), and zero-latency cross-window state sync via Wails v3 Events.
- **Pure-Go Audio Library & Universal Streamer (`CGO_ENABLED=0`)**
  - Concurrent folder scanner (`github.com/dhowden/tag`) supporting `.mp3`, `.flac`, `.wav`, `.ogg`, `.opus`, `.m4a`, `.aac`, `.wma`, `.aiff`, `.alac`, `.ape`, and `.wv`.
  - Embedded cover art extracted and cached as resized JPEG thumbnails in `%AppData%/Gotham/art_cache/` (served via `/art/<hash>.jpg`), with library index, folders, and playlists persisted in `%AppData%/Gotham/library.json`.
  - HTTP `Range`-capable `/stream/<trackId>` asset handler: zero-transcode streaming for browser-native formats and on-the-fly WAV decoding for legacy formats (`.wma`, `.ape`, `.alac`, `.aiff`) via Windows Media Foundation (`mfplat.dll` / `mfreadwrite.dll` syscalls — no FFmpeg required).
- **Web Audio API Engine & Dynamic Visuals**
  - Pipeline: `<audio>` → `MediaElementAudioSourceNode` → 10-band `BiquadFilterNode` Equalizer (`32Hz`–`16kHz` + `Flat`, `Bass Boost`, `Vocal`, `Rock`, `Electronic` presets) → `DynamicsCompressorNode` → `AnalyserNode` (`fftSize = 256`).
  - Next-track pre-buffering, Fisher-Yates non-repeating shuffle, loop modes (`Off`, `Repeat All`, `Repeat One`), and Windows `navigator.mediaSession` hardware media key integration.
  - 60 FPS `requestAnimationFrame` audio-reactive visualizer + rotating vinyl/album ring and offscreen `<canvas>` cover-art theme extraction (`useCoverTheme.ts`).
  - Virtualized track list (`TrackList.tsx`) for smooth 60 FPS scrolling across large libraries, plus `FoldersView`, `PlaylistsView`, `NowPlayingStage`, and `EqualizerModal`.

## Tech Stack

- **Backend:** Go 1.26+, Wails v3 (`v3.1.0`), `github.com/dhowden/tag`, `golang.org/x/sys/windows`
- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite, `lucide-react`

## Prerequisites

- **Go** 1.26+
- **Node.js** & **npm**
- **Wails v3 CLI:**
  ```powershell
  go install github.com/wailsapp/wails/v3/cmd/wails3@latest
  ```
- *(Optional for installer packaging)* **NSIS** (`makensis.exe` on `PATH`)

## Development & Build

All Wails commands run inside `gotham/`:

```powershell
cd gotham
```

### Run in Development Mode
```powershell
wails3 dev
```

### Production Build (`~11.5 MB` stripped Windows binary)
```powershell
wails3 build
```
*(Uses `CGO_ENABLED=0` and `-tags production -trimpath -buildvcs=false -ldflags="-w -s -H windowsgui"` to output `bin/gotham.exe`.)*

### Package Windows Installer
```powershell
# NSIS installer (requires makensis on PATH)
wails3 task package

# Or MSIX package
wails3 task package FORMAT=msix
```

## Project Structure

```text
gotham_audio/
├── SPEC.md
├── README.md
└── gotham/
    ├── main.go                       # Dual-window setup & AssetServer middleware
    ├── windowservice.go              # ToggleMiniPlayer, SnapMiniCorner, Minimize/Maximize/Close
    ├── libraryservice.go             # AddFolder, RemoveFolder, GetTracks, Playlists
    ├── internal/audio/
    │   ├── models.go                 # Track, Playlist, LibraryData structs
    │   ├── metadata.go               # Pure-Go duration, bitrate & sample-rate probing
    │   ├── scanner.go                # Concurrent folder scanner & art/JSON persistence
    │   ├── streamer.go               # /art/ & Range-capable /stream/ HTTP middleware
    │   └── mf_windows.go             # Pure-Go Windows Media Foundation PCM decoder
    ├── build/
    │   ├── appicon.png               # 1024x1024 Gotham emblem
    │   └── windows/icon.ico          # Multi-resolution Windows executable icon
    └── frontend/src/
        ├── audio/AudioEngine.ts      # Web Audio graph, EQ, pre-buffer & MediaSession
        ├── store/usePlayerStore.ts   # Global player state & cross-window event sync
        ├── hooks/useCoverTheme.ts    # Offscreen canvas dominant/accent color extractor
        ├── mini/MiniPlayer.tsx       # Floating 340x110 glass Mini-Player window
        └── components/
            ├── GothamLogo.tsx        # Scalable geometric bat emblem SVG
            ├── TitleBar.tsx          # Custom frameless caption bar & search
            ├── Sidebar.tsx           # Left glass navigation & Add Folder action
            ├── TrackList.tsx         # 60 FPS virtualized track list & context menu
            ├── FoldersView.tsx       # Indexed folder cards
            ├── PlaylistsView.tsx     # Playlist manager
            ├── NowPlayingStage.tsx   # Tilting album stage, seek bar & transport
            ├── Visualizer.tsx        # 60 FPS frequency bars & pulsing vinyl ring
            └── EqualizerModal.tsx    # 10-band EQ overlay with presets
```
