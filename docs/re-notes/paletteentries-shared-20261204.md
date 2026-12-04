# GetPaletteEntries allocated shared output, 2026-12-04

Run: `20261204-refill-1115-paletteentries-shared`.

No defect reproduced. Added `test/test-paletteentries-shared-output.js`;
production handlers remained read-only and foreign work was preserved.

Existing `test-gdi-straddled-out-structs.js` calls WAT handlers directly and
checks sparse-page boundaries; `test-wat-gdi-palette.js` checks palette state
through WAT exports. `test-animate-palette-input-mapping.cjs` uses public x86
calls but reads GetPaletteEntries into a linear allocation. None supplies
GetPaletteEntries with an actual HeapCreate/HeapAlloc HEAP_SHARED allocation.

The independent contract is the documented requested logical palette range
and PALETTEENTRY layout: red, green, blue, flags, one byte each.
Sources: [GetPaletteEntries](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getpaletteentries),
[PALETTEENTRY](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-paletteentry).
The authored LOGPALETTE has version 0x0300 and five distinct RGB entries.
Start 1, count 3 must return 3 and these literal bytes:
`11 2b 5b 00 7f 13 e9 01 c9 53 25 04`.
The flags are zero, PC_RESERVED, and PC_NOCOLLAPSE respectively.
Expected bytes do not come from emulator output or a copied implementation.

The test loads GDI32 and resolves public exports, then executes x86 PUSH/CALL/RET
instructions through the production interpreter. HeapCreate uses HEAP_SHARED
(0x04000000); HeapAlloc obtains a 48-byte output allocation and a separate
73-byte decoy. HeapSize/HeapValidate confirm both allocations. The output starts
16 bytes into the allocation. Each linear/shared query independently checks
all 48 bytes, including all 36 bytes outside the requested array, the entire
inactive destination, decoy, and authored input. Every call checks bounded
return, stdcall ESP, argument slots, both complete unused stack ranges,
EBX/ESI/EDI/EBP, and released span state.

Cleanup deletes the palette and confirms its handle is retired, frees both
shared blocks, destroys the heap, unloads GDI32 through the public DLL unload
service, and frees every fixture allocation, including generated x86 code.
The kernel module handle was borrowed with GetModuleHandleA.

Validation: the focused regression passed on retained baseline module
`5896805d55a5f8551ec0e57c9e4b3009b26af8c7f1b87c6b689eec987487c9e7`
and final module
`08e28b647fe52aea8e3af8745962a875fd9a1fcdc8af56dee1c0eb0bb5e76231`.
Each execution made 31 public x86 calls including cleanup and passed both
readbacks. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed;
its wall-time budget warning was nonfatal. No performance claim is made.
All 16 checked palette/heap/span functions and the shared-heap host import
matched HEAD despite unrelated dirty source in this shared checkout.
Of 152 compiler inputs, 151 still matched at evidence capture; the unrelated
`09a5b-handlers-window-late.wat` changed after compilation. The retained module
and compiler facts identify what was actually tested. No repair or handler
ownership was needed.

Evidence is in `scratch/runs/20261204-refill-1115-paletteentries-shared/`:
focused/build logs, finite native-supervisor receipts, retained modules and
compiler facts, target-function hashes, relevant Git diff, module binary diff,
and owned-file patches. Only the new test and this note are intended for commit.
No game, browser, Wine reference, remote box, or worker was launched.
