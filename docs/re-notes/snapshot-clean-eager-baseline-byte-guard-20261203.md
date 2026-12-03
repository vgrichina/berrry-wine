# Clean eager snapshot admission — 2026-12-03

Fixed the reproduced same-path/same-size clean mounted-byte gap in the VFS
snapshot part. This is Windows 98 emulator filesystem compatibility engineering.
Run: `scratch/runs/20261203-snapshot-clean-eager-baseline-byte-guard/`.

The VFS boot hook captures SHA-256 and logical byte length for each eager entry
after mounts and overlay hydration. A saved clean record binds that identity to
its normalized guest Map key. Dirty records still carry their bytes. Admission
hashes the loading VFS's effective resident bytes, rather than trusting its
cached boot hash. Changed eager bytes, missing clean paths and eager files
replaced by providers reject before `beforeMemory`, loaded metadata assignment,
memory/global writes, Worker creation or any part restore callback. The registry
also runs admission before its own restore callbacks. This is a synchronous,
read-only part hook, not general transactional payload validation or rollback.

**Extra-path policy:** reject a loading file path absent from both saved files
and saved `gone` deletions. A boot path corresponding to saved dirty/created
bytes is allowed: the saved bytes replace it. A saved deletion may be present
at boot and is removed normally. Directories still restore from saved state.
This checks the required clean baseline, not equality of dirty/deleted inputs.

**Old schema:** VFS part version is now 2. Version-1 snapshots lack byte
identities and are refused by the session schema check (or registry version
check); there is no permissive legacy fallback. Recreate those snapshots.

**Exact limits:** clean provider-backed entries carry a provider marker, with
no fingerprint, fetch, materialization or new source-identity guarantee.
Existing continuation/cache replay still assumes the same provider inputs.
Resident entries whose provider was already released are eager. Sparse hydrated
overlays still backed by a provider remain outside this eager-byte guarantee.
Dirty provider-backed entries retain their existing save refusal. Arbitrary
live rollback, callback rollback, child-tree-wide atomicity and durable journal
pending/failed flush obligations or post-restore republication are not covered.

The earlier durable-overlay review stopped at its first digest-control failure:
producer whiteout hydration had advanced the loader's baseline, so a saved
`gone` record no longer appeared in its digest. Its later journal groups did
not execute. That failed fixture establishes no new production defect here;
this change does not repair or certify that lifecycle.

`test/test-snapshot-vfs-baseline-admission.js` is an auto-discovered unit test
using tiny authored bytes, real VFS/registry/codec/session and memory-store
hydration. It proves unchanged clean bytes succeed; same-length changed bytes,
post-boot resident byte changes, missing/extra paths and old part versions
refuse without earlier restore effects. It retains dirty-byte override,
missing dirty-source recreation, empty-created-file, absence/deletion, alias,
handle binding and repeated dirty-restore controls. Effective hydrated bytes
override raw mount identity. A huge fake provider throws on reads and remains
unread. A hand-authored container and ordinary JS ArrayBuffer exercise actual
session admission; the valid control deliberately stops at `beforeMemory`,
so this is not a successful full-session memory restore or Wasm execution.

All six final groups pass, including with HEAD's original overlay module loaded
in memory instead of foreign overlay WIP. One intermediate fixture failed when
it inserted E before a missing P and then expected an order-sensitive digest to
match P-before-E. The corrected authored control preserves that existing
ordering contract; the failure log is retained, with no new defect claim.
Codec/registry, VFS continuations, overlay handle/rename (10) and overlay flush
race (19) regressions pass. Snapshot coverage, test-tier membership and scratch
dependency gates pass. Settle/session-Wasm suites were not run.

The single actual-reserve build admission passed: 6,124,732,416 bytes available,
6,075,793,442 required (6 GB floor + twice the 35,396,721-byte output family +
5 MB reserve). `flock /tmp/wine-build.lock` held the gate and full
`bash tools/build.sh`; build exit 0. Shared disk activity briefly reduced space
below 6 GB earlier; no large inputs, media copies or cleanup were used. Only
the three snapshot modules, maintained regression and this note are published.
Foreign overlay, CLI/scanner, keyboard and other released WIP remain separate.
No games, emulator/browser/Wasm execution, downloads, workers, perf or Boat
boxes were used. All box identity/state/expiry/stop fields are null. Exact Git,
owned patches, relevant foreign overlay diff, source/artifact hashes, build
and publication receipts are sealed in the run's `result.json` last.
