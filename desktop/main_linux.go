//go:build cgo && webkitgtk

package main

/*
#cgo pkg-config: gtk+-3.0 webkit2gtk-4.1
#include <stdlib.h>
int run_linux_window(const char *origin, const char *data_path, const char *cache_path,
                     const void *icon, size_t icon_size);
*/
import "C"

import (
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"time"
	"unsafe"
)

func main() {
	runtime.LockOSThread()
	if len(os.Args) == 2 && os.Args[1] == "--version" {
		fmt.Println("MamboOJ Utilities", currentVersion())
		return
	}
	if len(os.Args) != 1 {
		fmt.Fprintln(os.Stderr, "Usage: mambooj-utilities [--version]")
		os.Exit(2)
	}
	if err := runLinux(); err != nil {
		fmt.Fprintln(os.Stderr, "MamboOJ Utilities:", err)
		os.Exit(1)
	}
}

func linuxProfilePaths() (string, string, error) {
	dataRoot := os.Getenv("XDG_DATA_HOME")
	if !filepath.IsAbs(dataRoot) {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", "", err
		}
		dataRoot = filepath.Join(home, ".local", "share")
	}
	cacheRoot, err := os.UserCacheDir()
	if err != nil {
		return "", "", err
	}
	const profile = "mambooj-utilities"
	dataPath := filepath.Join(dataRoot, profile, "webkit")
	cachePath := filepath.Join(cacheRoot, profile, "webkit")
	for _, path := range []string{dataPath, cachePath} {
		if err := os.MkdirAll(path, 0700); err != nil {
			return "", "", err
		}
	}
	return dataPath, cachePath, nil
}

func runLinux() error {
	dataPath, cachePath, err := linuxProfilePaths()
	if err != nil {
		return fmt.Errorf("cannot open the local profile: %w", err)
	}
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		return fmt.Errorf("cannot reserve %s. Close any other Utilities window and try again: %w", address, err)
	}
	defer listener.Close()
	server := &http.Server{Handler: utilityHandler(nil, ""), ReadHeaderTimeout: 5 * time.Second}
	defer server.Close()

	icon, err := assets.ReadFile("dist/app-icon.png")
	if err != nil {
		return err
	}
	origin := C.CString("http://" + address)
	data := C.CString(dataPath)
	cache := C.CString(cachePath)
	defer C.free(unsafe.Pointer(origin))
	defer C.free(unsafe.Pointer(data))
	defer C.free(unsafe.Pointer(cache))

	go server.Serve(listener)
	if C.run_linux_window(origin, data, cache, unsafe.Pointer(unsafe.SliceData(icon)), C.size_t(len(icon))) != 0 {
		return errors.New("cannot open a Linux desktop window. Start Utilities from a graphical session")
	}
	return nil
}
