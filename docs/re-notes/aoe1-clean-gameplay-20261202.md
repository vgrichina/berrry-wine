# AoE Trial: fresh Homelands gameplay, 2026-12-02

Task T-5c9f3a19 + T-797f7d86; evidence is
`scratch/runs/20261202-aoe1-clean-gameplay/`. This is Windows 98 emulator
compatibility engineering. All inputs below use the original game's ordinary
menus, movement, and construction; there are no guest patches, cheats,
imported game saves, forced scenes, or API bypasses. Historical AoE notes were
read as route text only. No historical module, snapshot, or WARP was executed.

## Original media and compiler identity

All 129 registered files matched the corresponding files streamed from the
retained authorized Microsoft trial installer `MSAoE.exe`. The installer SHA-1
is `ccd19bd57e7070ffe7c0b20ed9265d680fbe36c7`, matching
`test/binaries/SOURCES.md`; no download was needed. `media-preflight.json`
retains each size and SHA-256. Registered paths through the root `binaries`
symlink were separately bound by realpath and hash equality.

Fresh named compilation from main `e03bf23b5c6919ac8c1b43c2d0661280b23ac5d4`
retains all 152 compiler-input hashes before, on actual read, and after the
compile, plus compiler fingerprints and working-tree patches. The Warcraft III
CRT author explicitly cleared compiler reads of the published `1e65a8733`
change; this task did not edit or validate that author's files.

Named module SHA-256:
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
The named and unnamed modules have identical non-custom sections. The exact
snapshot twin and complete unique function/global identities are retained.
The twin has 4,323 mutable globals. Every actual runtime file read is guarded
against the recorded host/media pins; compiler provenance and host provenance
are recorded separately.

## Personally inspected ordinary gameplay

The fresh original scope `live2` used registered `aoe1`, 200,000 blocks per
batch, a 50 ms guest tick, cooperative execution, and a 640×480 presentation
of the game's 800×600 DirectDraw surface. Every control step was at most 32
batches, with a finite native supervisor and one weighted emulator slot.

- At 600, Single Player; at 700, Campaign; type `AOE`, then Enter at 820.
- At 920 choose **Reign of the Hittites** (110,97). At 984 explicitly choose
  **Homelands** (90,240), then campaign OK (190,455) at 1016. The briefing
  says Homelands, 2000 BC; accept it at (560,465), batch 1216.
- At 1616 select the villager at (340,220). The panel identifies **Hatti
  Villager 25/25**. At 1680 right-click (420,260); at 1808 the selected
  villager has visibly moved east to approximately (408,230).
- At 1808 click basic Build (130,405). The visible house tooltip says
  **Build House (T) (Wood:30)**. Select that icon at 1840. The first preview
  at (440,235) is red, overlapping the moved unit. Move it to clear ground
  (460,180) at 1872; the preview becomes normal.
- Place at (460,180), batch 1888. Capture 1920 shows wood **250 → 220**, a
  foundation, and the selected unit's **Builder** panel. At 2121 wood is
  still 220 and the builder is visibly constructing the house. A completed
  house is not claimed.

The complete command/reply journal and generated `input.txt` retain the
actual input batches. Snapshot `S.wasnap` was saved at actual batch **1921**;
`original-E.wasnap` retains its uninterrupted ordinary endpoint at **2121**.
The native scope closed 0 with no leaks and input physically released. Its
control endpoint is permanently retired.

## Verification and perf status

The first restored-branch S/A/C/R check passed, but the additional controlled
original-endpoint comparison failed exactly three observational fields:
renderer immutable-publication sequence (16 versus 15), DirectDraw signature,
and fallback-copy sequence (15 versus 14). Memory, globals, stored pixels, and
the other 17 host parts matched. That failed comparison is retained unchanged
in `verify/original-E-comparison.json`; it is not acceptance.

A separate fresh original boot then used the same ordinary input sequence and
an identical capture policy on both sides of S. Its four selected gameplay
PNGs match the controlled run byte for byte. Original A saves S at 1921 and
continues uninterrupted to 2121; C restores S to 2121; R restores and saves S
immediately. This complete check passes with no normalization: all-memory hash
`7e518cd1:f9c075d0`, all 1,630,638 crossings and their digest, all 19 host
parts, byte-equal A/C end PNGs, every non-META S/A/R snapshot chunk, and all
4,323 mutable globals of the single actual instance. The admitted recording
source is this new `admitted-S.wasnap`, not the earlier controlled snapshot.
Receipts are `verify-script/verdict.json` and `all-globals.json`.

