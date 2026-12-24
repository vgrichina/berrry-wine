# MDK2 audio/input/GPS snapshot continuation, 2026-12-24

**Unsupported and uncommitted.** Recorded intermediate candidates now pass the actual worklet/MCI and genuine WebGL/render-Worker GPS continuations. The final combined source is not qualified: hover/capture and final FULL ended on finite deadlines, and current-source strict/six-step reruns did not fit the authorized window. The worker made no implementation or report commit/push; the whole feature remains in the shared tree.

This work repairs the held browser snapshot implementation using actual Windows98 guest API, input, audio and graphics emulation. It does not capture real-user input. No original MDK2, Wine reference, new external/generated audio, performance run, benchmark box or deployment was used. Evidence is in `scratch/runs/P0-P2-mdk2-audio-input-continuation-20261224/`.

## Candidate and publication

The candidate serves published HEAD unrelated JavaScript, the exact adopted held feature paths, and canonical published-WAT module `99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`. Current source equivalence of all compiler inputs is retained. The physical build includes foreign WAT WIP and is only the requested physical FULL gate, never published-original authority. LF2 inputb402/caller8df and unrelated WIP were preserved. All required gates must pass together before this entire feature can be published.

## Repairs

The audio router now awaits actual context-local addModule completion and real processor acknowledgements. Snapshots retain the shared guest control buffer, map, slot ownership, progress, full processor/resampler phase and live-node ownership. Restore reconstructs real AudioWorkletNodes in a suspended context and reattaches the existing host gain chain; worklet voices do not acquire a BufferSource. Old processors acknowledge dropping shared-memory views before their ports and nodes are retired. Context running intent, relative MCI/notify phases, listener ownership, absent graph and idle/failed module readiness are reconstructed on restore and rollback. Closure-owned synth-pool shape is retained. Actual saved lazy-owner enumeration order is restored in place for the armed browser shared-audio owner, preserving closure identities and complete graph reference comparisons. A first broader change disturbed CLI getter/data ordering; focused tests caught it, the change was narrowed, and all three focused audio tests pass on the final source.

The armed snapshot owner binds renderer input time to the same continuous guest clock used by frozen credits. Normal unarmed input clocks retain their existing route. Four fixed 10 ms credits preserve the actual polled hover hold, and two additional credits cross the unchanged 30 ms floor. Real DOM held devices are established on the fresh page before guest execution/restore; actual key/button releases outside the canvas exercise guest ReleaseCapture. No hold bypass, forced capture or sleep-until-pass is used.

Display restore retains the actual logical/output canvas cache through the existing canvas codec. The alias case skips resizing a canvas onto itself, which otherwise clears its real pixels. The cache is restored without scheduling an extra compositor publication.

The live GPS caller now derives READBACK output from the actual arena position rather than treating dst as an absolute guest pointer. Real WebGL and the actual render Worker remain required. GPS journal/replay carries the saved logical ring consumer token while creating a fresh authenticated transport endpoint and preserving old-owner teardown/stale-drain guards. The guest consumer memory word is not normalized after restore.

## Audio evidence

The only PCM is the retained original local `test/binaries/candidates/simgolf-demo-installer/installed/Sounds/Female/Tricky Shot FM.Wav`: 67,888 bytes, SHA-256 `9718d93226371e521c752959cf86ea34f2f59e09acb2ca83408c3dd24d8ca5e3`. The strengthened `candidate-audio-order-return` passes actual live-before-state worklet/MCI injected post-host-restore rollback (all sixteen host parts), full continuation equality (all memory, mutable globals, sixteen host parts, main SNAP/send), and genuine positive PCM progress after resuming each route through its worklet. No digest fields, reference IDs, timing tolerances or state comparisons were removed.

## Retained failures and scope closure

All earlier failed scopes are retained, including the original display-cache alias failure, worklet release acknowledgement/idle graph/watch-listener failures, fixed-credit hover diagnosis, failed run-before-restore caller, and the stronger live-before-state object-order mismatch. The last of these has a fresh passing audio successor. A run-local batch launcher was terminated only after its current native FULL scope and both streams had actually joined; it owned no active runtime at termination. A missing-helper batch invocation remains a closed caller error. The fresh capture return scope hit its 95-second runtime deadline during restore; native cleanup caused its Target page/context closed error. It is UNKNOWN, not a new compatibility failure, and its endpoints were never reused. The hover boundary exposed a real browser-loop missing process-identity token through the retained last pointer event; that token now resolves to the fresh process incarnation, independently of the already-correct renderer token.

