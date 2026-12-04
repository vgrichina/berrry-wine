# Synchronous ReadFile shared byte count

Run: `20261204-refill-0938-readfile-shared-count-output`.

`test/test-readfile-shared-count-output.js` exercises public loaded x86 imports
against an authored MiniPe image and one seven-byte task-owned in-memory save
file. No original game or host filesystem mount is required. Existing sparse
invalidation, overlapped-read and public lock/read tests did not combine a
genuinely allocated HEAP_SHARED count destination with a linear control.

The fixture calls HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate.
Each destination receives the same synchronous ReadFile sequence: three bytes,
a short four-byte read from an eight-byte request, then successful zero-byte
EOF. It checks every buffer byte, eight guard bytes on each side of the DWORD,
counts 3/4/0, exact agreement with the linear control, preserved file bytes,
stdcall stack cleanup, nonvolatile registers and released guest spans. It
closes each file and frees/destroys the shared allocation/heap.

No production defect was found. The committed filesystem scalar writer already
delegates to guest_write32, whose gs32 path respects shared-heap authority.
Foreign VFS merge, notification and snapshot work remains untouched.

Run with `node test/test-readfile-shared-count-output.js [module.wasm]`, under a
free emulator slot and a finite timeout. The default module and compatibility
module are checked in the retained run logs, along with the mandatory build.
