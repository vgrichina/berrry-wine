# Caesar III metrics preflight and fresh city, 2026-12-22

The task-owned read-only metrics expression is corrected and passes an isolated
binding-contract preflight before any fresh game launch. The sole expression
change removes the unsupported optional `lastPublishedGuestMs` field. No
replacement time is invented; production `test/run.js` and its evaluator are
unchanged.

Evidence: `scratch/runs/P1-caesar3-metrics-preflight-city-20261222/`.
The [earlier failed scope](caesar3-headroom-city-20261222.md) remains closed
and unchanged: empty city at3300, `batchClock` ReferenceError, controller
shutdown. Its actual process0 was not normal guest Quit. No old endpoint is
contacted and no old snapshot, options, META or source fingerprint is rewritten.

The evaluator supplies exactly `instance,exports,renderer,memory,g2w,
tickState,ctx,va,mods`. The run-local `preflight.cjs` executes the exact old
and corrected expressions in an isolated non-strict direct-eval function with
those nine bindings. The old expression reproduces `ReferenceError:
batchClock is not defined`. Four bounded authored cases cover absent voices,
a nonzero unsigned8-bit ring, an out-of-range ring and the1MiB scan bound.
Expected field sets/counters and PCM summary match; memory hashes and frozen
bindings remain unchanged. The separate city expression also passes the
contract. These fixtures establish caller correctness, not game provenance,
city occupancy, sound, timing or original Quit. Corrected expression SHA-256:
`0cccabc6a2a2c2c7de870a53e11bca7df12e41e6168ed9104b4f7b330662b62a`.

The fresh ordinary scope passed the occupied/staffed city, original input,
passive audio and original Quit checks. Full fixed-work preview was not admitted:
its measured storage prerequisite failed. There is no accepted fixed-work entry.

## Fresh published source and ordinary city

After Elasto's explicit HEAVY RELEASE at09:07:57Z, strict pull pinned published
main `dd3bed127bcca8472f95999f23be2a3fb4c0e0ec`. The standard immutable
source reader authenticated7732 inventory entries,369 runtime files,114
original media files and locked pngjs. Canonical compilation produced2947300B
module SHA-256 `27d39c6d25f77b3528c3616e0b19acda1e727a022cc4bd70bceee1b2c068fb88`.
The concurrent Elasto commit changed only its note; execution remained pinned
to dd3bed. No held WAT, source overlays, private evaluator binding, old
snapshot, META, options or source fingerprint was adopted or rewritten.

The corrected metrics expression succeeded at actual3300, beyond the earlier
failed boundary, and again at13362. Guest PID2551254 started fresh from the
original demo. Whole800x600 scene review guided ordinary mouse/keyboard
actions, paid construction and natural immigration/recruitment. The first
well was accidentally undone and re-bought; early houses burned and the first
prefecture collapsed. Active-fire clearance attempts had no effect. Those
original consequences and intervening tutorials remain in the receipts.
The qualifying scene was rebuilt through ordinary paid actions.

At13200 and reviewed13360, five occupied houses at(20,30),(20,28),(20,31),
(20,27),(20,26) held7+7+7+7+5 residents, population33. A well at(20,29),
engineer at(22,27) with5 employees and prefecture at(22,28) with6 employees
were intact. All ten road cells(21,26..35) retained terrain64 and no building.
Treasury1850, Sep500BC, cityscreen1, pause0, speed90, scroll70 and physical
input released were observed. `staffed-city-reviewed.png` and structured
responses36..38 corroborate this scene. No forced state, speed, clock or
guest patch was introduced. The maintained name-entry compatibility profile
was retained. These are original Win98 guest-only emulator compatibility
observations; they do not capture real user input.

## Original audio and Quit

Supported passive mixedPCM recording at13360..13362 yielded8 chunks,
1545660 PCM bytes and peak0.2907129228115082. The1398038B MP4 independently
decoded with ffmpeg to14131200 signed16 PCM bytes,6178725 nonzero samples
and absolute peak9590. The native decoder receipt is exit0/null signal.
The clip's80.098 guest seconds,3 frames and1 presentation are not FPS or
real-time pacing evidence. Physical speaker output and audiovisual sync
remain unmeasured.

Escape opened the original Leave the Roman Empire confirmation. Yes and
all three original promotional pages were individually reviewed. The last
page received an acknowledged queued mousedown followed by unfreeze and
natural-exit wait, without a pending step after exit. No final mouseup ACK
is claimed. Original log `[Exit] code=0` occurred at13803. The guest closed
0/null signal, separately from controller and native supervisor0/null
signal; controller and joined reports pass, both pipes reached EOF with
gzip finish and fsync, no leaks or guard termination. All nine known scope
PIDs were absent and heavy/all three emulator locks free. The outer tool
session returned143 with unknown cause; that is retained separately from
the complete inner guest/controller/native/join terminal receipts. No
closed endpoint was contacted.

## Fixed-work blocker and retained requirements

At09:25:39Z, two-capsule preview admission measured8328355840B free against
8402653184B required:8000000000B live floor plus134217728B for two fresh
full512 capsules and268435456B remaining ordinary transients. The shortfall
was74297344B. Available RAM4117118976B exceeded3221225472B. This was an
admission refusal, not a native disk-guard trigger. No snapshot or fixed-work
window was created. No manual disk recovery, reserve waiver, deadline
extension, workload narrowing or endpoint retry followed. Ordinary Quit
completed within its previously admitted scope; final native disk guards
report no trigger/failure.

The maintained exact200 batches,100 genuine participating presentations,
full512MiB, all instances/globals,21 canonical host parts, crossings, preSTEP,
original plus independent recording, END, exact replay and entry requirements
remain unchanged, including300s observer/record limits. None is claimed
passed by this run. Snapshot boundaries would require actual metadata; none
exists here. Real-Windows residual-pacing oracle remains open, never Wine.
No CPU median, FPS or release-readiness claim follows. Heavy ownership was
released after terminal verification. No workers, deployment or benchmark
box were created; box ID/state/expiry/stop receipt are null.
