# SetCursor: process image cache across guest thread import scopes

This is emulated Windows cursor compatibility for original games. It does not
capture, monitor or confine the real OS cursor. No game binary, route, trace,
dump, patch, performance measurement or exact capture was used.

## Demonstrated defect and repair

`set_cursor_internal` stores the complete selected HCURSOR in the actual
calling thread's shared `CURSOR_THREAD_STATE` row. For built cursors,
`cursor_push` rasterizes once and marks the shared cursor record as uploaded.
Later selections publish the handle with a zero pixel pointer. However,
`createHostImports` formerly kept the corresponding CSS image in a private
Map for each import context. A cooperative sibling's host context could not
find that image. SetCursor returned the correct previous handle and GetCursor
reported the correct new handle, while the canvas retained another shape.
After numeric slot reuse, a sibling could also retain the previous image.

The host now keys the encoded-image cache weakly by guest memory buffer.
Import scopes for the same process see the same image; an unrelated Memory
has a separate cache. Values contain numeric handles and owned CSS strings,
with no guest view, buffer, context or callback reference. The existing first
upload overwrites a reused slot. Same-host repeat selections still avoid a
second rasterization or image encoding. No WAT, public API, import signature,
Worker transport, publication order or retirement transition changes.
Production browser, CLI and headless boot allocate fixed-size shared memory
(`initial === maximum`); guest execution does not grow it. The buffer key
therefore remains stable over the supported process lifetime. Arbitrary
embedder-driven Memory replacement is outside this claim.

The callback census review covers this precise host delta. The snapshot
holder inventory follows the moved cache and retains its previous
`unclassified` status; this task makes no new snapshot parity claim.

## Contract and supported coverage

[Microsoft SetCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcursor)
documents valid cursor constructors/loaders, the previous HCURSOR result,
same-handle selection and NULL removal. The
[cursor overview](https://learn.microsoft.com/en-us/windows/win32/menurc/about-cursors)
describes cursor image/hotspot identity and input-thread ownership. These are
documented contracts, not measured Windows 98 VM results.

`test/test-setcursor-api-batch.js` loads an authored PE through
`checkLoadPeEntry(e.load_pe(n))` into the full canonical production module.
Real x86 PUSH/CALL/RET thunks resolve USER32 entry points with GetProcAddress.
Production `WineAssembly.getImports` scopes supply both cursor publication
imports. Coverage includes:

- Every system cursor shape the host maps, through A/W loads; LoadImage A/W
  system and real PE resource handles; monochrome CreateCursor,
  CreateIconIndirect, CreateIconFromResourceEx, copied cursors and opaque
  CopyImage wrappers.
- Changed, repeated and NULL selections; full-width previous handles;
  GetCursor; display-count independence; image/hotspot identity; source bitmap
  deletion after construction; deselection before destruction and actual
  numeric slot reuse with different art.
- Actual initialized TIDs 1–16 and their shared cursor storage, including
  initialized/handle/count/reserved words and unchanged neighboring rows.
  Public ShowCursor calls establish alternating signed counts; nonzero
  reserved-word sentinels are explicit storage canaries, not Windows values.
  No out-of-range thread IDs stand in for guest threads.
- A physically executing GuestThreadHost Worker, its actual registers and
  continuation, production broker publication, pending-request retirement,
  endpoint closure and physical Worker termination. Scheduler cursor reset
  is an explicit existing lifecycle seam after the Worker has retired.
- Stdcall argument bytes, exact ESP, one guest continuation, nonvolatile
  registers, unchanged call code, whole caller-frame and allocation canaries.
  An explicit host-cache seam checks an unrelated Memory cannot resolve a
  handle-only publication using the first process's image.

Invalid/stale handles, LastError, foreign desktop/ACL/input attachment,
undocumented initial Windows cursor values, unsupported named cursors,
file-backed pixel decoding, animated resources and full Win98 parity are outside the claim.
LoadCursorFromFileA currently supplies an opaque arrow fallback rather than
decoding the file; that numeric selection shape is covered by the system
arrow, without claiming file loading compatibility. An uncertain
Windows outcome needs an owner-provided real Windows VM reference, never Wine.

## Evidence and validation

Run: `scratch/runs/setcursor-api-batch-fix-20261212T3828/`.
The baseline and candidate use the identical canonical module
`a0911f0d94162e81c1ddb4a64417306b3a13f5405395fefa323903ae122fad50`.
The baseline host is recovered byte-for-byte from main `9d32acd8784a248260abd991be56732c3b8d089c`;
only the reviewed host-cache delta differs. Initial public coverage reports
9,095 PASS / 92 FAIL before repair and 9,187 PASS / zero FAIL after repair.
Expanded production-factory coverage reports 12,047 PASS / 92 FAIL versus
12,139 PASS / zero FAIL before the final lifetime/isolation additions.

The final whole batch reports 13,070 PASS / 107 CSS-publication FAIL on the
baseline versus 13,177 PASS / zero FAIL with the fix. All ABI, return-handle
and shared-state checks pass on the baseline. The failures are 105
production-canvas CSS checks and two physical Worker CSS checks. Both sides
use identical committed test bytes and the same production module.

The full comparison and all 14 full neighboring batches are also run on
integrated module `df18cf0f840645455c889eeb336452418ef516e7cf5b30da2a99e7045729df06`.
Its only changed compiler input is another worker's uncommitted
`09a8-handlers-directx.wat` granularity fix. That WIP is preserved and excluded
from this commit; the integrated module is not claimed to be published main.
The original `a091…` module and all 157 input hashes match published main.
The command lists, per-run invocations and final result distinguish these
modules. Diagnostic ClipCursor companion exports use the current source
plus the recorded five-file historical overlay; they are not whole-tree
historical builds.

All 14 full neighboring batches pass 384,725 checks on each module. Focused
cursor/icon and Win16 publication, physical Worker publication and lifetime,
pointer/keyboard retirement, actual Worker DLL I/O (TIDs 1–16), PCM and
DirectInput regressions pass. Current and older ClipCursor publication tests
pass all 22 cases, including controlled transport failure and retirement.
Making the cache global across unrelated memories produces exactly one
isolation failure; refusing slot replacement fails the changed-image check.
These are intentional negative controls, not passing whole batches.

Two additional input supplements remain RED on both baseline and candidate:
relative-outside-viewport has the same assertion payload (loader stack
differs), and pointer-lock guest replacement has four identical failures.
Both pairs and their original logs are retained; they are not attributed to
this cache repair. Native scopes close with no leaked processes, including
the expected RED assertion runs. No game, browser route or VM reference was
run for this task.

Exact commands, module and test hashes, focused results and causal controls
are recorded in the run's command lists, logs and final result.
SetWindowLong runs in its default full 36,480-assertion mode. Preservation
includes ClipCursor39a464481 and its current/older-module synchronous barrier,
TrackMouse423d, ReleaseCapture50da, SetCapture38f, Turok187 DirectInput,
ea1 actual Worker DLL I/O and MaxPCM611ed.

Two preliminary full Node24 builds failed the snapshot-holder census: first
the removed private Map entry, then the newly named WeakMap declared with
`var`, which that census does not inventory. Declaring the holder with `const`
and retaining its inventory classification resolved both. Their failed logs
and native receipts remain; the subsequent complete locked build passes.
No renderer-only failure from the earlier ClipCursor investigation is
relabelled as passing or attributed to this repair. CI status is recorded
separately; queued or HTTP403 means unverified.
