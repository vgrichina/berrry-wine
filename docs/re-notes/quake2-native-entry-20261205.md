# Quake II authenticated native dependency transfer

## Fresh original gameplay attempt after 1938354cc (175716)

Evidence: `scratch/runs/quake2-fixed-original-gameplay-20261205T175716/`.
The single fresh `launchWithSlots` attempt ended at **SLOT_ADMISSION_TIMEOUT**,
after its 30-second admission window. Its separate stage pipe records
`launcher-spawned`, `slot-wait` with weight two, then `slot-refused`. There is
no `slot-acquired` or `command-closed` event. Exit 75 belongs to admission;
no game command executed and no startup error is inferred. No retry follows.

The fresh in-memory recovery authenticated 249 original source records and
the two published loaders from the explicit1606 recipe and original Git plus
patches. The 67 selected original input pins and original module/snapshot
pins matched both before and after the attempt. The caller context is
`new:fixed-original-gameplay-20261205T175716`, with explicit null region
override. The prepared adapter retains maintained exact EXE_PATH,
`snap.loading === true` and actual wasmBytes handoff checks. Those checks
were not reached by this attempt. Original0532 remains UNKNOWN_REFUSED.

A fresh private socket listener was prepared for authenticated transfer and
persistent controller input, with a two-way handshake required before payload
release or guest allocation. Admission ended before the command could connect;
the handshake and transfer are **unverified**, not successful. No guest stdin
was detached to /dev/null and no /proc-fd command write occurred. There was no
guest allocation, restore, ACK, capture, personal scene review, ordinary input
or visible consequence. The full onward adapter remains unqualified. No
maintained compatibility bug was demonstrated and no code was changed.

The native supervisor had a 600-second runtime deadline, finite cleanup and
independent observer deadline, and the current 1,560,000,000-byte /home floor.
Its launcher closed with both EOFs; independent kill(0) ESRCH and /proc checks
prove all twelve supervisor-recorded PIDs absent. The listener closed and its
socket was removed; no weighted slots were acquired. Original modules/saves,
qualified/OPEN/UNKNOWN evidence, peer WIP and every part of rejected054201
remain untouched. T-797f7d86 records this admission endpoint only, with CPU
unmeasured and gameplay false. No boxes were created; id/state/expiry/stop
receipt are null. Documentation-only publication and final evidence are in
this run's result.json.

## Original native dependency transfer

Evidence: `scratch/runs/quake2-native-map-transfer-20261205T1558/`.
This is Windows 98 emulator compatibility engineering. The native-entry paths
named in the task were absent at admission; this task creates them.

`tools/quake2-native-entry.cjs` transfers the provenance-authenticated original
source Map into a fresh native-supervised child over a one-shot private fd 3.
The parent pins the envelope digest in the literal child command. The child
checks the digest, reconstructs private Maps, verifies every source/helper pin,
and authenticates the original lock and pngjs archive before reporting READY.
A separate one-shot stdin release permits the original consumer to execute.
The source Maps remain active through admission and READY; pin Maps are copied
at admission so later caller changes cannot bless drift. Missing or changed
bytes refuse before release. No checkout, global source cache, node_modules,
live source, URL import or endpoint supplies source to the child.

The original0532 source recipe is Git
`ab55c712f16488bd5c85878008ab862be8680e86` plus the authenticated runtime dirty
and four lib patches. Thirty-three original files are recovered in memory,
including the original native supervisor, native-proc and child-observation
helpers. The original supervisor's spawn seam installs transfer and lifecycle
observers. Its process-group supervision remains active with finite runtime,
cleanup and independent observer deadlines. The engine is pinned by SHA-256
and Node version. This is a dependency-entry seam with three finite operations,
not an implementation of a full game launch.

Published `a7714a109` computed-import and `6a8128f55` package implementations
are used unchanged from their Git bytes. The child independently checks the
retained manifest digest, all eight computed boundaries, original package-lock
identity, archive SHA-256 and original npm SRI. The original inherited
`WINE_REGION_MAP` remains **UNKNOWN** and loading its region map still refuses.
Neither the child's environment nor an authored absence closes that ambiguity.
Seven original inactive boundaries retain their explicit refusal contracts.

