# Dungeon Keeper: Lair affordability prerequisite, 2026-12-06

No Lair construction, live toolbar selection, room-area increase, tutorial
transition, creature arrival or new checkpoint was established. The single
300-second resource admission expired normally after300001ms. Its300 samples
ranged from1,519,104,000 to1,570,660,352 free bytes, below the1,620,000,000-byte
reserve throughout. The reserve leaves120MB above the owner's1.5GB floor for
normal checkpoint writes and evidence; the source checkpoint is4,541,680 bytes
compressed and its memory chunk is16,752,648 bytes decoded. HeroesIII had
priority. No weighted slots, fixture, original, transport, advance, gameplay
choice or save was started. This is resource unavailability, not an emulator
regression. No second admission or historical closed-scope contact followed.

Evidence is `scratch/runs/dungeon-keeper-live-lair-toolbar-and-placement-20261206T060802/`.
This is original-game Windows input and placement compatibility engineering
inside the emulator. Narrow inspection of the original executable establishes
one new placement prerequisite; no guest code or memory was modified.

## The nine Lair tiles are affordable in S3795

The saved room-kind14 cost is the signed word at0x6e1d65+4*14, or0x6e1d9d:
**100 gold per tile**. Player0's saved available gold at0x6d8006 is**4500**.
Nine successful placements would therefore cost900 and leave3600, provided
nothing else spends gold. Affordability is satisfied in this checkpoint.
`placement-affordability-prerequisite.json` records the exact operands.

The original path at0x4999eb loads that signed room cost and0x4999f5 calls
0x440690 with player, cost and strict-payment flag1. A negative return at
0x4999fd rejects the operation. In0x440690,0x4406bf reads available gold,
0x4406de compares it with the requested cost, and0x4406ea returns-1 when the
strict request cannot be covered. The room UI uses the same signed cost and
gold comparison at0x4b8b4b..0x4b8b6c. Selected disassembly is retained as
`room-payment.txt`, `payment-insufficient.txt` and `room-affordability.txt`.

This is saved affordability evidence only. A future admitted attempt must
read fresh gold before ordinary placement; a preview or price display does
not establish payment, terrain conversion or room area. Live Lair selection,
eligible owned-floor picks and a balanced ordinary click remain required.
Tutorial and creature outcomes require separate observations. This task did
not repeat the toolbar, camera, floor or projection census.

## Recovery and verification

The predecessor recipe remains byte-for-byte unchanged, SHA
`186d67ba0227aba1418c5c3539a55c1dda290cbfbd6db474a5a2cdb2fdc0b26b`:
`scratch/runs/dungeon-keeper-consumed-input-east-portal-20261206T045445/portal-checkpoint-resume-args.json`.
Its S3795 checkpoint remains SHA
`2718b709f5bde4e42fe0ed8abfeb304ebaff742397b33e48334e83f91a6a5787`.
Offline decoding checks23 chunks, full512MiB memory, three saved instances
with4411 globals each and19 host parts. No live strict restore occurred here.
Max4000 remains unchanged; no extension is qualified. The predecessor's
Down40 one-held-batch/release/two-settle displacement4006→3992 is historical
evidence, not a fresh result of this task. Screenshot55,300 remains unproved
as guest coordinates. The prerequisite runtime fixture must still be awaited
before any future original restore, including exact input/query/save paths.

Explicit Node24.18.1 executable SHA and native-zstd guards passed. Fresh396
source pins,173 input pins (including the actual proposed fixture executable,
recipe and source checkpoint),153 compiler inputs and232 JavaScript syntax
checks passed. Query execution against harmless local bindings is not runtime
qualification. Historical D9 module/facts are referenced in place, module SHA
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Git identity, relevant binary diff, untracked source patch and owned script
patch retain recovery. No maintained code changed; a build is inapplicable.

The existing perf-suite entry remains game-preparation with no capture in
this task. No replay or quiet CPU measurement ran; CPU and FPS are null.
No workers, guest writes, broad dumps, WARP, module/media copies, boxes,
deployment or rejected cleanup retries occurred. Box ID/state/expiry/stop
receipt are null. Result metadata is published last after documentation
publication, owned watcher closure and ownership release.
