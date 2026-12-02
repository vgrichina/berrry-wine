# MDK2 finite startup control, 2026-12-02

Task: `MDK2-STARTUP-CONTROL-20261202`. Evidence:
`scratch/runs/20261202-mdk2-startup-control/`.

Finite control, reviewed New Game/Medium, responsive tutorial movement,
reversible sniper mode and exact snapshot A/C/R pass. The strict WARP is
blocked at a nested shader-input capture boundary; its reproducer and next
narrow source change are recorded below. Nothing is queued for benchmarking.

This is Windows 98 emulator compatibility engineering for the original MDK2
demo. Ordinary guest keyboard and DirectInput events are used to navigate the
game; the maintained menu-state helper only reads guest state. No guest binary
or memory patches, downloads, Wine reference runs, or benchmark boxes are used.

Both predecessor scopes documented in
[the prior execution note](mdk2-current-execution-20261202.md) remain closed.
Their timeouts/transport interruption do not demonstrate guest crashes. Neither
endpoint is contacted by this task.

## Finite controller lifetime

The run-owned `finite-launcher.cjs` runs behind the required one-slot
`emu-slots.cjs` admission helper. It independently supervises `session.cjs`
with a 1550-second deadline and 1570-second cleanup deadline after admission.
That session starts a separately supervised original guest (1510/1518 seconds,
CLI wall guard 1500 seconds). A bounded 90-second passive log readiness wait
precedes any request.

Commands are placed in an append-only sequence of disk inbox files. Each HTTP
request runs in its own child under `native-supervise.cjs` with a 48-second
deadline, 56-second cleanup bound, and an absolute 45-second HTTP deadline.
The session records the child's actual exit, close, stdout EOF and stderr EOF,
alongside the native supervisor's PID identities and cleanup receipt. A failed
request permanently closes the scope; the guest supervisor receives SIGTERM
and performs token-pinned exact PID cleanup. No subsequent request is sent.
Detached admission and supervision remove dependence on an interactive tool
exec session's lifetime.

Before the original, actual subprocess fixtures established normal exit and
both EOFs, deadline escalation of a TERM-resistant child to SIGKILL, absent
recorded PIDs, and no leaks. Actual HTTP fixtures established single/array ACK,
explicit refusal and dropped-connection outcomes, each with actual child exit
and both EOFs. All nine maintained menu-helper tests passed. All 27 original
manifest media hashes match the predecessor's recorded local closure.

## First original: normal closure and reviewed menus

