# GetFontData allocated shared output, 2026-12-04

Run: `20261204-refill-1125-font-data-shared` (ignored evidence in
`scratch/runs/20261204-refill-1125-font-data-shared/`). This is Wine Assembly
Windows 98 game rendering/API compatibility; guest input is emulated, never
real-user capture. No Wine reference, media copy, game route or remote box.

Inspection found GetFontData wrapper tests and a public-resolver dispatch test
(`test-font-data-mapping.cjs`) with direct/adjacent/noncontiguous mapped pages.
None executes compiled x86 GetFontData against actual HeapCreate(HEAP_SHARED)
and HeapAlloc output. The new narrow test uses the existing deterministic PE
fixture and resolves public exports through GetProcAddress, executing PUSH/CALL/
RET with the x86 interpreter rather than calling a handler wrapper.

The sole font is the existing original CC0 `test/fixtures/ttc-ebdt/bitmap.ttf`
(1660 bytes, SHA-256
`d3592211c34594d3bb37e72c987dd05cd01f2c47210f508639ad43d4f1ebc81d`).
It is mounted in memory without copying media. The test selects Fixture Bitmap
in a compatible DC. Its head table is at file offset 204 with length 54; table
relative offset 12, length 12 must return literal bytes
`5f0f3cf5000303e800000000`. The fixture hash, directory entry and file bytes are
checked separately from the API result. The public tag is `0x64616568`.

Both destinations have 48 bytes and receive the same 12-byte read at +16.
Checks compare all 48 bytes, the entire inactive destination, an unrelated
73-byte shared allocation, all stack bytes outside the argument/return area,
argument words, stdcall ESP, EBX/ESI/EDI/EBP and span closure/overflow. Public
HeapSize/HeapValidate establish allocation identity. Cleanup restores the old
selected font, deletes the font and DC, frees both shared allocations, destroys
the heap, unloads GDI32 and frees every test-owned guest allocation.

The first run failed an unrelated authored assertion about the first directory
tag (it is EBDT, not OS/2); cleanup passed. That assertion was replaced with the
actual head directory entry checks. The corrected baseline passed the literal
linear read, then raised `ESHAREDHEAP_LINEAR_ACCESS` on actual shared output;
cleanup again passed. The baseline handler was identical to HEAD.

After an exact disjoint board claim, only handle_GetFontData was changed:
each existing page-sized copy acquires a guest destination span, copies from
the physical font bytes, then writes back/releases that span. Table lookup,
selection, count and offset behavior remain intact. Maximum temporary span is
one page. Helpers and foreign changes were preserved.

The handler's source file already contains foreign WIP. The repair and dependent
new test remain uncommitted; the run retains the minimal reverse-checked repair
patch, new-file test patch, relevant full Git diffs, source/module identity and
supervised logs. This independent note is the publishable change. No Windows
VM reference or broad font/offset/memory matrix is claimed.

The existing `node test/test-ttc-ebdt.js` passed all nine reported groups,
including GetFontData member/ttcf/table/offset reads, existing raster/text
checks and independent scratch ownership. Its finite supervised process closed
with exit 0 and no tracked leak. The initial mandatory locked build passed.

Final validation: the mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
passed. Retained module SHA-256
`8b8e939a50ca10445c21c9611f4b252f5bc0c930e1e48b3b345d68d332e3d937`
passed both literal reads, all guards/ABI checks and cleanup (41 public calls,
60 test-owned guest allocations freed, span cursor zero). Baseline module was
`830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`.
Every supervised scope closed without a tracked leak. The baseline runtime
failure is retained as a failure, not a passing run.

At capture, 151/152 compiler inputs matched the current tree. A later foreign
GetOutlineTextMetrics edit changed the GDI file. Reconstructing that file in
memory from the recorded baseline commit plus `candidate-relevant.patch`
produces exactly the compiler-recorded SHA-256
`130a9cb6e0e4cf1d6f375ddff4521438def9761921a970e0faf4f4ea43430037`;
the owned handler remains unchanged. This establishes recoverable tested
source without claiming the entire current mixed tree is identical. No broad
matrix, performance measurement or independent Windows reference was run.
