# Arcanum current-main original media blocker, 2026-12-08

The requested current-main loading/heap diagnosis remains **UNRESOLVED**.
No original guest ran. The immediate blocker is an incomplete prepared
installation, not an observed emulator regression. This task does not satisfy
the requested runtime fix or fresh original causal-blocker acceptance.

Worker arcanum2016; evidence:
`scratch/runs/arcanum-current-main-loading-heap-blocker-20261208T2016/`.
The coordinator's 03:10 UTC instruction requires bounded media recovery and
closure if verified prepared media cannot be recovered. No allocator component
work substitutes for an original run.

## Exact missing inputs

The entire `test/binaries/candidates/arcanum-demo/` directory was initially
absent. A retained complete 37-file pinset survives at
`scratch/runs/arcanum-allocator-header-writer-participation-20261207T0588/original-v1/media-pins.json`.
Its SHA-256 is `569d232a9b5cbbc2b1affc3fe167bad60e8ed99ed67eec0010c878237bff02f3`.
This task preserves those identities; it does not mint replacement media pins.

Downloading the recorded original RAR reproduced its recorded 260,344,675-byte
size and SHA-1 `3a9b2db49644186120a9520cd2eb5eefe509bcd0`. The observed RAR
SHA-256 is `f77b704461982609ca5942dce014c82aedf5655dd61cf90a36f3d20a26debeb9`.
It came from `https://archive.org/download/ArcanumDemo/ArcanumDemo.rar`.
This distribution observation does not authenticate the historical preparation.

RAR and MSI listings were checked for unsafe paths, links and case collisions
before extraction into task-owned temporary directories. File recovery selected
only bytes matching the retained size and SHA-256 for each destination. It
recovered **35 exact files / 268,225,552 bytes**, including the original EXE,
native DLLs and large game archives. They remain at their registered installed
paths. It did not copy the MSI's removed prototype tree or synthesize assets.

Two prepared inputs remain unavailable:

| Path relative to `test/binaries/candidates/arcanum-demo/` | Bytes | Retained SHA-256 |
| --- | ---: | --- |
| `.wine-assembly-browser.json` | 4,066 | `6c6429797a18d42ccc9886ca0ac2f8ea68100a2156c862d197f1ccbe78a9e144` |
| `installed/data/art/missing.dat` | 328 | `d8031a0a46c4507cb2d30c64c2a1fb69cdbadd516ecddbff12fcf98334c27780` |

The RAR/MSI contents did not contain files with those exact size/hash pairs.
A bounded manifest reconstruction check also found no exact retained match and
wrote no substitute. `missing.dat`'s historical content/origin remains unknown;
its retained hash is now available, but its bytes were not recovered. A board
request names both exact files. Restore them unchanged from the retained
prepared installation or another verified byte source.

## Validation and recovery

`verify-media.cjs` in the run independently checks all 37 retained identities.
It exits **3**, reports exactly 35 matches, two absent paths and zero invalid
files, before any guest work. This is a media preflight refusal, not an original
loading result. Its local copy of the retained pinset has the same SHA-256.

The locked full build passes with absolute Node v24.18.1:

```sh
PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH \
  flock /tmp/wine-build.lock bash tools/build.sh
```

The observed shared canonical artifact is 2,714,487 bytes, SHA-256
`a83f9eaf4252d9f14a72a7d471451bee32221ba103c0affa8d49ac1152a45180`.
It was **not executed**. `source-pins.json`, `build-identity.json` and the
relevant binary Git diff record current local-main compiler/host inputs; they
do not claim a runtime-loaded module or complete runtime host closure.
Foreign WIP remains intact. No old module or checkpoint was substituted.

After restoring the two files, run the retained `verify-media.cjs` from the
repository root; it must report 37 exact matches and exit zero. Then rebuild
and pin the actual current source, host and loaded module before a **fresh**
ordinary original run. The existing diagnostic route is `--app=arcanum_demo`,
explicit fixed `--memory-mb=512`, `--batch-size=50000`,
`--tick-ms-per-batch=10`, cooperative frozen control with at most five batches
per acknowledged request, bounded at 18,000 batches / 240 seconds. Reserve two
weighted slots because the registry marks this app `bigMemory`. The explicit
512 MiB route is the retained failure profile; the registry default is larger.
It must not be described as a default-memory run. Use the existing surface
descriptor, ordered ValueProbe, allocation and compaction observers only after
binding them to that fresh source; never resume the old UNKNOWN requests.
This recipe was **not executed here**.

The earlier 800×600 SYSTEMMEMORY failure, live 480,008-byte dividing allocation
and 262,144-visit validation exhaustion remain historical observations. Their
current occurrence, complete consumer chain and global coalescing capacity
were not re-established. No new emulator allocation/API/lifecycle defect or
repair is proved. Production resident binding and compactor admission remain
off; no budget, memory, guest function or guest state was changed.

Recovery scripts and source URLs remain in the run. Verified extracted media
remain in the installed tree; the task-owned RAR download and both extraction
trees were removed after checking the recovered files again. No duplicate
module, snapshot, WARP, dump, media archive or source-tree copy is retained.
Minimum disk remained above the owner's floor. No emulator slots, controller
helpers, guest processes or boxes were started; all box identity/state/expiry/
stop fields are null. CPU/FPS are null. No Wine, Python, workers or public
deployment was used. Guest EXE disassembly was read-only Windows 98 emulator
compatibility inspection and is not new runtime evidence.
