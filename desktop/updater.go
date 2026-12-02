package main

import (
	"context"
	"crypto/ed25519"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"sync"
	"time"
)

type updateState struct {
	Channel     string   `json:"channel"`
	Current     string   `json:"current"`
	Latest      *release `json:"latest,omitempty"`
	Status      string   `json:"status"`
	Error       string   `json:"error,omitempty"`
	Received    int64    `json:"received"`
	BytesPerSec int64    `json:"bytesPerSec"`
}

type updateManager struct {
	mu        sync.Mutex
	state     updateState
	ctx       context.Context
	client    *http.Client
	key       ed25519.PublicKey
	envelope  []byte
	staged    string
	cancel    context.CancelFunc
	retry     string
	ask       func() bool
	install   func(string, []byte) error
	restart   func()
	ready     func() error
	openStore func() error
}

func newUpdateManager(ctx context.Context, key ed25519.PublicKey, previousFailure bool) *updateManager {
	m := &updateManager{ctx: ctx, key: key, client: newUpdateClient(), state: updateState{Current: currentVersion(), Status: "idle"}}
	m.state.Channel = distributionChannel
	if isStoreBuild() {
		m.state.Status = "store"
		return m
	}
	if previousFailure {
		m.state.Status, m.state.Error = "failed", "restored"
		m.retry = "check"
	}
	return m
}

func (m *updateManager) snapshot() updateState {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.state
}

func (m *updateManager) fail(err error, retry string) {
	m.state.Status, m.state.Error, m.retry = "failed", "server", retry
	var network *net.OpError
	var dns *net.DNSError
	switch {
	case errors.Is(err, errSignature):
		m.state.Error = "signature"
	case errors.Is(err, errChecksum):
		m.state.Error = "checksum"
	case errors.Is(err, errManifest), errors.Is(err, errRedirect):
		m.state.Error = "manifest"
	case errors.Is(err, context.DeadlineExceeded), errors.As(err, &network), errors.As(err, &dns):
		m.state.Status, m.state.Error = "offline", "offline"
	}
}

func (m *updateManager) check() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.state.Channel == "store" {
		return false
	}
	switch m.state.Status {
	case "checking", "downloading", "verifying", "ready", "installing":
		return false
	}
	if len(m.key) == 0 {
		m.state.Status, m.state.Error, m.retry = "failed", "configuration", "check"
		return true
	}
	m.state.Status, m.state.Error = "checking", ""
	go m.checkRemote()
	return true
}

func (m *updateManager) checkRemote() {
	ctx, cancel := context.WithTimeout(m.ctx, 8*time.Second)
	defer cancel()
	response, err := updateGet(ctx, m.client, manifestURL)
	var wire []byte
	if err == nil {
		wire, err = io.ReadAll(io.LimitReader(response.Body, maxManifest+1))
		response.Body.Close()
	}
	var candidate release
	if err == nil {
		candidate, err = readRelease(wire, m.key)
	}

	m.mu.Lock()
	defer m.mu.Unlock()
	if err != nil {
		m.fail(err, "check")
		return
	}
	m.state.Latest = &candidate
	m.envelope = wire
	m.state.Status = "current"
	if newerVersion(candidate.Version, m.state.Current) {
		m.state.Status = "available"
	}
}

func (m *updateManager) download() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.state.Channel == "store" {
		return false
	}
	if m.state.Status != "available" && !(m.state.Status == "failed" || m.state.Status == "offline") {
		return false
	}
	if m.state.Latest == nil || !newerVersion(m.state.Latest.Version, m.state.Current) {
		return false
	}
	ctx, cancel := context.WithTimeout(m.ctx, 10*time.Minute)
	m.cancel = cancel
	m.state.Status, m.state.Error = "downloading", ""
	m.state.Received, m.state.BytesPerSec = 0, 0
	go m.transfer(ctx, cancel, *m.state.Latest)
	return true
}

type updateProgress struct {
	file     *os.File
	manager  *updateManager
	received int64
	last     int64
	time     time.Time
}

