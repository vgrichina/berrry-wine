# GetCurrentPositionEx whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/getcurrentpositionex-whole-point-mapping-20261213T4936/`.
This is Windows 98 emulator Win32/GDI compatibility using a compact authored
public PE. No original game, browser, external target, real-user input,
performance benchmark, Boat box, Wine/Windows reference or deployment was used.
All frozen rejected actions and foreign files remain untouched.

The original getter already writes X before Y through two gs32 calls, but a
shared DWORD cannot cross independently live allocations using that scalar
operation. All eight POINT bytes can be positively readable/writable while
such a store throws ESHAREDHEAP_ACCESS. Baseline module
`9adfde917c09495da21f17fe294ab9be73189975f2b2d50648cd932f34589845`
fails six allocation seams per DC provider: cuts 1–3 inside X or Y. X failures
leave all external shared sentinels intact; Y failures preserve completed X
and leave Y untouched. The field-boundary seam, a single shared allocation,
ordinary output and discontinuous sparse backing already pass.

Only GetCurrentPositionEx's two output calls change, both to the unchanged
getcursorpos_store_long helper. Each LONG retains its starting shared authority
through all four bytes, including beyond pool end, and admits the complete
scalar before writing any byte. X completes before Y admission; the handler
adds no eager whole-POINT validation. Ordinary and sparse scalars retain their
existing gs32 path. Canonical DC lookup, supported lazy window DC adoption,
DC state fields 12/16, MoveToEx/LineTo/drawing position, NULL failure/no-write,
BOOL/stdcall/LastError, helper body, global scalars, allocator and host remain
unchanged.

Final baseline qualification has 59 fresh scopes: 24 valid-RW failures and
35 passing controls/invalid-storage observations. All three providers (memory,
client and whole-window DC) cover ordinary, one-allocation and seven adjacent
allocation seams. Additional signed states cover both fields. Candidate
qualification passes 27 fresh modes, 216 counted cases and 18,309 checks;
the whole matrix alone has 193 cases and 10,048 checks. Two independent 512 MiB
process memories exercise actual public TIDs 1–16 and PIDs, TID-16 receiver
rejoin, and seven cross-process shared writes with owner linear-memory hashes
unchanged. Public MoveToEx authors literal signed logical positions, including
INT_MIN/INT_MAX; nonzero mapping origins remain independent of current position.
Fresh window DCs are queried before MoveToEx. Caller code, complete call stack,
nonvolatile registers, exact return/stdcall, LastError, both fields and every
output guard are checked.

Separate fresh modes cover twelve ordered shared tail/pool faults, all seven
valid discontinuous sparse seams and all seven genuinely missing sparse
suffixes with unrelated physical-decoy sentinels. Missing shared bytes use
external authority observations; terminal receiver exports are never contacted
after a fault. Invalid/deleted DC and NULL admission reject without authority
contact or writes. Existing ordinary read-only/unowned, unmapped, wrap and
pool-boundary sink effects are characterized and unchanged. These observations
do not claim Windows invalid-pointer parity.

Exact full-source reversion reproduces baseline module bytes and independent
X/Y failures. Five cause mutants are rejected: scalar X alone, scalar Y alone,
reversed field order, eager final-byte prevalidation and partial X writes.
Candidate source is restored exactly. Candidate module
`f1b15ed91283c260bcc334489106edf8f35b1eb24a73d62f8a5d36afa56404d9`
is 2,809,161 bytes, the same size as baseline. Only one compiled function body
changes; all non-code sections remain identical. Locked Node 24 full builds
reproduce the candidate. Eighteen focused current-position/DC/cursor/mapping regression
receipts and check-load-pe-callers gate are retained with exact test hashes.
The authored PE calls checkLoadPeEntry(e.load_pe(n)).

Preliminary baseline runs are retained but excluded from the final series:
one observation wrapper incorrectly matched the error message against its
symbolic code; the corrected wrapper checks error.code. A metadata-only Git
read exceeded Node's default buffer before the retained source manifest was
produced; the final manifest uses an explicit bounded buffer. Neither changed
the production hypothesis. Existing regression inputs remain untouched. Owned new test/note
patches are retained in supplemental-test-inputs.

Source/compiler hashes, exact relevant source/binary differences, new-file
patches, test qualification, native closure and publication receipts live in
the run. CI remains unverified without a CI receipt. Native closure covers
recorded identities and sampled descendants, not unobserved fork/exit intervals.
Bare Node tests have no browser StopMemory/render/audio acknowledgement.
Boat ID/state/expiry/create/delete/stop receipt are all null.
