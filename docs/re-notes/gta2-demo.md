# Grand Theft Auto 2 Wild Demo

## Fresh current-main first movement (2026-12-12)

Already works on published main `408f105b9`, freshly built with Node 24 under
the build lock, module SHA-256
`5fe17c0594a0362199e2f863ee97f56eb42208f6dbce2122f04bd5b43cab2303`.
All 157 compiler inputs matched that commit; another worker's uncommitted
activation changes were excluded in memory without editing the shared tree.

A fresh browser profile launched registered `gta2_demo` with its ordinary
settings, Worker threads, audio and clock policy. The original PLAY menu's
default Enter selection started a new Wild Demo at the starting brick circle,
with the player, health HUD and opening six-minute tutorial. One trusted
ArrowUp down/up pair lasted 609.46 ms. Two later released views retained the
player's displacement relative to the circle (approximately 40 screen pixels);
camera settling changed the absolute screen coordinates. No further guest
input followed. The actual D3DIM consumer attested WebGL1, ANGLE/Intel Mesa,
no context loss and error zero. No snapshots, seeded saves, clock overrides,
renderer changes or emulator repair were needed.

All 71 registered originals were present, including the EXE and Miles DLL
pins below, and remained unchanged. No payload recovery or separate browser
manifest was required. An initial ignored-file search mistakenly suggested
missing binaries; an unnecessary temporary installer attempt ended after its
native stage exited normally because the harness could not find the expected
emitted Setup path. No later installer stage ran, no generated file reached
the shared fixtures, and installer acceptance is not claimed. A first build
also passed its gates but was rejected for runtime use because its compiler
inputs included foreign WIP; the canonical build above was used instead.

The successful browser and native scope closed normally, both output pipes
closed, guest memory was released without pinning, and the local server and
temporary profile were removed. Evidence, selected menu/world/released views,
input events, build identities and control results:
`scratch/runs/gta2-current-first-movement-runtime-fix-20261212T3760/`.
Six DDraw/input/clock/lifetime controls and three maintained snapshot controls
passed. The additional `test-keyboard-state-snapshot-contract.cjs` extraction
failed before execution because it names the absent `input_sync_toggle_mask`;
its published-main source/test mismatch is retained, not repaired or counted
as a GTA2 runtime failure.
This qualification stops at the first on-foot movement. Historical clock,
snapshot and driving recipes below are not instructions for this fresh route.

## Current presenting-window prerequisite (2026-12-03)

Original vehicle entry, forward driving and steering are established by
`352a3c0b4`. The later exact S2707 restore and strict FULL WARP2707..2708
(`793a73c87`) contain zero presentations. Both recorded instances have raw
`branch_clock=1`: branch-based charging was active. Separately, current GTA2
uses the default service clock at 5000 blocks/s. `--branch-clock` does not
select that clock or turn a batch into a fixed time or a frame.

The [source and retained-ledger diagnosis](gta2-presenting-window-clock-diagnosis-20261203.md)
accounts for the actual 8,912 ms as 40,000 main plus 4,561 T1 blocks, with no
idle-time addition. It gives a bounded future discovery strategy requiring
actual guest-time and original presentation endpoints before recording.
No new game run, replay or production fix was made for this diagnosis.

## Exact artifacts

- Original distribution: `gta2demo.exe`, 12,972,175 bytes, SHA-256
  `f8fc0a9653932f008a03e56ea892fb31dbeb98d228cc4df61b910bcb35d08d21`.
- Installed `gta2.exe`: 2,893,824 bytes, SHA-256
  `97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3`.
- Installed `mss32.dll`: SHA-256
  `0974b244354a5d13e0711db15430c05f7949dc279b63897146f304d1401153fc`.

The installed program tree has 73 payload files. InstallShield also writes
`uninst.isu`, making 74 files beneath `C:\Program Files\GTA2 DEMO` after a
complete run.

## Authentic installer chain

`gta2demo.exe` is a PackageForTheWeb self-extractor. Its LZ32 calls unpack 92
split `data*.cab` volumes and the rest of Disk1 under
`C:\WINDOWS\TEMP\pftw3~tmp\Disk1`. It then calls:

```text
CreateProcessA(NULL, "\"C:\WINDOWS\TEMP\pftw3~tmp\Disk1\Setup.exe\" /SMS", ...)
```

The emitted 73,728-byte `Setup.exe` has SHA-256
`5656e87da0641c9dcfcd0ee8949ce72b3fa6a7d0e8b1fd985a16f6bd6c34ce52`.
It expands the InstallShield engine and invokes
`C:\WINDOWS\TEMP\_ISTMP1.DIR\_INS5576._MP` with `WinExec`. That engine has
SHA-256
`a8657371f03e2e66db951c3dcd3aeb42c576894908ca2eb1b3806aa0404cb083`.