func (p *updateProgress) Write(data []byte) (int, error) {
	n, err := p.file.Write(data)
	p.received += int64(n)
	elapsed := time.Since(p.time)
	if elapsed >= 150*time.Millisecond {
		p.manager.mu.Lock()
		p.manager.state.Received = p.received
		p.manager.state.BytesPerSec = int64(float64(p.received-p.last) / elapsed.Seconds())
		p.manager.mu.Unlock()
		p.last, p.time = p.received, time.Now()
	}
	return n, err
}

func (m *updateManager) transfer(ctx context.Context, cancel context.CancelFunc, candidate release) {
	defer cancel()
	path, err := m.fetchBinary(ctx, candidate)
	m.mu.Lock()
	defer m.mu.Unlock()
	m.cancel = nil
	m.state.BytesPerSec = 0
	if ctx.Err() == context.Canceled {
		if path != "" {
			os.Remove(path)
		}
		m.state.Status, m.state.Received = "available", 0
		return
	}
	if err != nil {
		retry := "download"
		if errors.Is(err, errMissing) {
			retry = "check"
		}
		m.fail(err, retry)
		return
	}
	m.staged = path
	m.state.Status = "ready"
}

func (m *updateManager) fetchBinary(ctx context.Context, candidate release) (string, error) {
	response, err := updateGet(ctx, m.client, candidate.URL)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	if response.ContentLength >= 0 && response.ContentLength != candidate.Size {
		return "", errChecksum
	}
	file, err := os.CreateTemp("", "mambo-utilities-*.download")
	if err != nil {
		return "", err
	}
	path := file.Name()
	keep := false
	defer func() {
		file.Close()
		if !keep {
			os.Remove(path)
		}
	}()
	progress := &updateProgress{file: file, manager: m, time: time.Now()}
	written, err := io.Copy(progress, io.LimitReader(response.Body, candidate.Size+1))
	if err != nil {
		return "", err
	}
	if written != candidate.Size {
		return "", errChecksum
	}
	if err := file.Close(); err != nil {
		return "", err
	}
	m.mu.Lock()
	m.state.Status, m.state.Received, m.state.BytesPerSec = "verifying", written, 0
	m.mu.Unlock()
	if err := verifyFile(path, candidate, m.key); err != nil {
		return "", err
	}
	keep = true
	return path, nil
}

func (m *updateManager) action(action string) bool {
	if m.state.Channel == "store" {
		return action == "store" && m.openStore != nil && m.openStore() == nil
	}
	switch action {
	case "check":
		return m.check()
	case "download":
		return m.download()
	case "retry":
		m.mu.Lock()
		retry := m.retry
		m.mu.Unlock()
		if retry == "download" {
			return m.download()
		}
		return m.check()
	case "cancel":
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.state.Status == "downloading" && m.cancel != nil {
			m.cancel()
			return true
		}
		return false
	case "install":
		m.mu.Lock()
		defer m.mu.Unlock()
		if m.state.Status != "ready" || m.install == nil {
			return false
		}
		m.state.Status = "installing"
		go m.installReady(m.staged, m.envelope, *m.state.Latest)
		return true
	}
	return false
}

func (m *updateManager) installReady(path string, envelope []byte, candidate release) {
	if m.ask != nil && !m.ask() {
		m.mu.Lock()
		m.state.Status = "ready"
		m.mu.Unlock()
		return
	}
	err := verifyFile(path, candidate, m.key)
	if err == nil {
		err = m.install(path, envelope)
	}
	m.mu.Lock()
	if err != nil {
		m.fail(err, "download")
		if m.state.Error == "server" {
			m.state.Error = "install"
		}
	}
	os.Remove(path)
	m.staged = ""
	m.mu.Unlock()
	if err == nil && m.restart != nil {
		m.restart()
	}
}

func (m *updateManager) close() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.cancel != nil {
		m.cancel()
	}
	if m.staged != "" {
		os.Remove(m.staged)
	}
}
