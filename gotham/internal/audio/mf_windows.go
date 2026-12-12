//go:build windows

package audio

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"runtime"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	ole32       = windows.NewLazySystemDLL("ole32.dll")
	mfplat      = windows.NewLazySystemDLL("mfplat.dll")
	mfreadwrite = windows.NewLazySystemDLL("mfreadwrite.dll")

	procCoInitializeEx             = ole32.NewProc("CoInitializeEx")
	procCoUninitialize             = ole32.NewProc("CoUninitialize")
	procMFStartup                  = mfplat.NewProc("MFStartup")
	procMFShutdown                 = mfplat.NewProc("MFShutdown")
	procMFCreateMediaType          = mfplat.NewProc("MFCreateMediaType")
	procMFCreateSourceReaderFromURL = mfreadwrite.NewProc("MFCreateSourceReaderFromURL")
)

const (
	coinitMultithreaded   = 0x0
	mfVersion             = 0x00020070 // MF_VERSION (Windows 7+)
	mfStartupNoSocket     = 0x1
	mfSourceReaderFirstAudioStream = 0xFFFFFFFD
	mfSourceReaderFlagEndOfStream  = 0x00000004
)

var (
	mfMTMajorType             = windows.GUID{Data1: 0x48eba18e, Data2: 0xf8c9, Data3: 0x4687, Data4: [8]byte{0xbf, 0x11, 0x0a, 0x74, 0xc9, 0xf9, 0x6a, 0x8f}}
	mfMediaTypeAudio          = windows.GUID{Data1: 0x73647561, Data2: 0x0000, Data3: 0x0010, Data4: [8]byte{0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71}}
	mfMTSubtype               = windows.GUID{Data1: 0xf7e34c9a, Data2: 0x42e8, Data3: 0x4714, Data4: [8]byte{0xb7, 0x4b, 0xcb, 0x29, 0xd7, 0x2c, 0x35, 0xe5}}
	mfAudioFormatPCM          = windows.GUID{Data1: 0x00000001, Data2: 0x0000, Data3: 0x0010, Data4: [8]byte{0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71}}
	mfMTAudioNumChannels      = windows.GUID{Data1: 0x37e48bf5, Data2: 0x645e, Data3: 0x4c5b, Data4: [8]byte{0x89, 0xde, 0xad, 0xa9, 0xe2, 0x9b, 0x69, 0x6a}}
	mfMTAudioSamplesPerSecond = windows.GUID{Data1: 0x5faeeae7, Data2: 0x0290, Data3: 0x4c31, Data4: [8]byte{0x9e, 0x8a, 0xc5, 0x34, 0xf6, 0x8d, 0x9d, 0xba}}
	mfMTAudioBitsPerSample    = windows.GUID{Data1: 0xf2deb57f, Data2: 0x40fa, Data3: 0x4764, Data4: [8]byte{0xaa, 0x33, 0xed, 0x4f, 0x2d, 0x1f, 0xf6, 0x69}}
)

type comObj struct {
	vtbl *uintptr
}

func vtblCall(obj *comObj, index int, args ...uintptr) uintptr {
	fnPtr := *(*uintptr)(unsafe.Pointer(uintptr(unsafe.Pointer(obj.vtbl)) + uintptr(index)*unsafe.Sizeof(uintptr(0))))
	allArgs := make([]uintptr, 0, len(args)+1)
	allArgs = append(allArgs, uintptr(unsafe.Pointer(obj)))
	allArgs = append(allArgs, args...)
	r1, _, _ := syscall.SyscallN(fnPtr, allArgs...)
	return r1
}

func comRelease(obj *comObj) {
	if obj != nil {
		vtblCall(obj, 2)
	}
}

