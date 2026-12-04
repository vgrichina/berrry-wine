# DirectSound3D GetConeAngles allocated shared outputs — 2026-12-04

No defect reproduced. Production remained read-only; no function ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Before authoring, searched the DirectSound and DS3D tests for GetConeAngles,
ConeAngles and slot-4 calls. Existing actual-HEAP_SHARED GetAllParameters
coverage checks the cone fields within a structure, but never calls this
specific two-output getter. Active GetConeOrientation/GetPosition and deferred
3D work was preserved.

`test/test-ds3d-coneangles-shared-output.js` loads an authored PE process and
resolves DirectSoundCreate through public LoadLibraryA/GetProcAddress. It creates
one stopped 16-byte mono PCM CTRL3D secondary buffer (8000 Hz, 16 bits), queries
IDirectSound3DBuffer, and calls public compiled-x86 COM slot 13 once with
SetConeAngles(60, 120, DS3D_IMMEDIATE). Slot 4 then receives two distinct actual
HeapCreate(HEAP_SHARED)/HeapAlloc outputs, followed by two distinct linear
outputs. Both return DS_OK and independent literal DWORD values 60 and 120.
There are exactly two getter calls per execution, without mixed/null cases.

Each output is surrounded by guards in its own 64-byte allocation. Assertions
compare both complete active allocations, both complete inactive allocations,
an unrelated 73-byte shared allocation, and complete guarded format, descriptor
and IID inputs. Every public call checks the full 4096-byte stack, exact stdcall
cleanup, EBX/EBP/ESI/EDI, zero span cursor and zero span overflow. The fixture
checks inactive voice state and unchanged active/pending spatial state, never
calls Play or advances the clock, and rejects audio playback/clock imports.
Cleanup checks interface/buffer/device releases, all shared frees, heap destroy,
DLL unloads, guest frees, zero voices/timers/worklet slots and zero audio calls.

Validation in `scratch/runs/20261204-refill-1207-ds3d-coneangles-shared/`:

- Mandatory `bash tools/build.sh` under `/tmp/wine-build.lock`: PASS. Captured
  both shipped modules while holding the lock; all 152 compiler-input hashes
  matched their source files at capture. Exact tested modules, compiler facts,
  commit and relevant binary source diff are retained.
- Canonical and compatibility modules: each PASS, 43 public compiled-x86 calls,
  two getters, literal [60,120], full guards/ABI/spans/cleanup, zero audio calls.
- Existing `test/test-directsound3d-allparams-shared.js` on the retained
  canonical module: PASS, 16 compiled-x86 calls, guarded shared/linear structure
  and cleanup. The loader's calc.exe is initialized only, never executed.
- Independence check: compiled all 152 WAT inputs from commit
  `1e00ccf93ba57ab3b94a600d7a9b08389235bfec` in memory, then loaded the harness,
  fixture helper and all required `lib/` JS/JSON modules from that same commit
  through an in-memory loader. The new test passes unchanged, 43 calls and
  two getters. Input hashes and the exact module are retained; no source tree
  was copied or edited.

This establishes only the requested GetConeAngles output behavior on these
fixtures. It does not establish native Windows reference behavior, deferred
cone semantics, playback or game compatibility. An initial optional tier-check
command named a nonexistent `tools/check-test-tiers.js`; the actual full build
includes and passed the tier gate. No runtime failed. No boxes were created
(box ID/state/expiry/create/stop receipt are null).

Recovery uses the recorded Git commits, retained source diff, own new-file
patches and test module hashes in the run folder. Evidence is ignored and does
not belong in Git. Each supervised process scope closed without tracked leaks;
the run records sampled free disk and the task's size against the 48 MiB bound.
