package main

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

const transactionPrefix = ".mambo-utilities-update-"

func inheritHandle(handle windows.Handle, access uint32) (windows.Handle, error) {
	process, err := windows.GetCurrentProcess()
	if err != nil {
		return 0, err
	}
	var inherited windows.Handle
	err = windows.DuplicateHandle(process, handle, process, &inherited, access, true, 0)
	return inherited, err
}

func commandWithHandle(program, action string, handle windows.Handle, extra ...string) *exec.Cmd {
	args := append([]string{action, strconv.FormatUint(uint64(handle), 10)}, extra...)
	command := exec.Command(program, args...)
	command.Dir = filepath.Dir(program)
	command.SysProcAttr = &syscall.SysProcAttr{AdditionalInheritedHandles: []syscall.Handle{syscall.Handle(handle)}}
	return command
}

func stageInstaller(path string, envelope []byte) error {
	if isStoreBuild() {
		return errors.New("Microsoft Store manages updates for this edition")
	}
	target, err := os.Executable()
	if err != nil {
		return err
	}
	target, err = filepath.EvalSymlinks(target)
	if err != nil {
		return err
	}
	dir, err := os.MkdirTemp(filepath.Dir(target), transactionPrefix)
	if err != nil {
		return err
	}
	started := false
	defer func() {
		if !started {
			os.RemoveAll(dir)
		}
	}()
	helper := filepath.Join(dir, "installer.exe")
	if err := copyFile(target, helper); err != nil {
		return err
	}
	candidate := filepath.Join(dir, "candidate.exe")
	if err := copyFile(path, candidate); err != nil {
		return err
	}
	if err := markInternetFile(candidate); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(dir, "manifest.json"), envelope, 0o600); err != nil {
		return err
	}
	process, err := windows.GetCurrentProcess()
	if err != nil {
		return err
	}
	handle, err := inheritHandle(process, windows.SYNCHRONIZE)
	if err != nil {
		return err
	}
	defer windows.CloseHandle(handle)
	command := commandWithHandle(helper, "--apply-update", handle, filepath.Base(target))
	if err := command.Start(); err != nil {
		return err
	}
	started = true
	_ = command.Process.Release()
	return nil
}

func readHandle(value string) (windows.Handle, error) {
	handle, err := strconv.ParseUint(value, 10, strconv.IntSize)
	if err != nil || handle == 0 {
		return 0, errors.New("invalid update handle")
	}
	return windows.Handle(handle), nil
}

func applyWindowsUpdate(parentValue, targetName string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	dir := filepath.Dir(exe)
	suffix, valid := strings.CutPrefix(filepath.Base(dir), transactionPrefix)
	if _, err := strconv.ParseUint(suffix, 10, 64); err != nil || !valid ||
		filepath.Base(exe) != "installer.exe" || filepath.Base(targetName) != targetName ||
		!strings.EqualFold(filepath.Ext(targetName), ".exe") {
		return errors.New("invalid update directory")
	}
	handle, err := readHandle(parentValue)
	if err != nil {
		return err
	}
	wait, err := windows.WaitForSingleObject(handle, 30_000)
	windows.CloseHandle(handle)
	if err != nil || wait != windows.WAIT_OBJECT_0 {
		return errors.New("Ứng dụng chưa thoát. / Close the app before updating.")
	}

	target := filepath.Join(filepath.Dir(dir), targetName)
	candidate := filepath.Join(dir, "candidate.exe")
	backup := filepath.Join(dir, "previous.exe")
	err = installVerified(target, candidate, backup, filepath.Join(dir, "manifest.json"), currentVersion(), publicKey(), func() error {
		return launchConfirmed(target)
	})
	if err == nil {
		return nil
	}
	var restore *restoreError
	if errors.As(err, &restore) {
		return restore
	}
	// Verification may have failed before replacing the original, or the
	// replacement was rolled back. In either case the old executable is back.
	process, err := shellOpen(target, "--update-restored")
	if err != nil {
		return err
	}
	return windows.CloseHandle(process)
}

