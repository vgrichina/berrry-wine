# Diablo controlled corridor melee: resource admission blocker

Run `scratch/runs/diablo-corridor-controlled-melee-20261206T051537/` stopped
before its harmless fixture or original emulator process launched. The fixture
launcher failed its disk-reserve guard at 2026-12-06T05:17:31.104Z, before slot
acquisition. This is a resource blocker, not evidence of an emulator defect.
There were zero live restores, transport requests, gameplay choices or advances;
no ordinary Quit was applicable. No new checkpoint or combat progress is claimed.

This task is Windows98 emulator compatibility/input engineering. Selected
read-only saved fields only explain the original game's behavior inside the
emulator. No guest writes, disassembly, dumps, media/module copies, WARP,
workers or boxes were used. No cleanup of other agents' artifacts was attempted.

The untouched preferred recovery recipe is
`scratch/runs/diablo-healthy-south-door-and-encounter-20261206T045720/healthy-corridor-resume-exact.json`.
Use its Node24.18.1 and argv verbatim, including max-batches6000 and
max-seconds590. The checkpoint is its `game2/healthy-corridor.wasnap`, SHA-256
`ce61ce43e96ac5e325bc1908bc0204fd07277f566f5b790a2d77e3a1e48df07e`.
Current offline verification checked23 chunks, decoded19 host parts, three
sets of4411 globals and512MiB sparse memory: S5441, player(73,63), idle0,
health3840, attackFrame9. The source module hash remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The current offline check is not a strict live restore.

The predecessor's `game2/corridor.png` was reviewed directly without copying:
it shows the warrior beside the doorway, several approaching creatures, a
selected CARVER and TOTAL KILLS:0. This historical image does not identify a
current live target or establish a kill. The predecessor's sampled melee
reached frames2..6 then block6 before hitFrame9; no complete swing, damage or
hit-resolution failure was established. The proposed retreat and fresh balanced
idle attacks remain untested. Future work must ground the target visually and
separately observe hit frame, target damage, kill and player health.

Before admission,395 freshly calculated pins covered runtime/compiler/MIDI
closure, all153 compiler inputs, all seven build files, `watx-facts.js` and
`build-compile-wat.js`, plus the preauthored transport drivers. No old pin
inventory was copied and no adaptive caller was pinned retrospectively. The
full512MiB strict-check harmless unit fixture rejected zero-page/last-byte
mutations and mutations in each of three globals instances. It does not replace
the awaited emulator control fixture, which never ran: mouse/query/save-path
qualification and the original gate remain unpassed. Every invoked Node process
used explicit absolute Node24.18.1 with executable SHA/zstd guard, including
preparation and the in-process native-supervisor launcher.

The launcher configured bounded300s resource admission, one global512MiB
slot, a1520000000-byte startup reserve and1500000000-byte runtime floor.
Disk failure occurred immediately, so no slot or runtime scope existed. A
subsequent sample was1506455552 bytes free. The concurrent recovery worker
reported zero recovered bytes and concluded its task; its files were untouched.
The55s ACK deadline is unchanged. No UNKNOWN, resend, stale endpoint contact or
second original occurred. Box ID/state/expiry/stop receipt are all null.
Evidence includes exact recipe, provenance, source/binary patches, offline
checks, launcher failure and cleanup/postflight receipts. Only this note is
committed; no maintained code changed and no build is required for this note.
`result.json` is written last after publication and ownership release.
