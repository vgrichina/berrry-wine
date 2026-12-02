# Cave Story weapon route after headroom, 2026-12-02

**The water pillar was crossed alive; the first weapon remains unproved.**
One original-game process reached the rising passage facing the large doorway
at batch 4811, then quit cleanly within its native deadline. Gunsmith-room
entry, chest interaction, Polar Star acquisition and an ordinary shot consequence
were not observed. This is route progress, without an established emulator
defect or a source fix. The requested weapon milestone remains open.

Task T-c2; evidence: `scratch/runs/20261202-cavestory-weapon-after-headroom/`.
This is Windows 98 emulator compatibility engineering using original Cave Story
and ordinary emulated keyboard controls. No guest memory/save edits, imported
save, speculative patch or reference Wine run was used. Automatic EXE
compatibility patches were disabled with `WA_SKIP_EXE_COMPAT_PATCHES=1`.

## Preparation, recovery dependency and admission

Read `CLAUDE.md`, workflow, CLI, build and snapshot documentation, and the
original Cave Story preparation, current-execution, active-window, clean-record,
first-weapon, gunsmith-route, first-Polar-Star, gunsmith-current and
original-weapon-route notes. Personally reviewed the earlier dry-shore,
pillar-top and shore-edge images at their existing paths. Decoded the installed
Shift-JIS manual with JavaScript: arrows move, Down examines, Z jumps, X fires,
and X/Z advance dialogue. The proposed entry/chest sequence uses Down beside
the observed door/chest, releases it, and advances visible dialogue with balanced
Z pulses. It remains preparation where this run did not reach those objects.

The dependency wait was bounded to 19:22:07 UTC, 30 minutes after ownership.
Both disk workers initially withheld readiness despite recovering space. The
19:00:17 coordinator `RECOVERY_READY_SEQUENTIAL` correction explicitly admitted
measured individual build/game scopes. It did not admit the benchmark cohort.
This task accepted that correction and still waited for actual DiabloII and
Caesar actor releases. Their scope releases were 19:04:28 and 19:08:06.
The locked admission began at 19:08:11, before Elasto's scope.

Preparation waiters were deliberately terminated and reloaded before any
build/game admission: parser corrections rejected coordinator task-file RELEASE
and PREPARED prose mentioning releases; another reload increased the evidence
reservation, and the last accepted the explicit coordinator readiness correction.
The final parser requires the exact predecessor actor and third-token terminal
status. These were preparation corrections, not runtime retries; the original
deadline was never extended.

Admission observed **1,515,311,104 bytes** free against **1,509,326,880 required**:
the 1,500,000,000-byte floor, 8,826,880-byte measured replacement workspace and
500,000-byte retained-evidence allowance. Workspace covers both modules,
compiler facts and measured build metadata, rounded to allocation blocks plus
directory blocks. There was no immediate resource refusal or foreign cleanup.

## Fresh build and original inputs

The complete `bash tools/build.sh` passed under `wine-build.lock`; the outer
flock retained that lock through provenance verification and the game. Maintained
`tools/watx-facts.js` verified all 152 compiler inputs, compiler identity and
the exact current module before launch and after closure. Module:
2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The allowed DirectX input stayed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The retired GetCaps source was never recreated or executed.

The existing clean named snapshot was not eligible: maintained historical
provenance refused changed `src/09a6-handlers-crt.wat`, and 229 runtime pins
showed drift in `lib/snapshot/format.js`, `lib/snapshot/host-parts.js` and
`test/run.js`. The current normal module also differs from that capsule's
required twin. No historical module or snapshot was executed or copied.
The run therefore used an original boot.

All 435 original installed-file size/SHA-256 pins matched before and after.
Original `Doukutsu.exe` SHA-256:
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
All 1,861 tracked runtime/source pins remained unchanged across the scope.
This is pre/post provenance, not a fail-closed actual-read instrumentation claim.
Admission Git was `21fbb94ac88fdb6ca0141cb4fe0a53acd7832dad`.
Recovery uses that commit, `relevant.diff.gz`, `runtime-new.patch.gz`,
`runtime-pins.json.gz`, the retained launch/input transcripts and original
media at the pinned existing paths. The binary Git diff and new-source patches
archive source changes; there is no source-tree snapshot, media copy, module
copy or copied compiler-facts document. `provenance.json` retains verification
identities and input hashes. Rebuild and require the recorded module SHA before
reproducing; mutable `build/` files are not an immutable evidence archive.

