# Frogger original demo LOCAL installer registration, bounded8896 — 2026-12-19

Evidence: `scratch/runs/frogger-original-local-registration-8896-20261219/`.
This task implements the missing production LOCAL route after published texture
repair `a325c0cb80bb540c55e0ab746dfc30e55fc07386`. Original tracing/input is
Windows 98 emulator compatibility work. No Wine reference or guest patch is used.

`frogger_original_demo_installer` is in `APPS` and `LOCAL_CANDIDATE_APPS`, with
`localOnly: true`, genuine `C:\FROGGER.EXE` identity, root cwd, required inputs
and `spawnProcesses: true`. It mounts only the unmodified original self-extractor.
It is absent from `DESKTOP_APPS`; no public assets or deployment are changed.
There is no installed-game app entry: installation remains volatile within the
existing Shell/session, not an invented persistent installation.

The complete original fixture identity, six-member inventory, original guest
names, recovery sources and ordinary launch instructions are recorded in
[`lib/frogger-original-demo-fixture.json`](../../lib/frogger-original-demo-fixture.json).
On this box the ignored canonical fixture path is a private symlink to the
retained authenticated 8696 wrapper. The parent wrapper is read-only throughout;
no download, media copy, parent helper edit or extracted-game mount is performed.
The wrapper is 3,808,256 bytes with SHA-256
`e86bd01c9b0a7424b07229835daab1ecae8a59eefeebed05232a8839f7e8cf8b`.
Six expanded members total 5,450,280 bytes. Period-media provenance and the
unknown equivalence to Apajalista's unavailable ZIP remain as recorded in
[8696](frogger-original-demo-8696-20261218.md).

Read WinZip's original instructions, Unzip to its default `C:\FrogDemo`,
acknowledge six-file success, then close WinZip normally. In the same live
Shell, use its existing `launchVfsExe` for `C:\FrogDemo\Frogdemo.exe` with cwd
`C:\FrogDemo`. Keep the original Video Setup defaults (Glide, 640×480); the
original demo button writes the real INI and launches `frogger.dat` through
the ordinary dynamic VFS/Shell child flow. No INI/registry seeds, DLL replacement,
prompt bypass, renderer override, clock/audio change or guest modification is
introduced. The earlier wrapper/launcher ExitProcess(3) observations are kept
separate from actual game exit. In-game Quit ends the round; Windows exit uses
the existing titlebar UI's WM_SYSCOMMAND/SC_CLOSE path.

The new unit-discovered `test-frogger-original-registration.js` checks Node and
browser registry evaluation, the exact installer policy, six-member metadata
closure, and LOCAL-only exposure through the actual selector initializer in
public/local and normal/debug modes. It never reads retained run data. The
private loading check compares native resolved path against HTTP/production
`WineAssembly.fetchAssetBytes`: URL, guest path, size and whole-wrapper SHA-256
agree. Nine related selector/loading/VFS/mounted-DLL/launch-lifecycle tests pass.
No generated inline-file-size change is needed because companions are empty.

The required locked full Node 24 build uses current published main
`d30e0a770c33463ff897ac25d522845ce2983581` plus only owned registry/test/review
changes. All 163 compiler inputs match published Git; the resulting module
SHA-256 is `b59372cbd7f7279131713bb20012b28349b3f7ca6f7d151f144d40cff833a693`,
identical to published 8864 gameplay. Foreign WIP remains untouched. The owned
static-data callback review follows the actual current published apps review
predecessor, per workflow guidance published in `221e3cb0b`.

One fresh registered-route original is permitted after regression/build, under
a finite 600-second admission with startup 1.95 GB disk / 2.5 GiB RAM, runtime
1.75 GB guard and 1.5 GB owner floor. All three emulator slots are required
below 2.2 GB. Explicit `/opt/google/chrome/chrome`, a fresh disk-backed profile,
normal Auto threads, original settings and balanced trusted input are retained.

The sole original admitted at 02:33:24 UTC with 2,107,650,048 free disk bytes,
5,266,700 KiB MemAvailable and all three existing locks. The production selector
exposed this registered entry exactly once; there was no injected app definition
or added selector option. Whole wrapper bytes loaded by the actual browser
match the native input. Normal WinZip extraction produced exactly the six
inventory-matching guest files. Video Setup and the game loaded their original
268,800-byte EXE and 851,968-byte DAT, with the recorded original SHA-256 values.
The real VFS contains the original-created 521-byte `frogger.ini`, SHA-256
`6935f994c793961396227016891693a2936dbd2190c34f4b18910c81eb194176`.
All six structure checksums pass independently; original renderer DLL/setup
strings, 640×480 and fullscreen values are retained. The wrapper and inspection
members on the host remain unchanged and no invented installed state is supplied.

Enter begins play. Personally reviewed captures show the starting bank/score 0,
a balanced trusted 100 ms Up press/score 5 with water/submersion, subsequent
respawn and retained score 5, then another 100 ms Up/score 10 and respawn with
score 10. A successful log ride is **not established by this run**; the separate
8864 log-ride evidence remains historical. This demonstrates registered-route
input and gameplay consequence without asserting full visual compatibility,
exact life-counter semantics, physical WebGL validation, CPU time or FPS.
Early transition geometry remains visibly imperfect.

At 02:35:27 the existing live window's titlebar-close handler queued
WM_SYSCOMMAND/SC_CLOSE; ordinary owning-worker logs then report ExitProcess(0).
All three hosts were stopped/retired, the game render worker retired, memory
released, windows absent and Shell Ready before the controller's host Stop.
No forced-retirement field was observed: it remains **unknown**, never false.
The earlier launcher ExitProcess(3) is recorded separately and is not relabeled
as game exit. The in-game menu Quit is not used as Windows exit evidence.
The controller stopped only after saving this guest-closed receipt.
Native exit 0/no leaks and Chrome exit 0/normal ACK/drained streams/no signals
are verified; the disk-backed profile is removed and all tracked PIDs are absent.
The disk guard never triggered; its sampled minimum was 2,043,580,416 bytes.
This scope is closed permanently, with no second original or stale endpoint use.

The new perf-suite entry is **UNREADY for measurement**: no eligible fixed-work
window, snapshot/WARP replay or quiet-box CPU measurement was earned. No
benchmark box exists (ID/state/expiry/stop receipt all null). No unchanged replay
was run to replace historical host SIGTERM gaps. Prior recovery inventories,
RAW donors, patches, frozen Rainbow CAB postflight and Moto cleanup scope are
preserved. Parent helpers/media and active MIDI/NSIS owner files are untouched.
