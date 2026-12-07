# Deus Ex: authentic Training key door unlocked and traversed, 2026-12-07

**Ordinary Key Ring use unlocked the actual Training door; right-click opened
both leaves, and JC crossed into the gray corridor. Progress is unsaved.**
Four PNGs were personally inspected in one restored original, with 510 advances
and eight input choices. The guest quit normally, all inputs released and
queue/buttons zero. CPU/FPS are null; no performance or Training-completion
claim is made.

This is Windows 98 emulator compatibility engineering using the original demo,
read-only authentic map/guest property inspection, and ordinary keyboard/mouse
input. No guest state patch, forced guest call/poll, guessed actor ID, Wine
reference, production change, heavy capture, benchmark, WARP, public deployment
or worker spawn occurred. Foreign WIP and automatic-review rejected actions
**and parts** remain untouched.

Evidence: `scratch/runs/deus-ex-keyed-training-door-target-and-use-20261207T1600/`.
The unique per-app entry is
`scratch/perf-suite/deus_ex_demo/keyed-training-door-target-and-use-20261207T1600.json`.

## Target grounding

The authentic installed `maps/00_training.dx` is 4,386,033 bytes, SHA-256
`732d6f69c0222809dbcaa04245caaa1bbbca71d0db914eb103befada0cfe14c5`.
A read-only UE package reader follows its name/import/export tables and actor
property records, including the serialized state frame. It establishes:

| Actual actor | Serialized relation |
| --- | --- |
| `NanoKey0` | `KeyID=Train`, description `Trainer Door`, familiar name `Training Door`; desk location about `(415.19,1072.24,-144.79)` |
| `DeusExMover47` | `KeyIDNeeded=Train`, `Tag=keydoor`, `bLocked=True`; location `(352,576,-64)`, opening displacement `(-56,0,0)` |
| `DeusExMover48` | Same key/tag/lock; location `(416,576,-64)`, opening displacement `(56,0,0)` |

Read-only inspection of the retained snapshot independently matches both
actors, locations, key names and locks, and finds player-owned `NanoKeyInfo0`
with `KeyID=Train`. Core's authentic PE exports identify the UObject/FName
tables; actual loaded PE locations account for relocation. Named reflected
properties supply `Location`, `Rotation`, `ViewRotation`, `FrobTarget`,
`KeyRing`, `bLocked`, `KeyIDNeeded` and `Tag` offsets. The boolean mask is read
from the actual BoolProperty. No actor is selected by an invented object ID.
All object table indices and FName indices are checked against their entries.

At S2428/2468, JC is `(417.2431,1041.2975,-144.1)`, yaw16815,
view pitch55978, facing the desk lamp. The door center is about466.48 map units
away at `(384,576,-64)`, desired yaw48408.07. This explains why approaching
without first turning toward the actual door did not qualify it in prior runs.
The live host observer reads existing guest bytes only; it never invokes a
guest function or alters position, orientation, inventory or locks.

## Reviewed ordinary route

| Batch | Input and observed consequence |
| --- | --- |
| 2428 → 2468 | Strict restore, then exactly40 batches; actual guest state still matches the acquired `Train` key and locked door pair. |
| 2498 | Balanced native0 selects Key Ring. |
| 2578 | Relative `(1080,-320)` in36 subdivisions, settle80; PNG01 shows stairs, open left passage and closed metal door right. Measured yaw42380/pitch64380 supplies the remaining correction. |
| 2618 | Relative `(255,-44)` in9 subdivisions, settle40; measured yaw47654/pitch65464, nearly level and toward the closed door. |
| 2718 | W80/release/settle20 reaches stair landing `(342.1305,594.1543,-80.3)`. PNG02 explicitly shows **Locked**; actual `FrobTarget=DeusExMover47`, both leaves locked. |
| 2758 | Ordinary center left-button down8/release/settle32 uses the equipped ring. PNG03 shows **Unlocked**; both leaves' lock words change2→0, clearing their reflected `bLocked` mask2. |
| 2838 | Ordinary center right-click/settle80 opens both leaves, approaching their authored displacements. |
| 2868 | D10/release/settle20 centers JC at `(388.2038,587.4822,-80.3)`; leaves fully open at x296 and472. |
| 2938 | W50/release/settle20 crosses door plane y576 to `(332.6407,203.7865,-80.3)`. PNG04 shows the gray corridor; both leaves remain unlocked and open. |

