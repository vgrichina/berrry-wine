# LF2 live-child-gated restore, 2026-12-04

**RESTORED; ATTACK SKIPPED AT THE FIXED VISUAL CUTOFF.** One original LF2
checkpoint restored through production checks, with eight released batches.
The personal visual decision was saved at +26.450 s, after the +25 s gate
had closed. The controller had already sent quit, received its ACK and closed.
Zero key commands were dispatched; the late decision file was never consumed.
No second launch or stale-endpoint contact followed. This is input/rendering
compatibility inside the emulated Windows guest, not real input capture.

Evidence: `scratch/runs/20261204-lf2-live-child-gated-single-attack/`.
The new run-local controller/preloader reuse the retained complete static
CommonJS closure, explicitly including `test/main-timing-waits.js` and installed
PNG sources. All 287 prelaunch source/package identities were pinned; actual
compiler inputs (152 records, 137 unique paths) matched these pins and their
postrun disk hashes. All 811 pinned source/module/checkpoint/media identities
rechecked unchanged. The supervisor also ran with
the observer. Source changes since acquisition are recorded honestly in the
admission manifest and binary patches; no source overlay or check bypass.

The exact retained `base.wasm` SHA-256 is
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
The checkpoint and twin remain under
`20261204-lf2-current-contact-checkpoint/`. Static container, twin, fingerprint,
and the same 517-media profile checks passed. The actual restore accepted
batch **1131**, schema `e3e00e329920801b`, all **19 parts** and restored-part
digests. No alternate module, build, download or fresh gameplay boot was used.

The finite plan was persisted before launch: before PNG, released step 8,
opening PNG; then only on timely visual readiness, one S down, step 2, S up,
step 2, released PNG, step 2, final PNG, quit. Its full branch would release
14 batches, below the 18-batch cap. PNG/key/quit bounds were 2 s; postgate
step bounds 4 s; release budget 22 s, ending by +47 s before the +57 s guard.
The CLI active-loop limit stayed 60 s; independent supervisor/cleanup bounds
stayed +84/+90 s. No timers were extended and no input was resent.

I personally inspected the full new **800×600** before/opening captures.
Before shows tag 2 occluded in blue Com's cluster and tag 3 tumbling.
Opening at **1139** shows yellow tag 2 upright near (320,479), facing right
toward upright blue Com near (372,462), with nonempty HUD health bars.
Their poses look grounded and projected contact is plausible; height, depth
and collision are unmeasured. Tag 3 is down at the left. Com and tag 3 changed
poses/positions during released opening work. These are uncontrolled scene/AI
observations. S delivery, S animation, attack contact and attributable damage
remain **UNKNOWN**. No released-attack or final-attack capture exists.

Launch started **05:21:29.460 UTC**. The first three commands were ACKed by
+2.184 s. At **+25.001 s**, the controller recorded the cutoff skip and sent
quit; ACK arrived at +25.002 s. Stdin finish at +25.003 s immediately retired
the queue. The actual runner's own exit observation is retained separately
from the native supervisor receipt: child **783057 exit 0**, supervisor
**783047 exit/close 0**, stdout/stderr end and close, and stdin finish are all
observed. No wrapper/pipe errors occurred. The native receipt records no
termination trigger and no tracked leak. The controller's supported exec
session **90348** stayed owned through review and returned **0**; its promise
was not discarded. The late visual file at **05:21:55.910** is retained as an
ignored request, not a command or live authorization.

Terminal observations are persisted immediately, not only in final close:
wrapper spawn/error/exit/close, actual child terminal witness and native receipt,
stdin error/finish, stdout/stderr end/close. Any observed terminal event latches
queue retirement; liveness is rechecked before dispatch logging and stdin write.
The recorded ledger is four commands/four successful ACKs, eight batches,
zero S edges, no pending operation and no missing key release. This successful
shutdown does not explain the earlier run's unknown termination.

One weighted slot (slot 1, **512 MiB**, cooperative frozen stdin) was used;
its holder exited 0 after wrapper close. Sampled disk minimum was
**10,332,995,584 bytes**, above 6 GB. Targeted process absence and slot release,
postrun identities, consumed-source pins and evidence checks are retained.
The repository-wide evidence checker reports existing foreign-run errors;
this run's pending metadata receives a separate production-helper containment
and schema check, with no external artifact references or missing artifacts.
Production, original media and prior evidence stayed read only. Only this note
is published; run-local code stays ignored. No probes, memory edits, cheats,
browser, Wine, benchmarks, Boat boxes or workers. The prior rejected deletion
of `/tmp/lf2-lane-board-read.txt` stayed closed and untouched. Box ID, state,
expiry, create time and stop receipt are **null**. After final evidence checks,
`result.json` is written last, ownership is released, and this assignment stops.
