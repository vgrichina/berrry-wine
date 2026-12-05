# RA95 authenticated runtime entry

`tools/ra95-runtime-entry.cjs` provides `create(recipe).run(runtime)` for a
bounded serial runtime using authenticated source bytes. This is Windows 98
emulator compatibility work and ordinary emulated input. Historical controllers
are evidence, never runtime entrypoints in this loader.

The recipe pins the Node executable/version, provenance, inputs, patches,
helpers and runtime sources. Each source identifies a Git head (or `null` for
a new file), repository-relative filename, ordered patch paths and SHA-256.
Optional `bytes` also checks length. Helpers accept the same recovery description
or a directly pinned file. Unified patch recovery preserves CRLF, terminal blank
lines and Git's missing-final-newline marker. Every referenced patch must be
explicitly pinned; a patch need not modify every file in the closure.

Preparation authenticates everything before importing native modules. Helpers
stay in memory and receive syntax checks without execution. Runtime sources
stay in a private Map through the production admission loop. The private
CommonJS loader compiles selected imports from those bytes with its own module
cache, without falling back to working-tree relative imports or Node's global
require cache. Compilation strips a BOM/shebang as Node does, without changing
the retained authenticated bytes. Unselected browser ES modules are authenticated
but do not undergo CommonJS compilation.

Admission uses the authenticated runner's `weightFor` and `trySlots`, with finite
queue/runtime limits and cancellation. After waiting, input rechecks and retained
memory checks are read-only: drift refuses the entry; nothing repairs it. A
second admission or run is terminal. Allocation release and memory cleanup occur
on success and failure.

The runtime child receives one gzip-compressed JSON transfer of exact source
bytes, hashes, entry, arguments and Node version on fd 3. The parent pins the
compressed SHA-256 in the child command. The child checks that digest before
bounded decompression (64 MB decoded limit) or interpreting any records. The transfer is disk-backed, opened exclusively
with mode 0600. It remains visible in the fresh allocation root until cleanup so
the measured-allocation guard counts its blocks, including during supervision.
Positioned writes leave its read offset
at zero. The same loader authenticates and consumes the transferred records in
the child. The parent closes the descriptor and unlinks the transfer in `finally`
after supervision (also on setup failure). Slot descriptors
follow fd 3. Relative/absolute imports absent from the prepared Map refuse.

Callers supply `guard(phase, allocationBytes = 0)`. It must throw on resource
refusal; `before-transfer` supplies the exact compressed transfer length before disk
allocation. In run `ra95-authenticated-loader-20261205T1808`, the adapter calls
`batch-storage-guard-20261205T1520.cjs.forTask('ra95-authenticated-loader')`
with that byte count, consuming measured physical allocations only in the fresh
reserved roots. Its boundary/integration checks preceded runtime. The historical
helper guard retains its original identity and is never executed or substituted;
the adapter is a fresh candidate. Evidence writers check the same guard before
allocating. A real storage refusal ends the affected scope without retry.

Validation is deliberately separated:

- `node tools/ra95-runtime-entry.test.cjs` uses authored fixtures. It covers
  recovery, live/cache isolation, read-only drift refusal, missing pins/imports,
  single use, finite queue timeout, resource refusal, shebang compilation,
  unselected ESM, recovered helpers and running cancellation. Its finite child
  observer registers close/error/EOF handling and a watchdog before fallible
  setup. Setup failure also awaits actual close, both EOF and independent ESRCH.
- The fresh run's `authentic-check.cjs` follows the authenticated RA1258 parser
  and RA1438 recover-actual-v2 recipe, recovering 15 helpers and 236 guest plus
  4 native pins (239 unique sources) into memory. All 31 original inputs are
  authenticated. Its separately authored probe actually calls recovered
  `batch-clock.js`, `guest-clock.js`, `native-supervise.cjs` (`exitStatus`),
  `native-proc.cjs` (`monotonic`) and `emu-slot-runner.cjs` (`weightFor`). It
  verifies transferred authentic record hashes after delayed production
  admission, and exercises source drift, a missing native dependency, a missing
  selected guest import, and cancellation after authentic imports. Every runtime
  child has actual close, both EOF and independent PID absence observations.

