package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type updateTransport func(*http.Request) (*http.Response, error)

func (f updateTransport) RoundTrip(req *http.Request) (*http.Response, error) { return f(req) }

func testRelease(t *testing.T, secret ed25519.PrivateKey, version string, binary []byte, edit func(*release)) []byte {
	t.Helper()
	sum := sha256.Sum256(binary)
	r := release{
		Version: version, URL: updateOrigin + "/updates/" + version + "/" + updateExe,
		Size: int64(len(binary)), SHA256: hex.EncodeToString(sum[:]), Date: time.Now(),
		Signature: base64.StdEncoding.EncodeToString(ed25519.Sign(secret, signedBytes(binaryDomain, sum[:]))),
		Changelog: changeLog{Vi: []string{"Thử nghiệm"}, En: []string{"Test"}},
	}
	if edit != nil {
		edit(&r)
	}
	payload, err := json.Marshal(r)
	if err != nil {
		t.Fatal(err)
	}
	wire, err := json.Marshal(map[string]string{
		"payload":   base64.StdEncoding.EncodeToString(payload),
		"signature": base64.StdEncoding.EncodeToString(ed25519.Sign(secret, signedBytes(manifestDomain, payload))),
	})
	if err != nil {
		t.Fatal(err)
	}
	return wire
}

func signTestKey(t *testing.T) (ed25519.PublicKey, ed25519.PrivateKey) {
	t.Helper()
	key, secret, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	return key, secret
}

func response(data []byte) *http.Response {
	return &http.Response{StatusCode: http.StatusOK, ContentLength: int64(len(data)), Body: io.NopCloser(bytes.NewReader(data))}
}

