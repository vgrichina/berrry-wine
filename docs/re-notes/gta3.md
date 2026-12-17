# Grand Theft Auto III (retail, candidate)

Two executables have been tried. The disc-free **portable-1.0** build (next
section) is **playable headless**: New Game plays the intro through "Give
Me Liberty", the player runs on Callahan Bridge, enters the Kuruma and
drives it (2026-12-09, see "Gameplay reached" below). The original retail
install (the sections after it) stops in the SafeDisc 2 loader.

## portable-1.0 (disc-free 1.0 executable), 2026-12-08

Evidence `scratch/runs/20261208-gta3-gameplay/` and
`scratch/runs/20261208-gta3-pending/` (pending overlapped reads, cutscene).
Registered locally as `gta3` in `lib/apps.js` on 2026-12-10; assets are not published.

### Local registration and current-box prerequisite (2026-12-10)

`node test/run.js --app=gta3 --quiet-api --quiet-blocks --max-seconds=170 --max-batches=9000`
uses the owner-provided portable executable, real `Mss32.dll`, a complete
tree manifest and the maintained software D3D8/9 executor when no GPU is
requested. In the local browser select **Grand Theft Auto III (portable
1.0, local)**. The browser uses its normal GPU renderer; its documented
`browserSkipIntro` policy omits scripted input, so press and release Enter
manually for each logo. This registration does not publish or host assets.

The owner/laptop sync at **2026-12-11 10:37 UTC** restored the full
`test/binaries/candidates/gta3/portable-1.0/` tree on this box. The December
11 checks below supersede the earlier missing-media reports. Both pinned
EXE/DLL hashes match; the original `ReadMe/ReadMe.txt`, Miles plugins,
radio audio and game media are present. The older
`unpacked/App_Executables/gta3.exe` remains a different, protected retail
build and is not a substitute. After restoring this tree run:

```sh
node tools/gen-gta3-manifest.js
node tools/gen-gta3-manifest.js --check
```

The generator verifies the documented EXE and DLL identities and refuses
missing essential data. It includes every non-hidden original file under
its installed C: path, including nested files and plugins, excluding only
the separately mounted main EXE and host dot metadata. Every direct
`audio/*` file also mounts at `D:\AUDIO\<UPPERCASE NAME>`; the same bytes
remain available at `C:\audio\...`. `HEAD.WAV` is required. Existing
`lib/app-files.js` policy keeps DLLs/Miles plugins eager and streams audio
and game data by declared size. No executable or protection is modified.

CLI `skipIntro` presses Enter down/up at DirectInput reads 1/3 and 5/7
(`D<n>` triggers), with no fixed batch guesses or guest-clock change; a
plain `node test/run.js --app=gta3 --max-batches=6000` reaches the main
menu (see "CLI skip-intro" below). The first plan (present triggers
P1..P4, written before the tree was here) never fired, because the logo
states present nothing. Explicit CLI `--input` disables the skip plan by
default.

Before that sync, the registered CLI launch failed with ENOENT on the absent
`portable-1.0/gta3.exe` before guest execution (the manifest is also absent).
That registration investigation claimed no title/menu, browser run,
mission play, timing, snapshot, WARP or seal is claimed. Evidence:
`scratch/runs/gta3-registration-20261210T2660/`. Focused synthetic tests
check full-tree inclusion, both audio aliases, required-media and identity
refusals, eager/streamed classes, local-only browser registry parity,
software executor selection and the balanced present-only input plan.

### Original media recovery check (2026-12-11, ops box)

Evidence: `scratch/runs/gta3-media-recovery-20261211T2900/`.
This is the historical pre-sync check; the owner restored the tree at 10:37 UTC.
The registered `portable-1.0/` root, executable, source README and generated
`.wine-assembly-browser.json` are still absent. The candidate root has only
`discs/`, `install-disc/` and `unpacked/`; the disc directory has no images.
The README referenced below as the portable source record is not present.
No concrete portable download URL or recoverable source archive was found in
the inspected local records. The retail Archive.org recovery recipe in
`gta3-byo-20261202.md` describes different media and does not supply this tree.

Read-only recovery searched accessible files in `/home/user`, `/tmp`,
`/mnt`, `/opt` and `/var/tmp`, checked the download/restore locations and
the December 8–10 compressed session records, and indexed 229 of 231 local
ZIP/7z/RAR/ISO/tar archives without extraction. No portable payload or source
README was found. The two failed indexes were AppleDouble `._` sidecars for
Heroes III archives; inaccessible system-private directories are recorded
in the search log. No loose file of the required EXE's 2,383,872-byte size
was found under `/home/user` or `/tmp`.

The existing `unpacked/App_Executables/gta3.exe` hashes to the documented
protected retail identity `2893825d...`, so it was not launched or substituted.
Its `Mss32.dll` **does** match the required complete SHA-256
`d82c6770d80c04318cdba0a504443f233fb2347b428bc672adaa01f71f27b649`;
this one recovered component does not establish a complete portable fixture.
No files were copied from the retail installation into a fabricated tree.

`node tools/gen-gta3-manifest.js --check` was attempted once and refused the
missing portable EXE before manifest generation. The focused synthetic
manifest regression passes; it is not a game run. No guest was launched,
no emulator defect was demonstrated, and no New Game, movement or gameplay
snapshot/restore verdict is possible on this box yet. The external dependency
is the owner's original full portable tree at the registered path, with both
pinned identities, original source README and all media, followed by manifest
generation/check as above. The existing owner/laptop request was accepted via
Telegram **4099** on December 11; this check sent no duplicate request.

### Synced media: current headless driving and verified resume (2026-12-11)

Evidence: `scratch/runs/gta3-drivable-gameplay-20261211T3236/`.
The owner-synced original portable EXE and Mss32 match both complete pins
below. Manifest generation/check pass: 400 companion files, including the
170,891,264-byte `gta3.img`, original `ReadMe/ReadMe.txt`, Miles plugins and
the complete radio WAV set. No guest file was modified or substituted.

The registered `--app=gta3` route passes on main `ab71644ba`, module SHA-256
`875683d271efcef61f5accb0153b2013e4a53b3cd1950195407bf8555d1bb611`,
Node 24.18.1, cooperative guest threads and the default software D3D executor.
The Node 24 locked build and `test/test-gta3-manifest.js` pass. All 157
recorded compiler-input hashes matched the tested source. No emulator
blocker or source repair was needed.

Launch flags were `--app=gta3 --no-build --quiet-api --quiet-blocks
--cpu-blocks-per-second=200000 --control=8327 --frozen --snapshot-control
--trace-input-dispatch --no-close --max-seconds=2400 --max-batches=340000`.
The CPU rate stayed at the documented 200k throughout; no guest-clock
changes, memory writes, mission skips or binary patches were used.

The registry's four balanced DirectInput-read triggers skip the logos.
At b7000 the main menu is visible. Enter down/up across observed presents
855..860 selects Start Game; presents 868..873 select Start New Game.
Keyboard edges use the native renderer/window-message route, with actual
guest dequeue and DispatchMessage observations retained. Thereafter:

| Checkpoint | Batch | Observation |
|---|---:|---|
| Give Me Liberty | 196202 | Mission title, player, car and HUD visibly rendered |
| Callahan Bridge control | 200202 | CTimer 16828 ms, script camera ended |
| Up held for 10 presents | 201102 | Ped x 811.875 → 812.6106; running pose |
| F held for 5 presents, then 65 presents for entry animation | 208304 | In-vehicle byte 1; Kuruma pointer 28231816 |
| Up held for 30 presents | 211504 | Car x 811.9868 → 830.9514 |
| Key released, 3 more presents | 211905 | Car coasted to x 833.8367; ped still aboard |

Selected before/after PNGs show on-foot movement, the Kuruma, driving and
the restored scene. The route ends with 2169 presents, zero renderer declines
and zero dead executors. No deeper mission completion is claimed here.

The gameplay snapshot saved at b211906 on the next loop top after a single
bounded step, with no refusal. The retained **only** snapshot is
`verified-gameplay.wasnap` (89,583,305 bytes, SHA-256
`a958d679ecddf4c75f19f6f3ff9f6289144005f86f91bdf6162d0c11575d91eb`).
The run-local `verify-resume.cjs` uses the session/format contracts of
`tools/snapshot-verify.js`, bootstrapping from the actual driving state:
save at the restored batch, continue 400 batches, restore and repeat, then
save an immediate round trip. Memory hashes, 89,819 import crossings and
their digest, all 19 host-part digests, and final PNG bytes agree; both
continuations produce three new presents. All 22 non-META chunks agree on
round trip. All three final verification guests exit 0; their supervising
scope reports `leaked:false`. Temporary snapshots were removed after checking.

Use the retained `runtime.wasm` and original media with the same execution
flags (including `--control=8327`); add
`--snapshot-load=scratch/runs/gta3-drivable-gameplay-20261211T3236/verified-gameplay.wasnap`
and `--wasm=scratch/runs/gta3-drivable-gameplay-20261211T3236/runtime.wasm`.
The saved CPU rate is unchanged. `resume.cjs` in the run folder validates
both hashes and supplies the full bounded, frozen launch recipe; wrap it
with the normal emulator lock/supervisor before launching.

Harness failures are retained explicitly. An initial raw `--input=P...`
attempt stayed at the logos: present triggers belong to the registry skip
plan, not the general input parser. That scope was closed before a fresh
ordinary launch. The first restore checker wrongly expected a later save to
reset a digest already armed by loading; its guest restored and exited 0,
but the checker failed. The corrected identical-window comparison above
passes. The live route printed complete shutdown statistics and its guest
and supervisor PIDs disappeared, but the outer tool session returned 143
without the route supervisor's terminal receipt. Its containment status is
therefore recorded as unknown rather than inventing a receipt; final restore
scopes have complete receipts. No stale endpoint was reused after closure.

- Tree: `test/binaries/candidates/gta3/portable-1.0/`, staged by another
  session (see the candidate README for its source).
- `gta3.exe`: 2,383,872 bytes, SHA-256
  `3b33e8248ca1d1ff0ea8e8d89f953e4b369ffc45968c51bf3489d42bfccc8f48`.
  Plain PE, entry `0x5c1e70`, no SafeDisc sections.
