# Bitmap logical dimensions implementation — 2026-12-04

Implemented and tested in the shared worktree. Production changes and their
dependent regressions remain **uncommitted WIP**, as required for mixed files
containing foreign changes. Only this independent note is published. Evidence:
`scratch/runs/20261204-refill-1255-gdi-bitmapdimension-implementation/`.

This is Windows 98 emulator compatibility work on guest bitmap objects. No
native raster reference, game media, Wine, browser route or benchmark box was
needed. Microsoft's [setter contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbitmapdimensionex)
specifies an optional previous SIZE and rejects DIB sections; the
[getter contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getbitmapdimensionex)
specifies zero logical dimensions until assigned. Values are retained as signed
32-bit integers independently of raster geometry.

## Implementation

Inspected the exact existing `handle_GetBitmapDimensionEx`,
`gdi_object_record`, `gdi_object_adopt_locked`, `gdi_object_alloc_locked`,
`gdi_bitmap_alloc`, `gdi_bitmap_record_init`, `gdi_object_delete_locked` and
`gdi_object_delete_full` bodies before expanding ownership. The original getter
explicitly wrote zeroes, and the setter was absent from the public API table.

The GdiBitmap variant's unused word at offset 44 now owns an optional guest-heap
SIZE pointer, `logical_size`. Zero means logical (0,0). The record remains 48
bytes; no existing field moves. Bitmap creation initializes the pointer and
`gdi_object_delete_locked` releases the allocation before clearing the record.
The full deletion path's selected-bitmap refusal still precedes that cleanup.

The getter reads that SIZE and the new setter returns its old values when
requested. Both use `gs32` at guest output boundaries, including allocated
HEAP_SHARED memory. Validation rejects invalid/deleted handles and public DIB
sections. The existing getter's default-stock-bitmap zero fallback remains.
`SetBitmapDimensionEx` was appended at working-tree ID 5010 with four stdcall
arguments; both `gen_dispatch.js` and `gen_api_table.js` were run. The union gate
has explicit bitmap-function attributions, existing deletion-site line pins
were relocated, and the generated layout record reflects the field rename.

## Verification

The retained `test/test-gdi-bitmapdimension-shared.js` baseline failed public
setter resolution with address zero after both default-output cases passed;
its cleanup passed (25 calls). Baseline module SHA-256:
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.
An earlier slot-1-only acquisition produced no test output; the actual baseline
used an available slot among the three global locks.

`test/test-gdi-bitmapdimension-implementation-1255.js` reuses that regression
through a small exported hook instead of copying its harness/matrix. It passed
55 public x86 calls: literal cx=-12345/cy=67890, default/readback outputs in
linear and actual HeapCreate(HEAP_SHARED)/HeapAlloc memory, optional NULL old
SIZE, old-SIZE output through both memory classes, all 32 surrounding guard
bytes, independent second bitmap, deletion rejection, slot-reuse zero default,
surviving-bitmap isolation, and DIB-section rejection. Every call checks stdcall
cleanup, argument/stack guards, nonvolatile registers and zero span cursor.
The cleanup-specific observer additionally confirms that deletion clears the
record's ownership pointer and returns the logical-SIZE block to the allocator
free list. All added bitmaps, the shared heap, DLL and 71 guest allocations close.

Existing `test/test-gdi-selected-bitmap-lifetime.js` also passed against the
same module (48 calls, 18 pixel reads, 12 writes). The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed after regenerating the
layout record. The first build compiled successfully but failed the stale
layout gate; `build.log` retains that failure and `build-final.log` the pass.
Tested module SHA-256:
`d31b95040fad886c2be2b8cb19afd1a35687586c3d22b6d1f00460cab591d920`.
Finite supervised test scopes exited zero with no tracked survivors.

## Retention and limits

`own-implementation.patch` is the minimal task delta against the starting
working-tree state; `foreign-before.diff` preserves the initial relevant mixed
changes, `retained-regression.patch` preserves the preexisting untracked test,
and `tested-tree.diff` records relevant tracked build/host differences. Recover
from `source-commit.txt` plus those diffs and build normally; no source tree or
module was copied. The new regression remains uncommitted alongside the
production patch because it depends on that patch and the retained test.

Whole mixed-source commits would absorb foreign PolyPolygon, file-attribute,
GDI output and selected-object work. No such commit was made. Production is
therefore implemented and verified locally, **not published as code**. Tests do
not establish native Windows 98 behavior, stock-bitmap setter behavior,
allocation-failure handling or simultaneous deletion/setter thread races.
No deployment or workers were started. Box ID/state/expiry/stop receipt are all
null. Evidence stays below 8 MiB; observed free space remained above the owner
floor of 6000000000 bytes. The fleet reservation is 80 MiB.

## Completion attempt — 17:51 successor

Run `20261204-refill-1751-bitmap-dimension-complete` adopted the released
implementation and both dependent fixtures unchanged. Its production patch
reverse-checks against the current worktree, including the logical-size field,
allocation/deletion cleanup, setter registration and generated dependencies.
The mandatory locked build passed. Both canonical and compatibility modules
passed the 55-call implementation regression and the original 28-call shared
fixture; selected-bitmap lifetime passed 48 calls. Literal dimensions, guards,
ABI checks and cleanup assertions were preserved.