Twelve maintained unit tests and the fourteen existing computed-import checks
pass. Twelve fresh original-source cases include nine actual native children:
original raster PNG encoder/decoder with two authored input pixels, original
media `mod` with an explicitly authored alternate active manifest, original
UNKNOWN region refusal, original inactive media refusal, corrupt transfer,
source drift after READY, source deletion during actual-child setup, running
cancellation and setup failure. Pre-spawn missing/drift and pre-abort checks
also pass. Raster pixels and alternate route selection are test fixtures,
never gameplay or historical environment evidence.

Every final native child has actual close, stdout EOF, stderr EOF, independent
`kill(pid, 0)` ESRCH and `/proc/PID` absence. READY is after authentication;
cancelled, missing, drifted and setup-failed scopes never release the consumer.
The initial development run passed eight child cases; final validation adds
actual-child missing-source setup coverage and immutable admission pins.
All tests use fresh process scopes and no closed helper is executed.

The locked full build passes. Original full-runner dependency/game closure,
optional native packages and gameplay remain unqualified. Perf-suite
T-797f7d86 links only to original0532 Git-plus-patch recovery preparation; CPU
timing and gameplay progress are null/false. Qualified inputs, all OPEN and
UNKNOWN records, SQLite, peer WIP and every part of rejected Quake054201
finalization remain untouched. No game, media/source-tree copies, slots,
workers, boxes, snapshots or WARP are created. Box id/state/expiry/stop receipt
are null. Compact Git and own-file patch recovery are retained in the run.

## NEW explicit launch context (2026-12-05)

Evidence: `scratch/runs/quake2-explicit-launch-context-20261205T1606/`.
The separately identified route `new:explicit-20261205T1606` uses the production
`createTransfer({...input, launchContext, launchContextPin}).run({operation:
'entry', ...})` API. It does **not** fill in Original0532's missing inherited
`WINE_REGION_MAP`. That historical import remains UNKNOWN and refuses, including
in a fresh real native child. The prior published transfer is `5013c4283`.

The caller supplies a `new-caller-supplied-quake2-v1` context, a `new:` id,
explicit `regionOverride: null` (or an absolute retained override inside
`/quake2-original/`), original manifest digest, source graph digest, exact Node
version, pinned retained module and snapshot (absolute file, length, SHA-256),
registered app manifest digest, and exact cooperative software-route arguments.
The envelope pins the context independently of the original import manifest.
Only the region selector policy is derived for this NEW route; the seven other
original computed import policies are copied unchanged. Caller mutation of
context or source/pin Maps cannot bless drift after admission or READY.

Both parent and child hash the actual retained module and snapshot in bounded
chunks. The unique `wine-region-layout` section must match the authenticated
original mirror selected by the original selector under the explicit context.
The mirror's compiler stamp is authoritative: its JS declaration list has a
different span coverage and is not an input for recomputing that stamp.
Snapshot META framing/digest, full-file pin, module identity, app and Node
identity are checked without decoding guest memory. This is a pinned metadata
inspection, not full snapshot format/restore qualification.

The actual recovered `test/run.js` executes in the original-supervised native
child, using 249 retained original source records. Git plus the original dirty
patch/four library patches recover the original census and startup graph in
memory; the two maintained loaders remain pinned to their published Git bytes.
The original pngjs lock SRI authenticates a specifically named retained archive;
there is no network/package-cache/live-source fallback. The real original CLI
selects `quake2_demo`, loads the original registry and generated sizes, builds
its original snapshot session, reads the pinned module, and computes the
original snapshot fingerprint. Its registered manifest contains 66 file rows.
The context manifest and retained snapshot fingerprint must match those actual
original consumers. A single AST-identified return fence immediately before the
original `exeBytes` declaration ends main before executable read, PE setup,
VFS mutation, Wasm construction or snapshot restore. The module has an additional
hash check on the bytes actually returned to original main. No guest code runs.

The child loader preserves original function bodies except for that explicit
return fence, standard hashbang removal, and the published computed-import
binding. Source and package integrity checks cover cache hits and swallowed
optional-import errors. A restricted process/filesystem facade supplies the
new context, private source reads and the sole pinned module read; construction,
compilation, worker/process launches and unsupported reads refuse. These
facades define the finite dependency test seam, not a general Node sandbox.

