# IDirectSound3DListener GetOrientation shared outputs

Run: `20261204-refill-1212-ds3d-listener-orientation-shared`.

No defect reproduced. Production remained read-only; no handler ownership was
claimed. Existing listener vtable, listener GetAllParameters/shared, deferred
position, and buffer cone-orientation tests did not cover this specific getter
with two allocated shared outputs. The new test uses GetOrientation itself.

`test/test-ds3d-listener-orientation-shared-output.js` loads an authored PE only
to initialize the emulator process. Published DLL exports and COM vtable thunks
execute through compiled x86. One 16-byte mono PCM buffer and one primary
CTRL3D listener are created. No Play or audio clock is called; the unplayed
buffer never creates its lazy host voice.

One immediate SetOrientation supplies front `(1,0,0)`, top `(0,1,0)`. Slot 6
GetOrientation first receives two linear outputs, then two outputs allocated by
public HeapCreate(HEAP_SHARED)/HeapAlloc calls. Each returns DS_OK and the six
independent IEEE754 literals, front `0000803f0000000000000000` and top
`000000000000803f00000000`. There are exactly two queries, no mixed-pointer
matrix, and no AllParameters oracle.

Both runs check each complete 64-byte output allocation, both inactive
allocations, a 73-byte shared decoy, full format/descriptor/IID allocations,
the COM output tail, the complete 4096-byte call stack, stdcall cleanup,
nonvolatile registers, zero retained/overflowed spans, unchanged listener
state, and COM/heap/DLL/guest/audio cleanup. Each successful focused run makes
45 public x86 calls with zero audio/clock calls.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the new case and original listener GetAllParameters shared test passed on the
retained normal module. The same new case passed with committed WAT and 19
dirty host/JSON paths restored in memory from
`b066b8b2694a9d76981a2d02c0d66a5cc091a1aa`. This establishes independence from
foreign WIP without editing it. The isolated module SHA256 is
`a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.

Limits: the initial fixture incorrectly expected one host voice and stopped
before querying; its cleanup passed and its failed scope is retained. The
normal module SHA256 is
`7eb394088e1e50df505d5ef81655e5be6de117aba3316ae52312124917e4ae5a`;
151 of 152 captured compiler-input hashes matched the subsequent tree, with
concurrent drift in `09a8-handlers-directx.wat`. Its full source provenance is
therefore not claimed. The exact getter, setter and vector helper matched
committed source. Committed-source isolation is the independent result.
This is an emulator compatibility assertion, not a Windows reference run,
device/audio-output test, timing test, or broader DirectSound qualification.
No boxes, workers, game/browser routes, deployment, or Wine reference were used.
