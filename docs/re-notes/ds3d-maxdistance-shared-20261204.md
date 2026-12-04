# DirectSound3D GetMaxDistance shared output — 2026-12-04

No defect reproduced. Production remained read-only; no handler ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Before authoring, searched existing DirectSound/DS3D tests for GetMaxDistance
and MaxDistance. The existing actual-HEAP_SHARED GetAllParameters test checks
the default maximum-distance field inside a structure, but does not exercise
this specific getter after immediate SetMaxDistance(37.5). No equivalent case
was found. Neighboring shared-output and deferred-3D WIP was preserved.

`test/test-ds3d-maxdistance-shared-output.js` loads an authored PE process and
resolves DirectSoundCreate through public LoadLibraryA/GetProcAddress. It
creates one stopped 16-byte mono PCM CTRL3D secondary buffer (8000 Hz, 16 bits),
queries IDirectSound3DBuffer, and calls public compiled-x86 COM slot 17 once
with literal FLOAT 37.5 (`0x42160000`) and DS3D_IMMEDIATE. Slot 8 then receives
one linear output and one actual HeapCreate(HEAP_SHARED)/HeapAlloc output.
Both return DS_OK and independently specified bytes `00001642`, also decoded
as literal FLOAT 37.5. There are exactly two getter calls per execution.

Checks cover full 64-byte active/inactive output allocations, an unrelated
73-byte shared allocation, guarded 48-byte format/descriptor/IID inputs,
the complete 4096-byte stack and 128-byte authored code allocation, stdcall
cleanup, EBX/EBP/ESI/EDI, zero borrowed spans/overflow, unchanged active/pending
spatial state and inactive voice state. No Play or clock is used. Playback,
stream-write and clock callbacks throw if invoked. Cleanup checks COM releases,
shared frees, heap destruction, DLL unloading, guest frees and zero remaining
voices/timers/worklet slots. Audio callback count is zero.

Evidence: `scratch/runs/20261204-refill-1212-ds3d-maxdistance-shared/`.

- Mandatory `bash tools/build.sh` under `/tmp/wine-build.lock`: PASS, with a
  wall-time budget warning. Both exact tested modules and compiler facts were
  captured while holding the lock, with Git identity and relevant binary diff.
- Canonical and compatibility modules: each PASS, 38 public compiled-x86 calls,
  two getters, literal FLOAT 37.5, complete guards/ABI/spans/cleanup.
- Existing `test/test-directsound3d-allparams-shared.js` on the retained canonical
  module: PASS, 16 x86 calls. Its calc.exe loader is initialized, never executed.
- Independent readiness: compiled all 152 WAT inputs from recorded committed
  HEAD in memory, then loaded required lib JS/JSON, the render harness and PE
  helper from that commit with an in-memory loader. The new test passes unchanged,
  38 calls and two getters. Exact module and input identities are retained.
- GetMaxDistance and SetMaxDistance handlers match committed HEAD. The nine
  relevant files hashed before and after the locked build remained identical.
  A later full compiler-input comparison matched 150/152 files; unrelated
  `09a-handlers4-late.wat` and `09a0b-handlers-base-late.wat` had changed by then.
  This does not claim a complete recoverable snapshot of concurrent source WIP
  or a sealed identity for every current-tree host dependency.

This establishes only the requested immediate maximum-distance output case;
native Windows behavior, deferred semantics, playback and gameplay are outside
the case. No runtime failed. An optional discovery command referenced absent
`tools/check-test-tiers.js`; the actual full build passed its test-manifest gate.
An early build-log read occurred before the queued build began. No boxes were
created: box ID/state/expiry/create/stop receipt are null.

Recovery uses Git, the retained relevant diff, reverse-checked owned new-file
patches and exact module hashes. Evidence stays ignored. Finite supervised
scopes closed without tracked leaks. Task evidence stays below 24 MiB, the
1212 batch below 240 MiB, and sampled actual /home free space above 6 GiB.
