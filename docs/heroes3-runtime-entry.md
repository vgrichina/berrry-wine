# Heroes III runtime bridge

`tools/heroes3-runtime-entry.cjs` exports `create(options).run(runtime)`.
This is Windows 98 emulator rendering/input compatibility preparation. The
finite fixture tests establish process lifecycle behavior, not gameplay.

The caller supplies a new owned `root`, the current task's storage `guard(n,
closure)`, and `host: {manifest, patches}`. Each recovery input is a
`{path, sha256}` pin selected by the caller. The manifest contains the original
`head` and every `{path, tracked, bytes, sha256}` host row; patches are ordered
Git diffs. `recoverHost` reconstructs and authenticates every row in memory.
It never executes recovery scripts or substitutes current working-tree hosts.
An already authenticated `sources` Map is also accepted; every Buffer is copied
and checked. Supply extra retained pins through `inputs`, and explicitly pinned
native `.node` addons through `externals` (direct dlopen, no require cache).
That optional native route is not qualified by the selected cooperative recipe.
Relative JS and JSON imports have no
live filesystem fallback; missing dependencies fail closed.

The original1554 startup-writes/finish-preflight integration is now concrete:
the production launcher imports the repaired writer, passes the explicit guard,
and awaits `writer.done`. `finishPreflight` records all host identities and fresh
production helper hashes plus their reconstructible new-file patch before any
child starts. The original Node v20.20.2 executable, module0408, and save044349
hashes are fixed in the entry. Every additional host pin remains mandatory.

Call `run({entry, args, signal, timeoutMs, graceMs, closeMs, setup, onChild})`
once. `entry` names a recovered host in the Map, never a closed run script.
`setup(child, logs)` may attach an ordinary controller to this fresh child's
piped stdin; return synchronous cleanup. A thrown setup error, deadline,
AbortSignal, SIGINT, SIGTERM, or SIGHUP enters the same bounded cleanup path.
TERM escalates to KILL; real close, independent stdout/stderr EOF and process
identity absence are required. The entry becomes permanently closed afterward.
Callers must treat `status: failed` or a thrown preparation error as terminal.
The first actual storage refusal latches; no later allocation is retried.

Sources cross an extra pipe in memory. No source tree or transfer files are
written. Nested processes and general Workers fail closed. The selected
no-game desktop-authority probe described below transfers the private source
closure to one native Worker and stops before its socket opens. A
separately authorized future game invocation must reserve its normal weighted
emulator admission outside this entry and retain the original host closure,
including native packages/data. A successful fixture does not qualify missing
dependencies, the game route, current host equivalence, or thread support.

The task's retained recovery and final real-child observations are in
`scratch/runs/heroes3-adventure-fresh-20261205T1538/`. Perf-suite
`T-797f7d86-2926-4c12-9343-2d1e89762b43` remains preparation-only here:
no new gameplay entry or CPU result. Historical UNKNOWN and refused scopes are
unchanged. No game, media copy, emulator slot, or box is needed for these tests.

The original cooperative game entry is `test/run.js`. Its next required
dependency is PNGJS 7.0.0, loaded directly and through original
`canvas-compat -> raster-canvas`. Supply
`pngjs: {lock: {source: ORIGINAL_LOCK_BUFFER, sha256: EXPECTED_LOCK_SHA256}, archive: ORIGINAL_TGZ_BUFFER}`
to `create`. The shared maintained package authenticator verifies the exact
original lock version/URL/SHA512 integrity before decompressing. Package bytes
join the private memory transfer; bare `pngjs` resolution uses its authenticated
package main. The bridge performs no node_modules lookup, registry request or
cache fallback. Recovering those exact inputs is caller preparation.
Missing imports/host-data reads remain fatal even if original optional-import
code catches the exception. Dynamic imports and nested hosts remain refused.
Pinned file reads recheck their bytes when consumed.

`run({dependencyProbe: true, reportImports: true, ...})` executes unchanged
original CLI bytes with a no-game fence: guest WebAssembly creation and unpinned
synchronous file reads are refused. The finite original-entry fixture selects
`--app=heroes3_demo`, module0408 and the cooperative clock arguments, and
overrides the EXE with an absent no-game fixture. It resolves 87 modules
(22 PNGJS modules), including the original renderer, then consumes authenticated
module0408 and stops at the fenced fixture EXE read before compilation, guest
memory or PE initialization. Its terminal status is **failed by design**;
this proves dependency resolution. The selected route has no `--headless-gl`,
decodeImage assets, `--threads`, `--spawn-processes` or video recorder.
Native GL/Skia/ffmpeg and nested-host paths are conditional. Data and conditional
imports beyond that pre-PE boundary remain unqualified.

Fresh dependency evidence and exact recovery recipe:
`scratch/runs/heroes3-game-entry-dependencies-20261205T1552/`. It retains
missing-package/host, corrupt archive, lock/host drift, cancellation, pre-abort,
and setup-failure negatives with actual child close, both EOFs and independent
PID absence. All 266 original host pins and Node20/module0408/save044349
identities are preserved. T-797f7d86-2926-4c12-9343-2d1e89762b43 links to the
original recipe as preparation only: no gameplay or CPU claim.

The original registered manifest, input dependencies and snapshot selection
are now admitted by `create({game, data, ...})`. `game` supplies the exact
registered descriptor digest, all installed-media `{path, bytes, sha256}` pins,
and exact `dependencies` for selected `input-file`, `snapshot-load` and
`vfs-mount` arguments. Resolve the registry from recovered `apps.js` and its
generated-size module; never substitute an EXE. `resolveGame` rejects incomplete
or mismatched media sets, duplicate pins, conflicting inputs, unpinned mounts
and snapshots, guest threads and snapshot creation. `recoverGitData` admits
additional data by Git revision, size and digest. Font identities recovered
this way are Git identities, not an observed historical font capture.

The selected original044349 command has a pinned save mount and **inactive
snapshot mode**. Preflight verifies the save; the guest has not consumed it at
this fence. Input-file descriptor reads use immutable authenticated bytes and
rehash the disk input when opened. Media verification streams 64 KiB chunks;
no installed payload is staged or retained again.

With `game` and `dependencyProbe: true`, original `test/run.js:3216` requests
the original `lib/process-desktop.js:505` desktop-authority Worker. The bridge
checks its source identity, role, options and shared-ready buffer, then sends
the authenticated source closure directly to one fresh native Worker. Its
loader executes the unchanged desktop module and six original dependencies.
It refuses `net.Server.listen` before opening the desktop socket, writes a
finite Worker audit, and wakes the original constructor with that error.
The temporary socket directory is virtual in this probe. No external desktop
endpoint is inherited; arbitrary Workers and nested processes remain refused.
Parent close and process absence also establish termination of its native
threads. This does not qualify desktop handshake, guest Workers or game boot.

An explicitly supplied `runtime: {desktopDirectory: root + '/d', outputs}`
also admits one fresh desktop authority/client pair for an ordinary cooperative
entry. The authority endpoint must use that directory; the client must match
its path and token. Duplicate authorities/clients, unexpected Worker entries,
options and ready-buffer sizes fail closed. Unix socket paths exceeding 107
bytes are rejected before child creation. Each output is an absolute path
directly under `root`, with a unique lowercase PNG filename and a declared
limit of at most 2 MB; `writeFileSync` accepts one bounded Buffer per output.
The caller still owns game admission; this option does not qualify game boot.

`tools/heroes3-runtime-entry.test.cjs` accepts an optional authenticated
`desktopSources` Map. This selects original module bytes and resolves their
relative closure exclusively from that Map, without current filesystem
fallback. Use a short disk-backed temporary root for real Unix sockets.
Failures attach `error.fixtureDiagnostics` (completed results, stream logs and
terminal receipts) before the fixture removes its temporary directory; the
caller must retain those diagnostics in its run evidence.
Selected source records retain their expected digests: the fixture rejects a
changed Buffer before creating a child instead of recomputing its identity.
Successful suites also return stream logs, terminal files and independent
child observations before removing their temporary directories. Diagnostic
collection retains readable logs even when another read or absence check fails.
The runtime reports success only with real close, both stream EOFs, completed
writer EOFs and process identity absence, in addition to a clean exit.

The 2026-12-05 startup fixture completion is recorded in
`scratch/runs/heroes3-original-fixture-diagnosis-20261205T1756/` and
[`re-notes/heroes3-startup-fixtures-20261205.md`](re-notes/heroes3-startup-fixtures-20261205.md).
Its inert CLI executes the original desktop prerequisites and native Workers,
including successful handshake/close and intentional refusal/cancellation
cases. It allocates no guest memory and does not execute original `test/run.js`.
The earlier 1740 missing-stdout cause remains UNKNOWN.

Fresh final validation and publication evidence is in
`scratch/runs/heroes3-original-startup-completion-20261205T175023/`.
All 266 original host records were recovered and authenticated; the 27 finite
real-child cases passed against their selected original desktop closure.
Additional negatives prove pre-spawn source-digest refusal and retention of an
intentional synthetic fixture failure's stderr and terminal diagnostics before
cleanup. These fixtures allocate no guest memory; they establish desktop
startup lifecycle behavior only. Earlier storage-stopped attempts remain
incomplete historical evidence, and the 1740 missing-stdout cause remains UNKNOWN.

Fresh compact evidence is in
`scratch/runs/heroes3-manifest-finish-20261205T1612/`. The preserved1602 scope
remains `INCOMPLETE_STORAGE_REFUSAL`, final validation UNKNOWN and build NOT RUN;
its helpers are data only. The fresh original execution authenticates all 266
hosts and 24 installed files, executes 110 CLI modules and seven Worker
modules, then fails by design at `DEPENDENCY_PROBE_DESKTOP_LISTEN_FENCE` before
guest allocation, compilation or PE execution. Tests cover missing imports
and package, corrupt media/save/host pins, descriptor read drift, manifest and
selection drift, unpinned input/snapshot, cancellation and setup failure.
Each retained child has real close, both EOFs, completed writer and independent
process-absence checks. One helper recovery patch is shared across child
receipts; stream logs retain unique observations. An earlier fixture-driver
failure is preserved separately from the completed validation.

Node20, module0408, save044349, all historical qualified/OPEN/UNKNOWN/rejected
scopes and peer WIP are preserved. Snapshot restore, interactive guest input,
later media reads and full desktop/guest startup remain OPEN. Perf-suite
`T-797f7d86-2926-4c12-9343-2d1e89762b43` links to the original recipe only;
no gameplay or CPU result is added. No game, emulator slot or box is used.

The fresh `heroes3-fixed-original-adventure-20261205T175625` game attempt
authenticated the original closure and reached PE initialization and one
ordinary ping ACK, then crashed at batch 0 during the original DLL search.
An absent optional `Program_Files/dlls` directory was incorrectly latched as
`UNPREPARED_DIRECTORY`, despite the original search catching missing-directory
errors. No menu, loaded save, personally viewed map or gameplay consequence
was obtained. The game scope is closed and was not retried.

`game.absentDirectories` now accepts explicit absolute normalized paths whose
absence is checked before spawn and again in the child. These negative
metadata records make `readdirSync` throw ordinary `ENOENT` without poisoning
the runtime. Duplicate, relative, conflicting and present paths are refused;
undeclared directories remain fatal, and enumeration still exposes only
authenticated entries. Callers must explicitly supply these records; this
does not authorize live directory or DLL discovery. Thirty inert real-child
fixtures pass, including search continuation, undeclared-directory refusal
and pre-spawn-to-child absence drift. This repairs the demonstrated bridge
defect without qualifying another game run or later DLL dependencies.

Existing DLL search directories can now be supplied as `game.directories`:
`[{path: ABSOLUTE_PATH, entries: [{name: BASENAME, type: 'file'|'directory'}]}]`.
The declaration must exactly match the actual directory, including non-DLL
names. Both parent and child verify it before original host execution; symlinks,
invalid names, duplicate directories and metadata drift fail closed. These are
fresh metadata observations, not reconstructed historical pins. Enumeration
returns the declared names. File content is separately authorized with
`game.dllFiles: [{path, bytes, sha256}]`; each file must belong to a declared
entry and is verified before spawn, in the child, and when opened. Merely
listing a name never grants a file read. Undeclared directory enumeration
remains fatal. Prepare all five original DLL search directories together:
EXE directory, EXE/dlls, sibling Shared_DLLs, sibling shared_dlls and
`test/binaries/dlls`. Existing paths must never be declared absent.

Ordinary game reads now refuse unpinned files instead of falling through to
live disk. The sole metadata exception is the current process's exact
`/proc/<pid>/stat`, required by the original ChildObservation's kernel start
identity check; foreign process paths remain refused. The first fresh game
attempt with the stricter guard exposed this requirement before its first ACK.
The narrow exception subsequently passed inert native-child tests; the game
was not retried. See `re-notes/heroes3-dll-directory-startup-20261205.md`.

`create` also accepts `context: Map<absolutePath, {source: Buffer, sha256}>`.
These are explicitly fresh immutable context observations, counted separately
from recovered historical hosts and Git data. They cannot overwrite a host.
The original ChildObservation's kernel boot ID is supplied this way; it has
no live-file fallback. `/proc/self/stat` is canonicalized to the current
process's exact numeric stat path, supporting the original shared-heap birth
check without admitting foreign process metadata. `statSync` and `lstatSync`
serve only declared authenticated file/directory metadata; unknown paths fail.

`run({preGuestProbe: true})` requires an ordinary private runtime desktop pair.
It executes the original startup through that pair and refuses every
WebAssembly constructor/compiler before allocation. Unlike `dependencyProbe`,
it allows the desktop's private socket handshake. The refusal remains a failed
child receipt, with `guestAttempts` naming the exact boundary; callers must
verify that boundary and both stream EOFs rather than interpreting every
failed probe as success.

Ordinary runtime also supports the original authenticated
`lib/named-event-authority.js` in fresh native Workers. One authority uses
`root/e/socket`; clients must match its endpoint/token and exact role/options.
Its ready buffer must be 16392 bytes. Inherited named-event endpoints are
cleared. Private temporary-directory creation/removal covers only `root/d`
and `root/e`, and cleanup removes only their exact socket and directory.
Unexpected Worker entries and nested processes remain refused.

The fresh prepared-original attempt and subsequent repair are recorded in
`re-notes/heroes3-prepared-original-adventure-20261205.md`. Startup reached
PE initialization and one ping ACK, then the original OpenEvent path exposed
the previously unsupported named-event authority. That game scope is closed;
the authority repair has inert original-source coverage, without a game retry.
