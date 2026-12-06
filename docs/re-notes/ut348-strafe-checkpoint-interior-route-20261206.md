# UT348: crate-side floor movement and normal S1628 checkpoint

Run `scratch/runs/ut348-strafe-checkpoint-interior-route-20261206T042756/`
made useful ordinary movement from the supported S1530 strafe checkpoint and
saved normal **S1628 DONE**, before a later unattributed health loss ended
exploration. This is original Windows 98 game input/rendering compatibility
engineering; guest input implements emulated Windows APIs only.

Three separately acknowledged `relmousemove:-200:0:1` steps, each followed by
25 neutral advances in requests of at most five total, changed rooted yaw
from -34197 through -38620 and -43043 to -47466. Position stayed
`(739.6976318359375,-552.7571411132812,1963.800048828125)` with zero Velocity,
Physics1 Walking, Base496315648, CollisionHeight39 and visible HUD100.
Fresh production views showed the crate at left, pillar ahead and continuous
foreground floor between them. These observed turns do not establish linear
equivalence for larger combined look inputs.

One numeric38 forward tap, held for one advance and released before another,
moved along that visible floor. At S1607 position was
`(713.9774169921875,-394.837890625,1963.800048828125)` and Velocity
`(-64.300537109375,394.7981262207031,0)`. After 20 neutral advances, S1627
settled at `(711.8880615234375,-382.0087890625,1963.800048828125)` with
zero Velocity: approximately173 units horizontal travel, unchanged height,
Walking, Base and CollisionHeight. `game/forward1-settled.png` shows the crate
passed at left and the near pillar filling the right side, with floor continuing
left. HUD100 remained visible. A normal checkpoint saved immediately at S1628.

A fourth modest -200 look from this **new location**, followed by25 neutral
advances, showed the floor left of the pillar, but also HUD90. Rooted S1653
position became `(708.5062866210938,-376.0604553222656,1963.2086181640625)`,
zero Velocity, Walking, same Base; yaw -51889 and roll -300. No opponent was
visible. Damage source and the small displacement are unresolved; no combat,
fall, collision defect or complete onward interior passage is claimed. This
health loss closed exploration and ordinary Quit completed without further input.
The saved S1628 predates the loss and remains the recovery checkpoint.
Native Health and Floor offsets remain UNKNOWN.

## Restore and recovery

The ONE original restored S1530 SHA256
`22acbfccfe016ccd4da6ea2aba5bac63846f15b647cf6cb54414acc0374c5091`
using the predecessor `checkpoint-verification.json` restoreArgs **verbatim**.
Full512MiB memory equality, all4411 saved globals in four actual instances
and production equality of all19 host parts passed. Historical `--save-vfs`
was preserved; both existing files and their complete path/hash inventory were
restored after closure, with this attempt's outputs retained locally.

New `forward-safe.wasnap`, S1628, SHA256
`f991b1fb104ad0ed8f2a5528dd30364e3827ecf58bbc65d03284a7f6dcd5ca7a`,
completed DONE before Quit. Offline streaming verification checked all23 chunk
hashes/trailer, full512MiB,4x4411 globals,19 parts and selected rooted
position/Velocity/Physics bytes. No second restore occurred.
`checkpoint-verification.json` contains exact recovery restoreArgs. Run that
array from `/home/user/wine-assembly` with absolute
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, preserving/restoring the
historical VFS bytes as recorded in `historical-vfs-before.json`.
Retained module/facts/INI and Git/patch recovery inputs are referenced in
`retained-references.json`; no module or game media was copied.

## Qualification and closure

Before transport,406 pins covered runtime/input/MIDI closure, all153 compiler
inputs, all seven build files, watx-facts and build-compile-wat. All158 fixture
and183 original load records matched; final source drift was empty. The exact
rooted query was syntax-compiled and concretely executed on an isolated host
ArrayBuffer in the awaited harmless fixture. Separate -200 look steps,
numeric37/38 held/released across advances, balanced mouse, action:snapshot,
normal save/status DONE and Quit passed. Failed fixture qualification would
leave the original gate closed.

Launcher (also the in-process native supervisor), controller, synthetic strict
fixture and runtime guest checked absolute Node v24.18.1, executable SHA256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd. Two weighted slots2/3 were acquired before readiness;
bounded admission and the55s ACK deadline were separate. Original:123 advances,
five gameplay choices (seven including save/Quit),39 matched requests,
122 raw sends/ACKs. Fixture:9 advances,13 requests,50 sends/ACKs.
The15min/300advance/12choice limits were respected; every request had at most
five TOTAL advances. No UNKNOWN, resend, stale request or second original.

Both ordinary Quit exits were0, both output streams reached EOF, and all six
runtime/launcher PIDs plus the owned board watcher are absent. Own slot holders
closed; slot3 was independently acquirable, while slot2 was already occupied
by other work. Minimum sampled runtime home free space was2027106304bytes.
No incoming supervisor signal occurred; historical sender remains UNKNOWN.
The predecessor's rejected cleanup and its temporary files were untouched.
No maintained code changed or defect was established, so no code build was
needed. No workers, guest writes, full dumps, WARP, media copies, boxes or
deployment. Box ID/state/expiry/stop receipt are null. Evidence `result.json`
is written last after publication.
