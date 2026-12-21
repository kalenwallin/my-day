#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Render the same centered mark with extra space for the Android launcher mask.
render_icon() {
  box=$1
  shift
  sed "s/viewBox=\"76 91 238 190\"/viewBox=\"$box\"/" ../shared/logo.svg |
    rsvg-convert -w 1024 -h 1024 "$@"
}
render_icon '1 -8 388 388' -b '#101012' -o icon.png
render_icon '-79 -88 548 548' -o launcher-foreground.png
rsvg-convert -w 144 ../shared/logo.svg -o sunrise.png
cp icon.png ../web/public/icon.png
