# Civilization II: Multiplayer Gold Edition (Win32 retail)

2026-12-25: [Ordinary unit-animation completion and local pacing](civ2-animation-light-20261225.md): pinned partial-map sweep `0x51d0c9`, normal join/return and later coordinate commit; computed/option-bypassed delay, API success and host composition distinguished. Focused static/offline checks only; no measured game rate or cap.

2026-12-12: [Default browser reaches initial Roman Settlers; first-city command interrupted by primary SIGTERM](civ2-mge-browser-first-city-20261212.md).

Registry id `civ2_mge`, tree `test/binaries/candidates/civilization-2-mge-win32/`
(gitignored): `cd/` is the disc, `installed/` the game install.

## Movies are Indeo 4, and Indeo is a separate install

The advisor, wonder and council movies are `cd/Civ2/VIDEO/*.AVI`, all
`IV41` (Indeo 4). Civ2 MGE reaches them through AVIFIL32 +
`ICLocate`/`ICDecompress` and `MCIWndCreateA`. It bundles no decoder: the disc
has Intel's installer under `cd/Win_95nt Indeo/IVI_95NT.EXE`, which puts
`ir41_32.dll` (plus `ir41_qc.dll`, `ir41_qcx.dll`, `ir32_32.dll`,
`iyvu9_32.dll`) in `c:\windows\system` and registers them in SYSTEM.INI:

```
[drivers32]
VIDC.IV41=ir41_32.dll
VIDC.IV32=ir32_32.dll
VIDC.IV31=ir32_32.dll
VIDC.YVU9=iyvu9_32.dll
```

Without that install, `ICLocate` returns 0 and the game skips the movie, just
as Windows does on a machine without Indeo. With it, the emulator loads the
driver and runs its DriverProc as guest x86 (see "Installable codec drivers" in
`docs/video-support-design.md`). Intel's DLLs are never committed. Take them
from the disc by running the installer.

Watch out: the installed files differ in size. `ir41_32.dll` is **739,328**
bytes and `ir32_32.dll` is 199,168. Swap them and `VIDC.IV41` loads the Indeo 3
driver, which opens, accepts the stream and then decodes black frames. Nothing
crashes. Check the size first.

## Headless Indeo install (2026-09-28)

`S` = a scratch directory. Three stages, each an ordinary `test/run.js` run.

1. **Self-extractor.** `IVI_95NT.EXE` unpacks an InstallShield 3 setup into
   `c:\windows\temp`:

   ```
   node test/run.js --exe="test/binaries/candidates/civilization-2-mge-win32/cd/Win_95nt Indeo/IVI_95NT.EXE" \
     --overlay-dir=$S/ivi-ov --screen=800x600 --no-build --quiet-api --no-close \
     --max-batches=3000 --max-seconds=90
   ```

   Copy the overlay's files out under their real names (`setup.exe`,
   `setup.ins`, `setup.pkg`, `_setup.lib`, `data.z`, `_inst32i.ex_`, …) into
   `$S/ivi-tmp` (the overlay format is `index.json` + `blobs/`).
2. **setup.exe -sms.** It unpacks the real engine and ShellExecutes it. Capture
   that launch:

   ```
   node test/run.js --exe=$S/ivi-tmp/setup.exe --args=-sms --vfs-include='*' \
     --capture-launch=$S/ivi-cap --screen=800x600 --no-build --quiet-api --no-close \
     --batch-size=100000 --max-batches=3000
   ```

   `$S/ivi-cap` then holds the VFS tree, including
   `windows/temp/_ins0432._mp`, the 32-bit IS3 engine.
3. **The engine**, with the arguments setup passed it, clicking Next through
   the wizard:

   ```
   node test/run.js --exe=$S/ivi-cap/windows/temp/_ins0432._mp --vfs-tree=$S/ivi-cap \
     '--args=-sms -fC:\SETUP.INS  -z1 -cx -xC:\WINDOWS\TEMP\' '--cwd=C:\' \
     --overlay-dir=$S/ivi-ov-s3 --screen=800x600 --no-build --no-close --max-seconds=100 \
     --input=1400:dlg-cmd:1,1700:mousedown:493:454,1705:mouseup:493:454,2100:mousedown:493:454,2105:mouseup:493:454,2500:mousedown:396:337,2505:mouseup:396:337,2900:mousedown:493:454,2905:mouseup:493:454,3300:mousedown:493:454,3305:mouseup:493:454,3700:mousedown:493:454,3705:mouseup:493:454,4100:mousedown:493:454,4105:mouseup:493:454,4500:mousedown:493:454,4505:mouseup:493:454
   ```

   (493,454 is Next/Finish on an 800x600 screen. 396,337 is the licence
   "Yes".) `$S/ivi-ov-s3` ends up holding the five DLLs, `indeo.hlp`, the new
   SYSTEM.INI and `uninst.exe`. That overlay, or just SYSTEM.INI plus
   `ir41_32.dll`, is the Indeo machine.

**Registry quirk.** The IS script writes its ICM registration to
**HKCR**`\System\CurrentControlSet\control\MediaResources\icm\vidc.IV41`. The
guest really passes `hKey = 0x80000000`, so that is the script's own doing
and not an emulator bug. It means no Windows finds the codec through the
registry, and SYSTEM.INI `[drivers32]` is the lookup that matters on Win9x.

## Proving the decode without Civ2's own route

