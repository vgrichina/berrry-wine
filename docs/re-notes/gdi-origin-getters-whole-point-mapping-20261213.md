# GetWindowOrgEx / GetViewportOrgEx whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/gdi-origin-getters-whole-point-mapping-20261213T4956/`.
This bounded batch is Win32/GDI compatibility inside the Windows 98 emulator.
It uses an authored public PE, without original games, browsers, performance
runs, Boat boxes, Wine/Windows reference runs, deployment or private DC writes.
Foreign files and all frozen rejected actions remain untouched.

Both getters have the same defect: each originally writes X and Y using gs32.
A DWORD spanning independent live shared allocations fails even though every
one of the eight POINT bytes is positively readable and writable. The baseline
module `4b064fcafda515f0e5bbb740e199e3b51f8c25ef9ff977cbbb8962c1bce48362`
has 24 valid-output failures per API: X/Y cuts 1–3 for memory, client and whole
window DCs, plus signed states. X failures preserve external sentinels; Y
failures preserve completed X and leave Y untouched. Ordinary output, a single
shared allocation, the field-boundary seam and discontinuous sparse backing
already pass. Each API has 59 fresh baseline scopes, including 35 passing
controls or invalid-storage observations.

Only the four getter output calls change, to the unchanged
getcursorpos_store_long helper already used by GetBrushOrgEx. Each LONG keeps
its starting shared authority through all four bytes and admits the full DWORD
before writing any byte. X completes before Y admission; there is no eager
whole-POINT validation. Ordinary and sparse scalars retain their gs32 path.
Provider/DC lookup and adoption, NULL failure/no-write, BOOL/stdcall/LastError,
origin fields and formulas, setters, drawing transforms, saved DC restoration,
global scalars, allocator, host and the helper body remain unchanged.

The parameterized public-PE regression covers each complete API. Public origin
setters author literal signed states, including INT_MIN/INT_MAX, while the other
origin holds a distinct signed value. Nested SaveDC, relative inner RestoreDC
and absolute outer RestoreDC are independently checked using setters' previous
POINTs and guards; the other origin is checked through every restore. Fresh DC
getters run before any setter. Exact return, stack cleanup, entire call code and
stack, nonvolatile registers, LastError, both fields and guards are checked.
The PE uses checkLoadPeEntry(e.load_pe(n)).

Each candidate API passes 27 fresh modes, 216 counted cases and 40,025 checks;
the whole matrix contributes 193 cases and 28,192 checks. Two independent 512 MiB
memories exercise actual public TIDs 1–16 and PIDs, TID-16 receiver rejoin and
seven cross-process writes to shared allocations while the owner's entire
linear-memory hash stays unchanged. All seven shared seams, all seven valid
sparse seams, signed origins and supported DC providers are covered without a
large Cartesian suite.

Per API, twelve separate terminal tail/pool faults prove DWORD atomicity,
completed X before Y, and starting-address authority beyond pool end. Seven
missing sparse suffixes preserve unrelated physical-decoy allocations. Invalid
and retired DCs and NULL reject without output-authority contact or writes.
Ordinary read-only/unowned, unmapped, wrap and boundary sink behavior is
characterized unchanged. No Windows invalid-pointer parity is claimed. A
terminal receiver is never contacted again; observations use external shared
authority or already captured raw memory.

Exact full-source reversion reproduces baseline module bytes and independent
X/Y failures for both APIs. Five meaningful mutants per API are rejected:
scalar X alone, scalar Y alone, reversed field order, shared-only eager POINT
admission and partial X writes. Candidate source is restored exactly. Candidate
module `0aedd788592656167257ad844af5daaa51f0ef33c85c45a0786f79c7651aadf7`
has the same 2,809,161 bytes as baseline; only the two getter function bodies
differ and all non-code sections remain identical. Locked Node 24 full builds
reproduce the candidate. Twenty-seven focused origin/DC/current-position/cursor
regressions, the new default suite and check-load-pe-callers retain receipts
and exact test hashes. CI remains unverified.

The run retains exact source/compiler hashes, relevant source and binary
differences, recovery patches for owned new files and existing untracked test
inputs, qualification and publication receipts. Native receipts establish
closure for recorded identities and sampled descendants, not unobserved
fork/exit intervals. Bare Node tests have no browser StopMemory/render/audio
acknowledgement. Boat ID/state/expiry/create/delete/stop receipt are all null.
