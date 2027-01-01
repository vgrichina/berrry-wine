# Icy Tower v1.3.1

Local app ids `icy_tower` and `icy_tower_installer`. The pinned original
installer is `test/binaries/candidates/icy-tower/icytower13_install.exe`; the
optional installed browser payload is beneath that directory at `installed/`
and remains gitignored.

## Provenance and distribution terms

- Archive page: <https://archive.org/details/Icy_Tower>.
- Archive package SHA-1: `21aa4fb949c5f0718a59f922df6ad644a80e6715`.
- Installer SHA-256:
  `e8a6ddc8a11d49b1e68484f725afc9204d9d15e0bf6cf90f0b14f0d1c9d24302`.
- Installed `icytower13.exe` SHA-256:
  `e139648070ec1de00c7cbb135db664dd725c1cdb6d2ecad3108b8b9f906cf4de`.

The installed readme says the game is freeware and encourages distribution in
its original form. It requires proper credit to Free Lunch Design and a link to
the project site, and prohibits inclusion in commercial compilations or other
commercial packages without author permission. Public packaging must preserve
those conditions. The extracted browser fixture remains local because it is not
the original distribution form.

## Native installer path

The 2.6 MB package is a bootstrap. It writes a 658 KB Inno Setup child beneath
`C:\windows\temp` and launches it with an `/SL4` argument tied to the original
package. `test/test-icy-tower-candidate.js` runs the unchanged bootstrap with
`--capture-launch`, then runs the captured child with that exact argument while
mounting the original installer at its guest path.

All extraction therefore happens inside Wine-Assembly. The host receives the
installed VFS only after the wizard runs; the test then verifies the exact game
hash and the distribution text in the installed readme.

This older Inno build retains the button renderer title `Next >` on its Ready
page even after painting it as **Install**. The test detects the Ready page and
delivers a physical click to that persistent button. Directly invoking the
button procedure from control-channel evaluation would lose the installer
continuation when extraction yields.

Set `PREPARE_ICY_TOWER_DEBUG_WEB=1` while running the test to copy the
emulator-installed payload to the ignored `installed/` directory and generate
its `.wine-assembly-browser.json` manifest.

## Frozen gameplay route

```bash
node test/test-icy-tower-candidate.js
```

Both phases use the stdin control channel. Gameplay remains frozen between
short explicit step bursts, so waiting for the driver consumes no emulator CPU.
After the 640x480 title menu renders, the test presses the documented Space key
to select **Start Game**, captures the first tower frame, holds Right, and
captures Harold at his new position. Both frames must contain the indexed game
art and differ by more than 1,000 pixels.

Screenshots are written to `build/icy-tower-candidate/`: the installer finish
page, title menu, and two gameplay frames.

## Ordinary browser first control (2026-12-12, IcyTower4028)

Published main `ca73bcb33fce8144a2ca31f31c33502c218ee16f`, module SHA-256
`15e402e167df8ecada420eb8470e6733d8790f7cd0b5da3752a8f9bdddf005b3`,
reached the title and first tower through the registered `icy_tower` browser
launcher. This was a continuously running Chromium Worker session, with the
default deadline clock, registered renderer and running 44,100 Hz audio
context. The launcher used `?candidates&debug` to expose its ordinary Launch
button; no clock, capacity, audio, renderer or game-settings override was used.
This establishes a browser route independently of the frozen CLI test above.

Two balanced Space pulses were issued while the title was visible, with an
ordinary title-bar activation between them. The immediate post-key captures
still show the title; a later capture establishes the first tower. Consequently
the evidence does not identify which pulse selected Start Game or establish
transition latency. No Space was issued after the tower was observed.
One Right down/up pair lasted 196.52 ms in trusted DOM events. Harold's visible
blue-hat centroid moved from x=230.48 to x=249.87 at the release capture, then
to x=271.87 in the persistent response capture 296.82 ms after keyup. A separate
470x350 wall/platform region was RGB-identical across all four movement
captures. Harold remained on the starting floor, with floor zero visible.
The host was stopped immediately after that capture: memory released, no
pinned memory, browser exit zero with both output pipes at EOF, temporary
profile removed. No jump, climb, score route, replay or performance run followed.

The exact archive SHA-1 and both executable SHA-256 pins above were verified.
Missing-only extraction recovered 23 packaged files and preserved seven
matching original survivors. The surviving uninstall data was left alone.
The manifest contains the packaged originals; browser writes stayed in fresh
in-memory VFS/registry state and a temporary browser profile. Extraction used
`unar` and `innoextract`, not installer execution: this is **not native installer
proof**. No installer wizard or new EULA acceptance was exercised.

