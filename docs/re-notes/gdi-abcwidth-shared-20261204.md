# GetCharABCWidths allocated shared output, 2026-12-04

Run: `20261204-refill-1055-gdi-abcwidth-shared`.

This is Windows 98 emulator rendering compatibility coverage for original
games. No native font metrics or Wine reference run supplies the oracle.

Search found `test/test-char-abc-mapping.cjs`, which covers public resolver
dispatch, literal fixed/signed bitmap metrics and synthetic nonadjacent sparse
pages, and `test/test-wat-gdi-public-font.js`, which calls test exports. Neither
exercises actual HeapCreate(HEAP_SHARED)/HeapAlloc output via compiled x86
PUSH/CALL/RET. No equivalent allocated shared ABC-width fixture was found.

`test/test-gdi-abcwidth-shared.js` loads an authored PE, resolves GDI32 exports
through public GetProcAddress, selects stock OEM_FIXED_FONT (10) in a compatible
DC and queries inclusive ASCII A–C through both GetCharABCWidthsA and W. The
independent literal triples are `(signed A=0, unsigned B=8, signed C=0)` for
each character, consistent with the retained authored 8-pixel fixed-cell
contract in `test-wat-gdi-fixed-stock-font.js` and `test-char-abc-mapping.cjs`.
It does not derive expected bytes from a queried metric or private helper.
Zero A/C values do not demonstrate negative-bearing sign extension; the existing
bitmap-fixture mapping test covers negative bearings.

Each API runs once against process-linear output and once against a real shared
heap allocation. Every one of the 36 ABC bytes and all 32 surrounding allocation
guard bytes are compared. The other destination and a separate 97-byte shared
allocation remain unchanged. HeapSize/HeapValidate confirm actual allocations.
Every public call checks stdcall ESP, the full 4096-byte stack with only authored
PUSH/CALL writes allowed, EBX/ESI/EDI/EBP and zero guest-span cursor/overflow.
Cleanup restores the borrowed stock font, deletes the DC, validates/frees both
shared blocks, destroys the heap, unloads GDI32 and frees every guest scratch/code
allocation. Kernel32 is obtained with GetModuleHandleA and carries no owned
LoadLibrary reference.

Both the initial retained module and the mandatory locked build pass all four
queries, with 36 public calls including cleanup. There is no demonstrated
production defect, so production source stayed read-only. Sixteen relevant
handler/font/store/heap function bodies match HEAD despite unrelated mixed-file
work in the shared checkout. The run retains module bytes, compiler facts and
input hashes, exact relevant Git diffs, new-file patches, logs and finite native
supervision receipts. The focused existing mapping control and build outcomes
are recorded in result.json. The fixture is a meaningful missing regression,
not evidence about arbitrary fonts, invalid ranges or real Windows raster-font
API policy.

Reproduce after `flock /tmp/wine-build.lock bash tools/build.sh` with
`node test/test-gdi-abcwidth-shared.js` under a free emulator-slot lock. An optional
first argument selects a retained production module. No game media, browser,
external box, deployment or platform reference is required.
