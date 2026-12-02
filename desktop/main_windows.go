package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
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
	if err := entry(); err != nil {
		title, _ := windows.UTF16PtrFromString("MamboOJ Tiện ích")
		message, _ := windows.UTF16PtrFromString(err.Error())
		windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW").Call(
			0, uintptr(unsafe.Pointer(message)), uintptr(unsafe.Pointer(title)), 0x10,
		)
	}
}

func entry() error {
	if isStoreBuild() && len(os.Args) > 1 {
		switch os.Args[1] {
		case "--apply-update", "--update-health", "--update-restored":
			return errors.New("Bản Microsoft Store được cập nhật qua Store. / Update this edition through Microsoft Store.")
		}
	}
	if len(os.Args) == 4 && os.Args[1] == "--apply-update" {
		return applyWindowsUpdate(os.Args[2], os.Args[3])
	}
	if len(os.Args) == 3 && os.Args[1] == "--update-health" {
		name, err := readyEventName(os.Args[2])
		if err != nil {
			return err
		}
		handle, err := windows.OpenEvent(eventModifyState, false, name)
		if err != nil {
			return err
		}
		defer windows.CloseHandle(handle)
		return run(false, func() error { return windows.SetEvent(handle) })
	}
	return run(len(os.Args) == 2 && os.Args[1] == "--update-restored", nil)
}

func run(restored bool, ready func() error) error {
	if version, err := webviewloader.GetInstalledVersion(); err != nil || version == "" {
		return errors.New("Ứng dụng cần Microsoft Edge WebView2 Runtime. Hãy cài hoặc cập nhật WebView2 Runtime rồi mở lại.")
	}
	profile, err := webViewDataPath()
	if err != nil {
		return fmt.Errorf("Không mở được thư mục ứng dụng: %w", err)
	}
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		return errors.New("Không mở được cổng ứng dụng. Nếu MamboOJ Tiện ích đang chạy, hãy dùng cửa sổ đã mở.")
	}
	defer listener.Close()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	manager := newUpdateManager(ctx, publicKey(), restored)
	defer manager.close()
	manager.ready = ready
	var session [32]byte
	rand.Read(session[:])
	token := hex.EncodeToString(session[:])
	server := &http.Server{Handler: utilityHandler(manager, token), ReadHeaderTimeout: 5 * time.Second}
	defer server.Close()

	window := webview.NewWithOptions(webview.WebViewOptions{
		DataPath:  profile,
		AutoFocus: true,
		WindowOptions: webview.WindowOptions{
			Title: "MamboOJ Tiện ích", Width: 1320, Height: 850, Center: true, IconId: 1,
		},
	})
	if window == nil {
		return errors.New("Không mở được cửa sổ ứng dụng. Hãy kiểm tra Microsoft Edge WebView2 Runtime.")
	}
	defer window.Destroy()
	setWindowIcons(uintptr(window.Window()))
	manager.openStore = func() error {
		result := make(chan error, 1)
		window.Dispatch(func() { result <- openStorePage() })
		return <-result
	}
	if !isStoreBuild() {
		manager.ask = func() bool {
			result := make(chan bool, 1)
			window.Dispatch(func() {
				title, _ := windows.UTF16PtrFromString("MamboOJ Software Update")
				prompt, _ := windows.UTF16PtrFromString("Cài đặt bản cập nhật và khởi động lại?\nInstall the update and restart?")
				const yesNoQuestionDefaultNo = 0x124
				button, _, _ := windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW").Call(
					uintptr(window.Window()), uintptr(unsafe.Pointer(prompt)), uintptr(unsafe.Pointer(title)), yesNoQuestionDefaultNo,
				)
				result <- button == 6
			})
			return <-result
		}
		manager.install = stageInstaller
		manager.restart = func() { window.Dispatch(window.Terminate) }
	}
	window.Init(fmt.Sprintf(`if (window === window.top && location.origin === %q) {
		Object.defineProperty(window, 'mamboUpdateSession', {value: %q});
		Object.defineProperty(window, 'mamboDistribution', {value: %q});
	}`, "http://"+address, token, distributionChannel))
	go server.Serve(listener)
	window.Navigate("http://" + address + "/")
	if !restored && !isStoreBuild() {
		manager.check()
	}
	window.Run()
	return nil
}
