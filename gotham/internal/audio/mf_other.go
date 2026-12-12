//go:build !windows

package audio

import "errors"

func decodeWithMediaFoundation(_ string) ([]byte, error) {
	return nil, errors.New("Media Foundation decoding is only supported on Windows")
}
