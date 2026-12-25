# UT348 first native motion: ingress discrepancy and missing handoff observations

The oversized first move is already one trusted DOM `mousemove`, before guest
aggregation. The retained third fixture delivers `(330,62)` for `(4,3)`, then
`(-8,-5)` and `(7,4)` exactly. Both production DirectInput feeds preserve those
delivered values. No source-supported basis exists to replace the first delta
with the request or discard all first trusted motion. The concrete observation
change below addresses the CDP-to-XTest handoff; an OS recenter or pending warp
is **UNKNOWN**, as are the original's loss/death causes.

This is Windows 98 emulator game-input compatibility analysis in the owned
test browser, not real-user capture or security research. This task used saved
records and small offline controls only. It created no Chrome, game, native
fixture, endpoint, benchmark or box, and never contacted a closed endpoint.
The [previous native-window report](ut348-native-window-owner-20261225.md),
its successful third fixture, 69 helper controls/FULL and failed earlier scopes
retain their original outcomes. The original remains disk-stopped before Quit
and actual finish, with no player hit/frag qualification.

Evidence: `scratch/runs/P1-P2-ut-first-motion-light-20261225/`. `analysis.json`
contains exact record/source hashes, decoded motion and 19 passing checks;
`analyze.cjs` is its recovery command (`node` from the repository root). Inputs
are referenced in place, not copied. The current priorities are the opening
PRIORITIES section of `TODOS.md` (there is no separate `PRIORITIES.md`).

## What the actual records establish

All filenames in this section are relative to the retained
`scratch/runs/P1-P2-ut348-native-window-owner-20261225/observed/` directory.

| Record | Request | Added DOM movement | Production fixture evidence |
| --- | --- | --- | --- |
| `fixture-motion-0.json` | 4,3 | One trusted locked event, 330,62 | Immediate accumulator increase 330,62; exactly two new FIFO words decode to X330/Y62 |
| `fixture-motion-1.json` | -8,-5 | One trusted locked event, -8,-5 | Both feeds agree |
| `fixture-motion-2.json` | 7,4 | One trusted locked event, 7,4 | Both feeds agree |

The fixture's pre-native scalar already says lock=`screen`, buttons=0,
held keys empty, immediate movement `(0,0)` and FIFO tail2, containing setup
button edges. Its setup DOM stream contains unlocked `mousemove(-326,-59)`,
unlocked DOWN, then locked UP. First native excess is `(330-4,62-3)=(326,59)`,
exactly the negative of that setup movement. That identity is a useful
handoff signature, not proof of the physical cursor's starting coordinate or
an outstanding warp. The observer never saved screen/client coordinates or
timestamps for these fixture events. Final immediate totals `(329,61)` equal
the sum of the three delivered moves; the setup delta did not silently enter
the fixture's production movement accumulators.

`responses/022.json.value` retains the original Practice move `(654,250)` at
page `performance.now()` 228169.6549999714. Its request was `(60,45)`.
Excess `(594,205)` also equals the difference between the original stream's
initial client point `(626,415)` and its later frozen point `(32,210)`.
This is observed arithmetic only. Those are DOM coordinates, not X11 root
pointer measurements. They do not prove which native event was generated.

`responses/037.json.value` retains the first gameplay move `(799,356)` at
page time517316.6400001049; `commands.jsonl` requests `(35,-8)` at
07:07:54.961Z (`ctl-34`). Excess is `(764,364)`. One large DOM event is present,
with client point still `(32,210)`. Subsequent D/fire events occur later.
The original observer saved receipt-time page `performance.now()`, client
coordinates, buttons and trust, but no event `timeStamp`, screen coordinates,
per-event pointer-lock identity, pointer-lock transitions or native event ID.
The surrounding read-only scalars report lock=`screen`; this task does not
invent a per-event lock history. The original's consumed DirectInput state is
not independently qualified by these late snapshots.

## Source-supported boundary

The retained `fixture.cjs` acquires lock with
`page.mouse.click(300,300,{delay:120})`, waits250ms, samples, then invokes
`native-input.cjs`. The current installed Puppeteer
`node_modules/puppeteer-core/lib/puppeteer/cdp/Input.js` implements that click
as CDP `Input.dispatchMouseEvent` move/press/release at its stored position.
An offline control executes the actual installed `CdpMouse` with a recording
transport and observes those three commands. No native pointer query is part
of that implementation. This checks current installed driver source; it does
not independently authenticate historical dependency bytes absent from the
original frozen source pins.

The retained original `browser.cjs` likewise uses CDP positioning/button
commands; its `nativemove` case switches to `native-input.cjs`. That caller
binds one exact PID/profile to the maintained
[`browser-native-window-owner.cjs`](../../tools/browser-native-window-owner.cjs).
The helper performs complete `before` and `immediate-before` ownership censuses,
sends `xdotool mousemove_relative -- dx dy`, saves the result, then performs
another full census. It never activates a target. All recorded native move
commands return status0; that proves command completion, not delivered counts.