- `Mss32.dll`: SHA-256
  `d82c6770d80c04318cdba0a504443f233fb2347b428bc672adaa01f71f27b649`.
  It is loaded as a real PE at `0xa82000` (origBase `0x21100000`).
- `models/gta3.img`: 170,891,264 bytes, streamed with overlapped ReadFile.

Engine facts: RenderWare on D3D8, which runs on our D3D9 backend
(`--d3d9-gps=software`); DirectInput8 for keyboard and mouse; Miles for audio.
Four threads: main; T1 is the CD-streaming thread (waits at `0x40614f`); T2
and T3 belong to Miles.

### Headless commands

Run these from the repo root, with the CD audio mount explained below.

```sh
G=test/binaries/candidates/gta3/portable-1.0
MA=(); for f in $G/audio/*; do b=${f:t}; MA+=("--vfs-mount=$f=D:\\AUDIO\\${b:u}"); done   # zsh
node test/run.js --exe=$G/gta3.exe '--vfs-include=**/*' "${MA[@]}" \
  --d3d9-gps=software --quiet-api --quiet-blocks --no-close \
  --input=1000:keydown:13,1010:keyup:13,2000:keydown:13,2010:keyup:13,3000:keydown:13,3010:keyup:13,6400:png:menu.png \
  --max-seconds=170 --max-batches=7000
```

| Screen | Batch (uop on, default) | How |
|---|---|---|
| Logo movies | ~400-3000 | skipped with Enter at 1000/2000/3000 |
| Legal/title splash | ~3000-5500 | waits |
| Main menu | ~5500 (capture at 6400) | |
| New game, loading screen | from ~6800 | Enter at 6550 and 6750 ("Start game", then "New game") |
| Loading bar full; CPathFind preparation | ~62000-70000 | |
| "Converting textures to optimal format" | ~98500-107000 (was ~98600-129700 before D3DFMT_P8; see "Texture conversion") | first launch only, when `models\txd.img` + `DATA\CAPS.DAT` are absent |
| Title splash while main loads (old deadlock point ~185000 passes) | ~170000-235000 | |
| Level splash (`loadsc`) | ~250000-285000 | |
| Intro cutscene, 3D world | from ~290000 | slow: ~120 game-ms per 1000 batches; see "Current state" |

- Speed: about 110-150 batches/s with software D3D on the loaded laptop.
- Snapshots: save at the menu with `--snapshot-save=6500+300:F.wasnap`, and
  at the loading screen with `45000+1000`, then `--snapshot-load`. A snapshot
  holds game memory, so keep it in the scratchpad and never in evidence. It
  is bound to the module hash, so rebuild means re-save.
- `--no-uop` cannot load a uop-on snapshot (the run fingerprint differs).

#### Why each piece of the command is there

- **Logo movies:** there is no DirectShow, so
  `CoCreateInstance(CLSID_FilterGraph)` gets `REGDB_E_CLASSNOTREG`. The game
  then sits in GS_LOGO_MPEG until a key arrives; Enter skips each movie.
  The movies are not played; this is a gap, not a bug.
- **CD check:** the game polls `GetDriveTypeA` and `D:\AUDIO\HEAD.WAV` on
  the CD drive (D: is our empty DRIVE_CDROM). The portable tree carries the
  radio WAVs in `audio/`, so mounting them file by file as `D:\AUDIO\<NAME>`
  passes the check. No disc image exists.

### Blockers fixed (all on main, 2026-12-08)

| Commit | Blocker | Fix |
|---|---|---|
| `c38b978f0` | GetOverlappedResult unimplemented (batch 469, return `0x406084`): CD-stream thread reading gta3.img | Positioned overlapped ReadFile on a handle without a completion port completes synchronously: it fills Internal/InternalHigh and signals hEvent. GetOverlappedResult reports that, and gives ERROR_IO_INCOMPLETE for STATUS_PENDING with bWait=0 |
| `746d62d00` | "DirectX 8.1 required" (`0x581073`): GetDXVersion's LoadLibrary("dpnhpast.dll") failed | dpnhpast is a static system-module identity, with no COM class |
| `5447bd739` | RenderWare creates four ps.1.0 pixel shaders and quits if any fails | D3D8 CreatePixelShader takes ps.1.0-1.4. ps.1.0 is compiled as 1.1, and GetFunction returns the caller's bytes |
| `5e8984ac3` | Camera raster refused: client rect stayed 648x476 after fullscreen CreateDevice | Fullscreen CreateDevice/Reset run WM_NCCALCSIZE on the device window |
| `94646cffa` | CreateIndexBuffer(DYNAMIC\|DONOTCLIP\|WRITEONLY) refused | DONOTCLIP and POINTS are valid buffer usages |
| `94646cffa` | New game: Reset with the CreateDevice block (SwapEffect FLIP) refused, device left lost, game parked in WaitMessage | The D3D8 Reset adapter maps FLIP to DISCARD, the single-back-buffer model CreateDevice already uses |
| `8f87a4df1` | Loading hang: an infinite heap walk at `0x5bca50`, from a heap segment trailer overwritten with "t01\0" | See below |
| `c938ff5d2` | Crash at ~70055: car-path-link table overflow | D3D CreateDevice sets PC=24 and x87 add/sub/div/sqrt honor it; see below |
| `21b5f3194` | Deadlock at ~185000: CdStream sync race made likely by synchronous overlapped ReadFile | Overlapped ReadFile on FILE_FLAG_OVERLAPPED files is truly pending (ERROR_IO_PENDING, timed completion); see below |
| `4d8eac124` | Crash in the first controllable frames: "ibuf N was never created or was released" | The D3D9 GPU-stream buffer cache no longer evicts the index buffer an indexed draw just looked up; see "Gameplay reached" |

How the loading hang was found:
- `CreateFile("DATA\MAPS\generic.IDE ")` failed: gta3.dat paths keep a
  trailing blank, which Win32 strips.
- With no IDE loaded, every `CModelInfo::GetModelInfo` (`0x50b870`) missed,
  and `CDirectory::AddItem` (`0x473600`) overran the fixed extra-objects
  directory into the heap.
- The fix: the VFS drops trailing periods and spaces from the last path
  segment.

The [fs] trace now shows every IDE and COL opening. The remaining
CreateFile failures are expected: `gta3.set`, `playback.dat`, `record.dat`,
`c:\MP3\.`, and the Miles `*.asi/*.flt/*.m3d/*.mix` probes.

### Rendering

The title splash, main menu and loading screen render correctly in software
D3D. Captures: `menu-6400.png`, `menu-rebased-6400.png`, `ld2-45000.png`,
`ld3-70000.png`, `pc24-120k.png` (texture-conversion dialog). Headless GL
has not been tried yet. The intro cutscene's 3D world renders from ~290000
(`v-295000.png`).

### Fixed: CPathFind car-path-link overflow (batch ~70055), `c938ff5d2`

**Symptom.** The host aborted with `ESHAREDHEAP_ACCESS`: CPathFind::
PreparePathDataForType (`0x429c20`, `this` = ThePaths = `0x8f6754`) ran
`or word [ebp+edx*2+0x64], -1` at `0x429caa` with a float in `ebp`. The
CCarPathLink array (`+0x26840`, 24 bytes, 2076 slots, ending at
`m_mapObjects` `+0x32ae0`) held 2784 links, 717 of them exact duplicates,
and the extra ones had overwritten the map-object pointer table.

**Cause.** Links are deduplicated by bit-exact compares of pos.x/y and
dir.x/y. There are two dedupe loops:
- `0x42a447`: compares stored floats with temp-node floats (`fld m32` /
  `fcomp m32`). This one was always right (`--count` and a value probe show
  it finding every duplicate it sees).
- `0x42a8b0`: compares stored floats with **register-held** midpoints and
  directions (`fld m32` / `fcomp st(i)`), computed at `0x42a81e..`
  (`fadd`, `fmul 0.5`, `fdivr`). Its adds go through `0x42a930`.

The second one only matches when the arithmetic rounds to 24 bits. GTA
creates its device with BehaviorFlags 0x20 (no `D3DCREATE_FPU_PRESERVE`), so
real D3D8 has put the x87 in PC=24. We never touched `$fpu_cw`, and only
FMUL honored PC=24.

**Fix.** CreateDevice sets `cw & ~0xf3f | 0x3f` unless FPU_PRESERVE (Wine's
`setup_fpu`), and `$fpu_pc24` rounds FADD/FSUB/FDIV/FSQRT as well as FMUL.
The link count is now 2071 at batch 78000.

### Fixed: CdStream sync race, main waited forever (~batch 185000)

**Symptom.** After texture conversion the picture froze on the bare
title and every thread blocked:
- main: CdStreamSync (`0x406010`), in `WaitForSingleObject(channel
  semaphore, INFINITE)` from `0x40604a`;
- T1 (stream thread, `0x406140`): waiting on gCdStreamSema, idle, with an
  empty queue;
- channel 0 (`0xb0cd0c`, 0x30 bytes: +4 nSectorsToRead, +0xd bLocked,
  +0xe bInUse, +0x10 status, +0x14 semaphore): nSectorsToRead = 0,
  bLocked = 1.

**Cause.** The game's sync is racy:
- Main tests `nSectorsToRead != 0` (`0x40602c`) and only then sets bLocked
  (`0x406040`).
- The thread clears nSectorsToRead (`0x406245`) and then releases the
  channel semaphore only if bLocked (`0x40624c`).

If the thread's tail runs between main's test and its store, the release is
skipped and main waits forever (51 requests, 48 sync waits, 47 releases in
the old 160k-192k trace). `c38b978f0` completed positioned overlapped
ReadFile synchronously, so the stream thread's whole tail ran at the first
thread switch after ReadFile, and a cooperative switch can land between
main's two instructions (the `jnz` at `0x406030` ends a block). On Windows
the read takes milliseconds, so main is always parked in its wait first.