The simplest player that exercises the path is Half-Life: Uplink's intro, which
plays `media\intro.avi` with MCI `play sierravideo wait` into a 320x240 window
at (160,120) of 640x480. Give it Civ2's `ANARCHY0.AVI` (480x120, 15 fps,
111 frames) as `c:\media\intro.avi` in the overlay:

- `test/test-icm-indeo4-candidate.js` builds that overlay at run time from
  `INDEO_IR41_DLL` or `test/binaries/candidates/civilization-2-mge-win32/indeo/ir41_32.dll`,
  and SKIPs if either is missing.
- `--tick-ms-per-batch=20`, capture at batch 900: the stop/close come back 0.
  The best-matching ffmpeg `indeo4` frame (56), point-sampled the way
  StretchDIBits scales, is **99.98% within 24, max delta 27**, and 94.4% within
  8. The rest is YUV→RGB rounding. About 6 s wall.

Getting there took two emulator fixes (details in the design doc):
- ROL/ROR set ZF/SF. Indeo's generated VLC reader loops on `ror eax,0x10 / jz`.
- `$current_thunk_eip` was not restored after a nested DriverProc, which made
  the parked `play wait` land at address 0.

ir41_32 also calls `LocalHandle` as the stream ends.

## The game's own movies (2026-09-28)

`--app=civ2_mge` plays `opening.avi` with nothing extra: no overlay and no
`--media-mount`. `test/test-civ2-mge-movie.js` pins this. The same route works
in the browser with the guest in a Worker. It took three fixes:

- **The CD's data track.** The registered CUE is mixed-mode, and the movies
  live on its data track (`D:\civ2\video`). Registry `cdAudio` mounts used to
  mount only the audio tracks. Now both hosts mount a data track as the ISO it
  is: test/run.js through `openParts`, and lib/browser-shell.js through
  `HttpRangeProvider`s sized from the manifest's `trackSizes`. Both then go
  through `mediaImport.analyzeCueBundle`, the same plan a dropped CUE gets. The
  disc's label is its own (`Civ2:MGE v1.0`; the Win16 disc's label is blank),
  not the registry's `volumeLabel`. test/static-server.js now serves byte
  ranges for the browser tests.
- **Indeo.** The registry entry mounts `indeo/ir41_32.dll` (the file the
  install recipe above produces) at `c:\windows\system`, marked
  `optional: true`: without it the game still launches, it just has no codec.
  It also sets `HKLM\...\Windows NT\CurrentVersion\Drivers32` `vidc.iv41`,
  which `$icm_drv_lookup` reads when SYSTEM.INI has no `[drivers32]` line.
- **Audio clock.** Civ2 paces video off `waveOutGetPosition` and refills audio
  only on `MM_WOM_DONE` to its `CALLBACK_WINDOW`. The host read the callback
  record from stale pre-allocator literals (`0xD164`/`0xD16C`) instead of
  `$WAVE_OUT_SHARED`, so `WOM_DONE` was never posted and the movie froze after
  its first 8 buffers (1.49s). Fixed in 4e5bd041, which also keeps a lazily
  backed `AVIFileOpen` handle parked, so that closing it no longer cancels the
  read it is waiting on.

Headless recipe: `--batch-size=100000 --tick-ms-per-batch=20`. The Diplomatic
Heralds prompt (first launch) appears around batch 500. Its OK button is at
403,387 (mousedown at batch 1210, mouseup at 1230). The movie follows; after it
comes the main menu with its animated IV41 map.

## Not yet done

- Advisor and wonder movies have not been driven. They use the same AVIFIL32 +
  `ICLocate` path as `opening.avi`.
- The Win16 intro's "black" space renders as dark grey (index value 0x1c).
  That may be the movie's own palette or the 8-bit output palette; it is
  unchecked.

## The Win16 build plays its movies through the disc's 16-bit Indeo (2026-09-28)