func awaitState(t *testing.T, m *updateManager, expected string) updateState {
	t.Helper()
	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		state := m.snapshot()
		if state.Status == expected {
			return state
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("state is %+v, want %s", m.snapshot(), expected)
	return updateState{}
}

func TestSignedReleaseVerification(t *testing.T) {
	key, secret := signTestKey(t)
	binary := []byte("trusted binary")
	wire := testRelease(t, secret, "8.2.10", binary, nil)
	r, err := readRelease(wire, key)
	if err != nil || r.Version != "8.2.10" {
		t.Fatalf("read manifest: %v %+v", err, r)
	}
	if err := verifyBinary(bytes.NewReader(binary), r, key); err != nil {
		t.Fatal(err)
	}
	if err := verifyBinary(strings.NewReader("untrusted copy"), r, key); !errors.Is(err, errChecksum) {
		t.Fatalf("expected checksum failure, got %v", err)
	}
	other, _ := signTestKey(t)
	if _, err := readRelease(wire, other); !errors.Is(err, errSignature) {
		t.Fatalf("expected manifest signature failure, got %v", err)
	}
	badBinary := testRelease(t, secret, "8.2.10", binary, func(r *release) { r.Signature = "invalid" })
	if _, err := readRelease(badBinary, key); !errors.Is(err, errSignature) {
		t.Fatalf("expected binary signature failure, got %v", err)
	}
	foreign := testRelease(t, secret, "8.2.10", binary, func(r *release) { r.URL = "https://other.example/update.exe" })
	if _, err := readRelease(foreign, key); !errors.Is(err, errManifest) {
		t.Fatalf("expected origin refusal, got %v", err)
	}
	if !newerVersion("1.10.0", "1.9.9") || newerVersion("1.9.9", "1.10.0") ||
		newerVersion("1.10.0", "1.10.0") || newerVersion("01.10.0", "1.0.0") {
		t.Fatal("incorrect version ordering")
	}
}

func TestUpdaterRefusesRedirectsAndNonOfficialURLs(t *testing.T) {
	client := newUpdateClient()
	calls := 0
	client.Transport = updateTransport(func(req *http.Request) (*http.Response, error) {
		calls++
		if req.URL.String() != manifestURL {
			t.Fatalf("contacted unexpected URL: %s", req.URL)
		}
		reply := response(nil)
		reply.StatusCode = http.StatusFound
		reply.Header = http.Header{"Location": {"https://untrusted.example/updates/latest.json"}}
		return reply, nil
	})
	if _, err := updateGet(context.Background(), client, "http://mambooj.io.vn/updates/latest.json"); !errors.Is(err, errManifest) {
		t.Fatalf("expected HTTPS rejection, got %v", err)
	}
	if _, err := updateGet(context.Background(), client, manifestURL); !errors.Is(err, errRedirect) {
		t.Fatalf("expected redirect rejection, got %v", err)
	}
	if calls != 1 {
		t.Fatalf("network calls = %d, want 1", calls)
	}
}

func TestUpdateDownloadAndConfirmation(t *testing.T) {
	key, secret := signTestKey(t)
	binary := []byte("verified executable")
	wire := testRelease(t, secret, "99.0.0", binary, nil)
	manager := newUpdateManager(context.Background(), key, false)
	defer manager.close()
	manager.client.Transport = updateTransport(func(req *http.Request) (*http.Response, error) {
		if req.URL.String() == manifestURL {
			return response(wire), nil
		}
		if req.URL.String() != updateOrigin+"/updates/99.0.0/"+updateExe {
			return nil, fmt.Errorf("unexpected request %s", req.URL)
		}
		return response(binary), nil
	})
	permission := false
	manager.ask = func() bool { return permission }
	installed := make(chan error, 1)
	manager.install = func(path string, manifest []byte) error {
		found, err := os.ReadFile(path)
		if err == nil && (!bytes.Equal(found, binary) || !bytes.Equal(manifest, wire)) {
			err = errors.New("installer received unverified files")
		}
		installed <- err
		return err
	}

	if !manager.check() {
		t.Fatal("check was refused")
	}
	awaitState(t, manager, "available")
	if !manager.download() {
		t.Fatal("download was refused")
	}
	if ready := awaitState(t, manager, "ready"); ready.Received != int64(len(binary)) {
		t.Fatalf("download progress: %+v", ready)
	}
	manager.action("install")
	awaitState(t, manager, "ready")
	select {
	case <-installed:
		t.Fatal("installed after confirmation was denied")
	default:
	}
	permission = true
	manager.action("install")
	select {
	case err := <-installed:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(4 * time.Second):
		t.Fatal("confirmed installation was not started")
	}
}

func TestUpdateOfflineCancelAndCorruptDownload(t *testing.T) {
	key, secret := signTestKey(t)
	binary := []byte("verified executable")
	manager := newUpdateManager(context.Background(), key, false)
	defer manager.close()
	manager.client.Transport = updateTransport(func(*http.Request) (*http.Response, error) {
		return nil, &net.OpError{Op: "dial", Err: errors.New("network unavailable")}
	})
	manager.check()
	awaitState(t, manager, "offline")
	wire := testRelease(t, secret, "99.0.0", binary, nil)
	started := make(chan struct{})
	manager.client.Transport = updateTransport(func(req *http.Request) (*http.Response, error) {
		if req.URL.String() == manifestURL {
			return response(wire), nil
		}
		close(started)
		<-req.Context().Done()
		return nil, req.Context().Err()
	})
	manager.action("retry")
	awaitState(t, manager, "available")
	manager.download()
	select {
	case <-started:
	case <-time.After(4 * time.Second):
		t.Fatal("download did not start")
	}
	manager.action("cancel")
	awaitState(t, manager, "available")

	manager.client.Transport = updateTransport(func(*http.Request) (*http.Response, error) {
		return response(bytes.Repeat([]byte{0}, len(binary))), nil
	})
	manager.download()
	if failed := awaitState(t, manager, "failed"); failed.Error != "checksum" {
		t.Fatalf("expected checksum failure, got %+v", failed)
	}
	if manager.action("install") {
		t.Fatal("allowed installation of corrupt file")
	}
}

func TestVerifiedInstallAndRollback(t *testing.T) {
	key, secret := signTestKey(t)
	for _, scenario := range []struct {
		name, installed, want string
		fail                  bool
	}{
		{"success", "1.0.0", "new executable", false},
		{"rollback", "1.0.0", "old executable", true},
		{"downgrade", "3.0.0", "old executable", true},
	} {
		t.Run(scenario.name, func(t *testing.T) {
			dir := t.TempDir()
			target, staged, backup, manifest := filepath.Join(dir, "app.exe"), filepath.Join(dir, "candidate.exe"),
				filepath.Join(dir, "previous.exe"), filepath.Join(dir, "manifest.json")
			files := map[string][]byte{
				target: []byte("old executable"), staged: []byte("new executable"),
				manifest: testRelease(t, secret, "2.0.0", []byte("new executable"), nil),
			}
			for path, content := range files {
				if err := os.WriteFile(path, content, 0o600); err != nil {
					t.Fatal(err)
				}
			}
			launched := false
			err := installVerified(target, staged, backup, manifest, scenario.installed, key, func() error {
				launched = true
				if scenario.fail {
					return errors.New("no readiness signal")
				}
				return nil
			})
			if (err != nil) != scenario.fail {
				t.Fatalf("unexpected install result: %v", err)
			}
			if launched == (scenario.name == "downgrade") {
				t.Fatalf("unexpected startup: %v", launched)
			}
			content, err := os.ReadFile(target)
			if err != nil || string(content) != scenario.want {
				t.Fatalf("installed executable = %q, error %v", content, err)
			}
			if !scenario.fail {
				content, err := os.ReadFile(backup)
				if err != nil || string(content) != "old executable" {
					t.Fatalf("backup = %q, error %v", content, err)
				}
			}
		})
	}
}

func TestUpdaterLoopbackAuthorization(t *testing.T) {
	manager := newUpdateManager(context.Background(), nil, false)
	handler := utilityHandler(manager, "test-session")
	for _, check := range []struct {
		method, action, token, origin string
		status                        int
	}{
		{"GET", "status", "", "", 403},
		{"GET", "status", "test-session", "", 200},
		{"POST", "check", "test-session", "https://elsewhere.example", 403},
		{"POST", "check", "test-session", "", 403},
		{"POST", "check", "test-session", "http://" + address, 204},
		{"POST", "install", "test-session", "http://" + address, 409},
	} {
		r := httptest.NewRequest(check.method, "http://"+address+updateAPIPath+check.action, nil)
		r.Header.Set("Origin", check.origin)
		r.Header.Set("Authorization", "Bearer "+check.token)
		result := httptest.NewRecorder()
		handler.ServeHTTP(result, r)
		if result.Code != check.status {
			t.Errorf("%s %s = %d, want %d", check.method, check.action, result.Code, check.status)
		}
	}
}
