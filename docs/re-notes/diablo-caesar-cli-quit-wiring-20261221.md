# Diablo Shareware / Caesar III scheduled CLI Quit, 2026-12-21

Status: **CLI/source-reader repair tested for publication; current results below.** Evidence is
`scratch/runs/P2-diablo-caesar-cli-quit-wiring-20261221/`.

This repairs Windows 98 emulator guest-input/lifecycle compatibility in the
CLI capture caller. No original game is launched by this repair task.
Diablo's failed original PID593268 and all its endpoints remain closed.
Its saved END7515 and Stop7520 did not earn accepted original closure,
record, exact replay or an entry; this change does not revise that outcome.

The initial strict fetch succeeds, but strict `pull --no-rebase --no-edit
origin main` fails because it would overwrite the held changes to
`src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat`. Local main remains
`03e4ad3b43da8e9f7476da71b10b86ed13097193`, with published origin
`c54390e0d0d15c5f6aa3d2646962dda95d567306`. No foreign file, index or branch
reference is changed to bypass this blocker. No commit/push is authorized
while it persists.

The exact published caller and initial local caller have the same defect:
scheduled Stop only sets `stopped`, never invoking the maintained
`acknowledgeQuit`, and final `complete` omits `terminationSignal`.
The producer correctly requires a completed, released observation, exact
input identity, one configured post-window quit batch matching the last
observed loop top, no signal, null guest exit code for CLI Stop, and released
input. These gates and the source authority helper are unchanged.

The repair marks only Stop events parsed from the original CLI input plan.
At actual scheduled dispatch it acknowledges only an on-time marked Stop,
with no preceding stop or termination signal. It passes actual `INPUT_SPEC`
and `batch` to the producer, which validates the window and configured
Quit. The existing stop fence breaks before that batch's guest STEP.
Final completion forwards the real signal variable, including explicit null;
normal guest ExitProcess and its real code retain their existing handling.
The marker is ordinary serializable scheduled-event data, so it survives
snapshot queue serialization. A restored unmarked event fails closed.

The new discoverable unit regression executes the actual parser,
scheduled-input dispatch, loop-top call, stop fence and completion body from
`test/run.js`, with controlled host inputs and no guest VM. It reproduces
the published defects (RED) and passes the candidate (GREEN). Seventeen
cases cover exact input/batch and ordering, normalExit, SIGTERM/SIGINT/IPC
EOF, delayed/unplanned/preceding stops, wait-title generated and direct
diagnostic stops, snapshot serialization, held queues/buttons/keys, and
ordinary Stop without production hooks. Six in-memory mutations separately
remove acknowledgment, signal forwarding, provenance, exact-batch,
preceding-stop and signal guards; all fail. This exercises source bodies,
not an emulator source overlay or serialized live capability.

`tools/test-tiers.js` discovers the new `.js` file in the unit tier.
Existing time-bound and display-progress controls pass, as do syntax and
own-path diff checks.

Heavy admission occurred at **02:56:07Z**, after Caesar's explicit ENTIRE
release at 02:55:05Z and the coordinator's eight-file Dune FROZEN notice at
02:52:53Z. Fresh resource checks passed; all three emulator slots were held
for each finite native scope. The ordinary command
`flock /tmp/wine-build.lock bash tools/build.sh` **failed** at
`callback-census`: `changed producer lib/apps.js:host-file (sha256); review
its lifetime`. Compilation was cancelled and 38 later steps never started.
All eight frozen Dune files still match their announced hashes. Their owner
was notified on the board; this task does not edit their census or files.

The existing `test/test-perf-production-cli-quit.cjs` controls were attempted
against the existing module, not a successfully rebuilt one. The first
attempt failed desktop construction with `ECONNECTION`; its closed scope
and failure are retained. A fresh attempt with short disk-backed task-owned
`/tmp` passed desktop setup but failed `load_pe -5` before the observation
window. Neither reached Quit or earned positive/negative runtime coverage.
The unchanged full512 control assertions were not weakened, no fixture or
loader was patched, and there was no further native retry. These controls
remain **NOT PASS**, independently of the focused 17-case GREEN result.

The tested pre-existing module SHA-256 is
`c5fd8ece760923063f89d544dff1f2fa780d3df7e192bb0dcd6fb8531c9813f9`.
The ignored run retains that unique module as `tested.wasm`, compiler input
hashes, exact Git IDs, the relevant shared-tree binary diff and separate
owned caller/new-file patches. Recovery uses these named artifacts; no
source-tree copy or game capture is retained. The module is not credited as
a successful build of this repair or of fetched main.

A final strict pull again exits 2 on the same held 07d/07e changes. HEAD,
branch, both protected file hashes, the runner and the source authority
helper remain unchanged from the baseline. The final index byte hash differs
from baseline (the 02:58 audit still matched); current cached diff is empty.
No file was staged, no index was restored or altered to bypass the pull, and
no cause is assigned to this observed index refresh. Publication is blocked:
**no stage, commit or push**. The caller/test/note remain shared persistent
WIP. Shared-tree checks never constitute fetched-main or original-game
acceptance. The failed Diablo endpoint remains closed.

All three finite native receipts report `leaked:false`; cleanup independently
checks all 46 distinct tracked/receiver PIDs absent, zero owned run processes,
removed temporary paths and all four build/emulator locks free.
Evidence checker output and final cleanup are retained with `result.json`
written last. The single 90-minute launch deadline was 03:45:12.780Z; queue
time is included, and this task stops before it.

