# Windows Installer 2.0 for Win9x (instmsi.exe)

`test/binaries/candidates/windows-installer-2.0-win9x/sources/instmsi.exe`
(archive.org `instmsi_win9x`, md5-checked on download). It is the **Spanish**
build: the package's LastAuthor is `Alpha,Intel;3082` and its UI strings are
Spanish, though the Template is `Alpha,Intel;1033`. Task
WINDOWS-INSTALLER-REDIST-20261006.

## The chain

| process | what it does |
|---|---|
| instmsi.exe | IExpress: extracts to `C:\WINDOWS\TEMP\IXP000.TMP`, then `CreateProcessA(NULL, "...\msiinst.exe /i instmsi.msi MSIEXECREG=1 /m /qb+!")` and waits on it |
| msiinst.exe | unpacks msiexec.exe/msi.dll to `C:\WINDOWS\INSTALLER\INSTMSI0`, then `CreateProcessA("MsiExec.exe", "MsiExec.exe /regserver /qn")`, then `CreateProcessA("MsiExec.exe", "<msiinst path> /i instmsi.msi MSIEXECREG=1 /m /qb+! INSTALLSDB=1")` (argv[0] of that command line is msiinst's own path, a label only), waits + GetExitCodeProcess each; last runs the installed `C:\WINDOWS\SYSTEM\msiexec.exe /regserver` |
| msiexec.exe /i | the engine runs on its own thread; the main thread pumps the basic UI and services the engine's cross-thread "Invoke" requests (SetEvent + MsgWaitForMultipleObjects on the engine side). Custom actions RegExtension (`msiexec /D`) and RegDllServer (`msiexec /Y msi.dll`) are EXEs started from the engine thread |

`/qb+` ends with a modal "Windows Installer Setup completed successfully."
box (OK = control id 3001). Headless, press it: `--input=B:dlg-cmd:3001`. An
unanswered box looks exactly like a hang — the engine thread sits in
MsgWaitForMultipleObjects forever and msi logs `Invoke wait timed out`.

## ESHAREDHEAP_ACCESS in msiinst's StgOpenStorage fixed (2026-12-10)

The 2026-12-10 corpus sweep stopped in child `msiinst.exe` at its
`StgOpenStorage("instmsi.msi")` with `ESHAREDHEAP_ACCESS` (a read of
`0x80010004`). The stack was `$ole_cfb_load_tree` -> `$ole_obj_release` ->
`$ole_bindctx_has_guest_refs` -> `$ole_interface_is_local` -> `$gl32`.
`$ole_obj_release` guarded the bind-context list walk with
`(i32.and (kind == 12) (i32.and (rc == 1) (call $ole_bindctx_has_guest_refs)))`;
wasm evaluates every operand, so every final Release of *any* OLE object walked
its +12/+16 words as bind-context lists. For the CFB objects those words are
data, and here they led into the Win98 shared arena (the parent instmsi had
created a HEAP_SHARED heap at `0x80000000`, so some reads even succeeded).
Before the shared heap those reads returned garbage harmlessly; since
2ef390475 an access outside an allocated shared block faults. The walk is now
nested under the kind/refcount test. After (box, 60 s coop): msiinst ->
msiexec /regserver -> msiexec /i ... INSTALLSDB=1 -> two system msiexec runs,
all exit 0, 19 files merged back. Test: `test/test-ole-storage.js` (final
Release of a lockbytes whose +12/+16 point into the shared arena). Evidence
`scratch/runs/20261210T1050Z-heap-zuma/`.

## What it needed

- **Real child processes** for an ordinary CreateProcess:
  `test/run.js --spawn-processes` (docs/design-anonymous-pipes.md). Without
  it CreateProcess reports success with no child, msiexec never runs, and
  msiinst exits 0 having installed nothing.
- **GetLongPathNameA** (api 4205). msi.dll binds it by name from KERNEL32 and
  its fallback is `SetLastError(1); return 0`, so every install failed:
  `Could not create LFN path for package` → `MainEngineThread is returning
  1619`, and the error dialog read "Err" (FormatMessage has no system text
  for 1619).

## Reading msi's mind

msiexec writes a verbose log: add `/L*v c:\msi.log` to its arguments (msiinst
passes extra arguments through), then `--save-vfs=DIR --save-vfs-suffix=.log`
and `iconv -f utf-16`. It names the failing step in plain words — that is how
the LFN failure was found after the API trace showed nothing wrong. The
engine thread's calls only appear with `--trace-api` and without
`--quiet-api` (`[API T1] …`, bare names); COM calls on WAT objects show as
`<ord>` there, decode the `0xC0DE0000|id` line before them in api_table.json.

## Route (CLI)

Stage snapshots are in `scratch/w5-msi/cap1` (after IExpress extraction:
msiinst stage) and `cap2` (msiexec stage), made with `--capture-launch`.

```
node test/run.js --exe=scratch/w5-msi/cap1/windows/temp/ixp000.tmp/msiinst.exe \
  --vfs-tree=scratch/w5-msi/cap1 --exe-guest-path='c:\windows\temp\ixp000.tmp\msiinst.exe' \
  --cwd='c:\windows\temp\ixp000.tmp' --args='/i instmsi.msi MSIEXECREG=1 /m /qb+!' \
  --spawn-processes --pipe-child-args="--input=1000000:dlg-cmd:3001,1250000:dlg-cmd:3001,..." \
  --quiet-api --quiet-blocks --stuck-after=0 --max-seconds=380 --max-batches=1000000000
```

Result (run `20261006T1340Z-instmsi-msiexec`): all three msiexec children exit
0, 13 files merged into C:\WINDOWS\SYSTEM (msi.dll, msiexec.exe, msihnd.dll,
msimsg.dll, msisip.dll, cabinet.dll, ...), msiinst exits 0. About 6M batches
for the /i child.

One run of the registry app does the whole thing: `node test/run.js
--app=windows_installer_20 --quiet-api --quiet-blocks --stuck-after=0
--max-seconds=1400 --max-batches=2000000000` (run
`20261006T1415Z-instmsi-boat-single-run`, on a boat: three nested 512 MB
guests). instmsi -> msiinst -> msiexec /regserver, msiexec /i with its custom
actions `msiexec /D` and `msiexec /Y msi.dll` as grandchildren (no more
1722), then the installed msiexec /regserver; every process exits 0 and the
installed files reach the top-level C:\. `--pipe-child-args` is forwarded
down the tree, so a `--input=B:dlg-cmd:3001` there reaches the msiexec that
shows the completion box; that run did not need it.

The installed `C:\WINDOWS\SYSTEM\msiexec.exe /?` starts and shows a box
reading "Err": FormatMessageA has no FORMAT_MESSAGE_FROM_SYSTEM text, so a
system message comes back as the generic "Error" (clipped). Not an install
problem; a Win98 system message table is its own piece of work.

## Browser

Registry id `windows_installer_20`, `spawnProcesses: true`: host.js starts
each CreateProcess as a visible in-page instance on a copy of C:\ and merges
its files back on exit (`VirtualFS.mergeChildFrom`; the registry store is
page-wide already).

msiexec /i used to end on "unexpected error ... 2761" (cannot begin
transaction: global mutex) at InstallInitialize. msi's own log comes out of
the page with IExpress args `/c:"msiinst.exe /i instmsi.msi MSIEXECREG=1 /m
/qb+! /L*v c:\msi.log"` (set from a `--before-load` probe on
`window.wineApps`) and a `--report-eval` that reads `c:\msi.log` from each
running app's `wine._helpCtx.vfs`. The engine thread (msi.dll `0x4c94d0`,
Win9x branch on `[0x547838]`) does `CreateMutexA(0, 0, "_MSIExecute")`,
`WaitForSingleObject(h, 3000)`, and later `OpenMutexA("_MSIExecute")`.
Wrapping `ThreadManager.prototype` from a probe showed the name arriving as
`""`: `readSyncObjectName` in `lib/mem-utils.js` accepted the buffer only if
it was `instanceof SharedArrayBuffer`, and a page that is not cross-origin
isolated has no such global while its shared wasm memory still hands one
out. Every named event/mutex/semaphore in such a page was anonymous. Fixed
by testing the type tag; `test/test-sync-object-name.js` covers it.

