package main

import (
	"embed"
	"io/fs"
	"net/http"
	"path"
	"strings"
)

const address = "127.0.0.1:38948"

//go:embed dist
var assets embed.FS

func utilityHandler(manager *updateManager, token string) http.Handler {
	files, err := fs.Sub(assets, "dist")
	if err != nil {
		panic(err)
	}
	static := http.FileServerFS(files)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.Error(w, "Invalid host", http.StatusBadRequest)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		if manager != nil && strings.HasPrefix(r.URL.Path, updateAPIPath) {
			updateHTTP(manager, token, w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		switch path.Ext(r.URL.Path) {
		case ".js":
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case ".css":
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case ".woff2":
			w.Header().Set("Content-Type", "font/woff2")
		}
		static.ServeHTTP(w, r)
	})
}
