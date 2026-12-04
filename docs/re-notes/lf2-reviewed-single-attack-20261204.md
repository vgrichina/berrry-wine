# LF2 reviewed single attack observation, 2026-12-04

**RESTORED; ONE BALANCED S SEQUENCE ACKED; ATTACK ANIMATION AND CONTACT UNKNOWN.**
This is rendering/input compatibility inside the emulated Windows guest.
Evidence: `scratch/runs/20261204-lf2-reviewed-single-attack/`.

One launch restored the exact retained `base.wasm` and `combat.wasnap` from
`20261204-lf2-current-contact-checkpoint/`. Base SHA-256:
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
Static container, module/twin, fingerprint and same 517-media profile checks
passed. The production restore accepted batch **1131**, schema
`e3e00e329920801b`, all **19 parts** and restored-part digests. All 811 pinned
identities remained unchanged. The complete static CommonJS closure includes
`test/main-timing-waits.js`; 152 actual compiler records / 137 unique paths
matched honest current-source pins. Acquisition differences and relevant
tracked/untracked binary patches are retained; no source overlay or check bypass.

I personally inspected the full new **800×600** before/opening HUD and arena.
Before shows tag 2 occluded in blue Com's cluster and tag 3 tumbling. After
eight released batches, yellow tag 2 is upright near (320,479), facing right
toward upright blue Com near (372,462), with nonempty HUD health bars.
Projected contact looked plausible; depth and collision were unmeasured.
The fresh image hash and opening ACK identify the saved visual decision.
Review was accepted at **+21.678 s**, within the fixed +60 s gate and with
the full 22 s postgate reserve available.

The entire predefined sequence ran once: S down, step 2, S up, step 2,
released PNG, step 2, final PNG, quit. **11 commands / 11 matching successful
ACKs**, **14 guest batches** total, two balanced key edges, release stepped,
no pending command. Frozen key ACKs establish queueing; the following step
ACKs establish completed guest work, not an instrumented game-input receipt.
Quit ACK arrived at **+22.098 s**, before +82 s. PNG/key/quit ACKs met 2 s
bounds; postgate steps met 4 s bounds. Active CLI 60 s, controller +92 s,
independent supervisor +110 s and cleanup +120 s bounds were never extended.

The released (1143) and final (1145) captures show P2 still upright with sword
lowered. No captured sword swing establishes an attack animation. Com moves
right to approximately x434 then x452; this is uncontrolled AI motion, not
demonstrated knockback. The sampled red-health-bar region is byte-identical
across opening/released/final captures. **Attack animation, contact and
attributable damage remain UNKNOWN**; no KO or playability claim follows.

The supported command-owner exec session **8166** stayed alive through review
and was joined with exit **0**. Actual child **795893** recorded its own exit
**0**; supervisor **795883** exit/close **0**, stdin finish and both output
end/close events were observed. Spawn/error/terminal/stream observations are
persisted as they occur; no errors were observed. Stdin finish immediately
retired the queue. Dispatch rechecked actual-child receipts and endpoint state
before logging and writing; no stale endpoint contact or resend occurred.

One weighted slot (slot 1, **512 MiB**, cooperative frozen stdin) was released;
owned PID absence and slot reacquisition passed. Sampled disk minimum was
**10,299,416,576 bytes**, above 6 GB. Scoped ledger, consumed-source pins,
unchanged relevant binary diffs and capture checks passed. Selected captures,
request/ACK/lifecycle/native receipts and recovery recipes remain in the run.
Only this note is published. No source/tests/build edits, probes, memory edits,
cheats, browser, Wine, benchmarks, Boat, workers or media copying/deletion.
The prior rejected deletion of `/tmp/lf2-lane-board-read.txt` stayed untouched.
Box ID/state/expiry/create/stop receipt are **null**. Final metadata is written
last after publication and cleanup checks; release ownership and stop.
