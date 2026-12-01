package main

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	updateOrigin   = "https://mambooj.io.vn"
	manifestURL    = updateOrigin + "/updates/latest.json"
	updateExe      = "MamboOJ-Utilities-win-x64.exe"
	maxManifest    = 64 << 10
	maxUpdate      = 25 << 20
	manifestDomain = "MamboOJ Utilities manifest v1\x00"
	binaryDomain   = "MamboOJ Utilities EXE SHA-256 v1\x00"
)

var (
	updatePublicKey string // The release build injects a Base64-encoded trusted Ed25519 public key.
	//go:embed release.json
	releaseMetadata []byte
	versionPattern  = regexp.MustCompile(`^(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})$`)
	errSignature    = errors.New("invalid update signature")
	errChecksum     = errors.New("invalid update checksum")
	errManifest     = errors.New("invalid update manifest")
	errMissing      = errors.New("update file not found")
	errRedirect     = errors.New("update redirect refused")
)

type changeLog struct {
	Vi []string `json:"vi"`
	En []string `json:"en"`
}

type release struct {
	Version   string    `json:"version"`
	URL       string    `json:"url"`
	SHA256    string    `json:"sha256"`
	Signature string    `json:"binarySignature"`
	Size      int64     `json:"size"`
	Date      time.Time `json:"releasedAt"`
	Changelog changeLog `json:"changelog"`
}

func currentVersion() string {
	var data struct {
		Version string `json:"version"`
	}
	if json.Unmarshal(releaseMetadata, &data) != nil || !versionPattern.MatchString(data.Version) {
		panic("invalid bundled release version")
	}
	return data.Version
}

func publicKey() ed25519.PublicKey {
	key, err := base64.StdEncoding.DecodeString(updatePublicKey)
	if err != nil || len(key) != ed25519.PublicKeySize {
		return nil
	}
	return ed25519.PublicKey(key)
}

func newerVersion(candidate, current string) bool {
	if !versionPattern.MatchString(candidate) || !versionPattern.MatchString(current) {
		return false
	}
	right := strings.Split(current, ".")
	for index, left := range strings.Split(candidate, ".") {
		a, _ := strconv.Atoi(left)
		b, _ := strconv.Atoi(right[index])
		if a != b {
			return a > b
		}
	}
	return false
}

func signedBytes(domain string, payload []byte) []byte {
	return append([]byte(domain), payload...)
}

func verifySigned(key ed25519.PublicKey, domain string, payload []byte, signature string) bool {
	bytes, err := base64.StdEncoding.DecodeString(signature)
	return err == nil && len(key) == ed25519.PublicKeySize && ed25519.Verify(key, signedBytes(domain, payload), bytes)
}

func readRelease(envelope []byte, key ed25519.PublicKey) (release, error) {
	var wrapper struct {
		Payload   []byte `json:"payload"`
		Signature string `json:"signature"`
	}
	var result release
	if len(envelope) > maxManifest || json.Unmarshal(envelope, &wrapper) != nil || len(wrapper.Payload) == 0 {
		return result, errManifest
	}
	if !verifySigned(key, manifestDomain, wrapper.Payload, wrapper.Signature) {
		return result, errSignature
	}

	decoder := json.NewDecoder(bytes.NewReader(wrapper.Payload))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&result) != nil || decoder.Decode(new(any)) != io.EOF ||
		!versionPattern.MatchString(result.Version) || result.URL != updateOrigin+"/updates/"+result.Version+"/"+updateExe ||
		result.Date.IsZero() || result.Size <= 0 || result.Size > maxUpdate {
		return release{}, errManifest
	}
	digest, err := hex.DecodeString(result.SHA256)
	if err != nil || len(digest) != sha256.Size {
		return release{}, errManifest
	}
	if !verifySigned(key, binaryDomain, digest, result.Signature) {
		return release{}, errSignature
	}
	return result, nil
}

func verifyBinary(r io.Reader, candidate release, key ed25519.PublicKey) error {
	hash := sha256.New()
	size, err := io.Copy(hash, io.LimitReader(r, candidate.Size+1))
	if err != nil {
		return err
	}
	digest := hash.Sum(nil)
	if size != candidate.Size || !strings.EqualFold(hex.EncodeToString(digest), candidate.SHA256) {
		return errChecksum
	}
	if !verifySigned(key, binaryDomain, digest, candidate.Signature) {
		return errSignature
	}
	return nil
}

func verifyFile(path string, candidate release, key ed25519.PublicKey) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Size() != candidate.Size {
		return errChecksum
	}
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	return verifyBinary(file, candidate, key)
}

func newUpdateClient() *http.Client {
	return &http.Client{
		// Requests also have separate deadlines for manifest and binary transfers.
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return errRedirect },
	}
}

func updateGet(ctx context.Context, client *http.Client, source string) (*http.Response, error) {
	target, err := url.Parse(source)
	if err != nil || target.Scheme != "https" || target.Host != "mambooj.io.vn" ||
		target.User != nil || target.Fragment != "" || target.RawQuery != "" {
		return nil, errManifest
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target.String(), nil)
	if err != nil {
		return nil, err
	}
	request.Header.Set("User-Agent", "MamboOJ Utilities Updater")
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	if response.StatusCode != http.StatusOK {
		response.Body.Close()
		if response.StatusCode == http.StatusNotFound {
			return nil, errMissing
		}
		return nil, fmt.Errorf("update server status %d", response.StatusCode)
	}
	if source != manifestURL && strings.HasPrefix(response.Header.Get("Content-Type"), "text/html") {
		response.Body.Close()
		return nil, errMissing
	}
	return response, nil
}