With that, msiexec /i finishes (InstallFinalize returns 1) and shows
"Windows Installer Setup completed successfully." (headless Chrome on a
boat, `?no-threads`).

The custom actions then logged Info 1722 and overlapped: msi.dll waits for
each custom-action EXE at `0x4b96d6` with
`MsgWaitForMultipleObjects(1, &hProcess, FALSE, INFINITE, 0x4ff)`, loops on
1 (pump, wait again) and reads GetExitCodeProcess on anything else. The wait
answered WAIT_TIMEOUT whenever nothing was ready at that instant, even for
INFINITE, so msi read STILL_ACTIVE as a failure and started `/Y` while `/D`
ran. An idle INFINITE wait now answers a message wake
(`$msgwait_idle_result`, shared by the handler and `$win32_dispatch`'s
direct path; `test/test-msgwait-infinite.js`), be3d5da3. Verified in the
browser (run `20261010T0150Z-instmsi-web-1722-fixed`): msi.log has no 1722,
RegExtension then RegDllServer each return 1, `/D` exits before `/Y`
starts. `/Y` still exits 0x80040200 (SELFREG_E_TYPELIB) but its action type
3154 carries msidbCustomActionTypeContinue, so msi ignores it.

The completion box belongs to the `msiexec /i` child instance, and
profile-web-frames' `--guest-click`/`--guest-key` go to the top-level
renderer and never reach it. An `--after-launch` probe that sends
`WM_COMMAND 3001` through that child's own `instance.exports.send_message`
(once its `c:\msi.log` shows InstallFinalize) dismisses it; then the child
exits 0 and merges 18 files back, msiinst runs `/regserver`, exits and merges
36 files into the top level, which exits 0.

