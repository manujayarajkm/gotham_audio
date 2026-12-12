package audio

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"image"
	_ "image/gif"
	"image/jpeg"
	_ "image/png"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"

	"github.com/dhowden/tag"
)

var supportedExtensions = map[string]bool{
	".mp3":  true,
	".flac": true,
	".wav":  true,
	".ogg":  true,
	".opus": true,
	".m4a":  true,
	".aac":  true,
	".wma":  true,
	".aiff": true,
	".alac": true,
	".ape":  true,
	".wv":   true,
}

// Scanner indexes audio folders, extracts tags/cover art, and persists library state.
type Scanner struct {
	mu          sync.RWMutex
	dataDir     string
	artCacheDir string
	libraryPath string
	data        LibraryData
	trackIndex  map[string]int
}

// NewScanner creates a Scanner storing data in %AppData%/Gotham.
func NewScanner() (*Scanner, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		return nil, err
	}
	dataDir := filepath.Join(cfgDir, "Gotham")
	artDir := filepath.Join(dataDir, "art_cache")
	if err := os.MkdirAll(artDir, 0o755); err != nil {
		return nil, err
	}

	s := &Scanner{
		dataDir:     dataDir,
		artCacheDir: artDir,
		libraryPath: filepath.Join(dataDir, "library.json"),
		trackIndex:  make(map[string]int),
	}
	_ = s.load()
	return s, nil
}

// ArtCacheDir returns the directory where cached cover art thumbnails live.
func (s *Scanner) ArtCacheDir() string {
	return s.artCacheDir
}

func (s *Scanner) load() error {
	raw, err := os.ReadFile(s.libraryPath)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	var data LibraryData
	if err := json.Unmarshal(raw, &data); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.data = data
	s.rebuildIndexLocked()
	return nil
}

func (s *Scanner) saveLocked() error {
	raw, err := json.MarshalIndent(s.data, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.libraryPath + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, s.libraryPath)
}

func (s *Scanner) rebuildIndexLocked() {
	s.trackIndex = make(map[string]int, len(s.data.Tracks))
	for i, t := range s.data.Tracks {
		s.trackIndex[t.ID] = i
	}
}

// AddFolder registers a folder and concurrently scans it for supported audio files.
func (s *Scanner) AddFolder(folderPath string) ([]Track, error) {
	clean := filepath.Clean(folderPath)
	if _, err := os.Stat(clean); err != nil {
		return nil, err
	}

	s.mu.Lock()
	exists := false
	for _, f := range s.data.Folders {
		if strings.EqualFold(f, clean) {
			exists = true
			break
		}
	}
	if !exists {
		s.data.Folders = append(s.data.Folders, clean)
	}
	s.mu.Unlock()

	if err := s.scanFolder(clean); err != nil {
		return nil, err
	}
	return s.GetTracks(), nil
}

// RemoveFolder removes a folder and its tracks from the library index.
func (s *Scanner) RemoveFolder(folderPath string) ([]Track, error) {
	clean := filepath.Clean(folderPath)
	prefix := strings.ToLower(clean) + string(filepath.Separator)
	exact := strings.ToLower(clean)

	s.mu.Lock()
	defer s.mu.Unlock()

	filteredFolders := make([]string, 0, len(s.data.Folders))
	for _, f := range s.data.Folders {
		if !strings.EqualFold(f, clean) {
			filteredFolders = append(filteredFolders, f)
		}
	}
	s.data.Folders = filteredFolders

	filteredTracks := make([]Track, 0, len(s.data.Tracks))
	for _, t := range s.data.Tracks {
		lp := strings.ToLower(filepath.Clean(t.Path))
		if lp != exact && !strings.HasPrefix(lp, prefix) {
			filteredTracks = append(filteredTracks, t)
		}
	}
	s.data.Tracks = filteredTracks
	s.rebuildIndexLocked()
	if err := s.saveLocked(); err != nil {
		return nil, err
	}

	out := make([]Track, len(s.data.Tracks))
	copy(out, s.data.Tracks)
	return out, nil
}

// GetFolders returns all indexed folder paths.
func (s *Scanner) GetFolders() []string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]string, len(s.data.Folders))
	copy(out, s.data.Folders)
	return out
}

// GetTracks returns a copy of all indexed tracks.
func (s *Scanner) GetTracks() []Track {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]Track, len(s.data.Tracks))
	copy(out, s.data.Tracks)
	return out
}

// GetTrackByID returns a track by its ID.
func (s *Scanner) GetTrackByID(id string) (Track, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	idx, ok := s.trackIndex[id]
	if !ok {
		return Track{}, false
	}
	return s.data.Tracks[idx], true
}

// GetPlaylists returns all user playlists.
func (s *Scanner) GetPlaylists() []Playlist {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]Playlist, len(s.data.Playlists))
	copy(out, s.data.Playlists)
	return out
}

// CreatePlaylist creates a new empty playlist.
func (s *Scanner) CreatePlaylist(id, name string, createdAt int64) (Playlist, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	pl := Playlist{
		ID:        id,
		Name:      strings.TrimSpace(name),
		TrackIDs:  []string{},
		CreatedAt: createdAt,
	}
	s.data.Playlists = append(s.data.Playlists, pl)
	if err := s.saveLocked(); err != nil {
		return Playlist{}, err
	}
	return pl, nil
}

// AddToPlaylist appends a track ID to an existing playlist if not already present.
func (s *Scanner) AddToPlaylist(playlistID, trackID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.data.Playlists {
		if s.data.Playlists[i].ID == playlistID {
			for _, existing := range s.data.Playlists[i].TrackIDs {
				if existing == trackID {
					return nil
				}
			}
			s.data.Playlists[i].TrackIDs = append(s.data.Playlists[i].TrackIDs, trackID)
			return s.saveLocked()
		}
	}
	return os.ErrNotExist
}

