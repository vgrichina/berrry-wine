# Late file-read WARP writes, 2026-12-02

Assignment T-797f7d86; evidence run
`scratch/runs/20261202-recorder-late-file-writes/`.
This is recorder correctness work for the Windows emulator. Original game
input exercises its emulated Windows APIs; no guest patch or API bypass is
part of the repair.

The preceding Fallout author released
[`fallout-clean-gameplay-20261202.md`](fallout-clean-gameplay-20261202.md).
Its complete 3131–4131 recording ended normally, but strict FULL replay failed
at event 5905 after batch 3144. That failure and its artifacts remain unchanged.
It establishes a recorder coverage concern, not an emulator defect.

Calibration observes destinations used during its short window. It does not
bound future file-read destinations. `lib/filesystem.js` reads into guest
addresses using mapping-sized runs, and writes the byte-count outparameter
separately. Error and pending reads can clear that count while partial bytes
remain in memory. Treating the guest buffer argument as a linear-memory
offset, or recording only the reported successful byte count, is unsound.

The tracked regression `test/test-wasm-replay-late-file-writes.js` generates
its own module and recordings without reading retained run evidence. Its short
seed passes strict FULL replay on the old recorder. The later window changes
to two nonadjacent linear-memory pages behind high guest addresses and a new
count destination. It exercises successful, partial, error and pending reads,
including a nested light export that consumes bytes and writes its own state.
The old recorder fails at that consumer on batch 2, event 17; the log and exact
old recorder/test hashes are retained. The corrected test must compare all
crossing counts, full end memory and every mutable global with a full-scan
control for each read entry point.

Reader coordination: MDK2 and AoE1 retain their actual old recorder identity
`c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`.
Their in-flight modules and host code are never relabeled as repaired runs.
MDK2 closed its recorder reads at 15:31:59 (with an explicit startup-cache
clarification at 15:32:15), and AoE1 closed its recorder reads at 15:31:48.
Only then was `record.js` edited. Their future strict-core dependencies were
left untouched; the exact board acknowledgments are retained.

The correction full-scans `fs_read_file_result`, `fs_read_file` and
`fs_read_file_at` on entry and exit, independent of calibration-derived
`scanRanges` or `scanWriters`. These entry points remain known writers.
While their host code runs, every nested export also gets full entry/exit
scans, including light getters and bounded-export mode. This records host
bytes before a nested consumer reads them and absorbs the export's own
stores afterward. It reuses the existing pure-probe attribution mechanism;
dynamic allocation tracking and crossing/END verification are unchanged.

All nine strict FULL regression replays pass, including all mutable globals
and identical full-scan crossing counts/end memory. The nested export's
stores are explicitly absent from host-written chunks. The requested
writer, export-range and retained-input suites pass. A build-gate collision
in the synthetic count address was corrected by moving that fixture-only
address, without changing production region rules or gate baselines.

The full locked `flock /tmp/wine-build.lock bash tools/build.sh` passes.
Fresh Fallout qualification follows publication of this tested repair.
No timing is measured
on this box and no benchmark box has been created; box ID, state, expiry and
stop receipt are null.