## Re-baseline after 47ba1dda8 (2026-12-10, run 20261210T1630Z-msi)

CLI (box, `--spawn-processes`, `--input=B:dlg-cmd:3001`): the whole chain
exits 0 in about 18 s. msiexec /i finishes, /D and /Y each ExitProcess 0
(so SELFREG_E_TYPELIB no longer reproduces: LoadTypeLib/RegisterTypeLib are
implemented and /Y now succeeds), and the system /regserver runs. The
`--save-vfs` tree has msi.dll, msiexec.exe and friends under
`C:\WINDOWS\SYSTEM`, and the reg export has msiexec's registration. That
tree plus its reg.json is the base image the Arx install below runs on.

Browser (box Chrome, muted, `tools/profile-web-frames.js`):
- web1 crashed in the msiexec /i child with "Cooperative DLL yield
  requires unavailable bytes". The engine thread's LoadLibrary needed a
  lazy VFS entry, which only an async lookup can provide, and runSlice
  threw instead of parking. Fixed in 3671ffb99: yield 5/3 is left parked for
  the post-slice LoadLibrary/COM pump (`test/test-cooperative-dll-async-bytes.js`).
- web2 hit msi error 2381 ("directory does not exist") during
  RemoveIniValues once. It did not repeat and the cause is not established.
- web3: "Windows Installer Setup completed successfully", and /D and /Y both
  exit 0.

## MSI cabinet extraction needed INFINITE named waits (3671ffb99)

The first real package (Arx Fatalis demo, see arx-fatalis-demo.md) failed
InstallFiles with Note 2352 and then called through a NULL vtable. msi.dll
(runtime base 0x1118000 = orig + 0xD18000) starts its FDI server at orig
`0x525200`:
1. It creates the named events "MsiFDIServer" and "MsiFDIInterface".
2. It starts the thread at `0x5259d1`.
3. It does `WaitForSingleObject(MsiFDIServer, INFINITE)`.

The CLI routes named events through the cross-process authority, which only
registered finite waits, so INFINITE answered WAIT_FAILED at once. msi then
closed the event before the FDI thread's OpenEventA ran (ERROR_FILE_NOT_FOUND).

INFINITE now parks: the authority gets the largest finite budget, renewed
if it expires, and a local wait has no deadline. Nested (SendMessage-frame)
INFINITE waits are still refused.

