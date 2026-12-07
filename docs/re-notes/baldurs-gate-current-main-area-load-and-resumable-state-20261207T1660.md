# BG1 fresh maintained-main copy: controller reserve failure, no checkpoint

Run: `baldurs-gate-current-main-area-load-and-resumable-state-20261207T1660`.
Parents: [1352 active copy](baldurs-gate-loading-area-event-and-map-gameplay-20261207T1352.md), [1516 copy completion contract](baldurs-gate-area-copy-completion-contract-20261207T1516.md), and [1528 sealed-output constraint](baldurs-gate-safe-diagnostic-restore-and-copy-progress-20261207T1528.md).

**The goal is unmet.** One fresh original reaches Loading Area and advances to batch 11,646, with 11,559,936 of 25,281,544 AREA2600 bytes copied. No playable map, new snapshot, strict BG restore, or normal QUIT is obtained. The controller closes after a local save-reserve assertion, before forwarding any snapshot-save command. This is a task orchestration failure and disk admission constraint; no new emulator defect is established.

This is Windows 98 emulator compatibility engineering. Inspection reads the original guest's registers, memory and file metadata to identify emulator behavior. Ordinary character-creation input is used; there is no new guest patch, save edit, forced event, arbitrary ReadFile count, historical restore, fingerprint change or filesystem interception. Foreign WIP and rejected actions and parts are preserved.

## Authenticated source and original route

The actual source is published main `19326d0540f78603d48dedc342c67bf9a0ff451f`, loaded through the unchanged published scoped Git selector, with task-owned descriptor and explicit-empty-environment Worker sealing. Its 6,165-entry metadata manifest and actual read audit are retained. The canonical module is SHA-256 `54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`; the actual runtime compile of its snapshot twin is `9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`. Native Node is exactly 24.22.1, binary SHA-256 `e32e2d16081cf644f88392934288086e7662529d0d43277c34f7aad2207cfafb`. These identities are distinct from the 1352 earning source and module. All 55 registered original media pins pass before and after the game.

The command uses registered `baldurs_gate_chapters_1_2_demo`, 512 MiB, explicit cooperative `--no-threads`, service clock at 5,000 blocks per guest second, time scale 10, and an initial 200,000-block budget. The ordinary maintained control command changes that budget to 2,000,000 at batch 646. The complete literal vector is `original/command.json`; acknowledged commands are `original/commands.jsonl`. Foreign working-tree source is excluded and retained as `excluded-foreign-wip.patch.gz`.

1352 is only a guide for ordinary startup and creation input. This original skips cinematics, selects Single Player/New Game, creates the human fighter named `codex`, assigns proficiencies, and accepts. Three personally reviewed PNGs show the menu at 200, character generation at 351, and Loading Area at 646. There is no current ChVidPal1122 failure. No fourth or final PNG is taken. The route uses 11 grouped decisions, 29 ordinary clicks, 12 key-down/up pairs and six keypress actions. These counts describe the submitted route; they do not prove map gameplay.

## Quantified loading stage

The original remains in the guest cache-copy loop at `0x797452`, in native guest TID 5 (scheduler thread T4). These are guest addresses, not emulator region bases. Read-only receipts give:

| Batch | Copied local | Source cursor | Destination cursor | Loading progress |
| --- | ---: | ---: | ---: | ---: |
| 646 | 294,912 | 294,912 | 294,912 | 294,912 |
| 1,646 | 1,319,936 | 1,319,936 | 1,319,936 | 1,319,936 |
| 6,646 | 6,439,936 | 6,439,936 | 6,439,936 | 6,439,936 |
| 11,646 | 11,559,936 | 11,559,936 | 11,559,936 | 11,559,936 |

At the last receipt, copied length is 45.7248% of the actual 25,281,544-byte source. The last-read local `[ebp-0x14]` is 1,024; the source cursor is **not EOF**. The destination length equals only the bytes copied so far. Its cursor being at its own current end does not establish a complete AREA2600 file. Both entries are resident, with no provider-backed pending fill in these entries. The loading flag byte is 1; cache caller-busy `+0x110` and copy-active `+0x114` are 1; exception `+0x118` is 0. Area request queues and shutdown field remain zero; the area thread's semaphore is `0xe0001`. Final guest thread diagnostics agree with the copy-loop location.

Exactly 13,721,608 bytes remain: 13,400 full KiB reads plus the eight-byte tail. Only 8,354 batches remain in the authorized 20,000 ceiling. At the observed one-KiB-per-batch progression, exhausting that ceiling would still not prove final copy completion. This arithmetic is not a measured future completion or a hang diagnosis. File closes, cache publication, caller clear, loading exit, area wake and responsive map remain unobserved.

