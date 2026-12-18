# Hellbender Trial (Terminal Reality / Microsoft, 1996)

App `hellbender_trial` (candidate `hellbender-trial`, localOnly), trial
version 1.02. Registered 0b50d6ea1. `HELLBNDX.EXE` is an MFC app that statically
imports `SMACKW32.DLL` and COMCTL32 and also references DDRAW, `DISPDIB.DLL`
and WinG.

**The licence forbids reverse engineering or disassembly**, so everything
here comes from API traces and runtime behaviour. Keep it that way.

## Licence

README.DOC section A: "Reproduction and/or redistribution of this trial
version is permitted for non-commercial, personal, and testing purposes
only." (Plus the no-reverse-engineering clause.)

## Install layout

archive.org `Hellbender_1020`, `heltrial.zip` (SHA-1 `175117d9…`), holding
`heltrial.exe`, an IExpress package that `7z x` opens. `HELLINST.INF` copies
`HELLBNDX.EXE`, `.HLP`, `SMACKW32.DLL` and `README.DOC` to the install dir and
the PODs, `HELLBNDX.INI`/`.INF` and the three DirectPlay DLLs to
**`<install dir>\System`**. The game reads `.\system\hellbndx.ini` and opens
`system\startupx.pod` / `system\gamex.pod`; in a flat tree it shows
"Insert Hellbender CD into the installation CD-ROM drive." The manifest's
`copyFile` steps rebuild that layout.

`HELLBNDX.INI` ships `useDirect3D=0`, so the registered route is the software
renderer. `[Control]` keys are scan codes (up 72, down 80, left 75, right 77,
fire 57 = space, weapon 33).

## Route (headless, `--batch-size=50000`)

1. Quick Configuration dialog by b100. Click **New Game** (368,302) at b200.
2. A ship-schematic loading screen; its bar is full by about b600, then it
   waits.
3. A key or click (space at 700, click at 800, Enter at 900) starts the first
   mission: a cockpit view down a canyon, with radar and HUD. Holding Left
   (b1100-1250) banks the craft.

Evidence: `scratch/runs/20261011T0715Z-hellbender_trial-gameplay-claude1863`.

## Quick Configuration (2026-10-11, w5)

Evidence: `scratch/runs/20261011T0830Z-hellbender_trial-quickconfig-w5`.

- **Background artwork: fixed.**
  - The dialog is an MFC CDialog. AfxWndProc subclasses it and hands
    WM_PAINT back to DefDlgProc with `CallWindowProcA`.
  - The game draws its 560x420 art in its own WM_ERASEBKGND: one
    `BitBlt` of 554x393 `SRCCOPY`.
  - Our native DefDlgProc WM_PAINT filled COLOR_BTNFACE itself, without
    sending WM_ERASEBKGND to the window's current wndproc, so the top half
    stayed grey.
  - It now sends the erase through the subclass, falling back to the fill
    when the subclass returns 0. Test: `test-dialog-subclass-erase.js`.
- **Magenta button corners: not an emulator bug, as far as runtime evidence
  goes.**
  - Each button is `BitBlt` `SRCCOPY` of 132x40 from a 132x160 8-bit DIB
    section into the WM_DRAWITEM DC.
  - The corner pixels are index 0xCC (204). `--trace-api-mem` shows every
    colour table the game passes to `SetDIBColorTable` keeps entry 204 =
    RGB(255,0,255), as does the `CreatePalette` LOGPALETTE.
  - The game calls no SetWindowRgn, mask blit, TransparentBlt or
    region/clip API on the dialog.
  - It looks the same with `desktopColorDepth: 8`. There the game does take
    its palette-device branch: `ResizePalette(256)` plus `SetPaletteEntries`
    from the system palette, instead of `ResizePalette(0)` on our 32-bpp
    desktop.
  - That 8-bit desktop also drew a worse title bar, so it is not
    registered.
  - The `GetSysColor` calls are MFC's startup colour cache, not a key
    replacement.

## Open
- **Idle repaint flood.** The dialog `InvalidateRect`s hwnd 0x10016 and loops
  on PeekMessage: about 37M API calls over 1500 idle batches.
- Not looked at: the Direct3D renderer (`useDirect3D=1`), DISPDIB / WinG
  use, sound, the browser.

## First browser flight (2026-12-12, worker 3928)

Fresh published main `34a1d52707eafc738891c79f4085f102c69bec0f`, including
FPU merge `852d99043`, worker retirement `fb68d0cdf` and GetQueueStatus
`34a1d5270`; loaded module SHA-256
`f7b6c006aa74b60e3d61e312848056b8029d731e2c3811664c870044eb00e265`.
This is distinct from the older `b72c` module. Foreign working-tree changes
were excluded by a committed-byte read view and served hashes were retained.

