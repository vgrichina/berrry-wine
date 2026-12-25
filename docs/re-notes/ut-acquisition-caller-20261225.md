# UT acquisition caller: measured target guard and offline correction

The fresh run-local acquisition caller now derives its click from the actual
constructed renderer and DOM content rectangle, verifies that the point hits
the wired canvas, and saves raw layout, native-owner censuses and command
receipts before checking their outcomes. **23 actual-path offline cases pass**,
including moved/scaled canvas positives and wrong/stale target, focus, listener,
predicate and scale negatives. No new browser or native fixture was launched.
The historical reason the click hit HTML, and native first-motion causality,
remain **UNKNOWN**.

This is Windows 98 emulator input compatibility inside a test browser. The
correction is an ignored investigation caller, not a production input change.
Evidence is [the fresh run](../../scratch/runs/P1-P2-ut-acquisition-caller-20261225/RECOVERY.md).
The [closed predecessor](ut-handoff-after-memory-stop-20261225.md) and all older
scopes remain read-only and permanently closed.

## Source-supported diagnosis and its boundary

The predecessor's `fixture.cjs:38` sends
`page.mouse.click(300,300,{delay:120})` without saving a bounding rectangle or
checking `document.elementFromPoint`. Its actual raw DOWN/UP both target HTML,
at client `(300,300)` and screen `(310,310)`. Pointer lock stays null, DirectInput
and FIFO remain empty, and native movement commands total zero. The active
canvas at the before marker does not establish a hit target.

Published `lib/browser-input.js:929` installs acquisition on
`canvas.onmousedown`. An HTML-targeted event does not traverse that handler.
Its request path at line251 requires the production relative predicate;
lines31 and78 select the content rectangle and active relative app. Published
`lib/renderer-input.js:1374` additionally requires exclusive presentation and
an in-bounds mapped point. These source facts explain why the observed HTML
click cannot establish the intended canvas acquisition. They establish the
caller's missing target guard; they do **not** establish why the historical
canvas failed to receive the click.

The old declared CSS (`left:40px; top:120px; width:640px; height:480px`) would
contain `(300,300)` if it were the live layout. A stylesheet declaration is
not a saved layout observation. No missing rectangle, scroll, browser chrome
offset, focus transition, renderer side effect or scaling factor is guessed.
The old raw root queries both report `(640,512)`. They do not authenticate a
CSS-to-root transform, exclude an out-and-back warp, or identify native event
generation. The native disk monitor's recorded 09:29:35.275Z reading
5996453888 bytes and ensuing SIGTERM remain the predecessor's recorded disk
termination; no alternative cause is attributed. Its desktop final join is
still missing.

## Fresh caller behavior

[acquisition.cjs](../../scratch/runs/P1-P2-ut-acquisition-caller-20261225/acquisition.cjs)
contains the shared game-free constructor, reader and one-shot driver.
`constructFixture` invokes the complete published `Win98Renderer` constructor,
sets authored Wasm-shaped exports, and computes the production exclusive view.
No Wasm module or guest runs. `installReader` installs early WINDOW observation
before calling the actual `wireCanvasInput` once, then retains the installed
handler and policy references. A prewired page is refused.

The reader records current canvas identity/connectivity, constructor identity,
listener identity, focus/visibility/active element, pointer lock, CSS box and
content box, backing dimensions, viewport/DPR/visual viewport, browser window
coordinates, the guest/logical/mapped/client points, `elementFromPoint` result,
active app intent and the actual production relative predicate. The content
mapping follows production object-fit containment. CSS backing scale and DPR2
are supported by CSS-coordinate commands; unsupported visual zoom/offset and
CSS transforms are refused.

Before a command, two independently saved maintained native-owner censuses
must agree on the selected target, native geometry, focus and ancestry; two
raw DOM reads must agree on layout/target/focus/scale. The root pointer query is
saved separately. Acquisition still uses the installed Puppeteer CDP mouse
class, with measured CSS viewport coordinates. Native root/window coordinates
are retained as distinct observations: there is no guessed conversion using
`screenX`, browser chrome, DPR or X11 origin. After command settlement, raw
command result, DOM state and native census are retained before requiring
actual canvas lock and continued focus/ownership.