The first fresh preparation attempt exposed the blanket CommonJS syntax-check
bug on browser `agent-connect.js`; its error and process closure are retained.
It reached no selected runtime child. Historical RA1438 authored tests and
RA1622/1646/1714 storage refusals do not count as fresh authentic qualification.

The production native adapter now observes the authenticated supervisor's actual
spawn through a private `child_process` facade in its CommonJS loader. It never
changes the recovered supervisor bytes or the process-wide builtin. Native
supervision, process tracking, signal delivery and receipt publication execute
the recovered implementation. The adapter drains stdout/stderr with a combined
64 KiB limit and waits for actual close, both EOFs and independent PID absence
(`kill(pid, 0)` plus `/proc` on Linux). These observations are returned separately
from the native receipt; `leaked:false` alone is not pipe-closure evidence.
Observers and a cleanup watchdog precede the fallible `native-child` guard.
Setup/output failures await closure before throwing, carrying the observation
and receipt. Incomplete closure remains a failure at the cleanup deadline.
`before-native` reserves 262144 bytes for the bounded serial scope's directory
and receipt before native supervision starts. Acquisition is still injected in
offline checks so no emulator locks are taken.

Run `ra95-supervision-integration-20261205T1538` reconstructs fresh evidence from
the prior candidate recipe as data, executing no closed helpers. Five finite
real-child cases use all 239 authentic source pins, 15 helpers and 31 inputs:
success, exit 7, cancellation, setup failure and deadline. Each authentic
transfer is hash-checked and the child calls recovered guest clocks and native
exports. A poisoned ordinary native require cache cannot supply those bytes.
The tracked test suite additionally covers bounded output failure through the
real native adapter and has no retained-run dependency. Initial development
failures are retained separately; their missing closure observations remain
unknown and do not qualify the final adapter.

The next concrete package seam is now supported: the original recovered
`test/run.js` imports `pngjs`, as does its `canvas-compat -> raster-canvas`
renderer path. Supply `recipe.pngjs = {lock, archive}`. The lock uses the same
Git-plus-patch recovery description as sources; the archive uses a directly
pinned file, SHA-256 and optional byte count. The lock must select pngjs 7.0.0
from its npm registry URL with SHA-512 SRI. Authentication precedes bounded
in-memory gzip/tar extraction (2 MB archive, 8 MB tar); paths, entry types,
checksums, duplicate members, metadata and the main member are checked. No
package source is materialized in a directory or recovered from node_modules.
The child receives the original lock bytes and archive, checks the lock digest
and SRI again, and independently reconstructs its private package records.
Relative package imports use only those records. Unprepared bare packages,
including package subpaths, now refuse; builtins retain Node behavior.

`runtime.packageProbe: true` is an optional finite import diagnostic. It starts
the requested authenticated entry, and at its first successful pngjs import
performs a two-pixel PNG encode/decode, prints the parent/entry and package
member hashes, then exits immediately before returning to that importer. It
requires the authenticated package and refuses a missing transferred package.
This diagnoses the selected import path; it does not qualify subsequent code
or make arbitrary entrypoints safe to execute. The original game entry was
checked with `--no-build` and reached its direct pngjs import before any game
initialization. The diagnostic does not read or write a PNG file.

