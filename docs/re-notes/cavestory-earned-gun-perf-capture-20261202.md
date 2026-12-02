# Cave Story earned-gun capture: interrupted, not qualified

T-797f7d86 did **not** produce a qualified perf-suite capsule. One fresh original
route earned the Polar Star on current source, but external SIGTERM interrupted
the restored WARP capture before its requested ending boundary. No capture was
selected or queued for CPU measurement. No emulator defect or maintained capture
bug was demonstrated, and this task did not retry the closed run.

Evidence: `scratch/runs/20261202-cavestory-earned-gun-perf-capture/`.
The withheld entry is
`scratch/perf-suite/cave_story/earned-gun-current/cave_story/capture-refusal.json`;
there is deliberately no measurement recipe. The earlier `first-polar-star`
preparation and historical modules supplied no success or denominators here.

## Fresh route and identities

This is Windows 98 emulator compatibility/performance work. Arrows, Down, Z and X
were ordinary controls delivered to the guest game inside our emulator, not real
input capture. There were no guest-memory edits or synthetic gameplay.
The route guidance was
[cavestory-slope-to-gunsmith-20261202.md](cavestory-slope-to-gunsmith-20261202.md)
(fcbf044a8); the full balanced schedule is retained as `input.txt`.

The sole finite build-lock request waited from 21:44:29 to 22:12:24 UTC. It pinned
source at Git `3428392a54035d058436fcd56e78f8d269f70f70`, retained tracked binary
`source.patch`, relevant untracked `new-runtime.patch`, per-file
`runtime-pins.json`, all 435 media identities and the compressed build facts.
The registered original executable SHA-256 was
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
Full `bash tools/build.sh` under the lock passed; the new strict helper verified
152 build inputs. The 74 focused perf/snapshot contract tests passed.
Prelaunch and failure-postflight checks found no drift among the pinned runtime
files or media. No other worker's files were changed.

Retained module SHA-256:

- Base: `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
- Snapshot/replay instrumentation twin:
  `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.

The maintained `prepareModuleBytes` transformation reproduces the twin exactly.
Recover source with the admission Git commit plus both retained patches; check
all source pins, build with the captured helper/config, require the base hash,
then apply that transformation and require the twin hash. The actual build facts
and their original digest are retained; this is not a historical module recipe.

The one uninterrupted original reached the gunsmith room at batch 5165, earned
the gun, and showed the gun HUD and projectile at 7093. I personally viewed
`room-entry.png`, `earned-shot.png`, `moving-shot.png` and `end.png`. Moving/firing
was visible at 7218; the later original image is at 7595, one batch beyond the
requested ending snapshot. HP was 1. This does not claim Japanese glyph
correctness or a subsequent gameplay/release gate.

## Snapshot and interrupted window

The bounded request `7094+20` saved at actual batch 7094. `S.wasnap` is a
compressed 2,260,436-byte container, SHA-256
`a58b8d9526ee00c436038c6f152a65474350c634e5db8586e6e8e69caebe7d80`.
The original also saved `E.wasnap` at 7594, SHA-256
`4590a44f89c2a958d00ee1b02351f7a872acc331966352a9aea522a7682f0bc6`.
The maintained format reader verified every chunk and trailer digest. These are
file-integrity checks; exact restored continuation/roundtrip equality was **not**
completed.

The original explicitly quit, acknowledged quit, ended stdin, and actually closed
with code 0, null signal and both EOFs. A separate restore loaded S and began the
maintained heavy WARP integration for `7094:7594`, with the same input schedule,
fixed module, batch clock, seed and CLI arguments. Exact commands and ACKs are
retained in the respective `*-command.json` and `*-commands/acks.jsonl` files;
`queue.cjs`, `scope.cjs`, `game.cjs` and `proof.cjs` retain the bounded reproducer.
Do not execute that reproducer against the closed process or retry it in this task.

At 22:15:04 UTC the outer queue supervisor received SIGTERM and propagated
termination. Its sender is **unknown**. This preceded both native deadlines; the
game disk guard had no trigger and sampled a minimum 8,667,660,288 bytes free,
above the current owner floor of 6 GB. The request reserved 1.5 GB for recording
plus build workspace above that floor before admission. This was weight 1 under
`/tmp/wine-emu-slot-1.lock`, CLI 900/native 960 seconds, using native-supervise.
No `/dev/shm` or benchmark box was used.

The recorder finalized one actual segment, `window.warp`, 22,202,656 bytes,
SHA-256 `164b9b493eca96b75562b9c9424d54d44cb9279e141a59bd42867b39a0babfa8`.
Independent bounded grammar decoding found a final terminator, but only batch
marks 7094–7231 (138 marks, 171 run calls), not the requested END at 7594. The
boundary audit rejects `7231 !== 7594`. Sidecar `from/to` are requested values,
not proof that capture reached them. Batch marks are not presented frames.

Only the original SNAP boundary exists in the producer logs: guest clock
141940 ms; main presentation counter 6472; cooperative instance counter 0.
There is no exact producer END clock/counter pair. Guest-time and presentation
**denominators remain null**; neither planned 10000 ms nor a frame count was
assigned to the partial WARP. Full strict replay/all-global verification,
original/restored pixel equality, source-bound recipe qualification, selection
and quiet-benchmark enqueueing were withheld. An inventory-only maintained
suite validation also failed (the temporary refusal file was then at suite root);
that layout diagnostic is not evidence of a maintained capture bug.

Native game and outer queue receipts report SIGTERM/143 and no leaks. Independent
read-only `/proc` inspection found every tracked PID nonrunning. The interrupted
restored child has no explicit-quit ACK or actual both-EOF close receipt; those
claims apply only to the uninterrupted original. No endpoint was contacted after
closure. No automatic-review rejection occurred.

The published change is this note only. No local CPU/FPS benchmark was taken.
Any eventual repeated V8 + SpiderMonkey measurement requires a qualified capsule
in a quiet multigame batch, not a box for this one game. Box ID, state, expiry,
create/delete times and stop receipt are all null.
