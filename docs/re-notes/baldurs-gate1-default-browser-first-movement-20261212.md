# BG1 interactive demo: browser worker startup timeout, movement unverified

Run: `baldurs-gate1-default-browser-first-movement-runtime-fix-20261212T4364`.

The requested Candlekeep first movement is **unverified**. One fresh default browser launches registered `baldurs_gate_interactive_demo`, reaches a gray `Baldur's Gate` window, and closes after secondary guest Worker slot 1 fails its existing 20-second readiness deadline. No menu, character creation, Prologue, Candlekeep, or game input is credited. No emulator code changes or second original run are made because the authored controls do not establish a causal fix.

This is Win98 emulator compatibility engineering. Input preparation concerns guest API delivery only; there is no host user input capture. No new terms are accepted, media recovered, guest patch added, save imported, snapshot used, or runtime setting overridden.

## Fixture and registered bypasses

The selected candidate is `baldurs-gate-interactive-demo`, version 1.0.0, executable `test/binaries/candidates/baldurs-gate-interactive-demo/installed-extracted/MinimumData/BGDemo.exe`, SHA-256 `ed7f1efd9df8d9a62c1a32f2598e8cc19e5dc601689aeebb72a3bc835db343d9`. All 304 registered payload entries are present and unchanged after the run. This is the interactive BG1 preview, distinct from the rolling presentation, Chapters I–II build and BG2. The source remains the manifest's Forgotten Realms Archives Silver Edition BG demo ZIP from archive.org, SHA-1 `df6c2f77e4879bd25955a63d40e9b3a5bbc4c1b7`. No source package is downloaded or independently reauthenticated in this task.

**This is not unpatched-original acceptance.** Both existing byte-verified executable compatibility wait bypasses are preserved and logged before execution: `bgdemo-new-game-transition` at `0x0058c6d6` replaces `a1 f0 cb 89 00` with `e9 33 00 00 00`; `bgdemo-area-transition` at `0x005876d3` replaces `8b 15 f0 cb 89 00` with `e9 33 00 00 00 90`. They affect the loaded executable, not the original media file. No further guest modification is introduced.

## Preparation and observed failure

Node 24.22.1 runs the locked full build successfully, plus keyboard focus/held-state, batch clock, cooperative deadline clock, host terminal stop tests and `tools/check-load-pe-callers.js`. These are preparation results, not gameplay acceptance; `test/test-baldurs-gate-demos.js` is read for its fixture pins and documented route, not run as an additional original.

Before launch, authored browser checks exercise page/display capture without serializing renderer backing objects, unchanged viewport/focus/clock, balanced trusted mouse/key edges, release after a failed down delivery, refusal before stale endpoint contact, controller loading/readiness predicates, primary lease cancellation/deadline/disk checks, and exception collection. Each browser control holds weighted slot 2. Source/media HTTP preflight, required support aliases, range serving and unchanged default-viewport attachment also pass. The local controller permits observing initialization while requiring running guest memory before input.

The only original invocation is at 19:12:00 UTC on 2026-12-12. Its first window is created; live observations show the ordinary Worker backend, 512 MiB memory and repeated yield 15 with no trap. The window has no DirectDraw frame layer. Three guest thread creations are logged. Secondary Worker creation is observed at 19:12:05.089; it never reports ready. At 19:12:25.097 the actual scheduler logs `worker 1 did not become ready in 20s`. Worker termination is observed at 19:12:25.092, followed by a NetworkError naming the synchronous import of `dll-registry.js` at 19:12:25.103. That ordering does **not** establish a missing file as the cause: its preflight and first-Worker requests returned 200, and the error follows termination. The reason the secondary bootstrap failed to finish remains unknown.

The controller treats the worker error as terminal and closes the process scope. A later attempted read-only diagnostic refuses locally, before connecting to the closed endpoint. No primary SIGTERM is observed. No stale endpoint, blind input, retry, global watchdog change or frozen review action is used.

## Authored investigation and limits

An initial authored control mistakenly waits for a response to an unrecognized message. All nine cases time out because that message has no reply; this is an invalid readiness criterion and supplies no causal evidence. Its source and results are retained.

The corrected read-only `readExports` control makes three production-script Workers per variant, with request interception enabled, disabled and exactly restored. All nine respond after importing the actual production dependency graph. A module-transfer control also reaches the initialization handler in all nine cases, then intentionally incomplete signatures produce the expected TypeError; this proves imports completed, not successful initialization. Finally, a control supplying the real module, shared memory and actual generated import signatures receives **ready from all nine Workers**, including the exact reversion. No guest executable runs in these controls.

Thus neither interception removal nor immediate module transfer supplies a meaningful RED/GREEN/reversion fix. These controls do not reproduce the original's active guest/thread-spawn conditions. No production defect, API correction, DDraw correction or input correction is established, and the conditional post-fix original is not authorized by these results. The requested stationary-player/NPC comparison and single ground click remain unperformed.

## Identity, rendering and closure

The browser verifies module SHA-256 `f959b398f85cdaa01fe5ce84bb5bf5b288838846bcb98c40608b5c8d5714ccc5` (2,797,924 bytes). Preparation records initial HEAD `5a005efdd3ceefeec821a8231e5d4cc102b4eea9` plus the foreign WIP binary diff. All 2,183 selected tracked source pins, including 158 compiler inputs, subsequently match published `7e59bcf301c5ac6b4fa1fd801225b81653a19311` exactly. This includes the other worker's CompressedFileSize change; this task neither edits nor claims that fix. Actual served response pins match their preparation pins. The retained module and source/media recovery metadata identify what ran without copying a source tree or media bundle.

The fresh profile retains default DDraw/audio/threads/clock/CPU settings and is removed at close. The UI requests WebGL; Chrome reports ANGLE with Mesa llvmpipe. No guest DirectDraw presentation is established, so its eventual rendering path is unknown. No hardware GPU, FPS, performance or audio-quality claim is made.

Original native exit is 1, signal null, leaked false; the browser exits 0 with both output streams at EOF. The normal host stop path reports stopped, memory released and no pinned memory. The guest retirement result is null: complete nested guest/render endpoint acknowledgement remains unknown. The collector flushes all 12 observed records before browser close, with no flush exception, but complete cross-endpoint coverage is not claimed. Server/profile cleanup completes, all recorded native child PIDs are absent and owned locks are released. The original's sampled free-disk minimum is 3,851,767,808 bytes. No Boat box is created: ID, state, expiry, creation/deletion times and stop receipt are all null.

Only this note and its narrow index link are committed and published. Evidence, exact invocation/controller sources, logs, selected startup screenshots, binary diff, source/media/served pins, native receipts and publication identity remain in the ignored run folder; `result.json` is written last. CI status is reported separately in that folder and is not inferred from local checks.