const eventModifyState = 0x0002

func readyEventName(nonce string) (*uint16, error) {
	decoded, err := hex.DecodeString(nonce)
	if err != nil || len(decoded) != 32 {
		return nil, errors.New("invalid update readiness token")
	}
	return windows.UTF16PtrFromString(`Local\MamboOJ-Utilities-Update-` + nonce)
}

type shellExecuteInfo struct {
	size, mask                        uint32
	window                            uintptr
	verb, file, parameters, directory *uint16
	show                              int32
	instance, idList                  uintptr
	class                             *uint16
	classKey                          uintptr
	hotKey                            uint32
	icon                              uintptr
	process                           windows.Handle
}

func shellOpen(executable, parameters string) (windows.Handle, error) {
	ole := windows.NewLazySystemDLL("ole32.dll")
	const apartmentThreadedNoDDE = 0x6
	result, _, _ := ole.NewProc("CoInitializeEx").Call(0, apartmentThreadedNoDDE)
	if int32(result) >= 0 {
		defer ole.NewProc("CoUninitialize").Call()
	}
	file, err := windows.UTF16PtrFromString(executable)
	if err != nil {
		return 0, err
	}
	args, err := windows.UTF16PtrFromString(parameters)
	if err != nil {
		return 0, err
	}
	dir, err := windows.UTF16PtrFromString(filepath.Dir(executable))
	if err != nil {
		return 0, err
	}
	// Use the normal Windows shell for executable launch, including Windows
	// reputation and attachment checks on the downloaded executable.
	const keepProcessHandle, synchronous = 0x40, 0x100
	info := shellExecuteInfo{
		size: uint32(unsafe.Sizeof(shellExecuteInfo{})), mask: keepProcessHandle | synchronous,
		file: file, parameters: args, directory: dir, show: 1,
	}
	ok, _, callErr := windows.NewLazySystemDLL("shell32.dll").NewProc("ShellExecuteExW").Call(uintptr(unsafe.Pointer(&info)))
	if ok == 0 {
		return 0, callErr
	}
	if info.process == 0 {
		return 0, errors.New("Windows did not start the updated executable")
	}
	return info.process, nil
}

func launchConfirmed(target string) error {
	var random [32]byte
	rand.Read(random[:])
	nonce := hex.EncodeToString(random[:])
	name, err := readyEventName(nonce)
	if err != nil {
		return err
	}
	event, err := windows.CreateEvent(nil, 1, 0, name)
	if err != nil {
		return err
	}
	defer windows.CloseHandle(event)
	process, err := shellOpen(target, "--update-health "+nonce)
	if err != nil {
		return err
	}
	defer windows.CloseHandle(process)

	deadline := time.Now().Add(45 * time.Second)
	for time.Now().Before(deadline) {
		result, err := windows.WaitForSingleObject(event, 150)
		if result == windows.WAIT_OBJECT_0 && err == nil {
			return nil
		}
		stopped, _ := windows.WaitForSingleObject(process, 0)
		if stopped == windows.WAIT_OBJECT_0 {
			return errors.New("updated app exited before becoming ready")
		}
		if err != nil {
			break
		}
	}
	if err := windows.TerminateProcess(process, 1); err == nil {
		windows.WaitForSingleObject(process, 5_000)
	}
	return errors.New("updated app did not confirm startup")
}

func markInternetFile(path string) error {
	// Retain the download's Internet origin on volumes that support it.
	err := os.WriteFile(path+":Zone.Identifier", []byte("[ZoneTransfer]\r\nZoneId=3\r\nHostUrl="+manifestURL+"\r\n"), 0o600)
	if errors.Is(err, windows.ERROR_INVALID_NAME) || errors.Is(err, windows.ERROR_NOT_SUPPORTED) ||
		errors.Is(err, windows.ERROR_INVALID_FUNCTION) {
		return nil
	}
	return err
}