The first generic query labels the raw word at global `+0x1e40` as `loadingFlag`; it includes adjacent bytes (`16711681` when its low byte is 1). The later `copy-*.json` receipts explicitly read the flag byte. Likewise the first generic query's `copy.lastRead` uses the wrong offset and must not be used as a read count; the focused receipts use the corroborated `[ebp-0x14]`. Focused copy fields are interpreted only when the observed EIP is inside the copy routine. Unrelated threads' generic stack-local values are not copy evidence.

## Failure and checkpoint disposition

Saving requires actual free space above 1,570,000,000 bytes: the owner floor of 1.5 GB plus 70 MB. At batch 11,646 the first reserve receipt is false at 1,568,878,592 bytes. Task-owned manifest whitespace compaction and lossless patch gzip are retained with round-trip checks; they do not authorize a save. Concurrent allocation then leaves the second reserve receipt false at 1,528,393,728 bytes.

The worker nevertheless submitted the next **local controller request** for `diagnostic-loading`. Its guard asserted on `reserve.pass` before sending anything to the CLI. This avoidable request sequencing error caused the session's finally block to SIGTERM its native supervisor instead of issuing normal QUIT. The two subsequent local step/status helpers refused the closed scope before endpoint contact; neither reached the game. There is no retry or further game admission. The controller exits 1. The native guest exits 0 during supervised termination, which is not an acknowledged normal QUIT or a successful goal. Outer custody wrappers that exit zero do not override the inner failure.

No snapshot-save reaches `original/commands.jsonl`; no new WASNAP, actual-save-plus-40, or strict BG restore exists. All-instance mutable-global and all-19-host-part acceptance gates therefore remain open. No FIRST or BEST playability designation is earned. The last observed physical keys are up, mouse buttons zero, and renderer queue zero at batch 11,646. Post-queue, all other input queues and final async-key state were not collected at closure and remain unproved; controller `inputsReleased` is not substituted for those guest observations.

No historical snapshot is loaded, reminted, overwritten or intercepted. All 196 original 1352 artifact seals, including the old probe output and preload audits, are unchanged. The new CLI has no `--value-probe-out` or other fingerprinted diagnostic-output argument. A retained, native-tested `make-isolated-runtime.cjs` recipe creates fresh preload/descriptor/compile receipt destinations without changing execution CLI arguments. It verifies source/FD receipts land only in its new directory and original audit hashes remain unchanged. Future work must use fresh run-owned copies and output paths, never execute a sealed retained preload verbatim. This native recipe control is not a BG snapshot restore qualification.

## Checks, custody and recovery

Native checks pass for the published bare SYSTEMMEMORY Lock regression (interfaces 1/2/3/4/7), source selector, descriptor and explicit-empty Worker reads, read-only query/observer identities, initialized finite timing, fake-clock control session, media55, and the isolated published-source compile. The observer positive control compares all 512 MiB including zeros, a real mutable Wasm global, and complete canonical JSON/every blob of 19 authored host parts after every serializer; serializer mutations are rejected. Its negative control rejects altered run-loop JSON despite 19 equal digests. These are authored native controls, not FULL512/all-4415/every-instance BG acceptance.

Two pre-game setup failures are retained: a missing helper dependency in the selector scope, then an accidentally elevated 1.7 GB guard in a copied controller. Both are corrected before game admission. The later failed reserve/save request is a separate, terminal game-controller failure. No production code is changed, and this documentation-only publication claims no new locked full build or API fix.

The game uses one flock-weighted slot under finite 900-second admission and latest Heroes priority, without preemption. Native process-group/pdeathsig supervision, independent watchdog, board watcher and output streams close and join; gzip CRC and fsync receipts are retained. The original native disk minimum is 1,526,849,536 bytes, above the 1.5 GB floor; no native disk guard triggers. The failed save never allocates snapshot storage. Evidence custody records the final disposition and released slot separately from runtime success.

Recovery uses the recorded published Git revision, source metadata, exact excluded binary diff, owned input patches, media pins, literal command and retained canonical module. No source-tree archive or game-media copy is made. CPU and FPS are null. No heavy capture, WARP, timed benchmark, Wine reference run, worker spawn or temporary box is used; box ID/state/expiry/create/delete/stop receipt are all null.

Evidence is `scratch/runs/baldurs-gate-current-main-area-load-and-resumable-state-20261207T1660/`; the unique per-app entry is `scratch/perf-suite/baldurs_gate_chapters_1_2_demo/current-main-area-load-and-resumable-state-20261207T1660.json`. Exact verdict: **BG1660-SAVE-REQUEST-AFTER-FAILED-RESERVE; active AREA2600 copying quantified, no resumable new state or playable map.**
