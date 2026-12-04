# GetCursorPos allocated shared output — 2026-12-04

Run: `20261204-refill-1105-cursorpos-shared`.

This is guest Windows input compatibility inside the emulator. No real user
input is captured, and no Wine or Windows reference run is used.

The existing signed-coordinate, screen-clamp, letterbox, cursor-warp and
cursor/message-position tests cover direct handler calls or linear output.
The public consumer observer and ClipCursor fixtures also lack an actual
HeapCreate/HeapAlloc HEAP_SHARED POINT through compiled x86. No equivalent
coverage was found, so `test/test-cursor-pos-shared-output.js` adds it.

The fixture loads USER32 and resolves exports through public GetProcAddress
calls executed by compiled x86 (`push` arguments, indirect `call`, `ret`).
It configures a 640×480 renderer and verifies public GetSystemMetrics reports
that size. Public SetCursorPos authors literal asymmetric in-bounds positions
(317,149) and (83,271). Independent expected POINT bytes are respectively
`3d01000095000000` and `530000000f010000`.

Public HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish
an actual authority-backed allocation. Each point is queried into linear and
shared outputs at offset 16 of separate 40-byte allocations. Each query checks
all eight POINT bytes, all 32 outer guard bytes, the entire inactive output,
and an unrelated 73-byte shared allocation. Every public call checks BOOL
where applicable, stdcall ESP, argument bytes, both full unused stack ranges,
EBX/ESI/EDI/EBP and zero outstanding guest spans.

The finally block restores and reads back the original emulated cursor
position, frees both shared allocations, destroys the shared heap, unloads
USER32 and releases all guest allocations. The fixture uses no game binaries,
browser route, external input or timed performance measurement.

Initial build `b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`
passes four matrix readbacks and all cleanup checks (35 public compiled-x86
calls including cleanup). No GetCursorPos defect was reproduced. The exact
GetCursorPos handler uses authority-aware gs32 stores; production files,
including foreign keyboard edits in the same source fragment, stay read-only.

Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. Its retained
module SHA-256 is
`813c0710b2d7f53fc2eac136f0af3205d943bcd5dfba96faf73693932a1c098b`;
the new regression passes again with the same four readbacks and 35 calls.
Syntax and test-tier checks also pass. The older
`test/test-getcursorpos-signed.cjs` attempt failed at compilation because a
concurrent, separately owned GetScrollInfo edit called undefined
`$guest_read32`. Its finite process scope closed without leaks and its owner
was notified on the board; no signed-runtime pass is claimed for that attempt.
The recorded compiler-input comparison identifies that concurrently edited
source fragment rather than treating the live tree as the tested build.

Evidence, exact relevant Git diff, owned new-file patches, module identities,
finite process receipts and final validation are retained in the run folder.