Publication remains inseparable from foreign API registrations: committed main
ends at ID 5006, while PolyPolygon owns 5007, GetFileAttributesExA/W own 5008/5009,
and this setter owns 5010. Publishing only 5010 would violate the API table's
id/index and append-only contract. The active FileAttributesEx owner was
notified on the board. No rows were renumbered, generated files overwritten,
foreign GDI hunks staged, or partial code/fixture commit made. This note and
the exact implementation plus both fixtures remain together as uncommitted
WIP, with recovery patches in the successor run. Fresh results describe the
tested mixed tree, not an isolated commit. No Boat box was created.

Adjacent GetObjectA/W bitmap shared-output coverage also passed 28 calls.
Its first launch acquired no emulator slot (exit 75, no runtime); the next
scope waited for a slot and passed. The broader public bitmap/region scope
printed 6/6 checks but was terminated by its disk guard at 5,954,609,152 free
bytes, below the 6 GB floor. Its process result is incomplete, not PASS; no
retry was made. Tracked processes closed without leaks and free disk recovered
above 6 GB. An initial supervisor invocation rejected relative deadlines
before spawning the build; the corrected epoch-deadline build passed.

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

### Linked finish attempt, 18:20 UTC

`20261204-refill-1820-api-linked-finish` inspected the released result and
precise patch before adopting the same inseparable IDs 5007–5010 and selected
bitmap dependency. Replaying the specifications from current committed HEAD
reproduced the 5011 API rows, hashes, dispatch, KERNEL32 export image and 311
host imports exactly, with generator writes intercepted in memory. All six
fixture syntax checks, no-Python and tracked-test scratch-dependency checks
passed. The bitmap deletion-site pins were derived from the projected source
lines; the separate active font type-4 guard and its pin shifts were excluded.

The mandatory-build scope stopped on its first disk sample, 5,977,190,400
bytes, before any build output or guest assertions. Its redundant inner lock
was identified before a child build ran; future commands use one outer global
build lock followed by the supervised build. Build and runtime remain UNKNOWN;
no historical PolyPolygon, Ex or bitmap pass transfers to this attempt. Runtime
requires actual free space of at least 6,300,000,000 bytes. Precise patch and
resource evidence remain in the run directory; the chain stays uncommitted
until the full build and all three functionality groups can be validated.

### Linked finish attempt, 18:30 UTC

Run `20261204-refill-1830-api-linked-finish` inspected the released 18:20
result and `reviewed.patch` first (the requested `own-combined.patch` was
absent). The exact four identities 5007–5010, production functions and required
selected-bitmap dependency remain unchanged. The separate active font type-4
arm and its six relative pin shifts are excluded from this candidate. Own
bitmap pins derive from HEAD plus only the bitmap lifecycle delta.

The Ex fixture ctx and bitmap shared fixture beforeInstantiate now select
`lib/shared-heap.systemOperation`, the supported production page authority.
The implementation fixture inherits the latter. Inverting only those two host
provider edits recovers all five released fixture bodies byte for byte: genuine
public shared heap calls, literal assertions, guards, ABI, spans and cleanup
remain intact. This route does not validate Node IPC, multiprocess execution or
browser UI. PolyPolygon and selected-bitmap fixtures need no provider change.

Fresh lightweight generator replay from committed HEAD reproduces API rows,
hashes, dispatch, KERNEL32 image and host import signatures. Six fixture syntax
checks and the no-Python/tracked-scratch-dependency policy checks pass. The
complete projected layout JSON differs from HEAD only by renaming the bitmap
trailing reserved field at offset 44; full compiler regeneration and projected
union validation remain unrun. The clean-HEAD candidate applies in its private
index. Whole-patch reverse-check against mixed WIP fails on foreign adjacent
handler/import/union context; exact owned function bodies and type-3 guard were
checked independently without overwriting any foreign edits.

The five-minute readiness window never reached the required 6,300,000,000-byte
runtime buffer. Shared free space also fell below the hard 6 GB floor while
this task was doing lightweight preparation only. No compiler, mandatory build
or emulator scope launched; full build, all three functionality groups and
adjacent guest validation remain UNKNOWN/NOT RUN. No historical PolyPolygon,
Ex, bitmap or palette pass transfers. No publication is permitted until those
checks complete. The exact candidate and mixed WIP diffs remain in the run;
ordinary staged files and all foreign source are preserved. No Wine, Python,
workers, source/module/media copies or Boat boxes were used.

## Linked feature completion, 20261204-linked-api-complete-2318

The released bitmap dimension implementation ships with its GdiBitmap.logical_size field at +44, initialization, deletion cleanup and type-3 selected-bitmap lifetime guard. Original shared and implementation fixtures pass on canonical and compatibility modules, including signed dimensions, previous SIZE, isolation, slot reuse, DIB rejection and storage cleanup. The published type-4 selected-font guard and its union attributions are preserved; its original 49-call/192-pixel regression also passes.

The author ran a fresh full `flock /tmp/wine-build.lock bash tools/build.sh`
successfully after the focused and adjacent checks. Generated API, dispatch,
KERNEL32, import-signature, layout and union checks pass without renumbering.
The first adjacent projection scope failed before assertions because the
evidence loader did not intercept descriptor reads; correcting that loader
made a fresh scope pass, with production code and original assertions unchanged.
Exact Git projection, unique modules, logs and finite native scope receipts:
`scratch/runs/20261204-linked-api-complete-2318/` (`result.json` written last).
No browser/gameplay, performance, Windows reference or public deployment claim.