The game opens gta3.img with FILE_FLAG_OVERLAPPED only when
`[0x6212bc]` = 1 (CdStreamInit sets it at `0x405cd2` together with
FILE_FLAG_OVERLAPPED in the open flags `[0x6212c4]`; a fallback at
`0x405d74` clears both), and its OVERLAPPED has no hEvent: it waits on the file
handle through GetOverlappedResult(bWait=TRUE).

**Fix (owner-approved option 1, generic).** Overlapped reads are truly
pending (`src/09a7d-handlers-shell-file.wat`, `$ovl_*`):
- ReadFile with an OVERLAPPED on a handle opened with FILE_FLAG_OVERLAPPED
  (no completion port) returns FALSE / ERROR_IO_PENDING with Internal =
  STATUS_PENDING. The hEvent, or else the file handle, is unsignalled.
- The transfer completes on the guest clock after `1 + bytes/16384` ms
  (~16 MB/s, a cached IDE disk, no seek model; a 2 KB sector read is 1 ms).
  The bytes are copied at issue, and only the status is deferred: Win32
  leaves the buffer undefined until completion, and copying at issue keeps
  the lazy-mount park and any error on the issuing call.
- Completion is polled on every API dispatch, by whichever thread runs.
  It writes InternalHigh, then Internal, and signals hEvent (the file
  handle needs no event: the waits ask the table).
- GetOverlappedResult: bWait=FALSE gives ERROR_IO_INCOMPLETE; bWait=TRUE
  parks the caller with Sleep until the deadline and retries.
  WaitForSingleObject[Ex] and WaitForMultipleObjects[Ex] on a pending file
  handle or op event do the same; a finite timeout shrinks, and a zero
  timeout is WAIT_TIMEOUT. MsgWaitForMultipleObjects on a pending file
  fails fast (crash_unimplemented), as does a zero-timeout
  WaitForMultipleObjects.
- CancelIo (new export) and CloseHandle complete pending ops with
  STATUS_CANCELLED.
- Test: `test/test-overlapped-pending.js`.

### Current state: intro cutscene starts (~batch 290000)

With pending reads, main no longer deadlocks at ~185000 (`p-185k.png`,
`p-200k.png`): the game reaches gGameState 9 (GS_PLAYING_GAME, `0x8f5838`)
by 200000. Afterwards:
- 200000-230000: the title splash stays up while main loads data. CTimer
  (`0x885b48`) advances only between loading steps. The CRecordDataForChase
  files `data\paths\chase*.dat` are read with one SetFilePointer + 4 KB
  ReadFile per 56-byte record (the CRT buffer is dropped by each seek);
  this is slow but progressing.
- ~240000: black; 250000-280000: the level splash (`loadsc`, blue-tinted
  cast, `u-250000.png`).
- ~290000: the 3D world fades in under the splash, letterboxed: the intro
  cutscene (`u-290000.png`).

- 295000-310000: the intro cutscene plays in 3D (the burning wreck on the
  bridge, letterboxed; `v-295000.png`, `v-305000.png`). CTimer advances
  ~120 game-ms per 1000 batches.

**Next blocker: speed, not a fault.** No crash or hang was found up to
310000. At ~100-150 batches/s on the laptop (software D3D, heavy 3D
frames), the ~75 s intro cutscene needs roughly 500k more batches, about
an hour of wall time, before the first controllable gameplay. Enter and
Space at 300300/301000 did not skip it (CTimer `0x236b` at 306000, the
same pace as without input), so the skip input path (DirectInput8
keyboard, CPad) is unverified (resolved in the next section: input
works and the scene is not skippable). Next steps: run the remaining cutscene on
the box from the 300k snapshot, or find why the keys do not skip it, then
check controllable gameplay.

### Input and the intro scene (2026-12-09, evidence `scratch/runs/20261208-gta3-input/`)

**Keyboard input reaches the game; no emulator bug.** GTA III reads the
keyboard from window messages, not DirectInput. DirectInput8 polls only the
mouse (`GetDeviceState` size 0x14, return `0x5838ab`) once per frame.
- Message loop: `0x582a10`. `PeekMessageA(PM_REMOVE)`, then Translate and
  Dispatch; a game frame (`0x582a50`) runs only when Peek returns FALSE.
- MainWndProc is `0x581790`. On WM_KEYDOWN/WM_SYSKEYDOWN (`0x581a02`) it
  calls `_InputTranslateKey` (`0x583a20`), then `RsKeyboardEventHandler`
  (`0x5849c0`). The handler pointer `[0x8f4388]` = `0x5846c0` leads to the
  CPad key-down handler `0x583f10`.
- CPad keyboard state: TempKeyState.ENTER is `0x775042` and
  NewKeyState.ENTER is `0x6e632a`. The copy runs in `0x492b10..0x492c58`
  (TempKeyState `0x775028..` to NewKeyState `0x6e630c..`). RsKeyCodes are
  re3's: rsENTER = 1045, rsNULL = 0x420.
- Proof (`r5-keystate.log`): with Enter held from 300300 to 304300,
  TempKeyState.ENTER = `0xff` at 300310, and NewKeyState.ENTER = `0xff`
  at 301500 and 303500.
- A short `keydown`/`keyup` pair can land between two frames, so CPad never
  sees it. Hold a key across at least two frames: about 1500 batches at the
  default clock, or about 300 at `--cpu-blocks-per-second=200000`.

**The bridge scene cannot be skipped: it is scripted, not a CCutsceneMgr
cutscene.**
- The skip test is in CCutsceneMgr::Update (`0x404f8c..0x405131`). It is
  gated on `ms_running` (`0x95ccf5`), a cutscene name other than "end"
  (`0x70d9d0`), and camera mode FLYBY. The skip keys are Cross, Start while
  playing the intro (`0x95cdc2`), left mouse, Esc (`0x6e630c`) and Enter
  (`0x6e632a`), each tested as JustDown.
- At 300000, `ms_running` = 0 and the last cutscene name is "JB". The
  burning-wreck shot is the intro mission script's own camera, and you can
  only wait it out.
- Player ped pointer: `CWorld::Players[0].m_pPed` = `[0x9412f0]`
  (`FindPlayerPed` `0x4a1150`, stride 0x13c), `0x01780830` at 300000. The
  position is at ped+0x34.

**Why it is so slow: the default service clock starves frames.**
- Miles sets `SetTimer(NULL, 0x1001, 50 ms, 0xa94b30)`. The default
  `--clock=service --cpu-blocks-per-second=5000` makes a batch 200 guest ms,
  so the 50 ms timer is always due again by the time its callback returns.
  That callback is Miles' mixer, which catches up on elapsed time.
- Over 2000 batches from the 300k snapshot (`r7-count.log`):
  - 104 WM_TIMER dispatches, and 104 entries into the timer callback;
  - 4 frames, about 2 per 1000 batches;
  - CTimer +240 game-ms, about 120 per 1000 batches. GTA caps a frame at
    60 game-ms, and these frames run at that cap.
- The same 2000 batches with the clock rebased to 200000 blocks/s
  (`r9-rebase200k.log`): 35 timer dispatches, 19 frames (about 10 per
  1000 batches) and CTimer +1140 game-ms (about 570 per 1000 batches).
  That is 4.75x the game time per batch, and about 2x per wall second
  (25 against 13 game-ms per wall second on the then-loaded laptop).
- At 2,000,000 blocks/s (`r10-rebase2m.log`) it is the same 19 frames, so
  200000 is already frame-bound: one frame is about 100k guest blocks plus
  software D3D.
- A snapshot cannot change `--cpu-blocks-per-second`: the rate is in the
  run fingerprint. `svc-rebase-diagnostic.patch` in the evidence folder is
  a local, unlanded hack that allows it. On load, it shifts the ledger's
  paused ms so guest time stays continuous, and calls `svc_attach` with
  the new rate. For a real run, boot with `--cpu-blocks-per-second=200000`
  from the start and save new snapshots.

**Next blocker: wall time.** The intro scene has to play out. At 300000
CTimer is 8.4 s into the level. On a quiet machine, 200000 blocks/s gives
about 1.1 game-s per 1000 batches at about 45 batches/s. The scene's
remaining length is unknown. On 2026-12-09 the laptop ran at load average
30-40 with swap in use and managed only 1000 batches per ~190 s, so the
run to gameplay was not done. Run it on the box: boot at 200000 blocks/s,
or use the rebase patch from `p300k`. Watch `[0x9412f0]`+0x34 and hold
an arrow key or W for 300+ batches once the widescreen bars go.

Snapshots for this point (local only, `scratch/gta3-snapshots/`, never in
evidence): 45k (loading), 125k/165k (texture conversion), 200k (just past
the old deadlock), 260k (level splash), 300k (cutscene). They are bound to
the module of commit `8a777ebc8` (pre-rebase pending-overlapped build);
the landed commit is a different module, so re-save after any rebuild.

### Gameplay reached: run, enter a car, drive (2026-12-09, evidence `scratch/runs/20261209-gta3-play/`)

Run on a 4 vCPU / 8 GB bench box (Linux x86-64, Node 24.22.1), headless,
software D3D, `--cpu-blocks-per-second=200000`, driven live with
`--control --frozen --snapshot-control` and `tools/ctl.js` (the wrapper
scripts `g3box.sh`, `g3boot.sh`, `g3s.sh` and the memory probe `g3q.js` are in
the evidence folder). Module `ad3073dd9e76...` (commit `4d8eac124`).

| Phase | Batches | Wall on the box | Input |
|---|---|---|---|
| Logo movies (gGameState 2/4) | 0-5200 | <1 s | Enter held 100 batches at 4000 and 5100 |
| Main menu | ~7200 | 30 s | Enter held 60 batches at 7200 (Start game) and 7660 (Start new game) |
| Loading, texture conversion | 7720-203000 | ~7 min | none |
| Intro: bank-heist cutscene (CCutsceneMgr, `ms_running` = 1), bridge, "Give Me Liberty" with 8-Ball | 203000-225000 | ~10 min | none (not skipped) |
| Player control, HUD, "Callahan Bridge" | from ~225000 | | |

At 200000 blocks/s the whole route from boot to control is about **18
minutes** of wall time and ~225k batches; the intro is about 22k batches
(CTimer 5.9 s at 203k, 17.0 s at 225.7k). The earlier estimate of 500k more
batches (from the 5000-blocks/s clock) did not hold: at 200000 blocks/s
the level is up at 203k, not 290k, and loading ran at ~1000-1400
batches/s; the 3D scenes run at ~40 batches/s (~22 game-ms per wall
second).

