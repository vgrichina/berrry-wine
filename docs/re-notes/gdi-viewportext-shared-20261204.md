# GetViewportExtEx allocated shared SIZE output

Run: `20261204-refill-1036-gdi-viewportext-shared`.

This fixture covers emulator GDI rendering compatibility. Coverage was searched
first: `test-gdi-extent-validation.cjs`, `test-gdi-fixed-extents.cjs` and
`test-gdi-fixed-scale.cjs` cover signed extents and direct/split sparse output
through WAT dispatch helpers. Other rendering tests query default extents.
None covers allocated HEAP_SHARED output through compiled x86.

`test/test-gdi-viewportext-shared.js` loads an authored PE and resolves the GDI
exports with public LoadLibraryA/GetProcAddress. It executes x86 PUSH/CALL/RET
sequences against the ordinary compiled module without injected WAT handlers.
One compatible DC enters MM_ANISOTROPIC (8), with window extents `(37, -91)`
and viewport extents `(-12345, 67890)` set through public APIs with NULL optional
old-SIZE outputs. Every setup call must succeed and GetMapMode must return 8.

GetViewportExtEx writes one SIZE into each of two independent 40-byte buffers:
a linear control and a public HeapCreate(HEAP_SHARED)/HeapAlloc allocation.
The independent signed LONG byte oracle is `c7cfffff32090100`, not another
getter or internal DC state. Both outputs must match it and each other.
Every byte of the 16-byte prefix and suffix is checked, together with the other
output allocation and an unrelated allocation. HeapSize/HeapValidate establish
the allocated shared storage, and HeapValidate checks it again after output.

Every public x86 call checks bounded return, stdcall ESP, argument/stack guards,
EBX/ESI/EDI/EBP and released guest spans. Cleanup runs on failures too: DeleteDC,
HeapFree, HeapDestroy, FreeLibrary (including its public unload yield), and
guest_free for every fixture allocation. The passing baseline makes 32 public
calls including cleanup, with two SIZE readbacks and zero span overflow.

Production remains read-only; no defect was found. The mandatory locked build
and focused rerun are retained with module hashes and source evidence in the
run directory. The first build stopped at the ESP gate during another owner's
GetFileAttributesExA/W implementation; its failed receipt is retained. That
owner repaired the handlers and export gates before the build retry. This is
a focused API regression, not a game-playability claim.

Command: `node test/test-gdi-viewportext-shared.js [module.wasm]`.
Evidence: `scratch/runs/20261204-refill-1036-gdi-viewportext-shared/`.
No worker, Wine reference, game/browser route, deployment or Boat box was used.
Final box ID, state, expiry and stop receipt are null.
