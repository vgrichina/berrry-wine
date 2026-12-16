# Berrry Wine: run real Windows 98 apps and games in your browser

**[Try it now → berrry.wine](https://berrry.wine)** · [Apps you can run](https://berrry.wine/apps/) · [Compatibility list: 228 games tested, bring your own copy](https://berrry.wine/compat/) · [The story of how it was built](https://berrry.wine/story.html) · [How it works: articles, design docs & reverse-engineering notes](https://berrry.wine/design/)

[![3D Pinball Space Cadet, SkiFree, Solitaire and other Windows 98 programs running in a browser tab](icons/og-image.png)](https://berrry.wine)

Berrry Wine is a **Windows 98 emulator for the browser** that runs the original, unmodified `.exe` files. There is no operating-system image to boot and no source port to maintain: an x86 interpreter and a reimplementation of the Win32 API are written directly in WebAssembly Text (WAT), and the program's own machine code runs on them. Pinball, SkiFree, Solitaire, Minesweeper, Notepad, Paint, Winamp, DirectX games and 16-bit Windows 3.1 programs all launch in a tab, on desktop and on a phone.

<a href="https://www.producthunt.com/products/wine-assembly?embed=true&amp;utm_source=badge-featured&amp;utm_medium=badge&amp;utm_campaign=badge-wine-assembly" target="_blank" rel="noopener noreferrer"><img alt="Berrry Wine - Run Windows apps securely in browser using WebAssembly | Product Hunt" width="250" height="54" src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1142094&amp;theme=light&amp;t=1778312100355"></a>

Large parts of the reverse engineering, implementation, testing, and documentation were developed in collaboration with Claude Code and Codex. [PROJECT_STORY.md](PROJECT_STORY.md) reconstructs that history from Git and the agent sessions that built it.

## What runs

| | | | |
|:-:|:-:|:-:|:-:|
| [![Solitaire](screenshots/readme/sol.png)](https://berrry.wine/?app=sol) | [![Chip's Challenge, 16-bit](screenshots/readme/wep16_chips.png)](https://berrry.wine/?app=wep16_chips) | [![SkiFree](screenshots/readme/ski32.png)](https://berrry.wine/?app=ski32) | [![Winamp 2.91](screenshots/readme/winamp.png)](https://berrry.wine/?app=winamp) |
| Solitaire | Chip's Challenge (Win16) | SkiFree | Winamp 2.91 |
| [![Diablo shareware](screenshots/readme/diablo_shareware.png)](https://berrry.wine/?app=diablo_shareware) | [![Marbles, DirectDraw](screenshots/readme/marbles.png)](https://berrry.wine/?app=marbles) | [![WordPad](screenshots/readme/wordpad.png)](https://berrry.wine/?app=wordpad) | [![Paint](screenshots/readme/mspaint.png)](https://berrry.wine/?app=mspaint) |
| Diablo shareware | Marbles (DirectDraw) | WordPad | Paint |

Every tile links to that app on the live site. All screenshots are the emulator's own output, captured headlessly from the real binaries.

- **Games:** 3D Pinball Space Cadet, SkiFree, Solitaire, FreeCell, Minesweeper (Win98 and XP), the Windows Entertainment Pack (Golf, Reversi, Pegged, Taipei, TicTactics, Rattler Race, Cruel), Chip's Challenge, Rodent's Revenge, Icy Tower, DX-Ball, Marbles, and the 16-bit Windows 3.1 originals of the Entertainment Pack
- **Windows 98 accessories:** Notepad, WordPad, Calculator (standard and scientific), Paint with all 16 tools, RegEdit, Sound Recorder with microphone capture, Volume Control, Task Manager, the WinHelp viewer
- **Winamp 2.91 and 2.95:** skinned multi-window UI, MP3 playback, visualization, and the NSIS installers themselves
- **DirectDraw, Direct3D, DirectSound, DirectInput:** the DirectX 5 SDK samples, Plus! 98 screensavers, and startup or gameplay paths for Diablo, Age of Empires, RollerCoaster Tycoon, Caesar III, Heroes of Might and Magic II, Jazz Jackrabbit 2, Quake II and other demos
- **Real DLLs:** msvcrt.dll, mfc42u.dll, comctl32.dll, RichEdit and other Win32 libraries load with relocations, so MFC applications run against the real runtime
- **Networking:** a virtual LAN where two browser tabs, or two emulator processes, play Hearts and Liquid War against each other over Winsock and DDEML
- **Agents and recording:** Start → Connect Agent… hands the running game to an AI agent on another machine over WebRTC, with the person able to watch, pause or take back control at any time; Start → Record Screen saves the game window as video

The smoke matrix tracks 114 binaries. Its latest recorded complete run reported 81 PASS, 29 WARN/known-limited, 4 expected 16-bit skips, and no unexpected crashes. Focused tests go much deeper than that startup gate for the apps above.

## Beyond the browser: native and bare metal

The same WAT module also runs outside the browser. [wasm2c](https://github.com/WebAssembly/wabt/tree/main/wasm2c) turns it into C, which is linked natively into Berrry OS, a small canvas-based OS that runs as an app on macOS, iPad, Android and Kindle. It also boots on bare 32-bit x86 with no host operating system underneath: a Pentium-class kernel (no SSE) that starts in QEMU and in DOSBox-X.

| | | | |
|:-:|:-:|:-:|:-:|
| ![Solitaire on the bare-metal kernel in QEMU, after a click dealt three cards](screenshots/readme/baremetal-qemu-sol.png) | ![Minesweeper on the bare-metal kernel in QEMU, after one click opened a region](screenshots/readme/baremetal-qemu-winmine.png) | ![Notepad on the bare-metal kernel in QEMU, three typed lines](screenshots/readme/baremetal-qemu-notepad.png) | ![Solitaire on the bare-metal kernel in DOSBox-X](screenshots/readme/baremetal-dosbox-sol.png) |
| Solitaire, QEMU | Minesweeper, QEMU | Notepad, QEMU | Solitaire, DOSBox-X |

On the bare-metal kernel:

| | QEMU (TCG, no KVM) | DOSBox-X (dynamic core) |
|---|---|---|
| App loaded, then first frame | 1.5-1.7 s, then 0.9-1.2 s | 14-16 s, then 2.6-7 s |
| Idle frame (guest code) | 46-61 ms (0.5-0.9 ms) | 59-172 ms (12 ms) |
| Memory | 1.5 GB VM | 1 GB VM |

The guest is linked into a 10.8 MB kernel image with bounds-checked memory, because a 32-bit kernel cannot reserve the 4 GB guard region wasm2c normally uses. Single-threaded GDI programs run on it today (Solitaire, Minesweeper, Notepad). Guest threads run as cooperative fibers, but threaded programs such as Pinball and Moorhuhn don't reach a playable screen yet. The kernel's Sound Blaster 16 and AC'97 drivers work, but the Windows programs' own sound is still silent.

## How it is different from v86, 98.js, Webamp and js-dos

| Project | What it does | Berrry Wine |
|---|---|---|
| **[v86](https://copy.sh/v86/)** | Full PC emulator that boots a whole operating system from a disk image | Skips BIOS, kernel and disk: loads the PE file directly, so an app starts from its own files with no Windows image |
| **[98.js](https://98.js.org/)** | Pixel-faithful JavaScript recreation of the Windows 98 desktop | Runs the actual `mspaint.exe` and `notepad.exe` that shipped with Windows 98, not a rewrite |
| **[Webamp](https://webamp.org/)** | Winamp 2 reimplemented in HTML5 | Runs the actual `winamp.exe`, plus a hundred other unmodified binaries |
| **[js-dos](https://js-dos.com/)** | DOSBox and DOSBox-X compiled to WebAssembly; runs DOS games, and Windows 95/98 games inside a Windows image | Runs Win32 and Win16 programs directly, with no Windows image to start, and is written in WAT rather than compiled from C++ |
| **[Wine](https://www.winehq.org/)** | Win32 API on Linux and macOS, native CPU | The same idea, in a browser tab: the Win32 API is reimplemented, but the x86 code is interpreted in WebAssembly |

## How it works

1. **PE loading.** The PE header is parsed and its sections mapped into WASM linear memory. Imports are resolved through an FNV-1a hash table from API name to handler ID.
2. **x86 decoding.** Each basic block of x86 code is decoded once into a sequence of `(opcode, operand)` pairs in a threaded-code cache. A dispatch loop calls handlers through an indirect call table, with tail calls where the engine supports them.
3. **Lazy flags.** CPU flags are not computed after every instruction. The operands and operation are saved, and ZF, SF, CF and OF are computed only when a conditional jump or `SETcc` reads them.
4. **Win32 API in WAT.** Every imported function is replaced by a thunk. When execution reaches one, a `br_table` dispatches to a WAT handler that implements the API: windows, messages, GDI, files, registry, threads, COM, DirectX, Winsock.
5. **Software GDI.** Window state, regions, clipping, fonts and rasterization live in WAT. JavaScript uploads pixels, composites windows onto a canvas, and delivers input.
6. **Real DLLs and COM/OLE.** Win32 DLLs load with relocations and import patching. The compatibility layer implements bounded COM, OLE data transfer, structured storage and DirectX interfaces.
7. **Win16.** 16-bit NE executables load into a segmented arena with selectors and ordinal imports, so Windows 3.1 programs run beside their Win32 successors.

[docs/memory-map.md](docs/memory-map.md) compares the emulator's memory layout with the Windows 98 kernel and user model. [docs/](docs/) holds the design notes: dispatch performance, the loop-idiom superinstructions, the software rasterizer, real threads, the virtual LAN. [docs/re-notes/](docs/re-notes/) has one file per game or application taken apart to make it run.

## Quick start

### Browser

```bash
bash tools/build.sh
python3 -m http.server 8080
# Open http://localhost:8080/index.html
```

Select an application from the dropdown and click Launch, or double-click a desktop icon. `?app=ID` deep-links straight into one app, for example `?app=pinball`.

On iPhone and iPad, open the live demo in Safari and use **Share → Add to Home Screen** to run it as a standalone web app. Touch input maps to the Windows 98 mouse, and a hidden keyboard proxy lets the iOS keyboard type into canvas-backed controls.

#### Safari Private Browsing

Safari Private Browsing's tracking and fingerprinting protections can make WebAssembly extremely slow. In Safari, choose **View → Reload Reducing Privacy Protections**, or use a non-private window. See [docs/safari-private-browsing.md](docs/safari-private-browsing.md) for the measurements.

### Command line

```bash
bash tools/build.sh                                 # also links binaries -> test/binaries
node test/run.js --app=sol                          # by registry id, same files the desktop mounts
node test/run.js --exe=test/binaries/entertainment-pack/freecell.exe   # any PE
node test/run.js --app=freecell --no-close --png=out.png               # render the final frame
```

A fresh clone carries the freely redistributable binaries only; registry apps whose files are not in the repository (Pinball, the demos) need their files placed under `test/binaries/` first.

Key flags: `--trace-api` logs every Win32 call, `--trace-gdi` every drawing primitive, `--break=0xADDR` and `--break-api=Name` pause the emulator, `--input=BATCH:ACTION:ARGS` injects keys and clicks, `--threads` gives each guest thread a real worker. [docs/tracing.md](docs/tracing.md) documents the full tracing and debugging toolkit, and [docs/cli-run.md](docs/cli-run.md) the runner.

## Building

Requires Node.js. The source is written in WATX, WebAssembly Text extended with includes and macros, which you can try in the browser at the [WATX Playground](https://watx.berrry.app). The project builds with its own vendored WATX compiler (`tools/build-compile-wat.js`) rather than `wat2wasm`, and writes both a tail-call build and a compatibility build:

```bash
bash tools/build.sh
```

The build runs the gates listed in [docs/build.md](docs/build.md), then compiles the include closure rooted at `src/main.watx` into `build/wine-assembly.wasm` and `build/wine-assembly.compat.wasm`, about 2.6 MB each.

The public site, [berrry.wine](https://berrry.wine), is published on [Berrry](https://berrry.app), a platform for hosted web apps. Agents that publish or update Berrry apps follow [berrry.app/skill.md](https://berrry.app/skill.md).

## Architecture

Everything that is the emulator is WAT: x86 decoding, memory management, PE, DLL and NE loading, the Win32 API, COM/OLE, DirectX, structured exception handling, window and control logic, menus, dialogs, fonts and the software rasterizer. That is about 420,000 lines across 152 source parts. The host, in JavaScript for the browser and Node.js, provides canvas presentation, file and network I/O, audio output, input and timers, and about 270,000 lines of tests and tooling.

```
src/                WAT source; src/main.watx lists the compile order
src/api_table.json  Win32 API name -> handler ID mapping
lib/                Host libraries: renderer, DLL loader, filesystem, threads
index.html, host.js Browser frontend
test/               CLI runner, test binaries, ~850 regression tests
tools/              Build, code generators, disassembler, PE tools, profilers
docs/               Memory map, design notes, per-app reverse-engineering notes
```

## Frequently asked questions

**Is this a virtual machine running Windows 98?**
No. Nothing from Windows is booted. The program's own x86 code is interpreted, and every Windows function it calls is reimplemented inside the WebAssembly module.

**Can I run my own .exe?**
Yes. Drop a Win32 or Win16 executable, a ZIP, or a CD image onto the desktop. Applications that only use APIs already implemented run; an unimplemented API stops with a message naming it.

**Is it fast?**
It is an interpreter, so roughly a 1997-class machine on a modern laptop. Pinball, Winamp and the DirectDraw games run at full speed; heavier 3D titles do not yet.

**Why WAT instead of compiling an emulator from C or Rust?**
Because the goal was to find out what a WebAssembly-native emulator looks like: no toolchain between the design and the bytes the engine runs, and every byte of the 1 MB module accounted for.

## License

MIT
