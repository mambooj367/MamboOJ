package main

import (
	"crypto/ed25519"
	"errors"
	"fmt"
	"io"
	"os"
	"runtime"
	"time"
)

func copyFile(source, target string) error {
	input, err := os.Open(source)
	if err != nil {
		return err
	}
	defer input.Close()
	output, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o700)
	if err != nil {
		return err
	}
	_, copyErr := io.Copy(output, input)
	syncErr := output.Sync()
	closeErr := output.Close()
	if err := errors.Join(copyErr, syncErr, closeErr); err != nil {
		os.Remove(target)
		return err
	}
	if runtime.GOOS == "windows" {
		zone, err := os.ReadFile(source + ":Zone.Identifier")
		if err == nil {
			return os.WriteFile(target+":Zone.Identifier", zone, 0o600)
		}
	}
	return nil
}

func replaceFile(source, target string) error {
	var err error
	for attempt := 0; attempt < 12; attempt++ {
		if err = os.Rename(source, target); err == nil {
			return nil
		}
		time.Sleep(125 * time.Millisecond)
	}
	return err
}

func installReplacement(target, candidate, backup string, launch func() error) error {
	if err := copyFile(target, backup); err != nil {
		return err
	}
	// The staged executable is on the same volume. Keep the active pathname
	// intact until both the new copy and a rollback copy are available.
	if err := replaceFile(candidate, target); err != nil {
		return err
	}
	if err := launch(); err != nil {
		if rollback := replaceFile(backup, target); rollback != nil {
			return &restoreError{backup, errors.Join(err, rollback)}
		}
		return err
	}
	return nil
}

type restoreError struct {
	backup string
	err    error
}

func (e *restoreError) Error() string {
	return fmt.Sprintf("Không thể tự khôi phục. / Could not restore automatically.\nBackup: %s\n%v", e.backup, e.err)
}

func installVerified(target, candidate, backup, manifest, installedVersion string, key ed25519.PublicKey, launch func() error) error {
	file, err := os.Open(manifest)
	if err != nil {
		return err
	}
	wire, err := io.ReadAll(io.LimitReader(file, maxManifest+1))
	file.Close()
	if err != nil {
		return err
	}
	version, err := readRelease(wire, key)
	if err != nil {
		return err
	}
	if !newerVersion(version.Version, installedVersion) {
		return errors.New("update downgrade refused")
	}
	if err := verifyFile(candidate, version, key); err != nil {
		return err
	}
	return installReplacement(target, candidate, backup, func() error {
		if err := verifyFile(target, version, key); err != nil {
			return err
		}
		return launch()
	})
}
