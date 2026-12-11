# GetSystemPaletteEntries guest output (2026-12-11)

Windows 98 emulator palette/GDI compatibility for original games. Valid guest
buffers only; no Windows VM reference run or game binary changes.

The handler already writes every requested PALETTEENTRY through `gs32`, which
supports real HEAP_SHARED authority operations and splits disjoint guest pages.
Its preceding `g2w` + `zero_memory` was redundant and wrong: real shared buffers
throw ESHAREDHEAP_LINEAR_ACCESS, while sparse output spanning physically disjoint
mappings clears an unrelated allocation. Remove that preclear and its unused
local. Keep palette selection, RGB/flags, NULL-query, return-count and stack
semantics unchanged. No range-policy, allocator or renderer change.

Microsoft's [GetSystemPaletteEntries contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getsystempaletteentries)
specifies an array large enough for cEntries, NULL returning the total palette
size, and success returning entries retrieved. Tests use only ranges within
0..255 and adequately sized valid arrays. Literal default reserved colors come
from Microsoft's [palette management example](https://learn.microsoft.com/en-us/windows/win32/opengl/rgba-mode-and-windows-palette-management)
and the historical Microsoft DDK contract linked in the test.

`test/test-systempalette-shared-output.js` exercises published compiled x86 APIs:
260 output cases across display/compatible DCs and 8/32bpp, real HEAP_SHARED,
linear memory, page boundaries and physically disjoint sparse mappings (1/2/3/4/7
byte splits), full output/spacer/decoy canaries, NULL queries, count zero, full
256 entries and valid partial ranges. Every call checks stack guards, ESP,
nonvolatile registers and continuation. A real NE DLL imports GDI.375 through
FAR relocations and checks byte arrays, actual page crossing, Pascal SP cleanup,
query/count behavior and bridge caller state. The default test includes it;
`--win16` isolates it and `--split-only` isolates sparse output from shared output.
The inherited public test was present but untracked at task start; this commit
tracks the extended fixture. It reads no run artifacts.

Evidence: `scratch/runs/systempalette-shared-output-fix-20261211T3232/`.
Independent original module reproduced shared-buffer failure after its linear
control passed. Candidate and shipped modules are byte-identical. Restoring
only the preclear in the negative-control module reproduces the failure; paired
compiler input manifests differ only in the handler source. An initial combined
fixture assertion incorrectly compared a WORD return against full EAX (upper
bits survive a 16-bit MOV); the corrected assertion masks to WORD. That failed
scope and its logs remain in evidence.

Validation: Node 24 locked `tools/build.sh`; full public test with actual NE;
SetSysColors and public notification tests, WAT GDI palette, 8bpp DirectDraw
palette format, logical/DirectDraw shared palette output, Win16 system color
brush tests. No browser capture, gameplay or performance claim.
