# Homeworld next objective, 2026-12-05

Evidence: `scratch/runs/homeworld-next-objective-20261205T0046/`.

This task tests Windows 98 emulator compatibility through original Homeworld
controls and reviewed images. No guest disassembly, private memory probes,
patches, cheats, Wine, WARP capture or CPU measurement is used.

The starting normal checkpoint is S7783 from
[the completed harvest task](homeworld-harvest-20261205T003731.md), SHA-256
`19ecf41d81d0cc83fd3aa88282b6832da28ab396680430d004b3ebbe67eb9f14`.
It retains RU1350 and Harvest asteroids COMPLETE. The intended new action is
Research Ship construction through the original Build Manager, rather than a
repeat of that completed harvest witness.

## Reviewed original-control result

Normal restore accepted S7783 with 19 host parts and three cooperative
instances. **B** down/up at S7803/S7813 opened Build Manager. At S7843 it
showed RU1350 and Research Ship available for 700 RU. Mouse down/up on the
Research Ship queue arrow at (241,207), S7843/S7853, selected exactly one;
S7883 showed total ships 1 / cost 700. Original **BUILD** down/up at
(79,464), S7883/S7893, started construction. S7993 showed the active row and
RU1164. At S8493 the queue was empty and RU650. After closing the manager,
`objectives-after.png`, S8553, showed **[COMPLETE] Construct a Research Ship**.
That is a new completed objective and exactly 700 RU spent. Harvest asteroids
stayed complete; no H or additional harvest command was issued. Destroy
Target Drones using a formation remains incomplete; the mission is not complete.

The ordinary Game Options → Save Game interface accepted the typed name
`hw0046`, and its Save Game button returned to gameplay. The supported VFS
snapshot codec extracted the exact guest-written file
`c:\savedgames\singleplayer\hw0046` to `authentic-save/hw0046`: 815,130 bytes,
SHA-256 `9137d8d403ef049715959978cd948695163273d5b3496a6a8018b63dc3ad307e`.
The earlier authentic autosave remained unchanged. No ordinary Load Game
menu test is claimed.

`fleet-progress.wasnap` saved normally at **S8844**, SHA-256
`3964fad8844be9c0cea06a2fec6dd7a2100eb2a3ddbbe874863c9e32e9f325c6`.
The original process advanced another 20 batches and captured `baseline.png`
at S8864 before ordinary CLI quit, exit 0. Container chunk/trailer hash
verification passed. The retained base module remains
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.

A fresh supervised process normally restored S8844 with 19 parts and three
instances and advanced the same 20 batches to S8864. `baseline.png` and
`restored.png` are byte-identical, SHA-256
`a970617d178fe86c9ab160924c9de24a7d19150269111f0294fd336d6f15cff6`.
I personally reviewed the restored objective panel: Research Ship and harvest
complete, drone formation exercise incomplete, RU650. Both actual guest
processes and native scopes exited 0 with `leaked:false`. All 129 observed
loaded-source identities match between those processes. This is a normal
restore/image check; whole-memory and import-crossing continuation equivalence
were not compared and the three-arm snapshot VERIFY protocol was not run.

## Resources and preservation

Two slot-admission scopes expired after 60 and 300 seconds before a controller
or guest started (exit200, no tracked leaks). Their queued commands were never
sent to a guest. A fresh finite 900-second admission obtained the one slot for
the sole actual ordinary run; its actual game bound was 1,040 seconds. The
sole actual small restore obtained its slot within its own 900-second bound.
All scopes used finite native deadlines and 15-second cleanup bounds. An unused
blocking-admission branch in the retained task driver was never launched.

Exactly 512 MiB decoded memory uses one globally flocked weighted emulator
slot. No obsolete ordinary-budget lock was used. The existing whole-fleet
2,700 MB reservation includes this task's hard 100 MB evidence cap. Native
free-disk guards sampled every 100 ms against 6.05 GB, above the actual 6 GB
floor; the actual ordinary controller recorded a minimum of 8,665,059,328
bytes, and no guard fired. Its task-allocation guard sampled below 95 MB;
the actual restore's recorded peak was 26,427,392 bytes. Final allocation is
recorded in closure metadata. Sampling does not establish unsampled instants.

`RECOVERY.md`, exact runtime arguments, loaded-source hashes, Git commits,
tracked binary diffs, untracked loaded-source patches and actual compiled
modules preserve the tested inputs. All 19 media/provenance identities and
the predecessor checkpoint/module were checked unchanged. Earlier qualified,
pinned and open-comparison inputs were preserved; no owned replaced closed
input required archival. No production code change or new build was needed.
No WARP, CPU measurement, worker, staging box or benchmark box was created;
box ID, state, expiry and stop receipt are all null. All owned runtime
processes, slots and the board watcher are released, with `result.json` last.
