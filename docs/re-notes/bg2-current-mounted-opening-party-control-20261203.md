# BG2 current mounted opening: finite cutoff, 2026-12-03

**One fresh original route reached the opening at batch11700, then closed at
its fixed820-second action cutoff.** Character creation and automatic opening
progress are observed. Ordinary dialogue, returned party HUD, Imoen recruitment,
portrait selection and player-directed movement remain **UNKNOWN**. No checkpoint
was requested because the intended player-control boundary was not reached.

Evidence: `scratch/runs/20261203-bg2-current-mounted-opening-party-control/`.
Parent: T-c2cdfca7. The single retained `final.png` was personally inspected:
cages and an unnamed red-haired actor are visible; there is no dialogue or HUD.
This investigates ordinary Windows guest input for emulator compatibility,
never real-user capture or security work. No shared code or tests were edited.

## Actual inputs and current build

All645 installed originals matched size/SHA256 before and after the route,
total850839386 bytes. BGMain remains
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
The registered app and644-entry support manifest were checked against that
inventory. No required app input was removed or replaced.

The standard-input helper's new mode was not published at preparation, so
the task declared the actual CLI branches directly: system-data selection,
bundled bitmap fonts, subset scalable faces and optional faces under codepage0.
All27 selected standard paths were hashed. Existing `stdole2.tlb` was included
and actually read. `stdole32.tlb` was absent, optional/localOnly and unselected,
exactly as the CLI's existence filter specifies. There were no optional font
probes for this codepage. Standard inputs stayed unchanged. Optional canonical
absence was not treated as a BG2 dependency or worked around with a placeholder.
This fixes the *inventory omission* of the earlier task, without relabeling
that earlier failure as a game or automatic-review result.

The MIDI owner repaired its callback census; the snapshot owner subsequently
classified its three call-local preflight indexes. This worker preserved its
queue place and edited neither owner's files. Its one exact ordinary
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The build lock was
released before gameplay. Current module/facts provenance verified152 inputs;
the copied module was produced by that current build, not loaded from an old
run. Runtime source Git was `4edcccd9fd60f15f3750292304f3e347b70412cc`.

- Canonical module: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Actual snapshot-enabled compile: `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.

The maintained snapshot transform was computed from the current module; the
actual `WebAssembly.compile` bytes matched. Its audit exited0 after818 unique
actually read paths; those paths also matched at postflight. Git, relevant
binary diff, untracked-source patches, current facts, pins and the unique
module preserve recovery without a source-tree or media copy.

## Observed route and exact stopping boundary

Installed absolute Node24.18.1/libuv1.52.1 passed `callerClockDomain()`, real
procfs, boot/time-namespace and clean NODE_OPTIONS checks. Before the first
guest step, the actual CLI executable hash, environment, command line and
namespace were checked again. Launcher/controller/CLI used that executable.
Batch clock stayed10ms/batch, batch size100000, cooperative threads and
800×600 viewport. No clock guard or guest clock was changed.

Reviewed rolling captures show the main menu, Single Player submenu and
ordinary creation of `a`: male human Fighter, Lawful Good, default rolled
10/13/14/11/12/17, two proficiency points each in long sword, short sword and
two-handed sword, default appearance and sound selection. Name entry used
balanced A down/up; mouse gestures were move/down/up with intervening steps.
Sound quality was not tested. No imported character or save was used.

Accept entered Loading Area, then the dungeon at5200. Captures5700–11700 show
distinct actors, subtitles and effects: “It is time for more experiments”,
the pain/process subtitle, “You have much untapped power”, and the golem's
intruder report. By10700 the golem had departed; by11700 the scene actor had
gone and a red-haired actor appeared lower right. This is automatic script
progress beyond the older observation, not proof of resolved Imoen identity,
dialogue execution or returned player control. Historical resource analysis
guided observation only; no old module, capsule or save executed.

The last step/capture completed at02:07:31Z. The frozen CLI received **no further
guest step** before the controller's original820-second cutoff at02:11:30Z.
The guard includes interactive review/turn latency; its expiry is not evidence
of a game wait or a cutscene stall. A later rolling request26 was written only
after closure; the file helper immediately reported the existing close record.
It was never sent to the CLI and has no command ACK or gameplay consequence.
No endpoint was contacted again and no second runtime was launched.

The concrete prerequisite for further evidence is a separately authorized
fresh route with enough live control allowance to observe beyond11700 and
review the dialogue handoff. This run establishes neither a missing original
resource nor an engine defect. Snapshot saveability and restore remain UNKNOWN;
there is no save queue ACK, completed file or restore result to interpret.

## Bounds, cleanup and evidence

Predeclared limits were CLI900s, native920s, cleanup930s, action cutoff820s,
independent quit870s, ACK45s,30000 batches,2000 maximum step and900 commands.
The prospective one-save allowance was50 further batches; it was unused.
The512MiB app took one available weighted slot, slot1.

All242 sent commands have sequential matching successful raw ACKs, including
the cutoff quit. Stdin end/finish, stdoutEOF, stderrEOF and actual CLI close0
are recorded. Controller/slot closed0. Both native supervision receipts closed0,
leaked=false, pollError=null; all five tracked PIDs are absent. The outer tool
shell session later returned143 despite those completed native receipts; its
signal cause is **UNKNOWN**, not a claimed normal outer-shell exit. The board
watcher is absent, with no join receipt. The later slot probe found another
holder; the owned flock PID is absent, so owned release is established without
claiming global slot availability or acting on that other holder.

Native sampled minimum free disk was7607689216 bytes (>6GB). Postflight media,
standard-input and actually-read-path drift were empty. Intermediate rolling
images were replaced; `image-review.ndjson` records their descriptions/hashes
where retained, and `final.png` is the sole retained capture. A first journal
description was corrected before publication because the rolling image had
already advanced. Result.json is written last after publication and artifact
readbacks. No performance number, benchmark allocation, browser route, download,
guest patch, forced call, Wine reference, deployment, worker or automatic-review
rejection occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