Run `ra95-package-closure-20261205T1548` starts from publication `62af466bf`
and reads prior 1538 recipes/results as data only. It preserves all 239 original
source pins, 15 nonexecuted helpers and 31 original inputs. The first actual
original-entry attempts exposed missing imports in that closure. Six additional
original files are pinned from the same historical Git head
`d342f6b1583f104bf229c2bfdb3f1be9832ff357`: `test/main-timing-waits.js`,
`test/input-consumption-trace.js`, `test/runner-experiments.js` and
`tools/wasm-replay/{wasm-sigs,gexport,log-format}.js`. The authenticated original
lock selects the retained 160939-byte npm archive; 27 package files transfer
without consulting an installed/global copy. The fresh original-entry diagnostic
and actual original raster rendering path are checked separately, including
finite cancellation/deadline and missing/corrupt/source-drift negatives.
The transfer-corruption extension hit the first actual storage refusal before
its child launched; remaining transfer cases were not completed.
All five completed final runtime cases have actual close, both EOFs and independent PID
absence. Preparation errors and earlier failed scopes are retained separately;
one early original-entry attempt lacks retained pipe observations and remains
UNKNOWN, never final qualification. No closed historical helper executes.

Remaining game execution dependencies: the entry after this early package
import, remaining dynamic/optional source imports, source-reading filesystem
paths, exact module and game-media use, and real global slot acquisition still
need qualification. Unprepared packages (for example optional skia-canvas or
native GL paths), ESM, Worker/fork and nested Node launches remain unsupported;
any required new process boundary needs authenticated source transfer. This
serial loader is not a trusted-code sandbox. The original runner is not claimed
to have booted a game. Qualified capsules, ALL OPEN exact inputs, historical
UNKNOWN records and rejected scopes are untouched.

The original package-closure scope ended with its first actual storage refusal,
not an automatic-review rejection. Its separately started validation process
was terminated; no full build or publication from that scope qualifies this
change. Its earlier authored results and the UNKNOWN pipe evidence remain
unchanged.

Fresh scope `ra95-package-finish-20261205T1600` reconstructs a new diagnostic
entry and channels from the retained recipe as data. It retains the original
archive in place and writes only one compressed transfer per child, removing
it on every completion or failure. The focused suite passes 41 checks; all 15 fresh original-source cases pass,
including 11 native children and 12 released admissions. The locked full build
also passes. Missing package/lock, altered archive/source
and truncated transfer tests fail at the parent-pinned digest before imports.
Missing/corrupt archive, source drift and postqueue archive drift refuse before
a runtime child. Original `test/run.js` reaches its own pngjs import; original
`canvas-compat -> raster-canvas` renders two pixels and roundtrips PNG in
memory. Cancellation, deadline and fallible setup use fresh native children
and require actual close, both EOFs, ESRCH and /proc absence. No closed helper
is executed and no redundant bundle or package directory is retained.

No game progress or performance measurement is claimed. Perf-suite task
`T-797f7d86-2926-4c12-9343-2d1e89762b43` remains unchanged; the fresh run's
candidate recipe records recovery for this loader check. Its original game
recipe is retained at
`scratch/runs/ra95-runtime-entry-20261205T1438/recipe.json`, with the recovered
RA1258 actual-helper manifest and
`scratch/runs/ra95-progress-20261205T0416/preflight.json` pinning the original
Git/source and module/save inputs. The fresh package recipe is
`scratch/runs/ra95-package-finish-20261205T1600/recipe.json`. These links to
T-797f7d86 record recovery and preparation only. Gameplay would need
its own suite entry and recovery recipe. Final CPU timing remains unavailable
and belongs on quiet benchmark boxes under owner policy.


## Finite original startup fence

Set runtime.startupFence to an exact pinned input, with literal --no-build and --wasm=<absolute fence> arguments. Package-probe mode and inherited WINE_RUN_EXTRA_ARGS/WINE_ASSEMBLY_WASM overrides refuse. The child starts the authenticated original entry using a read-only filesystem view. Prepared source reads use retained bytes; inputs reopen a regular-file descriptor and verify length (when pinned) and SHA-256. Unprepared reads, writes and unsupported filesystem operations refuse. First fence access authenticates the WASM bytes, synchronously writes a compact report and exits before returning bytes to the runner. WASM compilation, instantiation, Memory/Module/Instance/Table construction, subprocesses and Workers refuse. This is not a trusted-code sandbox. A zero exit without the expected fence report fails and carries closure evidence.

