# Dungeon Keeper eastern Portal claimed, 2026-12-06

One strict normal S3212 restore extended claimed corridor through63..65,60
and captured the Portal at66..68,59..61. The visible Portal tooltip identifies
the entrance; all nine type14 cells changed from owner5 to owner0. The tutorial
now says “Now you have claimed a portal” and requests a3×3 Lair. No Lair was
built and creature arrival was not established.

Evidence: `scratch/runs/dungeon-keeper-consumed-input-east-portal-20261206T045445/`.
This is original-game compatibility engineering inside the emulated Windows
environment. Only ordinary game input changed guest state.

The predecessor's task-owned fixture asserted held state before consuming a
queued keydown. This fresh fixture changes only that sequence: queue ACK,
ordinary advance, guarded held/consumed observation, release, advance, released
observation. The lazy-map query remains
`!!(renderer._asyncKeys && renderer._asyncKeys[k])`; no map was initialized.
Exact cursor/claim/map/key queries compiled and ran with harmless bindings and
in the fixture. Numeric37/38/39, consumed/dispatched balanced left/right mouse,
relative movement, capture, read-only snapshot, normal save DONE and ordinary
Quit passed before original launch. The earlier failed scope was not contacted.

The S3212 recipe was used byte-for-byte, preserving max4000 and source SHA
`6a24a381ce241da07079df4ca9df4e68007e48c46cc58e2abf6c39f074a8d5b4`.
Full512MiB,3 actual instances×4411 saved globals, depth0 and19 host parts
matched at both restore boundaries. Live projection and eligible/highlight
checks grounded each click; an initial low63 probe received no click.
The three clicks each queued one kind1 task, packed46526/46529/46532;
100 advances after each showed claimed floor and an empty queue. Balanced
Up38 pans exposed the next face and entrance. A final200 advances established
Portal ownership and the visible next tutorial instruction.

Useful progress was saved early as normal DONE S3342 in
`ordinary/east-progress.wasnap`, recipe `checkpoint-resume-args.json`.
The preferred final normal DONE is S3795, `ordinary/portal-progress.wasnap`,
SHA `2718b709f5bde4e42fe0ed8abfeb304ebaff742397b33e48334e83f91a6a5787`.
Execute the absolute Node24.18.1 binary with the JSON argv array in
`portal-checkpoint-resume-args.json` from `/home/user/wine-assembly`.
It preserves every original argument except snapshot-load; max4000 leaves205
advances. Before Quit, offline decoding verified23 chunks,512MiB,
3×4411globals,19 parts, claimed corridor50..65,60 and all nine owned Portal
cells. No verification restore or second original occurred.

One bounded300second admission acquired weighted slots1,2 before readiness;
the reply timer remained55seconds. Every actual Node child, including native
supervisor, checked absolute Node24.18.1, executable SHA and native zstd.
Before transport,243 source pins covered runtime/MIDI/compiler closure and all
seven build files including watx-facts/build-compile-wat. All170 input pins,
153 compiler inputs and137 fixture/139 original loads matched; final drift
checks passed. Module SHA remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Git identity, relevant binary diff, untracked source patch and owned script
patch provide source recovery without source-tree or media copies.

Original583 advances and16 choices including both saves and Quit stayed
within700/18; each request contained at most5 TOTAL steps. Fixture92 and
original568 wire requests all ACKed. Both scopes quit normally, native0/bothEOF,
no signals, UNKNOWN, resend or stale transport. All owned PIDs/watchers and
slot holders are absent. Minimum free/home was1690951680bytes, above1.5GB.
No workers, guest writes, dumps, WARP, boxes or deployment; box ID/state/expiry/
stop receipt are null. Earlier rejected cleanup actions were untouched.
No maintained emulator defect was demonstrated; no production code changed,
so a full build is inapplicable. Focused fixture, restore, checkpoint, closure,
pin and recovery checks passed. This standalone note is committed and published;
`result.json` is written last.
