# Caesar III construction cancellation and occupied-house inspection, 2026-12-02

**One ordinary route has documentary support: right-click the blank sidebar
to cancel construction, then right-click a visibly occupied house. Its success
on current main remains unknown. No concrete emulator defect is established.**

This was CPU-light static Windows 98 emulator compatibility engineering. No
game, browser, controller, replay, build, profiling, downloads or new disassembly
ran. Evidence and input identities are retained in
`scratch/runs/20261202-caesar3-cancel-inspection-static/`. This task did not
contact the closed preceding process or send signals.

## Facts and support

- The installed original [readme](../../test/binaries/candidates/caesar-3-demo/installed/readme.txt),
  lines 61–65, distinguishes a structure preview at an allowed construction
  location from a red diamond at a forbidden location. Lines 102–106 say
  right-clicking a building or landscape opens information, including house
  evolution needs. Thus bare terrain is an information target, not a uniquely
  supported place to cancel a tool.
- Original `test/binaries/candidates/caesar-3-demo/installed/c3.eng` contains
  the NUL-terminated ASCII string `Right click to cancel` at file offset
  `0x255a`. This supports the intended gesture, but does not identify a UI
  region or prove that a particular runtime input reached its game handler.
- [The established game note](caesar3-demo.md), section **Protected city,
  staffed Senate, and population 148**, explicitly records blank-sidebar
  right-click cancellation and warns that bare map terrain opens another
  panel. The same section records an actual Large tent panel with 28
  occupants and a local-market requirement. The sidebar advice is also in
  committed HEAD `780bb27ffa922242923265679c446ad939b195ff` (lines 341–344),
  independent of the shared note's present uncommitted additions. Its example
  `(740,750)` belongs to that historical browser route and is outside the
  latest 800×600 guest screen; it must not be copied as a current target.
  The old captures/run directory are unavailable here, so this is historical
  documented evidence, not a new inspection or current-main qualification.
- [Normal water inspection](caesar3-normal-water-inspection-20261202.md)
  selected Normal explicitly, then observed red markers and no Well/house
  panels after clear-terrain cancellation. It correctly leaves cancellation
  uncertain. [Well water service](caesar3-well-water-service-20261202.md)
  records Escape opening **Leave the Roman Empire?**; Escape is not a
  supported cancellation action for this demo route.

The latest retained run,
`scratch/runs/20261202-caesar3-occupied-housing-water/`, was read directly:

- `result.json` and `capture-review.json` report two tents, population 10,
  treasury 1980, February 500 BC, and no house information panel. I personally
  viewed its retained `occupied-housing.png` in place: it shows tents and a
  red placement marker. It contains no readable occupants/needs/service
  panel. The removed full frames were not available for this review.
- `commands.ndjson.gz` records `rclick:385:472` queued at batch 5030, a
  100-batch step to 5130, and a capture. `request-2.json` contains this one
  right-click. It does not contain a blank-sidebar cancellation. The run's
  `result.json` says packet 3 proposing that cancellation was refused by its
  local closed-scope guard before submission. This was a lifecycle guard,
  not an automatic review rejection; no retry is justified by that packet.
- `failure-audit.json` reports 76 matched commands/replies, balanced input,
  one atomic right-click, no explicit quit ACK and no stdin end. The retained
  `game/receipt.json` reports supervisor SIGTERM and `leaked:false`; the CLI
  closed 0 with both EOFs. Deadline/disk guards did not trigger. Signal sender
  and cause remain unknown. Exit 0 does not establish explicit-quit success
  or construction cancellation.

## Source boundary and hypotheses

Current [CLI input handling](../../test/run.js), lines 11591–11594, implements
`rclick` by calling renderer down and up for button 2 consecutively. Current
[renderer input](../../lib/renderer-input.js), `_mouseMaskForButton`, maps 2
to `MK_RBUTTON`; its down/up paths update the held state, queue DirectInput
edges, and have Win32 right-button message delivery branches. This establishes
an implemented right-button path, not its delivery to this game's consumer in
the retained run.

The earlier separated `di-mousedown:2` / `di-mouseup:2` experiments are not
equivalent to that full renderer route: `test/run.js:11192–11216` updates the
physical/async masks and DirectInput queue/signal without calling the renderer
down/up methods or their Win32 message delivery. Button 2 itself is correctly
mapped to right, not middle. Neither those experiments nor an atomic `rclick`
ACK prove that the guest sampled a held right button or consumed a matching
Win32 message. A polling/timing issue is a hypothesis; there is no consumer
trace here to promote it to a missing emulator behavior.

Persistent placement mode could explain the red footprint, but the marker
alone does not prove that state. It could also coexist with an input-delivery
or target-selection problem. Visible tents and a purchased Well establish no
water service, needs resolution or evolution. No production repair follows
from this evidence.

## One bounded next action

In a separately authorized **single fresh ordinary run**, reach the first
assignment's visibly occupied housing using the established route. From its
current full guest screen, identify an empty part of the sidebar inside the
guest boundary and right-click it once using the full ordinary renderer
gesture. Do not copy the historical sidebar coordinate, use Escape, or target
bare map terrain for cancellation. Move onto clear map terrain and review
whether the placement preview has disappeared; only if that check supports
cancellation, right-click one occupied house selected from that current
screen, once. Stop on ambiguity or process closure without repeating inputs.

**Observable success:** the reviewed screen loses its placement preview and
the next reviewed native house panel identifies a dwelling with a positive
occupant count and readable current needs/status. Record the panel's actual
text; do not infer water receipt from appearance. Failure to obtain those
observables leaves cancellation/inspection unknown and is not by itself a
diagnosed emulator defect. This proposal was not executed in this task.

Only this note is published. Static checks verify cited files, the original
cancel string, retained capture identities and the logged input sequence;
no runtime tests or build are appropriate to this documentation-only task.
No Boat box was created: ID, state, expiry, create/delete time and stop receipt
are all null. Evidence `result.json` is written last, then ownership is released
and this single-task worker stops.
