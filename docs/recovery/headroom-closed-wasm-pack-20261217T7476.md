# Closed standalone API module recovery (HEADROOM7476)

Run: `scratch/runs/headroom-closed-wasm-pack-20261217T7476/`.
Only four standalone SetParent API-test compilation artifacts from the normally
completed, released `setparent-lifetime-regression-and-fix-20261211T3708` run
are eligible. These implement emulated Windows API compatibility; no game or
emulator was executed by this storage task.

`approved.json` permanently records each original path, role, original SHA-256,
byte length, inode/device/link count, mode/ownership/timestamps, producer commit,
producer result and worker receipt. Roles are `baseline`, `candidate`,
`mutant-parent`, and `mutant-target`. Their identity and historical test results
remain those of producer commit `e767645d880f09c0b9933f192cc61a0746830757`;
compression does not qualify a new module or repair old test failures.

The original producer worker result records exit 0, actual child close and a
completed, fsynced event archive. The producer's final result records all 50
native scopes closed with no leaks and ownership released. This task verifies
the retained event archive's exact uncompressed SHA and successful compilation
commands; it never reruns a sealed producer helper.

Keep this run, `approved.json`, `packing-ledger.json`, `restore.cjs`, and all
`donors/*.wasm.gz` permanently. Each compressed donor represents the exact bytes
of its original module. Donor names use the **original raw module SHA-256**, not
the compressed hash. The ledger records both hashes and both sizes separately.
The historical raw paths are retired only after gzip CRC/length validation and
an independent regular NEW file is fsynced, byte-compared and SHA-verified.
Final inode/hash/nlink and privileged live-use guards precede each retirement.

Restore from the repository root to a **NEW, nonexistent path**, for example:

```sh
node scratch/runs/headroom-closed-wasm-pack-20261217T7476/restore.cjs candidate /absolute/NEW-candidate.wasm
```

The helper uses exclusive creation, bounded streaming decompression, exact
length and SHA checks, fsync, and the original permission bits and mtime. It
refuses the original path and any existing destination. Use the other role
names for the other modules. Alternatively, with shell noclobber enabled,
`gzip -dc donors/RAW_SHA.wasm.gz > /absolute/NEW.wasm`, then verify the original
size and SHA against `approved.json`. Do not execute or adopt a restored module
as a current build. Historical run scripts that use retired paths need an
explicit NEW-path input override after recovery; none is an admitted live or
pinned recovery consumer at packing time.

`reference-check.json` describes the bounded static dependency audit and its
limits; `packing-ledger.json` records actual per-file proof and allocated bytes.
Other runs' metadata, evidence identities and original final results are
preserved. This task excludes rejected/frozen/UNKNOWN/PARK scopes, all Sam and
Spel inputs, recovery bases, 7452 donors/KEEP paths, perf capsules, snapshots,
WARP, existing gzip, Git, media, and backup files. Cross-run-linked GL modules
are conservatively skipped. No global maximum or 300 MB recovery is claimed.
Only this note is published; run evidence is ignored, retained locally and in
the normal Boat snapshot tier. No box, upload, deployment or build is needed.

Packing completed for all four modules: 11,096,064 allocated raw bytes became
4,554,752 allocated donor bytes, reclaiming **6,541,312 allocated bytes**
(6.24 MiB). The immediate measured free space was **2,064,158,720 bytes**;
the observed filesystem increase was 6,516,736 bytes after task evidence writes.
Shared filesystem activity can affect later free-space readings. This modest
recovery does **not** meet the preferred 300 MB target or establish admission
for either CPU experiments or UT348. The larger apparent API sets are excluded
by rejected/frozen actions or existing cross-run raw input dependencies; no
claim about the global remaining safe maximum is made.
