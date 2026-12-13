# GetCursorPos whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/getcursorpos-whole-point-mapping-20261213T4888/`.
This is Windows 98 emulator compatibility using an authored public PE and
emulated guest cursor state. No real input, original game, browser, Wine,
Windows reference, performance run, Boat box or deployment was used.

At baseline `701a6028fbba494c22cd9a64bb433ca873d228d5`, GetCursorPos's
independent gs32 calls reject a LONG spanning two independently live adjacent
shared allocations even though all eight POINT bytes are positively writable
and readable. Six fresh cases reproduce cuts 1–3 inside X and inside Y.
Ordinary output, a single shared allocation, and the X/Y boundary split pass.
The baseline module is
`76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`.

The fix changes only both store call sites and adds GetCursorPos's private
LONG store helper. Each shared LONG checks all four bytes through its starting
shared authority before any write, then writes its bytes in order. Ordinary
pointers retain gs32. The existing RECT helper remains unchanged: its gl8
probes reclassify later pool-exterior bytes, so it cannot supply this API's
required pool-edge admission contract without another check. Provider,
clamps, TrackMouseEvent, capture, input lifecycle, host cursor, pointer lock,
global memory primitives and shared allocator remain unchanged.

The candidate module is
`775dde39f67f660150ff6dc8fe59659fc503c750ecd05b40c837bcc32d1cf124`.
The final locked Node 24 full build passes and is byte-identical to it.
An exact complete source reversion under the build lock produces the exact
baseline module and restores the valid-storage failure. Five cause mutants
are rejected: scalar X, scalar Y, reclassified final-byte admission, a write
before complete admission, and Y before X. Initial scalar-mutant probes
failed the transaction trace on the other field; the retained cause reruns
instead cross the actual mutated field and fail at the authority access.

`test/test-cursor-pos-whole-point-mapping.js` loads its authored PE through
checkLoadPeEntry and public imports. The bounded matrix uses two independent
512 MiB process memories, actual GetCurrentThreadId/GetCurrentProcessId for
TIDs 1–16, fresh TID-16 receiver rejoin, cross-process authority writes,
positive per-byte controls, direct and discontinuous sparse mapping seams,
asymmetric signed-provider words and literal screen/ClipCursor answers.
All POINT and allocation guards, full caller code/stack, stdcall return,
nonvolatile registers, BOOL, LastError and span closure are checked.
Seventeen fresh candidate processes pass, including twelve terminal cases:
missing bytes at an allocation tail and the shared-pool edge, cuts 1–3 in
either DWORD. They preserve per-DWORD atomicity and completed X before a Y
fault. A terminal receiver is never called again; only external authority
and previously captured raw caller memory are inspected after the fault.
Final-eight-byte valid storage and X ending exactly at the pool edge pass;
a Y starting outside the pool retains its independent ordinary sink policy.

Separate read-only, unmapped, wrap and NULL-sink controls preserve the
baseline emulator policy. In particular, its ordinary hot scalar store can
write backing with PAGE_READONLY metadata; this task neither changes that
behavior nor classifies that storage as positive writable output. No Windows
invalid-pointer parity claim is made. The final baseline matrix has 26 fresh
processes: six expected valid-storage failures and twenty passing controls.

Thirteen focused cursor/mapping regressions pass, including signed provider,
cursor/message position, screen and ClipCursor clamp, DirectDraw letterbox,
TrackMouseEvent, and whole GetClientRect/GetWindowRect/GetWindowPlacement.
The load-PE caller gate and its regression pass. Two old 64×64 cursor tests
expected unclamped negative/out-of-screen POINT values and fail on baseline
too. Their expected POINTs now use independent literal clamped values while
preserving signed host-word and signed message-position checks. Both repaired
tests also pass with baseline production source.

A few waiting lock scopes were deliberately cancelled so the task could use
the two free slots while the separate original-game worker occupied slot 3.
Their receipts are retained and excluded from qualification. The superseded
baseline-qualified series is excluded wholesale because its expected-failure
wrapper did not distinguish a cancelled lock wait; baseline-current is the
final normal-exit/actual-authority-fault series. The initial overly strict
unsplit transaction-trace oracle was corrected before the final baseline
and candidate matrices. These harness issues are not emulator regressions.

Source and compiler-input hashes, owned patches, modules, exact commands,
normal/expected-failure receipts, cancellations and final PID absence are
retained in the evidence directory; result.json is published last. Bare Node
harness scopes have no browser StopMemory/render/audio acknowledgement;
closure evidence covers recorded native processes and sampled descendants,
not unobserved fork/exit intervals. CI remains unverified without a receipt.
No frozen rejected action or foreign file was changed.