Limits and failures are retained. The first browser scope exited during
startup because the evidence HTTP helper omitted the existing ignored common
`msvcrt.dll`; it was closed before a separate fresh scope served that unchanged,
pinned dependency. Its memory-release state was not observed. Initial 7z RAR
extraction and a compile-helper output-property assumption also failed before
runtime and were corrected. A diagnostic CDP attachment temporarily changed
the viewport; named movement screenshots use the owning driver's viewport.
Brief built-in API logging was restored before movement. None of these is
claimed as an emulator defect, and no production fix or RED/GREEN repair is
claimed. The locked Node 24 full build reproduced the tested module; browser
Worker input-focus, exclusive-touch geometry, terminal Stop, audio-worklet
release and LoadPE caller checks passed.

Evidence, source/module/original pins, input checks, failures and closure:
`scratch/runs/icy-tower-browser-first-control-runtime-fix-20261212T4028/`.

## First ordinary browser jump and platform landing (2026-12-13, IcyPlatform5344)

One default-browser `icy_tower` run established a jump and a released landing
on the first platform above the starting floor. The installed original readme
documents Space for title selection/jump and Left/Right for movement. After
ordinary title activation, one balanced Space pulse selected Start Game; the
tower was observed with Harold neutral on the starting floor. One Right hold
lasted 304.55 ms in trusted DOM events, followed by one Space pulse of 182.22 ms.
No second gameplay jump or direction hold was used.

The jump-release capture shows Harold airborne, with his feet just above the
first platform. Two subsequent released captures show his standing pose on
that platform, about 75 screen pixels above the starting floor, with floor 1
and score 10 displayed. A 170x260 wall/platform region is RGB-identical across
the neutral, movement, airborne and settle captures; Harold's 45x62 crop is
RGB-identical in the two released settle captures. Stop followed the first
reviewed landing, with no further gameplay input. These sparse captures do not
measure the apex, continuous trajectory or physics fidelity. The dark/gray
presentation and duplicate HUD bands are retained; rendering fidelity, audio
fidelity, full playability and performance are not established.

Tested source was the read-only published Git view
`b91994b2ae27f2f1019be7db28933bfd396ac23a`, with canonical module SHA-256
`e81ee2e810c060880512b137a1c30b3d496b0c130eb16652465c5b9214936190`.
All 160 compiler inputs and 278 served responses were checked. Foreign/frozen
worktree changes were excluded without rewriting shared source. The registered
Worker used 512 MiB, the default deadline clock, audio/rendering/optimizers and
`defaultViewport:null`; writes remained in private VFS/profile state. All 31
retained packaged/common-CRT file pins, the manifest and both executable pins
matched before/after. The archive itself is absent now; its SHA-1 validation
belongs to run4028. No download, extraction, installer or historical frozen CLI
candidate continuation was used.

The single primary scope closed in approximately 103.4 seconds within its fixed
720-second primary plus 30-second cleanup bound. Stop released memory without
pinning; native, Chrome, actual outer terminal and lock waits returned zero,
Chrome output pipes reached EOF, server/profile closed, and all 44 recorded
process identities were absent. Slot 1 was released. The initially incorrect
offline compiler-input verifier omitted `src/`; it was corrected and all inputs
passed without another runtime. An early observation was locally refused before
readiness and sent no command. No emulator RED or code repair is claimed.
LoadPE caller checking passed; this notes-only change needed no full build.

Evidence: `scratch/runs/icy-tower-browser-first-platform-20261213T5344/`.

## Dark gray and repeated score band investigation, 2026-12-13 (5356)

**Rendering divergence established; repair not qualified or published.** The
retained healthy 5344 first-platform frame is a baseline, not a Windows oracle.
This task examined the original guest's surface bytes and palette only to learn
what this Windows 98 emulator must implement for correct rendering. It did not
repeat the jump route, modify game/media/config/save files, or use Wine, a
Windows reference, Internet screenshots, substitutions or new distribution terms.
The shipped readme, retained media/source pins and earlier 4028 notes supplied
provenance; color expectations below come from actual indexed pixels and their
attached palette.

One fresh diagnostic reached the ordinary neutral tower, score 0. Existing
DirectDraw API/dx tracing and the existing default-off host fallback observer
were sufficient; no production diagnostic framework was added. The retained
3,000 API records contain NORMAL cooperative setup, primary/offscreen creation,
CreatePalette/SetPalette/SetEntries, Lock/Unlock and GetDC/ReleaseDC. No Blt/Flip
occurs within that retained prefix; the trace cap prevents a whole-run absence
claim. The observed selection has explicit-primary slot -1.

