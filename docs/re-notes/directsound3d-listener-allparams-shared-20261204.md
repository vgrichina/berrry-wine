# Public shared-heap DS3DLISTENER output

Run: `20261204-refill-1016-directsound3d-listener-allparams-shared`.

`test/test-directsound3d-listener-allparams-shared.js` covers emulator guest
positional-audio compatibility through compiled x86 public COM calls. The search
found no equivalent allocated `HEAP_SHARED` coverage: `test-directsound3d-listener.js`
uses private handlers, `test-directsound-listener-deferred-position.js` checks
deferred position using ordinary allocations, and
`test-directsound3d-allparams-shared.js` covers the distinct DS3DBUFFER layout.

The fixture creates one primary CTRL3D buffer, queries its listener, and authors
one immediate position `(1.25, -2.5, 3.75)` and velocity `(-4.5, 6.25, -8.75)`.
GetAllParameters writes a complete 64-byte DS3DLISTENER into an ordinary linear
control and an actual HeapCreate(HEAP_SHARED)/HeapAlloc allocation. Independent
literal expectations check dwSize, both vectors, front/top orientation, and all
three factors. Untouched fields pin emulator defaults; they do not establish
native initial state. Every byte of both 16-byte redzones is checked, together
with the unchanged descriptor and IID. Shared output must also match the control.

All 16 public x86 calls check HRESULT, BOOL, handle/size, or Release count as
applicable, stdcall stack restoration, EBX/EBP/ESI/EDI preservation, and zero
outstanding/overflowed guest spans. Cleanup frees the shared allocation, destroys
the heap, releases listener/primary/device, frees every fixture guest allocation,
and checks that voices and the notification timer are gone.

The retained baseline and final full-build module pass. A committed-source and
committed-audio run also passes, demonstrating independence from foreign pending
deferred work. The mandatory locked build passes. No production change is needed;
listener/buffer deferred behavior and audio code remain owned by their workers.
This test makes no playback, device, timing, audibility, or native-reference claim.

Evidence includes exact relevant Git diffs, new-file patches, module hashes and
retained modules, focused output, finite supervision receipts, and publication
and resource-closure records. One early launcher failed to resolve its supervisor
module before starting any child; its log is retained separately.
The first build-lock wait reached its finite deadline before starting the build
(only the flock PID was tracked); a fresh bounded build scope completed afterward.
