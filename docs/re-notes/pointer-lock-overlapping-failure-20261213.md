# Overlapping physical buttons after failed capture, 2026-12-13

The browser controller treated every second mouse DOWN as a lost release of
the first button. A trusted LEFT/RIGHT chord therefore generated a premature
LEFT UP, cancelled its pending pointer-lock request, and let the subsequent
LEFT UP remove the RIGHT press's drag listeners. Absolute movement between
the physical UPs was then suppressed by the ordinary relative-profile gate.

`lib/browser-input.js` now retains the owned physical buttons in a Set. A
distinct DOWN whose `buttons` bitmap still contains the first button shares
the existing capture request. Each UP releases its own button; the last UP
removes the listeners and acquisition gate. Bitmap reconciliation retires
only missing buttons. Cancellation clears ownership before publishing each
owned UP and remembers each cancelled button for its late physical UP.

The request token, rejection, change/error, cancelled-grant exit and active
guest identity logic from `984c96aea` is unchanged. The renderer is unchanged,
including `a11c14194`'s absolute-reference publication guard (renderer SHA-256
`262310c5e53bff379d3d54bf1c0d3b58fc2cee464493d55a37dfb9e21e104ab7`).
This changes browser controller ownership, not Win32 focus/acquire policy.

## Independent browser and public guest proof

Ignored evidence is in
`scratch/runs/pointer-lock-overlapping-failure-fix-20261213T4628/`.
The new web fixture uses trusted Chromium DOM mouse input, the production
bridge, renderer and host imports, and a checked authored PE. Guest x86 calls
public DirectInput Acquire, GetDeviceState and GetDeviceData through the COM
vtables, using real guest TIDs 1 through 16. Buffered PEEK and consume must
agree, a second consume must empty the buffer, and guards, timestamps,
sequence numbers, immediate counts, button state and WM edges are checked.

Every fresh browser scope first proves genuine native acquisition, trusted
lock-change/unlock, a held guest button, its UP and relative counts (+20,-10).
The denial wrapper then throws, returns void plus an authored error event,
or returns a real native JavaScript Promise rejected under test control,
with/without an authored error event. These are deterministic API failure
paths, not evidence of native permission-policy denial or permission latency.
The prefixed-method fallback invokes Chromium's real native methods for its
positive controls; it does not qualify native WebKit.

The independent trusted DOM chord is LEFT DOWN (`buttons=1`), RIGHT DOWN (3),
LEFT UP (2), RIGHT UP (0). The two DOWNs occur at CSS (165,240), mapping to
guest (100,96). After denial, CSS (185,255) maps to (116,108), then movement
between UPs to CSS (210,270) maps to (136,120). Logical-canvas flooring occurs
before viewport mapping: Y is
`floor((floor((clientY-60)*480/720)*720/480-60)*480/600)`.
The literal expected DirectInput FIFO is LEFT down, RIGHT down, X+16, Y+12,
LEFT up, X+20, Y+12, RIGHT up. The final UP adds zero counts and retains the
latest physical position. WM edges carry those same mapped coordinates and
button masks 1, 3, 2, 0. No repeated unowned UP is introduced into the oracle.

Before production edits, the corrected fixture failed nine assertions per
TID in all sixteen scopes (144 total), while all native positive controls and
later trusted acquisition qualified. The original guest FIFO instead began
LEFT down, LEFT up, RIGHT down; movement between UPs was lost. Two initial
coordinate calculation mistakes in this task's new oracle are retained in
their initial reports and board corrections; neither is defect evidence.

The candidate passes sixteen explicit and sixteen automatic cases, four
additional denial/method cases, and two boundary cases: rejection after the
first UP while RIGHT remains owned, and a genuine native two-button grant
that resumes relative counts only after the last UP. A final ordinary case
also passes. Serving the exact original bridge again restores all 144
assertions across sixteen fresh scopes, plus nine in the final single-scope
check. Other served production script hashes and the module are identical
for the A/B. Scripts are frozen from published `984c96aea` in memory to avoid
adopting concurrent profile-storage edits. The tested module SHA-256 is
`bdff67a80881fa90987c06eaa7813f240dd6fcfd1ba5fc251c74a0846f4efca8`.
Browser mutants cancelling the second DOWN and retiring the chord on its
first UP fail seven and three assertions respectively.

The supplementary authored DOM/renderer fixture passes 52 cases with native
JS Promises: both release orders, throw/void/rejection/error paths, explicit
and automatic modes, prefixed fallback, grant gating, blur cancellation,
retirement, missing physical UP, stale settlement and stale DOM error. Six
targeted mutants fail. Removing only the defensive rejection identity guard
initially passed: serialized pending-token lifetime and once-only native
Promise settlement prevent the attempted later-token ordering here. That
non-detection is retained, not presented as coverage. Removing the Promise
identity protection from the stale DOM error path does fail. No production
settlement logic was changed.

## Validation and boundaries

The Node 24 PATH-locked full build and load-PE caller gate pass. Thirteen
focused tests pass, including the new authored test, the 48 existing pending
lifetime cases, 36 inherited pending-cancel cases, relative/clip/automatic/
hidden input, browser latch, held keyboard cancellation, process retirement,
pointer receipts and public DirectInput reacquisition/foreground focus.
The full build includes the concurrently owned profile-section module
(`3d61b6cf39a1b10bba0a68f57db9c846847c228e785213ab2c2338d7b99bac65`);
the actual browser A/B uses the retained baseline module above.

Four inherited fixtures remain RED and untouched: release, request failure,
browser lock-gate and DirectInput focus-acquire. The request-failure fixture's
overlap section now passes without edits; its later stale-callback assertion
assumes a new pending capture even though the previous native Promise has
not settled. Under the preserved pending-token policy that new press is
ordinary fallback. Its two authored UPs both explicitly use (80,90), so that
coordinate expectation matches its mock events; the separate trusted browser
oracle establishes latest physical coordinates. The lock-gate qualification
gap remains documented in the pending-lifetime note. No foreign fixture was
rewritten or promoted, and no new Windows focus policy is asserted.

This is Win98 emulator compatibility and guest input ownership. No original
game, Wine reference, capture recording, performance run, deployment or Boat
box was used. Box ID/state/expiry/stop receipt are null. The page-cooperative
fixture has no application Worker Stop/memory-release ACK (null); browser
exit, pipe observations and supervisor PID closure are separate evidence.
Native permission-denial timing, genuine OS blur, native WebKit and Windows
VM parity remain unqualified. CI status is recorded separately if credentials
are unavailable.
