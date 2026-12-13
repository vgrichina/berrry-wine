# FIFA98 finite Controller Select activation, 2026-12-13

Run `fifa98-controller-activation-first-response-20261213T5000` repairs the
run-local ordinary menu helper. This is emulator guest input/rendering
compatibility engineering. The 4992 arrow failed to advance after a short
pulse; a missed main poll is plausible, not established as an emulator defect.
No production input semantics change is made.

The exported route uses one balanced 650 ms menu-click primitive for Main
Menu, its reviewed continuation, Friendly, Team confirmation, Controller row
arrow and Play. Release runs in finally, independently of held capture. The
current-screen checks and tested mapping remain. A second arrow is possible
only after a current review of the same visible first-row arrow while still
in Controller Select; two total is the hard limit. Screen transition does not
establish controller assignment.

Finite retained-frame tests exercise actual entry/main, route, stage, arrow,
Stadium handoff and subsequent kickoff/continuity functions. A simulated
main poll at 200 ms consumes the long arrow. Delayed transition, one separately
reviewed second arrow, no advance after two arrows and failure/cancel release
pass. Seven focused continuity cases retain delayed review/capture, capture
failure, cancellation, changed-scene refusal and missing review, and add an
unrelated pixel change outside the game viewport. These are simulations.
An initial second-arrow fixture omitted its simulated live-pitch command;
that preparation failure is retained, corrected and rerun successfully.

Paused validation compares the stable game viewport, retaining the reviewed
actor, game clock and pitch landmarks. It records pixel differences inside
that viewport and refuses a changed scene; page/taskbar changes outside it
are excluded. The resume, one direction and before/held/released/settled page
captures execute without another manual review. Capture stamps are
asynchronous bounds; held capture completing after release is labeled as such.

The sole original serves published `a6b8a72d8178e8e57f895f28d381270eee1b1fc4`
and canonical module
`32c3fedbfd6d673102bdaf2549a4a510b4d1999f00b7bb3d483dd7cb8ed9a79f`.
Node 24 entry/dependency, LoadPE, 160 source inputs, nine compiler inputs,
231 media files and manifest pass. Slot 2 admits at 10:37:34.441 UTC with
3,284,758,528 available RAM bytes and 8,455,770,112 free disk bytes. The fixed
primary deadline remains 10:45:34.441 UTC, with the inherited 30-second Stop
reserve; it is not extended. Defaults, private VFS, Worker 512 MiB, expanded
cache, audio, clock/CPU/backend, SwiftShader and defaultViewport null remain.
No Boat, WARP, performance run, production build or emulator fix is claimed.

Main Menu and Friendly advance after their first long clicks. The first Team
confirmation advances. Controller Select shows England and Italy with flags;
four otherwise blank rows show left/right chevrons, without a keyboard/device
label. The first reviewed row-left activation lasts 657.220 ms between trusted
DOM edges and advances to Stadium; no second arrow is needed. Play reaches the
introduction, then live play. S is skipped because the current image is live.

Ordinary Escape pause is requested from live play. Its first capture at 03:45
precedes the delayed pause overlay. A subsequent read-only composited-page
capture of this same active original shows the settled ordinary Pause Menu and
unchanged goalmouth background. The retained current frame is reviewed directly:
white England jersey left of the penalty-area boundary, no selected ring;
right goal, black/yellow keeper mid-kick, ball beside him, and nearby blue
players. Assignment and exact controlled actor remain unknown. No private
device array, broad search, guest write or stale endpoint is used.

While the entry helper waits for its paused-review decision, a finite run-local
continuation connects to that verified live original and invokes the same tested
exported continuity sequence using the settled current pause frame. Viewport
validation reports zero pixel difference; the old pre-overlay image is not
relabeled as current. This continuation is recorded separately from the main
route's stop outcome. It sends one Escape resume request, then exactly one
ArrowDown requested 450 ms, actual trusted DOM duration 452.570 ms. Its held
page capture completes inside the down/up interval, with before, held, released
and settled captures all from the composited page. No model review intervenes
between resume request and direction.

**Player response remains unproved.** All four burst images still show the
Pause Menu and the same frozen goalmouth; Escape did not visibly resume play.
The direction was delivered while that menu remained visible. The continuity
helper's `direction:true` denotes delivered input, not a successful resume or
in-game movement. Main route `direction:false` reflects its stop command;
this must not conceal the separately recorded single direction. There is no
second direction, pass, shot, restart, full match, emulator RED, production fix
or second original. The result is a repaired menu helper and a tightly timed
but unsuccessful first-player observation, not control proof.

Stop acknowledges memory release. Keys are up, public queue empty, mouse
mask/capture zero and pointer lock false. Native, outer, acquired controller
and Chrome exit 0 with null signals, no termination cause or tracked leak;
server closure, profile removal and sampled recorded PID absence pass.
Individual runtime/render/audio ACK and separate native EOF remain null; an
empty forced-runtime object is not independent no-force proof. CI remains
unverified. Boat ID/state/expiry/create/delete/stop receipt are all null.
Evidence, exact helper patches and recovery instructions are retained in the
named ignored run directory, with `result.json` written last. Frozen 4840 and
the entire 4896 batch remain untouched.
