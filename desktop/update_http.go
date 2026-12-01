package main

import (
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"strings"
)

const updateAPIPath = "/api/update/"

func updateHTTP(manager *updateManager, token string, w http.ResponseWriter, r *http.Request) {
	proof, _ := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if token == "" || subtle.ConstantTimeCompare([]byte(proof), []byte(token)) != 1 {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	action := strings.TrimPrefix(r.URL.Path, updateAPIPath)
	if r.Method == http.MethodGet && action == "status" {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(manager.snapshot())
		return
	}
	if r.Method != http.MethodPost || r.Header.Get("Origin") != "http://"+address {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	if action == "ready" {
		if manager.ready != nil && manager.ready() != nil {
			http.Error(w, "Could not signal readiness", http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if !manager.action(action) {
		http.Error(w, "Action unavailable", http.StatusConflict)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