Proof of control (ped `[0x9412f0]` = `0x01780830`, position ped+0x34):
- Up held from 225720: x 811.875 at 225720, 814.256 at 227220, 821.677
  at 229220 (running forward along the bridge).
- Down held: x back to 810.151 at 234720 (runs back toward the car).
- F (VK 0x46) held 400 batches at 234720: the player walks to the Kuruma
  and gets in by 240620 (Head Radio plays). `CPed::m_pMyVehicle` (ped+0x310)
  = `0x0171daa0`, `bInVehicle` (ped+0x314) = 1.
- Up held in the car from 240620: vehicle x 811.987 to 824.148 at 243120;
  ped x 848.572 at 245620 (the ped rides with the car). Captures
  `r2/b229220.png` (running), `r2/b240620.png` (in the car),
  `r2/b245620.png` (driving, "Kuruma").

Default keys that work: Up/Down arrows (move/accelerate), F (enter/exit).
Hold every key across at least two frames (300+ batches at this clock).

Box snapshots (bound to module `ad3073dd9e76...`; they hold game memory,
so they stay on the box and never go into evidence): `f53k` (loading),
`f203k` (intro starts), `f225k-play` (first control), `f245k-drive` (in
the moving car).

#### Fixed: indexed draws lost their index buffer (`4d8eac124`)

**Symptom.** In the first controllable frames (batch 227787 with Up held)
the CLI aborted: `software executor: DRAW seq 1056298: ibuf 190520 was
never created or was released`, from DrawIndexedPrimitive (device vtable
+0x11c) at `0x5bb117`.

**Cause.** `$d9g_buffer` (`src/09akg-d3d9-gps.wat`) keeps executor ids for
64 buffers with round-robin eviction. An indexed draw looks up its index
buffer, then its vertex buffer, and emits one DRAW naming both. If the index
buffer was a hit in the very slot the round-robin pointer named, the vertex
buffer's miss evicted that slot and RELEASEd the index buffer's id before
the DRAW. GTA III streams more than 64 buffers, so it is only a matter of
time. The same stream feeds the GL executor, so the browser had the bug
too.

**Fix.** A slot that is hit moves the round-robin pointer past itself.
Test: `test/test-d3d9-gps-buffer-cache-pin.js` (DIP, 62 DrawPrimitive
misses that wrap the pointer, a DIP whose index buffer hits at the pointer;
the CLI crashed with the same message before the fix).

### First mission "Give Me Liberty" completes (2026-12-09, evidence `scratch/runs/20261209-gta3-m1/`)

