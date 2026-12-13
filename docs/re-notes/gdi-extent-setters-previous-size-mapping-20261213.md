# SetWindowExtEx / SetViewportExtEx previous SIZE mapping — 2026-12-13

Evidence: `scratch/runs/gdi-extent-setters-previous-size-mapping-20261213T5008/`.
Windows 98 emulator guest GDI compatibility engineering with an authored public
PE. No original-game, browser, performance, Windows-reference, Wine, Boat or
deployment claim. CI is unverified. Frozen actions, including 4696/2928/4840
and the entire 4896 batch, remain untouched.

Both setters used gs32 for both previous-size LONG outputs. A LONG crossing
two independently live shared allocations faults although every SIZE byte is
positively readable and writable. Each baseline API has 18 fresh scopes:
ten valid-RW failures and eight passing controls. The failures cover all six
within-LONG cuts on a memory DC, representative client/window DCs, and signed
extents. Ordinary storage, one shared allocation, the seam between fields and
all seven discontinuous sparse seams pass already.

Exactly four calls change to the unchanged getcursorpos_store_long helper.
The order remains old cx output, old cy output, mapping-mode test, zero test,
then state updates. Modes 1–6 ignore all requests including zero and succeed;
modes 7–8 require each dimension to be nonzero, including acceptance of the
disjoint bit pair (1,2). Each shared LONG is admitted before any byte writes,
retaining its starting authority. Ordinary/sparse output follows gs32. NULL
optional output, DC lookup/adoption, BOOL/stdcall/LastError, providers, drawing,
SaveDC/RestoreDC, getters, scaling and origins are unchanged.

The new public PE uses checkLoadPeEntry(e.load_pe(image.length)), interpreted
PUSH/CALL/RET and public imports. Independent getters verify old output and
requested new state, signed/extreme extents, each zero axis, both zeros, the
other extent, and nested relative/absolute DC restoration. Selected calls save
before the setter and restore afterward. Complete output guards, call stack,
code, nonvolatile registers and stdcall cleanup are checked. The mapping-mode
matrix obtains the old SIZE independently before each tested request rather
than inventing fixed-mode defaults.

Each candidate API passes 22 fresh scopes, 140 counted cases and 31,815 checks.
The whole matrix has 85 cases and 16,791 checks: actual TIDs 1–16 in each of
two independent 512 MiB memories, TID-16 rejoin, and seven cross-process shared
writes preserving the owner's entire linear-memory hash. Provider, state,
thread and seam cases are representative rather than a Cartesian product.
Independent-memory pairs acquire two available emulator slots together, using
nonblocking rollback on a race and never waiting with a partial reservation.

Ten fresh terminal fault scopes per API check scalar atomicity, cx-before-cy
and unchanged captured DC-table bytes after output failure. These include
zero requests in adjustable and fixed mode, proving old output precedes both
validation paths. Terminal receivers are never recontacted. Three missing
sparse suffix cases per API preserve unrelated physical-decoy allocations.
Existing invalid/retired-DC success and ordinary invalid-storage behavior are
characterized without changing them or claiming Windows invalid-pointer parity.

An initial sparse-tail fixture still expected origin addition instead of
extent replacement. Its process closed; three off-baseline expectations were
corrected and the failed case ran fresh. Completed unchanged paths were reused
in the candidate matrix. Initial fixture recovery and hashes are retained;
the final default suite validates every mode with the final fixture.

Exact source reversion reproduces baseline module bytes and both field
failures in each API. Five selected runtime mutants per API fail their intended
oracles: scalar cx, scalar cy, reversed outputs, partial cx, and precommitting
cx state before a cy fault. An earlier state mutant also removed the NULL-path
update and failed fixture preparation; it is retained but excluded from the
causal count. The corrected mutant duplicates the premature update and keeps
normal preparation intact. Candidate source is restored exactly.

Baseline module SHA-256:
`7691bd679da7a641b94eda09d9fcc8cd2493c83c11f65f42c275a6602128e3e2`.
Candidate module SHA-256:
`d38bbd660153cfac967da61a4c3157f4502b15d90cf73ce7ba551cdbef650ee3`.
Both have 2,809,190 bytes; only the two setter bodies differ, and every non-code
section is identical. Exact include/compiler/build inputs are retained and
reconciled against Git; source/compiler changes require fresh qualification.

Locked Node 24 full builds, eighteen focused GDI regressions, the new default
44-scope suite and check-load-pe-callers pass. Final canonical module bytes
match the tested candidate. Source/compiler hashes, exact Git differences,
owned new-file patches, publication and native closure evidence are retained.
Native supervision covers recorded identities and sampled descendants, not
unseen fork/exit intervals. Bare Node fixtures have no browser memory, render
or audio Stop acknowledgement. Boat ID/state/expiry/create/delete/stop receipt
are all null.

The inherited focused runner initially reserved two slots for a one-memory
fixed-extents test. Its finite admission expired without launching that test.
The receipt is retained; a fresh runner uses one slot for one-memory tests and
waits without any reservation before admitting the remaining memory pairs.
Automatic review rejected removal of the task's temporary board-read file
`/tmp/extent5008-board-before.txt` because the command used rm -f. That removal
was not retried or reached through another route; the file remains untouched.