The Win16 disc (`civ2_win16`) ships Video for Windows 1.1 setup media in
`VFW_INST\`. Its `IR41.DL_` is Intel's **16-bit** Indeo 4 driver, KWAJ
method 3 compressed and with no stored length. `SETUP.INF` gives the size:

```
node tools/kwaj.js "…/cd/VFW_INST/IR41.DL_" …/civilization-2-win16/vfw/ir41.dll --size=774960
```

(sha256 `88f156f5…d99721`; `test/test-kwaj-expand.js` checks it.) `lib/apps.js`
mounts it as `c:\windows\system\ir41.dll` and writes `VIDC.IV41=ir41.dll` into
`system.ini [drivers]`. The game calls Win16 MSVIDEO `ICLocate`/`ICSendMessage`/
`ICMessage` in `src/09e-win16-api.wat`. Those load the NE driver and run its
`DriverProc` as a far call.

What the driver needs from the emulator, in the order it hit them:

- **LocalInit(sel, 0, cb)**: its heap goes after the segment's data, and the
  segment grows. DGROUP is 0x4EEE bytes with a 0xB102 heap. A heap at offset 0
  overwrote the data, and DRV_LOAD failed on its own check of `[0xa2]`.
- **DPMI int 31h 06h/0Ah/0Bh/0Ch with the G bit.** It aliases data segments
  11-14 (0Ah) and sets them to limit FFFFFh with G+D, i.e. 4 GB flat. It sets
  D on code segments 2-9 and B on the stack segment, and reads bases back
  with 06h.
- **USE32 code inside a 16-bit task.** The codec lives in segments 2-9 and is
  entered from seg10:0x17f2 with `66 FF 5E xx` (CALL FAR m16:32). The
  32-bit CALL/RET/RETF/JMP/ENTER/LEAVE forms are `$th_xfer32` (handler 477,
  05c).
- **ESP as the guest sees it.** The register file keeps ESP linear. The seg3:0
  thunk switches SS to a flat alias (base 0x02260000 in the run above). From
  then on, every instruction that exposes ESP's value must use the offset
  into SS: `mov r,esp`, `push esp`, `pop esp`, `lea r,[esp+N]` and ALU ops
  between ESP and another register (xfer32 kinds 13-18). The codec refuses
  every frame unless `lea eax,[esp+838h] / sub eax,esp` gives 838h
  (seg6:0x0ef0). Before that fix ICM_DECOMPRESSEX returned -100 on every frame.
- KERNEL `GlobalFix`/`GlobalUnfix` (197/198) and `IsBadReadPtr`/
  `IsBadWritePtr` (334/335, plus the Huge forms 346/347).
- KERNEL `LocalHandle` (11), at seg10:0x2618, when the movie stops. Only a
  skipped or finished intro reaches it; without it, clicking through the
  intro trapped in the codec.
- AVIFILE `AVIStreamFindSample` (163), from the game itself (seg66:0x562a),
  FIND_NEXT|FIND_KEY. It runs only once decoding falls behind the clock.
  That happens in a browser, and headless at `--tick-ms-per-batch=200`, but
  never at the 20 ms recipe above. The Win16 index keeps idx1's
  AVIIF_KEYFRAME as bit 8 of each record's stream word for it.
- MMSYSTEM `timeGetTime` (607) must not go through the Win32 handler. The
  game polls it in a delay loop after the language dialog, the clock-spin
  park armed, and the Win16 bridge trapped (`0xCA16A9F7`) when Enter was
  pressed there.

Where to look when a frame fails: seg10:0x969a maps the codec's internal
status (0..0x16) to an ICERR. The 32-bit decode is seg10:0x16a0 → 0x17f2.
Segment bases in these runs: seg2 0x021a0000 … seg10 0x02220000, DGROUP
(seg19) 0x022b0000.

Headless recipe: `node test/run.js --app=civ2_win16 --quiet-api --no-close
--batch-size=100000 --tick-ms-per-batch=20 --input=400:mousemove:209:280,
410:mousedown:209:280,430:mouseup:209:280,700:mousemove:322:327,
710:mousedown:322:327,730:mouseup:322:327,950:png:a.png,1200:png:b.png`.
The intro's starfield, title and galaxy burst decode frame by frame.
`test/test-win16-use32-stack.js` pins the ESP semantics.

## Gameplay (city screen, naming)

Route to the first city, controlled: `node test/run.js --app=civ2_win16
--no-close --control=PORT --frozen --batch-size=100000 --tick-ms-per-batch=20`,
then drive it with `tools/ctl.js` (Enter through setup, then `cmd keypress:98`
for `b` on the tutorial's "good site for a city"). `ctl key` sends
keydown/keyup only, so letter commands need `cmd keypress:<ascii>`.

- USER `ShowScrollBar` (267), when the city screen opens (its two SB_CTL
  bars).
- The city screen is a child covering the main window, opened *after* the
  map screen's World (454,0) and Status (454,135 178x299) panels. The
  renderer's deep hit test took the first child in creation order, so every
  city-screen button click went to the Status panel. The game answers that
  with "You must close the City Window before the game can proceed". It now
  takes the topmost sibling by z rank (`test-child-from-point-deep-zorder.js`).
- City and rename names are read by subclassing an edit and calling
  `CallWindowProc(WM_GETTEXT)` with a far buffer (after `WM_GETTEXTLENGTH`).
  The packed lParam went to the native edit unconverted, so every city kept
  the terrain name the buffer already held ("Hills", "Grassland")
  (`test-win16-gettext-lparam.js`).

## Civilopedia (Win16, 2026-09-29)

The Civilopedia menu does not show a dialog. Civ2 `WinExec`s
`PEDIA\GET_INFO.EXE`, an 11 MB Authorware 2 runtime (its image is ~750 KB; the
rest is an overlay it reads from its own file). The two talk through
`FindWindow("Get_Info")` and `ShowWindow`, plus a `get_info.txt` Civ2 writes
with the topic. GET_INFO loads `PEDIA\CIVJUMP.DLL`, a small NE, by full path.
It runs as a second Win16 task: see docs/win16-multitask-design.md.

Controlled route: from the setup screens, Enter ×16 (with `step 250` between)
reaches the map. `cmd post-cmd:386` then opens the Civilopedia's
Civilization Advances list; the menu item ids are the WM_COMMAND the bar
sends. After about 240 batches the list is up. A click on a name (for
example 102,117 for Alphabet) opens its page. EXIT on a topic page is at
497,461, and on the list at 425,432.

## Network game over the virtual LAN (Win32, 2026-10-10)

Two seats, `test/test-civ2-mge-vlan-gameplay.js` (uncommitted draft; needs
`CIV2_DIR` = an installed copy and `CIV2_CD_EXE` = the CD's `Civ2\civ2.exe`,
which is mounted at `D:\civ2\civ2.exe` because the CD check opens only that
file). Route: Heralds OK, Multiplayer, Network Game, TCP/IP; the host then
picks Start New Multiplayer Game and walks the setup to the lobby
("Available Players <Waiting for Players>"); the guest picks Join.

- The network layer is `XDaemon.dll` (base 0x10000000; it loaded at runtime
  base 0x765000 in these runs). UDP socket bound to 4994 (discovery
  broadcast), TCP listen on 4993. Its receive loop is at `0x10004831`:
  `recvfrom` at `0x1000487b`; a 6-byte datagram matching the string at
  `0x10013abc` is answered from XDaemon itself (`sendto` at `0x1000494f`);
  every other datagram goes to the app callback `[ctx+0x12]` with
  `(buf+4, len-4, first dword)`.
- The callback is civ2 `0x5420d3`. It checks the magic `0x66606660`, drops a
  packet whose address strings (payload +0x30, +0x50) equal the seat's own
  (`0x5eb1d0`), and otherwise queues it with `0x4d69af` on the object at
  `0x6260f8` (a ring of messages; counters at +0x5dc0/+0x5dc4, type at
  payload +4).
- The guest's Net Name dialog's edit field is `MSEditBoxClass`, a class
  registered with the wndproc read from a throwaway EDIT via
  `GetWindowLong(GWL_WNDPROC)`. That value used to be the generic native
  marker, so the field had no edit state and the dialog (which refuses an
  empty name) could not be passed. Fixed by da6a67bd.
- **The join works (9cdf1a19).** The host's "Available Players" lobby lists
  the guest, and the guest reaches "We are waiting for the game machine to
  connect"; frames go both ways and the guest's TCP SYN to 10.0.0.1:4993 is
  accepted. Evidence: scratch/runs/20261010T0550Z-civ2_mge-vlan-join-w4.
- **Route gotchas.** Both name dialogs (Net Name, then Game Name) refuse an
  empty name, and **Enter in the name field moves focus to OK instead of
  accepting** -- type the name, then click OK (213,292 / 209,292). The guest
  sends a 120-byte discovery broadcast (type 0, magic, length 0x74, its
  address "10.0.0.2" twice) every few seconds; the host answers it only once
  its lobby is up.

### Host internals, and a misdiagnosis to avoid (2026-10-10)

**Read this first:** the section below was written while the host was still
sitting at its empty Net Name dialog -- the "lobby" screenshot it relied on
came from a run before da6a67bd. So "the host never runs the pump" was true
but was not an emulator bug: the host's network session (`0x416d80` builds
it, `0x416ddd` runs it, both called only from `0x4325e3`/`0x432616` in the
MP setup function `0x431ba0`) had simply not started yet. That session
installs the pump idle callback `0x418eca` on the main window's modal loop
(push at `0x417661`) -- the guest did so once and pumped 11.2M times. The
lesson: when a seat "never answers", photograph that seat at the moment of
the claim, and walk its EBP chain (saved EBP at [ebp], return at [ebp+4]) to
see which dialog it is really in. Stale-entry stack scans misled here.

- The queue is a 2000-slot ring of `{from, msg copy, len}` (head +0x5dc0,
  tail +0x5dc4, count +0x5dc8 of the object at `0x6260f8`); the only
  consumer is `0x4d6ff6`, called only from the network pump `0x460379`
  (`thiscall` on `0x6217a0`, 117 call sites). The pump bails while any of 18
  flags at this+0x794..0x7dc is set or `XD_InFlushSendBuffer` is nonzero.
- On the host route the pump is **never called** (0 hits for the whole run,
  `--count`), so the queue only grows and nothing is ever sent -- not even
  the host's own broadcasts (`XD_SendBroadcastData` thunk `0x55ad3a`, called
  from `0x4508a1` <- the generic net-send `0x45094d`).
- The lobby is the generic dialog runner `0x54bad5`: if the dialog object
  has an idle hook at +0x250 it loops calling it, otherwise it runs the plain
  modal loop `0x565ce0` on `[obj]+0x48`. The modal loop pumps one message
  (`0x407a60` -> `0x55b57f`) and calls an idle callback at this+0xa4 when
  set. The host lobby takes the plain path with no callback (0x565d88: 0 hits
  over 505K loop turns).
- Every site that installs the network idle callback does so through the
  setter `0x407d70`, gated on the network mode byte `[0x5da722] >= 3` (it
  reads 3 in the lobby): `0x542893` (pump only, 14 sites) and `0x4a0bf0`
  (pump + a 0x4b0 timeout, sites `0x4a1c6c`/`0x4a2055`). The setter is never
  called on the host route. The +0x250 setter (`0x5447e1`) has no references.
- No SetTimer, timeSetEvent or CreateThread on the main thread; sockets use
  WSAAsyncSelect only (UDP FD_READ as 0x401, TCP accept/close as 0x402, to
  XDaemon's hidden windows -- its wndproc is `0x100047d0`).
- Open: what drives the pump in the lobby on real Win98. Candidates: a
  dialog-runner idle hook installed some other way, or a branch on the host
  route (a failed check during Open Game) that skips the dialog code which
  would install it.
- Probe recipe: `CIV2_VLAN_HOST_ONLY=1` stops at the lobby (one seat),
  `CIV2_VLAN_LOBBY_DUMP=ADDR:LEN,...` dumps guest memory there (256-byte cap
  per dump), `CIV2_VLAN_TRACE_API=...` replaces the default socket trace, and
  `CIV2_VLAN_{HOST,GUEST}_EXTRA` adds run.js flags. Batch numbers are not
  stable between runs (3K-4K batches/s, varies with flags), so do not aim a
  `--trace-from` window at the lobby; dump over the control channel instead.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `civ2_mge` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json` (marginal). Args: `--app=civ2_mge --batch-size=100000 --tick-ms-per-batch=20 --no-spin-park`, max-batches 3400, window 3150:3400.
