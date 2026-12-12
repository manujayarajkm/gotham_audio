package audio

import (
	"bytes"
	"encoding/binary"
	"io"
	"math"
	"os"
	"strings"
)

type audioProps struct {
	Duration   float64
	Bitrate    int
	SampleRate int
	Codec      string
}

func codecFromExt(ext string) string {
	switch strings.ToLower(ext) {
	case ".mp3":
		return "MP3"
	case ".flac":
		return "FLAC"
	case ".wav":
		return "WAV"
	case ".ogg":
		return "OGG"
	case ".opus":
		return "OPUS"
	case ".m4a":
		return "M4A"
	case ".aac":
		return "AAC"
	case ".wma":
		return "WMA"
	case ".aiff":
		return "AIFF"
	case ".alac":
		return "ALAC"
	case ".ape":
		return "APE"
	case ".wv":
		return "WV"
	default:
		return strings.TrimPrefix(strings.ToUpper(ext), ".")
	}
}

func probeAudioProperties(path, ext string, fileSize int64) audioProps {
	props := audioProps{Codec: codecFromExt(ext)}
	f, err := os.Open(path)
	if err != nil {
		return props
	}
	defer f.Close()

	switch strings.ToLower(ext) {
	case ".flac":
		probeFLAC(f, fileSize, &props)
	case ".wav":
		probeWAV(f, &props)
	case ".aiff":
		probeAIFF(f, &props)
	case ".mp3":
		probeMP3(f, fileSize, &props)
	case ".ogg", ".opus":
		probeOgg(f, fileSize, &props)
	case ".m4a", ".alac":
		probeMP4(f, fileSize, &props)
	}

	if props.Bitrate == 0 && props.Duration > 0 && fileSize > 0 {
		props.Bitrate = int((float64(fileSize) * 8.0) / props.Duration / 1000.0)
	}
	return props
}

func probeFLAC(f *os.File, fileSize int64, p *audioProps) {
	var hdr [42]byte
	if _, err := io.ReadFull(f, hdr[:]); err != nil {
		return
	}
	if string(hdr[0:4]) != "fLaC" {
		return
	}
	// STREAMINFO starts at offset 8 (4-byte block header)
	sr := (int(hdr[18]) << 12) | (int(hdr[19]) << 4) | (int(hdr[20]) >> 4)
	totalSamples := (uint64(hdr[21]&0x0F) << 32) |
		(uint64(hdr[22]) << 24) |
		(uint64(hdr[23]) << 16) |
		(uint64(hdr[24]) << 8) |
		uint64(hdr[25])
	if sr > 0 {
		p.SampleRate = sr
		if totalSamples > 0 {
			p.Duration = float64(totalSamples) / float64(sr)
			if p.Duration > 0 && fileSize > 0 {
				p.Bitrate = int((float64(fileSize) * 8.0) / p.Duration / 1000.0)
			}
		}
	}
}

func probeWAV(f *os.File, p *audioProps) {
	var riff [12]byte
	if _, err := io.ReadFull(f, riff[:]); err != nil {
		return
	}
	if string(riff[0:4]) != "RIFF" || string(riff[8:12]) != "WAVE" {
		return
	}
	var byteRate uint32
	var dataSize uint32
	var chunkHdr [8]byte
	for {
		if _, err := io.ReadFull(f, chunkHdr[:]); err != nil {
			break
		}
		id := string(chunkHdr[0:4])
		sz := binary.LittleEndian.Uint32(chunkHdr[4:8])
		if id == "fmt " && sz >= 16 {
			buf := make([]byte, sz)
			if _, err := io.ReadFull(f, buf); err != nil {
				break
			}
			p.SampleRate = int(binary.LittleEndian.Uint32(buf[4:8]))
			byteRate = binary.LittleEndian.Uint32(buf[8:12])
			if byteRate > 0 {
				p.Bitrate = int((byteRate * 8) / 1000)
			}
		} else if id == "data" {
			dataSize = sz
			break
		} else {
			if _, err := f.Seek(int64(sz+(sz&1)), io.SeekCurrent); err != nil {
				break
			}
		}
	}
	if byteRate > 0 && dataSize > 0 {
		p.Duration = float64(dataSize) / float64(byteRate)
	}
}

func probeAIFF(f *os.File, p *audioProps) {
	var form [12]byte
	if _, err := io.ReadFull(f, form[:]); err != nil {
		return
	}
	if string(form[0:4]) != "FORM" || (string(form[8:12]) != "AIFF" && string(form[8:12]) != "AIFC") {
		return
	}
	var chunkHdr [8]byte
	for {
		if _, err := io.ReadFull(f, chunkHdr[:]); err != nil {
			break
		}
		id := string(chunkHdr[0:4])
		sz := binary.BigEndian.Uint32(chunkHdr[4:8])
		if id == "COMM" && sz >= 18 {
			buf := make([]byte, sz)
			if _, err := io.ReadFull(f, buf); err != nil {
				break
			}
			channels := int(binary.BigEndian.Uint16(buf[0:2]))
			frames := binary.BigEndian.Uint32(buf[2:6])
			bits := int(binary.BigEndian.Uint16(buf[6:8]))
			sr := parseIEEE80(buf[8:18])
			if sr > 0 {
				p.SampleRate = int(math.Round(sr))
				if frames > 0 {
					p.Duration = float64(frames) / sr
				}
				p.Bitrate = (p.SampleRate * channels * bits) / 1000
			}
			break
		}
		if _, err := f.Seek(int64(sz+(sz&1)), io.SeekCurrent); err != nil {
			break
		}
	}
}

