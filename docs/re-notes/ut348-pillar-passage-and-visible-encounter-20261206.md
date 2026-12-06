# UT348 pillar route: repeated damage and externally closed runtime

Run `scratch/runs/ut348-pillar-passage-and-visible-encounter-20261206T044456/`
performed ONE strict original restore of S1628 and stopped after 94 advances.
No onward passage, observed opponent, useful new movement checkpoint, death,
unsafe void, combat result or maintained emulator defect was established.
This is original Windows 98 emulator compatibility engineering; guest input
implements emulated Windows APIs only.

## Observed route and concrete limit

Initial rooted local pawn position was
`(711.8880615234375,-382.0087890625,1963.800048828125)`, zero Velocity,
Physics1 Walking, Base496315648, CollisionHeight39, yaw-47466 and HUD100.
The pillar occupied the right foreground; floor continued left.

Two separately ACKed `relmousemove:-200:0:1` turns, each followed by25 neutral
advances in requests of at most five total, gave yaw-51889 at S1653 and
-56312 at S1678. HUD90 then HUD80 and red damage feedback were visible.
Locations changed only slightly; both settled observations had zero Velocity,
Walking and the original Base. No attacker was visible in these views.

A numeric38 tap held for one advance, released before another, plus20 neutral
advances reached S1700 near `(698.9790,-357.8800,1963.8000)`, with
Velocity `(-13.2611,26.8302,12)`, Physics2 and Base0. HUD60 was visible.
Five more neutral advances showed another damage flash, HUD50 and Physics2
near floor height. This does not establish a fall into a void or a damage source.

A third separate -200 look consumed by S1710 changed rooted yaw to-60735.
The pawn returned to zero Velocity, Walking and Base496315648 at
`(692.8485107421875,-346.1664123535156,1963.2083740234375)`.
A second balanced numeric38 tap plus neutral advances through S1722 produced
no further sampled position change. S1710, S1717 and S1722 captures are
byte-identical (SHA256 `0a824b5c9a29f8b442349e666b26800e9988c7dc071a217bfa700943be61d5d7`),
with the same sampled EIP `0x17a06f30` and unchanged rooted state. The red
last view does not qualify a fresh settled camera direction or final health.
Native Health and Floor offsets remain UNKNOWN. No shot was fired.

Before a diagnostic save could be requested, the native supervisor received
SIGTERM at `2026-12-06T04:48:34.817Z`; its sender is UNKNOWN. The runtime
logged orderly signal shutdown, exited0 and reached both stdout/stderr EOF.
The save call was rejected locally by the closed-scope guard: zero save
transport, no DONE, no original Quit. No stale endpoint request, retry,
second original or duplicate signal investigation followed. Thus repeated
unattributed damage and the unchanged presentation/state are concrete limits,
not proof of a collision or input implementation defect.

## Restore qualification and recovery

The predecessor `checkpoint-verification.json` restoreArgs were used VERBATIM,
including historical `--save-vfs`. S1628 `forward-safe.wasnap` SHA256 is
`f991b1fb104ad0ed8f2a5528dd30364e3827ecf58bbc65d03284a7f6dcd5ca7a`.
The restore checked full512MiB equality, every saved global in four actual
instances (4411 each), and production canonical equality of all19 host parts.
No second restore occurred. The unchanged S1628 remains the recovery checkpoint.

For recovery, from `/home/user/wine-assembly`, execute the predecessor
`scratch/runs/ut348-strafe-checkpoint-interior-route-20261206T042756/checkpoint-verification.json`
restoreArgs array with absolute `/home/user/.nvm/versions/node/v24.18.1/bin/node`.
Preserve and restore the historical VFS directory around that run. This attempt's
`recovery.json` records that exact array, checkpoint hash and retained references.
Git identity, source diffs, source pins, compiler provenance and existing retained
module/INI/media paths recover the tested closure without copying game media.

Before transport,406 pins covered runtime/input/MIDI closure, all153 compiler
inputs, all seven build files, watx-facts and build-compile-wat. All158 fixture
and183 original load records matched; final drift was empty. The exact rooted
query was syntax-compiled and executed on isolated host bindings in the awaited
harmless fixture. Separate looks, numeric37/38 held/released after advances
(with concrete assertions), balanced mouse, action:snapshot, save/status DONE
and Quit passed. Fixture failure would spawn zero originals.

Absolute Node24 v24.18.1 SHA256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd were checked in every runtime child, including the launcher
that hosts the native supervisor. Bounded two-slot admission preceded readiness;
ACK deadlines were separately55s. Original25 matched requests,120 sends/ACKs,
94 advances, five gameplay choices; fixture13 matched requests,66 sends/ACKs,
nine advances. Every request had at most five TOTAL advances. Bounds were
15minutes/250advances/12choices. No UNKNOWN reply or resend occurred.

All six launcher/controller/runtime PIDs and the owned board watcher are absent.
Own slot holders closed; slots1/2 were already occupied by other work at the
independent acquisition probe. Historical VFS complete path/hash inventory was
restored exactly; this attempt's outputs were retained locally. Minimum sampled
runtime home free space was1799852032bytes. Predecessor rejected cleanup and
its temporary files were untouched. No workers, guest writes, full dumps, WARP,
media copies, boxes or deployment. Box ID/state/expiry/stop receipt are null.
No maintained code changed; no code build was required. Documentation is
published with strict pull/push; evidence `result.json` is written last.
