# GetCaretPos whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/getcaretpos-whole-point-mapping-20261213T4912/`.
This is Windows 98 emulator guest API compatibility using a compact authored
public PE, without real-user input capture or external targets. No original
game, browser, Wine, Windows reference, performance benchmark, Boat box,
private-state investigation or deployment was used.

Baseline module `43f3204cd265f2cc0b97c3f24c943941e5b4ba448021eb360411acb818a60d42`
rejects six valid RW destinations: cuts 1–3 inside each POINT LONG across
independently live adjacent HEAP_SHARED allocations. Every output byte is
positively read/write authorized. Six signed-extreme counterparts also fail.
Ordinary output, one shared allocation and the X/Y field boundary pass.
The final baseline series has 33 fresh scopes: 12 valid-storage failures and
21 passing controls, including all seven discontinuous sparse seams and
separate invalid-storage cases.

Only GetCaretPos's two output calls change. Both reuse the unchanged
`getcursorpos_store_long` helper from `31b090961`, also used by GetClipCursor.
The scalar's starting shared authority admits all four bytes before writing
any byte, including later bytes outside the pool. X completes before Y is
validated; there is no eager whole-POINT check. The existing NULL success
and no-write guard remains. Caret coordinates, CreateCaret/SetCaretPos,
blink/visibility, global scalar/mapping functions, allocator, host and input
lifecycle code remain unchanged. No helper body or duplication census changes.

The bounded public-PE matrix uses checked load_pe, two independent 512 MiB
process memories, actual public TIDs 1–16 and PIDs, fresh TID-16 rejoin and
cross-process shared output. It tests all seven shared seam positions, full
signed LONG extremes, asymmetric values, ordinary and discontinuous sparse
storage, return/stdcall/LastError behavior, nonvolatile registers, entire
caller code and stack, output sentinels, owner/visibility and span closure.
The whole matrix passes 153 cases and 8,298 checks. All coordinates are
authored with public SetCaretPos, including on each independent receiver.

Separate fresh processes cover missing bytes at shared allocation tails and
pool end: both fields, cuts 1–3. Each preserves the current DWORD and completed
X prefix, and retains shared authority through the first unavailable byte.
Terminal receivers are never contacted afterward; captured raw linear memory
and the external shared authority provide the fault evidence. A valid final
eight-byte POINT and Y starting outside the pool retain their existing policy.
NULL, unmapped, wrap, read-only and unowned sparse controls match baseline.
Ordinary gs32 can write backing marked read-only; these controls are separated
from valid RW storage and make no Windows invalid-pointer parity claim.

Exact full-source reversion through the canonical compiler reproduces the
baseline module byte for byte and reproduces the valid-storage failure.
Five cause mutants fail their intended oracles: restore gs32 for X alone,
restore it for Y alone, reverse field order, eagerly check the final POINT
byte, and write X bytes without preflight. The source is restored exactly
after each compile series. The preliminary overlay compile omitted the
canonical layout-stamp custom section and was excluded, with its failed
comparison and unstamped module retained; canonical recompilation resolves it.

Candidate module `1ecf77bea01016b54175d1571c51cf152c6fd6c0a3971eaa199de92eb3aefc00`
is the same size as baseline (2,809,168 bytes). Locked Node 24 full builds
match it exactly. Nineteen fresh candidate scopes pass, including the twelve
terminal fault cases, plus the default tracked suite. Fifteen focused caret,
cursor, clip and window-mapping/load-PE regressions and
`node tools/check-load-pe-callers.js` pass. The existing caret regression
also verifies signed sparse mapping and 112 visibility checks.

Exact source/compiler/test hashes, owned patches, modules, native receipts,
publication receipts and recorded PID absence are retained in the run.
CI is unverified without a CI receipt. Native closure covers recorded
identities and sampled descendants, not unobserved fork/exit intervals.
Bare Node runs have no browser StopMemory/render/audio acknowledgement.
All frozen rejected actions and foreign owners remain untouched, including
the 4840 cleanup and Warcraft4896 rejected postpublication batch.
