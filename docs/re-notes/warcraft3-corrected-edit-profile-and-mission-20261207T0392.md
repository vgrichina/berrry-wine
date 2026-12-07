# Warcraft III corrected EDIT qualification and controller failure, 7 December 2026

The corrected native EDIT fixture is qualified: one existing `keytext:65:97`
request followed by `keyup:65` produced one WM_CHAR callback entry, one
completed callback after CallWindowProcA, last character 97, and
GetWindowTextA contents `a`. I personally reviewed the PNG showing `a`.
The first Warcraft III mission remains unmet. The sole original launched,
answered its initial query at batch zero, and quit normally after an authored
controller ReferenceError, before any advances or input. This is not evidence
of an emulator defect.

Evidence: `scratch/runs/warcraft3-corrected-edit-profile-and-mission-20261207T0392/`.
Original-game inspection and ordinary guest input are Windows 98 emulator
compatibility/performance engineering only. One worker ran; no agents or
workers were spawned. Foreign WIP, historical failures and automatic-review
rejected actions **and parts** were preserved. LF20320 producers, AoE0380,
Arcanum0360, gzip0368 and protected UT input work stayed read-only.

The 0364 note/result and offline-correction-v2 preparer were read first, along
with applicable game, message/input, CLI, snapshot, performance and evidence
docs. The old pump-only assertion was not repeated. The exact assembled
subclass bytecode was exercised offline with synchronous callback delivery
through the production CLI parser/injector and a small test CPU. The first
offline check had the wrong PE raw offset and failed before interpreting the
observer; it remains unchanged. NEW offline-correction-v2 uses the actual
section offset and passes character/noncharacter forwarding checks.

One finite 900-second queue admitted slot 1, weight one. Native fixture-01
then reported zero character callbacks and empty text after six advances.
Its ordered input trace had mouse messages ahead of the keys. It closed
normally; its evidence is unchanged. NEW fixture-correction-v2 changes only
the synthetic guest's ordinary Sleep(1) to Sleep(50), leaving the observer
and input requests intact. Its offline checks pass. Within the same admission,
native fixture-02 then passes the exact character proof, balanced key/mouse
requests, compact actual query/input/PNG/quiet-save/normal-quit replies,
physical-up state, and a quiet save at batch 10 with no refusal. The added
guest time clearing the input ordering hold is consistent with the trace;
this comparison does not isolate a production bug. The installed subclass
uses the guest queue path; the offline synchronous test separately checks
the observer's forwarding order. No pump-only assumption is used.

After the reviewed fixture gate, the sole original used retained module
`ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`.
All 153 compiler inputs and twelve media hashes verify before launch and
after closure. `original/command.json` retains absolute Node 24.18.1,
registered media, software GL/GPS, cooperative threads, seed 12189,
one-million-block batches and frozen stdin/snapshot control. The original
initial query passes its actual shape validation. Assignment then fails
because wrapping fixture retries moved `let s` inside the fixture block.
The catch closes the original normally. A local inbox request for 580
advances was written before discovering this closure; it was never consumed
and produced no CLI request. It is retained, never replayed.

NEW offline-controller-v3 reproduces the ReferenceError by exercising the
actual full inner orchestration with mock responses and forbidden subprocess
creation. Its corrected future template declares `s` in the outer scope and
passes the same original-query path. This is offline-only, not an authorized
second original or native qualification of the corrected orchestration.
The frozen executed driver and failed scopes remain unchanged.

Both fixtures and original exit zero with both EOFs, gzip finish and fsync.
The native supervisor, detached driver and outer launcher are awaited; their
exit one records the controller failure, with no leak or watchdog termination.
All seven recorded owned PIDs are absent and slot descriptors are released.
The board watcher is also awaited. Minimum monitored home free space is
11,255,779,328 bytes. Original advances/choices/PNGs are all zero; no game
snapshot, WARP, profile, benchmark box, Wine, Python or deployment occurred.
CPU/FPS and box ID/state/expiry/create/delete/stop receipt are null.

Recovery starts from identity.json's Git commit plus source-diff.patch.gz,
loaded-source patches, retained exact module/compiler facts, unique fixture
inputs and owned script patches. Restore the twelve media from their pinned
paths/provenance; no source tree or media bundle was copied. Postflight finds
zero source-pin, observed loaded-source or observed input drift. The read
journal covers synchronous readFileSync calls only. The first offline recovery
writer exceeded the default subprocess output buffer while listing Git files;
its failure is preserved, and NEW offline-recovery-v2 uses a scoped query and
explicit buffer bound. postflight.cjs is read-only
unless passed --write, and never contacts endpoints. recovery.json describes
the future NEW-directory recipe: use the Sleep(50) preparer and corrected
controller, requalify on a native fixture, then follow 580 Single Player to
902 profile panel with printable text, Create/select and visually reviewed
campaign controls. The first useful mission boundary still requires an
immediate quiet save with at most 40 slide advances. The per-app entry records
this native fixture success and original harness failure with null metrics.
No maintained source changed, so no production build or regression-test claim
is made. Only this note is published; result.json is written last.
