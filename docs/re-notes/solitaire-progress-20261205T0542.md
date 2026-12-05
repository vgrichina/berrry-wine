# Solitaire: 2♠ to foundation, checkpoint interrupted

Run `scratch/runs/solitaire-progress-20261205T0542/` restored qualified
[0508 S1090](solitaire-progress-20261205T0508.md), SHA-256
`a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`.
The fresh initial PNG is byte-identical to the qualified checkpoint PNG.
I personally viewed the restored scene: score85, exposed column-four 2♠,
and foundation A♠. One ordinary `dblclick:315:320` dispatched at S1090,
followed by20 batches. I personally viewed the new S1110 PNG: **2♠ on the
foundation, score95, and 3♦ exposed in column four**. This is one new legal
move. Earlier moves are not recounted. NoSaveMenu remains inherited.
Guest input and read-only inspection serve Windows98 emulator compatibility.

The sole fresh native scope then terminated with SIGTERM for disk low space:
**5981102080 bytes**, below the unchanged6GB floor, at05:37:21.477Z.
The checkpoint/continuation/quit request returned terminal exit1 and never
appears in the driver journal. **No new checkpoint or actual short restore
exists.** This task's full done condition was not met. Qualified0508 remains
the recovery checkpoint; the visible move was not saved. No closed runtime
was contacted or retried after that terminal result; closed0534/0518 remain
untouched. Guest exit and pipe EOF receipts are unknown because the native
scope killed the driver. Native receipt reports no tracked leaks, and all
six known supervisor/driver/watcher/guest/admission PIDs are absent. The
weighted slot1 lock and watcher are released.

Exact argv0 `/usr/bin/node`, **v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`,
original game arguments, and retained module SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
are recorded in `recovery-command.json`. Module derivation is unclaimed.
All279 pins and244 guest/native-helper recovery entries reconstructed from
Git commit `23267d8c8a0ee5e832ebece5679695c2e93100df` plus retained tracked
diffs and untracked patches **before supervision and again before guest
launch**, then matched after closure. This includes native-supervise.cjs,
native-proc.cjs and lib/cli-child-observation.js. The original preflight
manifest remains byte-for-byte unchanged, SHA-256
`983633fa99577155d27e5dc6b9bf5250143a611dd842513050ac63e401794f59`;
generation now refuses an existing manifest. Physical hashing cannot freeze
shared files between hashing and Node reads. A PTY maintained stdin throughout
the single runtime; no stdin-closure relaunch was needed.

The valid0542 reservation retained its original bytes: whole remaining75MB,
own cap5MB including0.5MB final reserve, before-write guard4.5MB, floor6GB.
Finite native/cleanup deadlines were900/920seconds; admission used the three
global weighted locks with at most900seconds waiting and180seconds headroom
wait. Solitaire used one slot. Oversized evidence write was refused before
creation. Final space recovered above6GB; continuous floor compliance is
explicitly not claimed. Qualified/open evidence, rejected cleanup and SQLite
were preserved. No archival, source fix, build, cheat, memory patch, forced
call, WARP/CPU capture, large staging, worker, box or deployment. Box ID/state/
expiry/stop receipt are null. No automatic review rejection occurred.

Documentation-only publication needs no build. Evidence `result.json` is
written last after publication and resource release. Outcome: harness-error
after a personally verified new move; checkpoint and restore remain unverified.
