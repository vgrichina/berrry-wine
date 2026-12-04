# D3D9 allocated shared display-mode output

Run: `20261204-refill-1005-d3d9-displaymode-shared`.

Existing DirectDraw display-mode tests and D3D9 device-compatibility tests do
not cover public compiled-x86 Device9 GetDisplayMode into allocated HEAP_SHARED.
The new `test/test-d3d9-shared-display-mode.js` loads the ordinary compiled
module and uses calc.exe only as the PE loader fixture. It creates a STATIC
window, Direct3D9 parent, and tiny software-vertex-processing HAL device through
public x86 API/COM thunks. This tests emulator graphics initialization compatibility.

The fullscreen presentation parameters explicitly request width 8, height 6,
X8R8G8B8 (22), and refresh 75. The literal D3DDISPLAYMODE oracle is therefore
`[8, 6, 75, 22]`, independently encoded in field order. Refresh is explicitly
configured at D3DPRESENT_PARAMETERS offset 48; CreateDevice already retains that
nonzero value for fullscreen GetDisplayMode. This is an emulator contract,
not evidence of an actual monitor's supported modes or Windows reference behavior.

Baseline module `70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`
passes the linear control and throws `ESHAREDHEAP_LINEAR_ACCESS` for the shared
allocation. The handler used `g2w` plus a raw 16-byte memory.copy. The repair
changes only that handler's output copy to four guest-aware gl32/gs32 transfers.
HRESULT, argument cleanup, creation parameters, and all other D3D9 state remain
unchanged.

The test allocates and validates a 32-byte HEAP_SHARED block through HeapCreate,
HeapAlloc, HeapSize, and HeapValidate. Both output buffers carry eight-byte guards
on either side, distinct poison bytes, and checks that the other buffer is
unchanged. Slot 8 is checked against the published API identity. Successful
queries check S_OK and all 16 literal bytes; invalid swap-chain queries check
D3DERR_INVALIDCALL and preserve both entire buffers. Every public call checks
stdcall ESP cleanup, EBX/EBP/ESI/EDI, bounded guest return, and zero span cursor.
Finally it frees the shared block, heap, device, parent, window and all guest
allocations, including on the failing baseline.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes;
the new test passes 16 public x86 calls, and the unchanged shared creation-
parameters regression passes 14 calls on the same final module
`25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`.
The first fixture run misplaced refresh at offset 52; that test setup error was
corrected before the shared-memory defect was reproduced. The first full build
failed a foreign storage callback-census hash; its owner repaired the review and
the second full locked build passed. Both earlier failures remain in evidence.

Evidence, module bytes, receipts, exact relevant Git diff, and owned-file patches
are in `scratch/runs/20261204-refill-1005-d3d9-displaymode-shared/` (ignored).
Runs are finite, disk guarded, and use one available emulator flock each;
builds hold no emulator slot. No game/browser route, Wine, worker or Boat box.
