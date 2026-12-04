# GetBrushOrgEx allocated shared output — 2026-12-04

Run: `20261204-refill-1036-gdi-brushorg-shared`.

This is emulator pattern-brush rendering compatibility. The equivalent-coverage
search found `test-brush-origin-mapping.cjs`, which covers previous-origin
outputs across sparse pages, independent DCs, SaveDC/RestoreDC and pattern
pixels. Its GetBrushOrgEx destination is linear; it does not allocate a
HEAP_SHARED destination. The existing public bitmap/region and raster tests
likewise do not establish this allocated-shared output contract.

`test/test-gdi-brushorg-shared.js` loads an authored PE fixture, resolves public
GDI32/KERNEL32 entries and executes x86 PUSH/CALL/RET sequences through the
production module. Public HeapCreate(HEAP_SHARED) and HeapAlloc allocate a
40-byte output, checked with HeapSize and HeapValidate. A separate process
allocation provides the linear control. Public SetBrushOrgEx sets one compatible
DC to `(-12345, 67890)` with NULL previous output, then public GetBrushOrgEx
writes each destination at offset 16.

Both results must return BOOL 1 and exactly `c7cfffff32090100`, independently
decoded as the two signed LONGs. The full 40-byte allocations are checked:
16 prefix and 16 suffix guard bytes must survive, and each call must preserve
the other allocation. Every public call checks stdcall ESP, argument words,
stack sentinels, EBX/ESI/EDI/EBP and released guest spans. Cleanup deletes the DC,
validates/frees the shared allocation, destroys its heap, unloads GDI32 and
frees all guest fixture/code/string allocations; span overflow must remain zero.

The focused test passes all 25 public calls on retained module
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`.
The original `test-brush-origin-mapping.cjs` also passes. No production defect
was found; production files remained read-only. Eight relevant handler,
DC-state and shared-store function hashes match HEAD despite unrelated shared
worktree changes. Evidence retains the exact relevant diff, function pins,
compiler facts, module, logs and finite-supervision receipts. The first
mandatory locked build failed at the active foreign GetFileAttributesExA/W
export gate; its failure log is retained. After that owner repaired the gate,
the mandatory locked build passed and the focused test passed again on module
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`.
All 152 recorded final compiler inputs matched the working tree at validation.

Reproduce the focused test with `node test/test-gdi-brushorg-shared.js` after
`flock /tmp/wine-build.lock bash tools/build.sh`, taking one free emulator slot
for the test. This bounded fixture does not establish a Windows brush-size
normalization rule or add new pattern-pixel coverage.
