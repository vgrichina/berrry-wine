# GeneRally: bounded first-lap attempt (5540, 2026-12-14)

**UNKNOWN: no native lap advance.** One fresh default Player / General / Agari
time trial reached the 24-gesture limit. The car traversed the top bend, long
diagonal, left hairpin, lower middle bend and lower right bulge, with off-road
excursions. It returned to the right straight below the start line. The native
HUD counter remained **0**, and the displayed time remained **00.00**. Neither
a completed circuit with checkpoint proof nor a completed lap was established.
No specific wrong emulator operation was identified; no production fix follows.

This investigated original Windows 98 guest racing, rendering and input
compatibility. It did not capture real-user input or investigate security.

The shipped `readme.txt` documents arrows for car control, selecting the driver
and track, Start, and Enter to proceed. Original `Player.drv` retained DIKs
200/208/203/205. The visible menu selected only Player and Agari; race length
stayed 5 laps, and default General remained selected. The native time-trial
overlay was personally reviewed before one balanced Enter. Countdown and
lights-out preceded the stationary baseline. No terms prompt appeared.

The sole white/red owned car began near rendered (761,329), below the white
start line near y302. The route first went upward on the right straight, around
the top bend above the building, then down-left beside the stands. The car
passed the left hairpin and lower central tire apex before the right bulge.
It crossed inner edges and the outer left edge during that travel. Final car
center was approximately (750,352), below the same line, with the building,
palms, curbs and stands fixed. These are approximate rendered positions, not
telemetry or absolute physics. The first upward start-line crossing alone was
explicitly excluded from lap evidence. All 24 release captures were reviewed
before the next driving gesture; coasting between choices prevents treating
them as continuous checkpoint/path telemetry.

There were 24 balanced driving gestures, comprising 24 Up holds and 16
overlapping Left/Right holds, plus the menu Enter. Requested throttle holds
were at most 1900 ms; steering at most 650 ms. Trusted DOM events show the
longest steering hold was 652.10 ms. No brake, reset, second race, alternate
car/track, options change, respawn, imported state, typed route or private
guest controller was used. Final physical key entries were all false and the
input queue was empty. The provisional screenshot name containing
`blocked-course` did not establish a terminal obstruction: later captures show
continued car movement. The actual stopping condition was the gesture limit.

The initial catalog URL omitted local candidates. Before any guest launch,
the same fresh browser navigated to `index.html?candidates`, then ordinary
catalog wheel gestures uncovered GeneRally. Read Me had already been visibly
closed. The maintained `browser-launch-ui.cjs` helper was invoked exactly once
after inspecting the uncovered icon. No guest or launch intent was retried.

Source was immutable **LOCAL committed main**, explicitly **UNPUBLISHED**:
`fbb4154b64632065aab428121f0cc90030cde4ca`. A read-only Git byte view compiled
the canonical module without rewriting the physical shared tree. The 160 build
inputs and compiler fingerprint were checked independently against that commit.
Compiler SHA-256 was
`68256c3611a8dfdd195369497d88c177d4fe0c81c647076aa054523c4d7962d4`;
module SHA-256 was
`fa9ff23e8517e78a265e2322f4a9a8f8572aef61c26c03a9ce94176d2ec0be02`
(2,839,296 bytes). All 335 served responses matched pinned Git, module or
original-media bytes. Frozen/foreign physical WIP was excluded, not adopted or
described as clean. Default Worker, 512 MiB memory, deadline clock, audio,
renderer, optimizers and isolation remained; every Puppeteer connection used
`defaultViewport:null`. VFS and profile were fresh and private.

All 55 original payloads plus the manifest matched the full path, length and
SHA-256 pins from 4008/5340 before and after. No recovery, download, installer,
candidate/config/driver/save write or media substitution was needed.

Stop acknowledged memory release without pinning. Chrome exited 0 with both
output EOFs; server closed and private profile disappeared. Native supervision,
actual outer tool wait and lock wait all returned 0, with no tracked leaks.
All 92 recorded process identities were absent afterward. The original scope
lasted 436.97 seconds within its fixed 720+30 bound, on slot 1. Sampled minimum
home free space was 3,064,360,960 bytes and available RAM 3,347,700 KiB. Native
discovery and resource observations remain sampled. No remote box was created.

The offline verifier initially expected physical keys as an empty array; the
renderer actually retains a map of observed VKs with false values. Checking
that every value was false passed, with queue still exactly empty. This was an
offline evidence correction after closure, without runtime contact. Notes-only
validation used the canonical compile and evidence checks; no full build,
tracked test, Windows reference, CI, performance or playability claim is made.

Evidence: `scratch/runs/generally-browser-first-owned-lap-20261214T5540/`,
especially `visual-review.json`, `physical-input-proof.json`, `closure.json`,
`source-pin.json`, `module-pin.json`, `served-identity.json`,
`original/41-final-released-HUD-car-landmarks.png`, and `result.json` (written
last). Preserve all frozen scopes and other parked originals.
