# DirectSound3D GetMinDistance shared output — 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Before authoring, searched existing DirectSound/DS3D tests for GetMinDistance,
SetMinDistance and equivalent specific getter calls. Existing shared
GetAllParameters coverage checks the default minimum distance within a structure;
it does not cover this specific getter after an immediate setter. Neighboring
getter and deferred-state work was preserved.

`test/test-ds3d-mindistance-shared-output.js` initializes an authored PE process,
resolves public DLL exports, creates one stopped 16-byte mono PCM CTRL3D buffer
(8000 Hz, 16 bits), and queries IDirectSound3DBuffer. Published compiled-x86 COM
slot 17 sets literal FLOAT 2.5 with DS3D_IMMEDIATE. Slot 8 then gets the distance
once into a linear allocation and once into actual
HeapCreate(HEAP_SHARED)/HeapAlloc storage. Each independently returns DS_OK and
the exact four literal little-endian bytes `00002040`. No AllParameters call
substitutes for the requested getter; there is no mixed/null matrix.

Assertions cover complete 64-byte active and inactive output allocations, an
unrelated 73-byte shared allocation, and complete guarded format, descriptor and
IID allocations. Every public call checks the full 4096-byte stack, exact stdcall
cleanup, EBX/EBP/ESI/EDI and zero span cursor/overflow. The voice stays inactive;
getters preserve complete active/pending spatial state. Play and clock calls are
forbidden. Cleanup checks all COM releases, shared frees, heap destruction, DLL
unloads and guest frees, with no remaining voices, timers or worklet slots.

Evidence: `scratch/runs/20261204-refill-1212-ds3d-mindistance-shared/`.
The committed-source isolation compiles all 152 WAT inputs from
`20983c83c7e248d22aa6c4821014df211b82cecd` in memory and loads required harness,
fixture and host JS/JSON modules from that same commit through an in-memory
loader. The unchanged new test passes: 38 public calls, exactly two getters,
full guards/ABI/spans/cleanup, zero audio calls. Existing
`test/test-directsound3d-allparams-shared.js` also passes on the retained
isolation module: 16 compiled-x86 calls and cleanup. It only initializes its
existing calc.exe loader fixture, never executes the application.

The mandatory locked full build passed (wall-time warning only). Its initial
capture failed the post-build input-hash consistency assertion after concurrent
foreign edits; the build itself exited zero. An early isolation launch failed
before execution because compilation had not yet written its metadata. Both
failures are retained; the fresh isolation execution passed. A later capture-only
scope timed out waiting 90 seconds for the shared build lock; it never executed.
No current mixed-WIP canonical/compatibility module is claimed as tested. The
exact tested committed-source module, compiler input hashes, relevant source
diffs, own new-file patches and supervision receipts are retained.

This establishes only the requested immediate GetMinDistance output behavior.
It does not establish native Windows reference behavior, deferred semantics,
playback or game compatibility. No Wine, game/browser route, deployment or box
was used. Box ID/state/expiry/create/stop receipt are null.
