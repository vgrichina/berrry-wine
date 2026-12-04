# Nested I/O wait mock lifecycle — 2026-12-04

Run: `20261204-refill-0944-nested-io-wait-mock`.

The remaining unchanged nested-wait failure reported by `0b2bd0810` in
[the cooperative mock note](mdk2-io-wait-cooperation-20261204.md) reproduces:
`test/test-nested-wait-io-park.js` reaches its final exact `runs === 1`
assertion with actual zero.

The hand-inserted reader record is already parked inside ReadFile, so its
DLL_THREAD_ATTACH notification must have completed before this test begins.
It omitted `_dllAttachNotified: true`. `ThreadManager._notifyThreadAttach`
therefore creates a notification operation. The synchronous nested wait starts
the asynchronous fill and correctly returns WAIT_FAILED without guest steps.
Once the event loop resolves that fill, `runSlice` consumes `ioFillDone` and
clears the yield, then advances the pending empty DLL notification instead of
calling the mock's `run`. A retained diagnostic confirms final yield zero,
one fill, attach notified, no remaining attach operation or fill, consumed
completion, and zero calls to `run`.

The only test change adds the missing lifecycle flag and its explanation.
All original assertions, pending-read mock, fill promise, two nested waits,
one-per-range report and ordinary scheduler resume remain unchanged. No
scheduler contract violation was demonstrated; production and the completed
`test/test-io-wait-threads.js` are unchanged.

Validation: the repaired nested test and unchanged cooperative/Worker I/O,
main I/O and snapshot I/O tests pass, followed by the mandatory locked full
build. The first build failed on another owner's in-progress PolyPolygon
ESP-cleanup gate; that span was left untouched and the failure retained.
These are synthetic JS fixtures; no guest module, original MDK2,
browser, worker fleet, Wine reference or Boat box was run. Evidence retains
baseline and diagnostic failures, passing focused logs, build log, exact
owned patches, publication receipts and final resource metadata. Box fields
are null. Original MDK2 runtime remains unknown.