The fixture's first census completion times are06:56:35.334Z (`before`),
06:56:37.371Z (`immediate-before`), and06:56:39.587Z (`after`). `collect()`
sets `at` on return, after walking the tree. The 2.216s gap from the second
to third completion includes the command **and the after census**. It is not
the command's duration, nor a bound separating generation of individual DOM
events. Command receipts have no timestamp at all. The fixture's 250ms wait
and lock snapshot do not acknowledge an empty native queue or a common
CDP/X11 coordinate baseline.

In [`browser-input.js`](../../lib/browser-input.js), locked `forwardMouseMove`
passes `Number(e.movementX/Y)||0` directly to `handleRelativeMouseMove` with
`guestCounts:true`, except while the existing acquisition-button suppression
gate remains active. `handlePointerLockChange` arms that gate only for an
active relative press; release retires it. The fixture's released button and
the delivered first event are consistent with that gate no longer applying.
An offline control executes the actual function: it forwards both a legitimate
first `(4,3)` and `(330,62)` unchanged, suppresses while the existing gate is
active, then resumes. It supplies no evidence that either delta is a warp.

[`renderer-input.js`](../../lib/renderer-input.js) preserves guest counts
before applying presentation mapping to the virtual cursor; its packed FIFO
motion words carry signed28-bit counts. Retained fixture decoding agrees
exactly with DOM and immediate state. Thus a guest sum, sensitivity scale or
WM_MOUSEMOVE coalescing cannot explain why this fixture's **DOM event** was
already `(330,62)`. This does not rule out native/Chrome coalescing before DOM
dispatch. A trusted DOM flag cannot discriminate these input drivers: the
saved setup events from CDP are themselves trusted.

## Narrow observation change, ready for a separate authorized fixture

Preserve production handlers, owner/focus/profile checks, bindings, sensitivity
and clocks. Add a read-only handoff timeline to a **fresh caller**, leaving all
frozen callers unchanged. Run-local `observe-handoff.cjs` implements the DOM
portion and has offline controls. It is a proposal, not installed production
code or proof of native delivery.

1. Install early WINDOW capture listeners before input wiring. Append sequence,
   event type, `event.timeStamp`, receipt `performance.now()`, `timeOrigin`,
   screen/client coordinates, movement, buttons, trust, target, focus and exact
   lock element. Record DOCUMENT `pointerlockchange/error` with the same clock
   and sequence, including null unlocks. Preserve raw samples before assertions;
   expose bounded-buffer drops and reject an incomplete observation window.
2. Give the acquisition and each native action an ID. Append page markers
   around acquisition dispatch and native command, including a fresh marker
   **after the immediate-before census**. Save host monotonic start/end around
   the actual native command, its raw receipt, and read-only root-pointer query
   replies immediately adjacent to delivery. Do not remove any census or
   substitute pointer location for ownership. If page markers require a hook,
   that future helper change needs exact ownership and normal code gates.
3. Retain a passive native event stream across acquisition through delivery,
   with server time, device/event kind, core root coordinates and raw relative
   motion when available, plus the XTest request ordering/sequence where the
   instrumentation can actually supply it. Preserve raw query/event replies
   and record unsupported fields as missing. Root-pointer snapshots alone can
   miss an out-and-back recenter; DOM receipt time alone cannot establish
   native generation time. Calibrate host/page clock correspondence with
   bracketed observations and retain the uncertainty, rather than inventing
   exact ordering across clocks.

The specific question becomes: was the excess generated before the requested
native command, was there a native recenter/core move without corresponding
raw physical movement, or does the oversized movement appear only in Chrome's
DOM translation? Separate pre-command dispatch from dispatch after a command,
but do **not** call the latter command-caused without generation/order evidence.
If native event lineage is unavailable, the answer stays UNKNOWN. No arithmetic
subtraction of the residual is an input correction.

Offline controls show the proposed observer records an authored pre-command
event, marker, lock transition, post-marker event and coordinates without
consuming or changing either movement. They also check overflow reporting and
exact listener removal. These controls do not establish OS behavior, real
event trust, native delivery or game aiming acceptance. A future real native
fixture must validate delivery separately and preserve both first valid motion
and anomalous motion observations. No such run is authorized or claimed here.

## Validation and publication scope

The 19 retained/source/authored checks pass. The unchanged maintained helper's
69 self-contained controls also pass in this task. Documentation references,
source pins and own-path diff checks are recorded in the evidence directory.
There are no maintained code changes, hence no new physical FULL was required
or run. The earlier helper's successful FULL remains preserved, not re-earned.
Foreign WIP was retained. Box ID/state/expiry/stop receipt are all null. This
worker never signalled a guardian. ROOT's08:13:13 board announcement records
the verified handoff from historical3167903/08:35Z to
3370277/start201240116, expiring11:12:42.043Z, before retiring the old monitor
with zero worker signals. Historical fixture receipts retain their original
guardian identity. Ownership is released on the board after explicit
own-document commit and immediate strict pull/push.
