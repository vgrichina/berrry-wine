# Expendable Demo (Rage Software, 1999)

`--app=expendable_demo`. Direct3D (DirectX 6) third-person shooter, also sold
as *Millennium Soldier: Expendable*. Candidate `expendable-demo`: archive.org
`expendabledemo`, `expendabledemo.zip` (51,392,996 B, sha1
`fd8c182434fd0604f40c12c638fef3d45c408cba`), an InstallShield 5 setup whose
`data1.cab` group "Program Executable Files" `unshield` extracts into
`installed/`. Local only: the installer's licence dialog has no text, and the
manual's retail EULA (`english/Maneng.doc`) forbids copying and electronic
transfer.

## Launch chain

- `Expendable.exe` is a launcher dialog (Play / Setup / Exit). Play stays
  disabled until Setup has saved options. Setup is an MFC property sheet
  (Video / Audio pages). Its "Select Direct Draw Driver" list is filled from
  `DirectDrawEnumerateA` (callback `0x401680`): DirectDrawCreate, QI
  IDirectDraw4, GetCaps, QI IDirect3D3 + EnumDevices (callback `0x401610`
  takes the HAL device's `dwDeviceRenderBitDepth`), EnumDisplayModes, then
  `IDirectDraw4::GetDeviceIdentifier`, whose `szDescription` is the name
  listed. The list is first filled before the sheet exists (dialog handle
  global `0x4179b0` still 0, every CB_ADDSTRING fails), then again by the
  Video page proc `0x403510` from the saved name list.
- Enter in the sheet saves under `HKLM\Software\Rage\Expendable\Options`
  (Driver "Primary", DriverNum 0, ResolutionX/Y 640/480, Colour Depth 16,
  TextureCompression 0, UseDirectShow 1, UseVsync/TripleBuffer/AntiAlias/
  Stencil 0, DisableSound 0, MaxStream 0, Sound 0) and enables Play.
- Play `CreateProcessA("Go.exe")` and exits. The registry entry runs `go.exe`
  directly with those values in `startupRegistry`.

Fixed on the way (2026-10-11):

- **`GetDeviceIdentifier` layout.** DDDEVICEIDENTIFIER's strings are
  MAX_DDDEVICEID_STRING (512), not MAX_PATH: we wrote szDescription at +260,
  the launcher read an empty name at +512, and with no readable driver Play
  never enabled.
- **IDirectInputDevice2 on a v3 DirectInput.** `go.exe` creates DirectInput
  0x0300, QIs its keyboard device for IDirectInputDevice2A, and on our old
  E_NOINTERFACE released the device but kept the NULL; at batch ~160 it called
  Unacquire through it (`0x42e7d0`, EIP 0). Device2 now has no version floor
  (Device7 still needs v7).

## Historical CLI route (2026-10-11, 200 ms/batch, `--batch-size=50000`)

That historical CLI run sent menu messages and separate DirectInput events
(`keydown` + `di-keydown`). Do not copy that dual injection into the browser:
ordinary browser keyboard input already feeds the production input route.

| batch | input | screen |
|---|---|---|
| ~300 | — | main menu: Arcade Game / Options / Credits / Exit to Windows |
| 400 | Enter | New Game / Continue a Game / Skill Level / Back |
| 1000, 1600 | Enter | mission briefing over the 3D level: System Sigmus, planet Novocastria, Capital City, "Wipe out alien advance party and locate subway entrance"; HUD "PRESS FIRE TO JOIN", credits 5 |
| 4000 | Ctrl (fire) | soldier spawns, HUD with lives/ammo/TIME |
| 6000-7000 | hold Up | soldier walks down the street to the crates; an enemy appears |
| ~7600 | — | back at the main menu |

The return to the menu after ~3600 batches of play looks like the level TIME
counter running out on the 200 ms/batch clock (it falls from four digits to
14 within ~2000 batches); not investigated.

Both arms render the same frames: software D3DIM, and `--headless-gl
--d3dim-gpu` (60,521 GPU draws, 0 fallbacks over 7000 batches). Evidence:
`scratch/runs/20261011T0840Z-expendable-demo-w4`.

## Current browser first control (2026-12-12)

Fresh published `e1289c56cce0d0e58e762db86cb6877f1e35773e`, including its
`lib/host-window.js` keyboard changes, reached the original first soldier
without an emulator fix. A locked Node 24.18.1 full build matched all 157
published compiler inputs; the loaded module SHA-256 was
`a3bf2c06da3a7d1bdd86a46b71fce027e681ffc9e5bfea3659376a067608ff7c`.
This was the normal isolated browser Worker route, default deadline clock,
audio enabled, and default D3DIM WebGL renderer (Intel UHD 620 / ANGLE), with
no clock, CPU, renderer or DirectInput override. No public deployment.

Preparation: Enter selected Arcade Game, then New Game. At the original
briefing / PRESS FIRE TO JOIN screen, a brief Ctrl pulse and another Enter
did not join. The source-original `config.txt` maps primary fire to scan code
57 (Space). One balanced Space pulse (104.020 ms between trusted DOM events)
joined, reduced credits from five to four and materialized the soldier.
These were preparation inputs, not movement or a combat test.

After the soldier settled, exactly one balanced Up pulse (501.805 ms between
trusted DOM events, requested 500 ms) visibly advanced along the street: the
following camera moved the street/barrier toward the viewer while keeping the
soldier near the same screen position. The advanced view persisted at least
5.432 seconds after release. Read-only production key observations were
0 → 32768 → 0 for Up; all observed keys/buttons were released and the input
queue drained. Stop followed immediately after that persistence observation;
no second movement, combat, mission or time-counter investigation followed.

Fixture identity: fetched the manifest's exact 51,392,996-byte
`expendabledemo.zip`, verified SHA-1
`fd8c182434fd0604f40c12c638fef3d45c408cba`, and compared the unshield Program
Executable Files group. All 2,324 surviving files matched; recovered only the
2,324 missing originals. All 4,648 payloads (89,119,443 bytes) were unchanged
after the run. The missing browser manifest was served from the evidence
folder at its registered URL; no generated file was written into candidates.
Guest writes remained in the temporary browser VFS/profile. No native reinstall,
Wine reference, guest disassembly or memory patching was used. This remains a
local-only fixture under the existing licence restriction.

Validation: full locked build, public DirectInput granularity (real TIDs 1–16),
DirectSound ring wrap/play cursor, Worker audio cursor, terminal host stop and
`tools/check-load-pe-callers.js` passed. An earlier slot-3 acquisition failed
before running a test and is retained separately. The game/browser/native
scope exited zero with both browser pipes at EOF, no tracked process leak,
guest memory released, no pinned memory and its temporary profile removed.
After explicit Stop, retirement logged `Callback owner retired` and a null
`buffer` access; the harness therefore retained `closed.failed=true`. These
post-stop diagnostics do not establish a gameplay blocker, and were not retried
or repaired in this first-control task. No audio-quality or longer-play claim.

Evidence: `scratch/runs/expendable-current-browser-first-control-20261212T3904/`
(`ordinary/before-canvas.png`, `after-canvas.png`, `persisted-canvas.png`,
balanced input/state records, source/member pins and terminal receipts).

## Pending callback Stop boundary (2026-12-12)

Run3920 fixes one generic scheduler lifetime defect exposed by the failed
post-Stop diagnostics above. A held WorkerLink slice rejects when Stop begins.
Previously its queued scheduler continuation treated intentional retirement as
a guest fault, called native thread-exit cleanup and then polled the process
clock from its free-run finalizer. A synchronous host release can already have
removed the memory reference before either continuation runs. The controlled
production-path fixture proves this ordering; the old3904 log has no stack
identifying its exact null-buffer accessor, which remains unknown. Its original
`closed.failed=true` is preserved, not reclassified.

WorkerLink now gives intentional Stop cancellation its own error identity.
ThreadManager unwinds only that identity, fences resolved-but-not-resumed
replies, and settles its finalizer without starting native work on a retired
owner. Cancellation supplies no retirement receipt. Existing physical Worker
termination, render retirement and uncertain-memory pinning rules still apply.
Transport and guest errors with identical text remain faults; traps received
immediately before Stop remain visible without post-retirement native stack
inspection. This is Win98 guest callback lifetime compatibility, with no guest
disassembly, binary patching or host-user input capture.

The same final `test-worker-slice-retirement.js` fixture fails 24 of 27 cases
with the two baseline runtime modules from published `8b745dc22` loaded in
memory, and passes all 27 with the fix. Held slice, held `clear_yield`, and
resolved-before-Stop interleavings cover guest TIDs 1–16; actual Node guest and
render Workers prove asynchronous joins precede memory release. Controlled
transport replies isolate ordering; this test does not execute guest CPU code.
Transport/guest/trap negative controls run both active and immediately before
a same-turn Stop. Sixteen focused checks, including the scheduler, host Stop,
forced retirement, loader callback, render and audio neighbors and load_pe
caller guard, pass. The plain shared-tree Node24 locked full build also passes;
foreign GetQueueStatus WAT changes are not part of this fix.

Fresh original default-browser scope `ordinary2` stops during startup at a
real pending thread1 slice (main slice also pending), using production Stop All
without releaseNow or forced release. Both guest Workers retire before memory
release; links have no pending requests, backend active/starting/retiring maps
are empty, no pinned memory or live clock remains, and the audit sees no later
buffer getter or native exit cleanup. No guest keys, movement or combat were
sent. The selected startup screenshot is gray, not a gameplay claim. The render
Worker had not yet been created in this scope.

The served runtime is committed `8b745dc22` plus only the two runtime changes
above, pinned per file; compiled module SHA-256
`b72c4f488833c7660d76c315e75cc2ef1cc4ed14ff4d5bb2f16565d864895809`.
An in-memory read view excludes foreign WAT WIP without editing it; the separate
plain shared-tree full build is recorded separately. All 4,648 originals and
the exact archive remain intact; browser state and manifest are run-only.
No reinstall, performance repeat, exact capture or public deployment.

Earlier fixture-setup failures and two full-build failures (foreign region
allocation WIP, then callback census requiring reviewed digest records) remain
in the evidence. Browser scope1 failed because the harness treated known HTTP
404 search fallbacks as fatal; those exact paths are now classified separately,
with every diagnostic retained and all guest/slice/transport/page faults still
fatal. Scope3 failed with Puppeteer “Waiting failed”; its nested cause was not
serialized, so its retirement is UNKNOWN. Both failed scopes closed without
tracked process leaks and were never contacted again. A separate final scope4
with nested-cause reporting and a longer protocol deadline reached the explicit
90-second wait timeout without observing a render endpoint. It also closed
without a tracked leak; its Stop/retirement is UNKNOWN. No further route or
gameplay input followed. Original-app render retirement is therefore unverified;
the actual guest/render join proof above is deterministic fixture coverage.

Evidence: `scratch/runs/expendable-stop-callback-retirement-runtime-fix-20261212T3920/`
(same-fixture RED/GREEN, exact source/module/served pins, selected screenshot,
Stop receipts, failed-scope logs and native/PID/EOF receipts).