## Original route and personally viewed captures

`command.json` records cooperative execution, 800×600 viewport, 100,000-block
budget, explicit batch clock at 20 ms, entropy seed 42, frozen stdin control,
225-second CLI guard and 20,000-batch ceiling. `opening-input.txt` contains
balanced opening Z pulses; `commands.jsonl` and `acks.jsonl` retain every
ordinary interactive request and matching acknowledgment. The maintained
control-session framing/closure test passed separately.

The documented opening route reached First Cave and crossed both floor spikes.
The player reached shore at 3763 with health 2. Right 18 followed by Right+Z 58
still failed to cross the pillar; bat damage left health 1. Returning to dry
shore reached 4140. Right 10 then Right+Z 68 also fell short. These are failed
ordinary approaches within the same live game, not closed-process retries.

The successful crossing used a longer land approach. At 4233, hold Left 150;
release Left, hold Right 25 to 4408; continue Right 26 to 4434; press Z while
holding Right for 65; release Z, continue Right 15; release Right and step 1.
At **4515** the character is visibly to the right of the water pillar, alive
with health 1. This earned route includes the preceding approaches and their
effects; skipping them has not been qualified as an equivalent shorter route.

Right 100, release/step 5 reached 4620 against the next low water step.
Right+Z 90, release Z/continue Right 100, release Right/step 1 reached **4811**:
the player stands on the rising passage facing the elevated doorway area.
No Down interaction was sent there before shutdown. A further ordinary jump
toward that platform and a visually aligned Down interaction remain future
route work, not an observed entry or an established gunsmith-room identity.
X was released during cleanup but was never pressed to claim a shot.

Three selected original-resolution crops remain, all personally viewed before
and after cropping:

| Capture | Batch | Observation |
| --- | ---: | --- |
| `dry-edge.png` | 4140 | Player back on dry shore, facing the pillar. |
| `final-gap.png` | 4515 | Player beyond the pillar alive; bat nearby. |
| `exit-approach.png` | 4811 | Rising passage and elevated doorway visible; no entry. |

The three crops total 26,989 bytes, with exact pixel readback checks. Twelve
named navigation PNGs were generated and personally viewed during the run;
the other nine were removed after recording their identities in
`capture-ledger.json`. Transient evidence reached about 1.21 MB, exceeding the
500,000-byte retained-evidence allowance while navigating; this was not a
500,000-byte peak-storage bound. Final retained evidence stays below that
allowance. `guest.log.gz` has full decompression/byte/hash verification.

## Closure and publication

There was one game process, slot 1, weight 1. Its native scope lasted
229.562 seconds within the 240-second deadline; this is a lifecycle bound,
not a performance measurement. Native and CLI exit codes are 0, signals null,
no termination request, no leaks. The 172 requests have 172 matching ACKs.
Cleanup released all six movement/action keys, advanced one batch, verified
`physicalUp: true`, received explicit `quitting: true`, ended stdin and observed
both stdout/stderr EOF and child close. The build/game locks were released.
All 62 distinct tracked build/game/scope/preparation-wait PIDs were independently
found absent or dead. No retired endpoint was contacted afterward.

Integrated disk monitors never triggered: sampled minimum 1,512,411,136 bytes
during build and 1,516,720,128 during game. These are sampled minima, not a
continuous-space guarantee. The final source, module and original-media audits
passed. The genuine canonical perf recipe passed maintained loading before
execution and remains byte-identical afterward, SHA-256
`0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d`.
There is no new recording, denominator, timing, promotion or inherited weapon
qualification.

Only this note is committed, with explicit own-path commit and immediate strict
pull/push. Artifact readbacks, own-run containment and process closure precede
`result.json`, written last after publication. The publication board watcher is
closed before finalization. No emulator source edit, download, browser, WARP,
new snapshot, Boat box, worker, deployment or automatic-review rejection occurred.
Box ID/state/expiry/create/delete/stop receipt are all null. Ownership is released
and this single-task worker stops; weapon acquisition and shot consequence stay
open.

The repository-wide evidence checker reports 97 pre-existing foreign containment
errors, 61 foreign missing references and 251 invalid historical records. Those
are retained in its compressed log; they are not this run's acceptance result.
Own-run schema, reference containment and artifact readbacks are checked separately.
