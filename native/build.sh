#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --locked
app=target/MyDay.app
icons=target/MyDay.iconset
mkdir -p "$icons" "$app/Contents/MacOS" "$app/Contents/Resources"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" ../web/public/icon.png --out "$icons/icon_${size}x${size}.png" >/dev/null
  sips -z "$((size*2))" "$((size*2))" ../web/public/icon.png --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$app/Contents/Resources/MyDay.icns"
cp assets/* "$app/Contents/Resources/"
cp Info.plist "$app/Contents/"
install -m 755 target/release/myday "$app/Contents/MacOS/MyDay"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
