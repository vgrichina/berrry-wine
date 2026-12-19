#!/usr/bin/env bash
# Install both desktop games from verified upstream releases. Requires curl,
# unzip and shasum. No installers or downloaded programs run on the host.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/assets" packages/freedoom/assets

fetch() {
  local url=$1 hash=$2
  curl -fsSL --retry 3 "$url" -o "$tmp/release.zip"
  printf '%s  %s\n' "$hash" "$tmp/release.zip" | shasum -a 256 -c -
}
extract() {
  unzip -p "$tmp/release.zip" "$1" > "$tmp/assets/$2"
  test -s "$tmp/assets/$2"
}

legacy=https://downloads.sourceforge.net/project/doomlegacy/1.48.18/doomlegacy_1.48.18
fetch "$legacy"_windows_32_sdl1.zip e289be6be843a507374f5880e041fc8b52dcffc3ecb3357298935ac924f97024
for name in doomlegacy.exe SDL_mixer.dll; do extract "*/$name" "$name"; done
fetch "$legacy"_common.zip 9a611d6bef7693c4a2c12bd60dff123fa161a23bc2e13877c89161bf63f39313
extract '*/legacy.wad' legacy.wad
extract '*/docs/LICENSE.txt' LICENSE.txt

# The bundled SDL 1.2.15 and the EXE both have startup TLS callbacks.
# Use the last 1.2 release without DLL callbacks for this loader.
fetch https://www.libsdl.org/release/SDL-1.2.14-win32.zip ce77838902891bf2e4378d4a910afef88aaaae4f833a49cfc9bb8dde11ff89a7
extract SDL.dll SDL.dll
extract README-SDL.txt README-SDL.txt

data=https://github.com/freedoom/freedoom/releases/download/v0.13.0
fetch "$data/freedoom-0.13.0.zip" 3f9b264f3e3ce503b4fb7f6bdcb1f419d93c7b546f4df3e874dd878db9688f59
extract '*/freedoom2.wad' freedoom2.wad
extract '*/COPYING.txt' COPYING.txt
extract '*/CREDITS.txt' CREDITS.txt
fetch "$data/freedm-0.13.0.zip" b420f13508ef745d7b38e83d15e55e0fc0b09d9a503c96741cddd9773d43f7c9
extract '*/freedm.wad' freedm.wad
extract '*/COPYING.txt' FREEDM-COPYING.txt
extract '*/CREDITS.txt' FREEDM-CREDITS.txt
cp "$tmp/assets/"* packages/freedoom/assets/
