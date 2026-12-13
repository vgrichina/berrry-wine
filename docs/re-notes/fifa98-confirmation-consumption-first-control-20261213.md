# FIFA98 finite confirmation repair and first direction observation, 2026-12-13

Run `fifa98-confirmation-consumption-first-control-20261213T4984` repairs the
ignored run helper's Team Select confirmation. Its one original reaches live
play and delivers one balanced direction, but **does not prove a controlled
player response**. This is emulator compatibility and guest input engineering.
No production emulator defect, source fix, postfix original or restart follows.

The full retained 4976 input/reader/hit receipts show guest DOWN/UP writes for
87.550 ms, released main-reader outputs, and a footer AL=1 hit. They contain
no acceptance callback or established held-target/release mismatch. Repeated
reader records were suppressed; worker-relative timestamps cannot be compared
directly across workers or with the page. A missed polling interval is plausible,
not proved. Coordinates and a hit are not treated as input consumption.

The new run-local `team-confirm.cjs`, called by the actual exported stages,
uses a 650 ms ordinary hold and releases in `finally`, including cancellation
and failure. It observes current frames for at most 30 seconds. Only a fresh
review of still-visible Team Select can authorize one further balanced
confirmation; there is no third attempt. Diagnostics do not gate ordinary UI
navigation. Nine finite exported entry/main/route/stage replays cover a 200 ms
main poll, an 85 ms missed-pulse control, successful 650 ms consumption,
stationary/live paths, primary expiry, cancellation, failure during hold,
reviewed second confirmation and exhaustion. These are retained-frame,
virtual-time simulations, not original gameplay proof. Offline observation-loop
and simulation-model/deadline errors are retained and corrected before launch.

Node 24 entry/dependency checks, the LoadPE caller gate, 160 published source
inputs, nine compiler inputs and all 231 media plus manifest pass. The sole
original serves published `2566cb2a2543fbec7adda5290eda6f7b01b87a47`, canonical
module `f475e203b85d87064d387ca1863ec2a4cd02ad963eb959c482b2c65c92a73b6e`.
Slot 2 admits at 10:12:33.103 UTC with 2,992,975,872 available RAM bytes and
9,008,500,736 free disk bytes. The fixed primary deadline is 10:20:33.103 UTC,
with a 30-second Stop reserve. Browser defaults, private run VFS, 512 MiB
Worker memory, cache, clock/CPU/backend and defaultViewport null are preserved;
audio is running at 22050 Hz. WebGL vendor readback is unavailable.

The first confirmation lasts 663 ms by wall timing / 657.495 ms by trusted DOM
edges. Main TID 1 returns `[1,609,393]` from the paired mouse reader, then records
the footer as pressed and hovered, acceptance and screen dispatch. Controller
Select follows; no second confirmation is used. One reviewed first-row left
arrow, Stadium Select and ordinary Play reach centre kickoff. One S requests
90 ms but lasts 183.295 ms at the DOM; this overshoot is disclosed, not retried.
One ArrowDown requests 450 ms and lasts 454.985 ms, with before/held/released/
settled captures and guest owner key-handler/DispatchMessage returns.

England white/navy jerseys are visible, but a unique selected actor and keyboard
assignment remain unproved. The manual review describes a 00:45 ball carrier;
the retained neutral and pre-input frames have advanced to 05:37 and 06:00.
A fresh wall stamp does not establish actor continuity. The raw held frame is
black while its asynchronous page capture shows the pitch. Camera motion,
AI play and a ball clearance prevent attributing movement to ArrowDown.
Settled play reaches 06:22, score 0–0. No second direction, pass, shot or match
restart runs. The requested first controlled-player response remains unachieved.

Stop acknowledges memory release; keys are up, public input queue empty,
mouse/capture zero and pointer lock false. Native and Chrome exit 0 without
runtime faults or native cancellation; the acquired controller exits 0.
The outer flock wrapper separately reports SIGTERM with unknown cause.
Server/profile closure, postflight pins and recorded PID absence pass.
Separate native EOF and individual render/audio ACK remain null; discovery is
sampled. CI and a fresh full production build are unclaimed (run helpers/docs
only). Boat ID/state/expiry/stop receipt are null. Frozen 4840 and the entire
4896 rejection batch remain untouched. Exact helper patches, selected frames,
receipts and recovery instructions remain in the ignored run; result.json is
written last.