The original registered localOnly app now has a browser observation: default
Worker backend, deadline clock, app-default software renderer and original
`System/HELLBNDX.INI` (`useDirect3D=0`). AudioContext was running at 11025 Hz;
this verifies the audio runtime, not subjective sound quality. No settings,
clock, CD state, guest code or licence agreement were changed. Nine missing
files were recovered from exact `heltrial.zip` SHA-1
`175117d9483b7e1ca31b3013320939edd8bd9dc1`; both surviving files matched and
all eleven required installed originals remained unchanged. The existing
manifest and original installed/System layout were preserved; no installer ran.

Visible route: Quick Configuration -> New Game -> original ship schematic
with full loading bar -> Enter (no immediate visible advance) -> click ->
first canyon cockpit. Exactly one ArrowLeft press/release followed. The
703 ms harness interval (trusted browser event interval about 705 ms) changed
renderer key state `0 -> 32769 -> 0`, visibly turned the canyon and deflected
the cockpit hand left. The immediate baseline, response and two short released
captures are retained. The queue drained to zero while Left stayed released;
the last released observation was about 805 ms after the release-state sample.
Then Stop: guest memory released, no memory pin, browser exit 0 with both
stdout/stderr EOF, native supervisor exit 0 with no tracked leaks, local server
and temporary profile removed. No firing, further mission route or second
control pulse was attempted. No generic blocker reproduced, so no emulator fix
or RED/GREEN claim is warranted.

Node 24 full locked build and LoadPE caller gate passed, as did focused
DirectInput granularity, terminal Stop and forced-retirement checks. Browser
screenshots, exact source/module/served pins, original hashes, API/input logs
and cleanup receipts are in
`scratch/runs/hellbender-browser-first-flight-runtime-fix-20261212T3928/`.
The early capture named `first-canyon-cockpit.png` still shows the loading
screen; `canyon-after-load.png` is the first verified cockpit. No performance
claim follows from the earlier idle repaint observation. Remote CI is recorded
separately in the run; local checks do not establish remote CI success.

## Owned flight, firing incomplete (2026-12-18, worker 8624)

One fresh original browser scope used published main
`8c3c0e210848c3cd1b2794ad1ee9d547d4dfabb6`, canonical module SHA-256
`eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
All 162 compiler inputs, compiler/build fingerprints and region map matched
the retained canonical build. The committed read view excluded foreign WIP.
The local `heltrial.zip` matched exact SHA-1
`175117d9483b7e1ca31b3013320939edd8bd9dc1`; all eleven registered installed
files were compared directly with its originals. Seven existing files matched;
only four missing DLLs were restored. The manifest and original INI were
unchanged. No installer, config/CD/audio/clock/quality change, guest disassembly,
memory dump or patch was used. This was original-game emulator compatibility
work using UI and ordinary host observations only.

Quick Configuration -> New Game -> full-bar ship schematic -> Enter -> click
reached the actual canyon cockpit. Trusted, paired X throttle, Down climb and
Left turn inputs visibly changed the throttle indicator, terrain and cockpit
hand; HUD target distance went 431 -> 422 -> 380 -> 192, subsequently 65.
Actual DOM hold intervals were approximately 1266, 774 and 829 ms. The held
Left frame shows the hand deflected left; the released frame recenters it.
These observations support owned flight/control response, not mission completion.

The selected Vulcan weapon displayed infinite ammo. Pressing `1` did not
visibly select a finite-ammo weapon. By the Space firing capture the game
showed **Retry Mission (Y/N)**: firing, ammo consumption and enemy consequence
remain **unproved**. No death cause is established. An incoming SIGTERM then
closed the native supervisor at 23:16:16 UTC, before its 23:28:13 deadline.
The sender is unknown; the disk guard did not trigger (minimum 1,886,953,472 B).
A planned ordinary retry was refused locally after closure, without endpoint
contact or input dispatch. No restart followed. **Normal mission exit/Quit
was not reached.** No public API defect or emulator repair was established.

Chrome exited 0 with both pipe EOFs, the profile was removed, and native
supervision reported no leaks. Explicit guest/render/audio retirement
acknowledgments are unknown after interruption. Evidence and closure checks:
`scratch/runs/hellbender-owned-flight-8624-20261218/`. Performance preparation
is **UNREADY**: no gameplay snapshot, verified restore, WARP or CPU measurement;
see [the recipe note](../perf/recipes/hellbender_trial/owned-flight-8624/README.md).
The next blocker is an uninterrupted owned firing/consequence and normal Quit
route; this scope cannot establish either from ACKs or the retry screen.
