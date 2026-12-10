# Heroes III maintained capture inventory fix (2628)

`tools/capture-file-inventory.cjs` now provides a reusable closed-file collector:
`captureFileInventory({root, files, trees, output})`. Required files and complete
trees use explicit root-relative POSIX paths. There is no label substring scan,
optional missing file, or special exclusion for unrelated manifest names.
Only the resolved output and its reserved `.tmp` path are excluded from tree
enumeration. An explicitly selected output, occupied temporary path, symlink
source/output, or output with hardlink aliases fails. Other manifests remain
evidence when selected, including invalid historical diagnostic manifests.

The helper hashes regular files in bounded buffers, checks exact length and
file identity before/after reads, repeats enumeration and complete hashing,
then atomically renames the fsynced temporary inventory and fsyncs its directory.
Paths and ordering are deterministic; timestamps do not enter the inventory.
Missing files, unsafe paths, incomplete reads, changing bytes and changing
membership fail before publication, preserving the previous inventory. Callers
must close source writers first; this is a local file inventory, not a concurrent
filesystem snapshot or a guest-state verifier.

`test/test-capture-file-inventory.js` uses only synthetic temporary fixtures.
It covers repeated in-tree and external output, a resolved output-parent alias,
genuine changed/added evidence, binary/empty files, explicit diagnostic manifests,
unrelated label matches, invalid/missing/symlink inputs, hardlinked output,
occupied temporary bytes, actual growth/truncation, injected incomplete reads,
same-length changed data, added/deleted membership and valid short reads.
The focused fixtures pass on Node20.20.2 and Node24.22.1; the locked build passes.

One NEW finite read-only actual-file integration uses only the maintained helper
against the prior `retained-final` directory. Its explicit phase tree and20 exact
additional file selectors cover all30 actual files,54347341 bytes. Independent
full directory enumeration and the pinned final remote inventory agree exactly.
Every intended SHA/length matches before and after each of two writes to the
same NEW external inventory. Both outputs are byte-identical:5416 bytes,
SHA-256 `a64a5153ade54836f394efe8d553c6492c53c23a7ed1f523d68ca85290c5c626`.
The source directory receives no writes; no old helper is evaluated.

The5455-byte `files2624-original-44.json` remains diagnostic evidence. Its final
self declaration says4470 bytes, while the separate failed copyback prefix is
3526 bytes; earlier collection stages used different stale declarations. Neither
the stale self declaration nor the prefix supplies source authority. The new
inventory pins the actual5455-byte file against the independent final inventory,
and the3526-byte prefix retains its original SHA. No historical receipt is fixed
in place, ignored, or relabeled valid.

All4007 protected paths,955 final2624 entries, terminal metadata and the pinned
historical note remain exact. The union has4966 unique paths. The selected2596
CURRENT and flat2407 recovery mappings, including2357 selected strict pins, remain
unchanged. This task reads flat pin lists only; no ancestor graph is rebuilt.
The new small `unique2628` PARTIAL/recovery entry grants no continuation authority.
The separate staged proof's `child_process` loader failure remains unresolved.

Selected2596 and sealed paired2297 remain authority. ORIGINAL2305 stays unpaired
and unselected; RECORD44 did not start in2624. Frozen3c/419/ad3073dd+twin4841,
map0004, Node24.22.1 and original logical paths retain their existing caveats.
All53 historical container-byte UNVERIFIED, prior watchdog GAP, own2624 GAP,
diagnostic40FAIL, prepared136/fiveUSER and source abstract clock remain unchanged.
There is no new CURRENT, generation, full2993/100-publication qualification,
native5d8+5SM, performance number or corpus claim.

This is Win98 emulator capture engineering. No guest execution, CPU rerun,
benchmark, box allocation/contact, old failed scope retry, or deeper gameplay
occurred. Archived `bx_j2d6b9pr` remains untouched. New box ID/state/expiry/stop
receipt are all null. Evidence and executable file recovery are under
`scratch/runs/heroes3-self-excluding-capture-inventory-fix-20261210T2628/` and
`scratch/perf-suite/heroes3_demo/unique2628/`; result.json is written last.
