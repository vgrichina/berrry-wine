# Heroes III: northwest sailing reveals the lighthouse

Orrin sailed northwest beyond the western bend beside the coastal obelisk,
revealing a lighthouse on the western shore and more of the channel. I
personally viewed the changed boat position at S27505. This is one new
sailing advance; no lighthouse or obelisk visit, resource award, town capture
or victory is established. Wood 10 and gold 23,000 remain unchanged.

Evidence: `scratch/runs/heroes3-progress-20261205T0328/`. Original guest
controls exercise Windows 98 emulator compatibility. No patches, cheats,
forced calls, WARP or CPU capture were used.

## Exact continuation and action

The input was qualified S24309 from `heroes3-progress-20261205T0321`,
`new.wasnap`, 84,281,301 bytes, SHA-256
`78bd5fa0db7473006e65e7186aaba26c7bdb47617e57d89cf55c04b25e8e507e`.
Its `restore/command.json` was reused with the same retained module,
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Node 20.20.2, 800×600, cooperative threads, 200,000-block batches,
one thread slice, explicit 100-ms ticks and maximum 40,000 batches were
preserved. Exact commands, Git identity, relevant binary diffs and runtime
source hashes are retained. Full source-read provenance in the changing
shared checkout remains unknown.

Held clicks at (112,190) plotted a northwest route without moving the boat.
E ended the turn normally. Day 5 displayed the game's warning that Red had
seven days left to capture a town. After dismissing it at (400,414), a held
click at (112,190) sailed to the new position. The changed map and revealed
lighthouse, rather than the plotted route or date change, establish progress.

## Save, failed UI reload, and successful normal restore

S, SAVE and overwrite confirmation produced the authentic “NEWGAME saved
successfully” dialog, personally viewed at S27971. The unmodified exported
`authentic-newgame.gm1` is 36,588 bytes, SHA-256
`d15eff16409a9a257ba9a3d5d1a4ccf75f10d86645d7c188003c1500e71e62c3`.
After dismissal, normal snapshot-control completed **S28042**, done:true
with no refusal. The source advanced 20 batches to S28062 for comparison.

The subsequent authentic UI reload **failed** after L, confirmation,
NEWGAME.GM1 selection and LOAD: `Unable to allocate thread TLS vector`
in `ThreadManager.spawnPending`. The last acknowledged batch was S28602.
The guest and native supervisor exited 1, both output streams reached EOF,
and the supervisor reported no leaks. This scope was closed permanently;
no stale endpoint or failed reload was retried. The predecessor's successful
UI reload with decorative-border repaint limitation does not establish a
successful reload here. No causal production fix was attempted in this
documentation-only task.

The separately authorized fresh normal `--snapshot-load` restored the
pre-failure S28042 checkpoint and advanced 20 batches to **S28062**.
I personally viewed Orrin beside the lighthouse with Day 5 and unchanged
resources. Its full PNG is byte-identical to `game/checkpoint-plus20.png`.
This verifies visual continuation, not full memory or host equivalence.
The restore acknowledged quit and closed guest/native/outer 0, both EOFs,
no leaks. All tracked processes from both scopes are absent.

The new checkpoint is 87,444,795 bytes, SHA-256
`95abcbf38616c1353f024f0d8551444e0827ee0739a331fad8431886dd92b2dc`,
with 19 host parts and 98 instances. Continue using this run's
`restore/command.json`, `new.wasnap` and the unchanged retained module.
Repeated authentic UI reload remains limited by the observed TLS allocation
failure; this run makes no successful UI-reload claim.

## Preservation and closure

All 47 qualified/open input pins remain in place and match their hashes.
No input was archived or removed. Three redundant owned intermediate PNGs
were pruned with identities and reasons recorded; selected before, warning,
new sailing, save-success and restored frames remain. Evidence stays below
100 MB including a 4.5-MB finalization reserve. A synchronous 95.5-MB
before-write guard covers checkpoint chunks and owned synchronous writes;
its oversized-write refusal test passed. Stream writes are not all guarded.

Each runtime used one global weighted emulator slot with finite 900-second
blocking admission and finite native supervision. The current whole-batch
reservation was 1,150 MB above the actual 6-GB floor before launch. No old
larger reservation, polling lock churn, workers or boxes were used. Box
ID/state/expiry/stop receipt are all null. All owned slot waiters, runtimes
and the board watcher are closed before finalization. No automatic-review
rejection occurred.

The global evidence scan reports 201 existing reference errors, 25,799
missing references and 1,295 invalid records; it is not a global pass.
Own schema/references, input hashes, expected source failure, successful
normal restore, visual comparison, cap and resource closure are checked
separately. This note is the only tracked change; no build is required.
Publication uses immediate strict pinned-SSH pull/push. The owned note patch,
publication receipt and verification are retained. Ownership is released,
then `result.json` is written last and this single-task worker stops.