// decodeWithMediaFoundation decodes an audio file to a PCM WAV byte slice via mfplat.dll / mfreadwrite.dll.
func decodeWithMediaFoundation(path string) ([]byte, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	hr, _, _ := procCoInitializeEx.Call(0, coinitMultithreaded)
	if int32(hr) >= 0 {
		defer procCoUninitialize.Call()
	}

	hr, _, _ = procMFStartup.Call(mfVersion, mfStartupNoSocket)
	if int32(hr) < 0 {
		return nil, fmt.Errorf("MFStartup failed: 0x%08x", uint32(hr))
	}
	defer procMFShutdown.Call()

	urlPtr, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return nil, err
	}

	var reader *comObj
	hr, _, _ = procMFCreateSourceReaderFromURL.Call(
		uintptr(unsafe.Pointer(urlPtr)),
		0,
		uintptr(unsafe.Pointer(&reader)),
	)
	if int32(hr) < 0 || reader == nil {
		return nil, fmt.Errorf("MFCreateSourceReaderFromURL failed: 0x%08x", uint32(hr))
	}
	defer comRelease(reader)

	var partialType *comObj
	hr, _, _ = procMFCreateMediaType.Call(uintptr(unsafe.Pointer(&partialType)))
	if int32(hr) < 0 || partialType == nil {
		return nil, fmt.Errorf("MFCreateMediaType failed: 0x%08x", uint32(hr))
	}
	defer comRelease(partialType)

	// IMFAttributes::SetGUID (vtbl index 24)
	vtblCall(partialType, 24, uintptr(unsafe.Pointer(&mfMTMajorType)), uintptr(unsafe.Pointer(&mfMediaTypeAudio)))
	vtblCall(partialType, 24, uintptr(unsafe.Pointer(&mfMTSubtype)), uintptr(unsafe.Pointer(&mfAudioFormatPCM)))

	// IMFSourceReader::SetCurrentMediaType (vtbl index 7)
	hr = vtblCall(reader, 7, mfSourceReaderFirstAudioStream, 0, uintptr(unsafe.Pointer(partialType)))
	if int32(hr) < 0 {
		return nil, fmt.Errorf("SetCurrentMediaType failed: 0x%08x", uint32(hr))
	}

	// IMFSourceReader::GetCurrentMediaType (vtbl index 6) to inspect actual PCM format
	var actualType *comObj
	hr = vtblCall(reader, 6, mfSourceReaderFirstAudioStream, uintptr(unsafe.Pointer(&actualType)))
	if int32(hr) < 0 || actualType == nil {
		return nil, fmt.Errorf("GetCurrentMediaType failed: 0x%08x", uint32(hr))
	}
	defer comRelease(actualType)

	var channels, sampleRate, bitsPerSample uint32
	// IMFAttributes::GetUINT32 (vtbl index 7)
	vtblCall(actualType, 7, uintptr(unsafe.Pointer(&mfMTAudioNumChannels)), uintptr(unsafe.Pointer(&channels)))
	vtblCall(actualType, 7, uintptr(unsafe.Pointer(&mfMTAudioSamplesPerSecond)), uintptr(unsafe.Pointer(&sampleRate)))
	vtblCall(actualType, 7, uintptr(unsafe.Pointer(&mfMTAudioBitsPerSample)), uintptr(unsafe.Pointer(&bitsPerSample)))
	if channels == 0 {
		channels = 2
	}
	if sampleRate == 0 {
		sampleRate = 44100
	}
	if bitsPerSample == 0 {
		bitsPerSample = 16
	}

	var pcm bytes.Buffer
	for {
		var actualStreamIdx, flags uint32
		var timestamp int64
		var sample *comObj

		// IMFSourceReader::ReadSample (vtbl index 9)
		hr = vtblCall(
			reader,
			9,
			mfSourceReaderFirstAudioStream,
			0,
			uintptr(unsafe.Pointer(&actualStreamIdx)),
			uintptr(unsafe.Pointer(&flags)),
			uintptr(unsafe.Pointer(&timestamp)),
			uintptr(unsafe.Pointer(&sample)),
		)
		if int32(hr) < 0 {
			return nil, fmt.Errorf("ReadSample failed: 0x%08x", uint32(hr))
		}
		if (flags & mfSourceReaderFlagEndOfStream) != 0 {
			comRelease(sample)
			break
		}
		if sample == nil {
			continue
		}

		var buf *comObj
		// IMFSample::ConvertToContiguousBuffer (vtbl index 41)
		hr = vtblCall(sample, 41, uintptr(unsafe.Pointer(&buf)))
		if int32(hr) >= 0 && buf != nil {
			var dataPtr *byte
			var maxLen, curLen uint32
			// IMFMediaBuffer::Lock (vtbl index 3)
			hr = vtblCall(buf, 3, uintptr(unsafe.Pointer(&dataPtr)), uintptr(unsafe.Pointer(&maxLen)), uintptr(unsafe.Pointer(&curLen)))
			if int32(hr) >= 0 && curLen > 0 && dataPtr != nil {
				chunk := unsafe.Slice(dataPtr, curLen)
				pcm.Write(chunk)
				// IMFMediaBuffer::Unlock (vtbl index 4)
				vtblCall(buf, 4)
			}
			comRelease(buf)
		}
		comRelease(sample)
	}

	return buildWAV(pcm.Bytes(), uint16(channels), sampleRate, uint16(bitsPerSample)), nil
}

func buildWAV(pcm []byte, channels uint16, sampleRate uint32, bitsPerSample uint16) []byte {
	byteRate := sampleRate * uint32(channels) * uint32(bitsPerSample) / 8
	blockAlign := channels * bitsPerSample / 8
	dataSize := uint32(len(pcm))

	out := make([]byte, 44+len(pcm))
	copy(out[0:4], "RIFF")
	binary.LittleEndian.PutUint32(out[4:8], 36+dataSize)
	copy(out[8:12], "WAVE")
	copy(out[12:16], "fmt ")
	binary.LittleEndian.PutUint32(out[16:20], 16)
	binary.LittleEndian.PutUint16(out[20:22], 1) // PCM
	binary.LittleEndian.PutUint16(out[22:24], channels)
	binary.LittleEndian.PutUint32(out[24:28], sampleRate)
	binary.LittleEndian.PutUint32(out[28:32], byteRate)
	binary.LittleEndian.PutUint16(out[32:34], blockAlign)
	binary.LittleEndian.PutUint16(out[34:36], bitsPerSample)
	copy(out[36:40], "data")
	binary.LittleEndian.PutUint32(out[40:44], dataSize)
	copy(out[44:], pcm)
	return out
}
