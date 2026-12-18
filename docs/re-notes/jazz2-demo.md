# Jazz Jackrabbit 2 Shareware 1.23s

## Shared fixture and repeatable installer runs (2026-12-12)

The pristine shared `installed/uninst.j2` is 5,420 bytes (owner-provided
SHA-256 prefix `b18c7069`). The 5,538-byte log documented in run 3540 is
output of that particular installation, not the shared fixture. The size
table describes the pristine file. Preserve the historical generated log as
run evidence; do not rerun its `verify-install.cjs` to publish generated
state into the candidate directory.

Use `node tools/install-jazz2-demo.js` for subsequent installer investigations,
inside the normal finite native supervisor and an available emulator slot.
It verifies the pinned original installer, copies it into a fresh
`scratch/runs/jazz2-install-*/` directory, and starts the frozen stdio controller.
The ordinary wizard sequence below still applies. Its VFS export, including
any generated uninstall log, stays under that run's `vfs/games/jazz2sw/`.
There is no fixture-publication step or output-directory override. Compare
installed members there; never copy generated state into
`test/binaries/candidates/`. Later runs always start with another copy.

`node test/test-jazz2-installer-isolation.js` exercises the real launch plan
with a child that rewrites its installer copy and exports an uninstall log.
It verifies that both shared inputs remain byte-identical and a second run
inherits no generated state. This is host-file isolation coverage, not another
installer/gameplay acceptance claim. Repair evidence:
`scratch/runs/jazz2-pristine-fixture-20261212/`.

## Original installer

The source fixture is the unchanged 20,069,847-byte `J2swc123.exe`; installed
files remain local test material and are not a replacement distribution. The
emulated COMCTL32 `PropertySheetA` now builds the installer wizard from its
inline `PROPSHEETPAGEA` records and real dialog resources. Current validation
walks Welcome, DirectX Setup, Destination, Jazz Jackrabbit 2 Links, and Finish
Installation, selecting **No, continue without installing DirectX 5**.

Finish opens the original `Extracting Jazz Jackrabbit 2 Shareware` dialog,
creates `C:\\Games\\Jazz2Sw\\License.doc`, and reads its compressed member from
the installer. `PSN_WIZFINISH` returns through the modal continuation rather
than forcing the entire install through the property sheet's synchronous
notification helper. The original installer now completes through its own
`Installation Complete` dialog, exits with code 0, and writes all 53 payload
files and shortcuts. The saved completion capture is
`/private/tmp/jazz2-install-complete.png`; its VFS is
`/private/tmp/jazz2-installed-vfs/`.

The completed run used the CLI's frozen stdio controller and internal
`--max-seconds=180` guard. It remained parked while waiting for commands, then
finished extraction after an explicit `step 40000`; no external timeout or
archive bypass was involved. A subsequent gameplay gate launches
`C:\\Games\\Jazz2Sw\\jazz2.exe` directly from that saved installer output by
setting `JAZZ2_INSTALLED=/private/tmp/jazz2-installed-vfs/games/jazz2sw`. It
reached animated Darn Ratz gameplay in 31 seconds; two accepted frames had
181/180 sampled colors and 129,164 changed pixels. The visually inspected,
unobstructed gameplay capture is `/private/tmp/jazz2-installer-gameplay.png`.

Property-sheet Cancel currently returns the documented zero result directly.
Jazz's page procedure normally opens a confirmation MessageBox from
`PSN_QUERYCANCEL`; delivering that notification requires nested modal state,
while the current common-dialog pump deliberately stores one modal frame.

## Package and launch

The localhost-only dropdown mounts the installed payload from
`test/binaries/candidates/jazz-jackrabbit-2-demo-installer/installed/` and
launches `jazz2.exe` with `Share1.j2l -nonetwork`. The direct level argument
does **not** avoid the shareware logo sequence in this 1.23s executable. It
plays `Logolq.j2v`, `GODlq.j2v`, and `IntroLQ.j2v` before acting on the
remaining startup state. As documented below, the resulting movie path is
rendered and no longer striped, and the Worker path now reaches animated
`Darn Ratz` demo gameplay.

## Vertical-stripe report

The visible logo corruption is a strict eight-pixel pattern. In the existing
browser capture `/private/tmp/jazz2-local-dropdown.png`, column phase 0 is
99.9% black while the other seven phases contain the image. The existing
headless capture `/private/tmp/jazz2.png` has the same one-near-black-column-
per-eight fingerprint. This rules out a browser-only compositor or WebGL
failure.

J2V is not using the DirectDraw layer when this happens. The retained
`/private/tmp/jazz2-g.log` shows startup DirectDraw surfaces being locked,
flipped and released, followed by `CreateDIBSection` and repeated GDI
`StretchBlt` calls for the video. A diagnostic that reads `_dxFrameLayer`
therefore observes a stale or absent startup surface, not the corrupt frame.

The old MMX A/B was not comparable. The actual screenshot-producing logs are
`jazz2-d.log` for `jazz2.png` and `jazz2-e.log` for `jazz2-nommx.png`. Both ran
8,000 batches, but the faster MMX run reached 185 `StretchBlt` calls while the
scalar run reached only 131, so the screenshots are different animation
ordinals. They show that the scalar capture happens to be clean; they do not
by themselves prove that MMX caused the stripes.

