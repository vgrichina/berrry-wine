# DX-Ball: one ordinary browser serve and first brick response

One fresh default browser run of registered `dxball` on published main
`5e666c20adac0dd652abd53787dce185d1752be6` reached the first level through
ordinary title and instructions clicks. One subsequent trusted left click
released the ball, which visibly rose from the stationary paddle and removed
one brick. The controller stopped on that first response. No emulator blocker
reproduced; no production code or maintained fixture test changed.

This extends the earlier 3988 paddle-only evidence. The shipped README says
left mouse releases the ball in grab mode. The maintained candidate test was
read for the route only: its installer and fixed fade-time schedule were not
run. All 48 tracked original registered files, including `score.dat` and
`dxball.exe` (SHA-256
`191c113582e1f31016a158d40372fa21ea68d9348bf847bbfbc8e7c7bdfe195f`),
matched Git before and after. The older candidate-installed EXE path is absent;
the intact registered original package needed no recovery. No installation,
configuration, terms acceptance or generated-file copyback occurred. Browser
profile and guest writes remained temporary.

Two neutral level screenshots 163 ms apart had identical occupancy across
65,716 brick pixels, despite 16,422 RGB changes from brick animation. The
paddle remained at its initial centered position. The serve used the same
pointer coordinates as preparation, viewport `(309,450)`, through current
`canvasFit=fit` and public `mapCanvasPoint` mapping to guest `(320,225)`.
There was no serve-time pointer move or paddle steering. The trusted down/up
pair lasted **61.85 ms**; release left buttons zero, no physical keys down,
and the input queue empty.

Selected subsequent screenshots put the separate ball near viewport
`(313.8,647.6)`, `(326.8,595.1)` and `(353.0,507.6)`. At the first detected
brick response, **331 formerly occupied pixels** became dark within the
single fixed cell `(336,483,28,14)`. The preceding two observation samples
had zero occupancy loss. This is ball motion and brick removal, beyond idle
highlights or queued input. The HUD glyphs also changed, but the numeric score
literal is **unknown**. Observation stopped after 632 ms against a 2.5-second
bound, before another player input, serve or life. No deeper route was tested.

The actual served module was SHA-256
`ed98a75268be7eeb72a4729d10ea802a587b21fd75fcbf9ec160013f950df860`,
2,799,671 bytes. Its 158 WAT/WATX inputs and 2,186 runtime/source inputs matched
published source; 227 served static/bundle members, three bundles and 25
supplemental Git inputs were checked. The Node 24.22.1 locked full build and
six focused LoadPE/startup/input checks passed. Authored browser controls
verified actual Worker startup/import failure, unchanged 20-second timeout,
capture, trusted balanced release, pending/loading and generic 404 handling,
and actual terminal PE/Worker/page failures. An initial slot-1 lock wait
expired before any browser started; authored qualification then completed on
free slot 2. Two later sample-field corrections only exposed the existing
audio/clock properties; controller behavior was unchanged.

Threads, audio, DirectDraw, deadline clock, CPU settings, memory capacity and
optimizers retained their registered defaults. The guest ran in Worker
endpoint 1; AudioContext was running at 22050 Hz. Chrome reported ANGLE/Mesa
llvmpipe with software rendering features: this does not establish hardware
GPU acceleration, FPS or audio quality.

The original controller, native supervisor and browser exited normally with
both browser streams at EOF, no incoming signal, no tracked native leak,
guest memory released and no pin. Individual renderer/audio retirement ACKs
were not collected and remain unknown. There were no PE/Worker/page
exceptions or collector errors; the expected explicit page close is recorded.

Evidence: `scratch/runs/dxball-browser-first-serve-20261212T4560/`, including
selected named screenshots, `serve-analysis.json`, source/module/media pins,
authored controls and native receipts. CI status is recorded separately in
the run and is not inferred from local checks. No Boat box was created;
box ID, state, expiry and stop receipt are null.
