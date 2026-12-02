package main

import (
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

func webViewDataPath() (string, error) {
	if !isStoreBuild() {
		profile, err := os.UserConfigDir()
		return filepath.Join(profile, "MamboOJ", "Utilities", "WebView2"), err
	}

	// Package family names omit the version, keeping the profile stable on Store updates.
	getFamily := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetCurrentPackageFamilyName")
	var length uint32
	status, _, _ := getFamily.Call(uintptr(unsafe.Pointer(&length)), 0)
	if status != uintptr(windows.ERROR_INSUFFICIENT_BUFFER) || length < 2 || length > 256 {
		return "", fmt.Errorf("Bản Microsoft Store cần được mở từ gói MSIX đã cài. / Launch the installed MSIX package (status %d).", status)
	}
	buffer := make([]uint16, length)
	status, _, _ = getFamily.Call(uintptr(unsafe.Pointer(&length)), uintptr(unsafe.Pointer(&buffer[0])))
	if status != 0 {
		return "", fmt.Errorf("GetCurrentPackageFamilyName: %d", status)
	}
	local, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(local, "Packages", windows.UTF16ToString(buffer), "LocalState", "WebView2"), nil
}

func openStorePage() error {
	verb, _ := windows.UTF16PtrFromString("open")
	link, _ := windows.UTF16PtrFromString("ms-windows-store://pdp/?ProductId=" + storeProductID)
	if err := windows.ShellExecute(0, verb, link, nil, nil, 1); err == nil {
		return nil
	}
	link, _ = windows.UTF16PtrFromString("https://apps.microsoft.com/detail/" + storeProductID)
	return windows.ShellExecute(0, verb, link, nil, nil, 1)
}
