# Listener GetDopplerFactor shared output

Run: `20261204-refill-1226-ds3d-listener-doppler-shared`.

No defect reproduced in the bounded runtime check. Production stayed read-only;
no handler ownership was claimed. Existing aggregate listener/shared and
orientation tests did not cover GetDopplerFactor itself after immediate 1.5.

The new `test/test-ds3d-listener-doppler-shared-output.js` initializes an
authored PE process, resolves published DLL exports, and calls COM vtable
thunks through compiled x86. It creates only one primary CTRL3D buffer and its
listener. Slot 12 sets FLOAT 1.5 with DS3D_IMMEDIATE=0; slot 5 then receives a
linear output followed by an actual public HeapCreate(HEAP_SHARED)/HeapAlloc
output. Both return DS_OK and independent literal IEEE754 bytes `0000c03f`.
There are exactly two getter queries and 38 public x86 calls per focused run.
No Play or audio clock is called, and no host voice is created.

Checks cover complete active/inactive 64-byte allocations, a 73-byte shared
decoy, full 48-byte descriptor/IID allocations, the 32-byte COM output,
4096-byte stack and 128-byte caller allocation, stdcall cleanup, nonvolatile
registers, zero retained/overflowed spans, unchanged listener/pending state,
and COM/shared heap/DLL/guest/audio cleanup.

The final focused fixture passed using the existing retained committed-WAT
module SHA256 `a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`
from `20261204-refill-1212-ds3d-listener-orientation-shared/head.wasm`.
Its existing host-isolation preload restores 19 dirty tracked host/JSON paths
in memory from commit `b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`.
The exact getter and setter match that committed source. The original listener
GetAllParameters shared test also passed on that module (16 x86 calls).
The module is referenced without a redundant copy; recovery and hashes are
recorded in the run's isolation reference and the original retained run.

The mandatory locked build did **not** complete. Two finite lock-wait scopes
were terminated by the 6 GiB disk guard, sampling 6,420,418,560 and
6,437,249,024 free bytes respectively. Neither produced build output; both
closed with no tracked leaks. Free space subsequently recovered. The task
cannot claim continuous 6 GiB headroom on this shared box. An initial metadata
comparison also exceeded Node's default git-output buffer; the comparison
completed with an explicit finite buffer, without changing production.

Because the required build prerequisite is unavailable within this bounded
task, the new test remains uncommitted in the shared tree with a reverse-checked
patch in evidence. Only this independent investigation note is published.
This establishes the narrow result on the named retained module, not a fresh
current-tree build result, native Windows behavior, audibility, timing, browser
gameplay, or broader DirectSound qualification. No workers, boxes, Wine,
game/browser boots, deployment, media copies, or production changes were used.
