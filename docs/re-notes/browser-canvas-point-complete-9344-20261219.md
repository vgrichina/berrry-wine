# CanvasPoint5604 completion attempt, 2026-12-19

Owner1039 requested completion of released5604's coordinate helper. This is
browser coordinate conversion into an authored Windows98 guest fixture, not
real user input capture or modification of an original game. Work stayed on
the main checkout. Foreign dirty files and held actions were preserved.

The implementation remains **uncommitted WIP** because the required actual
browser/guest proof is unmet. No commit, pull, push, or fixture-only adoption
was performed by this task.

Changes retained:

- `tools/browser-canvas-point.cjs` converts explicit client, CSS canvas,
  backing, and guest spaces through current contain/presentation geometry and
  the public renderer mapper. Reviews reject hidden, covered, outside,
  pointer-locked, singular, replaced, and stale geometry. The inverse permits
  at most one integer guest pixel of roundtrip error. Reviewed requests are
  copied to prevent caller mutation.
- `tools/web-input-probe.js` uses the helper for mouse, touch and fractional
  canvas actions. Touch reviews now remain alive through dispatch. The
  browser close, guest cleanup, launch and main-finally seams are byte-equal
  to canonical source; CDP validation and dispatch remain separate commands.
- The inherited test is now `test/test-browser-canvas-point.js`, discovered
  in the normal unit tier. Its authored PE and optional `--live` check remain
  separate from its default pure controls. Live deadlines still use
  `CANVAS_POINT_OUT`, `CANVAS_POINT_PRIMARY`, and `CANVAS_POINT_DEADLINE`, with
  fixed 90s primary and 20s cleanup limits and 15s Chrome startup timeout.

Evidence: `scratch/runs/canvas-point-complete-9344-20261219/`.
Source was canonical Git `fbe4595be568a68afa392423b8ee69fedd7a0817` plus
the three owned implementation files, via the existing Git source-view helper.
Current HEAD at build/live time was
`d83893b9cefe6c019eeb2b8e92bb1f3f5ff0f9de`; its additional commit changed
documentation only. Git plus the retained owned patches is the recovery recipe;
no source-tree archive was created.

Results:

- 39 authored geometry/actual pure DOM bridge controls passed, including every
  coordinate space, contain/fill, DPR, noncenter positioning, presentation
  viewport, desktop mapping, stale resize/replacement/backing/DPR/transform,
  covered/hidden/invalid points, request mutation and guard disposal.
- Seven geometry mutants/exact old consumer reversion were rejected. Seven
  focused coordinate/input/cleanup suites passed. Unit discovery and the
  focused owned loader-caller check passed.
- An auxiliary global loader-caller check reported two existing canonical
  MIDI test call sites (`test-midi-sysex-transport.js:70` and
  `test-node-midi-sysex.js:88`). That negative is retained; these files were
  not edited. This check is not a full-build gate.
- After Win9336's explicit HEAVY-CLOSED, the Node24 full build passed all
  53 real gates and its budget under `/tmp/wine-build.lock`, using
  `WINE_SKIP_COMBINED_WAT=1` only. No gate was disabled.
- Exactly one fresh authored browser attempt ran under the build lock and
  emulator slots 1+2, with a new private profile and ephemeral loopback port.
  Chrome startup timed out waiting 15000ms for its WS endpoint, before a
  Browser/page was returned. HTTP responses, guest Workers and delivered
  input were all zero. Startup cause is unknown. The native scope exited 1
  after approximately 20.24s, with both outer streams at EOF and no tracked
  leaks. This does not establish individual Chrome process exit/pipe EOF.

Real guest delivered-point, normal Stop, memory release and Worker retirement
remain unproven. The failed scope is permanently closed; no old endpoint was
contacted, no retry or timeout inflation occurred, and no original game ran.
No Boat box was created: box ID/state/expiry/stop receipt are all null.

## P0 follow-up, 2026-12-20

The original failed scope above remains closed. A new [session-bus diagnosis and authored browser check](browser-session-bus-startup-20261220.md) removed the host startup delay without increasing the15s timeout. Actual delivered231,173, no-input stale/covered controls, normal Stop/memory/Worker joins/browser EOF and full locked build now pass in scratch/runs/P0-canvas-env-fixed-20261220. The existing helper/test/probe changes can be landed from this fresh proof; this does not establish any original game release or performance result.
