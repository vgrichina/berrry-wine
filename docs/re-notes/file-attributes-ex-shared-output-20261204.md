# GetFileAttributesExA/W allocated-shared output investigation

Run: `20261204-refill-1025-fileattributesex-shared` (2026-12-04).
Purpose: emulator guest filesystem compatibility for game save/resource metadata.
Production files were read only; no Wine or Windows reference was used.

No equivalent allocated `HEAP_SHARED` coverage was found by searching JS/CJS
 tests for `GetFileAttributesEx` and related file-attribute coverage. The nearby
`test/test-file-information-shared-output.js` exercises a different API,
`GetFileInformationByHandle`. Neither requested Ex name is present in
`src/api_table.json` or production handler sources.

Two separate finite public compiled-x86 fixture executions against retained
module SHA-256 `d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`
confirmed `UNIMPLEMENTED API: GetFileAttributesExA` and, with the explicit `W`
variant, `UNIMPLEMENTED API: GetFileAttributesExW`. Both exited 1. This is a
missing-API defect, not evidence of an allocated-shared output translation
failure: even the first linear query traps.

The fixture first creates exactly one guest VFS file through public
`CreateFileA`/`WriteFile` with 13 authored bytes, verifies the write count, sets
position 5, and creates/allocates/validates a 68-byte `HEAP_SHARED` allocation.
Its desired contract covers four A/W × linear/shared queries with complete
36-byte `WIN32_FILE_ATTRIBUTE_DATA`, literal attributes `0x80`, size high 0
and low 13, agreement of all 24 opaque FILETIME bytes and all output bytes,
16-byte prefix/suffix guards, preservation of the independent allocation and
input, BOOL 1, stdcall ESP, nonvolatile registers, zero span cursor and
unchanged file position. These query assertions remain unexecuted beyond the
trap and must not be reported as passing.

Both failed executions passed their finally cleanup: public `CloseHandle`,
`DeleteFileA`, `HeapFree`, `HeapDestroy`, VFS handle closure, and freeing the
fixture's guest code/stack allocations. Native supervisor receipts report no
tracked leaks; weighted emulator flocks were released on exit. No boxes,
browsers, games or workers were launched.

The intentionally failing new test remains uncommitted at
`test/test-file-attributes-ex-shared-output.js`; its complete new-file patch is
retained in the run directory as `owned-test.patch`. No broken code was
committed. Only this independent finding note is published. An implementation
would need API-table/generated dispatch changes and filesystem integration;
those paths already contain foreign work, so this bounded task leaves them
untouched. No production claim was taken.

Reproduce after restoring the test patch from the retained run:
`node test/test-file-attributes-ex-shared-output.js MODULE [A|W]`, under a free
weighted emulator flock and finite `tools/native-supervise.cjs` scope. With no
variant it requests A then W, linear then shared. The fixture uses MiniPe and
builds its unique PE in memory; no game binaries or mounted host files are
needed. Logs, exact relevant Git diff, source HEAD and scope receipts are in
`scratch/runs/20261204-refill-1025-fileattributesex-shared/`. Module provenance
is retained as a tested binary and hash; current HEAD is not asserted to be
the source identity of that pre-existing module. No code commit was made, so
the mandatory pre-code-commit build condition was not invoked.

## Implementation follow-up, 20261204-refill-1036-fileattributesex-implementation

The missing public APIs now have a narrow, tested implementation in the shared
working tree. API identities are appended (5008/5009 after the foreign
uncommitted PolyPolygon row), dispatch/hash tables and Worker import signatures
are regenerated, and both names are exported by the generated KERNEL32 image.
The three-argument stdcall handlers accept GetFileExInfoStandard (0), reject
other levels and null required pointers with ERROR_INVALID_PARAMETER (87),
and preserve the existing last-error value on success. A synchronous VFS
lookup supplies the existing stored attributes, size and FILETIMEs without
opening a handle or changing file position/access time. Missing files and
parents return errors 2 and 3. The 36-byte output uses guest_write32 through
the existing authority-aware gs32 writer. Directory entries have zero size
and zero FILETIMEs because this VFS does not store directory timestamps;
this follow-up's public runtime assertions cover ordinary authored files.

