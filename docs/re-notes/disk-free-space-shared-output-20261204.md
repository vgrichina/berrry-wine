# GetDiskFreeSpaceA: four allocated shared output cells

Run: `20261204-refill-1025-diskfree-shared`.

This is emulator guest Windows compatibility coverage. The fixture makes
compiled x86 calls through the public KERNEL32 IAT. It queries one configured
virtual CD drive, without game media or host disk capacity queries.

The equivalence search examined `test/test-iso-mount.js`,
`test/test-vfs-volume-capacity.cjs`, and
`test/test-file-information-boundaries.js`. Those cover geometry, paths and
sparse output boundaries, but do not cover four separately allocated
HEAP_SHARED DWORD destinations through public compiled-x86 calls.

`test/test-disk-free-space-shared-output.js` configures R: as a read-only
virtual CD with 123457 blocks. Its independent CDFS expectations are one
sector per cluster, 2048 bytes per sector, zero free clusters and 123457 total
clusters. Four ordinary linear cells and four separate public HeapAlloc
allocations receive those literal values. Every cell has eight guard bytes
on each side. Each query checks both complete groups, retaining untouched
allocations and earlier linear results, and checks that the root is unchanged.

Every public call checks bounded return, synchronous completion, stdcall
argument and return cleanup, EBX/EBP/ESI/EDI preservation and zero retained
guest spans. HeapSize and HeapValidate establish each live shared allocation;
cleanup frees all four, destroys the heap, releases guest allocations and
closes VFS/audio resources.

The retained baseline module `d8903d11bcaf420a84b0aaab11f2040f9b06bf06567f8229a43366c047272ff1`
passes both output cases and cleanup (20 public calls). No disk-query defect
was found; production code was read-only. Fifteen relevant disk, memory
authority and heap function bodies match committed source; foreign edits
remain preserved. Evidence includes exact relevant Git diffs, source pins,
module and fixture hashes, logs and finite process-scope receipts under the
run directory.

Reproduce after building:

```sh
node test/test-disk-free-space-shared-output.js
```

The first mandatory locked build stopped before compilation because the
callback census detected the concurrent, foreign-owned volume-label writer
change in `lib/host-imports.js`. Its failed receipt is retained separately.
After that owner repaired the census gate, the second build emitted module
`ec8fa057067a1b75a8579d242f611f3cab707c36b79a3d9d22b197317f5529e7`,
which also passes the focused test. The full build then stopped on the changed
silent-handler inventory associated with the concurrent GetRasterStatus
repair. Both failed build scopes closed without tracked process leaks.

After the respective owners repaired those gates, the final mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Its output is
byte-identical to the focused-tested `ec8fa057` module above; the compiler's
input hashes match all four current relevant disk/heap/memory fragments.
Test-tier membership also passes. No production changes were made by this
task, and no Windows reference behavior beyond the authored virtual-drive
contract is claimed.