## CPU-feature checks and exact fault

Jazz genuinely changes its startup-selected code paths after testing CPUID bit
23. A normal full run retires millions of MMX instructions, while `--no-mmx`
retires zero. Those instructions are not themselves the source of the video
stripe. Main-thread handler histograms and a dump of the hot generated range
`0x010bcff4..0x010bd7e7` identify the dominant packed-instruction path as an
audio resampler/mixer. The independent packed-operation checks are green:

- `node tools/mmx-check.js --iters=2000` passes all 53 packed operations.
- An injected real-decoder qword copy passes aligned, unaligned, DIB-backed,
  and page-crossing MMX loads/stores.
- An injected copy of the 32-pixel interpolation sequence at `0x0045c2ce`
  produces the x86-defined unpack, shift, mask and store result.

These checks rule out a blanket error in one packed operation, qword alignment,
page crossing, or the known interpolation leaf. They also explain why a global
or Jazz-only MMX disable would have hidden the relevant startup choice instead
of fixing the emulator semantic.

The J2V update routine at `0x0045d8c5` copies decoded spans through the
function pointer at `0x004d2d74`. The CPU-feature setup at `0x00491394`
installs optimized copy routine `0x0049b26c`. Its 32-byte loop copies arbitrary
payload with this x87 sequence twice:

```text
FILD qword [source]
FILD qword [source+8]
FXCH st(1)
FISTP qword [target]
FISTP qword [target+8]
```

The emulator already retained an exact raw-i64 shadow for an unchanged
`FILD m64`/`FISTP m64` pair. `FXCH`, however, swapped the approximate f64
values with two calls to `fpu_set` and thereby cleared both raw shadows. Each
arbitrary payload was then rounded through f64's 53-bit significand. In the
captured constant video frame, `0x0a0a0a0a0a0a0a0a` consequently stored as
`0x0a0a0a0a0a0a0a00`: exactly one zero byte for every eight decoded pixels.

`src/06-fpu.wat` now moves the two raw shadows along with their values during
`FXCH`. The focused CPU regression reproduces the paired copy with two
different non-f64-exact qwords and verifies all 16 bytes after the swap and
stores. This is a generic x87 payload-preservation correction; it does not
change CPUID or special-case Jazz.

## Matched-layer diagnostic

`test/test-jazz2-demo-web.js` installs its test-only hook before launch and
captures the canonical GDI path rather than DirectDraw. The hook runs
synchronously inside `gdi_surface_upload`, after `StretchBlt` updates the
target but before the guest can start decoding its next frame. At one exact
filtered video-presentation ordinal it saves:

- the live 8-bpp J2V DIB's raw index bytes and RGB palette metrics;
- that DIB converted to RGBA by `GdiSurface`;
- the 32-bpp target window surface produced by `StretchBlt`.

Raw indices, refreshed palette, source RGBA and target RGBA are measured in
that one synchronous call and therefore describe the same `StretchBlt`
presentation. Phase-by-eight luma/black metrics and raw-index mode
concentrations distinguish the remaining cases:

- periodic raw indices: guest decoder/output corruption;
- clean indices but periodic source RGBA: palette interpretation;
- clean source RGBA but periodic target: WAT `StretchBlt`/raster conversion;
- clean target but a striped page: browser composition.

The default run is deliberately a fast production-launch smoke. It asserts the
registered arguments remain `Share1.j2l -nonetwork` and the production slice
remains 1,000, then measures the three 600x120 loading-splash uploads. A fresh
run completed in 4.2 seconds and all three matched raw/source/target layers
were clean. This gate exits before the long logo sequence; it does not assert
that the level argument has been consumed:

```bash
node test/test-jazz2-demo-web.js
```

That splash result alone is not a gameplay acceptance. An earlier bounded CLI attempt using
the exact registered arguments, 100,000 blocks per batch and 500 batches
provided a 50-million-step execution budget, but finished at `0x004b6123`
with only one
live 640x480x8 primary DirectDraw surface (`colors=1`, sampled nonzero indices
`0/1850`). The saved canvas `/private/tmp/jazz-prod-fast-dx.png` is blank, and
`/private/tmp/jazz-prod-ddraw/` contains the same blank primary. The run did
open and replace several audio voices and toggle the game menu, but this is not
evidence that `Share1.j2l` reached playable episode rendering. The later
Worker acceptance under "Threaded Darn Ratz loading" closes that gap.

## Fullscreen low-resolution movies

The small decorated 320x200 movie window was not caused by an absent installer
configuration. Jazz's startup selector is byte `0x004f8a6c`: command-line
parser `0x0048ad07` assigns 1 for `-windowed` and 2 for `-fullscreen`; without
an override, `0x0048e141` reads REG_DWORD `Last VideoMode` from
`HKCU\Software\Epic MegaGames\Jazz Jackrabbit 2\1.23\System`. Values 0, 1 and
2 mean "Any compatible mode", "Any windowed mode" and "Any fullscreen mode"
respectively. `VideoSize` values `Width`, `Height` and `BPP` are independent of
that selector.

