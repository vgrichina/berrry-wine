# Berrry Wine for Mac

This local prototype opens the Berrry Wine desktop in its own Mac window. The
Play menu opens the desktop or the Heroes III demo. The window supports native
fullscreen, the desktop’s file picker and downloads, and its own persistent
WebKit storage. To add your own game, use **Start → Add a Game** on the desktop.

The app loads the hosted runtime and games from berrry.wine by default, so it
needs an internet connection. The bundle contains an AppKit launcher and icon.
Local checkout mode uses the same runtime with the checkout’s app manifests
and media.

## Build on a Mac

Install the Xcode command line tools and run from the repository root.

```sh
bash tools/macos/build.sh
open 'build/macos/Berrry Wine.app'
```

The script writes the app and an architecture-named ZIP under `build/macos/`.
Pass a directory as its first argument to build elsewhere. The build targets
the compiling Mac’s architecture and macOS 14 or later. It uses ad-hoc
signing for local verification. A public release still needs Developer ID
signing, notarization, and first-launch testing on a clean Mac.

## Verify against the checkout

Use an existing build of the emulator or run `bash tools/build.sh`. The smoke
script starts an isolated loopback server on a free port and opens a hidden
WebKit window. It checks desktop initialization, compiles the runtime via its
normal compatibility loader, and reports WebKit’s isolation, shared memory,
and tail-call capabilities.

```sh
node tools/macos/smoke.js
```

If the checkout has the Notepad media, add `--smoke-app=notepad`. The hidden
test runs 24 frozen guest steps and checks for the Notepad window.

To use the checkout interactively, start the dev server and pass its origin to
the app. Use a stable port to retain site storage across runs.

```sh
node tools/dev-server.js --isolate --no-agent-inject --port=8080
```

```sh
open -n 'build/macos/Berrry Wine.app' --args --local-url=http://127.0.0.1:8080
```

Game input, audio, file dialogs, account flows and clean-Mac installation need
interactive release testing.
