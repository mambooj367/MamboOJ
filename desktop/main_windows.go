package main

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

	webview "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

func enableHighDPI() {
	// Set this before creating the host window or starting WebView2. Otherwise
	// Windows can stretch the whole window bitmap on a scaled display.
	setContext := windows.NewLazySystemDLL("user32.dll").NewProc("SetProcessDpiAwarenessContext")
	if setContext.Find() == nil {
		const perMonitorV2 = ^uintptr(3) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4).
		if ok, _, _ := setContext.Call(perMonitorV2); ok != 0 {
			return
		}
	}

	setAwareness := windows.NewLazySystemDLL("shcore.dll").NewProc("SetProcessDpiAwareness")
	if setAwareness.Find() == nil {
		const perMonitor = 2 // PROCESS_PER_MONITOR_DPI_AWARE.
		_, _, _ = setAwareness.Call(perMonitor)
	}
}

func main() {
	runtime.LockOSThread()
	enableHighDPI()
	if err := run(); err != nil {
		title, _ := windows.UTF16PtrFromString("MamboOJ Tiện ích")
		message, _ := windows.UTF16PtrFromString(err.Error())
		windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW").Call(
			0, uintptr(unsafe.Pointer(message)), uintptr(unsafe.Pointer(title)), 0x10,
		)
	}
}

func run() error {
	if version, err := webviewloader.GetInstalledVersion(); err != nil || version == "" {
		return errors.New("Ứng dụng cần Microsoft Edge WebView2 Runtime. Hãy cài hoặc cập nhật WebView2 Runtime rồi mở lại.")
	}
	profile, err := os.UserConfigDir()
	if err != nil {
		return fmt.Errorf("Không mở được thư mục ứng dụng: %w", err)
	}
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		return errors.New("Không mở được cổng ứng dụng. Nếu MamboOJ Tiện ích đang chạy, hãy dùng cửa sổ đã mở.")
	}
	defer listener.Close()

	server := &http.Server{Handler: utilityHandler(), ReadHeaderTimeout: 5 * time.Second}
	defer server.Close()
	go server.Serve(listener)

	window := webview.NewWithOptions(webview.WebViewOptions{
		DataPath:  filepath.Join(profile, "MamboOJ", "Utilities", "WebView2"),
		AutoFocus: true,
		WindowOptions: webview.WindowOptions{
			Title: "MamboOJ Tiện ích", Width: 1320, Height: 850, Center: true,
		},
	})
	if window == nil {
		return errors.New("Không mở được cửa sổ ứng dụng. Hãy kiểm tra Microsoft Edge WebView2 Runtime.")
	}
	defer window.Destroy()
	window.Navigate("http://" + address + "/")
	window.Run()
	return nil
}