Disposable registry A/Bs made the distinction exact. Seeding `Last VideoMode`
to 2, or seeding only `VideoSize=640x480x8`, both entered exclusive 640x480x8
at startup. Both later restored the decorated window for `Logolq.j2v` before
the DirectDraw mode-table correction. `uninst.j2` lists `Jazz2.cfg`, logs,
scores, saves and registry trees as uninstall cleanup targets, but contains no
`Last VideoMode` or `-fullscreen` default; those records do not prove that the
installer supplied a missing mode preference.

The real branch is the executable's performance fallback. The one-time
`Intro.j2v` benchmark returns at `0x0045d2d8`; an exact run returned 1, which
the code doubles to a measured 2 FPS. The comparison at `0x0045d2df` selects
low-resolution movies when that doubled result is below 25. `Logolq.j2v` is
320x200x8, whereas `Logo.j2v` is 640x480x8. When the requested exact mode fails,
the movie setup at `0x0045d5ef` clears the descriptor's selector byte and
retries with "Any compatible mode". Jazz itself advertises a 320x200 Window
(DIB) candidate; the emulator previously enumerated fullscreen DirectDraw
modes only from 640x480 upward, so the retry necessarily selected the decorated
window even when `Last VideoMode=2`.

`IDirectDraw::EnumDisplayModes` now appends exactly one 320x200x8 entry after
the existing 18 modes. It does not reorder ordinary resolution menus or invent
16/32-bpp low-resolution variants. On the exact registered
`Share1.j2l -nonetwork` route, the same low-resolution benchmark path now keeps
WS_POPUP/exstyle 8, remains in exclusive cooperative mode, and calls
`SetDisplayMode(320,200,8)` instead of restoring the overlapped window. The
bounded rendered capture is `/private/tmp/jazz-ddraw-320-exclusive.png`.
Focused enumeration, build, broad DirectDraw unit gates, and the default Jazz
browser matched-layer smoke pass. Normal cooperative-level restoration remains
covered by the generic DirectDraw regression. The later Worker acceptance
proves that the requested level eventually opens.

## Production route diagnosis

Post-FXCH captures correct the earlier description of the blank direct route.
The final DirectDraw primary can remain blank while the active cinematic is
drawn through a separate 8-bpp DIB, `StretchBlt`, and the GDI window surface.
`/private/tmp/jazz-direct-baseline.png` is a visible, animated checkerboard and
orange-ball logo from an exact `Share1.j2l -nonetwork` launch. Thus the blank
primary was a layer-selection error in the diagnostic, not proof that the
application failed to render.

