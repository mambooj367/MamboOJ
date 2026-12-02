package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestStoreUsesStoreUpdatesOnly(t *testing.T) {
	previous := distributionChannel
	distributionChannel = "store"
	defer func() { distributionChannel = previous }()

	manager := newUpdateManager(context.Background(), nil, true)
	defer manager.close()
	manager.client.Transport = updateTransport(func(req *http.Request) (*http.Response, error) {
		t.Errorf("Store edition contacted portable update server: %s", req.URL)
		return response(nil), nil
	})
	manager.state.Latest = &release{Version: "99.0.0"}
	if manager.check() || manager.download() {
		t.Fatal("Store edition started the portable updater")
	}
	for _, action := range []string{"check", "download", "install", "retry", "cancel"} {
		if manager.action(action) {
			t.Fatalf("Store edition accepted %s", action)
		}
	}
	state := manager.snapshot()
	if state.Channel != "store" || state.Status != "store" || state.Error != "" {
		t.Fatalf("incorrect Store status: %+v", state)
	}

	opened := 0
	manager.openStore = func() error { opened++; return nil }
	handler := utilityHandler(manager, "test-session")
	request := httptest.NewRequest(http.MethodPost, "http://"+address+updateAPIPath+"store", nil)
	request.Header.Set("Origin", "http://"+address)
	writer := httptest.NewRecorder()
	handler.ServeHTTP(writer, request)
	if writer.Code != http.StatusForbidden || opened != 0 {
		t.Fatal("Store launch bypassed session authorization")
	}
	request.Header.Set("Authorization", "Bearer test-session")
	writer = httptest.NewRecorder()
	handler.ServeHTTP(writer, request)
	if writer.Code != http.StatusNoContent || opened != 1 {
		t.Fatalf("Store launch failed: %d, opened %d", writer.Code, opened)
	}
}
