#!/usr/bin/env bash
set -euo pipefail

source_dir=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$source_dir/../.." && pwd)
output=${1:-"$root/build/macos"}
mkdir -p "$output"
output=$(cd "$output" && pwd)

work=$(mktemp -d "$output/.berrry-wine.XXXXXX")
trap 'rm -rf "$work"' EXIT
app="$work/Berrry Wine.app"
contents="$app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
cp "$source_dir/Info.plist" "$contents/Info.plist"

sdk=$(xcrun --sdk macosx --show-sdk-path)
arch=$(uname -m)
xcrun --sdk macosx swiftc -O -sdk "$sdk" -target "$arch-apple-macosx14.0" \
  -module-cache-path "$work/module-cache" \
  "$source_dir/main.swift" -o "$contents/MacOS/BerrryWine"

sips -s format icns "$root/icons/icon-512.png" \
  --out "$contents/Resources/BerrryWine.icns" >/dev/null
plutil -lint "$contents/Info.plist"
# Ad-hoc signing seals the local bundle on Apple Silicon without a signing identity.
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto -c -k --keepParent "$app" "$work/Berrry-Wine-macos-$arch.zip"

if [[ -e "$output/Berrry Wine.app" ]]; then
  mv "$output/Berrry Wine.app" "$work/previous.app"
fi
mv "$app" "$output/"
mv "$work/Berrry-Wine-macos-$arch.zip" "$output/"
printf '%s\n' "$output/Berrry Wine.app" "$output/Berrry-Wine-macos-$arch.zip"
