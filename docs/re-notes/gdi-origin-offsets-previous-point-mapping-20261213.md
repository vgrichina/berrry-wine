# OffsetWindowOrgEx / OffsetViewportOrgEx previous POINT mapping — 2026-12-13

Evidence: `scratch/runs/gdi-origin-offsets-previous-point-mapping-20261213T4996/`.
Windows 98 emulator guest GDI compatibility engineering with an authored public
PE. No original-game, browser, performance, Windows-reference, Wine, Boat or
deployment claim. CI is unverified. Frozen actions, including 4696/2928/4840
and the entire 4896 batch, remain untouched.

Both offset APIs used gs32 for both previous-origin LONG outputs. A LONG
crossing two independently live shared allocations faults although every POINT
byte is positively readable and writable. Each baseline API has 18 fresh
scopes: ten valid-RW failures and eight passing controls. The failures cover
all six within-LONG cuts on a memory DC, representative client/window DCs,
and signed coordinates. Ordinary storage, a single shared allocation, the seam
between fields and all seven discontinuous sparse seams pass already.

Exactly four calls change to the unchanged getcursorpos_store_long helper
used by OriginSetPair4980. Both cached old coordinates are retained. The order
is old X output, old Y output, then both new origin updates, using the existing
signed/wrapping i32 additions. The helper admits an entire shared LONG before
writing it and retains that scalar's starting authority. Ordinary/sparse
storage still follows gs32. NULL output, DC lookup/adoption, BOOL/LastError,
providers, drawing, SaveDC/RestoreDC and other APIs are unchanged.

The new public-PE regression calls checkLoadPeEntry(e.load_pe(image.length)),
then interpreted PUSH/CALL/RET through public imports. Independent origin
getters verify literal old coordinates versus old + delta, including negative,
nonzero, zero and wrapping deltas on both axes. It checks full output guards,
stdcall cleanup, complete call stack/code, nonvolatile registers, map mode,
the other origin and nested saved DCs. Representative cases also save before
an offset and restore the old state afterward. Existing invalid-HDC success
and ordinary invalid-storage behavior are characterized without changing them
or claiming Windows invalid-pointer parity.

Each candidate API passes 19 fresh scopes, 96 cases and 25,604 checks. Its
whole matrix has 81 cases and 15,821 checks: actual TIDs 1–16 in each of two
independent 512 MiB memories, TID-16 rejoin, and seven cross-process shared
writes preserving the owner's entire linear-memory hash. Provider, state,
thread and seam cases are representative rather than a Cartesian product.

Eight fresh terminal tail/pool faults per API prove scalar atomicity,
X-before-Y and unchanged captured DC-table bytes after output failure. No
terminal receiver export is contacted again. Three missing sparse suffix
cases per API preserve unrelated physical-decoy allocations. NULL output
updates state without contacting output authority.

The retained initial baseline fixture differs from the final fixture only by
an optional save/restore check used in two whole-matrix cases. Baseline paths
are unchanged. Exact reversion and mutant runs use the final fixture.

Exact source reversion reproduces baseline module bytes and both field
failures in each API. Six runtime mutants per API fail their intended oracles:
scalar X, scalar Y, reversed outputs, partial X, advancing X state before a
Y fault, and assigning delta X instead of adding it. Candidate source is
restored exactly. Binary comparison identifies only the two offset function
bodies as changed; all non-code sections are identical.

Baseline module SHA-256:
`32c3fedbfd6d673102bdaf2549a4a510b4d1999f00b7bb3d483dd7cb8ed9a79f`.
Candidate module SHA-256:
`7691bd679da7a641b94eda09d9fcc8cd2493c83c11f65f42c275a6602128e3e2`.
Both have 2,809,190 bytes; source/compiler identities are retained in the run.

Locked Node 24 full builds, seventeen focused GDI regressions, the new default
38-scope suite and check-load-pe-callers pass. Final canonical module bytes
match the tested candidate. Source/compiler hashes, exact Git differences,
owned new-file recovery patches, publication and native closure evidence are
retained. Native supervision covers recorded identities and sampled descendants,
not unseen fork/exit intervals. Bare Node fixtures have no browser memory,
render or audio Stop acknowledgement. Boat ID/state/expiry/create/delete/stop
receipt are all null.