At this checkpoint the requested level still had not opened. A 140-second, 3,600-batch exact run
read the low-quality logo/Gathering/intro movie sequence, then returned to menu
setup without a `share1.j2l` read. A shorter-slice follow-up also remained in
`GODlq.j2v` after 60 seconds; keeping Escape asserted through DirectInput did
not skip the decoder. Reordering the two registered arguments made no
difference. A diagnostic `-SERVER Share1.j2l -windowed` launch skipped the
movies but correctly reached Jazz's own `Network Error / Could not start
Server` screen rather than a level (`/private/tmp/jazz-server-diagnostic.png`).

The missing interactive skip was a generic keyboard-hook gap, not DirectInput.
Jazz installs a `WH_KEYBOARD` hook at `0x0048d2b0`; it records held keys in the
byte table at `0x00607760 + VK` and queues key events for the movie controller.
The emulator previously returned a successful handle from `SetWindowsHookExA`
for hook type 2 without ever invoking the guest hook, so Escape could not enter
Jazz's private key state. `GetMessage` and `PeekMessage` now call the hook for
keyboard and system-key messages through a typed continuation. The focused
`test/test-keyboard-hook.js` regression executes a real x86 hook and proves
`HC_ACTION`, `VK_ESCAPE`, the original `lParam`, preserved `MSG`, and the API's
own return value. Stock behavior checks Escape in the roughly 250 ms gap after
each J2V clip: the clip currently playing finishes, then the remaining intro
sequence is skipped.

This behavior is consistent with the stock 1.23s executable, not an identified
emulator semantic. Its command parser recognizes `-nonetwork`, and its embedded
usage text advertises `[Levelname[.j2l]]`, but the executable contains no
`-menu` switch. The [JJ2+ release
notes](https://jj2.plus/system.php) explicitly describe removing code that
prevented official levels from being launched from the command line. No safe,
generic runtime correction follows from the current evidence, so the registry
arguments have not been papered over and no CPUID or app-specific workaround
has been added. The registered route now reaches gameplay after the separate
NONCLIENTMETRICS correction below.

### Threaded Darn Ratz loading fix

After `WH_KEYBOARD` delivery made Escape functional, the Worker route reached
the fullscreen `Darn Ratz` loading screen but appeared to stop there. An exact
Worker-local EIP ring placed the last guest call at `0x0049c46a`, the import
site for `TextOutA`. Worker-local import capture showed a normal call:
`hdc=0x0031005c`, `x=22`, `y=3`, and `count=27`. This was neither Worker
teardown nor a truncated `share1.j2l` read; the Worker was monopolized inside
the synchronous WAT bitmap-font renderer.

The corrupt font originated in `SPI_GETNONCLIENTMETRICS`. Jazz initializes
`NONCLIENTMETRICSA.cbSize` to `0x154` but, as Win9x software commonly did,
passes `uiParam=0`. `$spi_core` previously treated `uiParam` as the only size:
it cleared zero bytes and replaced `cbSize` with zero before writing selected
fields. Jazz's slash-filled stack therefore survived in every unspecified
LOGFONT member. The captured message font had `lfHeight=-11` but
`lfWidth=0x2f2f2f2f`, italic and pitch/family bytes derived from the same fill,
and an unterminated `MS Sans Serif` face.

That stale width entered `$gdi_bitmap_font_width_height_dc`; its intermediate
32-bit multiply wrapped and was then consumed as an unsigned scale. A normal
27-character `TextOutA` consequently attempted hundreds of millions of
horizontal glyph pixels even though the destination surface was only 648x37.
The apparent Worker-only failure was timing: the long synchronous call held one
Worker slice while the cooperative path happened to progress under a different
observation window.

`$spi_core` now falls back to the incoming structure's `cbSize` when
`uiParam=0`, rejects layouts smaller than the complete 340-byte ANSI or
500-byte Unicode Win98 structure, clears exactly the recognized layout, and
preserves the declared `cbSize`. `$spi_write_logfont` also writes its own face
terminator instead of depending on prior buffer contents. The focused
`test/test-system-parameters-info-nonclient.js` regression starts both A and W
buffers with `0x2f`, exercises the zero-`uiParam` contract, checks every
LOGFONT width/italic/terminator, verifies tail canaries, and covers undersized
and explicit-`uiParam` calls.

The final real-browser acceptance kept **Threads** enabled and used the exact
registered `Share1.j2l -nonetwork` route with Escape delivery. `Darn Ratz` was
static from seconds 58 through 66, changed into gameplay at second 68, and
continued producing distinct animated frames through second 90 while the app
remained live. `/private/tmp/jazz-loading-fixed/final.png` shows the rendered
level and `/private/tmp/jazz-loading-fixed/page-072.png` shows a different
gameplay frame. Disabling Threads is no longer required.

To exercise the exact reported GDI logo layer, the opt-in diagnostic overrides
only the spawned test process with Jazz's own `-windowed` switch and runs the
same hook under the CLI host. Production remains exclusive; selecting windowed
here keeps the decoder DIB and matched `StretchBlt` target synchronously
observable after the generic 320x200x8 DirectDraw mode was added. The diagnostic
remains hard-bounded and is not the default `run-all` behavior:

```bash
JAZZ_STRIPE_DIAGNOSTIC=1 node test/test-jazz2-demo-web.js
```

Before the x87 correction, the first corrupt matched upload was video ordinal
148, rect `[6,26,326,244]`. Its 320x200, top-down, stride-320 raw DIB has index
0 in every phase-0 column (`zero=1`, black palette entry) and index 10 in every
phase-1 through phase-7 column (`zero=0`, RGB `[6,7,9]`). The palette-expanded
source repeats the same pattern, and the 32-bpp target repeats it shifted to
screen phase 6 by the client offset. Therefore the eight-column corruption is
already present in canonical guest-written raw indices. Palette conversion,
`StretchBlt`, and browser composition do not create it. The diagnostic writes
`indices.png`, `source.png`, `target.png`, `result.json`,
`classification.json`, and `cli.log` under `scratch/jazz2-demo-web/`. The
historical capture remains the exact corruption attribution. After fullscreen
320x200x8 support moved production movies off this observable GDI target, the
opt-in command became a windowed matched-layer smoke at ordinal 120: it fails
if a periodic frame appears before that point or if ordinal 120 is periodic at
any of the three layers. The focused x87 regression, rather than a different
animation ordinal, remains the exact semantic gate for the FXCH defect.

## Verification and scalar limitation

`WA_JAZZ_CAPTURE_ORDINAL=148` makes the same prelaunch hook save a requested
video presentation even when it is clean. The exact scalar comparison was:

```bash
WA_JAZZ_CLI_HOOK=1 \
WA_JAZZ_LAYER_OUT=/private/tmp/jazz-layer-scalar \
WA_JAZZ_CAPTURE_ORDINAL=148 \
node -r ./test/test-jazz2-demo-web.js test/run.js \
  --app=jazz2_demo --args= --quiet-api --no-mmx \
  --batch-size=1000 --max-batches=900
