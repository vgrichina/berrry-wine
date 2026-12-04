# IDirectDrawPalette GetEntries: allocated shared output

Run: `20261204-refill-1202-directdraw-palette-shared` in ignored `scratch/runs/`.
This is Windows 98 emulator game/API compatibility work. No real user input,
game binary, Wine reference, browser, rendering, or GDI palette helper is used
by the authored fixture.

Inspection found existing `test-directdraw-palette-format.js` and
`test-directdraw-getpalette-output.js` coverage through direct WAT handler
wrappers and linear output, but no equivalent published compiled-x86
GetEntries query into an actual allocated HEAP_SHARED buffer. CreatePalette
and GetEntries already exist; no prerequisite API was added.

The new fixture uses an authored PE process, LoadLibraryA/GetProcAddress,
DirectDrawCreate, and published COM thunks. It creates one DDPCAPS_4BIT
palette with sixteen fixed PALETTEENTRY values and reads start=1/count=3.
Its independent expected bytes are `13579b01e2468a0231c76d04`, including
asymmetric RGB channels and flags. The same query uses ordinary guest memory
and a public HeapCreate(HEAP_SHARED)/HeapAlloc allocation validated with
HeapSize and HeapValidate. Each query checks its entire 64-byte allocation,
the inactive 64-byte output, an unrelated 73-byte shared allocation, the full
input allocation, a 4096-byte stack, stdcall cleanup, nonvolatile registers,
and span balance. Cleanup releases both COM objects, shared allocations,
heap, acquired DLLs, and guest allocations.

Baseline: linear DD_OK with the twelve literal bytes; shared output raised
`ESHAREDHEAP_LINEAR_ACCESS` in the getter's g2w/memcpy path. Cleanup passed
even after that failure, and the finite process scope closed without leaks.

The repair changes only `handle_IDirectDrawPalette_GetEntries`: copy each
four-byte entry with gs32 from the existing palette storage. It preserves
the existing source storage, selection, return code, and stdcall epilogue.
Canonical and compatibility fixtures each pass two queries and 33 public
compiled-x86 calls with complete guards, ABI, span and resource checks.
The unchanged `test/test-directdraw-getpalette-output.js` also passes using
its separately retained, provenance-checked render-harness artifact; no
rendering is invoked by that regression.
The mandatory locked full build passes; all 152 compiler-input hashes match
the retained module captures. Exact modules, compiler facts, relevant dirty
diffs, logs, receipts, and reverse-checked repair/new-file patches are retained
in the run directory.

Scope limits: CreatePalette currently copies 1024 bytes regardless of 4-bit
caps. The fixture therefore supplies a 1056-byte guarded input allocation:
sixteen authored entries at offset 16, followed by patterned padding. This
keeps that existing prerequisite read within bounds without changing it.
No invalid parameter precedence, other palette sizes, rendering, timing, or
native Windows behavior is qualified here.

The DirectDraw/DirectSound source file contains foreign WIP. The narrow repair
and its dependent new test remain uncommitted in the shared tree; their
minimal patches are retained and reverse checked. Only this independent
investigation note is published. No test reads retained scratch evidence.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