Same box, same command, module built from `4d8eac124` + the texture-cache
fix below (the f*k snapshots above do not load on it; the new ones are
`x53k`, `x203k`, `x225k`, `x-incar`, `x-marker`, `x-hideout`,
`x-luigi-start`, `x-luigis-girls` and the drive loop's `m1-<batch>`).
The car was steered by `drive.js` in the evidence folder: each iteration it
reads the vehicle matrix, plans over ThePaths car nodes (Dijkstra; or
follows a `WAYPOINTS` list) to the target, and holds Up/Down/Left/Right/
Space through `ctl.js` for 300-400 batches.

| Milestone | Batch | CTimer ms | Where |
|---|---|---|---|
| In the Kuruma, 8-Ball aboard | ~232k | | Callahan Bridge |
| Hideout sphere reached, handbrake | 1163830 | | (872.7,-307.6) |
| Sphere blip cleared, end scene + safehouse/garage tutorial | 1181k-1403k | | |
| Back in the car, "his name's Luigi", new sphere | 1415330 | | blip (906.19,-426) |
| Out of the dead-end alley west (waypoints) | 2155230 | 195540 | (837.7,-315.4) |
| Luigi's sphere reached (road plan S then E) | 2291430 | 223140 | (907.0,-429.8) |
| Blip cleared, "This is Luigi's club. Let's go round the back" | ~2297k | 223680 | |
| "Luigi's Girls" title, mission-2 intro cutscene | ~2335k | 230476 | |
| Control again, "Get a vehicle!" | 2340431 | 233176 | (896.5,-426.1) |

So mission 1 passes and chains into mission 2 with no emulator stop after
the fix. Route and the steering waypoints (the alley behind the hideout has
no east exit in the ped graph; leave west):
`880,-309; 871,-301.6; 864.9,-301.4; 855.8,-300.1; 843.5,-300.1; 838,-305`,
then car nodes 894, 888, 895, 975, 828, 879, 834, 833, 890.

Addresses used (1.0): radar blips `CRadar::ms_RadarTrace` at `0x6ed5e0`,
32 x 0x30 (+4 type, +20/24 x/y, +35 in use); ThePaths `0x8f6754` (32-byte
nodes: x,y,z floats, +0x18 int16 first link, +0x1a u8 link count, +0x1b
flags bit 3 = disabled; links int16 at +0x3434a; 1964 car nodes first of
4904); entity matrix forward +0x14, position +0x34; vehicle ped+0x310,
in-vehicle ped+0x314; cutscene running `0x95ccf5`; CTimer ms `0x885b48`.

#### Fixed: a texture-cache miss evicted an earlier stage's texture (`18753717a`)

**Symptom.** At batch ~674k (old build, driving toward the hideout) the CLI
aborted: `software executor: BIND seq N: slot 0 texture M was never created
or was released`.

**Cause.** `$d9g_texture` (`src/09akg-d3d9-gps.wat`) hashes textures into
256 slots with an 8-slot probe window; a miss on a full window evicted its
home slot and RELEASEd that id. A car draws its body texture on stage 0 and
the env map on stage 1; when stage 1 missed and its home slot held stage
0's texture, the BIND that follows named a released id.

**Fix.** The draw loop passes the number of BIND rows already staged, and
a full window skips slots whose id is in them. Test:
`test/test-d3d9-gps-texture-cache-pin.js` (synthetic PE, no binaries).

#### Audio, mouse, radio

- **DirectSound is fed.** In the car, voice `720898` (32 kHz stereo 16-bit,
  96 KB ring, mode `snapshot`) is refilled continuously with non-silent PCM
  (peak 24k-28k, contents change between samples); voice `720897` (64 KB)
  stays all zeros. Head Radio shows in the HUD on entering each car.
- **DirectInput mouse reaches the game.** Eleven `relmousemove:15:5` moves
  in one frame showed up in `CPad::PCTempMouseControllerState`
  (`0x6f1e60`) as x = 165.0 at +8, y = -55.0 at +0xc (the game flips Y).
  The camera turning on foot was not checked; in the car the mouse does
  not steer.
- **Perf is the blocker, and it is audio.** The Miles timer callback
  (`mss32` `0x21112b30`, waits on a mutex at `0x21112b5b`, then the mixer)
  and `reverb3` take the main thread: in the alley 60/60 main-thread EIP
  samples were in mss32/reverb3, and game speed fell from ~3.3 batches per
  game-ms early on to ~30 (about 12 game-ms per wall second at ~400
  batches/s). Mission 1 took ~2.06M batches, ~25 wall hours at the early
  rate. **Superseded below:** the cause is the modeled CPU, not a slow or
  over-firing Miles.

### Perf: the "10x slowdown" is the 200000 blocks/s CPU model (2026-12-10, evidence `scratch/runs/20261210-gta3-perf/`)

Box `bx_ksx9q5ub` (4 vCPU / 8 GB x86-64, Node 24.22.1), build `626485504`
(wasm sha256 `bd223f3e...76ce7`), same flags as the play runs. The slow
stretches of mission 1 (30-80 batches per game-ms near the hideout,
840-890,-300..-318) are where 8-Ball's hideout alley turns on Miles' room
reverb; on the street the same run did 1.7-2.6.

- **What the guest is doing.** GTA III picks the provider "Miles Fast 2D
  Positional Audio" (id 9 in its provider table at `0x730118`, stride
  `0x54`; `[0x942fb8]` = 9). v1.0 has no DS3D-hardware autodetect (only the
  EAX 3 and Miles Fast 2D strings exist in the exe), so on real Windows
  with no `gta3.set` it mixes in software too. Mixing is ADPCM decode
  (`mss32` `0x2113d68c` loop, MMX), resampling (`0x2113c840`) and, in the
  alley, `reverb3.flt` (x87 comb filter, `0x24601d9b`, loaded at
  `0x12fb000`). It runs on the MSS timer thread (T2, 5 ms wait) and on main
  from the Miles `SetTimer` callback, both under Miles' global mutex
  (main's `0x211105aa` wait). Output is one 32 kHz stereo 16-bit 96 KB
  DirectSound buffer, filled in 1 KB `Lock`s; the 64 KB voice is never
  locked by the guest.
- **Demand, measured where the mixer is not starved** (alley at 5M/s): T2
  alone retires 2.9-3.6M blocks per guest second, about 74 blocks per
  output frame. Street: ~0.5M/s.
- **Why 200000 blocks/s falls over.** That is ~15x more than the whole
  modeled CPU. At 200k in the alley the mixer produced ~9.5 KB of output per
  guest second (123 KB in 300 batches, ~13 guest s), 7% of real time, so
  every service finds the ring behind and fills up to the play cursor while
  holding the lock. Main gets a frame every 4-60 guest seconds. Per 1000
  batches: 40-150 guest s pass, but only 0-600 game ms (3.3-33 batches per
  game-ms), with main's share as low as 22%.
- **Not the other suspects.** The timer cadence and DirectSound cursor
  follow guest time (on the street 19 Miles `SetTimer` callbacks per ~35
  guest s at 200k). No voice is mixed that real DirectSound would skip. The
  cost is legitimate DSP on a CPU modeled ~50x slower than the hardware
  GTA III targets. On the host it is cheap: Miles blocks run at ~70 ns, x86
  execution is ~10% of wasm time even in the alley.
- **What the wall clock pays for instead.** Headless wall time is the
  software D3D path:
  - shader VM and raster: ~50% of wasm.
  - `d3d_render_coalesce_heap`, which is called before every draw
    (`lib/d3d9-software-backend.js` `prepare`). It Brent-walks, merge-sorts
    and coalesces main's whole guest free list (~985 blocks): ~15%.
  - first-fit `heap_alloc` walks for its per-draw contexts: 182 steps per
    alloc, ~15%.

  That cost is per rendered frame, which is why a slow modeled CPU (big
  60 ms timesteps, fewer frames per game second) looked fast on the street.
  The browser clock is wall time, so there the same mixer costs about
  3M blocks/s of real host work in the alley.
- **Fix: re-price the clock mid-run** (`B:cpu-rate:N`, control
  `{"action":"cpu-rate","rate":N}`, `docs/cli-run.md`). This lets a run boot
  at 200k and play at a CPU the mixer fits in, without moving the current
  millisecond. Same alley snapshot (teleported to 856.2,-302.6) and same
  windows, game-ms per wall second:

  | rate | alley | street (b225k) | batches per game-ms, alley |
  |---|---|---|---|
  | 200k | 32 avg (windows 0-38) | 37-62 | 3.3-33 |
  | 5M | 34-43 | 33-41 | 2.1-3.3 |
  | 10M | 34-42 | 23-26 | 1.9-2.4 |

  5M is the balance: frames stay at the game's 60 ms timestep cap and the
  mixer keeps up (T2 ~60% in the alley). 10M makes game time equal guest
  time but renders more frames per game second.
- **Teleport for perf repro:** write the ped (or `[ped+0x310]` vehicle when
  `[ped+0x314]`) position floats at `+0x34/+0x38/+0x3c` and zero `+0x70..`
  over the control channel; the alley at (856.2, -302.6, 9) reproduces the
  reverb load from the mission-start snapshot.

#### Fixed: per-draw heap work in the software D3D executor (2026-12-10, evidence `scratch/runs/20261210-d3d-heap/`)

Software executor only. The WebGL executor never called
`d3d_render_coalesce_heap` and allocates nothing per draw on the guest heap.
The software executor runs headless (CLI and CI, on main's instance and main's
guest free list) and is the browser's no-WebGL fallback (on the render
worker's own instance).

- **Why it ran per draw.** `prepare` called `d3d_render_coalesce_heap`
  before every draw. This was a guard from when a fragmented list made the
  next large context allocation fail. The guard walked, sorted and coalesced
  main's whole free list (~990 blocks here). Then every context, output and
  shader-VM block was a first-fit walk over the guest's own list: ~200 steps
  per allocation in GTA III, ~680 in Spelunky Classic.
- **What replaced it** (`src/09ai-d3d-render-lifetime.wat`,
  `src/10-helpers.wat`):
  - **Merge on a miss.** `$heap_alloc` coalesces only when a fit misses,
    and only if at least the requested bytes were freed since the last
    merge. It then retries once. A Device arms this on its instance
    (`d3d_render_heap_miss_coalesce`).
  - **Private-block cache.** Per-draw blocks go through
    `$d3d_private_alloc` / `$d3d_private_free`: contexts, outputs, setup,
    VM contexts, and shader IR/canon. Freed blocks are kept on 16
    power-of-two size-class LIFOs (at most 8 deep, 64 MB in total) instead
    of returning to the guest list. They are flushed back before any merge,
    before OOM compaction, on retire and on `Device.destroy`.
  - **No shrink.** Clipped contexts stay whole on an armed instance. Only
    one draw is in flight per Device, so at most one worst-case context is
    held.
  - The guest's own `HeapAlloc` semantics are unchanged. Kept blocks are
    allocated blocks, so no guest-visible free block is ever lost.
  - `checkFreeList` (the old coalesce plus diagnostic) now runs only after
    a failed allocation.
- **The snapshot deep copy is gone too.** `draw()` runs prepare, every step
  and release before it returns, so `copyPayload` was protecting nothing
  (~5% of CPU).
- **Box `bx_kjzntzep`, fixed work, user CPU.**
  - Setup: 4 vCPU x86-64, Node 24.22.1, one module
    (`251e0716...7e20`) for all arms. The A arms set `D3D_HEAP_LEGACY=1`,
    a box-only patch restoring origin/main's per-draw coalesce, first fit,
    shrink and copy.
  - Arm C is the heap fix with the copy kept.
  - "Net" subtracts the zero-window load cost (5.97 s for GTA III, 0.82 s
    for Spelunky).

  | | A (origin/main) | A2 (null) | C (heap fix) | B (heap fix + no copy) |
  |---|---|---|---|---|
  | GTA III alley at 5M, 2000 batches from b228801, n=5, net s | 24.93 ± 0.57 | 24.81 (-0.5%) | 17.51 (-29.8%) | **16.62 (-33.3%)** |
  | Spelunky Classic title room, 300 batches from b29000, n=6, net s | 14.35 ± 0.13 | 14.39 (+0.3%) | 6.29 (-56.2%) | **5.92 (-58.8%)** |

  Heap work in the window:

  | | A | B |
  |---|---|---|
  | GTA III (9265 draws) | 3950 free-list steps/draw, 19.8 heap allocs/draw | 41 steps/draw, 4.0 allocs/draw, 15.8 cache hits/draw |
  | Spelunky Classic (13904 draws) | 12300 steps/draw, 18.0 heap allocs/draw | 3 steps/draw, 3.0 allocs/draw, 15.0 cache hits/draw |

  Every arm produced the same draw-stream counters. The final frames are
  byte-identical between A and B in both games.
- **Profiles** (V8 `--cpu-prof`, same windows; percentages are of all
  samples, including the snapshot load):
  - GTA III A: `$d3d_render_coalesce` 9.5%, `$heap_alloc` 9.2%,
    `$heap_chain_tail` 3.0% and `$heap_free_impl` 1.9% self. `checkFreeList`
    is 13.1% inclusive.
  - GTA III B: none of these appear. `prepare` is 2.3% inclusive; the shader
    VM and the rasterizer lead.
  - Spelunky A: `$d3d_render_coalesce` 32.8% self.
  - Spelunky B: the shader VM, the rasterizer and `$d3d9_stretch_pixels`
    make up 52%.
  - Per-draw JS left in Spelunky B: `prepare` is 6.7% inclusive. Inside it,
    `program()` re-reads the shader IR on every draw (2.3%) and
    `prepareBatch` copies vertices and indices into guest memory (0.6%).
- **Snapshot route note.** Without the eight big radio WAVs
  (`CHAT/CLASS/FLASH/GAME/KJAH/LIPS/MSX/RISE.wav`) the frontend stops at
  "insert disc 2" (`gGameState` 5). That run spins at ~45 batches/s, which
  looks like a slow load. The intro has `cutsceneRunning` = 0 gaps (CTimer
  ~6.2 s), so detect control as `gGameState` 9, ped set and CTimer > 16 s.

#### Software D3D render arena (2026-12-10)

The software renderer no longer allocates from the guest heap
(`src/09ai1-d3d-render-arena.wat`, run `scratch/runs/20261210-d3d-arena`).
Each instance maps a 32 MB slot from the sparse backing pool on first render,
plus 4 MB-or-larger overflow chunks. Draw transients use a stack down from the
slot end and are released at draw end. Per-device and per-shader blocks use a
coalescing pool. GTA III is the case that sized it:

- **Pool:** at the alley, the persistent pool holds 9-34 MB. It runs 4-5
  chunks (21-28 MB) above the slot, because one 8.3 MB texture and the
  fixed-function cache stay resident. A fixed region big enough for that
  would cost every app; a 24 MB fixed slot failed with "render arena
  exhausted" at the menu.
- **Transients:** the peak is only ~0.5 MB.
- **Guest heap allocations:** 4.6k per 2000-batch window, down from 36k.
  Over the whole boot to batch 219000: 72k, down from 544k.
- **Merge-on-miss in `$heap_alloc` stays armed.** It is for GTA's *own*
  churn, not the renderer's. With it unarmed, the boot spends the whole
  288 MB sparse pool by batch ~221000 (guest heap OOM, then `$d9g_fail`).
  Armed, it peaks at 193.5 MB; origin peaks at 194.5 MB.

#### Next

- Play "Luigi's Girls" at 5M (mission 1 has to be replayed: the old
  snapshots went with box 1).
- Pure-WAT per-draw prep for the software executor. JS would keep only
  device open/close, ownership and present. In order of measured cost:
  1. Cache the decoded shader descriptor per IR block, keyed by address and
     generation, instead of `IR.read` on every draw. Or let
     `d3d_software_create_*` read the IR in place.
  2. Have the WAT setup step read the GPU-stream draw record (vertex/index
     ranges, attribute table, constants, texture handles) where it already
     sits. This replaces `prepareBatch`'s JS copy into a guest block and
     `Geometry.split`.
  3. Move the per-draw validation in `prepare` (texture feedback,
     mip-layout checks, typed-constant shapes) into the WAT bind step, which
     already re-checks them.
- Check the on-foot mouse camera.

### Browser (Threads): three traps fixed, gameplay reached (2026-12-10, evidence `scratch/runs/20261210T1906Z-gta3-safari/`)

Owner report: Safari 26.4, Threads, `guest trapped in worker: Unreachable`
a few seconds after launch, EIP=0xafcd24 prev_eip=0xafcd1f esp=0x74ffe10
esi=0xb0cd0c ebp=0x70000001. Reproduced bit-identical in Playwright WebKit
(Threads, own dev server) at 2 s. Each fix below is generic.

1. **ReadFile OVERLAPPED lazy park (`db4ac23b5`).** 0xafcd24 is not code:
   it is in the guest heap (`heap_base` 0xade000, just above Mss32 at
   0xa82000-0xade000), the CdStream read buffer. The call is CdStreamRead's
   `ReadFile(h=0x70000001, buf, n, NULL, &ovl)` at `0x405f31` (esi = the
   channel, ebp = the gta3.img handle). In the page gta3.img is streamed, so
   the first read parks on IO_WAIT; both OVERLAPPED branches of
   `$handle_ReadFile` parked with `$io_block(24)` before popping anything,
   so ESP went 24 below the frame and the retry "returned" into the buffer.
   **The CLI hides it** because it mounts files eagerly: add
   `--lazy-ranges=5` and the registered CLI run traps at batch 470 with the
   same registers. Test: `test/test-readfile-overlapped-lazy-park.js`.
2. **Guest heap never armed for coalesce-on-miss in the browser.** With (1)
   fixed, both WebKit and Chromium reached Callahan Bridge in ~2 min and then
   died: `[heap] OOM ... sparse arena: reserved range could not be
   committed`, trap after DrawIndexedPrimitive (EIP 0x5bb117). Headless,
   the software executor's Device arms merge-on-miss on main's instance (the
   one GTA allocates from); in the page that Device is on the render worker,
   and the WebGL executor has none, so GTA's own heap churn grew the heap
   until the 288 MB sparse pool was gone (the "unarmed" case predicted in
   "Software D3D render arena" above). `$d9g_open` now arms it on the guest
   instance whatever the executor. Test: `test/test-d3d9-gps-arms-guest-heap.js`.
3. **GetOverlappedResult race under real threads.** Next run: worker T1
   (CdStream thread, `0x4061e0`) hit `crash_unimplemented` in
   GetOverlappedResult(bWait=TRUE): it read Internal = STATUS_PENDING, then
   main's per-API `$ovl_poll` published the request before T1's
   `$ovl_remaining_ms`, which found no slot. It now re-reads Internal after
   the locked lookup and only fails when the status is still pending.
   Not covered by a deterministic test (the window is inside one handler);
   verified by the browser runs.

**How far the browser gets now** (headless Playwright, muted, Threads,
WebGL, Enter pressed every 8 s, loaded laptop): main menu at ~30 s
(HUD PRESENT ~175/s), New Game, loading, intro, player control on Callahan
Bridge by ~120 s, then the Kuruma tutorial ("This is the radar...") and
still running at 225 s in both WebKit and Chromium. Gameplay HUD: PRESENT
2-4/s with `threads 100%` (guest-worker bound; machine load high). The
held Enter also makes the player exit/enter the car; it is not a bug.

**CLI default was stuck at the logos** (fixed the same day, next section).

### Browser gameplay fps: GPU-stream caches thrashed (2026-12-11)

Gameplay at 1–5 presents/s in the browser was the render worker recompiling and relinking
15–84 shaders per frame. The d9g buffer (64), texture (256) and fixed T&L (16) caches were
too small for a bridge scene and re-emitted everything every frame. Fixed generically;
split, numbers and next levers in
[gta3-where-time-goes-20261210.md](gta3-where-time-goes-20261210.md). The headless
Callahan Bridge route and snapshot recipe are `scratch/runs/20261211T0250Z-gta3-perf/scripts/g3route.sh`
and `g3win.sh`.

### Driving profile after the cache fix (2026-12-11, evidence `scratch/runs/20261211T1800Z-gta3-perf/`)

Window: batches 215000..225000 of a Kuruma driving up Callahan Bridge (Up held), 4 vCPU
bench box, `--d3d9-gps=null`, guest re-priced to 11M blocks/s (the browser's rate) so game
and audio time per block match a ~21 fps browser session. Snapshot recipe
`scripts/g3snap.sh` (boot, New Game, Enter 7200/7660, Up 205100..206000, F 206050..206400
enters the car, Up from 212000, save 214000); window runner `scripts/g3win.sh`.
**Each build needs its own snapshot** (the module hash is checked), and a change to the
guest heap's allocation pattern makes the two runs diverge (81 vs 86 presents in the
same window), so an instruction-count A/B is not same-work here; per-draw profile
attribution was used instead.

Split of the CLI process (V8 sampling profile, `scripts/cat-split.js`; % of all samples,
after the fix below):

| | main thread | cooperative threads |
|---|---|---|
| threaded handlers (non-x87) | 17.3% | 1.5% |
| µop tier (`$th_uop_enter` inclusive) | 15.3% | 2.7% |
| x87 handlers in the interpreter | 7.4% | |
| D3D8 front end (`$d3d9_*`/`$d9g_*`) | 4.8% | |
| hot gate / block end (`$bx_hot_bump`, `$branch_end_at`) | 3.9% | |
| other Win32 API | 2.2% | 0.4% |
| µop compiler | ~1.2% | |
| CLI only: GPS host drain (null executor + snapshot journal) | 10.6% | |
| CLI only: harness JS, scheduler, GC | 15.1% | 7.6% |
| CLI only: WaitForSingleObject host JS | 2.1% | 2.6% |

Guest wasm alone (what a browser guest Worker runs): threaded handlers ~33%, µop tier ~29%,
x87 interpreter ~14%, D3D front end ~9%, hot gate ~7%, Win32 API ~4%.

* **Per thread** (`--handler-hist`): main 108.1M dispatches in the window; the Miles mixer
  thread (T2, all in mss32) 4.8M, 60% of its block entries in one block
  (mss32+0x218046b7, the mixer inner loop); the other two threads idle. The mixer's µop
  census shows 82% repeat compiles (1753 compiles over 314 heads, 68 flushes), but its
  decode and compile time is ~0.2% of the process: not the spelunky-style
  `expandedWorkerCodeCache` case.
* **Main thread dispatch mix**: x87 is 31% of interpreted dispatches (`$th_fpu_reg` 14.7%,
  `$th_fpu_mem_ro` 14.1%, `$th_fpu_mem` 2.6%), but only ~14% of wasm time: the x87 arms are
  cheap per op. µop census (main): declined heads are call-shaped (`ret` 1.28M entries,
  `call` 0.31M, `ret imm` 0.14M, no-backedge); 23.9% repeat compiles. Ring eviction
  (`--uop-evict`, default since 2026-12-12, `docs/uop-tier-design.md` §38) takes the main
  instance's compiles from snapshot to window end 2793 → 2260 and its flushes 3 → 0, and
  instructions in the drive window −2.1..−4.5% (minimum per arm, three arena sizes). The
  window needs `--branch-clock` on both the snapshot and the run to compare arms: without
  it each build's snapshot is a different guest state (−3.7% instructions between two
  builds that differ only in a header size).
