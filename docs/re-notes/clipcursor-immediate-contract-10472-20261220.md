# Immediate ClipCursor fixture geometry — 10472, 2026-12-20

The original fixture reproduces **114 failures / 57 cases / 627 public calls**.
This is a fixture geometry/oracle error, not demonstrated evidence that production
SetCursorPos must accept negative positions on this configured desktop. Work is
synthetic emulated Windows pointer compatibility only; no actual OS input capture,
security investigation, Wine, game run, or production modification.

## Contract and actual producer

[ClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor)
confines to an area on the screen; NULL permits movement anywhere on the screen.
[SetCursorPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcursorpos)
accepts signed screen coordinates and adjusts them to confinement.
[GetClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclipcursor)
returns screen dimensions when unconfined. Microsoft's
[virtual-screen explanation](https://learn.microsoft.com/en-us/windows/win32/gdi/the-virtual-screen)
ties negative screen positions to monitors arranged left/above the primary origin.
Signed arguments alone do not configure such a monitor.

bootRenderHarness defaults to a 640×480 canvas, one screen at (0,0). Production
lib/host-imports.js get_screen_size reads that canvas. There is no monitor-origin
input here. The repaired test explicitly fixes width/height and verifies public
GetClipCursor(NULL-released) returns [0,0,640,480]. No display mode is installed.

The resolved public thunk reaches handle_SetCursorPos in
src/09a5b-handlers-window-late.wat: signed full-width arguments are normalized
against screen_metric_w/h, then clip_cursor_clamp runs, then
lib/host-window.js set_mouse_position forwards to renderer.setMousePosition.
Thus (-27,5) becomes (0,5) **before** the host's packed observer. GetCursorPos's
cursor_screen_pos separately applies screen/clip bounds; its result alone cannot
prove the producer moved immediately. ClipCursor publishes its synchronous Worker
barrier, reads all four mapped LONGs, stores the clip tuple, samples the host point
and immediately calls the host setter if clipping changes it. NULL clears active
state. GetClipCursor snapshots the tuple or reports current screen dimensions.

Relevant existing project contracts read: docs/messages.md, docs/mouse-model-audit.md,
docs/re-notes/setcursorpos-api-batch-20261212.md,
docs/re-notes/cursor-pos-shared-output-20261204.md,
docs/re-notes/cursor-confinement-release-contract-20261204.md. The signed-request
normalization note explicitly distinguishes supported single-screen policy from
measured historical Windows parity. No screen clamp was removed.

## Faithful repair and retained distinctions

Keep all 19 original interior/edge/corner/outside/excluded-right-bottom cases
for each original rectangle shape. Translate [-200,-140,-100,-80] by (+600,+440)
and [-20,-15,30,25] by (+240,+200), so these behavior cases are actually on the
declared screen. Add [0,0,50,40] to retain negative signed requests at screen
edges, and seven explicit signed requests including (-27,5), INT_MIN and
16-bit rollover. Expected setup follows the declared [0,640)×[0,480) geometry;
expected clip boundaries remain authored independently. No failing assertion
family was deleted and no observed output supplies the oracle. Negative RECT
LONG marshalling remains exercised by the unchanged mapping fixture; this is
not a claim that off-screen RECT intersection or a negative virtual monitor
has been implemented or qualified.

The final fixture has **76 cases / 1841 public calls**, retaining ABI/register/
flags/error/capture/cursor/stack/POINT/RECT canaries. It now checks the renderer's
physical emulated point before any GetCursorPos observer, queued/physical-key
state preservation, exact active/released GetClipCursor, later clipped API and
relative moves, replacement of an active rectangle, and NULL release without
movement followed by ordinary unclipped moves. The new test-*.js entrypoint
is discovered in the unit tier; .cjs remains the shared extraWat helper used by
the unchanged Worker fixture.

## Verification and limits

Node 24.18.1; all runs bounded and sequential within each group. Final full
fixture passes both current-tree RAM modes: normal
0ada1e4d819f0051d91d25ba87dc84b346b0414a6ee0f0c32fe5c1b238635aaf; compat
d36881b736424c113f7e3ce7fdbee6750ea177108d2b9d1c781239a2625fbc1b. These
include unadopted shared-tree WIP and are not rebuilt canonical artifacts.
Mapping passes both RAM modes: 402 calls, 225 controls, 1290 split checks.
Actual Worker publication passes both RAM modes: 22 cases, FIFO, ownership,
ABI and intended transport-failure controls. Its existing negative-RECT
compatibility observations are preserved, not reinterpreted as monitor parity.

Both existing canonical normal (9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11)
and compat (bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69)
pass public ClipCursor 2617, SetCursorPos 24810, SetCursor 13177, SetCapture 3162,
ReleaseCapture 4771, SetFocus 6579 and SetActiveWindow 7778 checks. Canonical
process-retirement and stale-capture retarget neighbors pass both modes.
Mouse capture retirement (six lifecycle modes × two buttons) also passes both
canonical modules via a private RAM compile selector returning those unchanged
module bytes. Screen-clamp/display-mode and thread-owned capture/WM_CAPTURECHANGED
neighbors pass both RAM harness modes.

Four private RAM producer fault controls reach behavioral assertions: omitted
active setter is caught at 37 preobserver immediate points; (+17,+23) wrong-space
setter at 33; unrelated [10,20,20,30] clip at 37; ignored renderer clip at all
76 later-relative producer points. No setup/compile failure counts as detection.
Syntax, no-Python, scratch-dependency and discovered-unit checks pass.

Primary wording explicitly covers subsequent movement; it does not explicitly
state timing when a new clip excludes the existing point. The immediate check
is retained as an existing project invariant, not asserted as newly established
Windows parity. **One precise real-Windows probe requested**, Telegram API
accepted message 6876 (owner read status unknown): on a single 640×480 monitor,
save old GetClipCursor, ClipCursor(NULL), SetCursorPos(240,160), GetCursorPos,
ClipCursor({100,80,200,140}), immediately GetCursorPos and GetClipCursor without
pumping messages/other pointer movement, then ClipCursor(NULL), query again,
and restore the old RECT. Retain raw BOOL/POINT/RECT and OS version. Does the
immediate point become (199,139)? No additional reference/parity is invented.

Known /home free space is below the required 1.5 GB floor. No capacity poll,
cleanup, reservation, full build, commit, pull/push or run allocation was made.
Own three-file WIP is uncommitted; safe applicable publication remains pending.
Conditional scratch/runs/clipcursor-immediate-contract-10472-20261220/result.json
is deliberately absent, not a fabricated completion receipt. Exact scoped Git
diff/new-file patches and relevant unadopted source differences are retained in
the session. All peer WIP, originals, holds, donors, recovery and UT proofs
remain unadopted. No source views, persistent module copies, Python, workers,
boxes, deployment or generic observer/custody framework. Box ID/state/expiry/
stop receipt are all null.
