# Heroes III current CLI movement attempt: build gate failure, 2026-12-03

The fresh attempt stopped at the **ordinary build**, before compilation or game
launch. No new Orrin movement, map consequence, snapshot, WARP or quiet-replay
queue entry was produced. Evidence is in
`scratch/runs/20261203-heroes3-current-mounted-cli-movement-capture/`.
This task observes ordinary emulated gameplay for Windows 98 emulator
compatibility/performance engineering.

The exact command was `flock /tmp/wine-build.lock bash tools/build.sh`, with
installed Node 24.18.1 first on PATH. It exited **1**. The first failing gate
was `wat-js-constants` (`node tools/check-wat-js-constants.js`):

```text
FAIL new host state holder lib/snapshot/session.js#knownTags
FAIL new host state holder lib/snapshot/session.js#byId
FAIL new host state holder lib/snapshot/session.js#ids
```

Each original diagnostic requires claiming the holder in a snapshot part or
classifying it in `tools/snapshot-coverage.json`. The complete diagnostics are
retained in `full-build.log`; the build explicitly cancelled compilation and
left 30 steps unstarted. Another worker had already reported this same gate
failure to the snapshot owner. That owner retains the source; this task did
not edit or review its implementation, bypass the gate, or retry the build.
The next prerequisite is the owner's correct coverage classification/claim and
a passing ordinary build in a later fresh attempt. An existing on-disk module
cannot substitute for that result.

The [prior missing-standard-data refusal](heroes3-fresh-adventure-movement-record-20261203.md)
remains historical evidence, but its missing `stdole32.tlb` is **not a proven
H3 dependency**. Current CLI system-data mounting filters absent `localOnly`
entries before reading them. The new evidence separately records each
system-data declaration's presence and selection, required bundled/substitute
fonts, optional font probes and selected path hashes. This is a static
transcription of the actual CLI selection rule, **not an executed mount or full
application closure**. No fixture search, download, placeholder or inventory
repair was performed. The explicit `cli-mounted` helper was still unpublished
when the build was queued; its worker was allowed to finish its source lease.
This attempt uses the permitted separate selected-path/optional-absence record.

The original registered media and source/host/dependency hashes, Git revision,
relevant binary diff, untracked source patches and existing module/facts
identities were collected **after the build failed**. They are static failure
context, not pre-build pins, audited execution reads, fresh compiler facts or
an admitted loaded module. No source tree, game media, module or capsule was
copied into evidence. A subsequent source-inventory comparison records any
concurrent drift explicitly. Linux Node 24.18.1/libuv 1.52.1 passed maintained
`callerClockDomain()` with null `NODE_OPTIONS`, also after the refusal; no
emulator child consumed that qualification.

The [fresh recipe](heroes3-movement-producer-preflight-fix-20261203.md), both
recipe files, original H3 notes, CLI/snapshot/performance/evidence instructions,
and latest clock/redraw notes were read. Its starting route was not treated as
a qualified result. No runtime scope, control endpoint, child guest, weighted
emulator slot, capture reservation or native runtime supervisor was started.
Before/after personal map inspection, A/C/R, raw mutable-global/full-memory
comparison, negative global-word control, END/EOF, actual getter history,
window boundaries, presentation counts and both loader admissions are all
**NOT RUN / UNKNOWN**, with no synthetic receipts. No historical snapshot or
WARP was executed. No performance number, A/B, remote allocation, deployment
or worker launch occurred; box ID/state/expiry/create/delete/stop receipt are
all null.

Only this note is published. The build process and its flock close before
publication; the board watcher is stopped and owned PIDs checked absent.
Evidence hashes, sizes and physical containment are checked, free `/home`
space stays above 6 GB at recorded checks, and `result.json` is written last.
