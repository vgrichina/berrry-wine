# FIFA98 visible-arrow route, 2026-12-13

Run `fifa98-visible-controller-arrows-20261213T4904` does not reach controller
selection. Its sole original reaches England/Italy Team Select, then the reused
1800 ms ordered-hover guard fails before confirmation. No controller arrow,
Ready, Play or player direction is sent. No emulator RED, production fix or
second original is claimed. Normal selection and first keyboard-controlled
player response remain unestablished.

This is guest Windows 98 game/input compatibility work. Narrow read-only
observations cover executed input/menu functions and naturally tested target
geometry, flags and callbacks. No private controller/device/assignment arrays,
broad heap reads or guest writes are used. WarcraftProphet4896, ClipRect4900
and all frozen rejected actions, including the 4840 cleanup batch and temporary
guidance file, remain untouched. No subworkers or Boat boxes are created.

Before launch, the actual exported route is replayed with retained real
Demo/Main/Match/Team/Controller/Stadium images and simulated inputs. It proves
ControllerSelect goes directly to first-row `choice0-hover`, without Digit1 or
an assignment phase. The run-only stage removes the mandatory Digit1 stage and
its 150 ms timing assertion; UI pulses retain actual timing without an overshoot
abort. Requested gameplay direction remains bounded to 500 ms, though none
runs. Existing combined classification, stable waits, renderer inverse and
ordered-hover helper are unchanged. The finite simulation and compact consumer
controls pass; they are harness checks, not original controller-choice evidence.

The original serves published `e8e4bd206a16316f166c9256de4619b60e8bb859`
with canonical module
`775dde39f67f660150ff6dc8fe59659fc503c750ecd05b40c837bcc32d1cf124`.
All 160 source inputs, published compiler inputs, 231 original media files and
the manifest are pinned and verified. Foreign source WIP is excluded from the
served Git. Node 24 syntax and the LoadPE caller gate pass. No fresh locked full
production build is claimed for this documentation/run-only change; CI remains
unverified. `defaultViewport:null`, ordinary input mapping, default Worker
deadline clock, running 22050 Hz audio, CPU defaults and run-only VFS remain in
use under the unchanged 480-second primary deadline.

Visible Demo, Escape, one Match Select click and one Friendly click reach the
reviewed Team Select page. Escape requests 90 ms and actually lasts 105.205 ms;
the two menu clicks request 85 ms and last 93.665 and 94.030 ms. All release
normally. The separate browser Launch-button click lasts 3.410 ms. There is no
timing-target assertion failure.

The ordinary Team Select hover maps to guest `(609,393)`. Owner TID 2's mouse
writer returns at `0x45379c`, ESP `2130706272`, with the expected stack pair;
main TID 1's reader returns at `0x43353b`, ESP `122682716`, outputs
`[0,609,393]`. The last pre-failure observer snapshot contains no matching
footer hit. The closing snapshot subsequently retains the natural rightmost
footer target `(590,370,40,49)`, callback `0x43f13c`, with AL 1 at actual RET
PC `0x435dbe`, ESP `122682772`, matching expected ESP. A later hit record has
the same target as `hoverTarget`. These closing records do not substitute for
the required later mouse-reader tuple, which is absent. Both the pre-failure
and closing ordered-hover proofs remain null. The exact cause of the missing
receipt/latency is unknown; mapping delivery and a closing hit alone do not
prove an emulator blocker or authorize a confirmation after the failed scope.
No target acceptance callback or Team Select confirmation executes.

Raw final and seven closing observers with 26 ordered records are retained.
The final image remains England/Italy Team Select. Keys and mouse are all up,
the public key queue is empty, and pointer lock/capture are clear. Primary
native and outer wrapper exit 1 with null signals; no cancellation, fatal
error, termination cause or tracked leak is recorded. Stop acknowledges memory
release, Chrome exits 0 with both EOFs, the server closes, the owned profile is
removed and all 42 recorded runtime PIDs are absent. The finite board watcher
consumes its stop file and exits. No closed endpoint is recontacted. Separate
native EOF and individual render/audio ACKs remain null. Boat ID, state,
expiry, create/delete times and stop receipt are all null. Evidence and exact
helper patches stay in the ignored run; `result.json` is written last.
