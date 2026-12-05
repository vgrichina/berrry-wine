# Heroes III: Orrin sails into the western bend

Continued qualified S23500 from `heroes3-progress-20261205T0304` with its exact
retained module and recovery command. Two normal held clicks at (119,352),
then 180 settling batches, moved Orrin west from beside the Buoy into the
bend beside the coastal obelisk at S23772. The camera recentered and exposed
more of the western water passage and southern shore. I personally viewed
the before and after frames. This is **one new sailing advance**; no Buoy
visit, old flotsam collection, obelisk visit, resource award or victory is
counted. Wood 10, gold 23,000 and Day 4 remain unchanged.

Evidence: `scratch/runs/heroes3-progress-20261205T0321/`. Original guest
controls serve Windows 98 emulator compatibility testing. No patches,
cheats, forced calls, WARP or CPU capture were used.

## Save and continuation recipe

The exact input is predecessor `new.wasnap`, 82,808,099 bytes, SHA-256
`1501014087ac37f5ad29067aca1458c632707c746a45bfec7bc6cded6f3120b8`.
Its recipe is `scratch/runs/heroes3-progress-20261205T0304/restore/command.json`.
The unchanged module is
`scratch/runs/heroes3-gameplay-20261205T0118/module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Node 20.20.2 uses 800×600, cooperative threads, 200,000-block batches,
one thread slice and explicit 100-ms ticks. The maximum batch limit alone
was raised to 40,000. Exact commands and acknowledgments are retained.

S opened Save the Current Game, followed by SAVE and overwrite confirmation.
I personally viewed “NEWGAME saved successfully.” The unmodified
`authentic-newgame.gm1` export is retained. After dismissing success, normal
snapshot-control saved **S24309**, with done:true and no refusal observed
before quit. The source advanced 20 batches to S24329 for comparison.
The checkpoint is 84,281,301 bytes, SHA-256
`78bd5fa0db7473006e65e7186aaba26c7bdb47617e57d89cf55c04b25e8e507e`,
with 19 host parts and 91 instances. The authentic save is 35,925 bytes,
SHA-256 `c9a728e514e35b6ae21147d75f232e7c90c963c2a9117a4ea0588871bda8d283`.
L, confirmation, the NEWGAME.GM1 row and LOAD performed a genuine normal UI
reload. I viewed Orrin in the western bend with unchanged resources/date
at S25269. The normal UI reload left some decorative border areas black;
the map, hero panel and resources remained visible. No complete UI repaint
claim is made.

A separate actual normal `--snapshot-load` restored S24309 and advanced
20 batches to S24329. I personally viewed the restored map. Its screenshot
is byte-identical to `game/checkpoint-plus20.png`: 798,683 bytes, SHA-256
`a71980d40a11b404fc271a7e73d99de658bbf2ca01fede3d4ef8aabe34925856`.
This verifies visual continuation; full memory/host equivalence is not claimed.
Both source and restore closed with guest/native/outer exit 0, output EOF,
quit acknowledgments, no tracked leaks and all tracked PIDs absent.

Continue with this run's `restore/command.json`, `new.wasnap` and the same
retained module. Full runtime JavaScript source-read provenance in the
changing shared checkout remains unknown; exact Git identities and relevant
binary diffs are retained.

## Preservation and limits

All qualified and open comparison inputs remain pinned in place, with hashes
checked before and after: all 44 match. No input was archived, copied or removed. Evidence
stays within 100 MB, including a 4.5-MB finalization reserve. A synchronous
95.5-MB before-write guard covers checkpoint chunks and owned synchronous
writes; its oversized-write negative check passed. It does not instrument
every stream write. The coordinator's current whole-batch reservation was
1,055 MB before launch, above the 6-GB floor; no older larger reservation
was used. Native supervision also monitors the 6-GB floor.

Each runtime uses one weighted global emulator slot with finite 900-second
blocking admission and finite native deadlines. No workers or boxes were
created: box ID/state/expiry/stop receipt are all null. No production code
changed, so this documentation-only publication requires no build.
The minimum sampled free space was 7,895,023,616 bytes. All slot waiters,
runtimes and the board watcher are closed before finalization. No failed
runtime or automatic-review rejection occurred.

The global evidence scan reports 201 existing reference errors, 25,799 missing
references and 1,292 invalid records; it is not a global pass. Own schema,
references, pinned hashes, paired command acknowledgments, cap and process
closure pass separately. Exact admission/final Git diffs, the owned note
patch, commands, checkpoint metadata and native receipts are retained.
`result.json` is written last after publication and ownership release.
