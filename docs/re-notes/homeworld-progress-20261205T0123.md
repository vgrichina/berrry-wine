# Homeworld drone formation objective, 2026-12-05

Evidence: `scratch/runs/homeworld-progress-20261205T0123/`.

**Destroy Target Drones using a formation is now COMPLETE.** The next
objective, Destroy Target Drones using tactics, remains incomplete. This is
Windows 98 emulator compatibility testing through original Homeworld controls;
no guest patches, cheats, disassembly, private memory probes or Wine were used.
Research Ship construction, RU650 and the completed harvest are inherited
state, not new achievements in this task.

## Starting checkpoint and original controls

The qualified S8844 checkpoint and exact retained module came from
[the handoff](homeworld-next-objective-20261205T0046.md). Checkpoint SHA-256:
`3964fad8844be9c0cea06a2fec6dd7a2100eb2a3ddbbe874863c9e32e9f325c6`.
Module SHA-256:
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The runtime used that module by path, preserving the handoff's fingerprint,
including its VFS save path and suffix. No build was needed.

The first normal continuation loaded S8844 and reproduced the handoff image
after 20 batches. It established a route to the drones, but a later 400-batch
combat step exceeded the controller's 60-second acknowledgement deadline.
Completion of that command is UNKNOWN. That scope was terminated, closed and
never contacted again. Its orderly guest/native exits were 0 with no leaks;
those exits do not turn the unknown command into a pass. No checkpoint from
that scope was retained.

A separate fresh ordinary scope loaded the same verified S8844, then used
steps of at most 100 batches. F1 displayed the fleet. A normal selection box
around the small Scout cluster at approximately (90,140)..(130,175) selected
seven Scouts. F5 applied Delta formation. Space opened Sensors Manager; M
and a normal destination click near (237,247), about 23 km away, sent the
group toward the unexplored marker. The newly revealed marker displayed
enemy units. Space and F returned to a close view of the Scouts and drones.

Camera placement differed between the two runs, so the first attack rectangle
in the fresh scope missed. The reviewed fresh image put the drones on the
left. A documented Ctrl-drag group attack over (40,5)..(265,300) sent the
Scouts into action: `targeted.png` shows their long turning trails. After
400 more batches, `combat-after400.png` shows one remaining visible drone.
A normal attack click at (317,54) was followed by a letterboxed mission
sequence. The subsequently opened Game Options panel, `new-options2.png`,
visibly lists **[COMPLETE] Destroy Target Drones using a formation** and the
new incomplete tactics objective. I personally reviewed these images.

## Authentic save and normal restore

Original Game Options → Save Game accepted the typed name `hw0123` and
returned to gameplay. The supported VFS snapshot codec extracted the exact
guest-written `c:\savedgames\singleplayer\hw0123` to
`authentic-save/hw0123`: 788,964 bytes, SHA-256
`526633f16ba4848277b5bb8830f9dbf03cc0b6ac5d00e44c65927024d625e2a6`.
The predecessor `hw0046` and autosave remain unchanged. No Load Game UI
verification is claimed.

`fleet-progress.wasnap` saved normally at **S11285**, with `done:true` and
no refusal, 15,146,351 bytes, SHA-256
`08a2b8cbfb7bd8d29fdbf9ebb3acb6b765a6be1156ee1e8c6d6bfa1b16e99f47`.
The original advanced 20 batches to S11305, captured `baseline.png`, then
quit normally. A fresh process normally restored S11285 with 19 host parts
and three cooperative instances, advanced the same 20 batches and captured
`restored.png`. The two PNGs are byte-identical, SHA-256
`d86a387c7c9dec3b4865db314d79cb3e18200559e777ff627c3b6e4ca8b7b4d9`.
I personally reviewed the restored formation-complete panel. All 115 observed
loaded-source identities match between the successful original and restore;
their current files also match. Both guest/native scopes exited 0 with
`leaked:false`. This is a normal restore and image-continuation check, not a
whole-memory/import-crossing equivalence claim or the three-arm VERIFY test.

## Recovery and resource closure

`RECOVERY.md`, each runtime's exact arguments, Git commit, binary source diff,
untracked loaded-source patch, compiled-module hashes and actual snapshot twin
preserve the tested inputs. The exact base module is retained as `current.wasm`.
Container chunk and trailer verification passed through `readSnapshot`.
All 19 media/provenance identities and the predecessor checkpoint/module/save
were checked unchanged. Current qualified and open-comparison pins are retained;
no owned replaced closed input required archival.

The decoded memory is exactly 512 MiB, so each local runtime held one weighted
global emulator flock slot. All runs used finite native process groups and
bounded admission. All owned runtime processes, slots and the board watcher
are released. The task stays below its 100 MB reservation within the proposed
2,455 MB fleet batch; sampled free disk stayed above 10 GB, above the 6 GB
floor. No obsolete budget lock, WARP/CPU capture, production code change,
worker, staging box or benchmark box was used. Box ID, state, expiry and stop
receipt are all null. Evidence metadata is published as `result.json` last.