Retained candidate module SHA-256:
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`.
The expanded public compiled-x86 fixture passes 101 calls: A/W with linear
and allocated HEAP_SHARED output, exact 13-byte file size and attributes,
all 24 explicitly authored FILETIME bytes, complete 36-byte output, all
32 guard bytes and the independent allocation, preserved file cursor,
success/error BOOL and last error, stdcall ESP, nonvolatile registers, zero
span cursor, and full file/heap/guest cleanup. Each output mode also covers
unsupported info levels 1/-1, null path/output, missing file and missing
parent; failures leave all output and guards unchanged. Existing public
GetFileInformationByHandle shared-output coverage, Set/Get/Find FILETIME
controls, and filesystem sparse-boundary/notification controls also pass.

The mandatory locked full build passes. Its initial failure exposed the
required new KERNEL32 exports; concurrent builds also caught that cleanup
must be explicit in each wrapper for the existing ESP checker. Both were
fixed in the implementation, with no gate exemptions. Callback census and
generated-file freshness pass. All fixture scopes are finite, use a free
weighted emulator flock, and retain leak-free native-supervisor receipts.
No games, browsers, Wine references, workers, or remote boxes were used.

**Publication limitation:** implementation, generated API files, filesystem
and handler files contain foreign uncommitted changes. Committing their full
paths would include work outside this task, so the repair and its dependent
fixture remain uncommitted WIP. Foreign edits are preserved. The run retains
`implementation.patch` against the pre-edit working tree, full owned new-test
patch, exact relevant final Git diff, compiler input hashes, tested module,
build/test logs, and final result. Apply the minimal patch only after restoring
the recorded preceding foreign changes; it is not asserted to apply to clean
main independently. No code or note was published by this follow-up.

## Completion attempt, 20261204-refill-1747-file-attributes-ex-finish

Read the 1036 implementation and the 1252 successor before adopting the released
work. The successor only recognized equivalent coverage; it did not publish the
implementation. The existing handlers, host metadata method/import, registration,
and independent literal fixture remain unchanged. No duplicate API was added.

Fresh `flock /tmp/wine-build.lock bash tools/build.sh` passes. All 152 compiler
input hashes matched the working tree immediately after that build. The unchanged
Ex fixture passes 101 public compiled-x86 calls on each of the canonical and
compatibility modules, including the four A/W × linear/shared outputs, authored
13-byte size and 24 FILETIME bytes, guards, error cases, last error, cursor, ABI,
span cleanup and resource cleanup. The original attributes roundtrip (25 calls),
GetFileAttributes shared-input/output coverage, GetFileInformationByHandle
shared-output coverage (17 calls), file-times tests, and sparse filesystem output
boundary/notification tests also pass. The file-times suite compiles its own
render harness; the other public fixtures load the built module. All eight native
supervisor scopes (build plus seven tests) exited zero with `leaked:false`.
This validates the mixed working tree, not an isolated commit.

Canonical module SHA-256:
`58955c71e4abc9e453f8e2a5b8ec0784aae6a151b21b347ffeae006778784629`.
Compatibility module SHA-256:
`c339cbf6e9025befaa4093081edca95cd46b2e8ed160fa3830e61dd07f4e4e53`.

Publication remains limited by the exact existing API identities. Clean main
ends at ID 5006; the working tree has foreign PolyPolygon at 5007, ExA/W at
5008/5009, and foreign SetBitmapDimensionEx at 5010. Staging the current Ex rows
alone leaves an invalid ID gap. Including PolyPolygon would commit foreign work;
renumbering would change the adopted registration and the foreign generated
identities. No such changes, index writes, commit or push were made. The
implementation, dependent fixture and this note remain together as uncommitted
WIP, preserving every foreign filesystem/API edit.

The new run retains `implementation.patch` for exactly ten implementation paths,
`implementation-and-fixture.patch`, the complete owned note patch, relevant Git
diffs, compiler hashes, actual scope logs/receipts, and a patch manifest. Its
implementation patch passes `git apply --reverse --check` against the current
tree. It reconstructs the delta in memory without source/module/media copies.
Its counterfactual preimage preserves foreign implementations, but removing the
two Ex identities necessarily shifts the later foreign generated ID by two;
PolyPolygon remains a prerequisite. This is a dependent patch, not a clean-main
patch. The older 1036 patch no longer reverse-applies to all current generated
files because later foreign APIs changed their context; it was not blindly
reapplied. Recovery uses the recorded Git revision and diffs; the tested module
was not copied, and reproducing its exact bytes requires matching the recorded
compiler and host inputs. No isolated-build or source-identity claim is made for
the mixed tree after concurrent edits.

## Linked functional repair — 17:57 successor

Run `20261204-refill-1757-api-linked-repairs` claims the released linked
PolyPolygon 5007, GetFileAttributesExA/W 5008/5009, and SetBitmapDimensionEx
5010 repairs together. Their IDs are preserved. Generator specifications now
reproduce the exact table, hash and dispatch outputs starting from committed
5006; the projected union gate also passes with foreign changes excluded.
The original PolyPolygon fixture additionally requires the released three-line
selected-bitmap deletion guard. That guard, its dependent fixture and the
one-line original GDI-state bitmap deselection are part of this bounded chain.
The bitmap-dimension implementation fixture now checks that a refused selected
bitmap deletion preserves the literal logical SIZE. No original oracle was
weakened. Foreign font, path, text, filesystem and staged hunks are preserved.

Validation/publication details are recorded in the run result. Early build
queue and pre-runtime isolation scopes were terminated by the hard 6 GB disk
guard; those are UNKNOWN, not passes. No guest assertions ran in those scopes.
No Wine, Python, workers, game media or Boat boxes are used.

This successor did **not publish** the chain. Five mandatory-build scopes
ended UNKNOWN under the disk guard (including queued and first-sample stops);
one printed compiler completion but never completed the full command. The
isolated HEAD-plus-linked-patch module compiled and its PolyPolygon subtest
passed 44 calls and all 96 literal pixels, but the encompassing scope was
then disk-terminated as Ex started. Ex and bitmap runtime results are UNKNOWN
for this successor, including the added selected-logical-SIZE case. Historical
1747/1751 passes are not transferred. No failed assertion was retried or
weakened. Exact production, generated rows/imports/exports, required lifecycle
dependency, fixtures and notes remain together as uncommitted WIP. Recovery
uses the recorded base commit plus `reviewed.patch` in this run. Foreign
source and the ordinary index were not changed by staging or publication.

## Linked feature completion, 20261204-linked-api-complete-2318

The released feature now includes both public A/W handlers, their WAT host import, the actual filesystem host function merged by createHostImports, VirtualFS metadata lookup, and generated KERNEL32 exports. The original 101-call fixture passes on canonical and compatibility modules with linear and allocated HEAP_SHARED output, authored times, guards, error preservation, ABI and cleanup. The formerly blocked paused-context audio WASM route also instantiates and passes against HEAD plus this feature.

The author ran a fresh full `flock /tmp/wine-build.lock bash tools/build.sh`
successfully after the focused and adjacent checks. Generated API, dispatch,
KERNEL32, import-signature, layout and union checks pass without renumbering.
The first adjacent projection scope failed before assertions because the
evidence loader did not intercept descriptor reads; correcting that loader
made a fresh scope pass, with production code and original assertions unchanged.
Exact Git projection, unique modules, logs and finite native scope receipts:
`scratch/runs/20261204-linked-api-complete-2318/` (`result.json` written last).
No browser/gameplay, performance, Windows reference or public deployment claim.
