# DirectSound3D GetMode shared output — 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Before authoring, searched existing DirectSound/DS3D tests for GetMode, SetMode
and equivalent slot calls. GetAllParameters coverage checks the default mode
within a structure, but does not call this specific getter after an immediate
HEADRELATIVE setting. Other agents' getter and deferred-setting work was preserved.

`test/test-ds3d-mode-shared-output.js` initializes an authored PE process, resolves
DirectSoundCreate through public LoadLibraryA/GetProcAddress, and creates one
stopped 16-byte mono PCM CTRL3D secondary buffer (8000 Hz, 16 bits). Public
QueryInterface obtains IDirectSound3DBuffer. Compiled x86 calls SetMode through
slot 18 once with literal HEADRELATIVE=1 and DS3D_IMMEDIATE=0. GetMode slot 9 is
then called once into a linear allocation and once into an actual
HeapCreate(HEAP_SHARED)/HeapAlloc allocation. Each result must independently
equal literal DWORD 1 (`01000000`) with DS_OK. There is no AllParameters
substitute, playback, clock advancement, or broader case matrix.

Assertions compare complete 64-byte active and inactive output allocations,
an unrelated 73-byte shared allocation, guarded 48-byte PCM/descriptor/IID
inputs, and the unchanged interface-output allocation. Every public call checks
the complete 4096-byte stack and 128-byte caller-code allocations, exact stdcall
cleanup, EBX/EBP/ESI/EDI, and zero span cursor/overflow. Getters preserve full
active/pending spatial state and stopped voice state. Playback/stream/clock
hooks reject unexpected calls. Cleanup checks all COM releases, shared frees,
heap destruction, DLL unloads, guest frees, voices, timers, and worklet slots.

Evidence is in `scratch/runs/20261204-refill-1212-ds3d-mode-shared/`.

- Mandatory `bash tools/build.sh` under `/tmp/wine-build.lock`: PASS. Both
  shipped modules were retained while holding the lock; all 152 compiler-input
  hashes matched source at capture. Exact tested modules, compiler facts,
  commit and relevant binary source diff are retained.
- Canonical and compatibility modules: each PASS, 38 public compiled-x86 calls,
  two exact GetMode queries, literal DWORD 1 in both allocations, full guards,
  ABI, spans and cleanup, zero playback/clock calls.
- Existing `test/test-directsound3d-allparams-shared.js` on the retained
  canonical module: PASS, 16 compiled-x86 calls, guarded structure and cleanup.
  This is an additional original regression check; the new test directly calls
  GetMode. The original fixture initializes calc.exe without executing it.
- Independence: all 152 WAT inputs from commit
  `20983c83c7e248d22aa6c4821014df211b82cecd` were compiled in memory. The
  harness, fixture helper, and required host `lib/` JS/JSON modules were loaded
  from that same commit through an in-memory loader. The new test passes
  unchanged: 38 calls, two GetMode queries, full guards and cleanup. Exact
  module and input hashes are retained. No source tree was copied or edited.

All six finite supervised process scopes exited successfully without tracked
leaks. Emulator executions acquired one of the three global weighted slots and
released it at exit; no emulator slot was held while waiting for the build lock.
The recorded sampled minimum free disk exceeded 6 GiB; evidence remained below
the task's 24 MiB bound and the batch's 240 MiB bound. No runtime failed.

This establishes only the requested immediate GetMode output behavior. It does
not establish native Windows reference behavior, deferred semantics, playback,
or game compatibility. No boxes were created: box ID/state/expiry/create/stop
receipt are null. Recovery uses recorded Git commits, relevant binary source
diffs, owned new-file patches, and exact tested module hashes; evidence stays
outside Git.
