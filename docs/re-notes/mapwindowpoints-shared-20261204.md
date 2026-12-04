# MapWindowPoints allocated shared POINT array — 2026-12-04

Guest UI coordinate compatibility for original Windows 98 games in Wine
Assembly. Run: `20261204-refill-1115-mapwindowpoints-shared`.

The initial test search found `test/test-mapwindowpoints-span.cjs`, a public
compiled-x86 sparse VirtualAlloc fixture, and a two-point scroll-window consumer.
Neither allocates a POINT array with HeapCreate(HEAP_SHARED) and HeapAlloc.
The handlers remained read-only; the new regression reproduced no defect.

The independent contract is Microsoft's [MapWindowPoints documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mapwindowpoints):
map each POINT between the source and destination client spaces; the return
packs the horizontal addition in the low word and vertical addition in the high
word. The documentation distinguishes the two-point RECT behavior. This fixture
always passes **three** distinct POINTs and uses ordinary non-RTL windows.
No Wine reference or copied handler implementation supplies expected values.

`test/test-mapwindowpoints-shared-output.js` loads an authored PE process and
executes emitted x86 PUSH/CALL/RET instructions through the emulator's compiler,
resolving the public exports with LoadLibraryA/GetProcAddress. The ordinary
borderless WS_POPUP windows have authored client origins A=(31,149) and
B=(104,58), verified separately through public ClientToScreen calls. The POINTs
start at (7,-11), (-123,456), (999,-777).

| Mapping | Literal output POINTs | Packed return |
| --- | --- | --- |
| A to B | (-66,80), (-196,547), (926,-686) | `0x005bffb7` (-73,+91) |
| B to A | (80,-102), (-50,365), (1072,-868) | `0xffa50049` (+73,-91) |

Each direction runs once with a linear allocation and once with a real allocated
shared-heap block, validated with public HeapSize/HeapValidate. Expectations are
literal little-endian bytes. Each query checks its entire 56-byte allocation
(24 bytes of POINTs and 32 guard bytes), the entire inactive 56-byte allocation,
an unrelated 73-byte shared allocation, all 4096 call-stack bytes, exact stdcall
cleanup, EBX/EBP/ESI/EDI preservation, and closed guest spans. Window creation and
destruction callbacks may legitimately write below their frame; those setup and
cleanup calls check the upper stack guards instead. Cleanup individually checks
both windows, class, shared allocations, heap, DLL reference, guest allocations,
and the host audio service, including on assertion failure.

Both the initial retained module (SHA-256 `08e28b647fe52aea8e3af8745962a875fd9a1fcdc8af56dee1c0eb0bb5e76231`)
and the final mandatory-build module (SHA-256 `830e6f8a1c7f6166acb5efc3eee93ffa9433e6e2355e7427f7a41c4759d3997d`)
passed all four mapping queries and 45 compiled-x86 calls, including guards,
ABI and full cleanup. The 11 relevant mapping, coordinate, span and heap
functions were identical to HEAD. No production edit or repair was needed.

The first mandatory locked build failed in another owner's active
AdjustWindowRectEx edit (unknown WATX form `sizeof`); its finite scope closed
with exit 1 and no tracked leak. The owner was notified on the board and
corrected it. A fresh `flock /tmp/wine-build.lock bash tools/build.sh` then
passed, followed by the focused regression against its retained module.
The existing sparse browser fixture was inspected, not rerun: this task used
only short local fixtures and no game/browser route. Foreign WIP was preserved.

Evidence in `scratch/runs/20261204-refill-1115-mapwindowpoints-shared/`
contains both tested modules and matching compiler facts, exact relevant Git
and module binary diffs, new-file patches, logs, finite native-supervisor
receipts, and final metadata. All four native scopes closed; the weighted
emulator slot and build lock were released. No Boat box was created (box ID,
state, expiry and stop receipt are null). Only this test and note belong
to the own-path commit; ignored evidence is retained locally.