* **Short ret/call heads, measured 2026-12-12** (`docs/uop-tier-design.md` §39.4): a
  boot census puts `declined:no-backedge` at only 2.7% of threaded entries (107 heads,
  e.g. `mov eax,1; ret` at 0x5b3d32). Lowering the chained trace floor to 1
  (`--uop-trace-heads=8,160,1`) admits them, but they retire poor (poor 14.3% → 16.6%),
  and instructions are +0.17% (null). The bigger class is `poor` (14.3%): call-cut traces
  at about one block per entry. Window instructions are bimodal per run (49.1G or 52.2G
  with an identical ledger), so compare minima or medians over 4+ reps.
* `_getptd` (exe+0x5c4f80, 5 blocks, 5% of block entries, ~22 calls per batch) costs
  nothing visible: its GetLastError/TlsGetValue/SetLastError are WAT fast paths.

**Fixed: a guest-heap alloc/free per lit draw.** `$d3d_fixed_normal_matrix` (09aj) took
its 256-byte f64 scratch from `$d3d_render_alloc` on every lit draw; outside a render draw
scope that is the guest heap, and `$heap_free_impl`'s bounded double-free scan
(`$heap_arena_find` per step) made the pair the single largest D3D front-end cost. Now the
guest side keeps one heap block per instance; render-side draws (inside a scope) still use
the transient stack. Same profile window, both builds:

| inclusive, main thread | before | after |
|---|---|---|
| `$d3d9_draw_buffer` per draw | 0.252 ms (603.6 ms / 2397) | **0.139 ms** (352.8 ms / 2531) |
| `$d9g_light_values` | 165.7 ms | 30.3 ms |
| `$heap_free_impl` | 165.7 ms | 21.9 ms |

The D3D front end per draw is 45% cheaper; ~3% of the guest Worker's wasm time.
A first version took the scratch from the render arena's persistent pool instead; that
maps a 32 MB arena slot from the sparse backing pool on the guest instance, which never
otherwise claims one, so it was dropped.

Negative / not mine to change:
* Hot gate (3.9% of the process, ~7% of guest wasm): handed to uop-hottable, whose
  hot-table/verdict-map A/B was negative (d28cb0aae).
* CLI only, not in the browser: `callerClockDomain()` (lib/named-event-authority.js) reads
  `/proc/sys/kernel/random/boot_id` and readlinks `/proc/thread-self/ns/time` on **every**
  `wait_single` (test/run.js captures the entry eagerly as a default parameter, and
  guest-rpc `require()`s the module per call): ~4% of a threaded app's CLI CPU on Linux.
  Capturing only for authority-issued events (as `ThreadManager.waitSingle` already does)
  would remove it; the clock-scope test stubs `readlinkSync` per call, so memoizing the
  domain instead changes audited semantics.
  **Fixed 2026-12-12 (cli-clockdomain):** `ThreadManager.namedWaitEntryFor` samples only
  for a nonzero wait on an authority-issued event; both CLI adapters use it, and the
  `--threads` guest-rpc wrapper no longer samples for polls/INFINITE. Box (EPYC, Node
  24.22.1), Diablo II demo, fixed 20000 batches: `callerClockDomain` 1.6-1.9% of main-thread
  CPU -> 0 (first 3000 batches: 18% -> 0); strace over 3000 batches: 147,758 `boot_id`
  opens + 147,782 readlinks -> 1 + 26. Evidence scratch/runs/20261212T0130Z-cli-clockdomain.

Next levers, ranked: fixed T&L cache misses in steady driving (~110 in the window by the
`fixed-tl` counter, ~1 ms of guest CPU each in `$d9g_shader_emit` + `$d9cl_ps_emit`, plus
a SHADER record the browser compiles);
call-shaped µop declines (`ret`/`call`, 1.7M entries); x87 dispatch count.

### Fixed T&L cache misses while driving were value-keyed variants (2026-12-11, evidence `scratch/runs/20261211T1900Z-gta3-tnl/`)