The selected offscreen is slot 5, 640×480, 8 bpp, pitch 640, DIB WA 2592300,
flags 0x404. Its attached palette object is 0x08222030 (slot 6, 256
PALETTEENTRYs at WA 2591268, R/G/B/flags). Decoding these actual bytes gives
257,164 colored pixels and one score band. The global display palette is zero.
Every one of the canonical window's 307,200 client pixels instead has
R=G=B=source index. That window is 646×507, top-down 32-bit BGRA, stride 2584;
source (0,0) maps to client (3,23). Thus the gray pixels already exist in the
canonical native GDI output; the game did not supply a grayscale palette for
this offscreen. The indexed-DC paths in `$gdi_dx_dc_bind`,
`$gdi_raster_palette_color` and `$gdi_raster_palette_base` consult the display
palette rather than the attached surface palette. Those paths were inspected,
not changed, and no palette repair is qualified here.

There is a second, independently measurable presentation error. The host's
content heuristic chooses that unpresented offscreen after the guest's GDI
window upload. It treats the offscreen as screen-origin pixels: window position
(-3,31), client screen rectangle (0,54,640,480), source crop (0,54,640,426),
destination (3,23). All 272,640 opaque overlay pixels equal the corresponding
cropped source index rendered gray. This moves the one score band upward by
54 rows while leaving the canonical bottom 54 rows visible, yielding two bands.
The retained source decoded with its attached palette, canonical window, uploaded
layer and reconstructed composition show these distinct stages. Two source
reads surrounding the observer agreed; this is a stable observation, not an
atomic producer lock or a capture at guest Unlock. CSS/client scaling does not
introduce the duplicate: it already exists before the final canvas scaling.

An **uncommitted candidate** in `lib/host-imports.js` limits only
`_presentBestDxOffscreen`: after explicit CPU/GPU-primary handling, an uploaded,
same-HWND, non-DirectDraw canonical GDI window in nonexclusive mode prevents the
unpresented-offscreen heuristic from replacing it. The authored
`test/test-dx-gdi-window-authority.js` uses literal asymmetric palette entries,
padded indexed/BGRA strides and an offset client/score-like band. It was RED
before the candidate and GREEN after. Exact production-function reversion plus
six semantic mutants were RED. Controls retain untouched-window, foreign-HWND,
DirectDraw-owned, exclusive, explicit-black-primary, GPU-primary and retirement
behavior. Fourteen focused DirectDraw/palette/client/clip/presentation/Stop/
snapshot checks and `tools/check-load-pe-callers.js` passed. No full build or
code commit was made: the original-game qualification below failed. Candidate
and new-file patches are retained with the evidence; the shared-tree candidate
is WIP, not a released emulator repair.

Both authorized fresh scopes are consumed; neither may be retried by this task.
The diagnostic used immutable Git b91994b2ae27f2f1019be7db28933bfd396ac23a
and module e81ee2e810c060880512b137a1c30b3d496b0c130eb16652465c5b9214936190
from 5344. The separately authorized postfix served the same Git/module/media,
changing only the candidate guard in `lib/host-imports.js`. All 278 served
responses per scope were hash-verified and 31 packaged/common-CRT files,
manifest and installer pins remained unchanged. Defaults stayed registered
512 MiB Worker/deadline clock/audio/rendering/optimizers, `defaultViewport:null`
and private VFS. No physical source snapshot, game copy or historical frozen
CLI continuation was used. Current shared source/module identity is recorded
separately from these qualified-input pins.

The diagnostic lasted 82.524 seconds under its fixed 480+30-second bound: Stop
released memory, native and Chrome returned 0 with both Chrome pipes at EOF,
server/profile closed. **Full custody remains UNKNOWN:** actual terminal 41122
returned 143 after known native 0 and the lock-wait receipt is absent. Its route
is parked. The postfix lasted 54.732 seconds under its own 480+30-second bound.
Its late inspection incorrectly used `get_main_hwnd()` to look up the rendered
window and threw a TypeError. Browser cleanup closed Chrome/server/profile, but
primary Stop is null; native/outer/lock waits returned 1 and actual terminal
2735 returned 1. Its earlier screenshot is still the title with repeated bands;
there is no qualified same-neutral-frame after comparison and no claim that the
candidate resolves the visible game. No endpoints were contacted after closure;
local closed-scope guards refused subsequent control attempts. All 31 diagnostic
and 29 postfix recorded native/receiver PIDs were absent on audit. No extra
original scope, custody repair, supervisor change or forced patch followed.

