# Allocated shared RECT outputs, 2026-12-04

Run: `20261204-refill-1007-window-rect-shared`.

`node test/test-window-rect-shared.js [module.wasm]` exercises guest window
and input coordinate compatibility; it never handles real user input.
Searching public/shared RECT tests found no equivalent: the existing
`test-window-rect-mapping.cjs` uses direct dispatch and private sparse mappings;
placement and control tests do not allocate HEAP_SHARED RECT storage.

The focused test loads a deterministic PE, resolves USER32 and heap APIs
publicly, and executes authored x86 PUSH/CALL/RET sequences. One registered
class has an authored x86 wndproc tail-calling public DefWindowProcA. Its
WS_OVERLAPPEDWINDOW window has no menu or extended styles. CreateWindowExA
starts at (31,47), then MoveWindow(FALSE) explicitly places the 237x139 outer
window at (-31,-47). This avoids the renderer's creation-time negative-origin
clamping; that behavior is outside this output-contract task.

The emulator's documented test mapping follows its Win98 nonclient model:
4-pixel sizing frame on each side, 19-pixel caption plus one separator at
the top. Thus client screen origin is (-27,-23), client extent is 229x111,
and screen RECT is [-31,-47,206,92]. The independent literal output bytes are:

| API | Signed LONG fields | Literal little-endian bytes |
| --- | --- | --- |
| GetClientRect | [0,0,229,111] | `0000000000000000e50000006f000000` |
| GetWindowRect | [-31,-47,206,92] | `e1ffffffd1ffffffce0000005c000000` |

Win32 documents [client coordinates](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclientrect)
and [screen coordinates](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect).
The chrome sizes above specify this emulator fixture, not a universal Windows
theme metric. No Wine reference or Windows reference run was used.

Each API writes the middle 16 bytes of independently allocated 48-byte linear
and HEAP_SHARED buffers, twice with distinct poison patterns. All 48 bytes,
the other buffer, signed fields, TRUE BOOL, stdcall ESP, argument bytes,
stack sentinels, EBX/ESI/EDI/EBP and released span state are checked. Setup
and teardown calls with wndproc callbacks permit callback stack reuse;
RECT queries keep the full argument and sentinel checks.

The finalized fixture passes eight RECT readbacks and 39 public x86 calls.
It destroys the window, verifies IsWindow FALSE and renderer retirement,
unregisters its class, validates/frees/destroys the shared heap, unloads its
USER32 reference, and frees every explicit guest allocation. No production
change is needed. Win16, painting, window lifetime and GDI handlers remain
untouched.

Initial failed scopes are retained: setup incorrectly asserted callback-used
argument bytes, then negative creation coordinates encountered origin clamping.
Those process scopes closed before fresh runs. Busy slot attempts are recorded
separately. Evidence includes exact relevant Git diffs, new-file patches,
module hashes and finite native-supervisor receipts. No game/browser route,
worker, benchmark box or deployment was created.

Validation: mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed,
and the finalized test passed against the retained final module. It also passed
with WAT and host/harness JavaScript loaded directly from committed
`00aa30168dcd942da21d9b5a1da9dba0fa0a009d`, without replacing shared files or
copying a source tree. Thus this test does not require foreign working-tree
changes. The first committed-source preparation failed because an unrestricted
Git filename listing exceeded Node's output buffer; limiting the listing to
the required source directories fixed preparation. All failed and successful
supervised scopes are retained honestly.