Without `--no-spin-park` the game never leaves "Building World": after menuend.wav finishes it polls `PeekMessageA(hwnd=0, 957, 957, PM_REMOVE)` (ret 0x0055b6c7) and the spin-park parks that loop for good (no progress to batch 6000, with or without the branch clock). With `--no-spin-park` the "In the Beginning" screen appears and Enter continues to the map.
Inputs: Heralds OK 700/720 (320,328); Enter every 100 batches 1400-2500 through setup; from 3000 a 25-batch cycle of Enter, 'b' (build city), Enter, numpad move, Space.
Frames: 3155 Roman map still drawing, settlers in the unit panel; 3275 Rome founded under the "Your First City" tutorial; 3375/end Rome on the map with the end-of-turn prompt. Little visible motion; PeekMessage-dominated.
Box CPU: window 42.7 s user, run ~119 s. Exact across D, D2, `0x6ffdb7 --no-fpu-direct`, `0xffdb7` (21047147 API calls).

### Why the peek park stalled "Building World" (fixed 2026-11-30, fix/merge-small)

It was not a wait. The world builder's per-element loop at `0x48a4d7..0x48a616`
(entry `0x48a314`) copies one byte per element (`[ebp-0x24]` source, +2;
`[ebp-0x34]` destination, +6) and then calls `0x4028ec` -> `0x402120` ->
`0x55b6fe`, which drains `PeekMessageA(0, 0x3BD, 0x3BD, PM_REMOVE)` from
`0x55b6a6` (return `0x55b6c7`). Each pump is the same call site, same ESP,
no other Win32 call in between, and only about a dozen blocks of work -- so
all four conditions of the empty-PeekMessage detector held, including the
work bound, and every K=8 elements cost a whole park. Guest stack at batch
2600: `0x55b6c7` @ESP, `0x55b709`, `0x40212b`, `0x4028f7`, `0x48a616`.

