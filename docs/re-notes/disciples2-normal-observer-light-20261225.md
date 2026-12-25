# Disciples II normal owning-instance output collector — 2026-12-25

Implemented an opt-in synchronous emulator producer for the nine-site interface in
[the completion report](disciples2-completion-light-20261225.md), following the
[busy-cadence exclusions](disciples2-busy-cadence-20261225.md). This is compatibility
instrumentation for the original guest Windows 98 renderer, not real-user capture.
It supplies paired successful output transactions, not simulation FPS, scene/cap
acceptance, or a rate/overhead claim. No original game, browser, native fixture,
WARP, capture, or benchmark was run for this LIGHT task.

## Actual producer and interface

`src/05e-disciples-completion.wat` owns fixed per-instance globals: at most 64
invocation records, 24 DWORD fields per record, packed into i64 cells. It neither
allocates guest storage nor calls a host event producer. `lib/disciples-completion.js`
reads these globals synchronously on the owning execution thread; the Worker
`callExport('readDisciplesCompletionSnapshot')` operation returns that one complete
object. Separate asynchronous scalar polling is not an equivalent snapshot.

Arm with `configure_disciples_completion(owner, generation, 1)`, using nonzero
owner and strictly increasing unsigned generation. Disarm with the matching owner
and generation and final argument zero. Return zero explicitly rejects stale or
foreign control. `set_disciples_completion(epoch, enabled)` binds owner and generation
to the same nonzero epoch. Every new instance defaults disabled. Worker/process
creation does not inherit activation. The schema's `originalSha` names the expected
original image (`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`);
the caller must authenticate its loaded image before arming. This literal is not a
runtime hash check or evidence that these authored fixtures loaded the game.

The exact sites are manager dispatch `4fccdf`, renderer entry `647da0`, dirty
helper entry `649180`, discarded Unlock result `649195`, Flip result `647df2`,
Blt result `647e68`, error reporter `646890`, normal RET `647e8f`, and actual
manager continuation `4fcce2`. Entry and common tail `647e84` alone never count.
The producer retains M/R/S, invocation, enabled output branch, actual output
receiver/source arguments, dirty helper contexts/surfaces, raw signed HRESULTs,
and committed normal-return provenance. Manager/renderer vtables, actual CALL
target/return/stack, helper ownership, output receiver, stack, EBX, selected
branch, required dirty results, and RET source/kind/pre/post stack must agree.

CALL facts are published after the actual stack write, including the specialized
read-only indirect CALL handler used by `[EDX+24]` and inline API thunks. Return
facts come from committed emulator returns. Negative output HRESULTs are retained
before predicates and cannot be overwritten by a returning reporter's EAX.
Duplicate output invalidates the stream and retains the first raw output result.

`completedOutput` counts a normally returned paired Flip/Blt with nonnegative
output HRESULT. As specified in the completion report, negative discarded Unlock
does not erase that output transaction: it increments `unlockErrors`, preserves
the signed raw value, and excludes `completedCleanOutput`. The clean count also
requires no reporter and no other invocation rejection. Any epoch coverage or
provenance invalidity zeros both qualified counts, including prior successes;
raw records remain available. Thus a returning reporter cannot rehabilitate an
earlier negative Flip/Blt, and a negative Unlock cannot become clean output.

Invalid bits are 1 unsupported coverage, 2 nonresident read, 4 overflow,
8 lifetime, 16 provenance/order/reentry/gap, 32 exception/unwind, and 64 incomplete
disable. Record reasons additionally distinguish 256 negative output,
512 negative Unlock, and 1024 reporter. The first 64 rows survive overflow; the
status record count becomes the overflow sentinel 65 and the JS reader bounds
its materialized rows to 64. Direct resident reads fail explicitly rather than
faulting in guest memory for observation. Process/thread exit, reload/thread
initialization, SEH/context replacement and RtlUnwind preserve lifetime exclusions.

## Execution tiers and limits

