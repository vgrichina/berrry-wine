# GetBitmapBits shared destination, 2026-12-04

Run: `20261204-refill-gdi-shared-bitmap-readback`.

Existing coverage was checked first: `test-create-mapped-bitmap.js`,
`test-wat-gdi-public-bitmap-region.js`, `test-gdi-bitmap-bits-span.cjs`,
`test-gdi-bitmap-indirect-span.cjs`, and the GetDIBits tests cover bitmap
mapping, sparse destinations, formats, and readback. None allocates a
HEAP_SHARED GetBitmapBits destination.

The new `test/test-gdi-shared-bitmap-readback.js` uses a generated tiny PE
loader and authored x86 calls through public LoadLibrary/GetProcAddress GDI
and kernel32 thunks. Its 3-by-2 32bpp bitmap has six distinct literal pixels.
Independent process-linear and publicly allocated HEAP_SHARED outputs each
request 0, 1, 23, 24, and 40 bytes. All ten calls return the exact supported
LONG byte count and preserve every unwritten byte and allocation guard.
The checks also cover source immutability, stdcall stack/argument guards,
nonvolatile registers, released span scratch, deselection before readback,
bitmap/DC deletion, shared allocation/heap destruction, and guest allocations.
GetBitmapBits returns LONG, so no HRESULT expectation is imposed.

Final fixture: 37 public calls, ten readbacks, all checks pass. The mapped
bitmap control, original 120-case/1,810-call bitmap span test, indexed-color
GetDIBits control, and mandatory locked full build also pass. An intermediate
fixture completed all readbacks but failed its DLL cleanup because the
authored harness did not service FreeLibrary's host yield. That process scope
was closed and its failure retained. A fresh run using the existing
serviceDllUnload host routine passes cleanup and releases the DLL reference.

Both baseline destinations pass. The existing handler rejects a non-affine
span with NULL_SENTINEL, allocates invocation-owned temporary storage, and
uses gl8/gs8 to gather/scatter the clamped byte count. Those scalar helpers
already route shared addresses to the heap authority. No production repair
is justified. DIB formats, font rasterization, selected-font/bitmap lifetime
guards, and union-gate pins are unchanged.

Reproduce after `flock /tmp/wine-build.lock bash tools/build.sh`:
`node test/test-gdi-shared-bitmap-readback.js [MODULE.wasm]`, under a free
emulator slot and finite native supervision. The module argument defaults
to the normal build; the test has no dependency on retained run artifacts.
