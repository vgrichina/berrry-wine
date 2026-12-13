# MapWindowPoints foreign origins and caller POINT authority

Win98 emulator compatibility using authored guest windows and buffers only.
Evidence: `scratch/runs/mapwindowpoints-foreign-whole-api-20261213T4768/`.
No original game, browser, external window query, input capture, Wine reference,
performance run, snapshot, capture, deployment or external box was used.

The first qualified ordinary baseline passes 360 mapping cases / 13,312 checks.
The independently authored foreign caption origin fails: the caller's local
CLIENT_RECT lookup returns zero for another process's HWND, losing the existing
standard nonclient offset `(3,23)`. Both POINT output and the packed return are
wrong. The initial foreign-origin matrix reports 80 failed checks; the mapped
matrix also reproduces the error. No separate caller-buffer defect was found.
The expanded final ordinary matrix passes 640 cases on the exact baseline.

The repair is private to MapWindowPoints. Its origin helper keeps the existing
window-screen/parent-chain calculation and adds the actual foreign guest owner's
nonclient field through a small host boundary. Only live foreign owner rows
supply this additional offset. The imported signature has a derived metadata
entry. Shared coordinate helpers, ClientToScreen/ScreenToClient, get_window_rect,
registry, mapping, allocator, layout and coordinate policies are unchanged.

The new canonical `test/test-mapwindowpoints-foreign-whole-api.js` independently
loads two 512 MiB PE processes sharing the actual renderer registry. Public
RegisterClass/CreateWindowEx, SetWindowPos and DestroyWindow establish geometry
and lifetimes; it fabricates no HWND or creator records. Both processes exercise
initialized TIDs 1–16 and authority rejoin. Literal popup, child, grandchild,
owned-popup, caption, caption-child and captioned-child origins supply expected
deltas. Existing qualified `(3,23)` nonclient metrics and supporting public local
ClientToScreen/ScreenToClient calls crosscheck them. Public moves also test current
parent geometry, nonclient origins and full LONG origins `(70001,-80002)`.

The compact matrix covers screen NULL, public desktop, local and foreign source
and destination, identity, missing handles, counts 0/1/2/3/5 and a 514-POINT physical
alias case. It checks signed packed 16-bit return halves, full LONG wrap, all
POINT bytes, complete allocation/physical decoys, stdcall frames, nonvolatile
registers, unchanged LastError/window metadata and released successful spans.
Count zero probes an inaccessible shared address without accessing it; the
existing NULL-buffer identity behavior is pinned. Two POINTs retain the existing
non-RTL RECT contract; no mirror semantics are introduced.

Caller storage includes ordinary allocations, actual HEAP_SHARED interiors,
adjacent allocations, rounded one-byte allocations, scalar and POINT cuts across
nonaffine sparse pages, affine sparse pages, DIB storage and fixture-owned PTE
aliases. Independent positive alias reads and writes precede API calls, using
the generated current BASE. Equal caller VAs in separate memories and actual
cross-process shared allocations verify caller authority and untouched foreign
linear memory. No shared-memory primitive was changed.

The existing handler gathers **each POINT** before writing it, then advances.
It does not snapshot the entire array. The 514-POINT physical-alias oracle pins
that existing inter-POINT ordering; changing it would alter observed behavior.
Three fresh terminal scopes fail while gathering X, Y, or a later POINT. Baseline
and candidate agree on the prior completed POINT prefix, unchanged LastError,
original API frame and retained eight-byte span in the stopped process. No API
is reentered after a terminal fault; native process exit reclaims those scopes.

Actual renderer deletion and later WND removal notification are observed for
custom, captioned stock STATIC and superclass windows. The baseline exposes
window geometry at renderer deletion, then zero after the publication is gone.
The new nonclient supplement preserves that retirement behavior. Public numeric
HWND reuse exposes the new generation and geometry. This is serialized lifetime
coverage, not a simultaneous destruction/query race qualification.

Final validation:

- Whole canonical pass: 1,332 mapping cases / 50,951 checks; both processes use
  TIDs 1–16 and rejoin. Three additional fresh terminal roles pass.
- Exact baseline module reversion: 558 failed checks with the final whole test.
  All three baseline terminal roles still pass. Five targeted host mutants fail:
  missing X, missing Y, wrong owner, reversed offset and retired nonclient read.
- Eleven focused regressions pass: existing MapWindowPoints shared output and
  parent/child roundtrip, shared/sparse ClientScreen, whole GetClassName foreign
  lifetime, Win32/Win16 retired GetWindowRect, window/timer lifetime, shared memory
  authority, region/client nonclient metrics and placement/client geometry.
  The LoadPE caller gate and two Node 24 locked full builds pass.
- Exact outside-hunk comparison preserves all prior host boundaries and the
  remaining WAT file byte-for-byte; 2,206 other tracked runtime inputs are unchanged.

Earlier harness attempts assumed an unclamped negative creation coordinate,
used the wrong caption metric, or expected geometry after renderer removal.
Their failed logs remain separate from qualified RED/GREEN evidence. The first
candidate's retirement nonclient read was caught and restricted to live owners.
The browser sparse fixture was inspected only; the new canonical test covers
its relevant nonaffine POINT boundary domain without launching a browser.
Publication, bounded CI result, source hashes and native PID closure are recorded
in the ignored run result. No Windows VM reference or broader API parity is claimed.
