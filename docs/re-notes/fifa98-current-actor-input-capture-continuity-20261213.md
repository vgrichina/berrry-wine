# FIFA98 actor/input/capture continuity preparation, 2026-12-13

Run `fifa98-current-actor-input-capture-continuity-20261213T4992` corrects
the run helper's observation sequence. **A controlled-player direction response
remains unproved:** its sole original stops at Controller Select before Play.
This is guest-game input/rendering compatibility engineering. No production
emulator defect or change is established.

4984's first 650 ms Team Select confirmation was consumed and remains proved.
Its later actor review described 00:45 while the pre-input image had reached
06:00. A fresh receipt wall stamp did not establish actor continuity; its raw
held image was black while the asynchronous page image showed the pitch.

The new run-local `continuity.cjs`, exported through the actual entry, route,
stage and kickoff helpers, captures only the composited page for gameplay.
Each screenshot has request/completion wall stamps, bracketing page timestamps
and canvas geometry, surface identity and SHA-256. Geometry changes are
recorded rather than conflating an intro resize with a stable pitch sample.
No raw canvas is combined with a later page image.

The prepared ordinary UI path captures the current pitch and presses Escape.
While the ordinary pause menu is visible, the reviewer must describe the
England actor, visible clock, pitch landmarks and nearby AI, retaining selection
and assignment uncertainty. The command names the exact paused screenshot.
Before proceeding, a newly requested page screenshot must match it exactly
with stable geometry. Thus review latency cannot authorize an older live actor
solely through a fresh wall stamp. This conservative full-page comparison can
also refuse unrelated page changes; original pause stability remains untested.

One automated sequence then resumes through Escape, captures before, sends
one direction of at most 500 ms, and captures held/released/settled without
another manual review. Key release runs independently of the held screenshot
and is awaited on failure/cancel. A held capture completing after release is
explicitly marked outside the held interval. Capture stamps are asynchronous
bounds, not an atomic game-state or game-clock measurement; visible clocks,
jerseys, actor continuity, landmarks and AI still require image review before
any movement attribution.

Six finite retained-frame replays cover a 60-second simulated paused review,
delayed held capture, cancellation, capture failure, changed paused scene and
no actor review. They exercise the actual exported kickoff/capture/input
functions, check balanced keys, and reject a changed scene before any direction.
A separate finite retained-frame replay exercises actual entry/main → route →
stage → kickoff → integrated capture/input, including the unchanged 650 ms
confirmation and one controller arrow. These are simulations, not original
pause or player-control proof. An initial strict capture-geometry assertion
rejected the normal intro/pitch resize; its receipt is retained, and all final
checks pass after restricting that condition to paused-scene validation.

Node 24.18.1 entry/dependency checks, LoadPE caller gate, 160 published source
inputs, nine compiler inputs, 231 original media files and manifest pass.
The sole original serves published `cb744bf6fc0250ae0b662e301b04d01c44c0a884`
with canonical module
`32c3fedbfd6d673102bdaf2549a4a510b4d1999f00b7bb3d483dd7cb8ed9a79f`.
Admission at 10:26:21.197 UTC uses slot 2, 3,526,139,904 available RAM bytes
and 8,682,414,080 free disk bytes. The fixed primary deadline is 10:34:21.197
UTC with 30 seconds reserved for Stop. Normal defaults, private VFS, 512 MiB
Worker memory, cache, clock/CPU/backend and defaultViewport null are preserved;
audio reports running at 22050 Hz. No perf/WARP/Boat run occurs.

Main Menu → Friendly → England/Italy advances after the first balanced
650 ms Team Select confirmation (657 ms wall). One reviewed first-row left
arrow has trusted DOWN/UP edges 115.140 ms apart. Controller Select remains
visible throughout the 30-second current observation window and final page
capture; there is no second arrow, Play, kickoff S, pause, direction, restart
or postfix original. Input delivery does not establish assignment, consumption
of this arrow or an emulator defect. The new continuity path is replay-tested
but is not exercised on this original's pitch.

Native, outer, acquired controller and Chrome all exit 0 with null signals,
no cancellation, no native termination cause and no tracked leak. Stop
acknowledges memory release; sampled keys are up, input queue empty, mouse
mask/capture zero. Pointer lock is still true at the Stop sample; browser
closure and profile removal pass, so an explicit pre-close unlock is not
claimed. Individual runtime/render/audio ACK and separate native EOF remain
unestablished. Postflight pins and sampled recorded PID absence pass. CI and
a fresh full production build are unclaimed: only ignored run helpers and
documentation change. Boat ID/state/expiry/stop receipt are null. Frozen 4840
and the entire 4896 rejection batch remain untouched.

Recovery, exact helper patches, selected screenshots, finite test receipts,
closure and final `result.json` are retained in the named ignored run directory.