func parseIEEE80(b []byte) float64 {
	exp := int(binary.BigEndian.Uint16(b[0:2]) & 0x7FFF)
	mant := binary.BigEndian.Uint64(b[2:10])
	if exp == 0 && mant == 0 {
		return 0
	}
	return math.Ldexp(float64(mant), exp-16383-63)
}

func probeMP3(f *os.File, fileSize int64, p *audioProps) {
	var id3 [10]byte
	offset := int64(0)
	if _, err := io.ReadFull(f, id3[:]); err == nil && string(id3[0:3]) == "ID3" {
		sz := int64(id3[6]&0x7F)<<21 | int64(id3[7]&0x7F)<<14 | int64(id3[8]&0x7F)<<7 | int64(id3[9]&0x7F)
		offset = 10 + sz
		_, _ = f.Seek(offset, io.SeekStart)
	} else {
		_, _ = f.Seek(0, io.SeekStart)
	}

	buf := make([]byte, 16384)
	n, _ := io.ReadFull(f, buf)
	if n < 4 {
		return
	}
	buf = buf[:n]

	bitratesV1L3 := [16]int{0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0}
	bitratesV2L3 := [16]int{0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0}
	sampleRatesV1 := [4]int{44100, 48000, 32000, 0}
	sampleRatesV2 := [4]int{22050, 24000, 16000, 0}

	for i := 0; i <= len(buf)-4; i++ {
		if buf[i] == 0xFF && (buf[i+1]&0xE0) == 0xE0 {
			ver := (buf[i+1] >> 3) & 0x03
			layer := (buf[i+1] >> 1) & 0x03
			brIdx := (buf[i+2] >> 4) & 0x0F
			srIdx := (buf[i+2] >> 2) & 0x03
			if ver == 1 || layer != 1 || brIdx == 0 || brIdx == 15 || srIdx == 3 {
				continue
			}
			var sr, br int
			if ver == 3 {
				sr = sampleRatesV1[srIdx]
				br = bitratesV1L3[brIdx]
			} else {
				sr = sampleRatesV2[srIdx]
				br = bitratesV2L3[brIdx]
			}
			if sr > 0 && br > 0 {
				p.SampleRate = sr
				p.Bitrate = br
				audioBytes := fileSize - offset
				if audioBytes > 0 {
					p.Duration = float64(audioBytes*8) / float64(br*1000)
				}
				return
			}
		}
	}
}

func probeOgg(f *os.File, fileSize int64, p *audioProps) {
	head := make([]byte, 4096)
	n, _ := f.Read(head)
	head = head[:n]
	if idx := bytes.Index(head, []byte("\x01vorbis")); idx >= 0 && idx+16 < len(head) {
		p.Codec = "OGG"
		p.SampleRate = int(binary.LittleEndian.Uint32(head[idx+12 : idx+16]))
	} else if idx := bytes.Index(head, []byte("OpusHead")); idx >= 0 && idx+16 < len(head) {
		p.Codec = "OPUS"
		p.SampleRate = 48000
	}

	if p.SampleRate > 0 && fileSize > 0 {
		readTail := int64(65536)
		if fileSize < readTail {
			readTail = fileSize
		}
		if _, err := f.Seek(fileSize-readTail, io.SeekStart); err == nil {
			tail := make([]byte, readTail)
			if tn, err := io.ReadFull(f, tail); err == nil {
				tail = tail[:tn]
				if idx := bytes.LastIndex(tail, []byte("OggS")); idx >= 0 && idx+14 <= len(tail) {
					granule := binary.LittleEndian.Uint64(tail[idx+6 : idx+14])
					if granule > 0 && granule != math.MaxUint64 {
						p.Duration = float64(granule) / float64(p.SampleRate)
					}
				}
			}
		}
	}
}

func probeMP4(f *os.File, fileSize int64, p *audioProps) {
	// Scan top-level and moov atoms for mvhd / mdhd / alac
	limit := fileSize
	if limit > 4*1024*1024 {
		limit = 4 * 1024 * 1024
	}
	buf := make([]byte, limit)
	n, _ := io.ReadFull(f, buf)
	buf = buf[:n]

	if bytes.Contains(buf, []byte("alac")) {
		p.Codec = "ALAC"
	}
	if idx := bytes.Index(buf, []byte("mvhd")); idx >= 4 && idx+24 < len(buf) {
		version := buf[idx+4]
		if version == 0 && idx+24 <= len(buf) {
			timescale := binary.BigEndian.Uint32(buf[idx+16 : idx+20])
			dur := binary.BigEndian.Uint32(buf[idx+20 : idx+24])
			if timescale > 0 {
				p.SampleRate = int(timescale)
				p.Duration = float64(dur) / float64(timescale)
			}
		} else if version == 1 && idx+36 <= len(buf) {
			timescale := binary.BigEndian.Uint32(buf[idx+24 : idx+28])
			dur := binary.BigEndian.Uint64(buf[idx+28 : idx+36])
			if timescale > 0 {
				p.SampleRate = int(timescale)
				p.Duration = float64(dur) / float64(timescale)
			}
		}
	}
}
