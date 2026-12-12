package main

import (
	"embed"
	"log"

	"gotham/internal/audio"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	scanner, err := audio.NewScanner()
	if err != nil {
		log.Fatal(err)
	}
	streamer := audio.NewStreamer(scanner)

	app := application.New(application.Options{
		Name:        "gotham",
		Description: "Gotham Audio Player — Obsidian Glass Desktop Player",
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(assets),
			Middleware: streamer.Middleware(),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	mainWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            "Gotham",
		Width:            960,
		Height:           640,
		MinWidth:         780,
		MinHeight:        520,
		Frameless:        true,
		BackgroundType:   application.BackgroundTypeTranslucent,
		BackgroundColour: application.NewRGBA(12, 14, 20, 0),
		URL:              "/",
		Windows: application.WindowsWindow{
			BackdropType:           application.Acrylic,
			Theme:                  application.Dark,
			NonClientRegionSupport: true,
		},
		Mac: application.MacWindow{
			Backdrop: application.MacBackdropTranslucent,
			TitleBar: application.MacTitleBarHiddenInset,
		},
	})

	miniWindow := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "mini",
		Title:            "Gotham Mini",
		Width:            340,
		Height:           110,
		DisableResize:    true,
		Frameless:        true,
		AlwaysOnTop:      true,
		Hidden:           true,
		BackgroundType:   application.BackgroundTypeTranslucent,
		BackgroundColour: application.NewRGBA(12, 14, 20, 0),
		URL:              "/?mode=mini",
		Windows: application.WindowsWindow{
			BackdropType:           application.Acrylic,
			Theme:                  application.Dark,
			NonClientRegionSupport: true,
		},
		Mac: application.MacWindow{
			Backdrop: application.MacBackdropTranslucent,
			TitleBar: application.MacTitleBarHiddenInset,
		},
	})

	windowService := NewWindowService(app, mainWindow, miniWindow)
	libraryService := NewLibraryService(app, mainWindow, scanner)
	app.RegisterService(application.NewService(windowService))
	app.RegisterService(application.NewService(libraryService))

	// Quit the app if the main window is closed via OS taskbar/Alt+F4.
	mainWindow.OnWindowEvent(events.Common.WindowClosing, func(e *application.WindowEvent) {
		app.Quit()
	})

	mainWindow.Center()

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
