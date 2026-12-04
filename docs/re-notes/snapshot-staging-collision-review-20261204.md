# Snapshot staging collision boundary review, 2026-12-04

The requested boundary is adequately covered by the maintained production-writer
assertions introduced in `1590e6a6fda61b7077a1982fa4326acbbc6bd2f9`.
No concrete uncovered defect was established. This review ran zero writer
controls, tests, builds, or guest/WASM/browser/game executions and changed no
source or tests. The original note's 13/13 result is historical evidence,
not a fresh result of this review.

## Exact existing assertions

`test/test-snapshot-writer-temp-ownership.cjs` imports the actual
`lib/snapshot/format.js` writer at lines 9–10; it is not a copied writer model.

- Lines 119–137 force `crypto.randomUUID()` to `authored-collision`, create
  that exact `.tmp-authored-collision` path with literal foreign bytes, and
  call the real `openSync` after asserting the exact path and `wx` flag.
  The thrown object must be the same OS `EEXIST` object. The occupied staging
  bytes, previous destination bytes, and unrelated `.tmp` bytes must all
  remain equal, with exactly three directory entries. UUID replacement is
  restored in `finally`. This directly covers an already-existing staging
  path, including a peer writer's occupied path.
- Lines 54–64 write seven bytes through the actual owned descriptor, inject
  a write error, and require the identical error, unchanged foreign/final
  bytes, removal of owned staging, and a closed descriptor. The shared
  `untouched` assertions are at lines 42–46.
- Lines 77–82 and 138–157 apply the same preservation/retirement assertions
  to rename, close, and secondary cleanup-close failures. Lines 158–168
  check that refused unlink preserves the original rename error and foreign
  bytes while leaving the unremovable owned stage observable. These are
  finite injected faults, not real ENOSPC, EIO, or device/permission failures.
- Lines 48–53 and 95–104 additionally check successful publication with a
  foreign `.tmp` regular file or symlink; the latter's target bytes and
  symlink survive. These legacy `.tmp` assertions complement, rather than
  substitute for, the exact UUID-path collision assertion above.

## Production reasoning and limits

In `lib/snapshot/format.js:81–93`, exclusive open is outside the cleanup
`try`. A collision cannot reach write, rename, close, or unlink in that
block, and there is no retry. Once exclusive creation succeeds, bytes are
written through the returned descriptor, then that stage is closed and
renamed. Failure cleanup addresses only that successfully created path and
preserves the original error. This establishes the requested boundary for
cooperating writers that retain their directory entries.

The guarantee does not cover replacement of an owned directory entry by
another actor after successful open: rename/unlink operate on pathnames,
not inode identity. The original note explicitly excludes hostile replacement
of owned entries. This review does not broaden that guarantee or establish
behavior on every host filesystem. Successful publication intentionally
replaces the final destination; independent writers have last-successful-
rename semantics. Crash/power-loss durability and real exhausted-device
behavior remain untested. No new runtime or restore-equivalence claim follows.

Evidence: `scratch/runs/20261204-snapshot-staging-collision-review/`.
It records the exact review base, relevant binary diff, source/test/note
hashes, own note patch, publication receipt and final metadata. The reviewed
three files matched the fix commit and had no local diff when inspected.
Foreign WIP was read only and was not staged or adopted. No Boat box or
owned test process was created; box ID/state/expiry/create/stop receipt are
all null. Free disk was above the required 6 GB.
