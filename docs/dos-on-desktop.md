# DOS programs on the desktop

The berrry desktop can run DOS shareware and freeware next to the Win32 apps.
The Win32 interpreter does not run them. The toy VM does (`tools/toyvm/`, the
DOS PC behind the [demoscene corpus](dos-corpus-blockers.md)), using the same
browser bundle that `docs/dos-corpus/live/` loads. There is no second copy of
the emulator.

## The pieces

| Piece | File | What it does |
|---|---|---|
| Registry kind | `lib/apps.js` (`dosApp(root, exe, names, dos)`) | An entry with `dos: { root, args?, mips?, cpu?, env?, card?, config? }`. `config` maps a file name to what the program's own SETUP would have written: a string is the file's bytes, one per character (DOOM's `DEFAULT.CFG`, Jazz's binary `SOUNDCRD.INF`), and `{ from, patch: { offset: [bytes] } }` is an install file with bytes changed (the sound driver Jazz's SETUP patches); `configBytes` in `lib/dos-app.js` turns either into bytes for the page and the headless driver alike; `LiveRun`'s `seedFiles` puts it in the guest's writable C: layer before the program starts, so the program may rewrite it and the install is never touched. `exe` and `files` are URLs under `root`. |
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
- **Mouse.** INT 33h. By default the host pointer's absolute position is
  mapped through the program's own range (`pointerGrid`). An entry with
  `dos: { mouse: 'lock' }` (Scorched Earth) is for a program that steers its
  own cursor from relative mickeys (AX=0Bh) and sets no range, where an
  absolute position lands offset. There a click on the picture captures the
  pointer (Pointer Lock), and that click is not sent to the program. While
  captured, `movementX/Y` become mickeys, 640 across the displayed picture's
  width and the same per host pixel vertically, as a real mouse counts both
  axes. `dos.mouseScale` multiplies them (Scorch uses 2). INT 33h integrates
  its own position at the program's AX=0Fh ratio, clamped to the range or the
  screen grid, so AX=03h and callbacks stay coherent (`relativeInput` in
  `mouse-callback.js`). Losing the lock, blur and closing the window release
  the guest's buttons. Touch never captures.
  Test: `test/test-toyvm-mouse-lock.js`.
  **Esc while captured goes to the game** (most of these open their menu
  with it), but a browser ends a Pointer Lock on Esc and keeps that keydown
  for itself. Headless WebKit, leaving full screen on Esc, sent the page only
  the keyup (`scratch/runs/20261212T1045Z-dos-polish/esc-probe/`). So
  `bindInput` does two things:
  - In full screen, where the Keyboard Lock API exists (Chrome, Edge),
    it calls `navigator.keyboard.lock(['Escape'])` when the canvas goes full
    screen and `unlock()` when it leaves. A short Esc is then an ordinary key
    for the game and the pointer stays captured. Holding Esc is the browser's
    own way out: it leaves full screen and frees the pointer.
  - Everywhere else (a window, Safari, Firefox), Esc still frees the pointer,
    and the game is sent an Esc tap in its place. The rule: a capture that
    ends without the binding asking, 100 ms later the page still visible and
    focused, and no real Esc keydown within 500 ms. So one press frees the
    mouse and opens the menu, and a click captures again. Switching apps
    (blur), a hidden page and closing the window send nothing. A browser that
    does deliver the keydown sends exactly one Esc.

  The status line says which of the two applies. Absolute mode and touch are
  unchanged.
  What was checked (2026-12-12): in Chrome 158 (new headless) on the desktop
  page with `dos_doom`, a capture ended by the page gave the run one Esc
  down/up, full screen called `keyboard.lock(['Escape'])` and leaving it
  `unlock()`, and an Esc typed in full screen reached the run with the
  capture kept. Automation cannot press the browser's own Esc: CDP and
  WebKit's driver keys never end a Pointer Lock, and headful windows refuse
  Pointer Lock and full screen while the Mac's screen is locked. So the
  browser side of the rule (Esc ending the lock, the hold-Esc exit) is
  Chrome's and WebKit's documented behaviour, not a recorded run. WebKit has
  no `navigator.keyboard`.
  The mouse-turning shooters are lock entries too: each turns from AX=0Bh
  mickeys (confirmed with `dos-app-run.js --int-census=33`; none sets a range
  or recenters with AX=04h in play), so absolute mode stopped their turning at
  the canvas edge. Their `mouseScale` makes 400 px of the default 640-px
  window turn about 90 degrees at the game's own default sensitivity, which
  the entries leave alone. A wider window (full screen) sends fewer mickeys
  per host pixel, since 640 mickeys always span the displayed width.

  | entry | mickeys per turn (default sensitivity) | mouseScale | 400 px turns |
  |---|---|---|---|
  | `dos_wolf3d`, `dos_blakestone` | 5760 (1/16 degree each) | 3.6 | 90 |
  | `dos_doom`, `dos_heretic`, `dos_hexen_demo` | 8192 (`mouse_sensitivity` 5) | 5 | 88 |
  | `dos_rott` | about 4900 (`MouseAdjustment 5`) | 3.2 | 83 (0.5 s sweep) to 94 (slow) |
  | `dos_duke3d` | 1820 (`MouseSensitivity = 32768`) | 1.15 | 89 |
  | `dos_descent` | about 1330 | 0.85 | 92 slow, about 80 in a 0.5 s sweep (held to the ship's turn rate) |

  Measured headless (2026-12-12, `scratch/runs/20261212T0520Z-dos-mouselock/`)
  by `rmove` sweeps: four sweeps of 400 px come back to the starting frame
  exactly in Wolf3D and Blake Stone and 8 degrees short of it in the DOOM
  engine games; ROTT's and Duke3D's angle words were read with
  `tools/toyvm/mem-step-find.js`. The left button fires in every one.
  Wolf3D caps turning at 100 units a tic (about 350 degrees a second), so a
  flick faster than that turns less, as on DOS. Duke3D needs SETUP's
  "Keyboard and Mouse" lines in its seeded `DUKE3D.CFG` (`ControllerType =
  1` and the mouse mappings); with the old keyboard-only seed it never called
  INT 33h. Descent reads the mouse only for a pilot who picks "Mouse" as the
  input device; with "Keyboard only" the capture does nothing harmful.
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
  - `T:click:X:Y`, `T:rclick:` and `T:move:` use mode pixels. For a
    `mouse: 'lock'` entry they send only the motion from the previous
    scripted point, as a captured pointer would (the first one sets the point).
  - `T:rmove:DX:DY[:STEPS[:SECONDS]]` (lock entries, or `--mouse-lock[=SCALE]`)
    sends captured motion of DX,DY host pixels in the default 640-px window,
    split into STEPS events over SECONDS. Use about 60 steps a second, as a
    browser delivers them: a few big events per frame trip a game's per-tic
    turn cap (Wolf3D) where real motion would not.
  - `T:png:FILE` saves a screenshot; `T:mem:FILE` writes guest memory
    (`--mem-bytes=N`, 16 MB) for `tools/toyvm/mem-step-find.js`.
- Key names are the browser's `code` or `key` (`ArrowUp`, `ControlLeft`, `F1`,
  `a`).
- Guest time stands still while a program blocks on a key, and the driver skips
  ahead to the next scripted event.
- Other flags:
  - `--mouse` prints the INT 33h state.
  - `--int-census[=33]` counts serviced interrupts by vector and AX (first
    CX/DX, first and last guest second): which INT 33h functions a program
    really calls. Like `--trace-int` it turns the wasm fast path off.
  - `--mouse-lock[=SCALE]` runs the entry in lock mode with that mouseScale.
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

These entries use original shareware, freeware or demonstration releases.
Rome's noninteractive promotional demo has no established public redistribution
grant and stays local; see its [media and scope notes](re-notes/dos-rome-demo.md).
The URLs and SHA-256 hashes are in `test/binaries/SOURCES.md`, the files are under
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
| `dos_tyrian2000` | Tyrian 2000 | Borland RTM / DPMI16BI 16-bit protected mode, AdLib | episode 1 level 1 in play (moving, firing), OPL music |
| `dos_keen4` | Commander Keen 4 | EGA, INT 9 chaining, AdLib | world map, walking |
| `dos_duke3d` | Duke Nukem 3D 1.3d shareware | DOS/4GW, Build, SB16 + OPL, seeded `DUKE3D.CFG` with SETUP's `[KeyDefinitions]` | E1L1 moving, turning, firing |
| `dos_heretic` | Heretic 1.2 shareware | DOS/4GW, DOOM engine, seeded `HERETIC.CFG` (SB 220h/IRQ 7/DMA 1) | E1M1 moving, firing, SB + OPL |
| `dos_cosmo1` | Cosmo's Cosmic Adventure ep. 1 | EGA, AdLib + speaker | level 1 in play |
| `dos_duke2` | Duke Nukem II shareware | EGA mode 0Dh page flipping (fix 14), AdLib | level 1 moving, firing |
| `dos_blakestone` | Blake Stone: Aliens of Gold 2.1 shareware | Wolf3D engine, AdLib | mission 1 floor 1 |
| `dos_rott` | Rise of the Triad 1.3 shareware | DOS/4GW, seeded `SOUND.ROT` (SB16 for music and effects) | E1A1 moving, firing, SB + OPL |
| `dos_hexen_demo` | Hexen 4-level demo | DOS/4GW, blocking key read under an INT 15h hook (fix 13), seeded `HEXEN.CFG` | Winnowing Hall in play, SB + OPL |
| `dos_liero` | Liero 1.33 (freeware) | VGA, two players on one keyboard, `BLASTER=` in the entry's `env` | both worms in play (dig, fire), SB |
| `dos_duke1` | Duke Nukem ep. 1 shareware 2.0 | EGA, PC speaker | level 1 moving, firing |
| `dos_hharry` | Halloween Harry 1.2 shareware | VGA, `BLASTER=` in `env`, seeded binary `HARRY.CFG` (SB + music) | zone 1.1 moving, firing, SB |
| `dos_raptor` | Raptor shareware episode 1 | DOS/4GW, VGA, SB + OPL from the shipped `SETUP.INI` | Bravo Sector wave 1 flying, firing, ~32 changed fps |
| `dos_descent` | Descent 1.2 shareware | DOS/4GW, VGA, `DESCENT.EXE` bound from the archive's `DESCENT.UBN`; no sound (no `DESCENT.CFG`) | level 1 flying, ~27 changed fps at its 25 MIPS |
| `dos_lure` | Lure of the Temptress (freeware) | VGA, AdLib | Diermot's cell, walking by mouse |
| `dos_fotaq_demo` | Flight of the Amazon Queen demo | DOS/4GW; answer the music prompt with `2` | first room, verb bar, OPL |
| `dos_rome_demo` | Rome AD 92 / Pathway to Power promotional slideshow | Original `DEMO.EXE` sound menu: `1` silent, `2` AdLib, `3` quit; chains to `ISOVGA.EXE` | noninteractive promotional pages, AdLib and Escape exit proven; registration WIP pending full build, no retail gameplay claim |
| `dos_arena` | The Elder Scrolls: Arena 1.06 (freeware) | `ARENA.BAT` arguments; INT 33h AX=7/8 confinement keeps the screen grid (fix in `mouse-callback.js`) | starting cell, walking, SB |
| `dos_quake` | Quake 1.06 shareware | DJGPP v2 + CWSDPMI: a far JMP task switch (fix 18), paging on, so the compiled paged path (fix 30); JFT/SFT for `fstat` (fix 20), IRQ1 at the remapped PIC (fix 21); `BLASTER=` with `H5` and `-nocdaudio` | demo playback, menus, new game on the start map, walking, SB16 sound; ~4 changed fps per guest second at 15 MIPS (10 at 25 headless); ~34 host MIPS on the laptop |
| `dos_deathrally` | Death Rally 1.1 shareware | PMODE/W, SB from the shipped `DR.CFG`; 32-bit offsets across 64K (fix 22) | menus, driver's licence (name typed), a race on Rock Zone driving; races draw ~16 changed fps at its 40 MIPS (3-7 at 10) |
| `dos_cc_demo` | Command & Conquer demo | DOS/4GW Professional with its VMM (compiled paged path, fix 30), seeded `CONQUER.INI` (sound Card=0) | main menu, briefing (click to continue), mission 1 by mouse; ~31 host MIPS headless on the box (was ~2) |
| `dos_daggerfall_demo` | Daggerfall demo | DOS/4GW Professional with its VMM (compiled paged path, fix 30; its renderer's pages are paged-volatile and run in paging-exec.js), `z.cfg`; an INT 33h range outside the grid is a new grid (fix 28) | menu, "Go to Dungeon" by mouse, walking and turning in the first dungeon, OPL; ~8.5 host MIPS on the laptop (was ~3), so 10 MIPS is not held |
| `dos_jazz` | Jazz Jackrabbit shareware | Borland 16-bit DPMI host on the VCPI server (`vcpi: true`, fix 25), DOS last-fit allocation (fix 29); seeded `SOUNDCRD.INF` and the SETUP-patched SB driver `MDRV004D.MUS`, and `CONFIG.000` so the first-run Gameplay Options screen is skipped | intro, title, Start Game, episode and difficulty, walking in level 1 (Diamondus), SB sound; ~2-5 host MIPS on the laptop |
| `dos_bass_demo` | Beneath a Steel Sky floppy demo 0.0267 | Doug Huffman's extender: raw protected mode with paging (compiled paged path, fix 30), the program started at the header's SP (fix 23), #GP on segment loads (fix 24); OPL | intro cutscene, then the first room: hotspot names under the pointer, walking by left click, using by right click; talking not reached. 25 MIPS: paged code runs at ~40 host MIPS in M1 Chrome |

Only titles that reach gameplay or a usable menu are listed on the desktop.
The rest stay registered, so that `dos-app-run.js --app=` can reach them.

### Machine speed per title

`dos.mips` (default 10) and `dos.cpu` (default 386; the toy VM decodes 386
and 486) are the emulated machine; each title measured below names both. Every guest
clock derives from `mips`, so a title paced by the PIT or the retrace keeps
its game speed at any setting and only draws more of its frames; a title
that times itself by counting instructions runs faster. Measured 2026-12-11
on a quiet 4-vCPU x86-64 box (node 24 / Chrome 152, both V8): each title's
gameplay route headless at 10/20/30 MIPS (`dos-app-run.js --mips=N
--cpu=N`), then the desktop page itself in headless Chrome, paced, reading
the perf HUD's per-tick guest and paint ms (run
`20261211T1830Z-doom-speed-dos-mips`; the second batch, from Keen 4 down, is
`20261212T0115Z-dos-speed2-mips`, 2026-12-12, same method, one stream at a
time). A raise is taken when Chrome still holds the target with at least
half of each second spare on that box, because a phone has less.
The third batch (`20261212T1045Z-dos-polish`, after the toy VM's
2026-12-12 speedups) also ran the page in Chrome 158 on the M1 laptop (new
headless, under the board's browser lock, two repetitions); for Duke3D and
Death Rally the target was about a quarter of each second spare there.
On the M1, Duke3D costs about as much as on the box at 10 MIPS and 1.5 times
as much at 25-30.

| App id | cpu | mips | changed fps in play, 10 / 20 / 30 | Chrome: achieved MIPS, host ms per s (guest + paint), headroom | Why |
|---|---|---|---|---|---|
| `dos_doom` | **486** | **20** | 13 / 25.5 / 31 | 20.1, 317 + 23, 66% | 35 Hz tics, so MIPS is drawn frames. 30 costs 0.56 s of CPU per guest s headless; 20 keeps headroom for slower hosts. 486 costs the same as 386. |
| `dos_tyrian2000` | **486** | **20** | 22.5 / 35 / 37 | 20.0, 222 + 27, 75% | Paced at ~35; at 10 it could not hold that and the game ran slow. 486 costs 22% less host than 386 (166 vs 212 ms per guest s). The only entry with `dos.uop: 'loopfn'` (the µop loop tier, `lib/dos-app.js` `uopSpec`): play -32.5% host CPU on the box, exact (re-notes `dos-tyrian2000.md`). |
| `dos_wolf3d` | 386 | 10 | 37 / 36 / 36 | 10.0, 290 + 23, 69% | Already at its rate; 486 costs 40% more host (742 vs 531 ms at 20). |
| `dos_keen1` | 386 | 10 | 9 / 11 / 9 | 10.0, 71 + 60, 87% | Timer-paced. |
| `dos_jill1` | 386 | 10 | 20 / 18 / 18 | 10.0, 117 + 28, 85% | Timer-paced. |
| `dos_epic_pinball` | 386 | 10 | 36 / 34 / 34 | 10.0, 68 + 30, 90% | Timer-paced. |
| `dos_lemmings` | 386 | 10 | 24 / 26 / 25 | 10.0, 64 + 72, 86% | Timer-paced. |
| `dos_scorch` | 386 | 10 | 8.5 / 8.5 / 8 | 10.0, 410-450 + 66-73, 48-52% (was 8.0-9.2, 760-796 + 64-75, 13-18%) | Calibrates on the CPU; host cost grows with MIPS (0.72 / 1.47 / 2.74 s per guest s). It fell behind even at 10 until fix 17 below. |
| `dos_keen4` | 386 | 10 | 22.5 / 22.5 / 20.4 | 10.0, 157-203 + 60-83, 71-78% | Timer-paced. |
| `dos_cosmo1` | 386 | 10 | 12.7 / 12.7 / 12.6 | 10.0, 87 + 39, 87% | Timer-paced. |
| `dos_duke2` | **486** | **20** | 15.6 / 17.6 / 17.5 | 20.0, 193 + 34, 77% | Could not hold its ~17.5 at 10. 486 costs less than 386 (182 vs 204 ms at 20). |
| `dos_heretic` | **486** | 10 | 13 / 23.4 / 32.7 (15: 17.7) | 10.0, 473 + 23, 50% | DOOM's engine at about twice DOOM's host cost: at 15 Chrome fell behind (14.1, 35%), at 20 too (18.5, 34%). 486 is 10% cheaper than 386. |
| `dos_blakestone` | 386 | 10 | 17.3 / 21.3 / route lost (15: 19.5) | 10.0, 368 + 20, 61% | 15 and 20 add 13% / 23% frames for 55-70% more host. |
| `dos_rott` | **486** | **20** | 10.9 / 19.7 / 31.9 (15: 15; third batch 20: 21, 25: 25) | third batch: 20.0, 287 + 21, 69% (25: 387 + 25, 59%) | Was 15 (14.7, 361 + 29, 61%). Since the speedups 20 costs less than 15 did; 20 matches DOOM's band, and 25 is left for faster hosts. |
| `dos_hexen_demo` | **486** | **15** | 9.3 / 17.9 / 27.1 (15: 13.6) | 14.8, 458 + 26, 52% | At 20 Chrome kept 41% (19.7 held). |
| `dos_duke3d` | **486** | **30** | 5.4 / 14.3 / 21.1 (25: 17.3) | M1 Chrome: 30.0, 623-667 + 14, 32-36% (worst second 19-27%; 25: 512-521 + 14, 47%). Box Chrome: 453 + 16, 53% (10: 267 + 22, 71%) | **Does not boot on a 386** (486-only instructions; stuck at "Loading palette/lookups"). Was 10 at 2.9 achieved (7%) before the Build span-loop work (re-notes/dos-duke3d.md). The game clock is the PIT: Left held for 2 guest s turned 1830 angle units at 10 and 1800 at 25 (box, the view-angle word in memory dumps). |
| `dos_descent` | **486** | **25** | 11.3 / 22.1 / 32.3 (25: 27.3) | box Chrome: 25.0, 313 + 22, 66% (20: 301 + 23, 68%) | 486 costs the same as 386 (117 vs 122 ms per guest s at 10); 25 costs barely more host than 20. |
| `dos_deathrally` | **486** | **40** | 3.1 / 7.6 / 11.2 (40: 16) | M1 Chrome at 25: 150 + 13, 84%. Box Chrome at 40: 40.0, 162 + 14, 82% | Races are cheap for the host (131 ms per guest s at 30 headless). At 10 a race crawled: the first lap took over 48 guest s against 19-27 at 20-40 (different tracks: the menus' fixed key times land on different races), so the race steps per drawn frame and 10 was slow motion; 16 fps stays below the period machines'. |
| `dos_jazz` | 386 | **12** | 62 at 5, 10 and 20 | headless box: 756 ms per guest s at 10, 694 at 5, 1489 at 20 | Paced at ~62. Its host cost hardly follows MIPS (7-13 host MIPS), so fewer MIPS saves little and more is out of reach. The game runs paged (VCPI), so play is on the compiled paged path (fix 30), and the intro reflects ~9600 INT 21h per guest s through DE0C, each flushing the real-mode code cache: ~7.5 s host per guest s there, 1-2 MIPS in M1 Chrome (re-notes `dos-jazz.md`, Host cost). After fix 31 (run `20261213-dos-pagedint`) M1 Chrome held 5 in the intro with 27% spare (6: 5.2 achieved, 10: 4.6). After fix 32 (run `20261213-dos-jazzsys`): box intro 514-595 ms per guest s at 10; M1 Chrome intro at 8: 8.0, 565 + 18, 42% (5: 61%, 10: 27%, 12: 10.7 achieved), ~9.8 changed frames/s against 7 at 5; play 68% spare at 10. So 8. After fix 33 (run `20261213-dos-apps`): M1 Chrome intro at 12: 12.0, 487 + 17, 50% (worst second 562 ms, worst tick 13 ms, no rAF gap over 50 ms, no audio underrun; 8: 343 + 18, 64%), 11 changed frames/s against 9.9; play at 12: 67% (8: 76%). So 12; the intro is still slower than real time. `--cpu=486` reopens the Gameplay Options screen. |
| `dos_quake` | 386 | **15** | 3.2 / 5.7 / 10.2 at 10 / 20 / 25 (15: 4.1) | headless box, compiled paged path (fix 30): 525-581 ms per guest s at 10 (JS blocks on the same box: 3802-3910), 863 at 15, 1166 at 20; 486 the same (597 at 10). M1 Chrome at 15: 15.0, 683 + 12, 30% (20: 19.1 achieved, 864 + 12, 12%; 10: 363 + 13, 62%) | ~22 host MIPS in M1 Chrome, ~18 on the box. Frames follow MIPS. Run `20261212-dos-paged`. After fix 31 (run `20261213-dos-pagedint`): M1 Chrome at 15: 737 + 14, 25%; at 20: 17.6 achieved, 8%; kept at 15. |
| `dos_bass_demo` | 386 | **25** | ~13-14 at 7 to 25 (intro) | headless box, fix 30: 287 ms per guest s at 7 (JS blocks: 2305-2349), 395 / 503 / 621 at 10 / 15 / 20. M1 Chrome at 25: 25.0, 625 + 13, 36% (15: 386 + 12, 60%; 10: 266 + 12, 72%) | ~40 host MIPS in M1 Chrome. The cutscene's progress follows MIPS, so the most that keeps a third of the second spare. After fix 31: 25: 624 + 15, 36%; 35: 874 + 14, 11%; kept at 25. |
| `dos_cc_demo` | 386 | **25** | no changed-frame count (its page flips are not seen) | headless box, fix 30: 337 ms per guest s at 10 (JS blocks: 5051), 450 / 564 / 863 at 15 / 20 / 25. M1 Chrome at 20: 20.0, 494 + 13, 49% | 25 costs half again as much as 20 on the box. After fix 31 (run `20261213-dos-pagedint`) M1 Chrome at 25: 25.0, 507 + 14, 48% (20: 489 + 16, 50%; 30: 608 + 14, 38%), so 25. |
| `dos_daggerfall_demo` | 386 | 10 | 3.4 at 10 | headless box, fix 30: 1925-2654 ms per guest s at 10 (JS blocks: 5194-6216). M1 Chrome at 10: 6.3 achieved, 877 + 12, 11% | Cannot hold 10: ~7 host MIPS in M1 Chrome. Half its time is paged stores through `$pg_write`/`$page_translate` and the renderer's volatile pages in paging-exec.js. After fix 31: M1 Chrome at 10: 6.5 achieved, 883 + 12, 10%; still 10. |

`dos_omf2097` keeps the defaults: no fight has been reached, so there is no
gameplay to measure (re-notes/dos-omf2097.md). In the second batch the
headless arms ran one at a time after a first pass that ran three streams on
the four vCPUs read 20-30% low: compare costs within a column, not across
runs. Keen 4's arms differ from 10 MIPS in where the level loads, not in its
pace.

Faster toy VM tiers do not help these titles. Same fixed work per arm
(attract mode, N dispatches, `run-dos.js`, frame hash checked equal), wall
seconds on the same box:

| Title, work | threaded (the desktop's) | +tree fold hot | +region JIT | +µop | µop-only |
|---|---|---|---|---|---|
| DOOM, 300M, 2 reps | **7.8** / 9.4 | 12.3 / 14.2 | 8.6 / 8.7 (declined: "no covered span") | 10.7 / 10.9 (12 heads, 30% of steps) | 57.5, **different frame** |
| Wolf3D, 150M | **3.9** | 4.7 | 5.3 | 5.2 | 15.8 |
| Scorch, 60M | **5.3** | 7.1 | 5.9 | 6.1 | 70.7 |

Wasm is only 36-67% of these runs' wall; the rest is host work around the
dispatch loop (handbacks, self-modifying-code repair, DOS services), which no
compiled tier removes, and each tier adds its own profiling and build cost.
Scorch's 18% headroom was that: its menus and turns poll through a rewritten
`intr()` stub, ~170k handbacks a guest second, so its fix was the handback
path, not a tier (fix 17: 60M dispatches, same frame, 720,211 -> 413,599
handbacks, 3.72 -> 2.67 s of CPU, median of three on the box).

Which µop JIT levers (registers in locals, stack slots, flags, accessors,
bigger regions, speculation) would help these games, with the hot loops
reviewed and each guard's success rate measured, is in
[toyvm-jit-levers.md](toyvm-jit-levers.md).

Any `mips` change is also a host-capacity question: a page that cannot run
the guest at its speed slows the guest clock, and the sound with it.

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
9. **The PIT counts between dates** (`dos.js` `pitCount`, `setClock(t, at, rate)`).
   Channel 0 used to move only when the slice clock was dated, so it stood
   still for tens of thousands of instructions. The AdLib driver's short wait
   between OPL writes (spin until channel 0 has counted down a little) then
   cost a whole timer period each; Tyrian's music handler made a few hundred
   per interrupt, outran its own period, and the game under it never ran. A
   read is now placed at the dispatch it happens on (`audioNow`), so it is
   still a function of guest work only. The region JIT flushes its deferred
   step charge before any port access, so it reads the same counts: the JIT
   on/off A/B over all nine titles and bench-set-20 is SAME on every row.
10. **Segment loads and far transfers fault** (`emit.js` `$pm_sload_fault`,
   `$pm_code_np`; `decode.js` carries the instruction's own IP). MOV/POP Sreg,
   LDS/LES/LSS/LFS/LGS through a not-present descriptor raise #NP (#SS for
   SS) before anything is written, and far JMP/CALL/RETF to a not-present code
   segment raise #NP, restartable. Borland's RTM creates every NE segment not
   present and loads it from its #NP handler.
11. **LDT selectors are bounded by the LDT** (`$sel_limit`). Every selector
   was checked against the GDT limit, so DPMI16BI's LDT selector 407h (GDT
   limit 3FFh) read as the paragraph 407h and Tyrian's file reads landed at
   linear 4070h.
12. **Protected-mode deliveries the module does not build** (`$fault` posting
   `$pm_req`; `paging-exec.js serviceRequest`; `dos-loop.js pmService`). In
   nonpaged protected mode the module builds only the same-ring, no-error-code
   frame. A ring change (TSS stack), an error code, a task gate, a DPL-refused
   INT n and an outer-ring IRET are now posted to the host and completed by
   the same checked deliver()/iret() paged mode uses; before, they were built
   as if same-ring. HLT at CPL > 0 raises #GP at the HLT, which is how
   DPMI16BI's ring-3 callbacks reach its ring-0 host. `--trace-pm` prints
   each one.
13. **A key on its way satisfies a blocking read** (`dos.js` `waitForKey` /
   `keyOnItsWay`, `dos-loop.js serviceInterrupt`). With an INT 15h hook
   installed, a key reaches the INT 16h queue only through the BIOS IRQ 1
   handler. A program parked in INT 21h AH=08h stopped the session, so the
   IRQ never ran and the key was stranded. The Hexen demo's DOS/4GW
   "Press any key" ignored every key. IRQ 1 is now delivered into the wait
   (a BIOS waits with interrupts on), and the driver and page resume on a
   deferred keystroke, not only a queued one.
14. **INT 10h AH=05h in EGA graphics modes** (`dos.js` `setGraphicsPage`).
   The text-mode page formula (4 KB pages, start in words) put page 1 of
   mode 0Dh at CRTC start 800h, not 2000h. Duke Nukem II's playfield came out
   shifted after its first page flip.
15. **MOV DRn** (`decode.js` 0F 21/0F 23, `emit.js` `mov_dr_r`/`mov_r_dr`).
   The debug registers are plain registers: DR4/DR5 alias DR6/DR7, and DR6
   reads with its reserved bits set. Enabling a breakpoint in DR7 stops
   with `unsupportedSystem`. CWSDPMI (Quake) clears them at startup.
16. **A confined mouse keeps the screen's grid** (`mouse-callback.js`
   `screenInput`, `dos.js` int33 AX=7/8). Arena confines the cursor to each
   yes/no popup with AX=7/8. The host pointer was mapped onto the new
   rectangle, so the whole screen shrank into the popup and a click on
   "Male" chose "Female". The driver now keeps the widest range since the
   last reset (`spanX`/`spanY`) as the grid, maps the pointer through it and
   clamps to the current range, as a real driver clamps a moving cursor.
   Test: `test/test-toyvm-mouse-confine.js`.
17. **Cheaper handbacks** (`dos-loop.js` `entryFor`, `step`, `volatileEntry`;
   `emit.js` `$intfast`). Scorched Earth's menus poll through a rewritten
   `intr()` stub, and each poll left wasm about seven times. Two of those
   exits were generic, and they are gone:
   - **A far return to a block whose jump-table slot was taken.** The table
     is direct-mapped and only a compile writes it, so a block evicted from
     its slot by a later compile missed in wasm on every return. Each miss
     found the block already cached and resumed it without writing the slot
     back. A cache hit now rewrites the slot. Scorch's returns to `110:371d`
     went from about 29,000 handbacks per 20M dispatches to 2.
   - **INT 21h AH=0Bh and INT 33h AX=0Bh** are answered in wasm whenever
     their answer is a constant: no key queued and no auto-key (AL=00h), a
     key queued (AL=FFh), or a mouse that has not moved since the last read
     (CX=DX=0). The host still answers every other case.

   The host side of each remaining handback is cheaper too. The exit-kind
   census is counted under a number and named only when read. The volatile
   memo is keyed on the entry's linear address, not a string per entry, and a
   memo hit no longer copies the compiled words. Scorch, attract mode, 60M
   dispatches: 720,211 handbacks before, 413,599 after, same frame. What was
   left was entry into the rewritten stub paragraph itself, two handbacks per
   poll. Fix 26 removed that (5,091 handbacks).
18. **386 task switches by far JMP and CALL** (`emit.js` `$pm_task_xfer`,
   `task-switch.js` `farTask`/`switchTask`). A far JMP/CALL whose selector
   is an available TSS or a task gate posts `$pm_req`=3 and the host switches
   tasks: JMP clears the old busy bit and writes no backlink, CALL nests
   (backlink, NT, old task stays busy), a busy target is #GP(sel), a gate's
   DPL is checked against max(CPL, RPL). Nonpaged NT IRET (`$pm_req`=4) is
   the same host return. CWSDPMI starts its client with `LTR`; `JMP tss:0`,
   which ended in `386 shutdown: fault delivering #DF`. Also FUCOMPP
   (`DA E9`, `decode.js`), which Quake reaches next. Test:
   `test/test-toyvm-task-jmp.js` (paged and nonpaged, four dispatch variants,
   three tiers).
19. **Paged code runs in blocks** (`paging-exec.js` `step`, `pg_mark` in
   `emit.js`/`paging.js`). Paged mode decoded and ran ONE instruction per JS
   round trip. Now a block of up to 48 straight-line instructions runs per
   call, each behind a `pg_mark` that checkpoints and names it, so a fault
   anywhere rolls back to that instruction exactly as before; register-only
   instructions that cannot fault skip the mark (`UNMARKED_RE`, held to
   `handler-effects.js` by the test). Blocks are cached per address space and
   revalidated on entry against the page walk and the code bytes; a block
   whose last branch returns to its own head loops without a handback, and a
   store into its own code raises `$smc` so the edge refuses. `step` runs
   blocks until the budget is spent. Quake's first two guest seconds: 68 s of
   CPU for 1.3 guest s one instruction at a time, 10.8 s for 2 guest s in
   blocks; the paged guest went from ~0.2 to ~5 host MIPS (laptop, loaded).
   Test: `test/test-toyvm-paged-blocks.js` (a loop rewriting its own
   immediate, a demand #PF mid-block restarted once).
20. **Job and system file tables** (`dos.js` `writeJft`, `syncSft`). Each PSP
   has a JFT at 18h (pointer at 34h, count at 32h) and LoL+4 points at a real
   DOS 4 SFT, rewritten after each INT 21h call that can move a handle.
   DJGPP's `fstat()` reads the JFT byte and the SFT entry directly; with no
   JFT it was EBADF and Quake quit "Error fstating c:/id1/pak0.pak". Test:
   `test/test-toyvm-dos-sft.js`.
21. **IRQ1 and the SB's IRQ 7 follow a remapped PIC** (`dos.js`
   `remappedIrqVector`), as the timer already did. CWSDPMI moves the master
   PIC to 88h and Quake hooks 89h with DPMI 0205; keys went to the BIOS path and the menu never saw one.
   Test: `test/test-toyvm-pic-remap-keyboard.js`.
22. **A 32-bit offset straddling 64K adds, not wraps** (`emit.js` `$off_add`,
   `uop-ref.js`, `uop-ir.js` `lseg`). Death Rally's LZW `lodsw` at
   ESI=1AFFFFh read its high byte from 1A0000h. Test: `test/test-toyvm-off-add32.js`.
23. **Programs start at the header's SP** (`run-dos.js`, `live.js`,
   `checkpoint.js`): an EXE at SP, not SP-2; a .COM at FFFE. Beneath a Steel
   Sky's extender read its segment back as a file handle. Test:
   `test/test-toyvm-entry-stack.js`.
24. **Segment loads in protected mode raise #GP** for a wrong type or
   privilege (`emit.js` `$pm_sload_fault`); BASS's extender reflects
   interrupts through `push cs / pop ss` faults. Test: `test/test-toyvm-sload-gp.js`.
25. **A VCPI server, opt-in** (`vcpi.js`; `dos.vcpi: true` in an entry,
   `--vcpi` on the runners). SMSW reads PE, INT 67h DE00-DE0C, the DE0C
   switch both ways, EMS pages with physical homes, INT 1Ah AH=02 (AH=04 stays
   unanswered: a century sends Borland's 16-bit hosts to error 4004,
   `test/test-toyvm-borland-rtc-route.js`), INT 21h
   AH=34h/5D06h. Test: `test/test-toyvm-vcpi.js`. Jazz Jackrabbit
   (`dos_jazz`) runs on it, with fix 29.
26. **Volatile code runs from wasm** (`emit.js` `$vguard`/`$vbits`,
   `dos-loop.js` `volatileResident`/`volatileClaims`/`volReset`, `isa.js`
   `VOL_CTL`/`VOL_TAB`/`VOL_HEAP`). Before, every entry into a volatile
   paragraph (fix 5) handed back so the host could compile it or reuse a memo
   entry. Now each compile stays in its own heap outside the arena, behind a
   descriptor: the byte ranges it was made from (snapshot plus mask), the
   arena words that hold patched operands, and the code-bit operations the
   host used to do at entry. Up to 8 compiles per entry site. A `$jlook` miss
   (edge, return, indirect, GO_LOOKUP) calls `$vguard`, which compares the
   current bytes with masked i64 loads. On a match it reloads the patched
   operands from guest memory, applies the code bits, empties the shadow
   return stack and returns the entry, all in wasm. Only a miss on all 8
   leaves wasm, to compile. A byte that is only an immediate or a
   displacement of an instruction whose other words decode the same is left
   out of the compare, and its word is reloaded at each entry
   (`volatileClaims`, the same twin/arity test as `repairOperands`). So one
   compile serves every value the Build engine patches into its span
   routines. Shift counts stay compared: noting C0/C1 counts as operands
   moved Duke 3D's frames from guest s38 on (resident on and off alike), so
   that change was dropped. The table is cleared (`volReset`) on promote,
   demote, a benign-patch site, the paging epoch, and a cached compile over
   a paragraph a resident compile left without code bits. Off when paging,
   single-stepping, `--no-cache`, `--no-volatile`, region/tree/spec tiers or a
   watch are on. Switches: `--no-vol-resident`, `--no-vol-operands` (env
   `TOYVM_VOL_RESIDENT=0`, `TOYVM_VOL_OPERANDS=0`).

   Box, alternated arms, same frames in every arm:
   - **Duke 3D E1L1** (guest s63-66): 197,759 handbacks before, 20,663 after.
     Uncached compiles went from 185,594 to 8,486, of which 254 were new
     installs. CPU per guest second (median of 3) went from 3.17 s to 2.91 s
     (s64-66: 3.60 s to 3.29 s). The rest is not handbacks: in both arms the
     window compiles 37.3M words of cached traces (3,953 compiles, 23 arena
     resets), and `compileProgram` plus `decodeOne` are 54% of the window's
     CPU profile.
   - **Scorched Earth**, 60M dispatches: 413,599 handbacks before, 5,091
     after; 2.43 s of CPU before, 1.70 s after.
   - **DOOM** attract mode: 362,550 handbacks before, 358,428 after; CPU
     within noise.
   - **Quake** is paged, so this path is off: no change.

   Test: `test/test-toyvm-vol-resident.js`. It generates a fuzzed guest (patched
   immediates, displacements, shift counts, opcode and ModRM bytes, a loop
   rewriting its own immediate, stores into the block that is running) whose
   output must match `--no-vol-operands`, `--no-vol-resident`,
   `--no-volatile` and `--no-cache`. Set `TOYVM_VOLRES_REF` to another tree's
   `run-dos.js` to compare against that tree too.
27. **A compile links into blocks the cache already holds** (`compile.js`
   `extern`, `dos-loop.js` `externFor`/`dropProgs`). A cached compile walks
   everything reachable from its entry, and it used to decode all of it again
   even where another live program of the same segment already held the
   blocks. In a flat 32-bit program that is most of the program, every time a
   new entry (a return address, an indirect target) missed. The census
   (`dos-app-run.js --compile-census=FILE`, `compile-census.js`) on Duke 3D
   E1L1, guest s63-67: 82% of the 37.3M words compiled were blocks a live
   program already held, and 18% were blocks lost to an arena recycle. The
   duplicates filled the 8 MB arena's recycle point 23 times in 4 guest
   seconds, each recycle threw the hot set away, and 3,679 of the 3,699
   window compiles were re-entries after a recycle. DOOM showed the same 80%
   duplicate share with no recycle at all.

   Now a block head that a live program already holds is not decoded. The
   edge into it gets that program's arena address. This is the block
   `entryFor` would resume at: the block index's block, never at a volatile
   ip, never at a µop head. A traced conditional stops in front of such a head
   rather than copying it. Each link is recorded on the target program
   (`inbound`). When `dropProgs` drops that program, it writes 0 back into
   every live linker's word. A 0 is "look it up in the jump table or hand
   back", which is what any unresolved edge already does, so a stale block is
   never entered. `flush()` now marks its programs dead, so nothing writes
   through them later. Flag liveness treats a linked edge as leaving the
   region (flags live), the same as an unresolved one. `TOYVM_LINK_PROGS=0` is
   the A/B partner.

   Box (4 vCPU x86-64, node 24), base `45ad70e94` against the change,
   whole-run user CPU. Dispatches and frames were identical in every arm:

   | title | run | base | linked |
   |---|---|---|---|
   | Duke 3D | E1L1 route, 67 guest s, window s63-67 | 41.9 s; window 3,953 compiles, 37.3M words, 23 recycles, 11.2 s CPU | 14.9 s; 356 compiles, 10.3K words, 0 recycles, 0.75 s CPU |
   | DOOM | attract, 30 guest s, window s10-30 | 12.0 s; 327K words | 9.8 s; 6.3K words |
   | Quake | attract, 40 guest s (paged) | 66.0 s; 554K words, 1 recycle | 63.0 s; 382K words, 0 recycles |
   | Scorched Earth | 60M dispatches | 1.95 s; 333 KB arena | 2.0 s; 198 KB arena |

   In Duke's window CPU per guest second fell from about 2.8 s to 0.18 s
   (3-rep medians). Handbacks went from 20,663 to 16,415, because the early
   edge/return/indirect exits into recycled code went away. The arena still
   recycles whole when it fills, but none of these titles fills it any more.
   Ten more titles (Wolf3D, Heretic, Descent, ROTT, Raptor, Keen 4, Blake
   Stone, Halloween Harry, Death Rally, Hexen demo; 25 guest s of
   attract each) had the same dispatches and the same frames at s12.5 and s24.5
   in both arms. Where they compiled in the window, compiled words fell 1.3-19x (Heretic 1.8M to 382K,
   Death Rally 760K to 65K). Tyrian 2000 could not be measured: on this tree
   DPMI16BI stops at once with "DPMI error (4004): unrecognized hardware" in
   every arm, base included.

   Test: `test/test-toyvm-link-progs.js`. Eight entry routines reached
   through `call ax` share three routines, and the schedule rewrites a shared
   routine's opcode byte while other programs link into it. The output must
   match `TOYVM_LINK_PROGS=0`, `--no-cache` and `--no-volatile`, and the
   default must link and unlink. With the unlink removed, the test fails.
28. **An INT 33h range outside the grid is a new grid** (`dos.js` int33
   AX=7/8). A range inside the current grid only confines (Arena's popups);
   the old rule kept the widest range since a reset, and Daggerfall, which
   never resets, sets 10..630 then 0..310: its clicks landed at the bottom
   edge. Test: `test/test-toyvm-mouse-confine.js`.
29. **INT 21h AH=48h honours the AH=58h strategy** (`dos.js` `memAlloc`).
   Last fit takes the top of the highest region that fits (the frontier
   counts as a region), best fit the smallest; before, every allocation was
   first fit. Borland's 16-bit DPMI host sets last fit, allocates 0x21D
   paragraphs through INT 31h 0100 and zeroes them; first fit put the block
   right after RTM.000's shrunk block, over RTM's own NE header in its image
   tail, and RTM then walked a zero segment count into #GP at EF:0208 (Jazz
   Jackrabbit). Test: `test/test-toyvm-alloc-strategy.js`.
30. **Paged code runs compiled** (`dos-loop.js` `pagedEntry`/`pagedRun`/
   `runPaged`/`pagedFetch`, `paging.js` TLB and checkpoint, `emit.js`
   `pagedAccess`). Fix 19's JS blocks ran every paged program (Quake's
   CWSDPMI, the C&C and Daggerfall VMMs, BASS, Jazz on VCPI) at ~3-10 host
   MIPS. Now paged code goes through the same `CodeCache` compile as
   everything else, keyed by address space (CR3 plus mode; a CR3 load only
   switches spaces, it flushes nothing), with every code byte and every
   PDE/PTE the fetch walked watched physically. Memory accesses translate
   through a wasm TLB (`PG_TLB`, 4 x 1024 entries by CPL class and access
   kind, generation-flushed on CR3/CR0/A20 changes, INVLPG (decoded now,
   486 only: `0F 01 /7`), any write that
   changes a PDE/PTE, a page newly holding code or tables, and rollback); a
   write entry exists only for plain RAM, so a hit stores straight to memory
   after journaling. Exactness is fix 19's: block heads, port accesses and
   the instruction after one, REP string ops, and at least every 32nd
   instruction take a restart mark (`pg_mark`); a #PF, a fault the module
   posts, INT n and IRET (`$pg_vector`) and a task switch roll back to the
   last mark and `paging-exec.js` replays one block from there and delivers
   it, with the exact error code and CR2. `paging-exec.js` stays as that
   replayer, for instructions it runs alone (CR/DR/segment-table loads,
   far transfers through gates), for RF, and as the oracle the test
   compares against. Also:
   - The undo journal keeps old dwords, not bytes, and is 16 KB:
     Daggerfall's unrolled span stores overran 4 KB from one mark
     (`RuntimeError: unreachable` in `$pg_log` after "Go to Dungeon").
   - The checkpoint is two-tiered: a mark (and each REP iteration) saves
     the register file, the VGA control block's live 0x48 bytes and the ~30
     hot globals; the ~70 cold ones (descriptor
     caches, CRs, IDT/GDT, PIC and mouse state) only after one changed. Every
     `global.set` of a cold global in the module goes through
     `$pg_cset_<name>` (`paging.js` `replayWrites`), which flags the change.
     Saving them all at every mark was 22% of Quake's host time.
   - Stores into paged code are repaired in place like unpaged ones
     (`repairProg` through the program's page map); a physical page dropped
     64 times without a repair (Daggerfall's renderer generates code) turns
     volatile and runs in `paging-exec.js`, which re-checks its bytes per
     block, for as long as the guest stays on it.
   - VCPI mode switches and the IRET back to V86 flush the TLB only, not the
     code cache. Building a paged exception's diagnostic record is lazy.
   - FindFirst/FindNext list each host directory once (`dos.js`
     `hostListing`): Daggerfall spent 40% of its time in `readdir`.
   - Result (headless box, host CPU ms per guest second, run
     `20261212-dos-paged`): Quake 3802-3910 -> 525-581 at 10 MIPS, BASS
     2305-2349 -> 287 at 7, C&C 5051 -> 337 at 10, Daggerfall 5194-6216 ->
     1925-2654 at 10; Jazz went from 1.3 to 4.9 host MIPS on the laptop
     (both before the EMS fix in its re-notes).
     DOOM, Duke3D and Tyrian (no paging) stay within run-to-run noise. The
     speeds table has the new MIPS. Fix 31 moved INT n and IRET into the
     module and thinned the marks.
   `TOYVM_PAGED_COMPILE=0` (or `pagedCompile: false`) restores fix 19's
   path. Test: `test/test-toyvm-paged-compiled.js` (40 random paged programs
   per dispatch variant: stores straddling pages, REP over unmapped pages
   with a #PF handler that maps them, PTE rewrites under live TLB entries,
   aliased frames, code patched through an alias, a remapped code page,
   CR3 reloads, INT n, segment loads before a faulting store, unrolled
   store runs; registers, descriptor caches, flags, the first 512 KB with
   A/D bits, and the exception sequence with error codes and CR2 must equal
   `paging-exec.js` alone; and an INVLPG loop starts a TLB generation per
   INVLPG).
31. **Paged INT n, IRET and faults are delivered in the module** (`emit.js`
   `$pg_deliver`/`$pg_int`/`$pg_iret`, `paging.js` `$pg_head_mark` and
   `$pg_rep_mark`). Fix 30 rolled every INT n, IRET and module-posted fault
   (#GP from HLT at CPL>0 included) back to a mark and replayed it through
   `paging-exec.js`. Now a compiled slice delivers them itself, the same way
   `paging-exec.js` `deliver()`/`iret()` do: IDT gate type and DPL (software
   INT only), the inner stack from the TSS, the V86 frame and segment zeroing,
   the error code for vectors 8 and 10-14, RF in the frame of a fault,
   accessed bits, null data selectors after an outward IRET. A gate it does
   not take (task gate, not-present, bad stack) still goes the old way,
   and a delivery that changes V86/user class ends the slice. `paging-exec.js`
   keeps its own copy and stays the oracle (it switches the module's off for
   its slices, and so does an exception tracer). `TOYVM_PAGED_INT=0` restores
   the replay. Also:
   - Block heads other than a program's entry mark only every 8th time
     (`pg_head`, `TOYVM_PAGED_HEAD_EVERY`, `TOYVM_PAGED_HEADS=0` for every
     head), or when the journal is a quarter full; a rollback then replays
     up to that many blocks. A head whose first instruction needs its own
     mark (a REP, a port access) is a full mark: without that, a #PF after a
     REP's mid-run checkpoint rolled back to an older mark with the REP's
     registers half counted down, and BASS's demand pager mapped the wrong
     page and exited at 0.5 guest s (CR2 0x10040000 vs 0x100650c8 on replay).
     A second way to resume at the wrong ip: a fault before the slice's
     first mark named the previous slice's insn ip; the entry checkpoint now
     names its own (`pg_set_insn_ip`). An earlier try at sparse marks broke
     CWSDPMI's TSS switch (resume 2b6d vs 2b78), a wrong-ip replay of this
     kind; with both fixed Quake's ~150 task switches per guest s replay
     exactly into gameplay (not re-run on that exact build to pin which).
   - In a compiled slice a REP checkpoints when the journal is a quarter
     full, not every iteration (`$pg_rep_sparse`; `TOYVM_PAGED_REP_SPARSE=0`
     for every iteration). The oracle still commits every iteration, so a
     fault's frame shows the finished ones done, as on a 386.
   - Result (headless box, host CPU ms per guest s, 3 reps against fix 30,
     run `20261213-dos-pagedint`): Quake 256-258 -> 243-249 at 10, BASS
     123-124 -> 99-101 at 7, Jazz's intro 1085-1092 -> 852-868, C&C (2
     reps) 159-164 -> 137-140; Daggerfall flips between ~860 and ~1370 run
     to run in every arm, so no change shows. In 30 guest s Daggerfall's
     replays fell from 77015 to 1706, Jazz's in 12 s from 114241 to 113.
     DOOM, Duke3D, Tyrian (instructions:u, 2 reps): -0.45%, -0.46%, +0.9%,
     noise. Sparse REP checkpoints measured neutral on the box. Left:
     Daggerfall's paged stores (`$pg_write`, `$page_translate`) and its
     volatile renderer pages; Jazz's intro still runs ~9,400 slices a guest
     s in `paging-exec.js`, nearly all at one system instruction in the DE0C
     switch path (`refused 20:1a81`), and hands back ~90,000 times a guest s.
   Test: `test/test-toyvm-paged-compiled.js` now also runs ring-3 code
   reached by IRETD through a TSS (LTR), DPL-3 trap and interrupt gates, a
   not-present gate (#NP with its error code) and HLT at CPL 3 (#GP),
   handlers that hash the error code and saved EFLAGS (RF) into memory, a REP
   first in its block, and asserts INT n, IRET and faults were delivered in
   the module; dropping RF, the error code, the TSS stack, the outward null
   selector or the REP head mark each fails it.
32. **CLTS is compiled; a paged INT/IRET that changes ring or V86 stays in
   the slice; the EMS sync is a compare** (`emit.js` `clts`, `hlt`,
   `$pg_classed`, `$mem_same`; `dos-loop.js` `spaceId`/`pagedFetch`;
   `dos.js` `emsSettled`). Jazz's `refused 20:1a81` was CLTS (`0f 06`) in
   the Borland DPMI host's PM->V86 path (`mov ax,a8; mov ds,ax; clts; mov
   eax,de0c; call far es:[616]` to the VCPI entry, a HLT at 80:1).
   `paging-exec.js` refused it as a system instruction, so every DE0C round
   trip (~9,400 a guest s in the intro) ran a JS slice. Now it compiles
   with its own mark (`TOYVM_PAGED_CLTS=0` refuses it again); under paging,
   CPL>0 or V86 posts #GP from the module. `handback-seq.js` (a
   `dos-app-run.js --hook`) printed the round trip step by step: 13 steps
   and 9 slices before, 6 and 3 after. Two more things fell out of it:
   - A delivery or IRET that moves between supervisor, user and V86 code
     ended the slice (fix 31's result 2), because a compiled block's
     jump-table key includes its address space. The space id is now the
     paging group (cr3, cr0 bits) times 4 plus that class (0 supervisor, 1
     user, 3 V86), so the module can switch class itself: `$pg_classed`
     rewrites `$jspace`'s low bits and clears the shadow return stack,
     and the next lookup finds the right block (`TOYVM_PAGED_SPACESW=0`
     for the old stop; `pg_wspace` counts switches). RF/TF/IRQ stops
     still stop.
   - HLT's #GP-at-CPL-3 path ended the whole slice even when the
     handler's block was in the jump table (`GO_LOOKUP` then `(return)`,
     which in the tail-call build returns out of the run). Fix-31 bug.
   - `emsSync` ran twice per DE0C round trip and compared plus copied
     64KB each time: 20% of the intro's host profile. In 226K syncs over
     12 guest s, 81 saw a change. `emsSettled` asks the module
     (`mem_same`, i64 compare) whether each mapped frame page already
     equals its home; if all do it only levels the clean copies (it must:
     both sides may have written the same bytes, and a stale clean byte
     would later send an older window value home over a newer
     protected-mode write; the new ems-sync group pins that). 1.2% now.
   - Result, 12 guest s of Jazz intro at 10 MIPS (laptop smoke): handbacks
     919,580 -> 323,001, `paging-exec.js` slices 112,661 -> 4. Box (host CPU
     ms per guest s, 3 reps interleaved, run `20261213-dos-jazzsys`): Jazz
     intro 772-876 -> 514-595 (with `TOYVM_PAGED_SPACESW=0`: 602-672), Jazz
     gameplay 189-216 -> 185-206, Quake 215-249 -> 213-256, BASS 85-94 ->
     91-97, C&C 114-124 -> 114-121; every frame identical across arms.
     M1 Chrome intro: 5 MIPS 716 -> 373 ms guest per s; Jazz is now 8.
     Left in the intro: int 67 DE0C and INT 21h 42h reflection are still
     host services (~100K handbacks each in 12 s).
   Test: `test/test-toyvm-paged-compiled.js` adds bare CLTS, CLTS after
   setting TS, CLTS at CPL 3 (#GP), cr0 in the compared state, and a
   micro check that 8 ring-3 HELPER calls through a #GP handler run in 9
   slices with space switching and 65 without (dropping the class switch,
   the HLT fix, or giving a wrong class each fails it).
   `test/test-toyvm-ems-sync.js` runs every group on the dword loop and on
   a module's `mem_same`.
33. **The VCPI switch and INT 21h lseek in wasm; translation-only TLB
   entries** (2026-12-13, dos-vcpi). What fix 32 left in Jazz: each
   reflected INT 21h was a PM far call to the server's HLT (DE0C to V86),
   the V86 INT 21h, and INT 67h DE0C back, three host services.
   - `isa.js` `VCPI_CTL` (before `DEC_END`) holds what the host owns and
     refreshes before each slice (`dos.js` `fastPrepare`, read back by
     `fastCollect`): EMS frame state with clean copies at `VCPI_CLEAN`,
     the saved real-mode GDTR/IDTR, up to 16 named paged spaces, 32 file
     handles (flags, size, pos, SFT entry) and the last fast call's saved
     registers.
   - `emit.js` `$vcpi_pm_entry` (HLT at `VCPI_SERVER_CODE` from PM) and
     `$vcpi_int` (INT 67h DE0C from V86) do the switch exactly as
     `vcpi.js` does: descriptor loads, TSS busy bit, CR3/space switch,
     EMS leveling. Anything off the plain path (a frame page the host
     owns, an unnamed space, a fault) declines to the JS path, which stays
     the oracle. `$lseek_fast` answers AH=42h for a plain handle from
     `$intfast` (bit 32) and `$stub_fast` serves it when it arrives by a
     far transfer to the INT 21h stub (`$jlook` miss); it declines when an
     IRQ is owed.
   - `paging-exec.js` turns the switch off (`set_vcpi_fast 0`) inside its
     JS blocks; `dos-loop.js` runs VCPI sessions through `runPaged`.
     `TOYVM_VCPI_FAST=0` / `TOYVM_FAST_SEEK=0`, `run-dos.js`
     `--no-vcpi-fast` / `--no-fast-seek` turn each off.
   - `xmsAlloc` sorted every live block on each 4K VCPI page alloc. Page
     allocs now walk from a low-water mark (`xmsPageFit`), valid while
     `xmsGen` (bumped by every free) and the block/page/home sets are
     unchanged; the sorted first fit stays as `xmsAllocSorted`.
   - `paging.js`: a page that cannot take a TLB write entry (page table,
     compiled code, MMIO) still caches its translation, tagged bit 11
     (`TLB_SLOW`), so `$pg_xlate` hits it and only the store slow path
     runs; `$tlb_flush` wraps the generation at 2047. `$pg_write` has a
     one-page path for plain RAM with no flags outside the executing JS
     block's code range (log, store, return). Daggerfall's frames are
     identical; its guest timing moves by a few handbacks (the restart
     journal fills differently), so its frame log differs in 6 of ~600
     lines.
   - `dos-app-run.js --frame-log=FILE` writes "guest-s hash" per changed
     70 Hz sample, for pace comparisons across MIPS (BASS, Jazz, C&C,
     Descent; see their re-notes).
   - Result, box, host CPU ms per guest s, 3 reps interleaved (medians;
     run `20261213-dos-vcpi`, `box/out*/table.txt`). Base 823961563 vs
     VCPI/lseek/xms: Jazz intro 498 -> 352 (-29%, every rep below every
     base rep), Jazz gameplay 170 -> 184, Quake 409 -> 388, BASS 263 ->
     268, C&C 299 -> 299 (all four inside each other's rep range).
     VCPI/lseek vs + TLB change: Jazz intro 380 -> 303, gameplay 175 ->
     165, Quake 455 -> 461, BASS 293 -> 325, C&C 312 -> 322 (ranges
     overlap); Daggerfall is bimodal run to run on both sides (887-2200
     vs 966-3225), so no verdict there. Guards, `perf stat
     instructions:u`, whole process, 2 reps: DOOM 105.6G -> 107.2G
     (+1.4%), Duke3D 439.2G -> 443.4G (+1.0%), Tyrian 94.4G -> 95.2G
     (+0.8%), none of them VCPI titles; see "Guard cost" below for the
     cause and the fix. x86-64 and arm64 native
     (V8, SpiderMonkey): run dir `box/native*`, `native-arm64/`; the
     `$jlook` hit path is unchanged, the new code sits after its miss
     branch. M1 Chrome, Jazz intro at 8 MIPS: 565 -> 412 ms per s (56%
     spare).
   Tests: `test/test-toyvm-vcpi.js` runs 300 PM->V86->PM INT 21h round
   trips (lseek on a real file plus a write) fast and host-only on both
   backends: same memory, checksum and INT 67h count, fast handbacks
   under a third of host (386 vs 1216); a skewed file position or EMS home
   in `fastPrepare` fails it. `test/test-toyvm-fast-seek.js`: 9600 seeks
   and reads, same output, 9599 answered in wasm.
   `test/test-toyvm-xms-page-fit.js`: 20 seeds x 3000 random allocs/frees
   against the sorted oracle; a missing `xmsGen` bump fails it.
   - Guard cost (2026-12-13, dos-guardcost; run `20261213-dos-guardcost`).
     The +1.0..1.6% `instructions:u` in DOOM, Duke3D and Tyrian was host
     JS that ran on every slice (every handback, ~2.7K-12K a guest
     second), not wasm: `step()` armed the lseek path for every
     program, so each slice ran `fastPrepare` (the file table, EMS frame
     state and the paged-space keys, parsed from their strings, copied
     into `VCPI_CTL`), three `vcpi_take` calls and a `get_cr0`, and it
     called `require('./paging-exec')` to read a hook. Box arms, 5 reps
     interleaved, median vs base 0fde80e0a^: main +1.09 / +0.98 /
     +1.14% (DOOM / Duke3D / Tyrian); main with both fast paths disarmed
     by environment +0.53 / +0.25 / +0.34%; main with only the wasm
     changes below +1.03 / +0.66 / +1.10%. So the wasm side was never
     the cost. The x86-64 and arm64 hit path of `$jlook` was already
     identical to base; V8 inlines the miss path into it either way.
     Fix: the lseek path is armed only for `SEEK_WARM` (64) slices after the
     last INT 21h AH=42h (`machine.seeks`, which the host handler and
     `fastCollect` both count), so programs that seek rarely do no
     per-slice preparation. A VCPI client is armed as before. The
     paging-exec hooks are required once (`pagingHooks()`). The spaces
     rows are rewritten only when `CodeCache.spacesGen` changes, with a
     stamp at `VCPI_CTL+52` so a restored checkpoint still rewrites them.
     `fastCollect` makes one `vcpi_take(3)` call when nothing happened,
     and `get_cr0` is read only when VCPI is armed. In wasm, `int_imm`
     calls `$vcpi_int` only for vector 67h, and `$jlook`'s miss moved
     to `$jlook_miss`. `$jlook` size, base / main / fix: x86-64 V8
     256 / 640 / 512 B, SpiderMonkey 223 / 319 / 198 B; arm64 V8 256 /
     608 / 512 B, SpiderMonkey 280 / 384 / 256 B (`native-x64/`,
     `native/`).
     Result, second interleaved set of 5 reps with `SEEK_WARM` 512: DOOM
     -0.30%, Duke3D +0.31%, Tyrian +0.57% vs base, while main was +1.60 /
     +1.25 / +1.34%. Base alone varies by up to 1.2% between reps, so
     Tyrian got a third set. Pooled over 10 runs it is +0.23% with 512;
     with 64 it is -0.07% (5 runs, 3rd set). Startup (1 guest second)
     costs the same in every arm (~20.2G). Jazz keeps its win:
     instructions -24.2% vs base in both main and the fix, and intro
     host CPU per guest second (median of 3) is base 1090, main 606, fix
     577 ms. Changing 512 to 64 leaves Jazz the same (364.18G vs 364.10G,
     intro 530 vs 489 ms).

Tests: `test/test-dos-app-spec.js` (registry, spec, fit, script, routing),
`test/test-toyvm-dos-keyboard-chain.js` (fixes 1-4, with a real INT 9 hook
guest), and `test/test-toyvm-volatile-memo.js` (fix 5; a stale reuse would
give the wrong sums), `test/test-toyvm-pic-isr.js` (fix 6), `test/test-toyvm-exec-stale-code.js`
(fix 8; two children at one PSP), `test/test-toyvm-seed-files.js`
(`dos.config` seeding, and DOOM's `DEFAULT.CFG` naming the card the VM has),
`test/test-toyvm-pit-inslice.js` (fix 9; sixteen latched reads with interrupts
off count down, identically run to run) and `test/test-toyvm-pm-np-ldt.js`
(fixes 10-12; an LDT selector past the GDT limit, #NP with its error code
delivered by the host, the MOV restarted), `test/test-toyvm-key-wait-irq.js`
(fix 13; AH=08h with INT 15h hooked takes a key pressed after it blocked) and
`test/test-toyvm-int10-page-dr.js` (fixes 14-15) and
`test/test-toyvm-handback-cheap.js` (fix 17; 20,000 far returns into an
evicted slot take 18 handbacks, not 20,013; the INT 21h/33h AH/AX=0Bh answers
from wasm write the same register checksum as `--no-int-fast`, with and
without a key queued), `test/test-toyvm-vol-resident.js` (fix 26; a wrong
guard or operand claim gives different sums than `--no-cache`).

`dos-app-run.js` also gained `--trace-io[=ports]` and `--trace-int[=vectors]`
(with `--trace-from=SECONDS`), and records the CRTC geometry (start, stride,
split row) with each `png:` in `--json`. `--exits-from=S` prints why the
guest left wasm from guest second S on: handback kinds, the volatile-code
counters and the busiest early-exit sites. It also prints the resident
counters (fix 26), the window's compiles and compiled words, and why stores
into cached code were not repaired in place (`repairWhy`). Every `perSecond`
row in `--json` carries its handbacks.