## Invoke wait storm (fixed 2026-12-10, run 20261210T1900Z-msgwait)

msi's engine thread hands work to the main thread with
`MsgWaitForMultipleObjects(1, &[esi+0x430], FALSE, 30000, QS_ALLINPUT)` at
orig `0x4bb914`. On WAIT_TIMEOUT it logs "Invoke wait timed out", posts that
log line to the main thread (msg 1147, global atom) and waits again.

That wait used to never wait. When neither a message nor a handle was
ready, `$msgwait_idle_result` (09a5b, and the direct path in 09b) answered
WAIT_TIMEOUT at once for every finite timeout and only yielded the slice.
Raising the modeled CPU (`--cpu-blocks-per-second=500000`) did not change
it: Arx logged 578k timeouts and ISScript 215k.

A finite MsgWait (both forms, and the 09b direct path, all through
`$msgwait_run`) now parks until a handle signals, a message its QS mask
accepts is queued, or the guest clock passes the deadline:
- The host picks the park with `set_msgwait_park`. ThreadManager (the
  in-process main thread and cooperative threads) gets style 1: a yield-1
  24-byte frame, told apart from WaitForMultipleObjectsEx by bit 31 of the
  new `$wait_msg_mask` (`get_wait_msg_mask`). The scheduler polls handles
  through `waitMultiple`, the queue through the `msgwait_ready(mask)` export,
  and host input for the main thread. A guest Worker gets style 2: the call
  re-enters every slice as a yield-15 peek-spin park, with its deadline kept
  in WAT and folded into `next_timer_due_ms`.
- A zero timeout stays a poll. INFINITE keeps its message-wake answer (the
  custom-action wait above). A wait nested in a synchronous SendMessage, or
  on a host with no park (style 0), keeps the immediate WAIT_TIMEOUT.
- Tests: `test/test-msgwait-park.js` (each wake reason, both styles, the
  scheduler side), `test-msgwait-infinite.js`, `test-msgwait-ex-poll.js`.

Box bx_4cqdgsar, same s1 base image, `--cpu-blocks-per-second=500000
--no-close`:

| route | before | after |
|---|---|---|
| Arx `msiexec /i` storm lines | 578,236 (arx4) | 0 (mw-arx3) |
| Arx InstallFinalize, guest | 12:00:45 to 13:03:39 (62.9 min) | 12:00:10 to 12:51:16 (51.1 min) |
| Arx run, wall / API calls | 779.7 s / 9.52 M | 276.9 s / 238 k |
| ISScript8 storm lines | 215,623 (iss1) | 0 (mw-iss1) |
| ISScript8 InstallFinalize, guest | 3 min 20 s | 30 s |
| ISScript8 run, wall | 83.2 s | 9.9 s |
| instmsi chain (s1) msi.log storm lines | 4,495 | 0, exit 0 in 16.2 s |

Arx's InstallFinalize is still 51 guest minutes. Nearly all of it is
InstallFiles (12:00:10 to 12:51:14), which extracts the 185 MB Setup1.cab;
that is modeled CPU time at 500k blocks/s, not waiting. With no storm, the
log for the whole install is 6.4k lines.

## Second package: InstallShield ISScript 8 (Pirates! 2004 disc)

`ISScript8.Msi` (713 KB, 6 files, 1 custom action) through the same route:
"ISScript -- Installation operation completed successfully", exit 0. Its
files land in `Program Files\Common Files\InstallShield\Driver\8\Intel 32`
(idriver.exe, idriver2.exe, iscript8.dll, isrt.dll, iuser8.dll, objps8.dll,
_isres1033.dll) and SelfRegModules returns 1. Notes 2262 (absent optional
tables) and 2360 are routine. The Pirates! main MSI (`Pirates!.msi` plus the
830 MB of cabs) and its InstallShield script custom actions were not run.

## Open

- Why the CLI never showed 1722 before be3d5da3 is not established.
- The one-off browser 2381 (web2) is not explained.
- The browser probe cannot reach the msiexec child instance to press OK on
  a second-level child; `after-launch.js` looked for `w._children`, which
  does not exist.