The fourteen keyboard/button edges were actually consumed and dispatched,
including primary-use and right-click down/up. Camera events use the ordinary
native path with guest recentering; equal per-motion dispatch counts are not
claimed. The prior key-ring transmission ends and a message is waiting, but
no new objective text or Training completion was verified.

## Exact input and restore boundary

The [1424 FIRST](deus-ex-training-nanokey-and-next-door-20261207T1424.md) is
`scratch/runs/deus-ex-training-nanokey-and-next-door-20261207T1424/original/first-earned.wasnap`,
S2428, 26,083,509 bytes, SHA-256
`75f407e1aa20a270790c56a67962096dccf7cd5da95a16f7cd957f2f1bd1b82a`.
The [1492](deusex-nanokey-door-objective-20261207T1492.md) and
[1508](deusex-native-camera-and-keyring-input-contract-20261207T1508.md)
limits were read before this run. No closed endpoint was contacted.

Earning source remains Git `51dc50d8595dfd650d06b99d23c4c35ed4347f12`;
retained1356 module SHA-256 is
`e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151`,
retained twin
`6a4d274fffb71116b6ceb68cf081aea1937b788b5c034ea7a5ae3a1a766d8174`.
Full paths/sizes/hashes are in `retained-authentication.json` and rechecked
before/after. Deriving comparison twin bytes matched without recompilation or
reminting. Current HEAD/source equivalence is not claimed.

Actual `onRestored`, after **all** host serializers and before STEP, proves
every byte of512MiB including all omitted zero pages; all four instance
identities and all4×4415 mutable globals with zero run depth; and all19 host
parts' versions, complete canonical JSON, every complete blob and digests.
Exactly40 batches reach2468. The equal19-digests/corrupt-run-loop-JSON negative
control fails before STEP. This does not repair1424's missing original+40
endpoint or prove A/C/R endpoint equivalence.

Native Node24.22.1 executable identity, scoped Git loader, descriptor and
empty-env/execArgv Worker, initialized finite timing, cached observer install
idempotence, mouse, clock, bounded controller, supervisor/lifetime and source
checks passed before the game. All6155 source metadata/blob pins and actual
observed reads match historical Git. The112 installed media files match
before/after. The retired installer was not downloaded or opened: retained
full remote-SHA recovery proof lives at
`scratch/runs/coordinator-deusex-source-cache-recovery-20261207T1856/`.
The registered SoftDrv/fullscreen, cooperative640×480 fingerprint remains
200000-block batches,25ms ticks and repaint10.

## Unsaved progress and custody

No new snapshot was requested. At the final reserve decision free space was
about1.536GB. The inherited running native supervisor enforces a stricter
1.53GB floor than the owner's1.5GB floor, so it could not retain35MB above its
active floor during a save. `unsaved-gate.json` records both floors and whether
the owner's reserve alone fit, without conflating them. This conservative
custody configuration leaves the earned door progress **unsaved**; there is
no new-save, actual-save+40 or fresh earned-restore claim.

One original ran510/650 advances,8/8 choices,4/4 reviewed PNGs in about157s.
Finite900s admission honored live latest-Heroes priority, no preemption, and
weighted slot2. Original, controller, keeper, root, board watcher and independent
finite watchdog joined; exit0, EOF/gzip CRC/fsync and nonrunning owned-process
checks are retained. The slot was released. No further emulator admission ran.
All sampled free disk stayed above the owner's1.5GB floor; no foreign cleanup.
No Boat box was created: ID/state/expiry/create/delete/stop receipt are null.

Offline preparation mistakes in package framing, display assumptions, snapshot
tag, relocation/PTE interpretation, exported-call-wrapper decoding and one shell
terminator were corrected before admission and recorded in
`preparation-limitations.json`. They were not failed guest runs or automatic
review rejections. There was no guest retry or stale endpoint reuse.

Only this unique note is published. Exact Git, excluded foreign binary diff,
owned input/per-app/note recovery patches, selected PNGs and sealed artifacts
are retained with `result.json` last. No maintained code changed; native checks
passed and no new full build is claimed. Next Training objective/completion,
new earned save, browser/default Worker/audio/renderer qualification, performance
and distribution gates remain open.
