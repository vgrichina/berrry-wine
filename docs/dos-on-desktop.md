# DOS programs on the desktop

The berrry desktop can run DOS shareware and freeware next to the Win32 apps.
The Win32 interpreter does not run them. The toy VM does (`tools/toyvm/`, the
DOS PC behind the [demoscene corpus](dos-corpus-blockers.md)), using the same
browser bundle that `docs/dos-corpus/live/` loads. There is no second copy of
the emulator.

## The pieces

| Piece | File | What it does |
|---|---|---|
| Registry kind | `lib/apps.js` (`dosApp(root, exe, names, dos)`) | An entry with `dos: { root, args?, mips?, cpu?, env?, card?, config? }`. `config` maps a file name to the text the program's own SETUP would have written (DOOM's `DEFAULT.CFG`); `LiveRun`'s `seedFiles` puts it in the guest's writable C: layer before the program starts, so the program may rewrite it and the install is never touched. `exe` and `files` are URLs under `root`. |
| Launch spec | `lib/dos-app.js` `dosLaunchSpec(app, {args})` | Refuses a file outside `root`. Returns the root-relative names the guest sees, the arguments, and the 10 MIPS / 386 defaults. The page and the headless driver share it. |
| Window | `lib/dos-app.js` `wineDos.launch(id, app, opts)` | A Win98-style window holding one canvas. The canvas is always 4:3 (a DOS monitor was 4:3 for 320x200, 640x480 and mode X alike); when windowed it is the largest whole multiple of 320x240 that fits (`fitSize`). The titlebar drags the window. The fullscreen button or Alt+Enter toggles fullscreen, and the browser's Esc returns to the window. |
| Routing | `lib/browser-shell.js` `launchAppInner` | A `dos` entry goes to `wineDos.launch` before any Win32 launch work. `?app=ID&app-args=...` replaces its command line. `index.html` loads `lib/dos-app.js` straight after `lib/apps.js`. |
| Emulator | `docs/dos-corpus/live/toyvm-bundle.js` | Loaded lazily on the first DOS launch; built by `node tools/toyvm/bundle-browser.js`. The bundle is committed and its reproducibility is a build gate, so rebuild it after any toyvm change. |
| File lists | `tools/toyvm/dos-app-files.js ROOT EXE [--recurse]` | Prints the install's file names (docs and images skipped) for a registry entry's `files`. The page fetches exactly that list. |
| Headless driver | `tools/toyvm/dos-app-run.js` | The same `LiveRun` with a stub canvas and a scripted person. Its output is the evidence behind every row below. |

### Input

`live.bindInput` (tools/toyvm/live.js), which the page and the corpus share:

- **Keyboard.** Physical keys reach the guest as scancodes through port 60h /
  IRQ 1. This covers the arrows (E0-extended), Ctrl, Alt, Shift and F1-F12.
  Alt+Enter is taken by the window for fullscreen.
- **Mouse.** INT 33h, with absolute positions mapped through the program's own
  range (`pointerGrid`). Pointer lock is not used. A game that reads relative
  mickeys and sets no range (Scorched Earth) gets accurate deltas but an offset
  absolute position, so drive such games by keyboard.
- **Touch.** When the program is blocked waiting for a key, a tap sends
  Enter (`run.tap()`), which is enough for "press any key" screens on a
  device with no keyboard.

### Sound

The window opens an `AudioContext` inside the click that launched it, and
iOS's playback session is claimed with `claimAudioSession`, as the Win32 host
does. The Sound Blaster, AdLib/OPL2 and PC speaker mix into that context; the
toy VM's SB defaults are port 220h, IRQ 7, DMA 1. Closing the window closes
the context. Headless runs measure the samples instead of playing them
(`--wav=FILE` keeps them).

### Perf HUD

When the page's HUD is on (`WinePerf.enabled`), each LiveRun tick reports its
emulation and paint time and the guest's changed frames. That is the same
`stepBegin/mark/stepEnd/guestFrame` series a Win32 app feeds, so the HUD's
FPS and main-thread split read the same way. With the HUD off this costs
nothing.

## Running one

Browser (local desktop; the titles are on `LOCAL_CANDIDATE_APPS`):
`http://127.0.0.1:8080/?app=dos_keen1`.

Headless:

```sh
node tools/toyvm/dos-app-run.js --app=dos_wolf3d --guest-seconds=36 \
  --input="6:key:Space,9:key:Space,16:key:n,17.5:key:n,19:key:Enter,22:key:Enter,25:key:Enter,32:png:w.png"
```

- `--input` actions:
  - `T:key:NAME` taps a key and holds it 0.25 s.
  - `T:down:` / `T:up:` press and release separately.
  - `T:type:TEXT` types a string.
  - `T:click:X:Y`, `T:rclick:` and `T:move:` use mode pixels.
  - `T:png:FILE` saves a screenshot.
- Key names are the browser's `code` or `key` (`ArrowUp`, `ControlLeft`, `F1`,
  `a`).
- Guest time stands still while a program blocks on a key, and the driver skips
  ahead to the next scripted event.
- Other flags:
  - `--mouse` prints the INT 33h state.
  - `--exe=NAME` runs another program from the same install (a setup).
  - `--root=DIR --exe=NAME` runs an unregistered program, as the tests do.
  - `--save-files=DIR` copies out what the guest wrote.
  - `--json=FILE` writes everything as JSON.
