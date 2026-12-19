# Closed WASM duplicate capacity — 2026-12-19

Task owner1039/9424 stopped without replacing any module. Exact duplicate
capacity cannot provide the requested 150 MB recovery or 1.68 GB available
space. Every original module pathname, inode, link count and payload was left
in place; ordinary reads may update access times. This is not a claim that all
filesystem metadata stayed identical.

Evidence is in `scratch/runs/module-dedup-headroom-9424-20261219/`.
`upper-bound.json` records exact paths, sizes, allocation, original identities
and complete SHA-256 values. The inventory found 1,622 uncompressed `.wasm`
paths, of which 225 were single-link files at least 1,000,000 bytes old enough
for the two-hour idle threshold. Conservative protected-name exclusions removed
119; the remaining 106 yielded eight hash-equal groups containing 18 paths.
`byte-checks.json` independently compares every group member byte for byte and
checks its original inode, link count, size and modification time again.

The maximum allocation saving from those groups is **28,758,016 bytes** before
any further eligibility gates. This deliberately overestimates usable capacity:
it includes frozen Moto 8552 and resource 5216 paths, and does not establish
processed terminal status, immutable consumers or recovery-donor clearance.
The subset with a top-level result record has at most 23,056,384 duplicate
bytes; a result record alone does not establish eligibility. All 211 old,
single-link modules below 1 MB together occupy only 5,840,896 bytes, even before
exclusions and retention. Thus smaller modules cannot bridge the shortfall.

The privileged scan in `readers.json` inspected 214 processes and found no open
descriptors by path or inode, pathname mappings or exact command-line references
to the 18 group members, with zero scan errors. This is a point-in-time check,
not evidence that these files are approved immutable storage. No candidate was
selected for replacement. Loader acceptance fixtures, consumer qualification,
recovery-helper creation and hard-link replacement were therefore not run.
No consumer, recipe or expected hash was changed.

Free space started at **1,527,332,864 bytes**: already **152,667,136 bytes** short
of 1.68 GB, and **122,667,136 bytes** short of Settlers' 1.65 GB admission.
Actual final capacity and the exact remaining operator need are recorded in
`result.json`; concurrent SC9416 work may change available space. Actual module
cleanup savings are **zero**. No game, benchmark, emulator lock, build, source
edit, session-log archive, module copy or external box was used.

The existing closed-facts-sharing and closed-ledger-sharing recovery approaches
were read as references; their artifacts and task 9408's maps were unchanged.
Any future separately authorized sharing must first prove maintained loader
and audit acceptance of authored hard-linked fixtures, clear all protected and
active scopes, and persist the original metadata and private-copy recovery
helper before replacement. **A private copy is required before any future
in-place edit of a shared inode**, including the retained anchor. A consumer
requiring physical identity or a single link must remain unchanged and its
module must be excluded. No new recovery obligation was created by this task.
