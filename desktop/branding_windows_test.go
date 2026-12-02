package main

import (
	"runtime"
	"testing"
	"unsafe"

	"golang.org/x/sys/windows"
)

func TestNativeWindowReceivesBothIconSizes(t *testing.T) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	user32 := windows.NewLazySystemDLL("user32.dll")
	class, _ := windows.UTF16PtrFromString("STATIC")
	window, _, err := user32.NewProc("CreateWindowExW").Call(0, uintptr(unsafe.Pointer(class)), 0, 0,
		0, 0, 100, 100, 0, 0, 0, 0)
	if window == 0 {
		t.Fatalf("Create hidden verification window: %v", err)
	}
	defer user32.NewProc("DestroyWindow").Call(window)
	setWindowIcons(window)
	small, _, _ := user32.NewProc("SendMessageW").Call(window, 0x7f, 0, 0) // WM_GETICON
	large, _, _ := user32.NewProc("SendMessageW").Call(window, 0x7f, 1, 0)
	if small == 0 || large == 0 || small == large {
		t.Fatalf("Expected distinct small and large native icons: %x / %x", small, large)
	}
}
