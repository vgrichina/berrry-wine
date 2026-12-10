# Heroes III bounded transfer planner, 2026-12-10

Run: `scratch/runs/heroes3-bounded-memoized-transfer-planner-fix-20261210T2608/`.
Maintained implementation: `a5e34ea5e` (four explicit owned paths), published
after eight Node24 focused checks and `flock /tmp/wine-build.lock bash tools/build.sh`.
This is file-only Win98 emulator recovery engineering. No guest, native replay,
capture, CPU rerun, completed-prefix replay, box, archived-box contact or worker.

## Cause and maintained change

Static inspection only of closed2604 `plan2604.cjs` shows `pin()` calling
`content()`/read/hash/Git before its visited-path check. Its 1200-second failure
remains CLOSED: neither that planner nor its guard was executed, edited or retried.

`tools/recovery-transfer-planner.cjs` now uses the maintained recovery `Closure`,
instead of copying a graph walker. It preflights a complete unique logical map,
checks every declaration against cached actual length/hash, checks every resolved
origin against its frozen identity, and expands each JSON path once. Distinct
logical aliases remain distinct output mappings. A different expected hash,
length, mapped origin, changed resolver origin or changed actual origin fails.
The selected origin map remains authority when historical transport records
describe the former location of identical bytes; those records are unchanged.

JSON bodies are frozen in a private disk cache rather than accumulating on the
heap. Binary identity validation streams through at most 8 MiB. Whole-body reads
used by the existing independent historical-object validator have an explicit
256 MiB bound. JSON size, bytes, files, references, object nodes, depth and time
remain bounded. Cyclic in-memory graphs terminate deterministically; every new
scan revalidates its declarations, including mutations after an earlier scan.
The explicit observed-media, diagnostic and historical-transport contracts retain
their existing semantics. No filename heuristic or dependency exclusion was added.

Fixtures cover shared DAGs, cycles, late hash/length/origin conflicts, changed
origins before reread, hardlink and Git aliases (including non-JSON first), exact
Git read counts, cache tampering, finite bounds and literal hostile paths. Existing
metadata/document-builder/publication-paths/snapshot-inspector/continuation/full-
state/DirectDraw-transfer-order focused checks also pass with pinned Node24.22.1.

## One new reviewed integration

The new integration ran once, 13:51:30.462–13:52:41.627 UTC (71.165 seconds),
with a 600-second outer limit, 480-second planner limit and 768 MiB Node old-space
limit. Exit was 0/null; peak RSS was 468308 KiB. It created no objects or tars.

| Work | Exact count |
| --- | ---: |
| Selected strict inputs | 2357 |
| Additional selected-generation metadata inputs | 4 |
| Output mappings | 2361 |
| Logical mapped bytes | 7434050354 |
| Declarations validated | 94105 |
| JSON object nodes visited | 12704335 |
| Unique actual identities read/hashed | 2184 |
| Local identity reads | 1783 |
| Git identity reads | 401 |
| Unique bytes hashed | 6419658651 |
| JSON paths expanded | 593 |
| Disk-cache reads | 811 |
| Disk-cache bytes retained temporarily | 964598581 |
| Separate historical reconstruction body reads | 509 |
| Separate historical reconstruction body bytes | 1493882433 |

Repeated declarations caused **zero additional origin identity reads**. The
separate body reads above belong to the unchanged complete historical validator:
all721 installed inputs/all988 reconstructed objects pass, with all53 historical
container bytes still explicitly UNVERIFIED. In-memory gzip validation produced
no transport objects on disk. The invalid observed MSS32 declaration, complete
receipt bytes, its conflict/explanation and authoritative media pins are unchanged.

`unique2608/transfer-plan.json` is 959617 bytes, SHA-256
`ff25394820c7ef06bd5228ea998368a9df717c922e9478be4d45ba39a1b58c91`.
The independent streaming output verifier checked all2361 mappings, all2184
actual origins and the same6419658651 bytes, without parsing dependencies or
executing any input. Every selected map row retains its exact path/bytes/SHA/origin.
All3772 protected paths plus all111 final2604 files and two supplementary custody
files (3885 unique) passed SHA/length/fsync checks before and after the integration.
The app note is among those111 final files and therefore remains byte-identical;
this separate note records the new work.

## Executable file-only recovery

Use the pinned Node24 executable named in the selected resume. Verify the plan:

```text
NODE24 tools/recovery-transfer-planner.cjs verify /home/user/wine-assembly/scratch/perf-suite/heroes3_demo/unique2608/transfer-plan.json /home/user/wine-assembly
```

Recover one logical input, as bytes only, into a NEW absolute file:

```text
NODE24 scratch/runs/heroes3-bounded-memoized-transfer-planner-fix-20261210T2608/recover-file2608.cjs PLAN_ABSOLUTE LOGICAL_ABSOLUTE NEW_OUTPUT_ABSOLUTE
```

That reviewed, finite helper uses the maintained verified-byte reader, exclusive
write and exact output verification. It never imports or executes the recovered
input. Recovery recipes and complete duplicate-byte proof are retained before
temporary JSON cache deletion; executable samples cover Git JSON, the largest
cached JSON and the latest ORIGINAL snapshot. No unique input or evidence is
removed. `RECOVERY.txt`, `integration-proof.json`, `output-verification.json`,
`json-cache-recovery.json` and `executable-recovery-proof.json` contain the receipts.

## Authority and remaining gates

Selected `unique2596/generations/v1-proved-sealed2297` remains authority. No new
CURRENT, capture generation or staged full-state capability was published.
Frozen3c265875b/419runtime/canonicalad3073dd+twin4841/map0004/Node24.22.1 and logical
paths remain exact. All1942parent/986original/721inputs/988objects/2154inventory/
110permanent-origin requirements remain unchanged. The retained all44 segments
per phase, full512MiB zeros, eight instances, live4469/saved4468 globals plus
separate depth0, 19HOST/23chunks, exact joins/crossings/input/publication/pixels,
genuine canonical/layer copy and heldmouse1/full queues remain strict; their
full-state proof is inherited, not rerun here.

Prepared136 publications/fiveUSER/source abstract clock/40 diagnostic FAIL/prior
watchdog GAP remain unchanged. Full2993/100-publication qualification/native5d8+
5SM/corpus remain incomplete. No new timing or deeper achievement is claimed.
New box ID/state/expiry/stop receipt are all null. All earlier failed scopes,
Claw2600/2612 and other owners remain untouched. Single bounded task stops here.