The detector now also hashes the 256 bytes above ESP at each empty peek
(`$peek_spin_stack_hash`, `$peek_spin_stack_bytes`) and only extends a run
when they are unchanged: this loop advances two locals in its frame every
pump, a loop that only waits for a message does not. `--peek-spin-stack-bytes=0`
restores the old detector for an A/B. With the default the route works
without `--no-spin-park` (`--app=civ2_mge --batch-size=100000
--tick-ms-per-batch=20`, same inputs): Roman map with Settlers at batch 3400,
260 empty-peek parks still taken elsewhere. Evidence:
`scratch/runs/20261130-merge-stack/small/` (`civ2-fix2-3400.txt`,
`civ2-fix2-end.png`, `civ2-park-stack2600.txt`).

## Current media gate, 2026-12-07

[The fresh two-variant verdict](civilization2-tier-a-current-main-verdict-20261207T1228.md)
finds missing registered CUE tracks in both fixtures, including each Track 01.
Current-main production media preflight fails with ENOENT before either guest
can launch. This supersedes historical local-media availability, not historical
game observations; neither original Win16 nor MGE receives a current gameplay
or release promotion. Exact missing paths, sizes, archive recovery hashes and
distinct executable identities are recorded there.

## Exact MGE recovery and current-main gameplay, 2026-12-07

[Run 1388](civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388.md)
removes MGE's missing-track blocker using the hash-verified registered original
ZIP, recovering only Tracks 01 and 04–12 while preserving all 150 present
hashes. The production mixed-mode adapter passes before and after one current
committed-main original. The Roman map and Rome founding are visible; FIRST
1 and founded-city BEST 3351 both pass full 512 MB, all-instance globals and
all 19 complete host-part restore comparisons before STEP, then exact +40 and
normal QUIT. City detail, distinct displacement, later-year, browser and audio
gates remain open. This does not change the Win16 fixture verdict or promote
MGE to release readiness.

## Rome continuation and black tutorial boundary, 2026-12-07

[Run 1436](civilization2-rome-city-orders-and-turn-20261207T1436.md) authenticates
1388 BEST3351 and passes the full 512 MB, both instances' 4,415 globals and
all 19 complete canonical host JSON/blob comparisons after all serializers,
before STEP, then exact +40. Your First City closes; the next black tutorial
remains after ordinary OK, Enter and Escape through 3751. City detail and
orders remain unqualified. A read-only diagnostic error then closes the
controller scope; native supervision cleans up without a normal-QUIT claim.
No retry, new checkpoint or generic fix; preserve 1388 BEST. Media pins pass
before and after, CPU/FPS are null, and broader release gates remain open.

## Original initial audio contract, 2026-12-11

Run `civilization2-mge-original-audio-20261211T2972` is **Win32 MGE only**.
Its initial intro PCM already works: no new audio API defect or runtime fix
is demonstrated. This does not qualify menu music, CD playback, physical
audibility, tempo, sync, or release readiness.

