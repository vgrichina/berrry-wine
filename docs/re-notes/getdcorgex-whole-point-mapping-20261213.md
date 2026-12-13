# GetDCOrgEx whole POINT caller mapping — 2026-12-13

Evidence: `scratch/runs/getdcorgex-whole-point-mapping-20261213T4924/`.
This is Windows 98 emulator GDI compatibility using a compact authored public
PE, without an original game, browser, real-user input, external target,
Wine/Windows reference, performance benchmark, Boat box or deployment.

The original handler translated the POINT's start once with g2w, then wrote
both LONGs through raw physical addresses. Baseline module
`1ecf77bea01016b54175d1571c51cf152c6fd6c0a3971eaa199de92eb3aefc00`
rejects even positively RW shared output with ESHAREDHEAP_LINEAR_ACCESS/op12.
The independently live adjacent allocations authorize all eight bytes, including
cuts 1–3 inside either DWORD and the X/Y boundary. External authority reads
prove no byte was changed before that terminal rejection. Memory, client and
whole-window DCs reproduce the same mapping defect.

Discontinuous sparse mappings expose the other consequence of the single
translation: both raw stores assume physical adjacency. For the one-byte X
prefix at the sparse seam, baseline writes X's remaining bytes and all Y into
the unrelated physical decoy while leaving the actual guest-neighbor mapping
unchanged. All seven sparse seams fail independently. Separate missing-suffix
controls establish genuine absent guest authority: a live allocation at an
unrelated guest address happens to occupy the next physical page. With one
valid prefix byte, its first seven A7 sentinels become `01 00 00 95 00 00 00`
for the origin (317,149). With the candidate they remain A7. The public pointer
probe rejects the missing guest suffix and accepts the unrelated allocation.
These are before/after emulator byte effects, not Windows invalid-pointer parity.

Only GetDCOrgEx's two output stores change. Both call the unchanged maintained
getcursorpos_store_long helper. Each shared LONG admits all four bytes before
writing any, retaining its starting authority through pool end. X finishes
before Y is checked; no whole-POINT eager prevalidation is added. Ordinary
scalars follow existing gs32 mapping policy, including independent sparse
translations. DC lookup/adoption, window binding validation, client/window
origin formulas, NULL rejection, BOOL/stdcall/LastError behavior, helper body,
global scalars, allocator and host remain unchanged.

The final baseline series uses 53 fresh processes: 27 valid-storage failures,
three passing ordinary provider controls, and 23 passing invalid-storage or
admission observations. The latter include twelve missing-tail/pool cases,
seven missing sparse suffixes, NULL/wrap sinks, read-only and unowned storage,
and invalid/deleted DCs and retired window bindings. Baseline invalid-storage
observations are distinct from the fixed valid-storage contract.

The final tracked suite passes 27 fresh processes, 208 cases and 18,826 checks. The whole matrix alone
passes 179 cases and 10,991 checks, using two independent 512 MiB process
memories, actual public TIDs 1–16 and PIDs, fresh TID-16 rejoin and seven
cross-process shared writes. Public MoveWindow authors asymmetric signed
origins; GetWindowRect and ClientToScreen independently establish outer/client
origins. Nonzero window/viewport mapping origins on a memory DC still yield
(0,0). All seven adjacent-allocation seams cover both fields for all three DC
providers. Complete output guards, caller code and call stack, nonvolatile
registers, return/stdcall/LastError, per-byte shared authority and span closure
are checked. Separate fresh modes cover all seven valid discontinuous sparse
seams, all twelve ordered shared tail/pool faults, all seven missing sparse
suffixes, final pool-valid storage, pool boundary, and admission controls.
Terminal receivers are never contacted afterward; fault evidence uses captured
linear views and the external shared authority.

Ordinary read-only backing remains writable under existing gs32 policy;
unowned backing remains unchanged. NULL output remains failure/no write.
Unmapped/wrap output now uses each scalar's ordinary sink independently:
the baseline raw pair wrote X at the sink and Y four bytes beyond it, while
the checked pair leaves final Y at the sink and preserves the adjacent DWORD.
Y starting outside the shared pool likewise selects ordinary policy separately.
No broader invalid-pointer contract is asserted.

Canonical exact full-source reversion reproduces baseline bytes and both
shared/sparse failures. Six meaningful cause mutants fail: scalar X alone,
scalar Y alone, reversed field order, eager final-byte prevalidation, partial
X writes, and raw Y output. Candidate source is restored exactly afterward.
Candidate module
`9adfde917c09495da21f17fe294ab9be73189975f2b2d50648cd932f34589845`
is 2,809,161 bytes, seven fewer than baseline. Locked Node 24 full builds
reproduce it exactly. Fifteen focused DC/cursor/mapping regressions and
`node tools/check-load-pe-callers.js` are recorded with their receipts.

Preliminary probes remain in evidence but do not qualify the final series:
the first shared run's wrapper expected the wrong error label; an early whole
matrix incorrectly treated MoveWindow's INT_MIN/CW_USEDEFAULT input as a
literal screen X. The final fixture uses signed numeric offsets with public
origin oracles. No production geometry change was made for that fixture issue.
Earlier test revisions and their runs are retained with their own hashes.

Exact source/compiler/test hashes, relevant source and binary differences,
owned new-file patches, native closure and publication receipts are retained
in the run. CI is unverified without a CI receipt. Native closure covers
recorded identities and sampled descendants, not unobserved fork/exit intervals.
Bare Node tests have no browser StopMemory/render/audio acknowledgement.
All frozen rejected actions and foreign owners remain untouched, including
the 4840 cleanup and entire Warcraft4896 rejected postpublication batch.
