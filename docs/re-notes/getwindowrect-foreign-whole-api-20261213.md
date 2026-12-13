# GetWindowRect: whole foreign RECT and caller authority

Run: `scratch/runs/getwindowrect-foreign-whole-api-20261213T4812/`.
Canonical regression: `test/test-getwindowrect-foreign-whole-api.js`.
This is guest Windows 98 emulator compatibility, using authored PE programs.

## Independent baseline and minimal repair

The baseline is published `3839462bcdc2ec3bd4c368f44af3171f95c0bfdb`, including
the GetClientRect repair. Its independently specified GetWindowRect geometry
checks passed (80 cases, 3,779 checks). It nevertheless had two defects:

* During actual DestroyWindow retirement, a foreign caller accepted the still
  published renderer window after its owning USER row retired. Four class
  families at two real teardown boundaries produced 16 failed assertions:
  BOOL, LastError, unchanged complete output, and skipped host geometry.
* A fully writable shared DWORD spanning two adjacent real allocations raised
  `ESHAREDHEAP_ACCESS`. All sixteen output bytes first passed independent byte
  write/read controls. This output is valid and must succeed.

The repair adds a GetWindowRect-private foreign-retirement import, called only
after existing ordinary validity checks and only for a non-desktop HWND absent
from the caller's USER table. It reads the published window's actual owner,
existing generation, process lifetime and live-row state. It changes no shared
registry, geometry reader, or other API's validity policy.

A private LONG store admits all four shared bytes before scattering those four
bytes. Ordinary outputs retain gs32. The original host-result staging allocation,
alignment, four local loads, heap_free before caller output, field order,
BOOL/stdcall behavior and errors remain. A missing high byte still faults
atomically for that DWORD; only earlier complete fields survive. No allocator,
mapping, global gl/gs, renderer layout, or geometry change was needed.

## Whole-API evidence

The final canonical suite passes **445 cases / 21,165 checks**, plus eight fresh
terminal processes for missing-high-byte faults in each field at an ordinary
shared tail and a rounded one-byte allocation tail. It uses two independently
loaded 512 MiB PE processes, checked load_pe results, the actual shared renderer
registry, public class/window creation, SetWindowPos and DestroyWindow, actual
TIDs 1–16 in both processes, rejoin, and six calls through the real private RPC
broker. The native driver holds two weighted emulator locks.

Literal screen bounds cover desktop, local/foreign popup, child, grandchild,
owned popup, caption, native STATIC and superclass windows. Current nonclient
metrics are independently qualified as [3,23,197,116] for the caption fixture.
Parent/caption moves, signed origins, full LONG sizes, zero/negative extent
clamps and the current near-CW_USEDEFAULT no-move rule are checked. Local,
foreign, missing, retired and numerically reused HWNDs retain their current
error order. The existing NULL quiet-sink policy is checked explicitly.

All sixteen bytes and complete surrounding guards are checked for ordinary
memory, shared interiors, every DWORD cut across adjacent valid allocations,
rounded one-byte allocations, affine and nonaffine sparse boundaries, real DIB
bits, and fixture-owned PTE physical aliases using generated BASE constants.
Every output has a positive byte write/read control. Alias guards model physical
identity. Equal VAs in distinct memories and a cross-process shared caller
buffer check output ownership; foreign linear memory and window metadata remain
unchanged. Code, stack, nonvolatile registers, callback count, BOOL, LastError,
span closure and staging heap balance are checked. Each invalid-output actor
ends after its fault without another API call.

The corrected Node 24 locked full build passes. Twelve focused checks pass:
retained GetWindowRect Win32 and Win16 retirement, shared RECT, whole
GetClientRect and its invalid/Win16 controls, whole MapWindowPoints, whole
ClientToScreen/ScreenToClient, whole GetClassName, window/timer lifetime,
shared authority, and check-load-pe-callers. The retained Win16 check preserves
the bridge's existing forced AX=1 policy; this work does not redefine that ABI.

Exact removal of the owned WAT hunks plus the exact old host reproduces both
defects, including on the final source interval. Nine targeted controls are
meaningfully RED: scalar output, missing fourth-byte preflight, each of four
field values, reordered prefix, always-live foreign owner and always-retired
foreign owner. Removing the normal layout stamp from the old build reproduces
the baseline compiler bytes exactly; restoring the standard custom section
reproduces published baseline module SHA-256
`36588bd45579500e3a0459fa98e6e7fa24200b187381b83c3136e10a367a5760`.
The final independently compiled and stamped module matches the full build:
`7871abb404e6e24a3f17d5aee38a325615f7408cffd647b7e6e6f2729f1aa804`.
SimGolf diagnostics `65d2407fe` are separately published inputs to that final
build; they are excluded from the initial independent baseline, never adopted.

## Limits and retained intermediate failures

An initial repair queried foreign lifetime before ordinary validity and failed
69 retained trace-order checks. The final ordering above fixes that regression.
An extreme-origin test initially overlooked the existing CW_USEDEFAULT range;
its literal expectation was corrected to the public SetWindowPos behavior.
Two baseline rounded-tail experiments encounter an earlier *valid split*
DWORD before their intended missing-byte fault; those baseline failures are
retained as defects, never labeled expected authority faults. A final control
invocation accidentally used an unsupported --wasm option; its missing-import
failure is retained separately, and the proper positional-module controls
confirm both exact-reversion failures.

This compact matrix is not a Cartesian product or a concurrent-destruction
race proof. No independent Windows VM reference was available, so current
geometry/error compatibility is qualified, not newly asserted as Windows
ground truth. No original game, browser, performance, capture or deployment
run was performed. Frozen allocator continuations and the earlier 3280 cleanup
action were untouched. Native receipts, hashes, focused logs, mutants, exact
diffs and final process closure are retained in the ignored run; result.json is
written last.
