# GetWindowExtEx / GetViewportExtEx whole SIZE mapping — 2026-12-13

Evidence: `scratch/runs/gdi-extent-getters-whole-size-mapping-20261213T4968/`.
This is Windows 98 emulator compatibility engineering for guest programs.
The public PE is authored; it establishes no original-game, performance or
Windows-reference behavior. No Boat box, browser, deployment or private DC
state writes are involved. CI needs its own actual receipt and is unverified.

Both getters originally write SIZE.cx and SIZE.cy with gs32. A LONG crossing
two independently live shared allocations faults although all eight SIZE
bytes are positively readable and writable. Per API, the final baseline has
26 fresh scopes: 12 valid-RW failures and 14 passing controls/observations.
The six within-LONG cuts are exercised on a memory DC; separate client/window
DC and signed-state probes reproduce both field failures. Ordinary output,
one allocation, the seam between fields, and all seven discontinuous sparse
seams already pass. A cx fault writes neither field; a cy fault preserves the
completed cx and the cy sentinels. An initial fixture adaptation shadowed a
function name and stopped on TypeError; that scope and its preceding attempts
are retained and excluded. Corrected baseline scopes are fresh.
An inherited fixed-slot wait later expired before launching a guest test;
its receipt is excluded. Fresh cause checks use bounded admission across
available slots; independent-memory pairs acquire two locks together.

Only four calls change: both fields in BOTH APIs now use the unchanged
getcursorpos_store_long helper reused by OriginPair4956. Each shared LONG is
fully admitted before its bytes are written, retaining its starting authority
through the pool boundary. cx finishes before cy admission. Ordinary/sparse
outputs retain gs32. DC lookup/adoption, NULL rejection, BOOL/stdcall/LastError,
mapping modes, state offsets and formulas, setters/scaling, SaveDC/RestoreDC,
all helpers and providers are unchanged.

The new public-PE regression calls checkLoadPeEntry(e.load_pe(image.length)).
It checks fresh MM_TEXT defaults before setters, then authors distinct nonzero
signed extents in MM_ANISOTROPIC through public setters. Setter previous-SIZE
outputs independently verify nested relative/absolute DC restoration and the
other extent's isolation. Literal values include (1,2), negative dimensions,
INT_MIN and INT_MAX. Return value, LastError, complete stack/code, nonvolatile
registers, stack cleanup, both signed fields and guards are checked.

Each candidate API passes 27 fresh modes, 216 cases and 43,195 checks. Its
whole matrix has 193 cases and 30,222 checks, actual TIDs 1–16 in each of two
independent 512 MiB memories, TID-16 rejoin, and seven cross-process shared
writes preserving the owner's entire linear-memory hash. All shared and
sparse seam positions are covered, without a provider/thread/state Cartesian
product. Two emulator slots enclose independent-memory pairs.

Per API, twelve separate terminal tail/pool faults prove scalar atomicity,
cx-before-cy order and retained starting authority. Seven missing sparse
suffixes preserve unrelated physical-decoy allocations. Invalid/retired DCs
and NULL do not contact output authority. Ordinary readonly, unowned, wrap,
unmapped and boundary sink behavior is characterized unchanged; no Windows
invalid-pointer parity is claimed. Terminal receivers are never recontacted.

Exact source reversion reproduces baseline module bytes and both field
failures in each API. Five meaningful mutants per API target scalar cx alone,
scalar cy alone, reversed field order, eager whole-SIZE shared admission and
partial cx writes. Each is rejected at its intended oracle. Candidate source
is restored exactly. The baseline module is
`0aedd788592656167257ad844af5daaa51f0ef33c85c45a0786f79c7651aadf7`;
the candidate is
`f475e203b85d87064d387ca1863ec2a4cd02ad963eb959c482b2c65c92a73b6e`.
Both have 2,809,161 bytes; only the two getter function bodies differ, with all
non-code sections identical. Locked Node 24 full builds, fourteen focused GDI
regressions, the new default suite and check-load-pe-callers retain receipts.

The run retains exact source/compiler hashes, source and binary differences,
owned new-file patches, qualification, publication and native closure evidence.
Native receipts cover recorded identities and sampled descendants, not unseen
fork/exit intervals. Bare Node fixtures have no browser memory/render/audio
Stop acknowledgement. Boat ID/state/expiry/create/delete/stop receipt are null.
All frozen automatic-review actions remain untouched.
