# Authored global critical-section carrier — 5620

`test/test-global-critical-section.cjs` now builds its PE32 carrier with
`test/helpers/global-cs-carrier-5620.cjs`, using the existing independent
`MiniPe` writer. Only its fixture import and `load(h)` image construction
changed. All synchronization assertions, public handler/stdcall wrappers,
private host semantics, real Workers and forked peers are unchanged.

Notepad was present and the unchanged baseline passed. This removes a
dependency on an ignored OS binary in partial checkouts; it does not repair
a current missing-file regression. No Windows binary bytes were copied.
The carrier has one bounded section, a fixed preferred base, ordinary PE32
stack/heap fields and `mov eax,0; ret`. It has no imports, resources, TLS,
exports or relocations. The ordinary checked loader establishes actual guest
TID 1. Shared-memory peers still use the seven actual image/code/thunk/resource
metadata fields with `init_thread`; forked processes still load their own
image and memory through the original path.

`test/test-global-cs-carrier-5620.cjs` independently checks literal PE headers,
section/raw/image bounds, empty directories, stack fields and entry ABI.
Wrong-entry, layout, stack-reserve, result and return-pop mutants fail those
semantic expectations. Four malformed-header/layout/image mutants fail the
checked loader before execution, without a late trap. Wrong-result and
wrong-stack-pop byte mutants also fail after actual guest execution. This is
not a new production entry-address validator: wrong-entry rejection is the
fixture's independent expectation. The test verifies the loader's zero return
sentinel, actual TID 1, image/code/thunk/resource metadata, stack reserve and
all seven fields in a second instance over the same actual shared Memory.

Evidence: `scratch/runs/hermetic-global-cs-carrier-20261214T5620/`.
The unchanged baseline and complete replacement synchronization test passed,
including recursion, process identity, reserved FIFO wake, three-CPU count
conservation, creator disconnect, explicit retirement, cancellation, deletion
and private regression. An exact-old-path `readFileSync` denial installed only
in these run-local test scopes recorded zero attempts in the replacement
test and an actual denied attempt/failure in the old Git fixture control.
No foreign process was instrumented. The run-local observers join the existing
named-event retirement barrier and record actual Worker exits, termination
promise joins, child exits and both child pipe EOFs. Natural guest exits are
distinct from authority termination; post-exit `terminate()` promises are
labelled as joins, not guest cancellation or guest exit acknowledgments.

The original test peaks at three independent 512 MiB memories (main plus two
browser-script authority harnesses), or two during native process contention.
The real Worker shares main's memory. Runs reserve all three existing weighted
slots through nonblocking nested locks, with no runtime started on admission
failure. No parallelism or assertions were reduced. Finite native supervision,
disk guards and RAM admission bound each scope. Private section state,
aligned/packed concurrent Enter/TryEnter, Worker-DLL critical-section handling,
shared heap with actual Worker/process/x86 LOCK, checked-load callers and the
Node 24.18.1 PATH-locked full build passed.

Retained development failures are explicit: the first run launcher used an
incorrect root path and failed before supervision/test startup; two later
all-slot admissions returned 75 without starting tests. The first carrier
mutant run exposed stale decoded code in its reused Memory, so its expected
wrong-result exception was missing. The carrier test now invalidates that
code range before each execution, and both executed mutants fail correctly.
No production loader/cache/heap/allocator changes were made.

The five retained TLS oracle files match Git HEAD. No Windows oracle, native
Windows run, Wine, OS download, browser, original game, remote box, deployment,
CI, performance, Windows parity or clean-module qualification is claimed.
The build includes existing foreign WIP. Recovery is Git plus the retained
owned and relevant foreign diffs, input hashes, generated modules and logs;
tracked tests do not read run artifacts. Publication status is in the terminal
receipt; foreign host/src13/review-chain WIP must remain untouched. Box ID,
state, expiry and stop receipt are all null (no box created).