Focused tests cover context authentication, historical relabeling, explicit
selection, original graph binding and artifact pin constraints. Fresh authentic
cases cover the original CLI consumer, preserved UNKNOWN refusal, context
manifest mismatch, module/snapshot corrupt pins, missing artifacts/source,
source/context drift, region metadata mismatch, argument mismatch, setup error,
pipe corruption, pre-abort and READY cancellation. All native targets must have
actual close, both EOFs, independent kill(0) ESRCH and /proc absence. Failed
and development scopes remain separate and are never reused.

No game boot, slots, snapshots, WARP, media/source-tree copies, large captures,
workers or boxes are created. Box id/state/expiry/stop receipt are null.
Perf-suite **T-797f7d86** links only to Original0532 Git-plus-patch recovery and
this finite dependency preparation: no new perf entry, gameplay or CPU claim.
All qualified inputs, OPEN/UNKNOWN/refused records, SQLite, peer WIP, closed
helpers/channels and **every part of rejected Quake054201 finalization** remain
untouched. Git plus the compact own-path patch is the source recovery archive.

**Task outcome: INCOMPLETE_STORAGE_REFUSAL.** The final fresh validation refused
its payload allocation with TASK_STORAGE_CAP before any final native target
spawned. First refusal ends scope by owner instruction: no retry, full build,
commit or publication. Eighteen maintained unit tests plus fourteen computed
checks passed. The preceding development suite passed seventeen cases with nine
actual native targets, including the authentic original CLI fence. That suite
predates the final module-read hash hardening and additional region-mismatch
case; it does not qualify the final tree. Earlier development import/hashbang/
transfer-map failures remain distinct closed scopes; a preparation output-limit
and a discarded mirror-list fingerprint calculation are retained as failures.
The latter never represented an actual retained module/map mismatch. WIP and
compact recovery patches remain in the shared tree for future authorized work.

## Finishing the preserved NEW route (2026-12-05, 1616)

Evidence: `scratch/runs/quake2-launch-context-finish-20261205T1616/`.
This separately authorized task finishes the preserved code above. Its NEW
caller id is `new:explicit-20261205T1616`. The 1606 storage-ended result stays
incomplete; no earlier failed or closed process/channel is reused.

Fresh recovery uses the retained authenticated recipe as data, streams each
Git object into memory and checks its length and digest after applying the
original patches. It recovers 249 original records and the two unchanged
published loaders without another source tree or transfer archive. The same
retained module, snapshot, pngjs archive and original import manifest are
checked independently again. `validation.json.gz` records the context, recipe
link and final observations; no module or snapshot is copied or changed.

The final suite passes **19 cases with nine actual native child scopes**. The
actual original CLI loads 64 modules, selects the original 66-row registered
manifest, reads the pinned module through the final read-hash check and matches
the retained snapshot execution fingerprint at the finite fence. Negative
cases cover actual manifest mismatch, the authentic historical UNKNOWN region
refusal, READY cancellation, setup error, corrupt envelope, missing registry
and snapshot-source drift at READY, context mutation, pre-spawn missing/drifted
sources, missing/corrupt module and snapshot, argument and source-graph mismatch,
an actual retained non-map region override, and pre-abort.

All nine final targets have actual close, both stdout/stderr EOFs, independent
kill(0) ESRCH and `/proc/PID` absence; the writer rechecks absence separately.
An initial fresh child also closed cleanly, followed by a harness-only failed
expectation that `run-wiring.js` would already have imported at this fence.
That import occurs later. The corrected final suite uses new process scopes
and unique run directories; this failure is retained in `failure.json.gz`.
Eighteen maintained unit tests and fourteen computed-import checks pass, as
does `flock /tmp/wine-build.lock bash tools/build.sh`.

This qualifies only the NEW explicit module/region/import-map launch context
and original manifest/snapshot dependencies through the no-game fence. PE
loading, VFS setup, Wasm construction, snapshot restore, later dependencies
and gameplay remain OPEN. Original0532 inherited `WINE_REGION_MAP` remains
UNKNOWN/refused. Every part of rejected Quake054201 finalization, all qualified
inputs, original modules/saves, OPEN/UNKNOWN scopes, SQLite and peer WIP remain
untouched. Perf-suite **T-797f7d86** links to the original0532 recovery recipe
only; no gameplay, CPU result or new perf entry is asserted. No games, slots,
boxes, media staging, snapshots or WARP are created; box id/state/expiry/stop
receipt are null. Compact own-path Git recovery and compressed test evidence
are retained; publication details are in this task's final `result.json`.

