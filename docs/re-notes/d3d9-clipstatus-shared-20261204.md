# D3D9 clip status: missing getter prerequisite, 2026-12-04

Run: `20261204-refill-1150-d3d9-clipstatus-shared` (ignored evidence).
Purpose: Windows 98 emulator game/API compatibility; all calls execute inside
the emulated guest. No real user input, Wine reference, game boot or browser.

Existing compiled-x86 allocated-HEAP_SHARED tests cover Device9 creation
parameters, clip planes, material, lights and render state. Searching `src/`
and `test/` found no equivalent Device9 SetClipStatus/GetClipStatus fixture.
Device2/3/7 clip status uses a different, 24-byte structure and is not an oracle.

The public Device9 COM slots are 62 (setter) and 63 (getter). Inspection of
`src/09ad-handlers-d3d9.wat` found the setter returns zero without storing
anything and the getter calls `crash_unimplemented`. Production remained
read-only, and no production ownership was claimed. A successful setter
HRESULT therefore does not establish a stored value. There is no working
linear getter against which to isolate a shared-output translation defect.
Implementing persistent Device9 clip status needs an explicit state/lifecycle
design; this task did not claim allocator or lifecycle functions or reuse
another API's state layout.

The uncommitted `test/test-d3d9-clipstatus-shared-output.js` preserves the
reproduction. Each final invocation creates one 8x8 software-vertex-processing
device, a real HeapCreate(HEAP_SHARED) heap, and two independent 64-byte
HeapAlloc allocations validated by HeapSize/HeapValidate. Two separate linear
allocations supply the control. The eight-byte D3DCLIPSTATUS9 sits at offset 16.
The authored union is LEFT | TOP | FRONT (`0x15`), intersection TOP (`0x04`),
with independent literal bytes `15 00 00 00 04 00 00 00`.

The [documented structure](https://learn.microsoft.com/en-us/windows/win32/direct3d9/d3dclipstatus9)
contains two DWORDs and permits these clip flags. The
[setter contract](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-setclipstatus)
requires software vertex processing, selected here with BehaviorFlags `0x20`.
No draw, clip plane, material or light operation is part of the fixture.

Final fresh linear and shared invocations both fail at GetClipStatus with
`RuntimeError: unreachable`, after setter HRESULT zero. Setter checks pass for
stdcall cleanup, EBX/EBP/ESI/EDI, the entire 8192-byte stack allocation and its
exact live frame, and zero span cursor/overflow. Complete source/destination
allocations, inactive allocations and an unrelated 73-byte allocation stay
intact through the trap. Shared HeapFree/HeapDestroy, device/parent Release,
DestroyWindow, FreeLibrary (including its unload yield) and guest allocation
cleanup all pass. Getter output and successful getter ABI remain unverified.

Commands (use a free global emulator slot):

```sh
node test/test-d3d9-clipstatus-shared-output.js MODULE.wasm
node test/test-d3d9-clipstatus-shared-output.js MODULE.wasm --shared
node test/test-d3d9-shared-creation-parameters.js MODULE.wasm
flock /tmp/wine-build.lock bash tools/build.sh
```

Exact tested module: SHA-256
`5213f20195b3f8f0caa955d405f53d2286785d4262947a22d6b72ed7733a2b91`,
retained as `baseline.wasm`. The pre-existing module was captured before the
locked build; its complete historical compiler-input provenance is unknown.
The inspected clip-status handlers match HEAD; relevant working diffs and the
exact new-file patch are retained. The existing creation-parameters fixture
passes (14 calls). The mandatory locked build fails at callback-census:
`changed producer lib/storage.js:host-file (sha256)` during another owner's
active storage change; compilation is cancelled. This was reported on the
board without editing that owner's source or the gate. Only this independent
note is committed; the failing test remains uncommitted.

Earlier fixture limitations are retained honestly: the first run continued
four cases in one instance after getter traps, and its FreeLibrary check
failed because the harness did not service DLL unload yields. Separate fresh
linear/shared runs with that handling pass cleanup. Final runs additionally
check the entire stack allocation. An initial inline authoring command had a
JavaScript syntax error before any file edit or runtime launch. No passing
clip-status readback or repaired production behavior is claimed.

All native scopes are finite and supervised; all recorded descendants exited
without leaks and acquired emulator slots were released. No emulator slot was
held waiting for the build lock. Evidence is below the 48 MiB task limit;
sampled free `/home` space stays above 6 GiB. No box was created: box ID, state,
expiry, create time and stop receipt are all null.