The `fixed-tl` counter (stat 92) is honest: 52 misses in batches 215000..225000 on the
null executor (791 since boot, 1609 shaders), each a `$d9g_shader_emit` + `$d9cl_ps_emit`
pair and two SHADER records. A temporary census at each miss (occupancy, and the nearest
cached key's differing words) showed the 128-slot cache **always full**, and the nearest
entry differing only in values the program bakes as DEFs:

| nearest-key difference | misses |
|---|---|
| TEXTUREFACTOR (desc+48; per-material greys 0x32323232, 0x65656565, 0x3f3f3f3f, 0x79797979...) | 29 (+1 with lights) |
| lighting shape (light count, light types) | 12 |
| vertex fog start, ±1 ulp of -22.0 (camera jitter) | 5 |
| real stage-state differences | 5 |

So the value variants filled the cache and evicted real shapes. Fix
(`src/09akg-d3d9-gps.wat` `$d9g_tl_values`, `$d9g_tl_ps_c0`): TEXTUREFACTOR leaves the key
and the fixed PS's c0 DEF is dropped and sent per draw as PS CONSTS (shadowed, sent only on
change); finite vertex-fog start/end/density leave the key (normalized to 0,1,0 so the
emitted shape is the same) and VS c44 is dropped and sent with the draw's matrices (or in the
lit c40..c95 block). Same window: **52 → 12 misses, 104 → 24 shaders; 791 → 71 misses and
1609 → 169 shaders since boot.** Pixel-exact: the software-executor PNG series along the
g3snap route matches base, and `test/test-d3d9-gps-tl-value-consts.js` pins the shader count
and pixels for TFACTOR, fog ranges and lit+fog. The same census on the fixed build: the cache
now holds 59-67 of 128 slots, so the 12 remaining window misses are first-seen keys, not
evictions: 10 light count/type changes (lighting shape S+4/S+48), 2 real stage-op changes.
Nothing left to normalize there; fewer would need a cheaper emit, not a better key.

### CLI skip-intro (2026-12-10, evidence `scratch/runs/20261210T1945Z-gta3-skip/`)

The registered plan pressed Enter at presents P1..P4, and a plain
`node test/run.js --app=gta3` sat at 0 presents for 100000 batches.

