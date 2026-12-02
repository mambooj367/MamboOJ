package main

import "golang.org/x/sys/windows"

// Load separate, DPI-appropriate frames for the title bar and taskbar instead
// of asking Windows to shrink the same large HICON for both locations.
func setWindowIcons(window uintptr) {
	user32 := windows.NewLazySystemDLL("user32.dll")
	instance, _, _ := windows.NewLazySystemDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)
	dpi, _, _ := user32.NewProc("GetDpiForWindow").Call(window)
	if dpi == 0 {
		dpi = 96
	}
	for _, icon := range []struct{ kind, widthMetric, heightMetric uintptr }{{0, 49, 50}, {1, 11, 12}} {
		width, _, _ := user32.NewProc("GetSystemMetricsForDpi").Call(icon.widthMetric, dpi)
		height, _, _ := user32.NewProc("GetSystemMetricsForDpi").Call(icon.heightMetric, dpi)
		// IMAGE_ICON = 1, resource group = 1, LR_SHARED = 0x8000.
		handle, _, _ := user32.NewProc("LoadImageW").Call(instance, 1, 1, width, height, 0x8000)
		if handle != 0 {
			user32.NewProc("SendMessageW").Call(window, 0x80, icon.kind, handle) // WM_SETICON
		}
	}
}
