# ClientToScreen / ScreenToClient foreign client origins

Win98 emulator compatibility using authored guest windows and caller POINTs.
Evidence: `scratch/runs/client-screen-foreign-whole-api-20261213T4784/`.
No original game, browser, host window query, input capture, Wine reference,
performance run, snapshot, capture, deployment or external box was used.

The ordinary baseline passes 140 cases / 5,812 checks. Independent literal
foreign-caption origins then fail both APIs, X and Y: the caller's local
CLIENT_RECT lookup omits the foreign window's existing `(3,23)` nonclient
offset. The whole baseline reaches 840 cases / 36,373 checks and reports 548
failed guarded-output checks. Foreign children already obtain their parent's
client origin through the existing owner's window-rectangle path; adding the
queried window's own missing nonclient offset repairs the remaining cases.

The repair adds a small pair-private foreign-NC supplement and uses it in
both handlers. It reuses the already-qualified `map_window_points_nc` host
read, which accepts only the actual live guest owner. Shared coordinate
helpers, MapWindowPoints, host code/import signatures, registry, allocator,
page mapping and scalar POINT reads/writes are unchanged. The existing tiny
sparse test gains an inactive dependency seam; all its assertions remain.

The new canonical `test/test-client-screen-foreign-whole-api.js` loads two
independent 512 MiB PE processes sharing the actual renderer registry. Public
RegisterClass/CreateWindowEx, SetWindowPos and DestroyWindow establish windows
and lifetimes, without fabricated HWND/creator records. Both processes use
initialized TIDs 1–16 and rejoin. Literal popup, child, grandchild, owned-popup,
caption, caption-child and captioned-child origins supply the oracle. Local
public conversions qualify current NC `(3,23)` and roundtrip behavior; the
fixed MapWindowPoints API is not the oracle. Public moves also test current
parent origins and full LONG origins `(70001,-80002)`.

Both directions check signed LONG addition/subtraction and wrap, exact BOOL,
unchanged LastError, complete POINT/guard bytes, stdcall frame/cleanup,
nonvolatile registers, callback absence and unchanged window metadata.
Domains include NULL/screen, public desktop, local/foreign HWNDs, current
missing/invalid handles, retirement and actual public numeric HWND reuse with
a new generation. NULL POINT retains the current quiet-sink behavior,
including the final Y store in that sink; this is pinned emulator behavior,
not a Windows reference claim.

Caller storage covers ordinary memory, shared interiors, adjacent actual
allocations, rounded one-byte allocations, affine/nonaffine sparse POINT and
scalar page cuts, DIB storage and fixture-owned physical PTE aliases using
the generated current BASE. Independent positive alias reads/writes precede
the queries. Equal VAs in separate memories and actual cross-process shared
caller buffers verify caller authority and untouched foreign linear memory.

The pair retains **read X, write X, read Y, write Y**. Shared-heap scalar
accesses require each complete LONG to belong to one allocation. A POINT may
straddle adjacent allocations when each LONG fits; a LONG crossing their
boundary remains a terminal authority error. Twelve fresh roles cover X/Y
faults at unavailable tails, adjacent allocations and rounded allocations,
in both APIs. Baseline and candidate agree: an X-read failure writes nothing;
a Y-read failure retains the completed X store. LastError and the original
API frame remain, with no pending span. No API is reentered in a terminal
process; native exit reclaims it. No new error atomicity is imposed.

Queries during actual renderer deletion, later removal notification and
after DestroyWindow pin existing retirement geometry for custom, captioned
stock STATIC and superclass windows. The live-only NC read preserves those
boundaries. Public recreation with the same numeric HWND exposes the new
generation's geometry. This is serialized lifetime coverage, not a concurrent
destruction/query race qualification.

Validation:

- Candidate whole pair: 840 cases / 36,373 checks pass, plus all twelve fresh
  terminal roles. The default canonical entry point also runs the whole pass
  and every terminal role in separate native child processes.
- Reverting exactly the owned WAT hunks on current source restores 548 failed
  checks. Keeping only one API repaired fails four checks for the other API.
  Five host mutants fail: missing X, missing Y, caller owner, reversed sign,
  and retired-owner NC reads. Host production files are byte-identical in
  baseline, candidate and reversion.
- Fourteen focused checks pass: shared/sparse ClientScreen, whole/shared
  MapWindowPoints, public mapping roundtrip, whole GetClassName, Win32/Win16
  retired GetWindowRect, timer lifetime, shared authority, region/client NC,
  placement/client geometry, adjustment roundtrip and the LoadPE gate.
- Node 24 locked full build passes. A separate canonical compile reproduces
  the tested module byte-for-byte. Exact outside-hunk comparison preserves
  both WAT files' other bodies and 2,208 other tracked runtime inputs.

The inherited `75d5ef1b` module predates the separately published `decc36863`
optimizer changes in two source files. It independently reproduces the same
548 failures. The current-source reversion isolates this repair from that
published change; no optimizer source or default was altered here.

Earlier harness failures assumed NULL left its sink unchanged or that every
shared scalar could cross allocation boundaries; both were corrected and
retained separately. A redundant first helper was rejected by the normal
duplicate-code build gate and reduced to the NC supplement. One focused
invocation exhausted its emulator-lock wait before launching; a fresh scope
passes. Publication, bounded CI status, source/module hashes and native PID
closure are recorded in the ignored result. No Windows VM reference, RTL
extension, new invalid-handle policy or broader API parity is claimed.
