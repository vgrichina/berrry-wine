# GetBrushOrgEx whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/getbrushorgex-whole-point-mapping-20261213T4948/`.
This is Windows 98 emulator Win32/GDI compatibility using a compact authored
public PE. No original game, browser, external target, performance run, Boat
box, Wine/Windows reference, deployment or private-state writes were needed.
Foreign work and all frozen rejected actions remain untouched.

The original getter performs two gs32 stores from canonical brush-origin state.
A shared DWORD cannot span independently live allocations through that scalar
operation: all eight POINT bytes can be positively readable/writable while
GetBrushOrgEx throws ESHAREDHEAP_ACCESS. Baseline module
`f1b15ed91283c260bcc334489106edf8f35b1eb24a73d62f8a5d36afa56404d9`
fails six allocation seams per DC provider: cuts 1–3 inside X or Y. X failures
preserve all external sentinels. Y failures preserve completed X and leave Y
untouched. Ordinary output, one shared allocation, the field-boundary seam and
discontinuous sparse backing already pass.

Only GetBrushOrgEx's two output calls change, both to the unchanged
getcursorpos_store_long helper. Each LONG retains its starting shared authority
through all four bytes, including beyond pool end, and admits the full scalar
before writing any byte. X completes before Y admission; there is no eager
whole-POINT validation. Ordinary and sparse scalars retain their gs32 path.
Provider/DC/NULL admission, canonical DC lookup/adoption, gdi_dc_aux_get offsets
8/12, SetBrushOrgEx storage/setter, saved DC restoration, pattern rendering,
BOOL/stdcall/LastError, helper body, global scalars, allocator and host remain
unchanged.

The final baseline has 59 fresh scopes: 24 valid-RW failures and 35 passing
controls/invalid-storage observations. All three providers (memory, client and
whole-window DC) cover ordinary, one-allocation and seven adjacent-allocation
seams; signed states cover both fields. Candidate qualification passes 27 fresh
modes, 216 counted cases and 37,182 checks. The whole matrix alone has 193 cases
and 26,005 checks. Two independent 512 MiB memories exercise actual public TIDs
1–16 and PIDs, TID-16 receiver rejoin and seven cross-process shared writes
while the owner's entire linear-memory hash stays unchanged.

Public SetBrushOrgEx authors literal signed states including INT_MIN/INT_MAX.
Every state oracle uses nested SaveDC, changed brush origins, relative inner
RestoreDC and absolute outer RestoreDC; SetBrushOrgEx's previous POINT confirms
both restored states with guards, without direct DC field writes. Fresh window
DCs are first admitted by the getter itself. Nonzero mapping origins remain
independent. Complete call code/stack, nonvolatile registers, exact return and
stdcall, LastError, both fields and every output guard are checked.

Separate fresh modes cover twelve ordered shared tail/pool faults, all seven
valid discontinuous sparse seams and seven genuinely missing sparse suffixes
with unrelated physical-decoy sentinels. Missing shared bytes use external
caller-authority observations; terminal receiver exports are never contacted
after a fault. Invalid/deleted DC and NULL admission reject without authority
contact or writes. Existing ordinary read-only/unowned, unmapped, wrap and
pool-boundary sink effects are characterized and unchanged. These observations
do not claim Windows invalid-pointer parity.

Exact full-source reversion reproduces baseline module bytes and independent
X/Y failures. Five cause mutants are rejected: scalar X alone, scalar Y alone,
reversed field order, eager final-byte prevalidation and partial X writes.
Candidate source is restored exactly. Candidate module
`4b064fcafda515f0e5bbb740e199e3b51f8c25ef9ff977cbbb8962c1bce48362`
is 2,809,161 bytes, the same size as baseline. Only one compiled function body
changes; all non-code sections remain identical. Locked Node 24 full builds
reproduce the candidate. Twenty-five focused brush/DC/current-position/cursor mapping
regressions and check-load-pe-callers receipts retain exact test hashes.
The authored PE calls checkLoadPeEntry(e.load_pe(n)).

A redundant extra single-case baseline launch waited on Warcraft's occupied
slot1 and timed out before an emulator started. Its empty log failed the
wrapper's expected-error text assertion. It is excluded from qualification,
never retried, and its normal native closure is retained. An initial eager
validation mutant contacted shared authority even for ordinary output and
faulted during setup; that mutant is excluded. Its corrected shared-only
variant reaches the intended Y fault and is rejected by the completed-X oracle. The complete baseline
and candidate use slot2, with slot2+3 for two-memory scopes.

Source/compiler hashes, exact relevant source/binary differences, owned new-file
patches, test qualification, native closure and publication receipts live in the
run. CI remains unverified without a CI receipt. Native closure covers recorded
identities and sampled descendants, not unobserved fork/exit intervals. Bare
Node tests have no browser StopMemory/render/audio acknowledgement. Boat
ID/state/expiry/create/delete/stop receipt are all null.