type scanJob struct {
	path string
	info fs.FileInfo
}

func (s *Scanner) scanFolder(root string) error {
	jobs := make(chan scanJob, 128)
	results := make(chan Track, 128)

	workers := runtime.NumCPU()
	if workers < 2 {
		workers = 2
	}
	if workers > 8 {
		workers = 8
	}

	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				if track, ok := s.extractTrack(job.path, job.info); ok {
					results <- track
				}
			}
		}()
	}

	var walkErr error
	go func() {
		walkErr = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
			if err != nil || d.IsDir() {
				return nil
			}
			ext := strings.ToLower(filepath.Ext(d.Name()))
			if !supportedExtensions[ext] {
				return nil
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			jobs <- scanJob{path: path, info: info}
			return nil
		})
		close(jobs)
	}()

	go func() {
		wg.Wait()
		close(results)
	}()

	var scanned []Track
	for t := range results {
		scanned = append(scanned, t)
	}
	if walkErr != nil {
		return walkErr
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	for _, t := range scanned {
		if idx, ok := s.trackIndex[t.ID]; ok {
			s.data.Tracks[idx] = t
		} else {
			s.trackIndex[t.ID] = len(s.data.Tracks)
			s.data.Tracks = append(s.data.Tracks, t)
		}
	}
	sort.Slice(s.data.Tracks, func(i, j int) bool {
		if s.data.Tracks[i].Album != s.data.Tracks[j].Album {
			return s.data.Tracks[i].Album < s.data.Tracks[j].Album
		}
		if s.data.Tracks[i].TrackNumber != s.data.Tracks[j].TrackNumber {
			return s.data.Tracks[i].TrackNumber < s.data.Tracks[j].TrackNumber
		}
		return s.data.Tracks[i].Title < s.data.Tracks[j].Title
	})
	s.rebuildIndexLocked()
	return s.saveLocked()
}

func hashTrackID(path string) string {
	sum := sha256.Sum256([]byte(strings.ToLower(filepath.Clean(path))))
	return hex.EncodeToString(sum[:8])
}

func (s *Scanner) extractTrack(path string, info fs.FileInfo) (Track, bool) {
	id := hashTrackID(path)
	ext := strings.ToLower(filepath.Ext(path))

	// Reuse cached entry if file size & modtime match
	s.mu.RLock()
	if idx, ok := s.trackIndex[id]; ok {
		existing := s.data.Tracks[idx]
		if existing.FileSize == info.Size() && existing.ModTime == info.ModTime().Unix() {
			s.mu.RUnlock()
			return existing, true
		}
	}
	s.mu.RUnlock()

	baseTitle := strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	track := Track{
		ID:        id,
		Path:      path,
		Title:     baseTitle,
		Artist:    "Unknown Artist",
		Album:     "Unknown Album",
		Codec:     codecFromExt(ext),
		StreamURL: "/stream/" + id,
		FileSize:  info.Size(),
		ModTime:   info.ModTime().Unix(),
	}

	if f, err := os.Open(path); err == nil {
		if meta, err := tag.ReadFrom(f); err == nil {
			if t := strings.TrimSpace(meta.Title()); t != "" {
				track.Title = t
			}
			if a := strings.TrimSpace(meta.Artist()); a != "" {
				track.Artist = a
			}
			if al := strings.TrimSpace(meta.Album()); al != "" {
				track.Album = al
			}
			num, _ := meta.Track()
			track.TrackNumber = num
			if pic := meta.Picture(); pic != nil && len(pic.Data) > 0 {
				if artURL := s.cacheCoverArt(pic.Data); artURL != "" {
					track.ArtURL = artURL
				}
			}
		}
		_ = f.Close()
	}

	props := probeAudioProperties(path, ext, info.Size())
	track.Duration = props.Duration
	track.Bitrate = props.Bitrate
	track.SampleRate = props.SampleRate
	if props.Codec != "" {
		track.Codec = props.Codec
	}
	return track, true
}

func (s *Scanner) cacheCoverArt(raw []byte) string {
	sum := sha256.Sum256(raw)
	hash := hex.EncodeToString(sum[:8])
	filename := hash + ".jpg"
	dest := filepath.Join(s.artCacheDir, filename)

	if _, err := os.Stat(dest); err == nil {
		return "/art/" + filename
	}

	img, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		// Fallback: write raw bytes if decoder doesn't recognize format
		if err := os.WriteFile(dest, raw, 0o644); err != nil {
			return ""
		}
		return "/art/" + filename
	}

	thumb := resizeImage(img, 400)
	var out bytes.Buffer
	if err := jpeg.Encode(&out, thumb, &jpeg.Options{Quality: 85}); err != nil {
		return ""
	}
	if err := os.WriteFile(dest, out.Bytes(), 0o644); err != nil {
		return ""
	}
	return "/art/" + filename
}

func resizeImage(src image.Image, maxDim int) image.Image {
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	if w <= maxDim && h <= maxDim {
		return src
	}
	var nw, nh int
	if w >= h {
		nw = maxDim
		nh = (h * maxDim) / w
	} else {
		nh = maxDim
		nw = (w * maxDim) / h
	}
	if nw < 1 {
		nw = 1
	}
	if nh < 1 {
		nh = 1
	}
	dst := image.NewRGBA(image.Rect(0, 0, nw, nh))
	for y := 0; y < nh; y++ {
		sy := b.Min.Y + (y*h)/nh
		for x := 0; x < nw; x++ {
			sx := b.Min.X + (x*w)/nw
			dst.Set(x, y, src.At(sx, sy))
		}
	}
	return dst
}
