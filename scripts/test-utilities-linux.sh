#!/usr/bin/env bash
set -euo pipefail

executable="$(realpath "$1")"
sample="$(mktemp -d)"
app_pid=
cleanup() {
  if [[ -n "$app_pid" ]]; then
    kill "$app_pid" 2>/dev/null || true
    wait "$app_pid" 2>/dev/null || true
  fi
  rm -rf "$sample"
}
trap cleanup EXIT
trap 'cat "$sample/app.log" >&2 || true' ERR

export XDG_DATA_HOME="$sample/data"
export XDG_CACHE_HOME="$sample/cache"
export XDG_CONFIG_HOME="$sample/config"
mkdir -p "$XDG_CONFIG_HOME" "$sample/downloads"
printf 'XDG_DOWNLOAD_DIR="%s"\n' "$sample/downloads" > "$XDG_CONFIG_HOME/user-dirs.dirs"
export LC_ALL=C.UTF-8

version="$(node -p "require('./desktop/release.json').version")"
[[ "$("$executable" --version)" == "MamboOJ Utilities $version" ]]

"$executable" > "$sample/app.log" 2>&1 &
app_pid=$!
window="$(timeout 30s xdotool search --sync --onlyvisible --name '^MamboOJ Utilities$' | head -n 1)"
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:38948/ -o "$sample/index.html"
grep -q 'MamboOJ' "$sample/index.html"
[[ "$(curl -sS -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:38948/api/update/install)" == 405 ]]

# Exercise WebKitGTK itself by drawing in Whiteboard and saving via GTK.
xdotool windowfocus --sync "$window"
sleep 3
xdotool mousemove --window "$window" 210 26 click 1
sleep 2
xdotool mousemove --window "$window" 450 400 mousedown 1
xdotool mousemove --window "$window" 530 465 sleep 0.3 mouseup 1 key --clearmodifiers ctrl+s
chooser="$(timeout 15s xdotool search --sync --onlyvisible --name '^Save file$' | head -n 1)"
xdotool windowfocus --sync "$chooser" key --clearmodifiers Return
for attempt in {1..10}; do
  [[ -s "$sample/downloads/whiteboard.mambo-board" ]] && break
  sleep 1
done
node --input-type=module - "$sample/downloads/whiteboard.mambo-board" <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const board = JSON.parse(readFileSync(process.argv[2], 'utf8'))
assert.equal(board.format, 'mambo-whiteboard')
assert.ok(board.items.some(item => item.kind === 'ink' && item.points.length >= 2))
JS
echo "Linux x64 $version opened on WebKitGTK and saved a Whiteboard drawing"
