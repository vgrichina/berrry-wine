# Caesar III production display publication scheduling

The failed Caesar III production window used an unsuitable CLI composition
configuration: `--live-present --repaint-every=1000000`. The supported repair
is `--live-present --repaint-every=1 --dx-present-min-ms=0`. No emulator or
production-runner change is needed. A fresh host-only review on 2026-12-22
confirms the configuration distinction on current main. No original, replay,
entry or release acceptance is claimed.

This is Windows 98 emulator compatibility and capture engineering for the
already-public Caesar III and Heroes III demos. Evidence belongs to
`scratch/runs/P2-caesar3-publication-window-20261221/` for the historical task,
and `scratch/runs/P0-P2-caesar3-display-regression-land-20261222/` for the
fresh review and publication checks.

## Current host-only review, 2026-12-22

The strict initial pull reports main up to date at
`b0cef7eaca1618348136463cbb439f1cf0d80af4`. The fourteen held modified files
remain outside this change. Review of the actual CLI scheduling bodies,
host DirectDraw fallback copy receipts, renderer dirty scheduling and immutable
publication boundary, canonical renderer serializer and DirectDraw observer
found no production repair necessary. Existing APIs and defaults are preserved.

The updated authored fixture passes on actual Node 24.18.1 and supported
Node 20.20.2. The intentional `--red` invocation exits 1 on both engines at
the required-progress assertion for the suppressed schedule. The normal
`tools/run-core-tests.js --tier=unit` collector, filtered to this file, discovers
and passes exactly one test with no skips or known failures.

Default repaint cadence with unthrottled uploads, explicit repaint1, and
the supported options implicitly enabling live presentation each produce
200 complete DirectDraw publications. Sparse composition, with or without
the upload throttle, produces zero; disabled live presentation also produces
zero. Complete output hashes match independently authored RGBA pixels.
DirectDraw source HWND/slot and increasing copy generations are checked;
GDI-only output pixels are checked while contributing zero DirectDraw events.
Idle flushes produce no duplicate publications. The test reads production
source and authored data only, and removes its temporary snapshot files.
Its serializer endpoints do not instantiate WebAssembly or run a guest.

The exact normal `flock /tmp/wine-build.lock bash tools/build.sh` passes with
Node 24.18.1 on the child PATH; the actual compile executable was verified.
All normal gates pass without budget changes. Its wall-time warning (31.5 s
against the recorded 18.1 s budget) is retained; wall time is not a performance
measurement. The ordinary shared-checkout build includes the fourteen held
modifications, whose bytes were verified unchanged; it does not adopt them or
qualify a game module. The build's native receipt is exit0/signalnull/leakedfalse.
The 8 GB disk floor, 64 MiB output allowance, current memory limits and finite
supervision deadlines were retained, with the work watchdog live throughout.
The historical unrun build below remains historical evidence.

No game, browser, replay, capture, benchmark box or deployment is part of this
review. Fixture publications establish host scheduling coverage
only; gameplay, busy-city performance, frame rate and perf-entry acceptance
remain unproved. Logical game frames, physical FPS and CPU results remain null.

## Historical failed production window

The retained failed original reached the full 4300..4500 window and saved its
end snapshot. Offline authenticated service-clock readings differ by
8,010,839 ms, a positive safe integer. Canonical renderer publicationSequence
was 2 at both ends. The display report was not serialized before the observer
threw; its exact counters remain unknown. No reconstructed display report,
frame rate or amended acceptance is supplied for that failed endpoint.

`test/run.js` calls `presentDxIfDirty(DX_PRESENT_MIN_MS)` after a completed
batch when live presentation is enabled. That copies completed DirectDraw
sources into a window layer. The separate `renderer.flushRepaint()` call
runs only when `REPAINT_EVERY === 1 || batch % REPAINT_EVERY === 0`.
The measured loop executes batches 4300 through 4499, with its end boundary
at the top of 4500. None is a multiple of 1,000,000. Uploading a window layer
therefore does not publish the final display in this configuration.

