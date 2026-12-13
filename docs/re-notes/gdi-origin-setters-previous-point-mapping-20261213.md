# SetWindowOrgEx / SetViewportOrgEx previous POINT mapping — 2026-12-13

Evidence: `scratch/runs/gdi-origin-setters-previous-point-mapping-20261213T4980/`.
This is Windows 98 emulator compatibility engineering for guest programs.
The authored public PE establishes no Windows-reference, original-game,
browser or performance claim. No Wine, Boat box or deployment is involved.
CI remains unverified without its own actual receipt. All frozen review
actions, including 4696/2928/4840 and the entire 4896 batch, remain untouched.

Both setters used gs32 for both previous-origin LONG outputs. A LONG spanning
two independently live shared allocations faults despite all eight POINT
bytes being positively readable and writable. Each API has 26 fresh baseline
scopes: 12 valid-RW failures and 14 passing controls/observations. The failures
cover all six within-LONG cuts on a memory DC, both fields on client/window
DCs, and signed coordinates. Ordinary storage, one shared allocation, the seam
between fields and all seven discontinuous sparse seams already pass. X faults
leave both scalars untouched; Y faults preserve completed X and untouched Y.

Exactly four source calls change to the unchanged getcursorpos_store_long
helper reused by OriginPair4956 and ExtentPair4968. Each shared LONG retains
its starting authority and admits all four bytes before writing. The existing
order remains old X output, old Y output, then new X/Y state. There is no eager
whole-POINT check. DC lookup/adoption, optional NULL output, return/LastError,
signed values, providers, mapping modes, drawing, saved DCs, all other APIs
and the helper body remain unchanged. Ordinary/sparse scalars still use gs32.

The regression uses checkLoadPeEntry(e.load_pe(image.length)), public imports
and interpreted PUSH/CALL/RET. Independent origin getters verify fresh DCs,
literal previous versus new origins, the other origin's isolation, nested
SaveDC and relative/absolute RestoreDC. Old coordinates include negative
values and INT_MIN/INT_MAX; new coordinates are distinct signed literals.
Exact BOOL, LastError, complete setter stack/code, stdcall cleanup, nonvolatile
registers and output guards are checked. Existing setters' invalid-HDC success
and default previous output are characterized without changing that policy;
optional NULL still updates the origin without contacting output authority.

Each candidate API passes 27 fresh modes, 208 cases and 46,825 checks. The
whole matrix has 193 cases and 33,770 checks, actual TIDs 1–16 in each of two
independent 512 MiB memories, TID-16 rejoin and seven cross-process shared
writes preserving the owner's entire linear-memory hash. Provider, state,
thread and seam coverage is finite rather than a Cartesian product.

Twelve separate terminal tail/pool faults per API prove scalar atomicity,
X-before-Y and retained starting authority. Already captured raw DC-table
bytes remain identical after every fault, so neither origin coordinate updates
early. No terminal receiver export is contacted again. Seven missing sparse
suffixes per API preserve unrelated physical-decoy allocations. Ordinary
readonly, unowned, wrap, unmapped and pool-boundary behavior is characterized
unchanged; no Windows invalid-pointer parity is claimed.

Exact source reversion reproduces baseline module bytes and both field
failures in each API. Six runtime mutants per API target scalar X, scalar Y,
reversed outputs, eager shared POINT admission, partial X writes and advancing
only X state between completed old X and faulting old Y. Each fails its intended
oracle. Two initial compile-only state mutants also disturbed NULL setup and
were excluded before runtime testing; state-variants.json records the isolated
replacements. Candidate source is restored exactly. Binary comparison confirms
only the two setter function bodies differ and non-code sections are identical.

A concurrent normal pull imported committed uop-compiler/snapshot changes during
late initial qualification. The full build passed, but the subsequent candidate
byte-identity assertion failed before another emulator scope launched. Initial
evidence is retained. The `current/` phase repeats the complete baseline and
candidate matrices, exact reversion and all twelve selected mutants against the
updated tree; the WATX compiler itself is unchanged. Final build, regression,
source and publication identities refer to that phase.
Its baseline module is
`df12fa0c16de12ed30a6108855fe03cb864daae421c29affa99bf58c358eaa83`;
the candidate is
`32c3fedbfd6d673102bdaf2549a4a510b4d1999f00b7bb3d483dd7cb8ed9a79f`.
Both have 2,809,190 bytes.

Locked Node 24 full builds, sixteen focused GDI regressions, the new default
suite and check-load-pe-callers retain receipts. Exact source/compiler hashes,
source/binary differences, owned new-file recovery patches, publication and
native closure evidence are retained. Native supervision covers recorded
identities and sampled descendants, not unseen fork/exit intervals. Bare Node
fixtures have no browser memory/render/audio Stop acknowledgement. Boat
ID/state/expiry/create/delete/stop receipt are all null.
