# Disciples II current execution, 2026-12-02

Task T-c2cdfca7. Evidence: `scratch/runs/20261202-disciples2-current-exec/`.
Guest media and input are used solely to make the original game run inside
the Windows 98 WebAssembly emulator. No public deployment is authorized.

All 128 installed files are present and match the 127 manifest row sizes plus
the 4,192,256-byte original EXE. The EXE SHA-256 matches the historical record:
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
The five registered real DLLs resolve. OLE32 uses native emulator handlers.
Current per-file hashes are recorded as current observations, not restored
historical provenance. No download or media copy was needed.

The existing current-quest test passes its mandatory sealed-admission and
closure checks, then fails ENOENT on the lost historical
`20261112-disciples2-postbattle-native-load-cause-0836/runtime-pins.json`.
This missing evidence is LOST, not a game regression. The existing observer's
six unit groups pass; those controls do not establish original consumption.
Neither helper nor its foreign WIP was changed.

The original current-source run held the then-required
`/tmp/wine-goal12-emulator.lock`; later capture scopes used the replacement
shared gameplay-slot helper. It retains the full relevant binary diff,
loaded-source hashes and new-module patches, exact media hashes and command,
the actual canonical module `c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`,
and the snapshot twin
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
The task's own full locked build passes and reproduces the retained canonical
module exactly. The snapshot-runtime worker also reports 16 focused snapshot
tests pass with these same module identities.

## Fresh original gameplay and responding input

The original started at 07:58:49 UTC after the fleet lock was acquired.
It uses cooperative threads, 800×600, 100000 blocks per batch, an explicit
10 ms batch clock, entropy seed 42 and a fixed calendar. The complete actual
44-event input route is retained in `input.txt`, with individual control
requests/replies and actual scheduled batches in the runtime log.

The personally reviewed route is Single Player → New Quest → The Search for
Timmoria → Undead Hordes → default Warrior Lord/Average → scenario intro →
Day 1 income → default Huun'reh name → five scenario dialogue panels.
Enter dismissed income and accepted the default name; Tab selected the leader.
At batch 2518, `20-leader-before.png` shows Move 20/20. A destination click
at (416,360) plotted blue flags at batch 2648. A separate confirmation click
moved the leader and recentered the camera. `22-leader-after.png`, batch 2828,
shows Move 16/20. The reviewed displacement and movement expenditure are
the input evidence; pixel differences alone are not used to claim playability.
There are 263289 changed map pixels and 1580 changed sidebar pixels.

Separate mouse edges were paced across batches. The first five-batch New Quest
press showed a highlighted button; the scene opened after a later 20-batch
press. This does not isolate a minimum hold duration. Menu transition
settling also takes more than 40 batches on this route. No emulator patch,
forced guest call, imported save or private game-state change was used.

## Gameplay snapshot and capture verification

`gameplay.wasnap` saved successfully at batch 2829, with no refusal, 13252
nonzero memory pages, five native instances and 19 host parts. Every physical
input was up. The original continued 21 batches and saved `continuation.wasnap`
at batch 2850. It closed normally through the host control Quit command;
this is not a claim of guest-native Quit. The native supervisor and launcher
record exit 0 and no leaked descendants.

A fresh restore from 2829 to 2850 reproduces every non-metadata snapshot
chunk exactly. The first end-PNG comparison failed because the ordinary CLI
`--png` selected raw DirectDraw slot 4, while live control capture uses the
composited canvas. The raw comparison differs in 234184 pixels, with maximum
channel difference 7. Both full snapshots are equal. The single capture-route
correction is `--png-canvas`: a fresh bounded restore now reproduces every
decoded PNG pixel as well as all non-metadata snapshot chunks. The first
failed scope and its exact script, captures, comparison and receipts remain.

The first 600-batch WARP attempt stopped at its 200-second limit at batch 2925,
only 96 batches after the snapshot. Its incomplete recording has no requested
end boundary and is unqualified. The recorder reports 199394 ms in memory
scanning. The scope closed with exit 3 and no leaks; no stale endpoint was
contacted. A fresh snapshot-based recording keeps the same 2829..3429 guest
work with a finite 1500-second recording limit and independent supervision.
It also stopped at its finite limit: exit 3 at batch 3420, nine batches
short of 3429. There is only the start replay-boundary record, no requested
end snapshot or PNG. The seven recording segments total 1,841,960,672 bytes
and are incomplete/unqualified. Recorder diagnostics report 55,206,061
math_pow2 import calls and 1,461,054 ms in memory scanning; these are capture
diagnostics, not performance measurements. Inner and outer native receipts
report no leaked processes. The outer driver exits 1 because it requires a
successful recording. No replay was launched on this partial stream.

The latest owner policy replaces the old serialized lane with three gameplay
slots and reserves final performance measurements for a quiet benchmark box.
This worker uses the shared semaphore for capture/correctness and creates no
box. Node replay correctness uses a disabled clock and reads no CPU counter.
No completed WARP artifact is available to queue to the quiet benchmark worker.
No local CPU measurement, wall/headless FPS or promotion is claimed.

The older game note and preparation note remain intact; the old preparation
recipe is preserved byte-exact; a separate current-execution entry records
the new gameplay/snapshot success and the incomplete recording blocker. No box was created: ID/state/expiry/stop receipt are null.

## Exact remaining task

Retain the verified quest snapshot at batch 2829 and the exact recorded
command/source/module identities. Complete an 8–12-second actual guest-work
WARP window without the current full-memory import-scanning overhead, then
require both actual boundary records, end-state evidence and full-hash replay
correctness before replacing the preparation recipe. Investigate recorder
handling of repeated pure math_pow2 imports as capture infrastructure work;
no game or emulator defect has been established by the timeout. A completed
capsule then needs native V8 and SpiderMonkey quiet-box CPU receipts. This
task supplies neither CPU numbers nor a qualified WARP. No further run was
started after the bounded failure.
