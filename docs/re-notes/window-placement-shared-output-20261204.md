# GetWindowPlacement allocated shared output

Run: `20261204-refill-1036-windowplacement-public-shared`.

This is emulator game window compatibility. Production source remained read-only;
no placement defect was found in the selected contract.

Existing `test/test-window-placement-mapping.cjs` already checks all 44 bytes,
43 nonaffine crossings, top/child geometry, modes, backing guards, dispatch ABI
and reentrancy. It invokes public dispatch through extra WAT exports. The
show-state, placement client/notification and shared RECT tests do not provide
an allocated HEAP_SHARED WINDOWPLACEMENT output from a compiled x86 CALL.
`test/test-window-placement-shared-output.js` supplies just that missing route.

The fixture loads an authored PE, resolves USER32 exports with GetProcAddress,
registers an authored x86 wndproc forwarding to DefWindowProcA, creates a
top-level WS_POPUP window at (31,47) with extent 237x139, and calls ShowWindow(2).
IsIconic=1 and IsZoomed=0 establish the selected minimized state. A public
HeapCreate(HEAP_SHARED)/HeapAlloc allocation and a linear control each contain
16 guard bytes, the 44-byte structure, and 16 more guard bytes. Both are queried
twice with different poison, each time initializing length=44 and checking the
other allocation unchanged.

The historical Win98 ABI is three UINTs, two POINTs and one RECT:

| Offset | Field | Expected value |
| --- | --- | --- |
| 0 | length | 44 |
| 4 | flags | 0 |
| 8 | showCmd | 2 (SW_SHOWMINIMIZED) |
| 12,16 | ptMinPosition | 0,0 |
| 20,24 | ptMaxPosition | -1,-1 |
| 28,32,36,40 | rcNormalPosition | 31,47,268,186 |

[Microsoft's structure documentation](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement)
describes the fields and coordinate domains; its current syntax also contains
modern rcDevice, which this historical 44-byte fixture does not include.
[GetWindowPlacement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement)
documents the initialized length, BOOL return and minimized show command.
The point sentinel values above pin the existing emulator policy also covered
by the mapping test; they are not claimed as a new real-Windows observation.
The harness has no taskbar displacement. Expected bytes are independent literals,
never copied from an API result or renderer state.

Each public call executes bounded x86 PUSH/CALL/RET instructions and checks
stdcall cleanup, EBX/EBP/ESI/EDI, stack guards and zero outstanding spans.
The output calls check the complete caller stack. Callback-producing window
operations allow callback stack use below the original frame. Cleanup destroys
the window, checks IsWindow and renderer retirement, unregisters the class,
frees the shared allocation, destroys its heap, unloads USER32, frees every
guest allocation and stops harness audio.

Initial module `ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`
passed four output queries (37 public calls including setup and cleanup).
The original mapping test passed 955 calls with zero failures. Finite native
supervision, a free emulator flock slot and a 6 GiB disk floor bounded both.
The first mandatory locked build failed during the active foreign
GetFileAttributesExA/W implementation because its public exports were not yet
generated; this failure is retained, without bypassing the gate.
After the owning worker repaired that gate, the mandatory locked build passed.
The final module
`fa28ae2ff51b25bfe9295c769fda6c3b7da8f22af7f5adca44858b87fb3ed679`
also passed the same four queries and complete cleanup. Test-tier membership
passed. The new test uses ordinary committed API behavior; it requires neither
the foreign child-order change nor the added invalid-destruction guards.

Evidence, module provenance, relevant source diffs, new-file patches, logs and
closure receipts live under the run directory. The GetWindowPlacement handler,
shared writer and heap handlers match HEAD; the observed CreateWindowExA delta
only publishes child z-order and is inactive for this top-level fixture.
DestroyWindow has foreign added invalid-handle/thread validation; the selected
valid same-thread destruction passes those guards. Removing only these added
guards and the inactive child insertion from read-only function strings yields
exact HEAD function text, recorded in `inactive-deltas.json`.
This test does not qualify invalid length, invalid HWND, taskbar workspace
conversion, maximized restore geometry, child placement or gameplay.