`--repaint-every=1` enables the existing ordinary flush at every completed
batch; the renderer itself checks pending damage. It does not force a repaint
or generate a publication for an idle frame. `--dx-present-min-ms=0` uses the
supported upload mode without a host-time limiter; uploads still require a
guest completed-write/Present/Flip notification. This selects CLI composition
cadence, not a game-update rate or logical/physical FPS denominator.

Both scheduling options belong to the snapshot execution fingerprint. A new
matching snapshot is required; the earlier sparse-repaint snapshot must never
be relabeled, or loaded with fingerprint gates weakened.

The discoverable `test/test-perf-production-display-progress.js` extracts
and executes the production CLI scheduling bodies with the real renderer,
host, canonical snapshot serializer and DirectDraw observation adapter.
Authored source pixels exercise the complete upload/composition path. It
compares sparse and supported schedules over the same 200 batches, validates
the actual participating DirectDraw source receipts and canonical publication
chain, and excludes GDI-only publications and unchanged idle flushes. Its
`--red` mode asserts the required progress under the failing schedule, so it
must fail. No test reads retained run data.

At the 2026-12-21 closure, local main was 03e4ad3b4 while fetched origin was
c54390e0d. Foreign held 07d/07e changes then prevented normal synchronization;
that sync blocker no longer applies to the fresh 2026-12-22 review. The released
source helper candidate de7e5505 was separately identified and was not owned
or edited by the historical task. That task left the test and note uncommitted
pending owner reconciliation. No private emulator overlay, old-Git attribution,
index/ref mutation, stash/reset or protected-work adoption occurred here.

## Historical focused functional result, 2026-12-21

The authored host-only fixture passes on Node 24.18.1 and Node 20.20.2.
The exact old cadence produces zero publications; removing the upload throttle
alone still produces zero. The supported default and explicit repaint1 each
produce 200 complete DirectDraw publications over the 200-batch fixture.
Every event's full output-pixel hash equals an independently constructed
expected RGBA image and differs from the previous source image. GDI-only
compositions contribute zero DirectDraw events, and idle ordinary flushes add
no publications. Logical frames and physical FPS remain null. The maintained
collector discovers the new test in its unit tier.

The first bounded fixture driver finished the intended RED and GREEN24, then
failed on an incorrectly assumed Node20 NVM path (`ENOENT`). Its native receipt
is exit1/signalnull/leakedfalse. A separate bounded follow-up uses the actual
`/usr/bin/node`20 executable and passes GREEN20 plus discovery, native
exit0/signalnull/leakedfalse. Both scopes are host-only: no WebAssembly
instance, original game endpoint, emulator lock, browser or guest Worker.
The failing driver receipt remains part of the evidence.

## Retained queue failure

At 01:14:30Z the automatic queue parser incorrectly matched the negative
phrases “no phasehandoff yet” and “no fullreleaseclaim” in a Heroes III
progress message as a release. The ALL3 nonblocking lock guard rejected the
attempt immediately with exit75/signalnull/leakedfalse. The heavy driver,
build, guest VM and capture did not start. No held foreign lock was altered.
That native scope is closed and its erroneous handoff and receipt are
retained, not reclassified as a successful admission. Automatic admission
is disabled; a distinct finite scope requires the author to read an actual
positive whole-validation handoff on the board.

## Historical terminal task result, 2026-12-21

The owner preempted the queued task at 01:22:13Z for Morrowind FPS/profile
work and explicitly required no further heavy/build/original admission.
The ordinary full build was not run. No new matching snapshot, original,
independent recording, replay or game-level publication preflight started.
Natural original-game publication progress remains unproved; no fixture
result substitutes for this prerequisite.
No fresh original/replay entry is earned. See result.json for the exact
failed or unrun scope; no narrower acceptance replaces the requested gates.
The configuration repair and focused real-renderer regression remain
reviewable. Fixedwork evidence alone does not establish busy-city release
readiness. No public deployment or benchmark box was created.

Local HEAD at closure: `03e4ad3b43da8e9f7476da71b10b86ed13097193`; fetched origin: `c54390e0d0d15c5f6aa3d2646962dda95d567306`.
The historical task left its test and note uncommitted while protected source
reconciliation was unresolved. No protected work was adopted, removed, staged
or reset. The fresh task's current checks are recorded separately above.
