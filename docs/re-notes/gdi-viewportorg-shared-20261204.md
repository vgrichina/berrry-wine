# GetViewportOrgEx allocated shared POINT output

Run: `20261204-refill-1055-gdi-viewportorg-shared`.

This is Windows 98 emulator rendering compatibility coverage for original
games. Search found `test-gdi-origin-validation.cjs`, drawing state checks,
and ScrollDC origin tests. The origin validation fixture exercises sparse
page boundaries through direct dispatcher calls; none of those tests uses
an allocated HEAP_SHARED output with compiled x86 calls to GetViewportOrgEx.

`test/test-gdi-viewportorg-shared.js` loads GDI32 and resolves public exports
through GetProcAddress. Authored x86 PUSH/CALL/RET sequences execute every
public call through the emulator, without private DC state writes. A live
compatible DC has window origin (37,-91), independently of the viewport
origin authored with SetViewportOrgEx(-12345,67890). GetViewportOrgEx must
return TRUE and write all eight literal bytes `c7cfffff32090100` separately
to a process-linear control and an interior output in a 40-byte allocation
from HeapCreate(HEAP_SHARED)/HeapAlloc. Agreement alone is insufficient.

The queries repeat after OffsetViewportOrgEx(37,-24863), requiring
POINT(-12308,43027), literal `eccfffff13a80000`. All four queries check all
32 surrounding guard bytes, the full inactive destination, and an unrelated
73-byte shared allocation. Every public call checks the complete 4096-byte
stack (including expected PUSH/CALL writes), stdcall ESP, EBX/ESI/EDI/EBP,
the authored x86 bytes, bounded return, zero outstanding guest spans and
zero span overflows. HeapSize and HeapValidate verify the real allocations.

Finally, even on an assertion failure, the fixture attempts each cleanup:
delete the DC, validate and free both shared allocations, destroy the heap,
unload GDI32 and free every guest allocation. It checks restored DC usage
and span closure. GetModuleHandleA does not acquire a KERNEL32 reference.
The passing baseline executed 36 public calls including cleanup and four
viewport output queries; all resources closed.

No GetViewportOrgEx defect was demonstrated. Production files remained
read-only, preserving all foreign WIP. Sixteen relevant function bodies,
including the getter, setters, DC lookup/access, gs32 and heap APIs, match
HEAD. The run retains those hashes, exact relevant Git diffs, compiler input
facts, tested module bytes, owned new-file patches, logs and finite scope
receipts. This fixture checks emulator behavior; it makes no claim of a
reference Windows run or original-game gameplay acceptance.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed, followed by the same four-query/36-call regression against the
module retained under that lock. Its SHA-256 is
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`;
all 152 retained compiler input hashes matched the working tree when
checked. The baseline module was
`b756ec346c13568a3c4af1a51b6785660f23aac5e3e4e29030494003fc6cd48d`.
Their difference contains concurrent foreign work, not a viewport repair.
The existing origin validation test passed 228 queries/264 calls with zero
failures. Syntax, test-tier membership, whitespace and tracked-test scratch
dependency checks passed. All four finite scopes exited zero without
tracked leaks; no game/browser route, Wine reference or Boat box was used.
