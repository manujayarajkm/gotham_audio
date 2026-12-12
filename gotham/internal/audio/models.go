package audio

// Track represents an indexed audio file in the Gotham library.
type Track struct {
	ID          string  `json:"id"`
	Path        string  `json:"path"`
	Title       string  `json:"title"`
	Artist      string  `json:"artist"`
	Album       string  `json:"album"`
	Duration    float64 `json:"duration"`
	TrackNumber int     `json:"trackNumber"`
	Bitrate     int     `json:"bitrate"`
	SampleRate  int     `json:"sampleRate"`
	Codec       string  `json:"codec"`
	ArtURL      string  `json:"artUrl"`
	StreamURL   string  `json:"streamUrl"`
	FileSize    int64   `json:"fileSize"`
	ModTime     int64   `json:"modTime"`
}

// Playlist represents a user-created playlist referencing track IDs.
type Playlist struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	TrackIDs  []string `json:"trackIds"`
	CreatedAt int64    `json:"createdAt"`
}

// LibraryData is the persisted JSON structure in %AppData%/Gotham/library.json.
type LibraryData struct {
	Folders   []string   `json:"folders"`
	Tracks    []Track    `json:"tracks"`
	Playlists []Playlist `json:"playlists"`
}