The original registered `installed/civ2.exe` is still 1,970,688 bytes,
SHA-256 `f5196e31a6bc1331e503064b38feafc1353141735650079d90f95079edb04c40`.
All 662 regular fixture files hash unchanged before/after, including the
original executable, native DLL, codec, config, CUE and all twelve actual
disc tracks recovered in 1388. Unrelated dangling laptop symlinks are recorded
and untouched. No new media, drive alias, substitute track, driver bypass,
volume change or maintained-registry edit is involved.

The actual first device request is numeric MCI open of **`cdaudio`**, not a
MIDI assumption: the host selects registered drive D: with tracks 1–12. MGE
sets `MCI_FORMAT_TMSF` (10) and queries `MCI_STATUS_NUMBER_OF_TRACKS` (3).
The observed CD device stays stopped; there is **no MCI_PLAY and no MIDI
playback** in the successful bounded scope. MCI initialization success is
therefore not evidence of music playback.

After the native Heralds prompt's existing selection is accepted with one
balanced mouse pair, the game reads `D:\civ2\video\opening.avi` from the real
mixed-mode data track. Its audio format is PCM 22050 Hz, stereo, unsigned
8-bit. The game opens waveOut with CALLBACK_WINDOW to its main HWND
`0x10006`. All **123 accepted 8192-byte buffers (1,007,616 bytes)** match the
corresponding original AVI audio bytes and the passive output tap's SHA-256,
in order. Buffer 14, for example, has 7,533 nonsilent samples and range
112–135, hash `1738a8a697e402302744fb644109b120cc525e93edff988d2dc1ed5a2170925e`.
This establishes actual varying source/output data, rather than API init.
Voice gain remains 1; the tap reports the original centered pan gains
0.7071067811865476 / 0.7071067811865475. There are 123 scheduled completions,
123 accepted completion-pump results, and **116 actual DispatchMessageA
MM_WOM_DONE (0x3bd) entries** with the correct wave handle and scheduled
header addresses, followed by refills. These counts do not claim every
completion was dispatched before the stop.

The output tap is passive and precedes gain application/device rendering.
The ordinary Node CLI has **no AudioContext**; PCM delivery here does not
prove that a physical speaker rendered anything. The unchanged defaults are
1000 blocks/batch and service clock 5000 blocks/s, with the original calendar
and app registration. At batch 86005 the native title/movie windows exist,
but the retained canvas is black and the menu has not been reached. Menu/CD
music remains unproven; there is no missing-original-media blocker and no
evidence supporting an invented MIDI/CD-driver repair or clock adjustment.
An actual device/browser observation under unchanged media remains necessary
for audibility; continuity/tempo/sync require their own measurements.

The loaded module read and WebAssembly.compile both hash
`92b07e9c316302287fd6cbd248c762a8cb3730016cae55bafa8d11bb8f3aba9f`.
Its 157 WAT inputs are read from committed main
`2b3485b0c3049fd06eba8351a502d4cab0cde83f` in memory, excluding concurrent
foreign WAT edits. Actual post-preload reads match 132 tracked source files;
22 pngjs dependency reads are separately pinned. This is not a claim of a
complete compiler/host read closure. Runtime is Node 24.22.1. The source
commit, actual module observations, relevant foreign diff and observer inputs
are retained without module/media/source-tree copies.

Two earlier scopes ended exit 1 after authored diagnostic mistakes
(unsupported `state` command; nonexistent `get_reg_base` export). Both were
closed with `leaked:false`, excluded from the final qualification, and their
endpoints were never reused. The longer second scope also does not establish
whole-intro continuity: its naive sequential raw-AVI comparison matches only
124 buffers, while later output enters the game's own sample conversion
code (`0x58d78c`); that observation does not isolate an emulator defect.
The separate fresh final scope uses only the prompt click, stops at initial
audio, receives normal QUIT, and exits 0 with `leaked:false`. No city, unit,
turn, map route, snapshot/replay, performance run, Wine reference or Boat box
is involved. Box ID/state/expiry/create/delete/stop receipt are all null.
Run-local source/output, completion and media checks pass. This is a
documentation-only finding, with no new locked-build or regression claim.

## Original intro/video startup: precise caller blocker (2026-12-11, T2988)

Run `scratch/runs/civilization2-intro-video-20261211T2988/` investigates the
original startup, not the existing fast-clock movie test or gameplay. **The
first frame decodes to nonblack guest pixels, but the movie stays black because
the guest does not reach its next paint/advance call. An early native pointer
skip reveals the original title image; the startup choice dialog is still
unreached, waiting in the game's audio-only drain loop.** No production API
contract defect was isolated, so this is a causal-blocker finding, not a fix.

Identity: main `621d276f9970f0b0026630d8cbc07437e269d565`, Node 24.22.1,
original registered `civ2_mge`, all 662 regular fixture files unchanged. The
actual module read and WebAssembly compilation both hash to
`82079e28c12349c16367df5c2dbb42df604eb5aca2613949c56d871b7c82acf7`
(2,755,782 bytes). The run compiles that commit's 157 WAT inputs in memory and
pins its generated region mirror, excluding concurrent queue/newness WIP.
`actual-source-reads*.json` records actual host reads; `runtime.patch` records
the foreign source differences. This is a committed-WAT/recorded-host run,
not qualification of those concurrent changes. Default batch 1000, service
clock 5000 blocks/s, tick override 0, renderer, codec, audio settings and gains
are retained. Each step acknowledges at most 1000 batches; no timeout increase,
forced guest state, direct game command, media replacement or feature disable.

