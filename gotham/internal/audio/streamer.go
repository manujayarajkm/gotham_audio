package audio

import (
	"bytes"
	"encoding/binary"
	"errors"
	"io"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

var nativeContentTypes = map[string]string{
	".mp3":  "audio/mpeg",
	".flac": "audio/flac",
	".wav":  "audio/wav",
	".ogg":  "audio/ogg",
	".opus": "audio/opus",
	".m4a":  "audio/mp4",
	".aac":  "audio/aac",
	".webm": "audio/webm",
}

type decodedCache struct {
	mu      sync.Mutex
	trackID string
	wav     []byte
}

// Streamer serves /art/<hash>.jpg thumbnails and /stream/<trackID> audio with Range support.
type Streamer struct {
	scanner *Scanner
	cache   decodedCache
}

func NewStreamer(scanner *Scanner) *Streamer {
	return &Streamer{scanner: scanner}
}

// Middleware wraps Wails' default AssetServer handler to serve /art/ and /stream/.
func (st *Streamer) Middleware() func(next http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch {
			case strings.HasPrefix(r.URL.Path, "/art/"):
				st.serveArt(w, r)
			case strings.HasPrefix(r.URL.Path, "/stream/"):
				st.serveStream(w, r)
			default:
				next.ServeHTTP(w, r)
			}
		})
	}
}

func (st *Streamer) serveArt(w http.ResponseWriter, r *http.Request) {
	name := filepath.Base(strings.TrimPrefix(r.URL.Path, "/art/"))
	if name == "" || name == "." || strings.Contains(name, "..") {
		http.NotFound(w, r)
		return
	}
	fullPath := filepath.Join(st.scanner.ArtCacheDir(), name)
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFile(w, r, fullPath)
}

func (st *Streamer) serveStream(w http.ResponseWriter, r *http.Request) {
	trackID := strings.TrimPrefix(r.URL.Path, "/stream/")
	trackID = strings.TrimSuffix(trackID, "/")
	if trackID == "" {
		http.Error(w, "missing track id", http.StatusBadRequest)
		return
	}

	track, ok := st.scanner.GetTrackByID(trackID)
	if !ok {
		http.NotFound(w, r)
		return
	}

	ext := strings.ToLower(filepath.Ext(track.Path))
	needsDecode := track.Codec == "ALAC" || ext == ".wma" || ext == ".ape" || ext == ".alac" || ext == ".aiff"

	if !needsDecode {
		if ct, ok := nativeContentTypes[ext]; ok {
			f, err := os.Open(track.Path)
			if err != nil {
				http.Error(w, err.Error(), http.StatusNotFound)
				return
			}
			defer f.Close()

			info, err := f.Stat()
			modTime := time.Time{}
			if err == nil {
				modTime = info.ModTime()
			}
			w.Header().Set("Content-Type", ct)
			w.Header().Set("Accept-Ranges", "bytes")
			http.ServeContent(w, r, filepath.Base(track.Path), modTime, f)
			return
		}
	}

	wavData, err := st.getOrDecodeWAV(track)
	if err != nil {
		http.Error(w, "failed to decode audio: "+err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "audio/wav")
	w.Header().Set("Accept-Ranges", "bytes")
	http.ServeContent(w, r, track.ID+".wav", time.Unix(track.ModTime, 0), bytes.NewReader(wavData))
}

func (st *Streamer) getOrDecodeWAV(track Track) ([]byte, error) {
	st.cache.mu.Lock()
	if st.cache.trackID == track.ID && len(st.cache.wav) > 0 {
		data := st.cache.wav
		st.cache.mu.Unlock()
		return data, nil
	}
	st.cache.mu.Unlock()

	ext := strings.ToLower(filepath.Ext(track.Path))
	var wav []byte
	var err error
	if ext == ".aiff" {
		wav, err = decodeAIFFToWAV(track.Path)
		if err != nil {
			wav, err = decodeWithMediaFoundation(track.Path)
		}
	} else {
		wav, err = decodeWithMediaFoundation(track.Path)
	}
	if err != nil {
		return nil, err
	}

	st.cache.mu.Lock()
	st.cache.trackID = track.ID
	st.cache.wav = wav
	st.cache.mu.Unlock()
	return wav, nil
}

// decodeAIFFToWAV converts uncompressed big-endian AIFF PCM into a little-endian WAV byte slice.
func decodeAIFFToWAV(path string) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	var form [12]byte
	if _, err := io.ReadFull(f, form[:]); err != nil {
		return nil, err
	}
	if string(form[0:4]) != "FORM" || string(form[8:12]) != "AIFF" {
		return nil, errors.New("not an uncompressed AIFF file")
	}

	var channels, bits uint16
	var sampleRate uint32
	var pcm []byte

	var hdr [8]byte
	for {
		if _, err := io.ReadFull(f, hdr[:]); err != nil {
			break
		}
		id := string(hdr[0:4])
		sz := binary.BigEndian.Uint32(hdr[4:8])
		switch id {
		case "COMM":
			buf := make([]byte, sz)
			if _, err := io.ReadFull(f, buf); err != nil {
				return nil, err
			}
			channels = binary.BigEndian.Uint16(buf[0:2])
			bits = binary.BigEndian.Uint16(buf[6:8])
			sampleRate = uint32(math.Round(parseIEEE80(buf[8:18])))
		case "SSND":
			if sz < 8 {
				return nil, errors.New("invalid SSND chunk")
			}
			var ssndHdr [8]byte
			if _, err := io.ReadFull(f, ssndHdr[:]); err != nil {
				return nil, err
			}
			offset := binary.BigEndian.Uint32(ssndHdr[0:4])
			if offset > 0 {
				_, _ = f.Seek(int64(offset), io.SeekCurrent)
			}
			dataLen := int(sz) - 8 - int(offset)
			if dataLen > 0 {
				pcm = make([]byte, dataLen)
				if _, err := io.ReadFull(f, pcm); err != nil {
					return nil, err
				}
			}
		default:
			_, _ = f.Seek(int64(sz+(sz&1)), io.SeekCurrent)
		}
	}

	if len(pcm) == 0 || sampleRate == 0 || channels == 0 || bits == 0 {
		return nil, errors.New("incomplete AIFF audio data")
	}

	// Swap big-endian 16-bit or 24-bit PCM samples to little-endian for WAV
	if bits == 16 {
		for i := 0; i+1 < len(pcm); i += 2 {
			pcm[i], pcm[i+1] = pcm[i+1], pcm[i]
		}
	} else if bits == 24 {
		for i := 0; i+2 < len(pcm); i += 3 {
			pcm[i], pcm[i+2] = pcm[i+2], pcm[i]
		}
	}

	return buildWAV(pcm, channels, sampleRate, bits), nil
}