Evidence: `scratch/runs/icy-tower-dark-duplicate-presentation-20261213T5356/`,
particularly `pixel-contract.json`, `closure-audit.json`, source/candidate pins,
fixture/mutant logs and selected named images. Rendering fidelity, a completed
repair, grayscale correction, gameplay, audio and performance remain unproved.
No Boat box was created (box ID/state/expiry/stop receipt are null).

2026-12-14 browser fps (M1 Chrome 158 headful, Threads, origin/main 9d8fe856b, 1-min load < 10; median/p10 over 2 s intervals of 30-60 s play, run scratch/runs/20261214T2040Z-fps-sweep): GDI-only (0 presents): median 48.1 uploads/s, p10 45.7; main slice 903 ms/s, other threads 995 ms/s, rpcWait 15 ms/s. No game-speed counter. Ready for desktop.

## "Too dark" check: the wall is the original art (2026-12-14, icy-colors)

**Not an emulator bug.** The dark navy brick wall is what the game ships.

- **Path.** In-game rendering is DirectDraw, not GDI: `SetCooperativeLevel` 0x11,
  `SetDisplayMode(640,480,8)`, one `CreatePalette`/`SetPalette`, and
  `IDirectDrawPalette_SetEntries(0,256)` from the static PALETTEENTRY array at
  `0x4e2370`. Allegro composes into a 640x480 8-bit memory BITMAP and blits it
  to the surface each frame (`0x489568` blit, `0x4898d0` draw_sprite).
- **Data files.** `data/data.dat` and `data/sfx13.dat` are Allegro 4
  datafiles encrypted with the password `gostflor`, recovered from the PACKFILE
  in guest memory during the load. `tools/allegro-dat.js` decrypts and decodes
  them and exports every BMP as PNG plus raw indices. Character files
  (`characters/*/*.dat`) are plain `slh.` datafiles.
- **Palette.** The palette the game hands SetEntries is the character
  datafile's `000_PAL` (harold.dat), scaled `(v<<2)|(v>>4)`. It matches in
  255 of 256 entries; the game sets entry 0 to black. `data.dat`'s `AAAPAL`
  differs by about 4 in some entries and is not the in-game palette.
- **Our conversion.** Every pixel of a headless gameplay frame maps exactly to
  one runtime palette entry (0 unmapped). So do all pixels of the 12-14
  fps-sweep headful Chrome captures (`play20.png`, `a2.png`, client
  636x476). The surface conversion and the canvas present add no shift, gamma
  or premultiply.
- **Sprites.** The central blocks of FLOOR01-03 (platforms), SIDEBLOCK
  (pillars), CLOCK_HAND and COMBO_METER occur pixel-identical in the frame.
- **The wall.** The wall is a 640x64 bitmap (BITMAP `0x67956c`, rows at
  `0x6c4e84` in the default run), tiled vertically. It is filled through
  `pack_fread` when the round starts (batch ~359, while harold.dat is read)
  and uses indices 16-24 of the blue-grey ramp 16-31: 16 (0,0,0),
  19 (36,36,65), 20 (52,52,85), 21 (69,69,101). The platform art uses
  indices 23-31.
- **Ground truth.** The shipped `INSTRUCTIONS` bitmap (640x480 in data.dat)
  contains the authors' own gameplay screenshots. Their wall uses the same
  indices with the same RGB under the shipped palette (19:(36,36,65),
  20:(52,52,85), 16:black, 17, 18, 21). The game has no gamma or brightness
  option: the only options strings are fullscreen and windowed.

The grayscale window from the 12-13 investigation (R=G=B=index) did not show
up in any 12-14 capture.

Evidence: `scratch/runs/20261214-icy-colors/` (`result.json`, `art/` decoded
assets, `cmp-pal.js`, `png-idx.js`, `sprite-find.js`, `instr-match.js`,
`wall.png`).

## Threads sync RPCs (2026-12-15)

Each sound effect sets volume, pan and frequency, ~32/s of each in the main
Worker, and each was a blocking page round trip. Volume and pan now ride the
async batch (exact: values only, applied in order before the next blocking
call). Frequency stays blocking because it re-bases the guest-clock cursor.
Box Chrome: main Worker wait went from 145 to 15 ms/s
([worker-sync-rpc-census-20261215.md](worker-sync-rpc-census-20261215.md)).

## Hot loop is the frame wait (2026-12-31)

The loop that takes about half the code steps (`0x40f8be` in the unpacked
image) polls `[0x4d2d80]` for the next 50 Hz timer tick. The main Worker reads
84% busy mostly because of that wait. The game paces itself; there is nothing
to speed up. Evidence: `scratch/runs/20261231-five-game-bench/`.
