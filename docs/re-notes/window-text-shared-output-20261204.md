# GetWindowText allocated shared output, 2026-12-04

Run: `20261204-refill-1104-windowtext-shared` in `scratch/runs/`.
This is emulator window-text compatibility for games. No game binary, real-user
input, Wine reference, browser route or benchmark box was involved.

Inspection found no equivalent allocated-HEAP_SHARED public compiled-x86 test.
`test-getwindowtext-sparse-output.cjs` exercises extracted production handlers
with synthetic page mappings; `test-defwndproc-caption-read.cjs` covers ordinary
caption behavior through other public routes. Neither substitutes for this test.

The new `test/test-window-text-shared-output.js` loads an authored PE into the
normal compiled module, resolves public USER32/KERNEL32 exports, registers a
class with an authored x86 procedure tail-calling DefWindowProcA, and creates
an ordinary, unowned WS_OVERLAPPEDWINDOW with literal title `Az7_qP!2`.
HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and HeapValidate establish actual
live shared allocations. The output is compared with a linear allocation;
no synthetic sparse pages or private handler invocation is used.

The independently written byte oracles are `417a375f71502132` (A) and
`41007a0037005f007100500021003200` (W). Capacities 0, 1, 5, 8, 9 and 48
expect counts 0, 0, 4, 7, 8 and 8, respectively. Positive capacities include
the terminator, while return counts exclude it; the W units are WCHARs.
This follows the documented [A contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtexta)
and [W contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtextw).
The zero-capacity no-write case is an additional emulator boundary control.

Each query checks all 128 allocation bytes, an inactive output allocation,
an unrelated shared allocation, exactly one NUL character for positive
capacities, the complete 4096-byte call stack, stdcall ESP, EBX/EBP/ESI/EDI,
and zero retained/overflowed guest spans. Window callbacks permit their normal
lower-stack use during creation/destruction. Cleanup destroys the window,
verifies its retirement, unregisters the class, frees every shared allocation,
destroys the shared heap, unloads USER32, frees guest allocations and stops audio.

Baseline module SHA-256:
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`.
Both A and W independently
throw `ESHAREDHEAP_LINEAR_ACCESS` at shared capacity 1 after the linear controls
pass. Both failure scopes complete cleanup. Final baseline reruns exercise all
six linear capacities first and reproduce the same shared failure.

The narrow repair changes only the retained ordinary-title output loop in
`window_text_ansi` to guest-authority `gs8` writes and changes the initial
GetWindowTextW terminator to `gs16`. Its existing conversion already uses guest
stores. Lookup, title import/storage, control dispatch, host fallback, encoding,
return values and capacity policy are otherwise untouched.

Validation:

- Normal and compatibility compiled modules each pass 24 queries / 59 public
  x86 calls, including full guards, ABI and cleanup.
- `flock /tmp/wine-build.lock bash tools/build.sh` passes all mandatory gates.
- The existing sparse diagnostic improves from 303 PASS / 150 FAIL to
  390 PASS / 63 FAIL. All 108 ordinary local-title cases pass, and no previously
  passing case becomes a failure. Remaining control/host/scratch failures are
  outside this bounded ordinary-title repair; this diagnostic is not reported
  as an entirely passing regression.
- Retained compiler facts match 151/152 current input files. The unrelated
  `09a5b-handlers-window-late.wat` changed after this build; both repaired files
  match their recorded compiler hashes. Exact loaded modules are retained.

Publication boundary: `09a-handlers1-user.wat` also contains foreign uncommitted
DestroyWindow/GetClassName changes. The source repair and its dependent new test
remain tested, uncommitted WIP in the shared tree; no foreign hunks are committed.
The run retains a reverse-checked minimal `implementation.patch`, the owned new
test patch, relevant full Git diffs, module identities and supervised receipts.
This independent note is the only published file for this task.

An initial evidence-matrix helper joined an already absolute directory twice;
that scope exited before running the fixture. Its log/receipt are retained,
the helper was corrected, and its task-owned empty directories were removed.
All actual fixture runs take a weighted emulator flock and finite supervision
with a 6 GiB disk floor. No Boat box was created: box ID/state/expiry/stop receipt
are all null. Evidence publication is `result.json` last.