- The run's "changed frames per guest second" counts distinct frames sampled
  at 70 Hz. It is a property of the program, not a host speed. Host speed is
  the `host=… MIPS (xN of 10)` figure: above x1 means the page keeps up at
  10 MIPS.

`test/run.js --app=dos_*` refuses a DOS app and names this driver.

## Titles

Every archive is the rights holder's shareware or freeware release. The URLs
and SHA-256 hashes are in `test/binaries/SOURCES.md`, the files are under
`test/binaries/dos-games/<slug>/game/` (gitignored), and each title has notes
in `docs/re-notes/dos-<slug>.md`.

| App id | Title | Needs | Status |
|---|---|---|---|
| `dos_keen1` | Commander Keen 1 | EGA, INT 9 hook chaining to BIOS, PC speaker | in-level gameplay |
| `dos_wolf3d` | Wolfenstein 3D | VGA raycaster, AdLib | E1M1 gameplay |
| `dos_jill1` | Jill of the Jungle | VGA, AdLib + SB, keyboard-heavy | in-game map/level |
| `dos_epic_pinball` | Epic Pinball | VGA, SB digital | table in play |
| `dos_lemmings` | Lemmings demo | mouse, AdLib | level running, mouse works |
| `dos_scorch` | Scorched Earth 1.5 | mode X 360x480, keyboard menus | a round played (slow under host load) |
| `dos_doom` | DOOM 1.9 shareware | DOS/4GW, 8259 ISR | E1M1 gameplay with SB effects and OPL music, from a seeded `DEFAULT.CFG` (SB 220h/IRQ 7/DMA 1) |
| `dos_omf2097` | One Must Fall 2097 | DOS/4GW, SB setup, EXEC chain | setup, launcher, DOS/4GW intro and title; a fight not yet reached |
| `dos_tyrian2000` | Tyrian 2000 | Borland RTM / DPMI16 | see `docs/re-notes/dos-tyrian2000.md` |

Only titles that reach gameplay or a usable menu are listed on the desktop.
The rest stay registered, so that `dos-app-run.js --app=` can reach them.

## Toy VM fixes this needed

All of these are pinned by tests. None is specific to a game.

1. **Port 60h re-read** (`dos.js` `keyboardIrqPath`). A program's INT 9 handler
   reads port 60h and then chains to the BIOS handler, which reads 60h again.
   Real hardware returns the same byte both times. The toy VM advanced its
   queue, so the hook never saw the 48h after E0h, and Keen never walked.
2. **No duplicate key on chaining** (`biosKeyboardScan`). The key was queued
   for INT 16h at keyDown. The chained BIOS handler must not queue it again.
3. **Blocking key reads wait** (`keyRetry`, `dos-loop.js serviceInterrupt`).
   INT 16h AH=00/10 and INT 21h AH=01/07/08 with nothing typed used to return
   0, and AL=0 means "extended key follows". They now re-service the call once
   a key arrives, without returning. The Lemmings menu ignored every key until
   this was fixed.
4. **DOS extended keys come in two parts** (`dosConChar`). INT 21h AH=01/06/07/08
   return 00h and then the scan code, which AH=0Bh reports as pending. One
   Must Fall's setup arrows depend on this.
5. **Volatile-paragraph compile memo** (`dos-loop.js volatileEntry`). A
   paragraph the guest keeps rewriting is compiled fresh on every entry. When
   the rewritten bytes return to a pattern seen before, the compile is reused,
   keyed on the entry and the covered bytes. Scorched Earth reused 403,486 of
   403,490 compiles and ran 1.9x faster.
6. **8259 in-service register** (`dos.js` `picDeliver`, EOI, OCW3). Port
   20h/A0h read 0 and EOI/OCW3 were dropped. DOS/4GW tells IRQ0 from a double
   fault on vector 8 by reading the ISR, so DOOM's first DMX timer tick took
   the exception path, unwound a frame 4 bytes off and IRETD'd into V86 mode.
   Delivery is unchanged (the ISR does not gate it); only reads are now real.
7. **F11/F12** scancodes (57h/58h) in `live.js`.
8. **Host writes drop compiled code** (`dos.js` `hostWrites`/`noteHostWrite`,
   `dos-loop.js` `dropHostWrites`). Only the guest's own stores into compiled
   code dropped it. An EXEC'd image and a file read are host writes, so a
   second child loaded at the segment a first child had just exited from ran
   the first child's cached traces. One Must Fall's launcher runs SETUP.EXE
   and then FILE0001.EXE at the same PSP, and FILE0001 ran off into SETUP's
   code after one INT 21h: the "stall after Regular Game".

Tests: `test/test-dos-app-spec.js` (registry, spec, fit, script, routing),
`test/test-toyvm-dos-keyboard-chain.js` (fixes 1-4, with a real INT 9 hook
guest), and `test/test-toyvm-volatile-memo.js` (fix 5; a stale reuse would
give the wrong sums), `test/test-toyvm-pic-isr.js` (fix 6), `test/test-toyvm-exec-stale-code.js`
(fix 8; two children at one PSP), and `test/test-toyvm-seed-files.js`
(`dos.config` seeding, and DOOM's `DEFAULT.CFG` naming the card the VM has).
