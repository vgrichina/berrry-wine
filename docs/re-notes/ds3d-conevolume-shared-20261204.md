# DirectSound3D GetConeOutsideVolume shared output — 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Inspected the existing deferred-cone, shared GetAllParameters, and individual
DS3D getter tests before authoring. They do not directly check this getter after
an immediate -2400 setting against an allocated shared-heap output.

`test/test-ds3d-conevolume-shared-output.js` initializes an authored PE process,
resolves DirectSoundCreate through public LoadLibraryA/GetProcAddress, and
creates one stopped 16-byte mono PCM CTRL3D buffer. Public QueryInterface obtains
IDirectSound3DBuffer. Compiled x86 calls SetConeOutsideVolume slot 15 with
literal -2400 and DS3D_IMMEDIATE=0, then GetConeOutsideVolume slot 6 into a
linear allocation and an actual HeapCreate(HEAP_SHARED)/HeapAlloc allocation.
Each independently equals literal signed LONG -2400 (`a0f6ffff`) with DS_OK.
There is no Play, clock advancement, or broader case matrix.

Checks cover complete 64-byte active and inactive allocations, a separate
73-byte shared allocation, guarded 48-byte PCM/descriptor/IID inputs, and the
interface-output allocation. Every public call checks the complete 4096-byte
stack and 128-byte caller-code allocations, exact stdcall cleanup, nonvolatile
registers, and zero span cursor/overflow. Getters preserve active/pending spatial
state and the stopped voice. Cleanup releases COM references, shared allocations,
heap, DLLs and guest allocations, with zero voices, notification timers, worklet
slots, playback or clock calls remaining.

Evidence: `scratch/runs/20261204-refill-1226-ds3d-conevolume-shared/`.

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS, with a
  wall-time warning. Capture under the same lock matched all 152 compiler inputs.
  Exact canonical/compatibility modules, compressed compiler facts, Git identity
  and relevant binary source diff are retained.
- Canonical and compatibility modules: each PASS, 38 public compiled-x86 calls,
  two direct getter queries, full guards/ABI/spans/cleanup, zero audio calls.
- Independence: the same new test passes with the existing retained committed
  WAT module from `20983c83c7e248d22aa6c4821014df211b82cecd` and host JS/JSON,
  render harness and authored fixture helper loaded from that commit in memory.
  The module is referenced at its existing retained location without copying it;
  its SHA-256 is `a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.
- Original `test/test-directsound3d-allparams-shared.js`: PASS, 16 public x86
  calls with guarded output and cleanup. It initializes retained calc.exe without
  executing the application; the new test uses an authored PE instead.
- Two isolation-runner path errors stopped before emulator initialization
  (missing metadata, then missing module). Their failed scopes and logs remain;
  the corrected fresh scope passed. No emulator runtime failed.

All seven supervised scopes closed without tracked leaks. Emulator runs used a
global slot lock and did not wait for the build lock. Sampled /home free space
exceeded 6 GiB; task evidence stayed below 12 MiB and the refill aggregate below
108 MiB. Owned new-file patches provide recovery alongside Git and source diffs.
This establishes only the requested immediate getter behavior, without a native
Windows reference, deferred-setting, playback or game-compatibility claim.
No boxes were created: box ID/state/expiry/create/stop receipt are null.
