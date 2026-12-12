package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"gotham/internal/audio"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// LibraryService exposes music library scanning, folders, and playlists to the frontend.
type LibraryService struct {
	app     *application.App
	mainWin *application.WebviewWindow
	scanner *audio.Scanner
}

func NewLibraryService(app *application.App, mainWin *application.WebviewWindow, scanner *audio.Scanner) *LibraryService {
	return &LibraryService{
		app:     app,
		mainWin: mainWin,
		scanner: scanner,
	}
}

// AddFolder opens a native directory picker and concurrently scans the chosen folder.
func (s *LibraryService) AddFolder() ([]audio.Track, error) {
	if s.app == nil {
		return nil, errors.New("application not initialized")
	}
	dlg := s.app.Dialog.OpenFile().
		SetTitle("Select Music Folder").
		CanChooseDirectories(true).
		CanChooseFiles(false)
	if s.mainWin != nil {
		dlg.AttachToWindow(s.mainWin)
	}

	dir, err := dlg.PromptForSingleSelection()
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(dir) == "" {
		return s.scanner.GetTracks(), nil
	}
	return s.scanner.AddFolder(dir)
}

// RemoveFolder removes a folder and its tracks from the library index.
func (s *LibraryService) RemoveFolder(folderPath string) ([]audio.Track, error) {
	return s.scanner.RemoveFolder(folderPath)
}

// GetFolders returns all indexed folder paths.
func (s *LibraryService) GetFolders() []string {
	return s.scanner.GetFolders()
}

// GetTracks returns all indexed tracks in the library.
func (s *LibraryService) GetTracks() []audio.Track {
	return s.scanner.GetTracks()
}

// CreatePlaylist creates and persists a new user playlist.
func (s *LibraryService) CreatePlaylist(name string) (audio.Playlist, error) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return audio.Playlist{}, errors.New("playlist name cannot be empty")
	}
	var b [6]byte
	_, _ = rand.Read(b[:])
	id := "pl_" + hex.EncodeToString(b[:])
	return s.scanner.CreatePlaylist(id, trimmed, time.Now().Unix())
}

// AddToPlaylist adds a track ID to the specified playlist.
func (s *LibraryService) AddToPlaylist(playlistID, trackID string) error {
	return s.scanner.AddToPlaylist(playlistID, trackID)
}

// GetPlaylists returns all persisted user playlists.
func (s *LibraryService) GetPlaylists() []audio.Playlist {
	return s.scanner.GetPlaylists()
}