```

The scalar ordinal has no period-eight stripe, but it is not the same animation
content merely because its filtered presentation count is also 148. With
audio and decoder throughput changed, its image statistics and timing differ
materially from the normal run. That A/B correlated the issue with the startup
CPU-feature choice; it did not on its own prove an instruction semantic. The
static copy-path disassembly, exact qword-loss arithmetic, and focused CPU
regression above provide that proof.

After the `FXCH` correction, a normal CPUID/MMX-enabled CLI run reached ordinal
148 while retiring 7,112,640 MMX instructions. All eight raw phases are now
index 10 with concentration 1, `zeroSpread=0`, and `meanSpread=0`. Source and
target RGBA both have luma 6.9, black fraction 0, `blackSpread=0`, and
`lumaSpread=0`. The exact post-fix artifacts are:

- `/private/tmp/jazz-fxch-fixed/indices.png`
- `/private/tmp/jazz-fxch-fixed/source.png`
- `/private/tmp/jazz-fxch-fixed/target.png`
- `/private/tmp/jazz-fxch-fixed/result.json`
- `/private/tmp/jazz-fxch-fixed.log`

The default production-path browser smoke still passes in about 4.2 seconds,
and the opt-in ordinal-148 gate passes in about 22 seconds. The CPU regression
reports `105 passed, 0 failed`; the normal build and WAT structural check also
pass. These results remove the reported logo stripe without disabling MMX.
The later NONCLIENTMETRICS correction and Worker browser acceptance close the
separate direct-level gameplay gap described above.

## 2026-10-10: the menu route to a real level, control A/B, frame counter

**Correction.** The 2026-10-01 route's batch-17370 "gameplay" frames on the
current build are the attract-mode **DEMO** playback (Darn Ratz with a
"DEMO" banner) and the story pages. That route never confirms Medium. The
title shows the main menu by batch 9000 with *Quit* highlighted.
With `--app=jazz2_demo --no-threads --batch-size=10000 --tick-ms-per-batch=10
--repaint-every=10 --wall-clock-ms=1790673326000 --png-canvas`:

- Escapes at 1800/2800/5500/7500, as before.
- Up x5 at 9000, 9050, ..., 9200 (each held 20 batches) to New Game.
- Enter at 9250 (Choose Game Type), 9570 (Single Player), 9890 (Jazz),
  10210 (Select Difficulty) and **10530 (Medium)**. Each is held 20 batches.
- The real level is up by ~17550: score 0, 3 lives, hearts, blaster infinite,
  and no DEMO banner.

**Control, by A/B.** Run the same command with and without Right
(18000-18600) and Right+Space (19000-20000). Captures match byte for byte
until the input. With the keys, Jazz runs to the pipe and his shot knocks the
turtle out of its shell; without them, Jazz idles at the start.

**Frame counter.** One frame is one `Blt` (returns to `0x496a75`), one `Flip`
of the primary (returns to `0x495e6c`) and one `Unlock` (`0x494c17`). Over
19.94 guest-s there are 431 (A) and 437 (B), which present-distinct (slot 5)
counts identically: **21.9 frames per guest-second**. The same schedule at a
5 ms tick gives 438 over 19.98 guest-s, so the rate is the game's.
Evidence: `scratch/runs/20261010T0600Z-jazz2_demo-control-frames`.

## 2026-10-10: LAN join, and why the client stalls

Test: `test/test-jazz2-vlan-gameplay.js`. Seat 10.0.0.1 runs `-SERVER
Share1.j2l` and seat 10.0.0.2 runs `-CONNECT 10.0.0.1`. The join runs over
TCP port 10052; game traffic is UDP. `JAZZ2_VLAN_GUEST_EXTRA` /
`_HOST_EXTRA` add run.js flags to one seat.

**Socket layer** (`jazz2.exe`, base 0x400000). Every socket object starts
with the magic `SOCK` (0x4b434f53). The guard mutex is `[0x4fea4c]`.

| VA | role |
|---|---|
| `0x49ac83` | TCP FD_READ handler: one `recv` into the tail chunk's free space. Chunks are 0x2000 bytes (`[+4]` used, data at `+0xc`); `[sock+0x44]` is the bytes held. |
| `0x49a260` | stream read(sock, buf, n): copies up to n bytes across chunks and consumes exactly that. Correct. |
| `0x49a010` | send wrapper: spins on WSAEWOULDBLOCK. It never queues, so it cannot merge two records. |
| `0x49a700` | pops one UDP datagram block (`+0x14` length, `+0x18` checksum, `+0x1a` data). Its four callers are the UDP parsers, so a client "looping in 0x49a700" is just idle on UDP. |
| `0x499eb0` | close |
| `0x49aae0` | returns `&sock[0x40]`, so `[+4]` is the bytes held |

**The client's TCP record reader, `0x4844b0`, is the stall.** Records are
`[len][type][...]`.
- Per call it reads `ceil(held/128)` times, 0x80 bytes at a time, into
  `0x5a3cbc`. The count of bytes held is at `0x5a3dbc`.
- It parses buffered records **only after a read that returned > 0**.
- After each record, `0x484000` dispatches on `type - 0xd`. The loop then
  stops parsing while the state word `[0x5da750]` is non-zero. That word is 9
  for the whole connect phase, and 6 after the level-info record
  (`0x4842fe`).

So in the connect phase each arrival parses at most one record. If the
server's 36-byte level record and its 2-byte record (type 0x13) arrive in one
read, the 0x13 record stays buffered. Every later read returns 0, so it is
never parsed. The server is waiting for the client's 2-byte reply and sends
only UDP, so the join deadlocks.

Observed (unpaced, failing):
- The client buffer starts `02 13`, with 2 bytes held and `[0x5da750]` = 9.
- The server sent `len=36` then `len=2` as two `send()`s, then only UDP.

In passing runs the client replies with its own 2-byte TCP record.

**Why real Windows works.** Win98 TCP runs Nagle with delayed ACK. The second
small segment is held until the first is ACKed, up to ~200 ms. The client
therefore reads the two records in separate frames. Our wire sent both at
once, so the game's latent one-record-per-read assumption showed.

**Fix in place.** Per-app send pacing, `38c329897`: `lib/apps.js`
`vlanNagleMs: 200`, off for every other app. Pacing all apps regressed LF2 and
SimCity 2000 Net.
- Paced on main `b1eb6ac07`, boat `bx_y5uygkrc`: **6/6 joins**.
- Unpaced on the same boat: 1/2. Stock before the fix: 1/5.
- The earlier session's paced 3/4 had one failure attributed to a single
  38-byte `send()`. That was not reproduced here: in every traced run the
  server made two `send()`s.

Evidence: `scratch/runs/20261010T2000Z-jazz2-client-parse-stall` and
`scratch/runs/20261010T1640Z-jazz2-join-timing`.


## 2026-10-31 original browser level and controls

Run `scratch/runs/20261031T0150Z-jazz2-original-browser/` starts the unchanged
registered `jazz2_demo` with `Share1.j2l -nonetwork`. Native Escape skips the
original logos; native Enter walks Single Player, Shareware Demo, Jazz and
Medium into **Darn Ratz**. This is live play without the attract-mode DEMO
banner. Personally inspected `level-start.png` shows score zero, five hearts
and three lives. Held Right/Control and then Right/Space/Control scroll the
level and move Jazz. `jump-fire.png` shows a projectile and score 100;
`level-progress.png` shows score **710**, **one gem**, two remaining hearts
and three lives. These captures establish responsive original gameplay and
scoring; they do not establish a level finish or a particular enemy kill.

Chrome 151.0.7922.108 ran with threads disabled and production slice 1000.
The game uses GDI/DDraw presentation with no owning window GPU layer; the
WebGL URL selector is not proof of GPU rendering for this game. The retained
compiled module is `573e235db16e351668289f49e2f279ff48bcad56e7ca533167cb94cd6f4ec3fc`,
from the Globe `2606d6173` build. Its source manifest is retained separately
from the actual concurrent browser-host response snapshots; no whole-current-main
source identity or fresh build is claimed. Verification passed all 44 original
file pins, 168 served-response snapshots and the actual loaded module hash.
All 41 recorded browser input events were trusted, with keys released. No
page errors were recorded. The first response-file write failed after a
successful native Enter request because the output path was doubled; its
level screenshot survived and subsequent request paths were corrected.

Original files and guest state were not patched. Audio, performance, native
Windows parity and level completion remain unqualified. Explicit shutdown
returned controller exit zero; the browser was absent, all three ports closed
and its private profile removed. No Boat or test box was used. `recovery.txt`
records the replay route; no resumable game save was exported.


## 2026-10-31 bounded Darn Ratz finish attempt

Run `scratch/runs/20261031T0225Z-jazz2-level-finish/` replayed the same
original Medium/Jazz route with the retained module above. Native Space
fires and Control jumps. After losing one life, the next attempt climbed
the upper ledge (`upper-ledge.png`, score 650), collected **two coins**
(`bridge-approach.png`, score 1,450), and reached the spike pit below the
rope bridge (`bridge-jump.png`, **score 1,650**). A second death returned Jazz
to the opening area. The inspected final capture shows score 1,650, one
remaining life and five hearts. **The level was not completed**; no resumable
save was exported and no emulator defect was established. The nearby spring
was not successfully tested before that death.

Verification passed 44 original file pins, 165 served-response snapshots,
the actual loaded module hash and all 117 trusted input events, with no keys
held and no recorded page errors. No source or asset changed and no new build
was made. GDI/DDraw presentation and the prior source-identity limitations
still apply. The browser PID disappeared before explicit shutdown for an
unknown reason; the subsequent explicit quit returned controller exit zero.
Cleanup verified the browser absent, three ports closed and private profile
removed. No Boat was used. `recovery.txt` and `actions.jsonl` retain the route.

## Benchmark gameplay route (branch clock, 2026-11-30)

The 2026-10-10 menu route works unchanged under `--branch-clock`:
`--app=jazz2_demo --no-threads --batch-size=10000 --tick-ms-per-batch=10
--repaint-every=10 --wall-clock-ms=1790673326000 --png-canvas --branch-clock
--quiet-api --stuck-after=0 --no-close --max-batches=40000
--cpu-window=14500:40000`. Escape at 1800/2800/5500/7500; Up x5 at 9000..9200;
Enter at 9250/9570/9890/10210/10530 (each held 20). The level is up by 14000
(13000 is still the "Loading... Darn Ratz" card). Gameplay inputs every 500
batches from 14100: Right held 400 (every 4th cycle Left), Control (jump) at
+20 and +220 held 60, Space (fire) at +120 and +320.

Frames: b14505 level start, score 0, five hearts, 3 lives; b27250 score
5520; b37450 score 7100, 2 lives; end score 7700. Gameplay is cheap here
(~0.9 ms per 10000-branch batch), so the window is long in batches. Box:
window 23.5 s user, run 75.0 s; `Stats: 800117 API calls, 40000 batches`;
end sha `13ae8f86...`, identical over two plain runs and both uop-opt arms.

## 2026-12-11: current black-startup investigation did not reach the game

Run `scratch/runs/jazz2-black-startup-20261211T3532/` does **not** establish
whether the December 10 black-frame report still reproduces. The installed
fixture initially contained eleven resources and no executable. The registered
original `J2swc123.exe` was absent locally, then fetched from its pinned Archive
URL: 20,069,847 bytes, SHA-1 `5dd6c6eabe0d8f809b47dd986fc20fe06d3f4125`.

The original installer reached its initial confirmation. Confirming Yes created
real COMCTL32 controls, then failed at batch 16009 with
`ESHAREDHEAP_LINEAR_ACCESS: use authority memory operations`. That scope exited
1 with no tracked process leak and was closed permanently. No installer API
change or DLL override was attempted. An earlier frozen invocation received
stdin EOF before advancing; its exit 0 is not installation success.

The retained JavaScript recovery recipe reads the original FILE records and
their 16 KiB block-length tables. Compressed blocks carry a CRC32 prefix; zlib
state continues across members within each of seven streams. It verifies all
56 shipped members' lengths and every output block's original CRC32 before
restoring only missing registered files. All eleven existing files match their
original bytes. The recovered executable SHA-256 is
`c94745941bb4db59f3b713ae676b00ff748ee9486a86726a0b4634b65667ff67`.
No configuration, registry preferences, uninstall state or guest patches were
generated. This recovers shipped payload bytes, not a completed installation.

All 43 shipped registered inputs are now available, but `uninst.j2` is an
installer-generated uninstall log and is not one of the package's FILE members.
Both `--app=jazz2_demo` and the registered executable path with the same
`Share1.j2l -nonetwork` arguments refuse that missing required manifest entry
before running the game. A bare registered executable path inherits the
manifest too. These are asset-admission failures, not black-frame reproductions.
Omitting that entry was requested explicitly; no omission or fabricated file
was applied while the answer remained pending.

The November 17 `jazz-current-native-rendered-scene` report is about `scr_jazz`,
the Direct3DRM screensaver, and supplies no Jazz 2 backend diagnosis. The current
investigation changed no runtime code, clock, audio, thread, renderer or cap
policy. There is no current surface/palette/blit/flip observation, rendered menu,
movement, RED/GREEN repair or cause-disproof claim. The black-startup assignment
remains incomplete until authentic uninstall state is restored or its host-only
manifest omission is authorized. Evidence includes closed native receipts,
media hashes and recovery recipe, the full Node 24 build log, and a module
compiled in memory from published Git `94ff8ce52` independently of peer SSE WIP.

## 2026-12-11: original installer shared-address contract repaired (3540)

Run `scratch/runs/jazz2-original-installer-comctl32-runtime-fix-20261211T3540/`
reproduces the original WelcomeYes failure using actual COMCTL32. Built-in
`shared_heap` tracing identifies a genuine 54-byte HEAP_SHARED allocation;
COMCTL32's `REP MOVSD` reaches `invalidate_code_write` and
`page_watch_write_guest`. That backing-page notifier wrongly calls `g2w` on
authority-owned bytes before the existing scalar REP fallback can copy them.
Shared authority storage has no process-local backing page to notify. The fix
keeps notifications for ordinary pages and lets shared stores use their normal
authority operations. The checked linear-access refusal remains enforced.

After that repair, a fresh original run exposes the same address-contract error
at `CreateDialogIndirectParamA`: COMCTL32 passes its shared template to a parser
expecting linear input. Indirect shared standard/extended templates are now
read through scalar authority accessors and copied into an invocation-owned
private input buffer, freed after parsing. Length follows the template grammar;
there is no retained mirror or allocator/arena ownership change.

Self-contained regressions fail on their respective preceding modules with
the original checked-access stacks, then pass: 30 literal x86 REP cases cover
MOVSB/W/D and STOSB/W/D, both directions, private/shared combinations and
direction-sensitive overlap; zero count and the linear guard are also checked.
Eight public USER32 cases cover standard/extended A/W templates in private and
shared storage, checking real child creation, text and unchanged caller bytes.
Both tests load their synthetic PE using `checkLoadPeEntry(e.load_pe(...))`.
The final Node 24 locked full build passes. No guest instruction, DLL identity,
heap-growth policy or checked-access guard was patched.

The unchanged original installer then reaches **Installation Complete** and
exits naturally at batch 63030 after its final OK. Ordinary offered choices
skip optional DirectX 5 and shortcuts and retain `C:\Games\Jazz2Sw\` as the
destination. All 56 extracted shipped members match the prior CRC-verified
original recovery SHA-256 values. The actual installer generates `uninst.j2`,
5538 bytes, SHA-256
`d03c7242ae1fdf3b3e22d9b4e70b147231b660ce27babc8f70059c208e2c523d`.
That authentic output fills the missing registered fixture entry; no manifest
omission or fabricated uninstall/configuration file is needed. Duplicate
extracted media were removed after verification; the unique generated log and
the ordinary input sequence remain in the run evidence.

A bounded fresh registered `--app=jazz2_demo` probe now passes file admission
and actually runs the original executable with its normal arguments. At batch
5000 the inspected capture is black; the log also reports a secondary thread
calling zero after guest instruction `0x4a1533`. Its relation to the black
frame is unproved. The probe was explicitly quit and closed without a leak.
There is no rendered menu, gameplay, control-response or DirectDraw diagnosis
claim from this run. Installer completion is established; game startup needs
a separate assignment. Failed earlier scopes remain closed and retained.

## 2026-12-11: original startup null-call producer and intro workload

Investigation `jazz2-first-game-startup-null-thread-20261211T3552` uses fresh
registered runs on `ef0de6e3c`, module SHA-256
`7c4477ae03f996c6ea0865f5c08aeba61a5c2497539dfb9b43174d8c6c1c08e5`.
All 157 raw WAT inputs match Git. The original installed executable is
SHA-256 `c94745941bb4db59f3b713ae676b00ff748ee9486a86726a0b4634b65667ff67`;
the authentic uninstall file and normal manifest are retained. No installer,
guest patch, runtime change, or clock/capacity/thread/audio override was used.

The secondary null transfer is an original indirect call, not a ThreadProc
return or the winmm callback trampoline. `0x4a1510` is the TimeProc registered
by `timeSetEvent(20, 0, 0x4a1510, 0, 1)`. It first checks active byte
`0x607634`, then enters critical section `0x607320`. After that it loads the
DirectSound buffer from `0x607300`, reads its vtable and calls slot `+0x2c`
(`IDirectSoundBuffer::Lock`) at **`0x4a1554`**, returning to `0x4a1557`.
The logged previous block `0x4a1533` is not the exact call instruction.
Buffer creation succeeds and the same callback makes successful Lock/Unlock
calls before teardown; this is not an API returning a null buffer on success.

`trace-lifecycle.log` and `original-causal-disassembly.txt` establish the
teardown interleaving. The callback has passed its active check and is parked
in EnterCriticalSection. Main owns that section, calls `timeKillEvent(3)`
(returns zero), clears the active byte, stops/releases the buffer, stores zero
to `0x607300` at `0x4a26a1`, then leaves the section. The callback resumes
after its EnterCriticalSection, loads zero, and makes the indirect null call.
Its registered flags are exactly TIME_PERIODIC (`1`), without
TIME_KILL_SYNCHRONOUS. Microsoft's [timeSetEvent contract](https://learn.microsoft.com/en-us/previous-versions/ms713423(v=vs.85))
describes the latter flag's cancellation guarantee. The observed race alone
does not justify aborting an already executing callback or making every
timeKillEvent synchronous. A real Windows 98 reference is requested before
claiming a cancellation/scheduling contract repair; Wine is not a reference.

The main thread continues beyond the black 5000-batch capture: asset reads
finish and it enters the original checkerboard/particle intro. A fresh
500,000-batch ordinary run, with only scripted Escape key presses, draws that
intro (`ordinary-intro-fresh.png`) but reaches no menu or level. Flip count
remains 131. This does not establish a DirectDraw fault or a causal link from
the dead audio callback to the missing menu.

A separate diagnostic value probe (uop/chaining disabled by the probe, not an
acceptance run) records successive `0x44c950` arguments `(5,5)`, `(658,663)`,
and `(53366,54029)`: elapsed particle-update count and total elapsed units.
`0x44b7fd` reads the game clock, divides milliseconds by 15, and passes the
delta to the update loop at `0x44d12f..0x44d315`. The unchanged CLI default
models 5000 blocks/s; catch-up work grows instead of reaching the next input
poll promptly. No CPU-capacity or clock change was used to hide this behavior.
Node 24 full build, the existing winmm timer-thread control, and literal
ThreadProc-return versus null-call/null-jump controls on cooperative and
Worker backends pass. There is **no runtime fix or RED/GREEN repair claim**
from this investigation; menu, movement, and Windows teardown semantics
remain unqualified.

## 2026-12-18: actual New Game, owned controls and normal Quit (8544)

[Worker8544 findings](jazz2-owned-gameplay-8544-20261218.md) establish a fresh
registered browser New Game → Single Player → shareware episode → Jazz →
Medium route. The original Controls screen confirms Space fires and Ctrl
jumps; it was viewed without changing bindings. Inspected fresh captures
show owned Right movement, a Ctrl jump over the low column, blue projectiles
and a turtle-hit score000000→000100, with balanced releases. Main Menu Quit,
the original shareware pages and Enter on the final credits page lead to
actual ExitProcess0, guest retirement, memory release and native0/no leaks.

The first of two scopes was interrupted by incoming SIGTERM from an unknown
sender; its failure remains separate. No emulator repair or audio/timer
contract claim follows. Canonical source is e8226737c, excluding peer WIP;
the locked full build and unchanged44-file closure checks pass. The authentic
5538-byte uninstall file is the current recovered fixture, as documented in
[the earlier dated recovery](jazz2-default-gameplay-20261218.md); the historical
5420-byte shared-fixture description above does not describe this recovered
file. No recopy or installation was needed in8544.

The [8544 performance preparation](../perf/recipes/jazz2_demo/owned-gameplay-8544/README.md)
is explicitly UNREADY: gameplay/Quit now pass, but no gameplay WASNAP, verified
restore, WARP or CPU measurement exists. Both permitted originals are closed;
no third run, optimization, benchmark box or deployment was performed.
