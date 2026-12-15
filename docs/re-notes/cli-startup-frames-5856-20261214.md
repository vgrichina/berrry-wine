# Bounded public CLI startup frames (5856)

`tools/cli-startup-frames.cjs` composes an existing control sender with public
`{action:'png', path}` requests. Call `createStartupFrames` before spawning the
writer, then call its `run()` immediately upon the public ready observation.
It reserves unique paths in a new directory before any request. Default capture
is 40 slots, 250 ms apart, with a fixed 10 second deadline, at most 48 slots
and 12 seconds. The caller also supplies its fixed primary epoch deadline,
cancellation signal and terminal-scope check. No input, guest clock changes,
frozen mode, retry, eval or process launch is part of the helper.

There is one request in flight. Late replies skip elapsed cadence slots rather
than triggering catch-up requests. Rows retain requested slot, host request and
receive times, returned capture batch, file-write mtime in nanoseconds and
actual PNG bytes. These are separate observations: neither host mtime nor the
PNG receipt measures the guest's presentation time. Skipped slots are explicitly
missing; no intervening frame or continuous visibility is inferred.

Cancellation, scope terminal, deadline, invalid receipt, changed reservation,
bad PNG signature and filesystem errors latch failure before another request.
A late reply is observed and marked late; it cannot reopen the sequence.
The owner must close the runtime on failure and join its actual writer. Cleanup
removes only unchanged, unused reservations. Requested paths remain evidence,
including an in-flight path that may receive a late write. `run()` is single use.

The default per-frame envelope is 1,572,864 bytes, 60 MiB for all 40 slots;
the aggregate configurable ceiling is 64 MiB. Receipt/stat checks detect an
oversize output. Because the existing public API writes the PNG inside the
guest host, a hard producer-side bound must be imposed by the owner: the 5856
authored gate and proposed original use Linux `prlimit --fsize=1572864:1572864`
on the writer command. This bounds each of the 40 preflighted regular files
without holding a pipe, pacing or freezing the guest. Exceeding that limit is
a failed runtime, never an invitation to enlarge the limit or replay it.

`test/test-cli-startup-frames-5856.cjs` uses the maintained control-session
framing with finite authored Node peers and real changing 8×8 PNGs. It checks
surface pixel/order changes, actual capture batches, slow replies with skipped
slots and no overlap, cancellation with a late settlement, fixed deadline,
I/O failure, terminal-scope refusal, collision preservation, pre-cancellation
and byte-envelope preflight. It uses no original executable or WASM.

Evidence: `scratch/runs/populous-startup-sequence-20261214T5856/`.
The helper is an observation prerequisite; it does not establish a Populous
menu defect, gameplay progress, complete isolate source custody or parity.

Author validation before the helper commit: Node 24.22.1 focused finite test
passed all nine cases; PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
and `test/test-load-pe-callers-checked.js` passed. Native-owned-command receipts
retain actual exit 0, close and both output EOFs. This is local validation,
without a CI, performance, clean-module or Windows/browser/audio parity claim.

The subsequent exact-stack authored desktop gate passed 40 ordered changing
captures in 9.752 seconds before the only original launch. The original's
38 captures over 9.782 seconds (two explicitly missed slots) revealed the
Populous main menu followed by LOADING/Bullfrog and a world scene. Its final
fresh frame said ROLLING DEMO; zero gameplay gestures/placements were sent.
See the bounded 5856 section in `populous-the-beginning-demo.md` for precise
source-custody, runtime closure and unchanged-original limits. The helper
commit's single strict pull failed on foreign shared-file edits; push did
not execute, and the known obstruction was not retried.