Wine Assembly currently emulates one Win32 process and does not execute either
child-process request. `test/test-gta2-demo-installer.js` therefore resumes the
two files emitted by the preceding authentic stage as separate emulator runs.
It does not use Unshield. The engine receives the command line generated by
Setup's `_INS0432.INI`, its actual wizard pages are clicked, its cabinet copy
runs, and acceptance requires this final text:

```text
The GTA2 Installer has finished installing GTA2 on your computer.
The GTA2 Installer can now launch GTA2.
```

Unshield was used once while diagnosing a split-volume boundary issue and to
compare file layouts. That extraction is neither the prepared collection path
nor installer acceptance.

## Compatibility findings

- The self-extractor needs ordinary-stream `LZCopy` plus `LZOpenFileA` support
  for write/create flags.
- The wizard's DirectX check creates CLSID DirectMusic
  `{636B9F10-0C7D-11D1-95B2-0020AFDC7421}` as an availability probe.
- `d3ddll.dll` sleeps for 500 ms from `DllMain`. Returning to the caller at that
  cooperative yield abandoned its live initializer stack; the loader must
  resume bounded Sleep yields before restoring the outer registers.
- GTA2 queries IID_IDirectDraw4 `{9C59509A-39BD-11D1-8C4A-00C04FD930C5}`
  and calls slot 27, `GetDeviceIdentifier`. Aliasing it to the old 24-slot
  IDirectDraw2 table dispatched into the next interface and corrupted ESP.
  IDirectDraw4 and IDirectDraw7 now have 28- and 30-slot extension vtables.
- The game queries `IDirectDrawGammaControl` and snapshots/sets its gamma ramp.
- `mss32.dll` must be preloaded; `d3ddll.dll` and `dmavideo.dll` are discovered
  dynamically from the mounted installed tree.

## Gameplay reproduction

```sh
node test/run.js --app=gta2_demo --no-build \
  --max-batches=4500 --batch-size=1000 \
  '--input=3000:di-keydown:13,3100:di-keyup:13' \
  --quiet-api --quiet-blocks --dx-slot=7 --png=/tmp/gta2.png
```

Slot 7 is the primary gameplay surface. The generic screenshot heuristic can
otherwise select a cached front-end surface because this title creates many
DirectDraw surfaces. The captured 640x480 frame contains the player in the
Wild Demo playfield, the health-heart HUD, and the opening tutorial message.

## Shared lazy synchronization A/B (2026-09-29)

The [hardware browser benchmark](../lazy-sync-game-results.md) reached gameplay
with two live guest workers throughout measurement. Lazy OFF / ON measured
29.86 / 29.79 FPS and about one readback per frame in both modes. ON leaves
one armed Lock untouched per frame, but presentation still needs its readback
and GPU backend fence calls increase from one to two. A later call-stack trace
confirmed only one guest fence request per frame: the other backend call is
inside queued-flip replay. Publication adds its own wait, measured separately.
The helper recorded no lazy
surface touches, so this is coexistence coverage, not a real-game test of
foreign-thread pixel access. This initially remained opt-in; the subsequent
shared-WebGL default rollout provides `?no-lazy-sync` and the live **Lazy sync**
debug checkbox as opt-outs. The retained-GDI-pointer limitation still applies.

## GTA2 Demo Manager property sheet (2026-11-21)

`Program_Executable_Files/gta2 manager.exe` is a statically linked MFC
`CPropertySheet` wizard (Back / Next / Cancel). Its pages are 264x282 DLU
dialogs (language + text speed, video, audio...). It comes up at startup, so
no clicks are needed:

```sh
E="test/binaries/candidates/gta2-demo/installed/Program_Executable_Files/gta2 manager.exe"
node test/run.js --app=gta2_demo --exe="$E" --screen=1024x768 \
  --quiet-api --max-seconds=30 --no-close --png=/tmp/mgr.png
```

**CLI vs browser:** the browser never loads a real `comctl32.dll` (no default
path in `lib/dll-registry.js`), but the CLI loads
`test/binaries/dlls/comctl32.dll` when that file exists, and the bug does not
reproduce there. To see what the browser sees, remove that file from your
worktree's `test/binaries/dlls/`.

With the builtin WAT `PropertySheetA` the sheet showed only the three buttons
over an empty gray area. That was three separate gaps, all fixed in
`fix/gta2-options-page`:

