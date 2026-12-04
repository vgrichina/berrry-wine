# Delayed pointer lock after guest replacement, 2026-12-04

Reachable defect established in finite JavaScript routing: explicit relative
guest A requests pointer lock from a physical click, releases the button, then
ordinary Stop removes A. Absolute guest B launches on the same canvas before
the browser completes A's acquisition. The old bridge accepts that lock and
the real renderer queues B's WM_MOUSEMOVE from the relative delta `(7,-3)`
instead of the absolute DOM position `(150,160)`. No real browser, guest
instruction or original-game delivery was tested. This is mouse compatibility
inside the Windows emulator, not capture outside it.

Evidence: `scratch/runs/20261204-pointer-lock-guest-replacement/`.

## Production reachability

`requestGuestPointerLock` allowed A's explicit profile and deliberately set
`automaticLockRequest` to null. Existing automatic expiry therefore cannot
retire this request. `WineAssembly.stop` retires stamped queued input and the
process, removes its window range and calls `onStopped`. The shell's
`stopRunningApp` / `unregisterRunningApp` remove A from the live app list and
clear renderer hooks. None cancels the bridge's pending request or exits
pointer lock. The page's running-state callbacks clean up fullscreen, keyboard
and desktop presentation; they do not supply a window blur or lock cancellation.
Browser pointer lock belongs to the persistent canvas, not A's removed window.

The schedule uses a normal released click, ordinary Stop and fresh B host,
process, app record, window and HWND range. The request completes once while
the page remains visible/focused; there is no cancelled callback replay,
object reuse or mutation of bridge-private state. Window capture precedes the
canvas handler. Standard Promise acquisition/rejection and legacy WebKit
lockchange/error are modeled separately. A promise resolution does not itself
synthesize a lockchange.

## Minimal candidate and validation

Two own source hunks store the requesting app record on the pending token and
check it against `activeMouseApp()` at acquisition. A changed/retired owner
uses the existing cancelled-acquisition exit gate. Deltas remain suppressed
until asynchronous exit confirmation. This leaves same-guest acquisition and
closing an unrelated windowless background guest alone. A second visible
process would disable exclusive presentation, so that impossible request was
removed from the initial fixture rather than treated as a product failure.

The new test uses actual bridge, renderer, host constructor/Stop and shell
stop/unregister functions. Fresh launch publication and USER exports are inert
adapters; image loading, URL/overlay callbacks and WASM execution are excluded.
Both standard and WebKit × same guest/unrelated close/Stop/Stop then B ×
acquisition/denial give 16 cases. The final unchanged baseline passes 12/16;
the candidate passes 16/16. Both replacement acquisitions queue B motion at
packed point `6357099` (107,97) before the fix; denial queues the intended
absolute point `10485910` (150,160). Candidate stale acquisitions request exit
once and queue no motion; B's absolute motion resumes after exit confirmation.
Same-guest denial correctly keeps the explicit relative guest awaiting a new
trusted click. No rejection retries capture.

`baseline.log` and `baseline-corrected.log` retain fixture setup/oracle errors:
expecting unlocked absolute motion for an explicit relative guest, and using
two visible guests for an exclusive request. `baseline-final.log` isolates the
four real acquisition failures. `baseline-run.cjs` reverses only the two own
hunks in memory, verifies the exact original SHA-256, and reruns the final test
without changing the worktree: exit 1 versus candidate exit 0 in
`comparison.json`. Eight related Node suites pass (`tests.json`), including all
four requested existing suites. The locked full build passes (`build.log`).

## Publication and recovery

`lib/browser-input.js` and `test/test-pointer-lock-guest-replacement.cjs` remain
uncommitted dependent WIP: the source already contains foreign pending-token,
cancelled-acquisition, per-button and trackpad changes. Committing the whole
file would publish those foreign edits; committing this test alone would
publish a failing test without its fix. Only this independent note is committed.
`source-before.json` pins Git and relevant source hashes;
`relevant-before.patch` recovers the prior WIP. `own-source.patch` and
`own-test.patch` recover this task's exact changes. `recovery.json` verifies
that reversing only our source edits restores the original file byte for byte.
Callers and foreign motion WIP remain unchanged by this task.

All fixture timers/listeners are retired without firing cancelled work; the
board watcher is stopped. Disk remains above 6 GB. No emulator/browser/game
run, download, worker or benchmark box was used. All box fields are null.
Browser-native delivery and original game behavior remain unknown.
