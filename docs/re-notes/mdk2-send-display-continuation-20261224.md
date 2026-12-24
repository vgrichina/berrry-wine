# MDK2 send/display snapshot continuation, 2026-12-24

Strict nested send/display and bounded six-step continuation pass on the
isolated candidate. Required pointer/capture, worklet audio restore/rollback
and live GPS continuation remain incomplete, so the implementation stays
**unsupported and uncommitted**. The closed run produced no feature commit,
MDK2 original run, old snapshot, WARP capture, performance entry, benchmark
box or deployment. This findings-only note records the remaining repair work.

Evidence is in `scratch/runs/P0-P2-mdk2-send-display-continuation-20261224/`.
`result.json` is written last; `RECOVERY.md`, `source-inventory.json`,
`scope-audit.json` and the patches describe the retained state. The earlier
`P1-mdk2-valid-restore-20261224/active-send-9-mismatch.json` and all failed
scopes remain unchanged. This work implements emulated Windows98 guest
SendMessage, display scheduling and input for compatibility, not real-user
capture or security research.

## Send/display change and passing evidence

The callback resolver saves a serializable display phase with the actual
frame token and wait epoch. Its live wake promise belongs to that frame's
endpoint wiring. Yield 13 no longer repeatedly invokes the generic resolver
or puts display work into the loader-work promise. The endpoint parks its
actual drive loop; parent process-send polling parks on the same display
leases. A parked frame is quiescent for snapshot settle.

Fresh restore reconstructs the live wake wiring and reattaches the already
entered main send. A public frozen credit advances that continuation by one
display beat; it does not dispatch another main step. Multiple display
owners share a real compositor beat without overwriting each other. A new
second wait needs a second beat. Physical callbacks check their subscription
identity so a stale callback cannot consume a replacement owner's beat.
Retirement cancels wiring without completing guest yields or inventing
results. The endpoint alone performs its checked vblank tick and clears the
matching yield. Optional process error contexts without a broker request
retain their original route (`processContext?.request`).

`test/test-thread-send-display-continuation.js` exercises actual local and
native Worker endpoints, frame/epoch and wrong-owner checks, duplicate
completion, multiple display waiters, second waits, stop/retirement,
quiescent settle, fresh SNAP adoption and live wake reconstruction. Host
controls exercise stale compositor/backstop callbacks and one public frozen
credit per beat. The original fixture exports and default route are intact;
its two genuine WaitForVerticalBlank calls were not removed or replaced.

`candidate-strict-controlled-send` passes with complete memory, all mutable
globals, all sixteen host parts, and main/child SNAP and send state compared.
Both `differences` and `memoryChanges` are empty. Both routes use equivalent
frozen public credits on the actual parked continuation. The nested callback
counters finish at `nested=1`, `mHandled=1`, `bWork=300000`; injected
post-host-restore rollback verifies all sixteen parts. No guest/RPC field was
masked or normalized.

`candidate-ordinary-six-step` also passes the unchanged bounded continuation:
main 199 → 204, child 1 → 7, each advancing within 1..6. The complete comparison
again has empty differences and memory changes. These are authored fixture
results, not original MDK2 performance measurements.

## Connected requirements still failing

The new `test/test-snapshot-browser-connected-web.js` uses the real index,
browser DOM events, guest window/message pump, asynchronous key state and
guest SetCapture/ReleaseCapture. It retains a failing pointer/capture gate.
In `candidate-connected-pointer-clock-diagnostic`, an actual DOM key reaches
the guest (`keyDown=1`, asynchronous key high bit set). The client press at
100,100 correctly targets the 320×240 window at 20,20 and is queued as
WM_LBUTTONDOWN (513). Its process owner matches and is not retired, but
`mouseDown=0` and capture remains zero.