1. **No COMCTL32 dialog resources.**
   - MFC's `AfxGetPropSheetFont` (inlined near VA `0x439e97`) calls
     `FindResourceA(GetModuleHandle("COMCTL32.DLL"), 1006 IDD_PROPSHEET or
     1020 IDD_WIZARD, RT_DIALOG)`. It then copies that template's face and
     point size onto every page template.
   - The builtin COMCTL32 image was header-only, so the lookup returned 0. The
     uninitialized point-size WORD then made `dlg_load` measure huge base
     units, with controls placed at e.g. `16167,9728 -32251x14336`.
   - Fix: `$comctl32_install_resources` (08-pe-loader.wat) copies both stock
     templates (8pt MS Sans Serif) into the image at RVA 0x400. `$push_rsrc_ctx`
     now honours a static system module's own resource directory.
2. **No WH_CBT HCBT_CREATEWND for the frame and pages.**
   - MFC arms `AfxHookWindowCreate` (`SetWindowsHookExA(5, 0x42e546)`) before
     `PropertySheetA`, and again in each page's PSPCB_CREATE. It attaches the
     CWnd from the hook.
   - Without the hook, `AfxDlgProc` never reaches `OnInitDialog`. The app's
     setup never ran: it hides buttons 1125-1129, sets "Language" and
     "Text Speed: 3", fills the trackbars, and so on.
   - Fix: `$propsheet_cbt_create` (09c3a-dialog-runtime.wat) runs the CBT
     chain for the builtin frame and each page.
3. **Fixed 420x228 page area.**
   - A 282 DLU page lost its lower half under the buttons.
   - Fix: `$propsheet_measure_pages` sizes the page area to the largest page
     template, never smaller than the old frame.

The builtin sheet is still wizard-style even for tabbed (non-`PSH_WIZARD`)
headers; tabbed mode is not implemented. Regression test:
`test/test-property-sheet-mfc-host.js`. Evidence:
`scratch/runs/20261121-gta2-options/` (before, after, Next/Next/Back).

## Benchmark gameplay route (branch clock, 2026-11-30)

**The documented `--batch-size=1000` route dies under `--branch-clock`**:
the DllMain of the module at `0xaf0000` (the one that cooperatively
`Sleep(1)`s) returns `0x5e8560`, then `#DE` (`c0000094`) and
"DLL initializer did not return". Same command without `--branch-clock`
reaches Wild Demo. At `--batch-size=10000` (or 100000) the branch clock
passes it -- a timing calibration dividing by a zero delta, presumably.

`--app=gta2_demo --batch-size=10000 --dx-slot=7 --branch-clock --quiet-api
--stuck-after=0 --no-close --max-batches=1200 --cpu-window=600:1200`.
`300:di-keydown:13`/`310:di-keyup:13` starts Wild Demo (on foot by ~500).
From 520 every 110 batches: `di-keydown:38` (walk) held 80, then Left or
Right held 20.

Frames: b605 start square under the FRUITBAT zone banner with the tutorial
message; b900/b1140/end the player has walked to the stairs and building
edge. In-game cost is high, ~47 ms per batch. Box: window 29.2 s user, run
42.5 s; `Stats: 209799 API calls, 1200 batches`; end sha `5639e576...`,
identical over two plain runs and both uop-opt arms.

### The branch-clock `#DE` was ours (fixed 2026-11-30, fix/merge-small)

The module at `0xaf0000` is `d3ddll.dll` (preferred base `0xe00000`). Its
calibration at `0xe05700` does `t0 = GetTickCount; rdtsc; Sleep(500);
t1 = GetTickCount; rdtsc` and then `_alldiv(tsc delta, t1 - t0)` (`0xe06900`;
the fault block `0xaf6941` is its `div ecx`). `callDllMain` continues a Sleep
inside an initializer in place and asks the host to advance guest time by
the interval, but `test/run.js` passed that hook (`advanceGuestTime`) to none
of its loader calls. Under the service clock the difference was then the
milliseconds the few intervening blocks happened to cross (5 blocks per ms):
0 or 1 depending on run history, which is why batch size and the branch
clock moved it. Traced before: `GetTickCount => 0x9b9d`, `Sleep(0x1f4)`,
`GetTickCount => 0x9b9d`. After (`ctx.advanceGuestTime` in run.js, service
clock `advanceIdle`, batch clock `pausedMs`): `0x9b9d` -> `0x9d91`, +500.
The browser guest worker always passed the hook.

`--app=gta2_demo --batch-size=1000 --branch-clock --dx-slot=7` now loads
every DLL; the documented 4500-batch reproduction above with `--branch-clock`
added reaches the Wild Demo playfield. Regression test:
`test/test-cli-gta2-dllmain-sleep-clock.js`. Evidence:
`scratch/runs/20261130-merge-stack/small/gta2-bs1000-bc-*.txt`.
