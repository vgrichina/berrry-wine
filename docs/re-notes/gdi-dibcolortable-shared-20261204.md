# GetDIBColorTable allocated shared output

Run: `20261204-refill-1016-gdi-dibcolortable-shared`.

Emulator guest compatibility only. Existing `test-gdi-dib-color-table-span.cjs`
exercises public linear and sparse VirtualAlloc outputs; the raster handler unit
test calls a private export. Neither allocates a HEAP_SHARED output. The new
`test/test-gdi-dibcolortable-shared.js` covers that distinct authority path.

One authored top-down 3×2, 8-bit BI_RGB DIB section has eight asymmetric literal
BGR0 palette entries. After selecting it into one memory DC, public compiled
x86 calls request three entries starting at index 2 into independent linear and
HeapAlloc destinations. Both must return UINT 3 and the literal bytes
`67a14500efb42900b7318200`. Every byte of each 44-byte allocation is checked,
including the 16-byte prefix and suffix guards. BITMAPINFO stays unchanged;
CreateDIBSection's pixel pointer output has its own complete guards.

Every public call checks stdcall ESP, argument/stack guards, EBX/ESI/EDI/EBP,
bounded return, and zero outstanding guest spans. Cleanup restores the original
bitmap, deletes the authored bitmap and DC, frees the shared allocation,
destroys its heap, unloads the DLL, and releases all guest allocations. Cleanup
also runs if a readback assertion fails. GetDIBColorTable returns an entry count,
not HRESULT or BOOL; BOOL cleanup results are checked separately.

Both destinations passed without a production change. The locked full build
and a run against committed WAT are recorded in the run evidence. No API
availability changes, game/browser route, Windows/Wine reference, or box used.

Reproduce after `flock /tmp/wine-build.lock bash tools/build.sh` using a free
emulator slot and finite `tools/native-supervise.cjs` scope:
`node test/test-gdi-dibcolortable-shared.js [module.wasm]`.