How the logos are shown: they are not drawn by anything we emulate.
`GS_INIT_LOGO_MPEG` calls `CoCreateInstance(CLSID_FilterGraph)` (API
~#2913, return `0x5823ed`), which gets `REGDB_E_CLASSNOTREG`, so no
DirectShow graph renders `movies\Logo.mpg` into the window. There is no
Bink, no D3D draw, no GDI paint: the D3D8 device exists, but
`[d3d9-gps]` reports draws=0 clears=0 presents=0 for the whole logo phase.
On real Windows DirectShow would paint the movie into the window. That is a
missing component (DirectShow), not a present our counter misses, so there
was nothing in the present path to fix.

What the logo states do every frame (main loop, `--trace-api` around batch
1100): `PeekMessageA` (ret `0x582a23`), then
`IDirectInputDevice_GetDeviceState(mouse, cb=0x14)` (DIMOUSESTATE2, ret
`0x5838ab`). Keyboard input comes from `WM_KEYDOWN` through the wndproc, not
from DirectInput. The first `GetDeviceState` of the run is the first frame of
`GS_LOGO_MPEG`: nothing reads DirectInput before it.

Fix: a skip-intro trigger `D<n>+<d>` = the main instance's nth DirectInput
device read (`get_di_device_reads`, counted in
`src/09a8-handlers-directx.wat` GetDeviceState/GetDeviceData), checked at
the top of each batch in `test/run.js`. The gta3 plan is
`D1 keydown, D3 keyup, D5 keydown, D7 keyup` (Enter). Run results:

| Run | Presses fired (batch) | Result |
|---|---|---|
| plain, no threads | 1099 / 1102 / 1105 / 2199 | leaves the logos; main menu drawing in at 6000 (22.6 s run, 528 presents), complete at 12442 (55 s cap, 1469 presents) |
| `--threads` | 1727 / 1733 / 1739 / 3158 | blank at 3000, main menu at 5000/7000/8999 (same md5) |

Between read #5 and #7 the game is in `GS_INIT_ONCE` loading, so the
release lands during loading, long before the menu takes input. The page is
unchanged: `browserSkipIntro` still drops scripted presses. Test:
`test/test-skip-intro-dinput.js` (counter, parser, and with the tree
present a real 3000-batch run that must fire all four and present).

### Texture conversion: we refused D3DFMT_P8 (2026-12-11, evidence `scratch/runs/20261211T0240Z-gta3-tex/`)

**What the screen is.** "Converting textures to optimal format for your
video card" is RenderWare's `CreateTxdImageForVideoCard`. On the first New
Game it walks every TXD in `models\gta3.img`, re-creates each raster in a
format the device accepts (`IDirect3D8::CheckDeviceFormat`), and writes the
result to `models\txd.img` and `models\txd.dir`, then the device caps to
`DATA\CAPS.DAT` (`--trace-api=CreateFileA,WriteFile`: those three are
created, in that order, at the start and end of the window). On later starts
the game compares `CAPS.DAT` with the live caps and, if they match and
`txd.img` exists, loads the converted image instead and skips the screen.

**Why it was slow.** GTA III's textures are mostly 8-bit palettized
(RenderWare PAL8|888 / PAL8|8888 rasters: 6,578 of them, ~72 M texels). We
refused `D3DFMT_P8` (41), which every card the game targeted supported
(GeForce 256 through FX, Radeon), so RenderWare expanded all of them to 32
bits in x86 and wrote a 331,290,624-byte `txd.img`. That is 4x the texel
work, the guest memory and the bytes written.

**Fix (`D3D8/D3D9: support D3DFMT_P8 textures and device texture palettes`).**
- P8 is a supported texture format (1 byte per texel). Render-target P8 is
  still refused.
- Device texture palettes are real. SetPaletteEntries stores the palette; it
  had been a silent S_OK stub. GetPaletteEntries, SetCurrentTexturePalette and
  GetCurrentTexturePalette are implemented; two of them were fail-fast stubs.
  - Palettes live in a lazily paged directory appended to the D3D program
    state (+25696, current palette +25700), kept across Reset and freed with
    the device.
  - A palette's version word changes only when its entries change.
- Both executors sample P8 through the pure decoder `$d3d9_tex_decode_p8`.
  - Texels are opaque, because `D3DPTEXTURECAPS_ALPHAPALETTE` is not
    advertised. RenderWare therefore still expands the 843 PAL8|8888 (alpha)
    rasters to 32 bits.
  - The GPU-stream texture cache keys a P8 upload on the current palette's
    version (slot +76), so a palette change re-uploads.

**Numbers (box, 4 vCPU, default clock, the same New Game input):**

| | before (`1c8177a2d`) | after |
|---|---|---|
| window (txd.img create .. CAPS.DAT create) | b 98,600-129,700, ~30,900 batches | b 98,450-107,050, ~8,400 batches |
| `txd.img` | 331,290,624 bytes | 120,653,824 bytes |
| CLI user CPU, run to window end minus run to b 98000 | 35.2 s (to b 130000) | 28.7 s (to b 107200) |

Headless CPU falls less than the batch count because each TXD presents the
loading screen once (~1,578 presents in both arms), and the CLI rasterizes
each present in software. The guest x86 work (blocks) falls 3.7x. In the
browser the presents are WebGL, so the guest work is what the user waits for.

**Second launch.** It needs `txd.img`, `txd.dir` and `CAPS.DAT` to survive.
In the browser they do not: `lib/vfs-persistence.js` persists only an app's
`persistFiles` patterns, as whole-file base64 in localStorage (2 MB default
cap) or IndexedDB. A 121 MB cache does not belong in either without a chunked
store, so it is not persisted, and every browser launch converts again, now
3.7x faster.

**The level splash can starve: this is not a P8 regression.** The patched
build reaches the level splash earlier, in a different audio state. In one
default-clock run it then sat on the splash from b 250k to 310k, while the
base reached the bridge at 290k. The cause is the known Miles mixer timer
(see "Why it is so slow" above):
- Every PeekMessage returned `WM_TIMER` hwnd 0 / lParam `0xa94b30`.
- The game's frame branch never ran, so `main.scm` never opened.
- The main stack was WinMain → DispatchMessageA (`0x582a48`) → mss32.

Boot at `--cpu-blocks-per-second=200000` for any route past loading.

**WM_TIMER starvation is the modeled CPU, not timer semantics (2026-12-11,
evidence `scratch/runs/20261211T1215Z-wmtimer-gta3/`).** Re-measured on main
`670a6f479` (box, default `--clock=service --cpu-blocks-per-second=5000`,
same New Game input). The stall reproduces: still on the splash at b 310k;
over 320k batches the frame branch `0x582a50` ran 683 times against 46,694
WM_TIMER dispatch returns at `0x582a48`.
- Per pump iteration, b 262000-263000: 120 PeekMessage calls, all of them
  WM_TIMER, none empty. Guest time between consecutive peeks is 5,804 ms
  minimum, 5,818 median, 11,581 p90 (`timeGetTime`, `logs/iter-default.json`).
- That time is main's own work inside the 50 ms callback. It takes Miles'
  mutex, then runs ~8 mixer services back to back (each bracketed by
  `timeGetTime` from `0xa84164`), each ~1,048 guest ms (~5,200 blocks at
  0.2 ms per block). The mutex is held for ~7.9 guest s per callback.
- So every callback costs over 100 periods. When it returns, its timer has
  been due for seconds, and PeekMessage correctly returns the one coalesced
  WM_TIMER. Windows does the same for a callback slower than its period.
- **Our USER timer semantics already match Win32/Wine.** One pending
  WM_TIMER per timer. It is generated only when nothing else is queued.
  Missed periods coalesce. The next one is due on the timer's own period
  grid, as with USER's countdown reset at expiry and Wine's `restart_timer`.
  `test/test-wm-timer-peek-frame.js` pins this: a PeekMessage(PM_REMOVE)
  pump with 80/130/210 ms frames and a 50 ms timer reaches its frame on
  every iteration, with no catch-up backlog. A variant that steps
  `last_tick` by one interval (catch-up) fails it.
- Restarting the period at retrieval would not help either. The callback
  alone is about 116x the period, and that restart would bring back the
  sol16 tick loss (`test-wm-timer-phase.js`).
- **What fixes it is CPU capacity.** In the same route at
  `--cpu-blocks-per-second=200000`, the player is on Callahan Bridge with
  the HUD at b 210k (`png/fast-210000.png`). In b 262000-263000 its pump
  got 34 WM_TIMERs and 9 empty peeks (frames), 126 guest ms median between
  peeks (`logs/iter-200k.json`); frames 1,659 vs 3,297 dispatches over the
  run. The generic lever already
  exists: `cliCpuBlocksPerSecond` in `lib/apps.js` (Zuma registers 500000),
  or `--input=B:cpu-rate:N` mid-run. Registering it for gta3 is an app
  decision, not a timer fix, and has not landed.

**Gameplay check (P8 build, `--cpu-blocks-per-second=200000`, Enter held
at 7200 and 7660, software D3D).**
- The player is controllable on Callahan Bridge by b 205k, with the
  "Callahan Bridge" title and the RET/F help. The earlier route needed
  ~225k.
- Road, buildings, street lights, the player skin, the HUD and the radar
  all render correctly (`play/play3-wp-205000.png`, `-230000.png`).
- 2,421 presents with 0 declines and 0 dead executors.

## Retail install (SafeDisc 2)

Bring-up experiment, not in the owner's game tiers. First session 2026-12-08,
evidence `scratch/runs/20261208-gta3-bringup/`. Not registered in
`lib/apps.js`: it never gets past the copy-protection loader (see Blocker).

### Files on hand

`test/binaries/candidates/gta3/` (copied from the ops box, ~614 MB):

- `install-disc/`: the InstallShield install disc (`Setup.ini`, `data1.hdr`,
  `data1.cab` 2c4853fd..., `data2.cab`). 22 languages.
- `unpacked/`: the cab components already extracted. The game tree is
  `unpacked/App_Executables/` (gta3.exe, gta3.ini, Mss32.dll, drvmgt.dll, mss/,
  models/ 197 MB, anim/, audio/ with only `sfx.RAW`/`sfx.SDT`, data/, txd/,
  movies/, TEXT/).
- `discs/Grand Theft Auto III/`: **empty**. There is no Play disc and no disc
  image, so the radio streams (`audio\*.wav` on the Play CD) are missing
  and there is nothing a CD check could find.

Hashes: `gta3.exe` 3,382,235 bytes, SHA-256
`2893825da5c2c85a846c30a36f17608149af419085defcffd834d4135d41cfad`;
`drvmgt.dll` `45783ad8760d2b7ebf63dcd2856bdfe8e9d7454d00505f83e9832038c828cd9f`.

### The executable is SafeDisc 2

- Sections `stxt774` / `stxt371` after `.reloc`; entry point `0x983056` sits in
  `stxt371`, not in `.text`. Image base `0x400000`, size `0x587000`.
- The import table is a stub: one or two names per DLL (KERNEL32
  GetModuleHandleA/GetProcAddress/GlobalAlloc/GlobalFree/ExitProcess, USER32
  MessageBoxA, DDRAW DirectDrawCreateEx, DINPUT8 DirectInput8Create, WINMM
  timeGetDevCaps, d3d8 Direct3DCreate8, mss32 `_AIL_enumerate_3D_providers@12`,
  ole32 CoInitialize, WSOCK32 nothing). The real IAT is rebuilt by the loader.
- `drvmgt.dll` names `SECDRV.SYS` (the NT-family driver path).
- Real game code (`.text`) is encrypted until the loader decrypts it, so static
  disassembly of the game itself is not possible from this file.

### What the loader does here (headless, Win98 personality)

Command (no app entry; ad hoc manifest of the exe directory's DLLs/INI):

    node test/run.js --no-build \
      --exe=test/binaries/candidates/gta3/unpacked/App_Executables/gta3.exe \
      --vfs-include='*.dll' --vfs-include='*.ini' \
      --max-seconds=90 --max-batches=400000 --trace-api --stuck-after=0

1. `mss32.dll` loads at `0xa87000` (origBase `0x21100000`) and its DllMain
   returns 1.
2. The stub resolves ~33 KERNEL32 names with GetProcAddress, probes
   `C:\WINDOWS\TEMP` (creates/removes `a`), creates `C:\WINDOWS\TEMP\~ef1db7\`,
   reads the overlay of `C:\gta3.exe` (0x121-byte headers at 0x24c000,
   0x2852f7, ...) and writes `~ef1db7\~df394b.tmp` (and further files) with
   ReadFile/WriteFile pairs.
3. It LoadLibrary's `~df394b.tmp` (the SafeDisc unpacker DLL, image around
   `0xbe3000`; module-relative addresses print as `~df394b+0x1000xxxx`),
   calls its export `Ox12121212`, which resolves ReadProcessMemory /
   WriteProcessMemory / VirtualProtect, makes its own sections writable and
   calls GetVersionExA. CreateProcessA appears once in the census.
4. **Stop:** at `0xbeab03` it executes `SIDT [ebp-0x24]`, adds an offset to the
   IDT base, saves an 8-byte gate, `CLI`, overwrites the gate with its own,
   `STI`. That is the Win9x ring-0 trick (user code patching the IDT, then
   `INT n` into its own ring-0 code) SafeDisc uses on Windows 9x in place of
   `secdrv.sys`. The emulator traps on SIDT through `$th_bad_opcode`
   (log `0xBADC0DE0 0x00beab03 0xdc4d010f`).

No window, DirectDraw or D3D8 call is ever reached, so there is no screen to
capture.

### Interpreter bugs found and fixed on the way (uncommitted)

Both were decode-time traps in `src/07-decoder.wat` that fired on code that is
never executed. `$decode_run` decodes a Jcc's not-taken side speculatively, and
SafeDisc hides real code behind always-taken `js`/`jns` (`jb`/`jnb`) pairs with
junk bytes on the fall-through:

- `gta3.exe 0x984be9`: junk reads as `ENTER 0xfffe,0xff` at `0x984bf3`; the
  decoder trapped with `0xCA165E0C` (ENTER with nesting level).
- `~df394b 0xc006c4`: junk reads as a segmented opcode (RETF/CALL FAR); the
  decoder trapped in `$win16_only` with `0xCA165E00`.

Both refusals now emit `$th_bad_opcode` (op 361) at the instruction's start and
end the block, exactly like an unrecognized opcode: executing the instruction
still traps loudly, decoding it no longer does. `$win16_only` now returns a flag
instead of trapping. Regression test: `test/test-speculative-junk-decode.js`
(five junk forms; fails on the old module with `RuntimeError: unreachable`).

### Blocker and options (owner decision)

Getting past this point means emulating SafeDisc 2: ring-0 IDT gates and the
code they run on Win9x, or `secdrv.sys` IOCTLs on the NT path, plus the CD
authentication reads against a physical disc's signature. There is no disc
image at all (`discs/` is empty). This is copy-protection emulation; not
attempted. Ways forward, none taken:

1. An unprotected `gta3.exe` from a source the owner has rights to (e.g. a
   later digital-distribution build), run against these same data files.
2. Owner-approved SafeDisc work (large, and needs the Play disc image anyway).
3. Drop the candidate.

Even with an unprotected executable, the Play disc is still needed for the
music streams and for the game's own "insert Play CD" check; plan on mounting
its image with `cdAudio`/`--iso` (as Morrowind and Myth do) with the volume
label the game expects.

### Intro skip (2026-12-10)

Superseded: `gta3` is registered (portable-1.0 section) and its
`skipIntro` presses Enter on DirectInput reads (`D<n>`), not presents; see
"CLI skip-intro" above for why a present count can never fire here.

The bridge intro after New Game is mission script, not CCutsceneMgr, so no
key skips it ("Input and the intro scene" above). See
[docs/skip-intro.md](../skip-intro.md).

## µop hot loops (2026-12-12, uop-jit-bench)

The profile is flat (top 10 programs = 33% of window µops) with short programs (138 µops per enter) and heavy call/ret traffic (16.6 exits per
1000 µops). 23% of µops are x87, so a JIT that does not translate x87 reaches only 75.5% of the work. Evidence: `scratch/runs/20261212T1600Z-uop-jit-bench/`; design write-up in docs/uop-tier-design.md §41.

**Hot gate (2026-12-13, [uop-tier-design.md §42](../uop-tier-design.md)).**
- 67% of threaded entries in the Callahan window are `no-verdict`: warm,
  flat code at 1–32 bumps per epoch.
- `--uop-hot-age=524288` cuts that to 27.5%. But compiles go
  2.3K → 17.7K, with 65% of them recompiles after eviction, and window
  instructions rise +33%.
- `--uop-hot-age=0` costs +320%.

## x87 compact state, Mode A / Mode B (2026-12-13, uop-tier-design §49)

Window: snapshot at 214000 (the `g3` route: Enter, Enter, drive), replay
S+1000..S+11000 at cpu-rate 11M with Up held. instructions:u, 3 reps, base
69.455G: Mode A **-1.78%**, Mode B (`--x87-double`) -1.89%, null +0.00%.
Same blocks (40424146) and API calls in every arm. The headless frame is
the `--d3d9-gps=null` one (no pixels), so Mode B's evidence here is the
identical work, not a picture. Evidence:
`scratch/runs/20261213T2040Z-x87-compact/`.

## Local recovery for redundant extracted retail assets (2026-12-17, 7204)

The three unregistered extracted retail assets `models/gta3.img`, `audio/sfx.RAW` and `anim/cuts.img` have verified exact recovery donors in the retained portable installation. Their [checksum-pinned recovery helper](gta3-local-cache-recovery-7204-20261217.md) is published before retirement. Both executables, the complete registered portable tree and original install-disc/CAB/README/license files remain unchanged. Consult the recovery note before using the older extracted retail layout. This is storage work, with no new game or performance result.

7204 closeout: those three duplicate extracted copies were retired after the recipe was pushed, freeing295,378,944 allocated bytes. All674 remaining files (1,590,309,538 bytes), including both executables and the complete portable/installer trees, passed exact before/after hashes and file-metadata comparison. Restore the missing resources before revisiting the older unregistered retail layout.
