# Thief II: ordinary torch extinction and current recovery, 2026-12-04

Evidence: `scratch/runs/20261204-thief2-objective-progress/`. This task exercises
ordinary controls inside the Windows 98 emulator for game compatibility. No
emulator fix, guest patch, cheat, Wine reference, worker, benchmark box or public
deployment was used.

## Concrete mission interaction

The fresh original New Game / Normal / The Unwelcome Guest / gear / Play Mission
route reached the textured rooftop world at batch 4100. The personally reviewed
scene has Garrett beneath the stone arch, a flame at the left, and the building
across the opening. The four menu clicks were the documented 400/800/1400/3400
route, with 100,000-block batches, explicit 200 ms/batch, entropy 3446, cooperative
threads and software 640×480 rendering.

Ordinary Left and T look controls, followed by relative mouse movement, aligned
the nearby torch. Key 4 selected Water Arrow, visibly ammo 10. Normal centered
left-button draw/release attempts lasting 80 and 15 batches did not consume
ammo. Their held/released captures remain evidence of unsuccessful attempts;
both button edges reached guest DispatchMessage. These attempts do not identify
an emulator defect.

A 220-batch draw at 4993..5213 followed by ordinary release succeeded. The full
`charged-arrow-result.png` at 5393 shows **ammo 9, no flame on the same torch,
and darker surrounding stone**. `torch-aim.png` is the matched lit/ammo-10 view.
The bow during the successful draw was personally inspected. This is a useful
mission interaction: the shipped readme specifically describes making shadows
with water arrows. It establishes torch extinction, not a checked-off mission
objective, loot acquisition, door opening or mission completion.

A further 500-batch draw was already queued before the successful image was
reviewed; its ordinary release consumed another arrow, leaving ammo 8. The
final `torch-persist.png` at 5993 and `saved-dark-torch.png` at 6153 preserve the
dark torch. All four mouse pairs and the ordinary keyboard pairs were balanced.
All 72 control commands acknowledged successfully. Read-only presentation
getter observations were the only eval commands. Pixel checks complement the
personal review; they do not turn presentation events into logical game frames.

## Media, checkpoint admission and recovery

All 40 registered media files matched their retained sizes and SHA-256 values
before and after gameplay. The pristine 41-file recovery test passed. The EXE
remains `5e5f831ba549081c35e592afaa540f336f76c828a996b4fcb74edef46beba942`.
No fixture or installer-configuration file changed.

Both retained suite S4800 checkpoints were completely decoded and digest-checked
offline. Both use VFS part version 1; the current runtime requires version 2,
including clean eager boot-byte identities. Their December 2 module hashes also
differ from the current module. The other three retained December 2 checkpoints
were inventoried by metadata and likewise name the older module. No runtime
restore, compatibility override or historical module execution was attempted.
Only shipped CFG*.BND files existed in installed `saves/`; the November 11 torch
quicksave paths documented in the main note are absent locally. The authorized
single bounded ordinary opening was therefore used once.

Ordinary F11 generated an authentic opening quicksave and, after torch extinction,
a fresh **2,329,731-byte** `mission-quick.sav`. Its bytes extracted from the
snapshot's dirty VFS entry exactly equal the ordinary CLI exit export. The
current-format `representative.wasnap` was earned at **6154**, with all 19 host
parts and VFS version 2. `checkpoint.json` pins the container and save hashes;
`recovery.md` retains exact commands and execution fingerprint. The game save
can be mounted unchanged at `C:\saves\quick.sav` for ordinary Load Game; that
independent game-save UI reload is not yet tested.

The original native scope exited 0 with `leaked:false`; every tracked PID was
absent in the independent closure check. Its sampled minimum free disk was
6,231,900,160 bytes, above the explicit task floor of 6 GB.

## Provenance and capsule

The actual base module SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The producer started at Git `cfaed8507008cf9a6d7c47649b2f8629730c8f87` plus
recorded shared WIP. Runtime source pins matched through the checked producer
boundary. Exact binary diffs, untracked runtime patches, commands, media hashes,
module, matching compiler facts and prepared snapshot twin are retained. This
is not a clean-tree provenance claim. No production code was changed, so no
new code-build or emulator repair is claimed.

The frozen root and December 2 collector entries remain unchanged; their 142
files were inventoried before work. The separate owned entry is
`scratch/perf-suite/thief2_demo/objective-progress-20261204/`.

The calibration restored S6154 successfully: 21,143 memory pages, all three
instances and all 19 host parts. Its original starting observation was 1,230,600
guest milliseconds and main presentation counter 11,137 (both cooperative
thread counters zero). The intended final 6154..6204 window would have been
10,000 virtual guest milliseconds with ordinary look/movement input, but **it
was never started**.

The separate 6154..6156 calibration used conservative seed ranges covering all
fresh nonzero memory pages, live host guest allocations and named input regions
(1,488 64-KB chunks), with future allocation mapping, full impure-import scans,
pure-import probes and unchanged strict FULL/all-global verification requirements.
The 6.1 GB reserve guard triggered at **6,087,413,760 free bytes** at
23:52:57Z. Native supervision terminated the scope, recorded exit 143 and
`leaked:false`, and all tracked PIDs were subsequently absent. A later global
disk sample was **5,987,966,976 bytes**, below the task's explicit 6 GB floor;
that task-wide resource requirement therefore failed. No lower coordinator
floor was substituted, no closed scope was retried, and no new full collection
or shortened substitute was launched.

The 92,274,688-byte partial WARP has no END or end boundary. Both the local grammar
walk and maintained audit refuse its truncated payload. Its exact bytes were
losslessly archived as `tiny.warp.gz`, with raw SHA-256
`771a65d540221013aa0115d8fe1f46a41a4505af0f62fa83d1ccfe67358e8095`;
compression/decompression hashes and recovery instructions are retained. The
first maintained audit invocation omitted its required empty segment list; that
caller error was corrected before the actual truncated-payload refusal. No
replay was performed and **no replay hash exists**.

The nested suite entry is explicitly excluded `game-preparation`; maintained
measurement loading refuses it. The precise remaining blocker is disk headroom
for a complete conservative recording and strict verification while preserving
the 6 GB task floor. Successful checkpoint admission is established; exact
continuation equivalence and a representative strict ~10-second capsule remain
unqualified. No CPU timing, FPS, logical-frame estimate, audio/browser/mobile
qualification or quiet-host measurements were added. Box ID/state/expiry/stop
receipt are all null. All owned native scopes are closed.
