package main

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"
)

func TestEmbeddedUtilities(t *testing.T) {
	handler := utilityHandler(nil, "")
	index := httptest.NewRecorder()
	handler.ServeHTTP(index, httptest.NewRequest(http.MethodGet, "http://"+address+"/", nil))
	if index.Code != http.StatusOK || !strings.Contains(index.Body.String(), "MamboOJ") {
		t.Fatalf("utility index not served: %d", index.Code)
	}
	script := regexp.MustCompile(`src="(/assets/[^"]+\.js)"`).FindStringSubmatch(index.Body.String())
	if len(script) == 0 {
		t.Fatal("entry script not referenced")
	}
	entry := httptest.NewRecorder()
	handler.ServeHTTP(entry, httptest.NewRequest(http.MethodGet, "http://"+address+script[1], nil))
	if entry.Code != http.StatusOK || !strings.HasPrefix(entry.Header().Get("Content-Type"), "text/javascript") {
		t.Fatalf("embedded script not served as JavaScript: %d %s", entry.Code, entry.Header().Get("Content-Type"))
	}
	if policy := entry.Header().Get("Content-Security-Policy"); !strings.Contains(policy, "connect-src 'self'") {
		t.Fatalf("expected offline content policy, got %q", policy)
	}
	requests := []struct {
		method, target string
		status         int
	}{
		{http.MethodGet, "http://outside.example/", http.StatusBadRequest},
		{http.MethodPost, "http://" + address + "/", http.StatusMethodNotAllowed},
	}
	for _, request := range requests {
		result := httptest.NewRecorder()
		handler.ServeHTTP(result, httptest.NewRequest(request.method, request.target, nil))
		if result.Code != request.status {
			t.Errorf("%s %s returned %d, want %d", request.method, request.target, result.Code, request.status)
		}
	}
}
