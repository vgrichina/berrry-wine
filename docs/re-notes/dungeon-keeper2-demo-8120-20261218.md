# Dungeon Keeper II original multiplayer demo, 2026-12-18

T-b8 / `T-b8d60e2f-3084-4385-99af-9815be03d658`. Evidence:
`scratch/runs/dk2-8120-20261218/`. Private Win98 emulator compatibility work;
no guest disassembly, guest modifications, retail media, external peers,
DESKTOP_APPS entry, asset publication or deployment.

## Original package recovery and edition

Pulled main first (`e58ecff1f9dab77b8bf8136b753648322cd41c0f`). Rechecked
ignored local files and the available December 6 laptop media replica
plan/ledger: no DKII fixture was recorded. MDK2 and Dungeon Keeper I are
different games. No direct current laptop filesystem connection was available;
this is not a claim that the laptop has no other holdings.

Downloaded the exact [Archive EXE](https://archive.org/download/DungeonKeeper2Demo/DungeonKeeper2Demo.exe)
after refreshing [metadata](https://archive.org/metadata/DungeonKeeper2Demo).
The December 2 note's additional acquisition prerequisites are superseded by
the owner's explicit private execution instructions for this task.

| Actual complete download | Computed value |
| --- | --- |
| Size | 47,272,475 bytes |
| MD5 | `1584032ce1c5423150d198ae99396d50` |
| SHA-1 | `a3a2af7d8419499780d835e661b864d477fd3ece` |
| SHA-256 | `2df9b9ed07dd630f76c64e65ad90aaf86ebeb22b1636e4644aad69129b844264` |

Size/MD5/SHA-1 match current mirror metadata and the historical candidate.
That establishes mirror identity, not authentication by EA/Bullfrog. The
outer PE has no certificate table. Its version resource identifies the
InstallShield PackageForTheWeb stub 2.04.001; that is not the game version.
No verified publisher digest or signature was found.

The unchanged self-extractor contains a 15-member MSZip cabinet at offset
130228 (47,403,284 expanded bytes), including the original NE `SETUP.EXE`,
InstallShield engine, script and cabinets. `data1.cab` lists 426 members totaling
53,994,217 bytes. Cabinet dates include October 27, 1999. Extracting this
outer distribution container is package inspection; actual installation uses
the original SETUP wizard and its real extracted child.

The original 18,671-byte Readme identifies itself as **Demo Readme v1.0** and
explicitly describes a multiplayer demo. It documents both LAN and Internet
play, TCP/IP and IPX, host creation, map selection and game settings. Its
network requirement says 2–4 players. Those statements alone do not prove
that a live Internet service is required, or that a lone host can start.
The supplied game image `DK2Demo.exe` is 2,949,632 bytes, SHA-256
`856c8f441d5599a0103971d5847f1ed1db99347a956079cb606279382c49343c`;
it has no VS_VERSION_INFO. Do not assign the alternative ModDB 1.14 label.

The readme includes EA's warranty disclaimer, copyright reservation and
restrictions on copying/reproduction. Setup's Welcome screen also warns
against unauthorized reproduction/distribution. No separate licence member
appears in the package/cabinet inventories, and the observed wizard went
from Welcome to components and program folder without a licence page.
Preserve these original texts and bytes; this task neither grants
redistribution permission nor publishes assets. Restrictions concerning
unrequested redistribution or public display did not block ordinary local use.

## Real emulator blocker and regression

On committed main, `setup` reached the original **Setup Complete** page.
Its checked View Readme option then called CreateProcess for `notepad.exe`,
which was absent from that guest VFS. Memory child transport threw a JS
exception instead of allowing the existing shell path to return
ERROR_FILE_NOT_FOUND. The child ended without a completion delta, so its
installation was discarded. The outer controller/native scope closed with
code 0 and both EOFs, but **this was not a successful installation**.

The narrow `test/run.js` fix makes the missing-image lookup return 0 in
memory mode, as it already does in disk mode. The existing enabled-spawn
shell lookup then returns error 2 to CreateProcess, which returns FALSE to
the guest. Unsupported transport faults still throw; no fake child is
created and no guest bytes change.

`test/test-cli-missing-child.js` uses authored PE fixtures: a parent starts
a real child, that child probes an absent optional executable, requires
FALSE/GetLastError=2, writes a receipt and exits normally. The parent waits
for exit 0 and receives the actual file delta. Both memory and disk modes
pass. The new `.js` test is discovered in the e2e tier. A locked full build
also passes using committed source plus only this task's change.

The source-view preload is the existing workflow retained with the run. It
reads Git source at the recorded commit except the explicitly owned CLI
change/new test; it excludes all unrelated shared WIP, including 06-FPU,
Spelunky and uncommitted Rainbow data. `control.wasm`, source read manifests,
build/test logs, control queues and native receipts pin actual execution.

## Installed original and runtime triage

Fresh `setup2` follows the unchanged wizard: Welcome, default components and
destination, default program folder, copy, Setup Complete. The physical click
unchecks Play Game while leaving View Readme checked. Finish encounters the
same absent optional Notepad, now returns ordinary file-not-found, and the
real InstallShield child calls ExitProcess(0). Its completion delta merges
438 written files and deletes three temporary files. The retained VFS and
84-entry exported registry preserve the actual installation. The parent
bootstrap is closed with control Quit, exit 0; that is distinct from the
installer child's genuine normal completion. Native receipt is exit 0 with
both streams EOF, fsynced logs and no leaks.

The installed game directory has 428 files, 54,309,028 bytes, with individual
SHA-256 hashes in `installed-inventory.json`. DK2Demo.exe matches the
unchanged cabinet executable above; Readme is retained. Duplicate saved
source cabinet members were compared byte-for-byte before physical sharing
with their unchanged extraction donors; both logical paths remain available.
No file was altered to make the installation succeed.

The code fix is published as `6ad4330a7`; strict pull/push main succeeded.
Both authored transport modes, e2e tier discovery, existing memory-child
unit tests and the required locked full build passed. Canonical WAT was
unchanged: retained module SHA-256
`83122f21321bec7ae46fccbb69bb08eb2be0a47228383092cad6d9698b70cd04`.

The first two game controller scopes failed because of my malformed control
request and unavailable eval variable respectively. They closed with native
exit 1, child SIGTERM-handled exit 0, both EOFs and no leaks. They are terminal;
no stale endpoint was reused and these are not guest compatibility failures.

Exploratory game3 (default service clock) and game4 (threaded serial, batch
clock) reach the rendered main menu: Multiplayer Game, Options, Quit. There
is no Single Player entry. Game3 opens Options once, but subsequent ordinary
Esc and pointer movement do not visibly progress. Game4's relative motion
and DirectInput button actions likewise do not change the menu capture.
Both close successfully through control Quit, not the game's normal Quit.
Their source preload allowed the now-released live test/run.js, which also
had the concurrent Civ3 private-IPC restore-line edit. That path is unused
by these direct game launches, but these exploratory scopes are not claimed
as an all-canonical acceptance. Final game8 pins recorded host source reads to published
`6ad4330a7`, excluding that peer edit.

Game5 is a terminal CLI preflight failure: frozen mode is incompatible with
real ticks; no guest image executed. The corrected real-time configuration removes frozen mode and manual steps.
Game6 is also terminal: the disk guard stopped it before driver/PE execution
at 1,545,707,520 bytes free. After actual headroom recovered, game7 reached
the canonical menu but hit the CLI's 100,000-batch cap after 31 seconds. Its
outer controller reports EOF-before-Quit UNKNOWN despite child exit 0. No
compatibility or normal-closure claim comes from either scope. Game8 uses a
higher batch ceiling under the same finite 550-second guest, 560-second
controller and 650-second native watchdogs. No resource guard was weakened.

### Canonical fresh game8: blocked at menu input

All 144 recorded host source reads are Git `6ad4330a797f962a50bfdc63b00c972f39a86884`.
The full saved installation and registry are mounted at their original guest
paths. The CLI uses 512 MiB, `--threads --real-ticks --present-cap=60`; there
is no registered intro skip, guest patch, alternate executable, DLL replacement
or external peer/session. RAM admission was over 2.5 GB; it held only slot 1.
The exact vector, queue, API trace, host source manifest and screenshots are
retained under `game8-*`.

The original main menu renders and continues presenting: 9,346 vsync'd flips
over the scope, not a performance result. Its menu still highlights Options
after ordinary absolute and relative motion, held DirectInput button edges,
physical mouse-down/up, arrow/Enter and Alt-F4 keyboard input. Host pointer
state moves to (320,175), then (320,190); the displayed keeper hand and menu
do not follow. The scope reaches about 173 seconds of actual guest clock.

The main-instance API trace has three early GetDeviceState probes returning
DIERR_NOTACQUIRED, then valid-window SetCooperativeLevel calls succeed and
keyboard/mouse Acquire return DI_OK; repeated Acquire returns DI_NOEFFECT.
Those startup probes do not establish the root cause. A worker
GetDeviceData call is also logged, but its return/polling sequence is not
covered by the main-instance trace. The main instance's device-read counter
remains three. Do not extrapolate that counter to all Worker instances.
The next concrete compatibility investigation is the guest's buffered input
path/ownership and message delivery, using ordinary API and scheduler tracing;
no guest disassembly is required or authorized by this task.

**Blocked first triage:** no responsive Multiplayer Game selection, Choose
Service, host lobby, local map, keeper movement/action or in-game Quit has been
earned. The Readme establishes a multiplayer edition with 2–4-player network
requirements. Because Choose Service was not reached, a lone local host's
ability to start and any actual live-service requirement remain UNKNOWN.
This is not a service-only or external-peer blocker claim.

Game8 closes through acknowledged control Quit: child/native exit 0, both
streams EOF, gzip fsync and no leaks. That is harness closure, not original
ExitProcess(0) or normal menu Quit. All 208 tracked process/receiver PIDs from
13 supervised task scopes are independently absent in `closure.json`. Slot 1
is released, and no further guest process is running.

### Performance and recovery disposition

The maintained suite entry is
`scratch/perf-suite/dk2-intake-8120/dungeon_keeper2_demo/recipe.json`, kind
`game-preparation`. It validates as preparation only: **UNREADY**, no earned
gameplay WASNAP/WARP, restore verification, CPU timings or READY claim.
Recover from the original full package and actual wizard through the
[recovery recipe](../perf/recipes/dungeon_keeper2_demo/intake-8120/README.md);
retained installed bytes and source identities are pinned above.
No Boat/benchmark box was created: box ID, state, expiry, creation/deletion
times and stop receipt are all null. Evidence remains ignored; only owned
source/test/document paths are committed. Original bytes and terms remain
private and unchanged.
