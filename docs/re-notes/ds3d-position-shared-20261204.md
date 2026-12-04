# DirectSound3D GetPosition allocated shared output, 2026-12-04

No defect reproduced. Production remained read-only; active GetConeOrientation
and deferred-3D work was preserved.

Existing coverage was inspected before authoring: the shared-position test uses
IDirectSoundBuffer playback cursors, the shared DS3DBUFFER test calls
GetAllParameters, and the deferred-position test uses linear GetPosition output.
None exercises this exact getter into an actual allocated shared D3DVECTOR.

`test/test-ds3d-position-shared-output.js` generates a tiny PE and resolves public
kernel32/dsound exports. It creates one 16-byte mono PCM8000 CTRL3D secondary
buffer, queries IDirectSound3DBuffer, and calls immediate SetPosition once with
literal IEEE-754 arguments `(1.25, -2.5, 3.75)`. Published COM vtable slot 10 is
called by compiled x86 for GetPosition, once into linear output and once into
HeapCreate(HEAP_SHARED)/HeapAlloc output. Both must independently equal the
12 literal bytes `0000a03f000020c000007040`; GetAllParameters is not used.

Both final modules passed 38 public x86 calls and two position queries each.
Checks cover HRESULT, the entire 64-byte active and inactive allocations,
an unrelated 73-byte shared allocation, full 48-byte format/descriptor/IID
allocations, all 4096 stack bytes, exact stdcall cleanup, EBX/EBP/ESI/EDI,
zero retained spans and zero span overflows. AddRef/Release checks and final
cleanup cover the 3D interface, buffer, device, shared allocations/heap,
DLL references and all fixture guest allocations. No Play is called;
playback and audio-clock callbacks throw if accessed. Their count stayed zero,
and final voice, notification timer and worklet-slot counts were empty.

The mandatory locked build passed (wall-time warning only); the original
`test/test-directsound3d-allparams-shared.js` passed against the same captured
canonical module. An additional in-memory HEAD-only WAT build with HEAD host
JavaScript passed this new test, establishing independence from foreign WIP.
That isolation uses the recorded HEAD commit, not a copied checkout.

Evidence: `scratch/runs/20261204-refill-1206-ds3d-position-shared/` contains the
exact tested modules, compiler-input hashes, relevant binary source diff,
owned new-file patches, logs, finite process scopes and final `result.json`.
Canonical SHA-256: `7eb394088e1e50df505d5ef81655e5be6de117aba3316ae52312124917e4ae5a`.
Compatibility SHA-256: `5eaa1be4b5877678e10a13a712323053b77645ad4da64dc4be9f8803db5208c4`.

The initial fixture failed because it prohibited voice_open, which 3D
QueryInterface needs even without playback; its cleanup assertion reported
the unexpected callback count and obscured the original throw. That failed
process exited, and its log is retained. The corrected fixture permits the
production inactive voice allocation while still prohibiting playback and
clock access; all subsequent fresh process scopes passed. No emulator defect
or native Windows reference behavior is inferred from that fixture failure.
This task makes no deferred-state, audible-output, playback, invalid-pointer,
NULL-output or other getter claim. No boxes were created: box ID, state,
expiry and stop receipt are null.