No original workload, quality, clock, input release or production acceptance
gate is shortened or fabricated. No fresh full-game capture, source overlay,
worker, Telegram message, public deployment or benchmark box is used. Box
ID/state/expiry/stop receipt are all null. Owner1047 Morrowind media/current
laptop measurement retains priority if it becomes ready.

## 2026-12-22 publication follow-up

Main synchronization is repaired. At current main `8327172ed`, the existing
caller candidate passes its 17 source-body cases on Node 24.18.1; the authored
PE byte/socket-root checks and source-reader controls also pass. All 14 owned
JavaScript syntax checks pass, and the seven `.js` regressions are discovered
in their intended tiers. Evidence: `scratch/runs/P0-host-ready-20261222/`.

Native admission is blocked before launch: free disk is 8,570,105,856 bytes,
below the unchanged 8,589,934,592-byte guard. No native CLI controls, WASM
compilation or full locked build ran in this follow-up. No staging, commit or
push occurs without those required checks. Existing runtime failures remain
closed; no original-game acceptance or performance claim is added. Code stays
unmodified and uncommitted, with exact patches and source identities retained.


## 2026-12-22 actual publication gate

Evidence: `scratch/runs/P0-host-tests-publish-20261222/`. The latest owner floor
is 8,000,000,000 bytes, superseding the earlier task's 8 GiB guard. Node 24.18.1
passes the normal full locked shared-tree build under all three emulator locks
and finite supervised disk monitoring. Five actual caller/fixture/CUE/source-reader
suites pass, including source-owned data/mixed/audio remount and Worker controls.
A separate canonical compile uses published `8327172ed` compiler/WAT sources
with exact owned host/test candidates declared separately. Held WIP supplies
no native acceptance. Root's subsequent corpus publication is `626edec72`.

The actual native control stops in its first `positive` case:
`test/test-perf-production-cli-quit.cjs:59` rejects `spawnSync ... ETIMEDOUT`
from the unchanged 60,000 ms subprocess bound. Original/record scalar closures
contain batch-3 acknowledgments, released inputs and null signals; the record
child reports code 0 and joined streams. These partial observations do not
override the failed assertion or prove all eight cases. No timing cause or
emulator defect is inferred. The scope closes with exit 1, null signal,
`leaked:false`, and no disk trigger. It is not retried.

The remaining CLI cases, MDK2 residency/active-reader destroy/helper-startup
failure suites and maintained renderer checks are **NOT RUN in this task**.
Historical passes remain historical. No host files are staged, committed or
pushed after this actual failed publication gate. Existing code/tests and
held14 hashes stay unchanged; only the four owned follow-up notes change.
No stale endpoint, original game, performance claim, public deployment or box
is involved. Ownership is released; all box fields remain null.

## 2026-12-22 first-positive timeout repair

Evidence: `scratch/runs/P0-diablo-caesar-cli-timeout-20261222/`. The preceding
`P0-host-tests-publish-20261222` first-positive ETIMEDOUT remains a failed
scope. Its endpoints were never reused. This follow-up uses fresh authored
PE/input/lifecycle fixtures inside the Windows 98 emulator, with no original
game run or real-system input monitoring.

A fresh diagnostic retained stdout, stderr, per-process phase transitions and
Git-read costs before private-root cleanup. Both runs completed batch-3 Quit;
the independent record exited 0 with joined streams. The original reached the
expected absent-native-engine sentinel at about 51 seconds. Repeated source
attestation spawned 2,605 Git commands costing 14,215 ms in the original and
1,748 costing 19,465 ms in the record: 33.68 seconds spent synchronously
forking Git. Thus the original+record deadline was consumed by the immutable
source reader's per-read subprocess overhead, rather than a guest waiting for
Quit. The earlier failure's discarded output cannot supply a historical
phase timestamp; its failed assertion is not relabeled as passing.

The reader now accepts a fresh disk buffer only when its byte count, SHA-256
and Git blob OID all match the declared immutable entry. Dirty, absent or
mismatched paths still use the Git object and all existing hash checks.
No source-byte cache, source-authority relaxation, WAT/compiler change or
observation change is introduced. A regression requires repeated matching
CJS/sync/callback/promise reads to issue zero Git blob subprocesses; dirty and
missing paths must fall back, while wrong object/hash identities still fail.
Restoring the per-read Git behavior in memory fails that regression. Existing
registry, lock/SRI, helper, Worker and mutation controls pass.

The maintained native test now preserves stdout, stderr, spawn status and
selected partial closures before cleanup, on failure or with
`--evidence-dir=PATH`. Its unit regression proves those files survive removal
of the private fixture root. All eight maintained native cases pass at the
unchanged 60,000 ms bound: positive, guest, post-window, missing, input, signal,
held and bound. Positive took 17,714 ms, guest 22,165 ms and post-window
25,882 ms. Full512 endpoints, crossing/input equality, original/record/child
closures, guest exit semantics and every negative assertion remain intact.
The 17 actual caller-body cases and fixture/source-reader suites pass too.

Native acceptance uses published main `81d97353c` runtime/compiler authority
plus exact owned CLI/source-reader candidates. The prior canonical module
`e7a40f19847154d498d3b90bb15c37b0453c61db1bb173af18b67561d9a90400`
is reused only after all 188 audited published compiler-input reads match
current main by Git OID. Shared dirty WAT supplies no native acceptance.
The CLI candidate excludes the pending CUE caller hunk; that exact hunk is
retained and restored after CLI publication for the independent root-owned
Dune integration. No Dune library, renderer, held14 or CopyRecord work is
adopted. The ordinary full locked build and strict publication receipts are
recorded in this run's final result. No original-game/performance acceptance,
public deployment or benchmark box is claimed; all box fields are null.
