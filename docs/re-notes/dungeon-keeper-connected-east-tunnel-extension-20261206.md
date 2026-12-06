# Dungeon Keeper connected east tunnel extension, 2026-12-06

One exact normal S2197 restore extended the connected claimed corridor through
56,60, 57,60 and 58,60 using three ordinary balanced clicks. Each designation
created one kind1 work item; after each observation window the corresponding
slab was type11/owner0 and the queue was empty. Earth59,60 is next. Completed
50..55,60 were never designated again.

Evidence: `scratch/runs/dungeon-keeper-connected-east-tunnel-extension-20261206T033440/`.
This is rendering/input compatibility engineering for the original Windows
game inside the emulator. No guest memory, queue, code or objective was patched.
No workers were used.

## Qualification

Before transport, absolute Node24.18.1, executable SHA and native zstd passed.
The exact module SHA is
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
All153 compiler inputs, compiler/build fingerprints,170 input pins and232
source pins passed, including `tools/build-compile-wat.js` and MIDI. Actual
fixture137/original139 source loads were covered. Git identity and binary
diffs/owned script patches retain source recovery without module/media copies.

Unchanged cursor, claim and105-cell map expressions were syntax compiled,
executed in harmless bindings, then executed on the fixture. Numeric37/38/39,
balanced mouse input and actual dispatch/dequeue, read-only action:snapshot,
queued save DONE and ordinary Quit passed. Two weighted slots and stdin
readiness preceded every first request. Fixture admission took about157seconds;
its180second admission bound was separate from the unchanged55second ACK timer.

The predecessor recipe was preserved byte-for-byte, including max-batches4000.
Snapshot SHA271ef7b57b62e7c5de9cbefee2831190754977814e0991e5108eba3cf95853fd
matched. Full512MiB memory and all4411 saved globals in each of three instances
matched at both wasm and host restore boundaries; wrapper depth0 and19 host
parts passed. Exactly one original restore was used.

## Ordinary gameplay

Fresh camera projection and live cursor eligibility grounded every actual
designation. An initial56 pick and the initial58 pick had highlight0 and were
not clicked. Normal Up5 pans regrounded the terrain. The first attempted58
designation was refused locally before mouse transport; an unnecessary100
advance observation followed because the shell sequence continued. This was
counted against the bound. After the second pan and fresh projection, a single
settle advance changed highlight0 to1; fresh readback then admitted58's sole
click. No transport failed, no command was resent and no stale endpoint was used.

56's task packed46505 was queued at2247 and claimed at2347. 57's packed46508
was queued at2365 and claimed at2465. 58's packed46511 was queued at2616 and
claimed at2716. Observation windows were100 advances each. Reviewed captures
show the yellow Earth designation and imps on newly claimed green floor at57.
Intermediate digging and neutral-floor phases were not separately sampled.

Two normal camera pans exposed fresh terrain but no visible Portal. The nine
type14/owner5 cells66..68,59..61 remain a hypothesis; they establish neither
portal identity nor ownership. The visible tutorial still requests tunneling
east. Portal access and tutorial advancement were not established.

The conservative ledger counts16 gameplay choices, including the locally
refused click and unnecessary observation; save/Quit add two lifecycle choices.
520 total original advances include the save. Every immutable request had at
most5 TOTAL steps. The run stayed within15minutes/16gameplaychoices/1000advances.

## Checkpoint and cleanup

Normal `ordinary/east-progress.wasnap` completed at2717 before ordinary Quit:
SHA256 `e1281b56e6fc36856a2a76265a851102cd7c717e2163651da96ffc66a4d80e74`,
4353049bytes. `checkpoint-resume-args.json` is the exact continuation recipe.
Offline verification checks23 chunks,512MiB,3×4411globals,19 host parts,
50..58,60 claimed and59,60 neutral Earth. No verification restore was launched.

Both fixture and original quit normally with native0/bothEOF, all wire requests
ACKed, no signals, UNKNOWN, resend, stale contact or second original. All owned
runtime/controller and board-watcher PIDs are absent and weighted slots released.
Minimum disk samples and final free space remain above1.5GB. No WARP, full dumps,
module/media copies, boxes or deployment; box ID/state/expiry/stop receipt are null.
Focused checks passed; no maintained code changed and build is not applicable.
Publication and cleanup precede result.json, written last.
