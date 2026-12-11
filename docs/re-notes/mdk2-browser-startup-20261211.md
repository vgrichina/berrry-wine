# MDK2 original browser startup passes on current main (3068)

The fresh registered browser route reaches the visible original menu with
**New Game** highlighted. The video-card timing guard does not block this
startup. This is a bounded app-startup result, with no deeper gameplay or
performance qualification and no production fix.

The page serves current main `b21bf6503e2cc4eaa081f9928be20108bccd64ea`.
Actual HTTP module SHA-256 is
`4ac39a63724478d6e898cefe9d82e8593771023aaecbe84963714b13b17597ad`;
157 compiler inputs, 406 tracked runtime/compiler files and 158 served JS
bodies match the recorded source. Later concurrent timer work changes tests
and docs only. No source, module or media archive was made.

A fresh visible Chrome 151.0.7922.108 profile opens
`http://127.0.0.1:8308/?debug&candidates`, selects the actual registered
`mdk2_demo` option and clicks Launch through trusted browser input. The local
candidate flag exposes this unpublished app; debug exposes the ordinary Launch
control. Threads, WebGL, sound, 640×480 and all startup defaults remain enabled.
The main guest and file thread run in Workers; the browser deadline clock is
active. No guest patch, snapshot, alternate driver, caps override, timeout
increase or clock/service-price calibration is used.

The original logos advance to the title and menu. All 51 sampled guard counts
are zero; five mode-3 samples include durations 208.001, 0.003 and 15.998 ms.
The final guard mode is zero, count zero, cached QPF 1 MHz. These are passive
page observations of shared guest state, not instruction-bound QPC traces.
The first 100 640×480 Presenter calls have recorded intervals, but include
repeated uploads and cannot count logical frames or establish guest FPS.
The inactive page instance's block count is excluded. No API, render or
lifecycle failure is observed. AudioContext is running and advances to 37.198
seconds at 22050 Hz, with 31 voice records at the final menu observation.

Two trusted, balanced Escape press/release pairs were used. The first opens
"Are you sure you want to quit?" over the menu; the second cancels it. The
reviewed final PNG shows New Game highlighted. New Game is never selected.
The host then stops normally: guest and render retirement succeed, memory is
released, and no forced retirement is needed. Browser/server/temp profile are
closed, native supervisor exits zero with no tracked leaks, and both emulator
slots are released.

The 27 registered companion files plus manifest are hashed before/after and
unchanged. The separate `mdk2Main.exe` was accidentally omitted from that
preflight hash list: its successful registered HTTP request is recorded, and
its post-run hash matches the established original
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
Its unchanged ctime predates preflight; an actual browser EXE response-body hash
was not collected. The 88-byte launcher configuration matches the documented
original defaults. Source installer is absent; no full installer extraction
comparison is claimed and no laptop-owned media is changed.

Two earlier harness scopes are retained honestly. A plain-page attempt fails
before Launch because the toolbar is hidden. A debug-only attempt omits the
local candidate flag and inadvertently launches Notepad after an unchecked
selection; it is stopped and closed. The separate final scope asserts the
actual MDK2 option before launching. Neither earlier scope is a failed MDK2
startup, and neither stale endpoint is reused.

This browser success does not isolate a cause for the established CLI
480 ms/count-11 guard failure. That CLI result and its conserved QPC/accounting
findings remain unchanged; they were not repeated. The browser has different
worker, timing and presentation paths, without a controlled single-variable
comparison here. No concrete guest API defect is demonstrated, so no runtime
or calibration change is supported.

Evidence and run-local assertion check:
`scratch/runs/mdk2-browser-startup-20261211T3068/` (`analysis.json`,
`original/menu.png`, `original/diagnostics.json`, native scope receipts).
No Boat box was created; box ID/state/expiry/stop receipt are null.