Fresh evidence scratch/runs/ra95-original-startup-implementation-20261205T1634/ uses the preserved original-startup-1600 recipe as data and reconstructs fresh channels without executing closed helpers. Original Node v24.18.1, 246 source records, 27 authenticated pngjs members, module and save identities are retained. The original test/run.js opens the pinned input file and reaches its first WASM read. The focused suite passes 51 checks, adding success, unprepared read, write, WASM memory/compile refusal, premature success, child-side input drift, unpinned fence, missing no-build and inherited-override checks. Every spawned child requires close, stdout/stderr EOF and independent ESRCH; the authentic native adapter also records /proc absence. Failed development checks remain separately retained and do not upgrade historical UNKNOWN evidence.

The fence reads no snapshot and executes no guest instructions. Snapshot restore, game boot, visible gameplay and CPU performance remain unqualified; CPU is null. No emulator slots or boxes are used. The original game recipe remains linked to perf-suite T-797f7d86 through scratch/runs/ra95-runtime-entry-20261205T1438/recipe.json and scratch/runs/ra95-progress-20261205T0416/preflight.json. Qualified capsules and rejected scopes are unchanged.

## Persistent native control and original closure blocker

`runtime.controlStdin: true` supplies a writable child pipe and requires an
`onChild(child)` callback on `create` with the production native adapter.
Observers and the cleanup watchdog register before that callback; callback
failure still collects actual close, both EOFs and independent PID absence.
The caller owns command framing and sequential exact ACK checks. An ACK alone
does not establish gameplay. The native disk monitor now uses the current
`/home` minimum of 1,560,000,000 bytes. Older 6 GB refusals remain closed.

Normal runtime `fs.readFileSync` source reads now use authenticated prepared
bytes, matching CommonJS imports; non-source I/O retains Node behavior. This
preserves source context without deleting snapshot fingerprints. Startup-fence
mode retains its separate read-only view and execution refusal.

Run `ra95-original-mission-gameplay-20261205T180205` proved a harmless
parent/controller nonce handshake and a second handshake before its sole
original runner allocation. With the original 246 sources, 27 pngjs members,
15 helpers and all 32 input pins, the runner exited 1 on missing
`./cli-wave-callback-owner` from `test/run.js:3082`, before snapshot restore.
No ping ACK, current mission image, action or visible consequence was obtained.
The native child closed with both EOFs, ESRCH and `/proc` absence; slot 1 was
released. This demonstrates that the earlier module-read fence did not qualify
later imports. The game was not retried.

The supplemental recipe retains all original source/input pins and adds only
`test/cli-wave-callback-owner.js` from original Git
`d342f6b1583f104bf229c2bfdb3f1be9832ff357`, SHA-256
`ee1a07cb813ba85205f5093f2c496ed86b1ab2218f0ca463fbef9a1a2def31fe`.
An isolated native import of that same-Git helper candidate passes without
guest allocation or global slots. Its bytes were not pinned in the historical
runtime evidence, so historical helper identity remains UNKNOWN. The supplemented
runner has not been run; further dependencies and gameplay remain OPEN. The 53 focused checks include
a real pipe nonce round trip, prepared-source read and throwing callback
cleanup; the locked build passes. See the [gameplay task note](re-notes/ra95-original-mission-gameplay-20261205.md)
for exact recovery and perf-suite linkage. Historical UNKNOWN records and all
automatic-review-rejected scopes remain unchanged; CPU remains null.

## Preallocation bootstrap fence

`runtime.preallocationFence: true` extends `startupFence` past the first module
read to the runner's first `new WebAssembly.Memory`. It still requires the
pinned fence, explicit `--no-build --wasm=...` and clean inherited arguments.
The module must have been read before allocation; it is authenticated again at
the boundary. The child reports reads and loaded modules and exits before
constructing guest memory. Compilation, instantiation, subprocesses, Workers,
writes and unprepared filesystem operations remain refused. Early exit cannot
qualify the boundary. This diagnostic uses an injected no-slot admission;
production game admission is still a separate operation.

