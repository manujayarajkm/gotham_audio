package main

import (
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	miniWidth  = 340
	miniHeight = 110
	miniMargin = 16
)

var cornerNames = [4]string{"top-right", "bottom-right", "bottom-left", "top-left"}

// WindowService manages the dual-window lifecycle (Main + Mini-Player)
// and custom frameless window controls.
type WindowService struct {
	mu           sync.Mutex
	app          *application.App
	mainWin      *application.WebviewWindow
	miniWin      *application.WebviewWindow
	miniMode     bool
	miniCorner   int
	miniSnapped  bool
}

func NewWindowService(app *application.App, mainWin, miniWin *application.WebviewWindow) *WindowService {
	return &WindowService{
		app:        app,
		mainWin:    mainWin,
		miniWin:    miniWin,
		miniCorner: 1, // Default: bottom-right
	}
}

// ToggleMiniPlayer switches between the Main window and the AlwaysOnTop Mini-Player window.
// Returns true when Mini-Player mode is active.
func (s *WindowService) ToggleMiniPlayer() bool {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.miniMode = !s.miniMode
	if s.miniMode {
		s.mainWin.Hide()
		if !s.miniSnapped {
			s.positionMiniLocked(s.miniCorner)
			s.miniSnapped = true
		}
		s.miniWin.Show()
		s.miniWin.Focus()
	} else {
		s.miniWin.Hide()
		s.mainWin.Show()
		s.mainWin.Focus()
	}
	return s.miniMode
}

// SnapMiniCorner cycles the Mini-Player position across the active monitor's corners:
// Top-Right -> Bottom-Right -> Bottom-Left -> Top-Left.
func (s *WindowService) SnapMiniCorner() string {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.miniCorner = (s.miniCorner + 1) % 4
	s.positionMiniLocked(s.miniCorner)
	s.miniSnapped = true
	return cornerNames[s.miniCorner]
}

func (s *WindowService) positionMiniLocked(corner int) {
	if s.miniWin == nil {
		return
	}
	screen, err := s.miniWin.GetScreen()
	if (err != nil || screen == nil) && s.mainWin != nil {
		screen, err = s.mainWin.GetScreen()
	}
	if err != nil || screen == nil {
		return
	}

	wa := screen.WorkArea
	var x, y int
	switch corner {
	case 0: // Top-Right
		x = wa.X + wa.Width - miniWidth - miniMargin
		y = wa.Y + miniMargin
	case 1: // Bottom-Right
		x = wa.X + wa.Width - miniWidth - miniMargin
		y = wa.Y + wa.Height - miniHeight - miniMargin
	case 2: // Bottom-Left
		x = wa.X + miniMargin
		y = wa.Y + wa.Height - miniHeight - miniMargin
	case 3: // Top-Left
		x = wa.X + miniMargin
		y = wa.Y + miniMargin
	}
	s.miniWin.SetPosition(x, y)
}

// MinimizeMain minimises the main application window.
func (s *WindowService) MinimizeMain() {
	if s.mainWin != nil {
		s.mainWin.Minimise()
	}
}

// MaximizeMain toggles the main application window between maximised and normal state.
func (s *WindowService) MaximizeMain() {
	if s.mainWin != nil {
		s.mainWin.ToggleMaximise()
	}
}

// IsMaximised reports whether the main window is currently maximised.
func (s *WindowService) IsMaximised() bool {
	if s.mainWin == nil {
		return false
	}
	return s.mainWin.IsMaximised()
}

// CloseApp quits the entire Gotham application cleanly.
func (s *WindowService) CloseApp() {
	if s.app != nil {
		s.app.Quit()
	}
}
