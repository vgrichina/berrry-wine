# GetClientRect writable shared splits, 2026-12-13

Win98 emulator compatibility using authored guest buffers only. No original
game, browser, Windows reference, performance, snapshot or deployment run.
Evidence: `scratch/runs/getclientrect-valid-shared-splits-20261213T4824/`.

`697e630b8` independently established that every byte of a LONG can be writable
while a scalar shared-heap operation rejects its allocation boundary.
GetClientRect at `3839462bc` retained four `gs32` output calls and treated some
such writable boundaries as expected terminal faults. That historical note's
claim that no output-scatter repair was warranted is superseded here.

The independent baseline positively writes and reads all sixteen bytes through
guest byte accessors, then GetClientRect terminates with `ESHAREDHEAP_ACCESS`.
Only its four output calls now reuse the unchanged checked
`getwindowrect_store_long` helper. Shared LONGs check all four bytes before any
store; missing later bytes preserve the failing DWORD and completed earlier
fields in left/top/right/bottom order. Ordinary/sparse/NULL output still uses
the existing scalar policy. Writer admission, global `gs32`, mapping,
allocation and GetWindowRect behavior are unchanged. The foreign-owner sizing,
retirement/generation, local precedence, packed-size and LastError policies
from `3839462bc` are unchanged.

The canonical `test/test-getclientrect-foreign-whole-api.js` now makes writable
adjacent/rounded allocation splits positive cases. It retains ordinary,
foreign geometry and actual lifetime cases. Both independent 512 MiB processes
run real TIDs 1..16. Every field and each byte cut 1..3 is checked across both
allocation layouts, before and after thread reinitialization. Separate calls
write through the opposite process's shared allocations and check its linear
memory remains unchanged. Per-byte RW controls precede the API; full RECT,
guards, BOOL, LastError, code/stack, nonvolatile registers, stdcall cleanup,
callback absence and span closure remain checked. The compact covering matrix
is not a Cartesian product or a concurrent destruction-race proof.

The whole matrix passes **489 cases / 26,060 checks**, including **96**
split/rejoin calls and **48** cross-process allocation split calls. **24**
separate fresh-process terminal cases cover missing bytes at every field,
each cut and both ordinary/rounded tails. Fully writable splits have no
expected-fault oracle. Terminal actors make no further guest API calls.

Exact reversion of the four output calls reproduces the baseline module byte
for byte and restores the valid-split failure. Four separate scalar-store
mutants fail at their respective writable field splits after positive RW
controls. Four field-value mutants, reordered output, missing fourth-byte
preflight and delayed preflight mutants also fail meaningfully. The canonical
candidate changes eight bytes of the unstamped baseline Wasm; adding the normal
layout stamp reproduces the locked full-build module exactly.

The Node 24 locked full build and nineteen focused checks pass: whole window
and client RECT suites, invalid/retired/Win16 RECT controls, shared RECT,
MapWindowPoints, client/screen conversion, class-name/lifetime checks,
window/timer retirement, shared authority, nonclient metrics, placement,
AdjustWindowRect roundtrip, effective/fullscreen client RECT and
check-load-pe-callers. The exact module hashes, source diff, binary diff,
mutants, supervised logs and closure receipts are retained in the run.

Source/module intervals were announced to FIFAConsumer4816 and SimGolfTee4820;
their published pins and source ownership were preserved. Frozen coordinator
actions, GetProcAddress4696 and old pointer work were untouched. No independent
Windows ground-truth or simultaneous-destruction claim is made.