The original path opens `D:\Civ2\VIDEO\Opening.AVI`, calls AVIFIL32 and
`ICSendMessage(ICM_DECOMPRESSEX=0x403e)` through the installed guest
`ir41_32.dll`, and returns success. It does **not** create an MCIAVI transport:
that table is empty, the only host MCI device is stopped `cdaudio`, and there
is no `MCI_PLAY`. Thus a missing `WM_MCINOTIFY` is not this intro's completion
mechanism. This task does not repeat the preceding PCM proof or establish
CD music, audio continuity or physical audibility.

At batch 86005, the movie HWND `0x10008` is visible at `(0,120,640,240)`,
focused, captured, and above its black cover `0x10007`. Both canonical surfaces
contain zero nonzero bytes; the covered main title surface already has image
data. The compositor is faithfully showing those black surfaces, rather than
hiding a painted movie window. The guest movie object `0x074fe5a8` has advanced
from frame 0 to 1 after exactly one video read/decode. Its 640x240 indexed DIB
contains 153,600 pixels in indices 10..20, with nonzero palette colors
`0x191919` through `0xc8c8c8` (814 pixels differ from the background index).
This establishes nonblank decoder output, not full-frame codec fidelity.
Read-only FFmpeg source statistics separately confirm nonblack source frame 0;
FFmpeg is not used by the emulator or as a Windows behavior reference.

The original caller explains the missing paint:

- `0x581e0d` decodes the first frame through `0x5827f1` before setting playback
  flags and starting audio. Painting the pending DIB occurs on a later call,
  at `0x5829ae` -> `0x4024a0`, before the next decode.
- The modal pump `0x55b57f` dispatches a queued message and returns. Its idle
  branch `0x55b5c5` -> `0x402120` -> `0x55b6fe` drains only `WM_WOM_DONE`
  (`0x3bd`, `PeekMessageA(NULL,0x3bd,0x3bd,PM_REMOVE)`), then calls movie idle
  `0x581790` -> `0x5827f1` once that filtered drain empties.
- During intro audio, seven pending `WM_WOM_DONE` messages repeatedly surround
  the native refill/sample-conversion caller `0x5767c9` / `0x58d78c`.
  Probes in scope 3 show zero movie-idle calls at 86005. At 112740, the first
  idle call finally runs after audio has ended; `0x58283c` reads its stopped
  flag, takes `0x58285d` -> `0x582195`, and clears playback before the painter.
  Frame count stays 1. This is audio completion without visible movie playback,
  not successful playback of 1380 frames or a codec-format refusal.

Input must be timed while the ordinary modal pump still runs. Scope 2's late
balanced click at 126005 has no observed effect. Scope 3's late balanced Escape
is dequeued/routed to the focused movie HWND but remains queued (nine posts);
there is no dispatch proof. In fresh scope 5, a balanced pointer sequence at
86005/86010 dispatches `WM_MOUSEMOVE` to `0x10008` at 86042. The game's installed
callback `0x452db1` runs once and clears the cover's modal-running flag through
`0x565dfb`; `0x452c29` is reached once. Cleanup stops ICM, releases capture,
hides and destroys both movie windows. Down/up also dispatch at 86112. The
callback occurs before those down/up dispatches, so the evidence credits the
pointer sequence, not specifically its button-down. `movie-final.png` is the
reviewed original title image at 116010, with focus on main HWND and no capture.

The remaining menu dependency is exact: after skip, `0x415839` calls
`0x452e10(107,0,1,0)` for original `menuloop.wav`; `0x453068` then calls
`0x402120`. At 91010 and 116010, the live EBP chain remains
`0x58b512 <- 0x55b6e3 <- 0x55b709 <- 0x40212b <- 0x45306d <- 0x41583e`,
with three continually refilled `WM_WOM_DONE` posts. The instruction after that
sound call, `0x415841`, has not been reached. The startup choice dialog is not
visible, so `menuReached=false` despite the visible title and menu bar. The
no-skip completion path similarly enters looping menu audio from its completion
callback while the cover is still present. This identifies the native wait
dependency under the unchanged service clock; it does not prove a specific
WinMM/PeekMessage/renderer bug or justify changing queue priority, EOF returns,
audio behavior or calibration. Those changes require a separate demonstrated
contract violation or owner-supplied Windows reference.
The recorded host source explains the CLI completion producer:
`wave_out_schedule_done` and `_pumpWaveOutCompletions` in `lib/host-audio.js`
use the stream cursor/due-byte frontier, with the no-AudioContext stream cursor
derived from guest audio time; `test/run.js` supplies `guestClock.publish()`.
This finding applies to the tested CLI host. Browser AudioContext pacing and
whether its drain can empty are untested here.

Scopes 1, 3 and 4 close with authored harness errors (region-mirror mismatch,
undefined diagnostic `mem32`, invalid control action spelling); they are
retained and not reused. Only their pre-error observations are cited. Scopes 2
and 5 receive normal QUIT, controller/child exit 0, `leaked:false`; the outer
exec handle for scope 5 reports 143 despite the native receipt and controller
both recording 0. Readings of the destroyed movie object's former storage
after skip are excluded. The final snapshot's `physicalUp=true` is authoritative;
an ad hoc eval of a nonexistent renderer field is excluded. No runtime fix,
FAIL/PASS regression, locked-build pass, gameplay, performance or Boat-box
claim is made. Box ID/state/expiry/create/delete/stop receipt are all null.