## Startup handoff repair (2026-12-05, 1642)

Evidence: `scratch/runs/quake2-startup-handoff-fix-20261205T1642/`.
The preserved 1616 own-file length/hash pins matched before editing. The finite
fence now validates `EXE_PATH` against the authenticated registry executable,
requires both `snap.active === true` and `snap.loading === true`, and receives
the actual `wasmBytes` local from original main. It checks that buffer's type,
length and SHA-256 against the retained module pin. Successful reports include
the executable path, snapshot loading state and actual module length/digest.
The fence still precedes the original executable read and guest construction.

Twenty-three focused tests pass, including four fresh finite native helper
processes testing a valid handoff and independent executable, snapshot-loading
and module-byte failures. Each has actual close, both EOFs, independent
kill(0) ESRCH and `/proc/PID` absence. These are isolated handoff helper tests,
not fresh authentic original CLI executions. The locked full build passes.
Fresh authentic original-consumer validation and publication remain pending;
the task's final `result.json` records its storage admission and final outcome.
The prior 64-import, 66-row, snapshot-fingerprint observations remain preserved
1616 evidence, not new observations from these helper tests. The unchanged
fourteen computed-import checks are not rerun.

Original0532 inherited `WINE_REGION_MAP` stays UNKNOWN/refused. All qualified,
OPEN/UNKNOWN/rejected scopes, original modules/saves, peer WIP and every part
of rejected054201 finalization remain untouched. Perf-suite T-797f7d86 remains
linked only to the original0532 recovery recipe; CPU and gameplay are null.
No guest allocation, game/emulator slots, boxes, source-tree copies or media
staging are used. Box id/state/expiry/stop receipt are null.

## Authentic startup handoff completion (2026-12-05)

Evidence: `scratch/runs/quake2-authentic-handoff-implementation-20261205T1642/`.
This task adopts the preserved handoff implementation and its five additional
focused tests. All three own-file length/hash pins match the prior recovery
record. No further implementation change was needed after authentic validation.
The new caller route is `new:authentic-handoff-20261205T1642`; original0532's
inherited region-map environment remains UNKNOWN/refused.

The fresh authenticated original startup passes with 64 imports, the same
66-row manifest and the exact preserved 1616 snapshot fingerprint. Its actual
`EXE_PATH` matches the recovered registry's installer-extracted executable;
`snap.loading` is true, and main hands the fence the pinned 2,636,446-byte module
with SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The fence still ends execution before the executable read or guest allocation.
The original-supervised child has actual close, both EOFs and independently
checked kill(0) ESRCH and `/proc/PID` absence.

An initial fresh scope reached that fence and closed successfully, then failed
a harness assertion using a guessed executable path. Its failure and receipt
remain retained. The corrected harness derives the path from the authenticated
original registry and uses a separate fresh child and channels. Twenty-three
focused tests, including four fresh native handoff helpers, pass again. The
locked full build passes. Unchanged computed-import checks are not rerun.

The earlier storage-refused scopes remain incomplete. This separately
authorized 25 MB scope admits the original 12,246,194-byte transfer allocation
through the unchanged task storage guard. No source tree or media is staged.
Every part of rejected054201 finalization, original modules/saves, peer WIP and
qualified/OPEN/UNKNOWN scopes remains untouched. Perf-suite T-797f7d86 links
only to original0532 recovery; CPU and gameplay remain null. No guest, game
slot or box is allocated; box id/state/expiry/stop receipt remain null.

## Preserved handoff publication and bounded onward scope (1706)

Evidence: `scratch/runs/quake2-original-onward-20261205T1706/`.
This task adopts the released EXE_PATH, exact `snap.loading === true`, and
actual `wasmBytes` handoff implementation without changing its semantics.
All three inherited 1642 file pins matched before adoption. Twenty-three
focused tests, including four fresh native helpers, pass; the locked full
build passes. The authentic 1642 observation remains historical: 64 imports,
66 manifest rows and the original fingerprint. The fresh authentic child
authenticated its private transfer and reached READY, then its finite
15-second deadline terminated it before a consumer result. Its stdout/stderr
both reached EOF and its PID independently passed ESRCH and /proc absence.
That scope remains failed and closed; no success or stale-channel reuse is
inferred from the historical result.

