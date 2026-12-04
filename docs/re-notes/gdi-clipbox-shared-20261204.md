# GetClipBox allocated shared RECT output

Run: `20261204-refill-1005-gdi-clipbox-shared`.

The focused fixture `test/test-gdi-clipbox-shared.js` executes compiled x86
PUSH/CALL/RET sequences through public DLL/IAT entry points. It selects a
128×128 DIB into one memory DC, sets viewport origin `(17, -23)`, and performs
one nonempty `IntersectClipRect(dc, -9, 31, 77, 99)`. Independently allocated
linear and `HeapCreate(HEAP_SHARED)` / `HeapAlloc` destinations must each return
`SIMPLEREGION` (2) and the literal signed RECT `[-9, 31, 77, 99]`, encoded as
`f7ffffff1f0000004d00000063000000`.

Every byte of each 48-byte output allocation is checked, including 16-byte
guards before and after the RECT; each query also preserves the other buffer.
Every public call checks bounded return, stdcall ESP, argument/stack guards,
EBX/ESI/EDI/EBP and zero retained guest spans. Cleanup restores the original
bitmap, deletes the authored bitmap/DC, validates/frees the shared allocation,
destroys its heap, unloads GDI32 and frees every fixture allocation.

The existing public `test/test-gdi-complex-clip-box.js` covers linear output,
logical bounds and complex clipping. Private region tests cover sparse region
helpers. Neither supplies this allocated HEAP_SHARED public x86 contract.

Baseline module `70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`
passed the linear query, then threw `ESHAREDHEAP_LINEAR_ACCESS` on the shared
output. Cleanup still completed. The minimal repair replaces only
`handle_GetClipBox`'s direct `g2w` output with a gathered 16-byte guest span and
writeback. Existing region computation, region class and ABI are preserved.
The repaired focused contract and existing complex-clip and selected-font/
bitmap tests pass. No foreign text, font, bitmap or PolyPolygon handler was
changed by this task.

The source file contains foreign edits, so the handler repair and dependent
new test remain uncommitted in the shared tree. The run retains an exact
handler patch, new-file patches, relevant Git diff, tested modules and finite
supervisor receipts. This independently reviewable note can be committed.
The initial mandatory locked build stopped at the foreign `lib/storage.js`
callback-review gate; that failure is retained. After its owner's review
repair, the mandatory locked build passed. The focused test also passes with
all WAT inputs from recorded commit `0ed6a9a4b` plus only this handler patch.
An earlier mixed-source isolation failed compilation on foreign PolyPolygon
dispatch; the first full committed-source attempt hit the Git reader's 1 MiB
buffer limit. Both closed scopes are retained alongside the successful retry.
The first fixture setup also
stopped at the default memory DC's 1×1 surface before either query; selecting
the small DIB corrected the setup. A launcher module-resolution failure is
retained separately from the successful focused runtime scope.