## Browser original startup reaches its choices (2026-12-11, T3000)

Run `scratch/runs/civilization2-browser-audio-drain-20261211T3000/` closes the
browser distinction left open above. **A fresh registered original browser
launch paints the MicroProse intro and, after an ordinary early pointer skip,
shows the original startup choices.** `startup-choices.png` was reviewed:
Start a New Game, Start on Premade World, Customize World, Begin Scenario,
Load a Game, Multiplayer Game, View Hall of Fame, View Credits, OK and Cancel
are visible. Nothing was selected; the process was stopped at this checkpoint.
No WinMM/browser contract defect was demonstrated and no production code was
changed. This does not resolve or invalidate the preceding CLI observation.

The run uses headful Chrome 151, Node 24.18.1, the existing registered
`civ2_mge` manifest, original media, codec, sound settings and default Threads
mode (512 MiB). All 662 regular fixture files and 28 symlinks are unchanged
before/after. The cosmetic launcher had omitted the registered app's option;
the observer restored that option in the page, then used trusted Launch.
The only guest input was a balanced Heralds OK click at page `(391,550)` and a
balanced early movie click at `(391,450)`; all observed pointer events have
`isTrusted=true`. The pointer move itself may activate the native skip, as in
T2988. There was no guest-state edit, media replacement, sound disable, clock
override, timeout increase or queue-priority change. Browser defaults include
the existing 100000-block Worker slice; the CLI observation used its own
1000-block default. This is a successful ordinary browser path, not a controlled
experiment attributing the difference exclusively to one host parameter.

Actual `WebAssembly.compile` bytes and the page instantiation identify module
`701be72b7018a11a5b09abee4c7dfae29e880b5ebb4a8d8e023ec91c6aa5615e`
(2,717,096 bytes). The recorded host passes that compiled module to the guest
Worker; no separate Worker byte digest was captured. The 264 fetched source
bodies, including 157 WAT/WATX inputs, were hash-checked and reconstructed in
memory from Git `3e9d52622cf6976a69cee80e19b9e0e3433ed2b1` plus
`runtime-start.patch`. That patch contains only the concurrent Win16 worker's
`win16_GetMessage` adapter change; this is explicitly a recorded-WIP module,
not clean-main qualification. No source tree, module or media copies are kept.

The bounded live observations establish why browser startup can proceed:

- The AudioContext remains `running`. All 173 accepted 8192-byte submissions
  use 22050 Hz, stereo, 8-bit stream audio with unchanged frequency. Completions
  1..169 occur once each, in submission order, at or beyond their matching
  cumulative byte frontier (0..512 bytes past it). Their AudioContext spacing
  is 174.15..197.37 ms, around the 185.76 ms buffer duration. Four buffers remain
  pending when observation stops; they are not falsely reported complete.
- All 32 active one-second guest samples have zero queued messages, while the
  stream still holds outstanding headers and continues refilling. Native movie
  idle `0x581790` reaches 135422 hits and painter `0x5829ae` reaches 228 before
  skip; `movie.png` independently shows the decoded MicroProse title. Thus
  outstanding audio buffers do not imply an always-nonempty guest message
  drain on this browser route.
- The native skip callback `0x452db1` runs once. Movie/cover windows disappear
  and startup dialog HWND `0x1000a` and its controls become visible while audio
  continues. The final stack is in the startup dialog's ordinary modal pump,
  rather than T2988's `0x45306d <- 0x41583e` audio-only wait. The attempted
  `0x415841` hit marker stays zero even with the visible dialog; it is not used
  as a valid reachability oracle. Screenshot, live windows and stack establish
  the checkpoint.

Source inspection of `wave_out_schedule_done`, `_armWaveDonePoll`,
`_pumpWaveOutCompletions`, `writeStream`/`getPos`, and the waveOut handlers
matches this distinction: the running browser schedules polls against the
AudioContext stream cursor, whereas the CLI's no-context path is pumped
against guest audio time. The observer records the scheduled-header map removal
immediately before flags/posting, not a separate hardware playback or
per-message dispatch trace. Refill activity and native progress corroborate
delivery without claiming every WOM_DONE was independently observed at dispatch.
No early, duplicate, reordered or retired-registration completion appears in
this bounded sample. Physical audibility, gapless continuity, full unskipped
movie playback and Windows parity remain unqualified. There is no basis here
for a repair, FAIL-before/PASS-after claim, protected service calibration or
Windows-reference dependency; the requested visible-browser stop condition was
met first.

The single browser scope closes normally (exit 0, drained); server, independent
finite watchdog and board helper all have actual wait/EOF receipts and absent
PIDs. The owned browser profile is removed and both emulator slots are released.
The run-local audit verifies media/source recovery, completion frontiers and
closure. No new build, performance, replay or gameplay claim is made. Boat box
ID/state/expiry/create/delete/stop receipt are all null.

2026-12-17: [7428 production nested publisher/getter proof](../perf/civ2-nested-scan-corpus-7428-20261217.md) reproduces 598 full-memory scans per bounded publication and a causal alias-sync RED/GREEN. Binary effects leave callback/shared-producer coverage unproved; no runtime repair, fresh branch-clock capture or perf corpus promotion. Parent OPEN; 6276/6296 failed scopes preserved.
