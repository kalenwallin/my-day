# MyDay for macOS

The native desktop prototype uses Rust for the dashboard layout, state, calculations, import, HTTP client and optional sync server. A small Objective-C AppKit layer draws the UI, handles input and opens the macOS file chooser. No webview or JavaScript runtime is required.

## Build and try

Install Rust and the Xcode command line tools. From this directory run the following commands.

```sh
./build.sh
open target/MyDay.app --args --demo
```

The demo uses synthetic data for December 25, 2026. All changes are temporary. Quit the demo with Command-Q before opening another mode.

Opening the app normally connects to the existing MyDay web service on 127.0.0.1 port 3020. **Edits in this mode are real.** The app pulls changes every 12 seconds and retries pending changes in memory. Wait for “Saved on Mac” before quitting. A crash or force quit can lose unsent edits.

## Run without Node

Back up the private MyDay data directory first. Quit the native client and stop the existing web service, including any automatic restarts. Then launch with the following command.

```sh
open target/MyDay.app --args --standalone
```

Standalone mode binds the same loopback phone endpoint on port 3021, using the existing days.json and pair files in ~/.myday or MYDAY_HOME. The existing Tailscale mapping can stay in place. If the port is busy the app exits before touching data. Run target/MyDay.app/Contents/MacOS/MyDay --standalone from Terminal for startup diagnostics.

Closing the standalone window keeps phone sync running. Click the Dock icon to reopen. Command-Q stops the server. Quit standalone before restarting Node. This mode does not serve the web dashboard. Launch arguments apply to one launch only.

## Check

```sh
cargo test --locked
cargo clippy --all-targets -- -D warnings
target/MyDay.app/Contents/MacOS/MyDay --snapshot target/dashboard.png 1100 840
```

The snapshot uses the demo dataset and renders the AppKit document at the current display scale. The minimum desktop content width is 640 points. At 900 points and below the lower cards stack.

The bundled Manrope Latin variable font is converted from the web project's Fontsource WOFF2 file. Lucide icons were rendered from the web project's lucide-react components and the logo from shared/logo.svg. The PNGs are 114 pixels wide. Font and icon licenses are included in assets.
