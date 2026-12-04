# GetCurrentPositionEx allocated shared output

Run: `20261204-refill-0956-gdi-current-position-shared`.

`test/test-gdi-current-position-shared.js` loads the tiny PE fixture and executes
x86 PUSH/CALL/RET sequences through public DLL/IAT entry points. It creates one
memory DC and a real `HeapCreate(HEAP_SHARED)` / `HeapAlloc` output block, with
an independently allocated process-linear control. Ordinary
`MoveToEx(dc, -17, 123, NULL)` establishes the position. Both destinations must
receive exactly `ef ff ff ff 7b 00 00 00`, with all other bytes of their 48-byte
blocks intact. The query repeats after `SetViewportOrgEx(dc, 81, -49, NULL)`;
the logical current position stays unchanged.

Each public call checks bounded return, stdcall ESP, stack arguments and guard
words, EBX/ESI/EDI/EBP, and released guest spans. Each query also checks the
other output block is untouched. Cleanup deletes the DC, validates/frees the
shared allocation, destroys its heap, unloads GDI32, and frees every fixture
allocation. No selected objects, drawing primitives, game route or reference
Wine run are involved.

Existing `test/test-gdi-position-validation.cjs` already tests signed positions,
viewport changes and arbitrary mapped sparse-page boundaries using direct
dispatcher calls. It does not execute x86 or allocate a HEAP_SHARED destination;
the new test covers that distinct output authority without expanding its matrix.

The focused fixture passed before any production edits. Production remained
read-only, including foreign origin, selected-object, Rectangle and PolyPolygon
work. The mandatory locked build and final focused execution are recorded in
the run's logs and supervisor receipts. This establishes only the ordinary
POINT output contract described above.

The first locked build stopped at the foreign `lib/storage.js` callback census
hash gate before compilation. Its owner supplied the applicable lifetime review;
the initial failure remains in the evidence alongside the build retry.
