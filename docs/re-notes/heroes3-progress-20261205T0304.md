# Heroes III: Orrin visits the navigational Buoy

Orrin sailed south from the wreck approach and triggered the authentic Buoy
dialog: his men spot a navigational buoy and their morale increases. I
personally viewed the restored before frame, Buoy dialog, changed boat
position, save success, normal UI reload and actual checkpoint restore.
This is **one new hero-object interaction**, repeated from the same original
checkpoint while recovering from two closed controller scopes. No additional
resource award, combat, victory, passive income or earlier action is counted.
Wood 10, gold 23,000 and Day 4 remain unchanged.

Evidence: `scratch/runs/heroes3-progress-20261205T0304/`. All interaction used
original guest controls solely for Windows 98 emulator compatibility, without
patches, cheats, forced guest calls, WARP or CPU capture.

## Exact continuation and normal controls

The starting input was qualified S22577
`scratch/runs/heroes3-progress-20261205T0248/new.wasnap`, 83,306,532 bytes,
SHA-256 `4101ade4c8784be045a10d5fed84b88d973056e5e51c20edc5a38d5d268ca014`,
using that run's `restore/command.json`. The unchanged retained module is
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The recipe uses Node 20.20.2, 800×600, cooperative threads, 200,000-block
batches, one thread slice and explicit 100-ms ticks. Git identities and
relevant binary diffs are retained; complete runtime JavaScript source-read
provenance in the changing shared checkout remains unknown.

At S22581 Orrin was aboard beside the wreck. Two normal held clicks at
(273,377), followed by 250 settling batches, reached the Buoy dialog at
S22919. The dialog explicitly describes increased morale; no numeric morale
bonus or duration was independently measured. Dismissing its check button
leaves the boat farther south and the map recentered. No end turn was needed.

## Authentic save, checkpoint and actual restore

S opened Save the Current Game. SAVE, overwrite confirmation and the actual
“NEWGAME saved successfully” dialog completed. The retained unmodified
`authentic-newgame3.gm1` export of `c:\games\newgame.gm1` is 35,839 bytes,
SHA-256 `2c9ec51cc9d605f49b235ace24ce7e56a6a08887a67d58da1c83968df5fced16`.
All three scopes' save exports match exactly and remain retained.

After dismissing save success, normal snapshot-control save completed at
**S23500**, before the normal UI reload. The file and done:true acknowledgment
were observed before quit, with no refusal. `new.wasnap` is 82,808,099 bytes,
SHA-256 `1501014087ac37f5ad29067aca1458c632707c746a45bfec7bc6cded6f3120b8`,
19 host parts and 88 instances, using the same retained module. The source
advanced 20 batches to S23520 and captured the comparison frame.

L, confirmation, the NEWGAME.GM1 row and LOAD then reloaded the authentic
save through the normal UI. I viewed Orrin's changed position and unchanged
resources/date at S24460 before a normal quit. This successful source scope
closed with guest/native/outer exit 0, output EOF, quit acknowledgment and
no tracked leaks.

The separate actual normal `--snapshot-load` restored S23500 and advanced
20 batches to **S23520**. I personally viewed the result. Its
`restore/restored.png` is byte-identical to `game3/checkpoint-plus20.png`:
919,854 bytes, SHA-256
`04f2f29aa0a61de62a90e19057294dcda75d9df1622c637954dacda288fdf4e0`.
This verifies the visual continuation; full memory/host equivalence is not
claimed. Continue using this run's `restore/command.json`, `new.wasnap` and
the unchanged retained module. The restore scope also closed with
guest/native/outer exit 0, output EOF, quit acknowledgment and no tracked
leaks. All tracked PIDs are absent.

## Closed failures and storage

The first scope successfully restored, visited the Buoy, saved and reloaded,
then the controller sent unsupported object-form `mousemove`. Its endpoint
was retired immediately: guest exit 0, native/outer exit 1, output EOF,
no tracked leaks. Its queued request 7 was never consumed and was abandoned.
The fresh second scope corrected the command to string form, completed the
same visit/save/reload, then hit `EVIDENCE_CAP_BEFORE_WRITE` during checkpoint
serialization. Guest/native/outer exit 1, output EOF, no tracked leaks;
the serializer removed its own temporary checkpoint. Neither scope produced
a checkpoint, and neither closed endpoint was contacted again.

Before the successful third scope, duplicate closed own output screenshots
were pruned with identities/reasons retained, and the checkpoint save point
moved before the UI reload. This changed attempt succeeded. No failed restore
was retried and no automatic-review rejection occurred. The two failures are
retained honestly; the earlier first-scope unsupported-command failure is
not presented as a clean runtime.

All 39 retained input pins match after closure. Current qualified and open
comparison inputs remain untouched; no input was archived or removed, and
prior rejected temporary cleanup was untouched. No media, module or
checkpoint was copied. Selected before, Buoy, save-success, reload and
restore screenshots remain retained.

The hard local cap is 100 MB including finalization. A synchronous 95.5-MB
before-write guard reserves 4.5 MB for finalization; its oversized-write
negative check passed without creating a file. It guards synchronous writes,
including snapshot chunks, rather than every stream write. The compact final
checker accounts for all retained bytes, about 91 MB before publication.
The coordinator recorded the 2,060-MB whole-batch reservation before launch;
initial free space exceeded 8.25 GB. The restore used that existing reservation,
an additional full-own-cap headroom check and native 6-GB disk monitoring.
The minimum sampled free space across all four scopes was 7,259,877,376 bytes.

Each runtime used one weighted emulator slot, with finite 900-second blocking
admission and finite native supervision. All scopes, slot waiters and the
board watcher are closed before finalization. No obsolete ordinary-budget
lock, worker, subagent or remote box was used; box ID/state/expiry/stop receipt
are all null. No production code changed, so this documentation-only
publication requires no build.

The global evidence scan reports 201 existing reference errors, 25,799 missing
references and 1,286 invalid records across 1,926 runs; this is not a global
pass. Own schema, references, hashes, command acknowledgments, cap and process
closure are checked separately. Evidence includes exact Git identities,
relevant binary diffs, the owned note patch, commands, native receipts,
checkpoint metadata and hashes. Ownership is released and `result.json` is
written last, then this single task stops.