The original started at 08:36:12 UTC on source commit
`270c0c735cab2e762da7e15a1b290c5f76c943c8`, plus the recorded working diff.
Its canonical module is SHA-256
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`;
the actual snapshot twin is retained separately. The original CLI parameters
are in `command.json`, and the admission-time source hashes and both tracked
and untracked dependency patches are in the run.

Personally reviewed captures: Interplay at 384/448, BioWare at 608, original
legal title at 825, opening animation after balanced Escape at 860, readable
highlighted New Game at 868, and Medium-highlighted Select Difficulty at 878.
The maintained `assertReady` passed for both actual menu states before their
balanced Enter presses. At 888 the difficulty dialog had closed. Snapshots
saved at 513, 617 and 889 with no refusal. The ordinary harness guest tick
setting progressed from 5 to 20 to 200 ms, returning to 20 for menu selection.
These are correctness settings, not timing measurements.

Before its unchanged deadline, the first original received ordinary CLI Quit
and exited 0 at 09:00:22 UTC. Its guest supervisor recorded actual exit 0,
both EOFs and no leaks; the outer session guard also exited 0 with no leaks.
The first endpoint is closed and is not reused. This demonstrates finite
controller-child lifetime and progress beyond both previous interruption
points. Subsequent original-game continuations below establish tutorial
movement and a reversible mode change.

## Checkpoint continuation prerequisites

`resume-medium/` stopped before control readiness with the maintained region
layout mismatch guard: the shared generated JavaScript map changed during the
original. It exited 2 with both EOFs and no leaks; no request was sent. The
matching map was recovered using `git show 270c0c735:lib/region-map.generated.js`:
SHA-256 `8d7bad3bace0fc630e271bb98a2a10840a85d2692d715ac018ba102f10088161`,
exactly matching the original launch record, fingerprint `43a670375606843d`.
The continuation uses the supported `WINE_REGION_MAP` pairing without editing
the shared generated map.

`resume-paired/` then stopped before control readiness on a real snapshot
configuration defect: the saved fingerprint included `--control=18402`, so
the fresh endpoint `--control=18406` was rejected. No request was sent and the
scope closed with native cleanup receipts. Neither prerequisite failure is a
guest crash or evidence of a game regression.

Published fix `1386edaac` makes only supported host control transport flags
independent of guest execution identity, including legacy saved fingerprint
arrays. Custom object fingerprints remain exact. Actual authored snapshot
tests restore memory and host state across ports, stdin and no controller;
app, batch, guest tick, unknown execution option, module and custom-object
changes still refuse. The pre-fix published source fails both new controls.
Focused tests and the mandatory locked full build pass; strict pull/push pass.
The original module and snapshot bytes are unchanged.

`resume-control-fixed/` is the separately supervised continuation from S889,
using the verified module/map pair and a new endpoint. Execution and gameplay
results follow here when complete.

The fixed-port continuation successfully restored the unchanged original S889
on published `1386edaac`, proving the fix against the affected original.
Reviewed batches 1097, 1353, 1865 and 2889 show the Hectic **LOADING** cover,
not the intro comic or gameplay. At 2889, the maintained original resource
fields report 9,217,807 completed bytes, completion 1 and pending 0; the load
flag remains 1. S2890 saved with no refusal.

One run-owned command used `count:4` rather than the supported `n:4`; it
therefore acknowledged exactly one batch per request (128 total). The image
named `016-review1865.png` is actually batch 1481, as its response states.
The subsequent correctly spelled requests reached the separately reviewed
actual batch 1865. All route counts use actual ACKs, not planned filenames.

At 3402 the loading cover cleared to reviewed black; resource completed bytes
increased to 11,307,278. The next 16-batch requests completed 3418 and 3434.
The following request hit its absolute 45-second bound: request child actual
exit 3, both EOFs, native receipt no leaks. The session immediately closed
the scope and signalled its exact guest supervisor. Guest PID 740285 exited 0
after that SIGTERM, both EOFs; native guest and outer receipts report no leaks.
Queued later captures/save/quit were not executed. This is a closed UNKNOWN
transport-duration outcome, not a demonstrated guest crash. Endpoint 18408
is never contacted again.

`resume-loading/` is a fresh ordinary continuation from retained S2890, using
a new endpoint and fixed 2400-second CLI guard with independent 2410/2418-second
guest and 2450/2470-second session guards. Restore succeeded; four-batch
requests approach the expensive transition, followed by single-batch requests.

The fresh continuation crossed the earlier duration boundary using single
batches and reached the original MDK2 intro comic at 3435: personally reviewed
cover, load flag 0 and no pending scheme. A one-batch Escape pulse left the
comic unchanged at 3446. After reviewing that image, an eight-batch balanced
Escape hold led to the next load; at 3536 the personally reviewed title reads
“The Jim Dandy, Earth Orbit, 8:59AM.” The new resource pass increased from
185,632 to 1,682,836 completed bytes by 3792. At 4304 the maintained
`set-batch-size:500000` harness input increased the work allowance, with
single-batch control requests retained. `BATCH_SIZE` is a saved CLI-loop part;
no guest binary/memory patch is involved.

The original finished the Minecrawler load and reached the tutorial at 5382:
personally inspected Kurt, health 100 and the coil-suit instruction dialog.
The resource pass completed 4,694,396 bytes, idle active/pending 0 and load
flag 0. S5383 saved without refusal. Ordinary quit closed `resume-loading/`
with native guest exit 0, both EOFs and no leaks at 10:09:51 UTC, before the
unchanged deadline. Endpoint 18410 is closed permanently.

`resume-tutorial/` restored S5383 on a fresh endpoint under a fixed 900-second
CLI/910-second native/950-second outer guard. Its fresh baseline was viewed
before input. Balanced Up-arrow plus DirectInput, held for eight single
batches then released with two post-release batches, moved Kurt forward at
5393: platform/floor geometry shifted and health remained 100. Both actual
before/after images were personally inspected.

Space sequences at 5403, 5407, 5415 and 5441 were inspected and still show
third-person Kurt. They are not counted as sniper mode. Input-free progress
at 5431 advanced the tutorial from directional movement to mouse-look
instructions, so there is no evidence of a frozen tutorial. S5442 was saved,
and ordinary quit closed the tutorial scope at 10:20:28 UTC: native exit 0,
both EOFs, no leaks. Endpoint 18412 is permanently closed.

A separately bounded continuation, `resume-mode/`, restores S5442 on a new
endpoint with a 2400-second CLI guard, independent 2410/2418-second guest
supervision and 2450/2470-second outer supervision. A supported host budget
change to 1,000,000 blocks precedes the next ordinary tutorial interval.

At 5474 the tutorial requested the center arrow. Balanced Up held 32 single
batches at the 1M budget then released with two post-release batches moved
Kurt across the room at 5508; dialogue cleared. The supported host budget
returned to 500,000, and S5509 saved. That third-person baseline was
personally inspected before Space. Balanced Space held eight single batches
plus two after release produced actual first-person reticle and **Sniper
Bullet** HUD at 5519. After inspecting it, the same balanced Space sequence
restored third-person Kurt at 5529, health 100. These three actual images
prove the reversible mode change; earlier unsuccessful Space attempts remain
retained and are not relabeled.

Balanced Down held 24 single batches and released moved Kurt backward into
the room at 5555; the previously close exit structure receded. Both images
were inspected against the 5529 baseline. S5556 saved with no refusal, and
its actual third-person gameplay image was inspected. Ordinary quit retired
the mode scope at 10:34:06 UTC, native exit 0, both EOFs, no leaks; endpoint
18414 is permanently closed.

The same worker now uses one finite admitted launcher for snapshot A/C/R and
WARP correctness. A resumes the original S5556 and writes the canonical S at
the same loop top, then runs 50 batches with balanced Down at 5557..5565.
C restores that exact S and repeats the same input. R restores S and saves
immediately; all non-META chunk hashes/order/sizes must match exactly. Each
CLI child has its own 600-second CLI and 630/638-second native guards. The
outer pipeline is bounded independently. No host perf timing is used.

Snapshot A/C/R passes at 5556..5606: exact memory, all 3,453,127 guest
crossings/digest, all 19 host parts, identical PNG SHA-256
`40808834760fd765263ac0bd7403fc89adb80d769c64cc02a13efe527d58184d`,
and all 22 non-META chunk hashes/order/sizes. A and C images were personally
inspected and show the original tutorial, backward displacement and health100.

The initial full-reader-scan WARP calibration was author-stopped before a
complete END. The exact outer launcher identity was checked before SIGTERM;
the native calibration guard then escalated its guest to SIGKILL and reports
no leaks. All tracked PIDs are absent. Because the outer parent was stopped,
its calibration-child exit/EOF observation file was not written: these EOFs
remain UNKNOWN rather than reconstructed. The actual native termination
receipts and partial WARP are retained/excluded under
`gameplay-capsule/closed-full-reader-policy/`. This is a closed recording
harness attempt, not a guest crash or regression. The earlier finite HTTP
controller actual exit/EOF proofs and successful original scopes are unaffected.

A fresh one-slot finite recording scope reuses the already verified S,
original module and exact input. Supported light scanning now additionally
excludes reviewed read-only window/menu/control queries and GL-state getters;
all mutating exports and known writer imports retain synchronization. The
source getters and the maintained recorder policy were inspected. Both the
two-batch calibration and final full window require strict full-memory hash,
argument/result and call-count checks; no replay checks are relaxed.

The reader-light recording attempt was also author-closed before END. This
time only the exact inner native supervisor was signalled, keeping its
parent alive to record actual child exit 137, stdout EOF and stderr EOF.
Native calibration and outer receipts report no leaks and every tracked PID
is absent. The partial is excluded under `closed-readers-policy/`.

The next fresh recording uses the existing supported
`--replay-sync-exports=none --replay-sync-imports=writers` combination, with
`wall_clock,gpu_gl_call` additionally named as host writers. Export calls
are still logged and executed by replay; their surrounding memory scans are
omitted. Known writer-import memory diffs are retained. The complete
two-batch calibration must pass its requested END and strict replay before
its written chunks can select final import scan ranges. The final window
retains strict arguments/results, every crossing/count and full-memory hash,
plus independently established guest/presentation boundaries. This changes
only recorder observation policy, without guest execution or input changes.

## Final capture blocker and reproducer

The writer-only attempt completed the exact two-batch WARP, with ordinary
recording guest exit 0 and both EOFs. Its structural audit finds END, marks
5556/5557/5558, two instances, 49,501 export calls, 143,629 import calls,
29 MEM events containing 33,695,269 bytes, and 16 `run` calls. Its sole segment
is 168,154,928 bytes. These are structural counts, **not replay acceptance**.

Strict full-hash replay exits 1 at event 49, word 31811484, after batch 5556:
`d3d_shader_vm_compile(11800772)` returns zero instead of recorded `0x107d304`.
The immediately preceding nested calls are `gpu_stream_kick`, heap
coalescing, `guest_alloc(2592)` and two `guest_to_wasm` calls. The maintained
software backend writes shader bytes directly into host-accessible Wasm
memory between exports (`program`/`copy` in `lib/d3d9-software-backend.js`;
descriptor and canonical-byte copies in `lib/d3d-shader-ir.js`). Disabling
export synchronization omits such before-export writes. An after-import
writer diff arrives too late for the nested shader compiler. This is a
precise recorder-policy blocker, not a guest crash or demonstrated emulator
regression. Full-reader scans were stopped without qualification; no timing
claim is made from those attempts.

The next narrow source change is an explicit bounded-range **export**
synchronization option in `tools/wasm-replay/record.js` and `test/run.js`.
The existing `--replay-scan-ranges` applies only to writer imports. Preserve
every logged export/import, strict argument/result comparisons and full-memory
END hash. Test a host import that allocates, directly copies shader-like
bytes, then invokes a consuming export before returning: writer-only replay
must fail; bounded before-export synchronization must pass; a missing range
must still fail. Then repeat this original S5556 two-batch control before
the required 50-batch window. No guest patch is needed or proposed.

The retained reproducer is `gameplay-capsule/calibration.warp` plus
`tested.wasm`, exact `gameplay-capsule/calibration-command.json`, paired map,
verified S/input and `gameplay-capsule/record-source-start.json` with tracked
and new-file patches. The strict replay command is recorded in
`gameplay-capsule/calibration-correctness-command.json`; its stderr is
`writers-calibration-correctness/stderr.log`. `reproducer.json` names all
identities and the expected failure. These paths are relative to the run.
Replaying the retained WARP needs no game process or control endpoint.
Any fresh original recording must use a new independently guarded one-slot
scope; the failed endpoints are permanently closed.

Final controller audit establishes 2,424 actual HTTP children, each with
actual exit, stdout/stderr EOF and native no-leak receipt. The one absolute
HTTP deadline is retained honestly and has no later command in that failed
scope. The broader closure audit finds 2,455 finished native receipts with
all tracked PIDs absent, 2,444 existing actual-exit/EOF records, and ten
admission launchers absent. The first author-stopped calibration parent's
missing EOF observation remains UNKNOWN, as disclosed above. The later
writer calibration, replay and outer scopes all have actual exit and cleanup
receipts; none remains live.

Outcome: finite startup control, reviewed New Game/Medium, responsive tutorial
movement, reversible sniper mode and exact gameplay snapshot A/C/R are
demonstrated. The required 8–12k guest-ms WARP is **not qualified**: no complete
50-batch capture, accepted full replay hash, all-instance presentation
denominator or quiet benchmark queue is claimed. The two-batch hash in the
structural audit is recorded-only, not a verified replay hash. Existing
canonical `scratch/perf-suite/mdk2_demo/` bytes remain untouched. This worker
created no benchmark box; box ID/state/expiry/create/delete/stop receipt are
all null. Original media and configuration bytes are unchanged.
