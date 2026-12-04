# Hidden guest window normal-placement round trip

Run: `20261204-refill-1244-window-placement-roundtrip`.

This is Windows 98 emulator compatibility coverage for an authored guest
window. Production files remained read-only; no defect was reproduced.

Existing coverage was inspected first. `test-window-placement-shared-output.js`
queries an authored minimized window through actual HEAP_SHARED and linear
allocations. `test-window-placement-mapping.cjs` exercises split-page output,
normal modes, hidden-window placement and reentrancy using synthetic window
records. `test-window-placement-client.js` covers normal-placement client
geometry. None combines a public authored hidden window, a normal-placement
operation and subsequent actual HEAP_SHARED output. The new
`test/test-window-placement-roundtrip-1244.js` covers only that gap: one window,
one placement, two queries; it adds no mode/boundary matrix.

The guest registers a class with an x86 wndproc forwarding to public
DefWindowProcA, creates a hidden WS_POPUP | WS_EX_TOOLWINDOW at an explicit
initial rectangle, and verifies IsWindowVisible is false. SetWindowPlacement
receives a historical 44-byte structure with length 44, flags 0, SW_SHOWNORMAL
and normal rectangle `(31,47)-(268,186)`. The tool-window extended style selects
screen coordinates explicitly. All geometry is authored, on-screen and changed
from creation; no desktop/taskbar offset or native default is assumed.

[GetWindowPlacement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement)
requires initialized structure length, returns nonzero on success, and specifies
zero output flags and SW_SHOWNORMAL for the selected normal state.
[SetWindowPlacement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowplacement)
sets restored positions and show state, with length initialized by the caller.
[WINDOWPLACEMENT](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement)
documents the coordinate domains. The current structure page includes modern
rcDevice; the emulator's historical ABI tested here is three UINTs, two POINTs
and one RECT, totaling 44 bytes. This is a documented-contract test, not a
real Windows 98 reference observation.

After the operation, public queries establish visible, noniconic, nonzoomed
state. Each output query receives length 44 and otherwise poisoned bytes,
using distinct poison for linear and allocated HEAP_SHARED storage. Both must
independently report length 44, flags 0, showCmd 1 and the authored rectangle.
The entire 44-byte results must agree across mappings; min/max POINT bytes
participate only in this transport comparison. Their native values/defaults
are intentionally not asserted. Both 16-byte output guards, the entire other
allocation and the complete 76-byte placement input remain unchanged.

Each public call executes bounded x86 PUSH/CALL/RET instructions. Checks cover
stdcall cleanup, EBX/EBP/ESI/EDI, the complete 128-byte code allocation, full
query stack guards and zero retained/overflowing spans. Callback-producing
operations allow legitimate stack use below their initial frame. Cleanup
destroys the window, checks guest and renderer retirement, unregisters the
class, frees shared memory, destroys its heap, unloads USER32, frees all guest
allocations and stops harness audio.

The existing minimized shared test passed 37 public calls/four queries. The
new normal round trip passed 38 calls/two queries with module SHA-256
`c1abf93ab10944755006926280aa768c1badbd80369b5682df1f55ef56a321d6`.
The required `flock /tmp/wine-build.lock bash tools/build.sh` passed, including
test-tier membership. Both tests then passed again with final module SHA-256
`246b27744b4f20b91693d3de70e1dd9f14fe39e3428fdf64db9a46439aa49ddb`.
GetWindowPlacement and SetWindowPlacement function text matched inspected
HEAD; other production WIP was present and preserved. Source hashes and the
relevant binary Git diff are retained without copying source trees or modules.
These observations use the shared working-tree build; they do not qualify
unrelated production WIP or claim a clean-HEAD execution.

Each execution is finitely supervised with the decimal 6,000,000,000-byte
disk floor and one free emulator slot. The build holds no emulator slot.
Evidence contains logs, closure receipts and owned new-file patches;
`result.json` is written last. No boxes, workers, Wine reference runs, games,
browser sessions or deployments were created.

Limits: invalid lengths/handles, min/max point defaults, minimized/maximized
flags, workspace/taskbar conversion, children, off-screen adjustment and
gameplay are outside this task. The current documentation's zero-flags
statement is checked only in this normal state.
