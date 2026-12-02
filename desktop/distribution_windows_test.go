package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestWindowsDistributionPathsAndUpdateCommands(t *testing.T) {
	channel, args := distributionChannel, os.Args
	defer func() { distributionChannel, os.Args = channel, args }()

	distributionChannel = "portable"
	root, err := os.UserConfigDir()
	if err != nil {
		t.Fatal(err)
	}
	path, err := webViewDataPath()
	if err != nil || path != filepath.Join(root, "MamboOJ", "Utilities", "WebView2") {
		t.Fatalf("portable profile changed: %s %v", path, err)
	}
	distributionChannel = "store"
	// The test executable is not installed in a package; never fall back to a relative profile.
	if path, err := webViewDataPath(); err == nil || path != "" {
		t.Fatalf("unpackaged Store build accepted a data path: %s %v", path, err)
	}
	if err := stageInstaller("", nil); err == nil {
		t.Fatal("Store build allowed EXE replacement")
	}
	for _, command := range []string{"--apply-update", "--update-health", "--update-restored"} {
		os.Args = []string{"store-test.exe", command}
		if err := entry(); err == nil {
			t.Fatalf("Store build accepted %s", command)
		}
	}
}