Default debug guards and ordinary tier switches are unchanged. Only marked
instruction boundaries inhibit local folding so the synchronous sites execute.
Actual hot block and chain execution remain enabled. Current ordinary µop
execution can omit required markers; the existing committed-return unsupported
seam explicitly invalidates the observer epoch rather than awarding a count.
This is a coverage limitation, not universal tier coverage. No edit to the
foreign-owned `src/07e-uop-compiler.wat` is included: an initial one-line local
addition was reversed exactly and that file was released before qualification.

There is no general telemetry framework, guest binary patch, host-fed synthetic
event model, or proof requirement unrelated to this renderer path. Real busy
gameplay and authenticated-original Worker time bounds remain future work before
any rate, performance, scene/cap, or FPS assertion.

## Validation and module authority

Evidence is in ignored `scratch/runs/P1-P2-disciples-normal-observer-light-20261225/`.
`test/test-disciples-completion.js` is discovered in the maintained unit tier and
executes authored x86 through the entire maintained Wasm. Its 28 groups cover
positive Flip/Blt, dirty/non-dirty and null/non-null helper cases, both signed
negative output branches, a reporter returning EAX `12345678`, negative discarded
Unlock, wrong owner/receiver, missing CALL/Unlock, reentry, stream gaps, duplicate
output, alternate epilogue, nonresident reads, actual hot tiers, RaiseException,
RtlUnwind, ExitProcess/ExitThread, stale control, instance isolation, overflow,
incomplete disable, reload and thread initialization. Fixtures are authored inputs,
not copies or patches of game binaries. No test reads retained scratch evidence.

The corrected normal physical FULL used both `/tmp/wine-heavy-runtime.lock` and
`/tmp/wine-build.lock` and ran `bash tools/build.sh`, passing all build gates on
2026-12-25 08:39:26–08:40:20 UTC. Its minimum sampled available RAM was
3,830,112,256 bytes and disk was 6,034,403,328 bytes; its finite supervision receipt
reports exit zero and no leaks. The actual physical module then passed all 28
groups (`focused-final`), SHA-256
`2af808fff420d61343599433f099e09351a11fe14f3de1231235360922ac2aa9`.

The shared physical tree contains 17 unrelated pre-existing modified files.
`compile-published.cjs` therefore separately invokes the production compiler with
an in-memory Git source view plus precisely the eight owned WAT overlays; it
creates neither a checkout nor a source-tree copy. `published-compile.json` pins
all actual input hashes and the resulting module hash. That independently compiled
module also passes all 28 authored-x86 groups (`focused-published`), SHA-256
`1e3c0a09a4404b0fa0189e5197db9c1b63dea8fa279286c36b4c3bd9431c2b48`. The physical
FULL and published-input qualification are separate facts; the dirty physical
module is not represented as the published-source module. Final authority checks
compare every compiler input with the resulting committed sources and preserve
all 17 foreign file hashes and their exact binary diff.

Earlier failed authored fixtures, an initial callback-review FULL failure, and
disk-floor stops are retained as failures, not acceptance. Corrected callback
reviews cover only the changed dispatch, lifetime and Worker snapshot paths.
The first broader unchanged regression scope stopped at disk 5,998,202,880 bytes
after retirement, host-stop and Worker-import controls passed; its scope closed
with SIGTERM and no leaks. The fresh guarded `regressions-fresh` scope passed
unchanged retirement (43 controls), host-stop, Worker imports, committed returns
(17 groups) and LF2 observer (23 groups); the actual-path Wasm tests used the
published candidate. Its minimum RAM was 3,420,356,608 bytes and disk
6,047,739,904 bytes, exit zero/no leaks. Terminal resource receipts
are recorded separately in `result.json`; that file is written last.

No bench box was created: box ID/state/expiry/stop receipt are all null. ROOT's
guardian 3370277/start201240116 (expiry 11:12:42.043 UTC) and ops watchdog were
read-only dependencies and were not signalled or modified.