The recorder is pinned to source SHA-256 `c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`.
Three tiny strict FULL calibrations pass at 1921..1923: 100 guest ms, four
presentation events, 480,977 export calls and 16,475 import calls, with full
memory and all 4,323 globals checked. Seed and second calibration scan imports
without bounds. The third uses the second's actual `writtenChunks` as the
documented import scan ranges. Pure probes remain full; export allocation
coverage and strict replay are unchanged. An independent parser proves every
typed crossing, argument, return, MARK and final hash event byte-identical
between the second and third recordings. Original boundary globals, clocks
and presentation counters are also identical.

An extra task-local comparison initially stopped orchestration by incorrectly
requiring the two scan policies to emit the same number of memory delta
records (3,503 versus 3,504). Those records describe capture placement, not
guest work. The failed helper log is retained unchanged; both strict replays
passed. The independent raw-crossing proof above supplies the correct work
comparison. No replay verification check was removed or weakened.

The first full scope stopped normally at the operational 900-second limit,
MARK 2059, before requested END 2121. Shutdown wrote an END after cleanup,
but there was only one original boundary and no actual END clock/global
observation. The task gate refused it. It remains an excluded prefix in
`first-full-exclusion.json`; four segments are preserved losslessly with
streamed gzip/decode size and SHA-256 receipts. This is not a complete
ten-second capsule.

A separate fresh `record-extended` scope restored the same admitted S with
identical module, host pins, inputs, scan policy, and strict checks. Its
operational limit is 2,700 seconds, supervised at 2,730 seconds. All 240 core
host/CLI/recorder pins match the accepted original and calibration runs.
A direct start-state check also compares every raw WARP SNAP memory page and
typed global against S: all saved production globals plus the independently
identified appended twin run-depth global, explicitly zero. The snapshot
format saves 4,322 production globals; the twin has 4,323 actual mutable
globals, all checked. This format distinction was established from current
source before admitting the reader's proof.

That extended scope was stopped by the independent, unchanged disk guard at
15:40:49 UTC, with **1,595,613,184 bytes** free on `/home`, below its 1.6 GB
stop threshold protecting the required 1.5 GB floor. The native supervisor
sent SIGTERM, swept its remaining child after the five-second grace, and
reported no leaks; all tracked PIDs are absent. The closed recording has
1,157,628,000 bytes across five segments, last MARK **2100**, no END and an
open call stack. Only the original start boundary exists. An END guest clock,
END globals, complete strict replay, and representative ten-second capsule
are therefore **unavailable**. No guest failure or emulator defect is inferred.

`extended-full-exclusion.json` preserves the failure and native/guard receipts.
`finite-reproducer.json` and `record-extended/command.json` retain the exact
finite command, source/module/snapshot identities and policy. A future
authorized attempt needs reserved stable disk for the approximately 1.3 GB
raw recording plus replay/metadata and the free-space floor; a momentary rise
after compressing a closed prefix does not reserve shared capacity. Both
failed scopes remain closed. No unchanged-capacity retry or verification
relaxation was used.

All five extended prefix segments were gzip-compressed only after closure;
streamed decoding reproduced their exact sizes and SHA-256 hashes before
the raw files were removed. This recovered 1,111,144,918 bytes while retaining
every original byte. Earlier closed snapshots, tiny WARPs, compiler variants,
and the first excluded prefix have equivalent recovery receipts. The admitted
S, named execution module and snapshot twin remain directly available.

`scratch/perf-suite/aoe1/recipe.json` uses the supported `game-preparation`
schema and is explicitly excluded from measurements; the normal measurement
loader refuses it. An immutable copy and exclusion receipts live under
`scratch/perf-suite/aoe1/excluded-clean-20261202/`. The matching
`quiet-batch-queue.json` says `EXCLUDED_PREPARATION`, so the existing quiet
worker must not benchmark either prefix. `blocked-validation.json` checks
actual runtime read pins, media/module identities, all successful checks,
native closure, compression hashes and honest exclusion. Its PASS describes
evidence consistency, not completion of the requested perf capsule. No CPU
or FPS result is claimed.

AoE palette presents are presentation events, not logical game frames.
Any eventual denominator must come from actual all-instance counter deltas at
SNAP/END, independently checked against the saved clock and globals, never
from MARK count.

The first preflight closed 86 before guest startup because the task-local
read guard admitted only the `test/binaries` spelling, while the registered
resolver used the equivalent root `binaries` symlink. Both exact spellings were
subsequently pinned after realpath/hash proof. The failed scope and its guard
are retained; no stale endpoint was contacted. This was an evidence-helper
repair, not an emulator compatibility fix.

Existing registry-completeness and VFS-persistence tests pass. The latter uses
stand-in bytes and does not establish a real in-game save/load. Browser parity,
audio correctness, release promotion and quiet-machine CPU remain unqualified.
No benchmark box was created: box ID/state/expiry/create/delete/stop receipt
are all null. Foreign WIP and historical files are preserved.