The diagnostic confirms the hover barrier's clock boundary: `_inputNowMs` is
undefined, the saved pointer move is polled and pending at wall time
3368.600 ms, and the observation is at 3386.555 ms, below its 30 ms wall floor,
after four requested 10 ms frozen credits. The diagnostic field named
`clock.guest` actually calls `_audioSchedulerNow()` and is an audio-clock
observation, not a read of frozen guest milliseconds. A repair still needs
process-owned frozen input clock binding and reconstruction of the saved
hold phase while preserving ordinary live/default input scheduling. No
renderer-input source, hold bypass, forced capture or sleep-until-pass was
introduced.

`candidate-audio-restore-cause` reaches actual PCM consumption through an
AudioWorklet and starts actual MCI waveaudio before save. The sole input is
the retained local `Sounds/Female/Tricky Shot FM.Wav` in the SimGolf demo
installation: 67,888 bytes, SHA-256
`9718d93226371e521c752959cf86ea34f2f59e09acb2ca83408c3dd24d8ca5e3`.
No audio was generated or externally fetched.

Fresh restore fails its complete audio host digest. The router changes from
ready to idle, loses its shared control buffer, changes control offset
536866816 → 0 and shared-memory ownership true → false, and changes live
nodes 1 → 0. Voice 720897 is rebuilt with a BufferSource instead of its
original worklet. Ring position, next-time and MCI play-start/end/timer phase
also differ. Audio rollback then fails: the initially absent graph/context
is retained and the synth-pool/graph shape differs. Memory, globals and
main/child state are not reported as rollback differences in this case.
The full nested error and every changed field are retained in the extracted
error JSON. These are required integration failures, not permissible
snapshot refusals or fields to exclude.

Live GPS continuation is **not qualified**. A run-local probe reaches the
real WebGL render Worker and saves its live journal. Its initial caller
incorrectly assumed a synchronous return from an asynchronous endpoint;
a distinct corrected caller then exposed an unaligned producer allocation.
The aligned producer reaches save, but its original-route readback assertion
reads zeros. Static inspection shows that READBACK writes an arena-relative
destination while this probe checks an unrelated absolute address. That
caller still needs repair in a new namespace; it did not reach restored
continuation and establishes no GPS parity or emulator GPU regression.
All three failed scopes are retained. The test additions do not
yet provide a maintained live-GPS continuation gate; implementation and test
changes from that run remain uncommitted.

## Source, verification and custody

The strict and ordinary candidate runs use published-WAT module SHA-256
`99d5d191074b377976ec1ba769092697621a7c2cfb8ae51b4998af374495f804`,
published unrelated JavaScript at exact Git commits, and the held snapshot
feature plus the adopted continuation repair. The read-only in-memory source
pool records each served path, origin and hash. It excludes unrelated held
WAT/sampler/host-imports proposals, preserves published LF2 input changes,
and creates no checkout copy or temporary host source view. Compiler-read
equivalence against current HEAD is checked in the retained evidence.

The shared physical module
`71c7fbd0be7fca0ae1358d399aba9ccddf0da73e389d36ebf9e43d6ec98e1d64`
contains other held WIP and is not current-main/original-game authority.
Both normal physical locked FULL builds pass under Node24.22.1 with
NODE_OPTIONS unset; the second is after the optional request-context repair.
The later connected-test edits add diagnostic fields only; production source
has not changed after that FULL. Callback census, 648-holder snapshot coverage
and tier gates pass; the endpoint test is discovered as unit and the connected
browser test as e2e. The sixteen-test focused snapshot/send suite passes after
the optional-context repair; its earlier two failures remain failures.

Each runtime uses the maintained native supervisor with finite deadlines,
real resource-floor checks, actual process joins and both output EOFs with
gzip verification/fsync. All browser/runtime/build scopes were joined and
the finite heavy/source window handed back at 19:54:58 UTC, before 19:55.
The final audit records every tracked PID and browser profile removal. The
ROOT guardian is foreign and untouched; the task's own finite board watcher
is joined separately at closeout. No box was created: box ID, state, expiry
and stop receipt are all null.

The feature stays together as uncommitted WIP. Required pointer/capture,
worklet/MCI phase and audio rollback failures, plus incomplete live GPS
coverage, prevent landing or adding a supported MDK2 snapshot/WARP entry.
