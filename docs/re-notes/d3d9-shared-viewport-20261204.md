# Allocated shared-heap D3D9 viewport buffers

Run: `20261204-refill-d3d9-shared-viewport`.

The existing `test/test-d3d9-viewport-stateblock.js` checks private guest
buffers and invalid pointers. Commit `8b74e8535` correctly changed its reserved
shared-heap address to unmapped `0x90000000`; this task leaves it unchanged.
Shared WebAssembly linear memory alone is not shared guest heap coverage.

The new `test/test-d3d9-shared-viewport.js` loads the existing calc PE only as
an interpreter loader, creates an ordinary Device9 through public x86 thunks,
and obtains two 40-byte allocations using public `HeapCreate(HEAP_SHARED)`
and `HeapAlloc`. `HeapSize` and `HeapValidate` establish live ownership before
any viewport access. Neither buffer is a manufactured reserved pointer.

One fixture checks SetViewport/GetViewport, Begin/EndStateBlock, Apply and
Capture. The exact six DWORD values are `[4,6,100,80,0x3e800000,0x3f400000]`
and `[10,20,200,180,0,0x3f800000]`. Each buffer has eight untouched bytes
before and after its 24-byte viewport. It checks input immutability, caller
reuse after recording, live getters during recording, HRESULTs, stdcall ESP,
EBX/EBP/ESI/EDI, scratch release and final COM/heap cleanup.

The unmodified module traps with `ESHAREDHEAP_LINEAR_ACCESS` at the first
allocated shared SetViewport. `$d3d9_viewport` used `$d3d9_state_bytes`, whose
linear translation cannot represent authority-owned shared heap storage.
The repair is confined to that helper: shared buffers use checked guest-span
gather/writeback, and all gathered input fields are released before validation
returns or stateblock recording. Private buffers retain their validation.
The authority still rejects unallocated storage; range membership alone does
not establish allocation validity. No drawing or renderer behavior is changed.

Evidence retains the baseline failure, focused/build logs, supervision
receipts, tested module identity, exact repair diff and new-file patches.

Run the regression after the normal build with
`node test/test-d3d9-shared-viewport.js` (an optional first argument selects a
retained module). The first candidate passes 32 public calls with both
allocations released and zero guest-span scratch bytes at every API return.
The original viewport/scissor stateblock fixture, target viewport reset fixture,
and viewport triangle pixel fixture also pass. Early build attempts encountered
foreign callback-review and GDI attribution edits; their failure logs are retained.
The final mandatory locked full build passes, and the new public fixture also
passes against its retained `built.wasm` module. This is API/state evidence,
not a browser rendering or performance claim.