A separate fresh onward launcher reconstructed 249 original sources and two
published loaders in memory from the original recipe, authenticated the
retained package, module, snapshot and 67 selected input pins, and prepared
the maintained handoff checks at the original executable-loading boundary.
The recipe's original `src/api_table.json` was separately read from Git for
the later runtime dependency. No source tree or media was copied. This
experimental onward adapter was not reached by a game and is unqualified.
The sole native-supervised launch had a 600-second runtime deadline and
610-second cleanup deadline, with an independent 620-second child watchdog
installed at spawn. Its nonblocking weighted slot command for slots 1 and 2
exited 1 without guest stdout or stderr. Slot admission failure is the likely
cause; the exact execution phase was not independently recorded. No guest
startup was observed. There was no observed guest boot, snapshot
restore, control command, capture, personal scene review or visible onward
consequence. No second launch follows this closed attempt. The actual native
target closed with both EOFs, ESRCH and /proc absence; supervision reported
no tracked leaks. Any task-owned lock descriptor closed with that target.

Perf-suite **T-797f7d86** links to original0532's recovery recipe:
`scratch/runs/quake2-progress-20261205T0532/{result.json,runtime-sources-before.json,runtime-dirty.patch}`,
Git base `ab55c712f16488bd5c85878008ab862be8680e86`, the four retained library
patches, and the explicit recipe DATA at
`scratch/runs/quake2-explicit-launch-context-20261205T1606/validation.json`.
This is recovery linkage only. CPU remains **unmeasured** and the gameplay
objective remains unmet. Original0532's inherited region map stays UNKNOWN;
qualified/OPEN/UNKNOWN scopes, original modules/saves, peer WIP and every part
of rejected054201 finalization remain untouched. No boxes were created:
box id/state/expiry/stop receipt are null. Final own-path recovery, publication
and closure details are retained in this scope; `result.json` is written last.

## Startup and error completion (2026-12-05, 175023)

Evidence: `scratch/runs/quake2-startup-error-completion-20261205T175023/`.
This task adopts the released 1726 startup/error WIP and validates its latest
timer changes in fresh fixture scopes. The historical 1726 development28 pass
and storage refusal remain DATA; neither qualifies that final tree.

`launchWithSlots` makes a finite weighted admission attempt across any free
combination of three locks. Each unsuccessful attempt releases partial locks.
A private stage pipe distinguishes slot refusal from an admitted command with
empty output and exit1, or exit75. An admitted command is never retried. The
admission deadline is checked between attempts; the native runtime and cleanup
deadlines independently bound the entire process group.

Two additional regression checks demonstrated and fixed failures: waiting
`flock` wrappers masked SIGTERM as exit143, so every wrapper now uses `-F` to
exec through to the admitted command; and a hung transfer threw the generic
consumer error despite recording its deadline, so the thrown error now retains
`NATIVE_RUNTIME_DEADLINE`. Both native paths use the current `/home` disk floor
of 1,560,000,000 bytes instead of the retired 6 GB option.

All **31 focused tests pass**. They exercise weight one and two, any free pair,
finite contention refusal, delayed release, empty success/exit1, admitted75
without retry, missing command, SIGTERM and runtime deadline. Fresh actual
private-transfer children exercise authentication, READY, parent consume write,
actual consumer start, success, consumer error, hang and READY cancellation.
Those transfer dependencies are authored fixtures with the actual native
supervisor; this is not a new authentic original CLI or game observation.
Four finite startup handoff helpers also pass. All supervised targets and
tracked PIDs have actual close, both EOFs, independent ESRCH and `/proc`
absence; all private fixture holders close and locks release. No global
emulator lock or game is used. The locked full build passes.

The original perf-suite recipe receives preparation metadata only and retains
its original fields and limitations. **T-797f7d86** still links to the original
0532 Git-plus-runtime/four-library-patch recipe described above; CPU is null,
no new performance measurement or gameplay qualification is asserted.
Original0532 remains **UNKNOWN_REFUSED**, and **every part of rejected054201**,
original modules/saves, qualified/OPEN/UNKNOWN evidence and peer WIP remain
untouched. No source/media copies, snapshots, WARP, workers or boxes are made;
box id/state/expiry/stop receipt are null. Final publication and compact
recovery details are recorded in this run's `result.json`.

## Finite admission bounds (original onward 180544)

