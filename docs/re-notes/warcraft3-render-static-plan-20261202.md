# Warcraft III: next Single Player compatibility boundary, 2 December 2026

Static review only; evidence: `scratch/runs/20261202-warcraft3-render-static-plan/`.
Original-game disassembly and guest input are considered solely to determine
the Windows 98 emulator behavior needed by the unmodified game. No game,
emulator, browser, build, replay, profile, dependency install or worker was run.
Existing disassembly was sufficient; no new binary disassembly was needed.

**Choose ONE next assignment: establish completion of the owner-thread
WM_NCHITTEST delivery/return and the following ordinary button delivery.**
This is the earliest remaining *unwitnessed compatibility behavior*, not a
proved new emulator defect. The available results do not establish another
missing API or rendering operation that can honestly be named as the cause
of the failed Single Player transition. A rendering repair now would be
speculative. First useful Single Player frame remains unqualified.

## Evidence order and corrections

| Completed result | Established fact | Limit / supersession |
|---|---|---|
| [Current execution:21](warcraft3-current-gameplay-20261202.md#L21), [control87:15](warcraft3-control87-20261202.md#L15), [ismbcspace:57](warcraft3-ismbcspace-20261202.md#L57) | `_clearfp`, `_control87`, then `_ismbcspace` startup gaps were implemented and exercised. | These are completed startup repairs, not the next missing API. The excluded GetCaps-module runs and post-null S9500 remain inadmissible. |
| [Receiver:51](warcraft3-singleplayer-receiver-20261202.md#L51) | CancelPanel and CancelButton lookups miss; helper returns zero; original `0x6f2e9508` passes that receiver to `0x6f013090`, which calls through zero at `0x6f0130ad`. | Explains the old null's immediate origin, not why parsing stopped. |
| [Frame construction:75](warcraft3-frame-construction-20261202.md#L75), [CRT float:34](warcraft3-crt-float-20261202.md#L34) | Missing `%f` caused distinct font sizes to alias; published floating-format repair restored output and double-argument advancement. | The original still reached the null; the observed font key was `Fonts\FRIZQT__.TTF-0-0.025000`, and font construction returned nonzero. No demonstrated font-to-child-loss causality. |
| [First-frame:56](warcraft3-first-frame-failure-20261202.md#L56) | Text and Profile loaders return nonzero objects; callback `0x6f010880` is `mov eax,1; ret 8`. Parent walks end at intentional complemented sentinels. | Corrects the CRT-float report's destruction interpretation. Root post-load callback never returned in that failed trace. |
| [Child-list:129](warcraft3-child-list-20261202.md#L129), [repair:156](warcraft3-child-list-20261202.md#L156) | Equal `StandardTitleTextTemplate` strings compared as -101 across nonadjacent backing pages; public regression reproduced it. Published `c5b6562c7` fixes byte translation. | Repaired diagnostic compares equal, inheritance returns one and root parsing reaches its closing brace. Complete live child registration and mission behavior were not qualified. |
| [Latest ordinary result:181](warcraft3-child-list-20261202.md#L181) | Repaired `ordinary10` finishes 9000 batches, exit 0, no null; three PNG hashes match and the author reviewed an unchanged main menu. | No Single Player activation. Scheduled inputs and host dequeue are weaker than guest dispatch/return evidence. |

The latest child-list result is more informative than the older receiver,
formatter and loader results. Its module is named SHA-256
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`;
this review did not execute it or identify today's shared build with it.

The retained `scratch/runs/20261202-warcraft3-child-list/ordinary10.log:153–165`
records two dequeued mouse moves, then at 7560 a dequeued `0x84` with
`lParam=0x00710222`, HWND `0x10001`. It subsequently records scheduled up and
S down/up, but **no further `check_input` dequeue rows** before final state.
The final PC `0x00dddacb` is only a sample. Existing
`mss-final-pc.txt:50` identifies the corresponding original Miles instruction
`0x21112acb`; it cannot establish a lock owner, a wait cycle, or an audio defect.
No images were re-reviewed here; image identity and scene description above
are explicitly the completed author's result plus retained metadata.

## Maintained path and the one selected boundary

The current CLI calls the maintained renderer for scheduled mouse down/up
([test/run.js:11588](../../test/run.js#L11588)). In the ordinary client branch,
the renderer queues `WM_NCHITTEST`, then queues the button message
([renderer-input.js:2662](../../lib/renderer-input.js#L2662)). Both go through
`_dispatchMouseEvent`, which appends to `inputQueue` and wakes the message
wait ([renderer-input.js:1598](../../lib/renderer-input.js#L1598),
[enqueue:1631](../../lib/renderer-input.js#L1631)). Its successful return means
queued, not that the guest WndProc returned. `takeInput` removes an event at
[4198](../../lib/renderer-input.js#L4198); its hover/release barriers are at
[4183](../../lib/renderer-input.js#L4183). The last observed dequeue was the
hit test, not a held button-up, so a release-hold explanation lacks evidence.

The separately named `hittest_sync` export invokes only
`$defwndproc_do_nchittest`, **not the original guest WndProc**
([13-exports.wat:2088](../../src/13-exports.wat#L2088)). Thus host geometry
classification is not proof of guest hit-test completion. The current
PeekMessage implementation fetches and caches hardware input at
[09a5-handlers-window.wat:6378](../../src/09a5-handlers-window.wat#L6378),
applies filters at [6413](../../src/09a5-handlers-window.wat#L6413), and returns
an admitted message at [6457](../../src/09a5-handlers-window.wat#L6457).
The existing input-dispatch tracer observes DispatchMessage entry at
[test/run.js:3628](../../test/run.js#L3628); it does not prove WndProc return
or causal correlation ([input-consumption-trace.js:83](../../test/input-consumption-trace.js#L83)).

**Concrete candidate:** preserve the complete guest hit-test transaction and
its return-dependent button delivery on the owning thread. Current code
supplies a queued `0x84` independently of a DefWindowProc-only classification.
Whether that distinction actually prevents this game's transition is unknown.
The log does not show whether PeekMessage returned the hit test, whether
DispatchMessage entered/returned, or whether the application stopped pumping
elsewhere. Do not equate absence of later dequeue rows with a proven hung
WndProc, and do not implement a synchronous-send change from this review alone.

The maintained sparse `strncmp` repair is present at
[09a6-handlers-crt.wat:502](../../src/09a6-handlers-crt.wat#L502), using a guest
translation for each byte. CRT `%f` support is present at
[12-wsprintf.wat:411](../../src/12-wsprintf.wat#L411). Neither should be redone.

## Original rendering route versus today's implementation

The original indexed-array draw identified at Game.dll `0x6f0c1977` supplies
36-byte vertices: position +0, normal +12, RGBA bytes +24, UV floats +28,
then `glDrawElements(..., GL_UNSIGNED_SHORT, indices)`
([game note:504](warcraft3-demo.md#L504)). This is an original-VA identification
from existing disassembly, not a new hit observed in `ordinary10`. The game
imports client-array drawing, with no imported immediate-mode vertex API
([game note:894](warcraft3-demo.md#L894)). Internal primitive assembly does
not imply the original calls `glBegin`.

Today's GL handler forwards the opcode into `$gl_wat_encode_call`
([09a8b:361](../../src/09a8b-handlers-opengl.wat#L361)). WAT state interception
is at [encoder:1279](../../src/09a8c-gl-encoder.wat#L1279).
DrawElements opcode 102 gathers indices and array elements, then finishes
the primitive at [state:1270](../../src/09a8e-gl-state.wat#L1270) through
[1305](../../src/09a8e-gl-state.wat#L1305); the component reader is
[841](../../src/09a8e-gl-state.wat#L841), assembly starts at
[encoder:523](../../src/09a8c-gl-encoder.wat#L523).
The old note's JS `Encoder._arrayElement` description is historical and
must not be treated as today's sole draw path.

Warcraft presents using **wglSwapLayerBuffers**, explicitly handled at
[09a8b:371](../../src/09a8b-handlers-opengl.wat#L371), mapped to opcode 55.
The software path first tries `$glg_swap`; otherwise it copies software back
to front and calls `$glg_after_sw_swap`
([raster:2083](../../src/09a8g-gl-raster.wat#L2083)). GPS can present an executor
front ([GPS:2193](../../src/09a8gt-gl-gps.wat#L2193)) or upload/present a
software front ([GPS:2218](../../src/09a8gt-gl-gps.wat#L2218)). Therefore
`ordinary10.log:167`'s GPS `draws=0`, `declines=20027`, `uploads=9`, `frames=10`
does not mean the original issued zero GL draws or that a missing GPU draw
opcode is the blocker. An unchanged displayed menu can be a retained front.
No present/texture/palette change is selected by this evidence.

## Bounded next assignment and focused test plan

Assign only **Single Player hit-test-to-button delivery/return**, from a fresh
current-source admission. This plan is for a later explicitly authorized
runtime task; none of these executions occurred in this static review.

1. Retain the completed `ordinary10` exact ordinary input and configuration
   as the comparison recipe; verify the current registered media and compiled
   source independently. Do not execute excluded modules, S9500, old endpoints
   or an assumed historical binary. Use no guest-state patches or forced calls.
2. One fresh diagnostic scope: at most 9000 batches / 900 seconds, normal
   software GL/GPS, cooperative threads, seed 12189, 20000-block batches,
   default service clock. Keep the existing 7500/7520 moves, 7560/7600 down/up
   and 7900/7920 S pair. Collect existing `--trace-input` and
   `--trace-input-dispatch` observations in 7480..8050, plus bounded existing
   API/stack tracing for PeekMessage/GetMessage/DispatchMessage. Verify trace
   coverage rather than borrowing the predecessor's late 8500 window.
3. Identify the actual owning thread and original WndProc (the completed log
   reports executable `0x0040d010`). Pair entry and return for the `0x84`
   transaction and the first following `0x201`/`0x202`; preserve message
   fields, filter/remove flags, return address/result and pending input.
   Use bounded existing instruction/stack observation if needed, not synthetic
   dispatch. Also observe whether original root loader/post-load
   `0x6f0af140` / `0x6f2ea070` is reached; no hit must remain a valid outcome.
4. Stop at the first demonstrated uncompleted boundary or explicit failure.
   If hit-test returns and button delivery completes, this candidate is
   falsified: report the actual last completed boundary without broadening
   into audio, allocation or GL repairs. If a violated public contract is
   demonstrated, make one original-free public PE regression for that exact
   behavior (owning thread, message order, filter behavior, return/stack
   preservation and no duplicate button delivery). Then consider one generic
   repair and its focused tests; a hypothesis alone authorizes no code fix.
5. Any later repair needs the required full locked build and focused tests,
   then one fresh ordinary uninstrumented confirmation with normal input.
   Review a changed Single Player screen and its response; a first mission
   frame requires reaching and viewing its own HUD/world. Exit 0, a loader
   callback, GPS frame count or main-menu PNG alone cannot qualify it.

Existing `test/test-getmessage-hardware-input-filter.cjs`,
`test/test-input-consumption-state.js`, `test/test-strncmp-sparse.cjs` and
`test/test-crt-float-format.js` are relevant regression entry points for the
later worker; none was run here. There is no perf, S/A/C/R, WARP or quiet-box
assignment hidden in this plan. Automatic review rejection closes the rejected
action without retry, rephrasing or another route.

## Provenance and review limits

The run records exact review Git, relevant current dirty binary diff, source
hashes and the owned new-file patch. Source citations refer to the inspected
shared worktree; they do not prove these dirty files were loaded by earlier
runs. Evidence citations identify the predecessor's actual run. No source tree,
game media, module, image or capture bundle was copied. Only documentation and
small review evidence were written. Box ID/state/expiry/create/delete/stop
receipt are all null. No deployment, automatic rejection, or game-state change
occurred. Result metadata is written last after documentation publication.