Fresh run `ra95-complete-runtime-mission-20261205T182904` inventories all 247
retained sources and recursively pins 24 additional same-Git sources, including
conditional imports and literal computed paths. All six remaining computed
sites are explicitly reviewed against prepared records or an unselected route.
The fresh context adds 27 font/system-data input pins in place. These additions
make no historical identity claim; original246, module/save/media and historical
UNKNOWN fields remain unchanged.

The original bootstrap first refused missing font pins; after the full data-set
preflight it exited 1 at `test/run.js:3216`, where authenticated
`ProcessDesktop` calls `fs.mkdtempSync`. The read-only fence refuses that operation.
Static inspection shows its subsequent authority/client Worker construction,
which also requires an authenticated Worker transfer not implemented by this
serial loader. Neither operation was bypassed. The memory boundary was not
reached; no emulator slots, game attempt, restore, mission image, input or
visible consequence occurred. Exact receipts, fresh recipe and recovery are in
the run folder. This is a reproducible bootstrap blocker, not gameplay or CPU
qualification. See [the supplemental game note](re-notes/ra95-complete-runtime-mission-20261205.md).

## Authenticated desktop startup

The supported original single-process desktop now starts its authority and
client Workers together with private socket-root creation. The native parent
reserves and creates a short, mode-0700 disk-backed `/tmp/ra95-*` root (long
run-folder paths exceed Unix socket limits). `os.tmpdir()` in prepared modules
selects that root. Only its `wine-desktop-*` directories accept `mkdtempSync`,
0700 `chmodSync` and recursive removal. The parent removes its root in `finally`.

The Worker facade accepts only the prepared `lib/process-desktop.js`, the two
transport roles and endpoints in directories created by this scope. It carries
exact records through structured clone, retaining SharedArrayBuffer backing;
its bootstrap verifies a parent-embedded transfer digest and the source loader
checks each record again. Worker imports use the private loader, never a
materialized source tree or live `__filename`. Inherited desktop endpoints,
observation directories, Worker options and other Worker entrypoints refuse.
This supports the original local authority/client contract; child emulator
launch and other Worker backends remain outside the supported route.

The preallocation fence retires both Workers and removes their socket roots
before reporting their exit codes and shared-buffer completion. Ordinary exit
also drains the owned Worker scope. Original ChildObservation may read exactly
`/proc/<self pid>/stat` and `/proc/sys/kernel/random/boot_id`; other unpinned
process/filesystem reads still refuse in the diagnostic view.

Run `ra95-desktop-startup-mission-20261205T183959` reaches the real original
CLI's first Memory allocation boundary with all 271 prepared sources and 59
inputs, completing the authority-ready handshake and three client requests.
No guest allocation or slot is used by this diagnostic. The focused suite has
69 checks on Node 20 and 24, including shared-buffer replies for both roles,
foreign entry/role/endpoint/options/prefix refusal, Worker-side source mismatch,
and exact self-identity versus foreign-PID reads. The locked full build passes.

## Authenticated replay scanner Workers

The original WARP recorder's `tools/wasm-replay/scan-worker.js` now runs from
its prepared source records through the same authenticated Worker transfer.
Both builtin spellings of `worker_threads` receive the transferred worker data.
Only this exact scanner path and its six shared-buffer/range fields are
accepted, with matching memory/shadow sizes, 64 KiB chunks, bounded control
storage and at most four scanner Workers. Preallocation diagnostics refuse
scanner starts. Original desktop Worker checks remain in force. Teardown
observes scanner exits alongside desktop exits; nested Workers still refuse.

The focused fixture checks a real scanner's shared-memory result, transferred
source execution, invalid range/options refusal and actual Worker closure.
Fresh original mission evidence and the bounded recording outcome live in
`scratch/runs/ra95-canonical-mission-replay-20261205T185852/`.