The expanded focused suite's GPS dump test fails before guest execution because the archived box lacks `binaries/dx-sdk/bin/boids.exe`. Its DumpWriter unit portion passed; its original application continuation is unavailable. This is recorded as missing input, never a compatibility regression or a passing application result. The ordinary focused audio/send suite passed, as did context-module lifetime 12/12 and connect/failure retirement 17/17 controls.

Final gate results and closure facts are filled from their native receipts below. `scope-audit.json` verifies actual tracked PID absence, noLeaks, source pins, both gzip EOF/finish/fsync streams and resource floors. `RECOVERY.md`, `source-inventory.json`, exact binary Git diffs and owned new-file patches retain the uncommitted candidate. `result.json` is written last. No box was created; box ID/state/expiry/stop receipt are all null. ROOT's guardian is foreign and was not touched.

## Final gate ledger

| Gate | Recorded result |
| --- | --- |
| Retained local PCM/MCI/worklet, live-before-state rollback, complete state, resumed PCM | PASS: `candidate-audio-order-return`; recorded source predates the final narrowed audio-order/default repair and input-owner token |
| Genuine WebGL/render Worker, arena readback, save/restore/rollback and complete state | PASS: `candidate-gps-live-return`; recorded source predates the final two source edits |
| Real DOM key/button held capture, outside-canvas physical release, complete state | PASS on `candidate-input-physical-held-6`; later `candidate-input-capture-return` is UNKNOWN at its 95 s runtime deadline |
| Frozen polled hover boundary | Original save and original route reach fresh page on final source; `candidate-hover-process-owner-final` is UNKNOWN while awaiting fresh adoption at its 110 s deadline. Neither rollback, admission nor restored continuation is proved by that scope |
| Browser snapshots disabled/default route | PASS: `candidate-default-aux` |
| Actual retained-WAV PlaySound decode cancellation, VFS/window/taskbar/pixel custody and rollback | PASS: `candidate-custody-aux` |
| Final focused audio/graph/timer regressions | PASS, all three: `focused-postorder-default-final` |
| Other focused send/audio/GPS controls | Earlier `focused-audio-snapshot-send` PASS; expanded return has one unavailable auxiliary original Boids input, other controls PASS |
| Normal physical locked FULL | Two earlier PASS (53.2 s, 40.0 s). Final source `NORMAL-PHYSICAL-FULL-final` is UNKNOWN at its 85 s deadline after compilation/check output; it is not a passing final build |
| Strict nested send + ordinary six-step continuation on final source | NOT RUN in this task's final source window. Prior task's canonical candidate PASS remains historical evidence only |

The armed browser process-token fix now serializes the last pointer event's actual process identity and revives it to the fresh incarnation; it does not serialize WineAssembly or drop the last event. The final focused default tests pass after restricting enumeration repair to `ctx.snapshotBrowserClock && path === '$.shared'`. Complete browser audio/GPS must be rechecked together with the final pointer fix before qualification; prior passing cases are not silently promoted to the final revision.

## Remaining concrete work

Run a fresh final-source frozen hover and held-capture route to completion, preserving all comparisons. Inspect actual fresh adoption progress if it still fails; the deadline alone does not establish a semantic defect. Run the final normal locked FULL, strict nested-send and ordinary six-step gates, plus refreshed actual worklet/MCI and live GPS/default/custody gates after any further source edit. Keep the existing actual phases, physical releases, live graph, processor/view retirement, real output and complete comparisons. Publish the entire adopted feature only when every required task gate passes; the unavailable auxiliary Boids original is disclosed separately and is not itself a required task gate per ROOT clarification at 20:45:12.

Actual handoff was recorded at 20:48:37–20:49 UTC in `final-runtime-handoff.json`: 28 native scopes, all noLeaks, all tracked PIDs absent, both streams verified, and exact heavy/build/three emulator leases free. The earlier handoff sentence overstating final-hover admission/rollback was immediately corrected on the board: only arrival at the awaited fresh-adoption call is established. Source is frozen after handoff. No stale endpoint was contacted. Final stop/manifest facts are in `result.json`.