The maintained launcher now accepts admission waits through 180 seconds and
overall supervision through 780 seconds. Larger/nonfinite values still refuse
before spawn. An immediate private-lock child tests these exact accepted bounds;
contention, partial-lock release and no admitted retry retain their focused
coverage. This extends argument validation only. The fresh game adapter has its
own 600-second guest wall deadline; CPU remains unmeasured.

The single fresh 180544 attempt acquired weighted slots 1+2. The outer
controller proved actual input through a PTY; the fresh private socket completed
a token-authenticated two-way handshake before payload release/guest allocation.
The child authenticated the payload, then exited **1** with
`ReferenceError: sha is not defined` in the reconstructed privateLoader.
The scratch adapter uses vm.runInThisContext on a function whose sha dependency
is lexical in its maintained module; that reconstruction supplies no sha binding.
This is a concrete adapter bootstrap error, not admission refusal or an emulator
compatibility defect. No admitted command was retried. No original CLI startup
handoff, guest allocation, save restore, ACK, capture, personal scene review,
onward action or visible consequence occurred. The full adapter stays unqualified.

All 249 original source records and two loaders were authenticated anew; all 67
original input pins plus original module/save match before and after the attempt.
The explicit NEW context preserves exact executable, snap.loading and actual
wasmBytes handoff semantics, which were not reached. Original0532 remains
UNKNOWN_REFUSED and rejected054201 EVERY part remains untouched. Both EOFs,
actual launcher close, independent recorded-PID absence and removed socket prove
closure; weighted lock ownership ended with those processes. T-797f7d86 records
this exact endpoint, CPU unmeasured. No boxes were created (all box fields null).
Evidence and final verification: `scratch/runs/quake2-original-onward-gameplay-20261205T180544/`.

## Lexical bootstrap repair and finite admission (181445)

Evidence: `scratch/runs/quake2-loader-bootstrap-gameplay-20261205T181445/`.
The scratch adapter now calls the published, byte-pinned maintained module's
`privateLoader` and `startupHandoff` exports through ordinary `require`.
It no longer reconstructs either function from source, so their lexical
`sha`, path and other dependencies remain intact. No maintained API or
emulator source change was necessary. The original CLI bodies and strict
source/input fingerprints remain preserved.

A fresh finite no-guest child exercises the exact new bootstrap. Its sole
conditional return fence precedes the original `exeBytes` read. It passes
with 64 imports, the original 66-row manifest, actual 2,636,446-byte pinned
module, exact executable and snapshot-loading checks, region layout and
retained execution fingerprint. Actual child exit0, both EOFs, ESRCH and
/proc absence are recorded. An earlier separate development fixture caught
a scratch adapter rejection of the original CLI's child_process import;
that closed failure remains retained. The corrected facade permits import
but refuses all process-launch calls. All 32 maintained launcher tests pass.
The unfenced game path beyond the handoff remains unqualified.

The ONE subsequent native-supervised attempt waited the full 180 seconds
for any free pair of the three global weighted locks, releasing partial
locks between attempts. It ended with **SLOT_ADMISSION_TIMEOUT**, actual
launcher exit75, before command execution. Overall supervision was bounded
to780 seconds, with a prepared600-second guest deadline. No command was
admitted or retried. The outer PTY input probe passed; the actual private
parent/controller handshake was **NOT_REACHED**. No guest allocation,
snapshot restore, ACK, new capture, personal restored-scene inspection,
onward input or visible consequence occurred. The historical retained
restored image was viewed only for planning; it is no new game observation.

All249 original sources and two published helper modules were recovered
from the authorized Git-plus-patch recipe in memory. All67 original inputs
plus original module/save match before and after the attempt. The explicit
NEW caller context preserves the exact original arguments, module/save,
manifest and source-graph identity. Both EOFs, actual close, independently
absent recorded PIDs and removed socket establish closure; no task lock
remains held. No maintained code changed, so no full build or code commit
was required. T-797f7d86's original perf recipe receives only this truthful
endpoint annotation; CPU remains **unmeasured** and gameplay remains unmet.
Original0532 stays **UNKNOWN_REFUSED**, and rejected054201 **EVERY part**,
all historical qualified/OPEN/UNKNOWN evidence and peer WIP remain untouched.
No workers, boxes, source/media copies, snapshots or WARP were created.
Box id/state/expiry/stop receipt are null. Final closure and publication are
recorded in this run's result.json, written last.
