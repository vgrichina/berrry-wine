# GTA2 traffic-aligned WELLARD escape — 2026-12-06

One strict normal S2982 restore cleared the immediately adjacent traffic in
selected frames and moved northeast against static road landmarks. Sustained
open-road driving was not established. An incoming supervisor SIGTERM ended
the scope at S3155 before checkpoint save or ordinary Quit; its sender is
UNKNOWN. No second original or stale endpoint contact followed.

This is Windows emulator compatibility testing through ordinary guest input.
No workers, guest writes, WARP, full dumps, boxes, module copies or media copies
were used. Evidence is in
`scratch/runs/gta2-traffic-aligned-open-road-escape-20261206T035927/`.

## Admission and cap qualification

Source: predecessor `traffic-aligned-recovery.json`, normal snapshot SHA-256
`cdffafdbde8b56d85fd900838e32e34961330bcdfa14f10081caff8e16348fb2`,
D9 module SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
All original arguments were preserved except `--max-batches=3001` became
`--max-batches=6000`. The canonical `NON_EXECUTION` rule in
`lib/snapshot/session.js` excludes max-batches. Fingerprints were checked equal:
app gta2_demo, batch-size 10000, branch-clock, dx-slot 7.

Before the original, an awaited harmless fixture saved normally under cap3001,
quit, restored strictly under cap6000, advanced six batches, saved DONE and quit.
The fixture restore verified the full 536870912-byte memory and saved globals;
its normal load also checked host part digests. This proves operational strict
restore compatibility with the changed cap; it does not claim that fixture
execution reached batch6000. The original crossed its former cap, ending S3155.
`fixture-gate.json` was required inside the original launcher.

The fixture syntax-compiled the actual driver and query sources and executed
the identical memory, key-list, nonce, numeric key37/38/39/40, read-only snapshot,
PNG, snapshot-save, step/status DONE and ordinary Quit forms. Paths and nonce
values are per-scope parameters. Original held states were queried after five
advances in each maneuver, and released states after the released observation.
The 55-second reply timer began only after slot admission and readiness.
Immutable requests each contained at most five TOTAL advances.

390 pre-transport source pins cover runtime, MIDI and compiler closure including
watx-facts.js and build-compile-wat.js; provenance checked153 compiler inputs.
99 input pins cover71 registered game files, standard mounts and the harmless
fixture; this is not full installer acceptance. Actual source loads were
136 fixture,137 restored fixture,147 original; every load matched a pin, and
postflight source/input hashes were unchanged. All Node children, including the
syntax preflight, used explicit Node24 with executable SHA and native zstd guard.
`child-guards.jsonl` records execution. Syntax checks ran inside guarded Node
using vm.Script, avoiding an unexecuted preload on a syntax-only Node child.

The original verified every memory page, including zero pages, all4411 saved
globals in both instances, and all19 normal host part digests. One weighted
emulator slot was held. There were120/20/122 matched raw replies across the
fixture, restored fixture and original; no unacknowledged wire request or resend.

## Fresh observations

All four named original PNGs were inspected. The occupied brown WELLARD is
tracked relative to static STOP lettering, median curb and gantry. Other cars
and pedestrians move independently and are excluded as displacement anchors.

- S2982: east-facing near the purple van, visible sparks/contact southeast.
- Forward+Left45, released8 → S3035: small northeast translation and heading
  change; sparks remain near adjacent traffic.
- Forward+Left60, released10 → S3105: a larger northeast displacement; a visible
  gap separates the WELLARD from the purple van and pickup, with no sparks
  visible. The STOP marking and gantry move left, median moves down as camera
  follows. This is actual car travel against world landmarks.
- Forward+Right45, released5 → S3155: further northeast world displacement;
  the gantry now overlaps the car and median is close ahead. Heading still
  looks northeast: the requested correction does not establish a successful
  eastward turn. No sparks are visible, but occlusion prevents a strong
  collision-free claim. This is not a sustained clear-road segment.

The driver admitted173 advances and three gameplay choices. The fourth planned
Forward+Right70/released8 operation was refused locally before its first keydown
because the scope had already closed. It contributed zero transport commands
or advances. No reverse was attempted in this scope; the predecessor's weak
reverse movement remains unresolved.

## Bounded closure and recovery

The supervisor received SIGTERM at **04:02:50.363 UTC**, about73 seconds into
the original. Native receipt identifies incoming-signal termination, no disk
trigger, and a deadline still in the future. Node callbacks lack siginfo, so
upstream sender attribution remains UNKNOWN. The controller records an owned
SIGTERM intent targeting the supervisor at the same04:02:50.363 timestamp,
consistent with its signal-handler forwarding path. This identifies a local
forwarding candidate, not the upstream sender that caused cleanup. Host/supervisor exited0 with both EOFs,
but there was no ordinary Quit acknowledgment. The driver correctly recorded
scope completion UNKNOWN and refused further work.

**No new checkpoint completed.** The unchanged S2982 snapshot remains the only
recovery point for this task; `retained-recovery.json` verifies its full chunk
hashes/trailer offline and retains the predecessor's exact recipe plus this
scope's cap6000 argv. `ordinary-args.json` is the complete actual original argv.
There was no speculative save/status or Quit request after closure.

All16 recorded owned child PIDs were absent at cleanup, the board watcher was
stopped, and the slot2 holder was absent. Minimum sampled /home free was
2499969024 bytes. Box ID/state/expiry/stop receipt are null. No maintained code
change or build was justified; only this note is published. Exact Git identity,
relevant binary diff, untracked source patch and owned note patch retain source
recovery without source-tree copies.

Predecessor qualification gaps remain historical facts: its original held
states were unqueried, released query was not verbatim fixture-qualified, and
syntax-only child lacked the SHA/zstd guard. This run's checks do not repair
those claims retroactively. Its earlier UNKNOWN signal sender remains UNKNOWN.
Evidence `result.json` is written last after publication and ownership release.
