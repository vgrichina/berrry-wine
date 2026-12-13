# FIFA98 Resume Match and guarded live direction, 2026-12-13

Run `fifa98-resume-match-live-direction-20261213T5012` fixes the concrete
run-helper error from 5000: requesting Escape resume did not establish that
Pause Menu had disappeared. This is emulator guest input/rendering compatibility
engineering. No emulator defect or production change is established.

The actual exported `kickoff.run` now refreshes paused-review frames while it
waits. Its exported `continuity.sequence` activates the reviewed visible Resume
Match using the proven balanced 650 ms mouse primitive. Before authorizing a
direction it requires two fresh composited page frames with the Pause Menu
header and Resume Match absent, visible HUD clock pixels advancing, and pitch
pixels moving. The first activation has a finite 12-second observation. Only a
separate review of the same settled Pause Menu can authorize one further
activation; two total is the hard limit. No resume proof means zero direction.
The current reviewed game viewport, actor and pitch scene are checked; unrelated
page/taskbar pixels are excluded. Frame wall stamps alone do not prove freshness.

Ten finite tests exercise the actual exported kickoff and continuity functions:
persistent overlay with zero direction, delayed resume, successful resume and
immediate automated burst, held cancellation, capture failure, mouse-down failure,
a separately reviewed second activation, 200 ms main polling, an unrelated
page pixel change, and changed paused-scene refusal. Keys and mouse release on
failure. These are retained-frame simulations, not emulator control proof.
The inherited actual route's two-arrow no-transition case also passes. Node 24
entry import, main/dependency failure wiring, complete launch dependency closure,
LoadPE gate, 160 source inputs, nine compiler inputs, 231 media and original
manifest pass before launch and after closure. Preparation initially omitted two
unchanged visual dependencies and a delayed-resume fixture initially returned
live pixels while its simulated state still said resuming; both test preparation
errors were corrected before launch. The final tested runtime helpers were
unchanged during the original.

The sole original serves published `c49d1e2c0d7a5156140384ee30cc5624c3f74099`
and canonical module
`7691bd679da7a641b94eda09d9fcc8cd2493c83c11f65f42c275a6602128e3e2`.
Slot 2 admits at 10:53:50.276 UTC with 3,504,771,072 available RAM bytes and
8,255,332,352 free disk bytes. The fixed 480-second primary deadline is
11:01:50.276 UTC; cleanup is bounded by the additional 30 seconds. The helper
stops earlier, retaining its conservative internal reserve. Normal defaults,
private VFS, Worker 512 MiB, expanded cache, audio, clock/CPU/backend,
SwiftShader and defaultViewport null are preserved. No WARP, performance run,
Boat box, production build or second original is used.

Main Menu/Friendly/Team advance after their first balanced menu clicks. The
first reviewed Controller row-left arrow lasts 686.260 ms between trusted DOM
edges and advances to Stadium; no second arrow is needed. Play reaches the
introduction, then natural live play, so S is skipped. Country flags and blank
controller rows do not prove keyboard assignment.

The main helper's 90 ms ordinary pause request does not open Pause Menu; fresh
frames continue showing moving live play. One further permitted ordinary pause
uses the exported balanced key helper for 350 ms on this verified same active
original. This separate ordinary-pause action has its own receipt and observed
tool exit 0; its PID was not retained. It sends no resume or direction. The main
helper continues refreshing, then supplies the actual settled Pause Menu to its
own exported continuity sequence. There is no separate resume/direction
continuation, replacement main process or guard bypass.

The current actor review identifies a white England shirt, blue shorts and
light socks at the lower-left pitch edge, near page (60,665); the number is
unreadable in pause and no selection ring is visible. A white teammate is
partly behind the menu near (386,430), blue Italy players occupy the upper/right
pitch, the ball is near (167,351), and the right penalty boundary crosses the
right half. This is the current scene, not 5000's keeper/goal scene. The last
unoccluded clock was 24:45, England 0 Italy 1; Pause Menu hides the current clock.

**Actual resume is demonstrated.** The first Resume Match activation lasts
665 ms by host helper bounds. Both overlay landmarks disappear. Fresh page
frames at 10:59:36.961 and 10:59:37.516 show 24:45 then 25:07 and moving ball,
players and pitch. The second frame becomes direction-before. No model review
intervenes; automated scoring, retention and checks take 465 ms from that
capture completion to keydown. Exactly one ArrowDown is requested for 450 ms,
measured 453.930 ms between trusted DOM edges. Held capture completes inside
the down/up interval. Before, held, released and settled all use the same
composited page and all show live play, with settled clock 25:30. The helper
returns and automatically proceeds to Stop after this observation.

**Controlled-player attribution remains unproved.** The apparent same blond
white England number 4 stays visible across the lower pitch, approximately
(215,655), (305,640), (445,615), then (510,600). Camera movement also shifts
pitch markings and other actors; AI motion continues. No selected ring or
keyboard assignment identifies number 4 as controlled. Live trusted input
receipt and visible actor motion are established separately from causal
response to ArrowDown. There is no second direction, pass, shot, full match,
restart, emulator RED/fix or postfix original.

Normal native, acquired controller, outer launcher and Chrome exit 0 with null
signals, no termination cause and no tracked leak. Stop acknowledges memory
release; all keys are up, public queue empty, mouse mask/capture zero and pointer
lock false. Server closure, profile removal, postflight pins and sampled recorded
PID absence pass. Individual runtime/render/audio ACK, separate native EOF and
independent force-retirement verification remain null; an empty forced-runtime
object proves none of them. CI is unverified. Boat ID/state/expiry/create/delete/
stop receipt are all null. Evidence, exact owned patches and recovery instructions
are in the ignored named run, with `result.json` written last. All frozen actions,
including 4840 and the entire 4896 batch, remain untouched.

Retained recovery entry points in that run are `reuse.json`, `owned-helpers.patch`,
`continuity.cjs`, `resume-visual.cjs`, `test-continuity.cjs`,
`original/resume-live-proof.json`, `original/continuity-outcome.json`,
`original/direction-timing.json`, `closure-audit.json` and `artifacts-sha256.json`.
The archive's exact suffix is `20261213T5012`; the first documentation commit
message accidentally retained `T5000`, while both published notes name the
correct 5012 archive.
