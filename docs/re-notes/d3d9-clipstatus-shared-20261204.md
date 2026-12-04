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

## Storage roundtrip implemented, 17:40 refill

Run: `20261204-refill-1740-d3d9-clip-status`.
The earlier failures above remain historical evidence. Fresh separate linear
and shared baseline processes again returned success from the setter, trapped
in the getter, and completed cleanup (module `29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`).

The device program allocation previously ended at byte 25687: creation flags
and software-processing mode occupy +25680/+25684. It now allocates and clears
25696 bytes, appending ClipUnion at +25688 and ClipIntersection at +25692.
Initialization is the documented zero/all-ones pair. Existing device release
frees the entire allocation; Reset creates a fresh allocation through the same
allocator. No shared D3DIM layout, state-block layout, or other existing field
is repurposed. The two existing COM handlers delegate to `d3d9_clip_status`,
copying exactly eight bytes and retaining their two-argument stdcall cleanup.
Unsupported hardware-processing mode and invalid linear pointers return
D3DERR_INVALIDCALL. Actual authority-owned HEAP_SHARED pointers use
guest_span_in plus writeback/release; ordinary linear buffers use the existing
bounded D3D9 state-buffer validator. This implements API-owned storage only:
draw-time clip-code accumulation and clipping-render-state effects remain
outside this change and are not established by these tests.

The adopted fixture retains the original independent `1500000004000000`
literal. It adds `2208000000080000` (including PLANE5) and
`00000000ffffffff` (documented reset), with separately authored input DWORDs,
initial-state readback, source-buffer reuse after setting, repeated getters,
and NULL/wrapping/unmapped pointer rejection. Each invocation passes 46 public
calls, preserving the complete four 64-byte allocations, unrelated 73-byte
allocation, full 8192-byte stack and exact live frame, nonvolatile registers,
stdcall cleanup, and zero span cursor/overflow. Heap allocations, heap, device,
parent, window, DLL unload yield, and guest allocations are cleaned up.

Fresh linear and actual-shared invocations pass on both shipped module types.
Existing creation-parameter (14 calls), shared clip-plane (24 calls),
state recording/Capture/Apply (including 266 MultiplyTransform selectors),
and viewport/scissor state-block tests pass. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passes. Earlier required builds
failed first on another owner's unfinished CLASS_SMALL_ICON region mirror,
then on this task's necessary silent-handler inventory reduction. Both logs
are retained. The pin is tightened 230 to 229 in the same change: complete
HEAD/current inventory comparison removes only SetClipStatus, adds nothing,
and reproduces the previous digest exactly. The classifier is unchanged.

These are shared-working-tree tests, not isolated-commit tests. Another worker
rebuilt the artifacts between invocations: the first linear run used canonical
`ad68c4d7222709c265e474e87f4331199ba14a60d75c5e2acb12f8c02c6a3cfa`,
and the shared/API runs used
`c3681452eff0f96bd64f122874a010ce0d848dbb03a400f4cbf8f2a8f087b415`.
Per-invocation hashes, compiler facts, receipts, and relevant diffs are retained
in the run. Unrelated D3D9 TEMP-capability WIP remains in the working tree and
is excluded from this task's source patch. No source/module/media copies,
Wine, game/browser route, worker, or Boat box were created for this task.
