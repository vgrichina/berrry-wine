# Dungeon Keeper Treasure Room objective attempt — 2026-12-05

**One fresh ordinary run reproduced the first Treasure Room placement, gold
5000→4950 and display ×0→×1, personally viewed at batch382. It did not advance
beyond the previously proved two connected placements.** A green touching floor
outline was personally viewed at402, but the disk guard closed the process
before the second placement or camera movement. No connected3×3 room or objective
transition is established. No emulator defect or repair is claimed.

This is guest input/rendering compatibility engineering for the Windows98
WebAssembly emulator, not real-user input capture. Only ordinary game controls
and passive software-cursor reads were used. No guest writes, patched saves,
forced callbacks or synthetic progress occurred.

Evidence: `scratch/runs/dungeon-keeper-treasure-room-objective-20261205T224031/`.
The [previous connected-room result](dungeon-keeper-connected-treasure-room-progress-20261203.md)
remains the stronger construction result: two placements and gold4900, with
ineligible upper/heart-side neighbors and remaining floor obscured by panels.
Its failed closure remains disclosed. Later construction does not repair the
historical **batch288 assertion FAIL, bottomOrange262**. This new run reproduced
that same assertion failure with the unchanged maintained test and thresholds.

## Readiness and controls

The installed166 original files, 19,754,866 bytes, match the corresponding
members of the pinned local `KDDATA.EXE` byte for byte. The165-file manifest's
paths and sizes agree. Installer, manifest, executable, DLLs and all companions
were read only; no installation, download, media copy or alternate tree was used.
All170 admitted input pins and all admitted source pins matched postflight.

No Dungeon Keeper `.wasnap` was found in the retained run tree. The one authorized
fresh run used the maintained `test/test-dungeon-keeper-gameplay.js` route,
with larger steps split into requests of at most five total guest batches.
It reached290 after the maintained assertion and balanced Right-key release.
The Node24 persistent controller atomically published nonce-bound request files;
a six-batch combined request was rejected before transport. All740 original-run
protocol requests were acknowledged; no outstanding guest command was retried.
A separate small native fixture first proved consumed balanced left/right arrow
and left/right mouse events, ordinary quit, exit0 and both EOFs. Its44 protocol
requests all had replies.

Personally viewed selected captures:

| Batch | Capture | Observation |
|---|---|---|
|288|`ordinary/dungeon-tutorial.png`|Live heart, gold5000; retained assertion fails with bottomOrange262.|
|335|`ordinary/treasure-hover.png`|Explicit Treasure Room tooltip identifies the control.|
|371|`ordinary/selected-floor.png`|Claimed area tooltip and green placement outline; price50, ×0, gold5000.|
|382|`ordinary/first-room-tile.png`|Balanced construction click produced gold4950 and ×1.|
|402|`ordinary/adjacent-floor.png`|Touching upper-left floor has green outline, gold4950; first objective persists. No click followed.|

Icon selection and construction each used balanced ordinary Win32 mouse edges
at the renderer's current host point. Relative steering used at most10 counts
per axis per movement with passive original cursor observations. No panel arrow
or guessed dismissal was used. The documented short left-edge scroll remains
an unexecuted next control: move to the left edge, dwell briefly, return inward,
then inspect whether landmarks move right and eligible touching floor becomes
visible. This attempt never sent that excursion.

## Exact stop and actionable limitation

At **22:45:52.617Z** the independent native disk guard sampled
**1,513,795,584 bytes** free on `/home`, below its1,515,000,000-byte stop threshold
and above the owner's1,500,000,000-byte floor. It sent SIGTERM to its tracked
CLI identity and closed the scope. This is an observed resource blocker,
not a demonstrated compatibility defect. Before any separately authorized
continuation, restore enough disk headroom to absorb evidence and concurrent
writers while keeping the guard above the owner's floor. Do not retry this
closed run or lower the floor. No second original is authorized by this task.

Native child exit0 and both output EOFs were observed, with `leaked:false` and
no poll error, but **supervisor exit1, no ordinary quit ACK and no ordinary
stdin-finish receipt** mean this is not clean gameplay closure. The controller
returned1 preserving the original assertion. Three subsequent intended local
calls (second mouse down, mouse up, left-edge movement) were all rejected by the
request writer's closed-scope check before file publication or endpoint traffic.
No stale command or quit was transmitted. Recorded controller, supervisor and
CLI PIDs were verified absent; slot1 was free after closure. The fixture had
its own clean quit and slot release. The board watcher was stopped at finalization.

## Build and retained evidence

Qualified Node24.18.1; canonical module2637529 bytes, SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
`tools/watx-facts.js --verify-build` passed for153 inputs before execution.
Exact Git, relevant binary source diff, untracked source patches, source/input
hashes, argv and compact request/closure receipts are retained. The CLI entry
verified pins before loading and held admitted JavaScript source bytes stable
in memory. Recovery uses recorded Git plus patches and existing input paths;
no source-tree archive or module copy was made. No source fix, code commit or
full rebuild was needed for this documentation-only result.

The fixed512MiB registered app is not bigMemory and used one global emulator
slot. Slot admission was bounded180s; native supervision600s plus15s cleanup;
CLI570s/2000 batches, ACK55s, combined request advancement≤5. No WARP, new
snapshot, workers, Wine reference, network, public deployment or Boat box was
used. Box ID/state/expiry/create/delete/stop receipt are all null. No CPU or
canonical qualification claim. Metadata is written last, ownership released,
and this single task stops.
