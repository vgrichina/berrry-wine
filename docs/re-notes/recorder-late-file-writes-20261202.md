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
Repair commit `45dedc59d6158e194f310582c45fc1dfc3406e9e` was immediately
published with strict pull/push. The repaired recorder SHA-256 is
`f1574a7d28786d8f4098e0055946650c73c931b705b093cc13d012766b1b1382`.

## Fresh original Fallout

After publication, a new original run demonstrated the ordinary balanced
left click and I-key inventory. `map-before.png`, `walk-after.png` and
`inventory.png` were personally inspected: the blue player sprite moved from
x=414.384 to x=318.126, and Max Stone's inventory shows 37/37 HP, weapons and
ammunition, with empty equipment slots. The native scope closed normally,
without leaks, drifted actual reads, or a control endpoint.

The module was compiled afresh in this task, with all 152 compiler inputs
verified before, during and after compilation. The retained fresh base/twin
bytes happen to match the preceding author's modules; they were produced by
this compile, not copied from the old run. The accepted DirectX source was
checked; the retired GetCaps source/modules were never executed. Compiler
commit, binary diffs, actual-read pins, names/facts and recovery recipes are
retained. Later foreign source edits do not relabel this frozen module.

New scripted S=3131 and E=4131 preserve the identical ordinary input schedule
across original and restored runs. A/C agree on all memory
`46d26d6d:c710089c`, 473135 crossings and digest, every host part and end PNG.
S=A=R matches every non-META snapshot chunk, and the uninterrupted original
endpoint matches the restored endpoint. All 4322 production mutable globals
and all 4323 twin globals for the actual instance match at both endpoints.

Both new short calibrations pass strict FULL replay: batches 3131–3133,
20 guest milliseconds, 15 actual presentation events, complete END, every
crossing, all memory and all mutable globals.

The new full capture and strict FULL replay pass batches 3131–4131:
10000 guest milliseconds, 1000 run calls, 1001 MARKs, 67769 exports,
473151 imports, and 289 file-read-result writers. The complete END closes
every crossing; full memory is `46d26d6d:c710089c`, matching the original
and restored runs. All 4323 actual-instance mutable globals match independent
observations at both endpoints. Its 1273 genuine presentation events include
partial DirectDraw updates; they are not a logical-game-frame count.
There are no writer promotions or verification/settings/flush relaxations.

The immutable producer capsule is admitted by the actual maintained recipe
loader and queued at `scratch/perf-suite/fallout_demo/recipe.json`, SHA-256
`36ea04325b9bf4e19307dd9ee0bbec03a33b57a5228dc529673df0be2100aff9`.
Its new WARP SHA-256 is
`b533718a6e0b51f60af9b9942d0f9a4892e038cc3ec9b4cfe515fef630d6935b`.
Failed preceding artifacts and their actual producer identities remain intact.

All twelve independently supervised native scopes exited 0 without leaks.
The outer launch shell nevertheless reported 143 after the terminal pipeline
PASS receipt; its cause is unknown. `launch-envelope.json` preserves that
separate result and the successful native receipts. No scope or endpoint was
resumed or retried to replace it.
The independent disk-guard launch session also returned 143 with its process
absent and no normal closure receipt; that unknown termination is preserved.
The board watch's orphaned timeout/tail were identified by their output file
and explicitly stopped during cleanup. No guest process remained active.

Test-only publication `6a60f64c076dcf206b3cb8ece85a466d3d22b3b6` corrects
the nested-store assertion to parse hexadecimal report keys. Its nine FULL
replays and locked full build pass. The exact original fixture, SHA-256
`8634c0793e3659d591634da3fe5275d8fc7e05097c9443dde6bd42a4a7b5ae09`,
also passes with the repaired recorder, establishing identical-fixture
oldFAIL/newPASS despite the later fixture-only count-address adjustment.

No timing is measured on this box and no benchmark box has been created;
box ID, state, expiry and stop receipt are null.