Each page is consumed on its first call, including failure. The 23 second-call
controls refuse before another census, query, evaluation or command. No old
endpoint was contacted. The driver preserves early mouse and lock events,
including timestamps, trust, target, client/screen coordinates and all deltas.
Its bounded observer explicitly fails on overflow and retains its earliest
rows; it never replaces or subtracts requested movement. Native generation,
device identity, XTest request ordering and recenter lineage remain UNKNOWN.

## Authority and controls

The source base is published
`8f875050e13c4653f9876cca47455107c0f18b41`, equal to `origin/main` at
qualification. `source-authority.json` records its tree identity, complete tree
metadata digest and every frontend/helper pin. All nine classic browser
scripts execute from authenticated Git objects in one fresh VM context. That
includes the entire constructor, production input installation and predicate,
not extracted substitutes. Published renderer input is `18f3f998…`; physical
ROOT input `550f297a…` is excluded and unchanged. No fingerprint override or WIP
adoption occurs.

The actual current Git HTTP handler passes nine byte-exact response controls,
plus unregistered path, query-suffixed path, traversal and wrong-object-hash
refusals. Those are Node HTTP requests, not browser/native runtime evidence.
The maintained native helper's real parser/collector/selector executes against
authored complete X11 command replies. The installed `CdpMouse` executes against
a recording transport with authored DOM hit routing. DOM layout, focus, native
window replies, trusted-event flags and lock grants in these controls are
explicitly authored, not browser observations.

The four positive acquisition cases are the ordinary target, a moved canvas,
CSS scaling with DPR2, and object-fit letterboxing. Nineteen negatives cover
HTML/stale targets, DOM/native focus or identity failures, layout/scale changes,
listener/policy replacement, production predicate/app opt-out, untrusted
delivery, failed root query, failed evidence sink, command failure and
post-delivery native focus change. Every pre-delivery refusal sends zero CDP
commands; delivery failures preserve their command receipts and are terminal.
An additional old-fixed-point control produces HTML DOWN/UP and null lock in
a deliberately moved **authored** layout; this demonstrates the guard defect
without inventing historical geometry.

For all four positives, `(4,3)`, `(330,62)`, `(-8,-5)` and `(7,4)` are retained
in the early observer and preserved exactly through the production immediate
DirectInput accumulator and FIFO. The acquisition UP is observed before the
production propagation stop. Raw movement receipts precede assertions.
The 69 maintained native-window controls and both production browser
relative-lock/latch suites also pass against published input bytes. A first
development harness failed because cross-VM array prototypes differed inside
the native helper's strict assertions; the helper is now compiled from the
same authenticated source in the Node realm. The failure receipt is retained;
only the later qualified suites are accepted.

## Runtime and closeout

The optional native fixture was not started. The saved initial disk reading
is 5998391296 bytes, below its mandatory 6000000000-byte admission floor; no
admission queue, lease, browser, native supervisor or runtime endpoint was
created. H3 and Elasto's terminal scopes/order remain unchanged. No actual
browser geometry, real lock acquisition, native handoff, first-motion cause,
gameplay or completion is newly qualified. No full build was required or
claimed for this report-only tracked change.

`qualification.json`, `latest-controls.json`, the referenced unique control
directory, `HTTP-controls.json`, raw JSONL streams, frozen-input checks and
`artifact-manifest.json` are the evidence entry points. All focused child waits
and terminal absence are recorded. The report's local links are checked before
publication; only this report is committed by explicit path and immediately
strict-pulled/pushed. `result.json` is written last. No capture, WARP, benchmark,
deployment, manual disk recovery or source/WIP edit occurred. ROOT guardian
3370277/start201240116 (expiry11:12:42.043Z) and the watchdog were untouched.
Box ID, state, expiry and stop receipt are all null. Ownership is released and
this worker stops after publication and evidence closure.
