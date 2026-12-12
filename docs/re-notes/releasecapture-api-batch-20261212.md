# ReleaseCapture supported API and retained-input batch, 2026-12-12

This implements mouse capture inside emulated Windows guest windows. The PE/NE
fixtures and renderer inputs do not capture host input or monitor a real user.

Microsoft documents that [ReleaseCapture](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-releasecapture)
releases the current thread's capture and restores normal mouse processing.
[WM_CAPTURECHANGED](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-capturechanged)
reaches the losing window even when that window releases capture itself, with
the gaining HWND in lParam. The [mouse input overview](https://learn.microsoft.com/en-us/windows/win32/inputdev/about-mouse-input)
describes capture routing until release. These public contracts guide the
supported behavior checks; this is not a measured Windows 98 VM reference.
The existing zero return for an empty/other-thread queue is preserved without
inferring undocumented LastError or historical empty-release parity.

The demonstrated defect was in retained hardware delivery, rather than the
ReleaseCapture BOOL or notification. A real renderer MOVE/UP pair was addressed
to a captured child. PM_NOREMOVE or an excluding query moved hardware into the
shared USER queue. ReleaseCapture cleared capture and synchronously notified the
old owner correctly, but that queue bypassed the host-cache capture resolver.
The retained MOVE still reached the former owner while the following UP reached
the normal hit-tested child. HWND-filtered queries could also consume input
using that obsolete destination.

Retained hardware now uses the existing capture-route policy before queue
filtering. The resolver returns HWND/lParam as a value, so it can also serve the
host cache without sharing mutable pending-input globals across geometry calls.
The refresh preserves ring/overflow FIFO position, wParam and provenance flags;
ordinary PostMessage entries remain addressed. It snapshots an entry under
LOCK_WND, resolves geometry unlocked, then re-finds its logical position and
checks payload, flags, capture serial, window generations and thread ownership
before changing it. A changed snapshot defers that query. Internal NULL-buffer
queue probes and destruction purges do not refresh routes. There are no host
geometry calls while holding LOCK_WND, no new exports or API authority, and no
change to SetCapture/ReleaseCapture/GetCapture or their shared publication.
The SetCapture live guard from `38f865445` remains intact.

| Audit cases | Checked behavior |
|---|---|
| Empty/current capture; custom A/W, builtin BUTTON A/W, subclass A/W | BOOL, previous SetCapture state, GetCapture/shared renderer state, real notification and no duplicate empty-release callback |
| Top-level, child, grandchild, owned; hidden, visible, iconic; enabled/disabled | Release of the actual capture HWND without parent promotion or new admission policy |
| NULL, desktop, nonsense, destroyed targets | Existing SetCapture refusal preserves the current owner, which can still release normally |
| Retired owner and actual numeric reuse | No callback or inherited capture for a replacement generation; fresh capture/release succeeds |
| Real guest TIDs 1–16 | Creator thread can release; another queue cannot; callback records actual creator/current IDs |
| Known foreign processes, shared renderer and ProcessDesktop | Local release does not release or notify an independent foreign owner |
| Release callback reentry, destroy/reuse, nested capture/release/capture | Outer BOOL survives; first callback observes cleared capture; completed nested winner survives; replacement receives no stale notification |
| Left/right MOVE/UP, PM_NOREMOVE, excluded filters, ring/overflow | Production renderer → ordinary host input → public PeekMessage/DispatchMessage → real WNDPROC; correct destination/coordinates/MSG.pt, button masks, FIFO and posted-message negatives |
| Destruction/reuse during callback or unlocked geometry | Pending hardware does not reach replacement lifetimes; unrelated successor post stays byte-exact |
| Capture changed during unlocked geometry | Capture serial recheck prevents committing a stale normal target; real callback sees the nested winner |
| Actual NE USER.18/19/236 | Loaded far thunks, dialog/native child capture, retired-child refusal, retained root and release; exact Pascal stack, nonvolatile/segment/data guards |

`test/test-releasecapture-api-batch.js` loads an authored PE through
`checkLoadPeEntry(e.load_pe(...))`. It resolves public exports and executes x86
PUSH/CALL stdcall thunks, RET 16 callbacks and an actual caller continuation.
Allocated code/data/stack canaries and nonvolatile registers are checked.
Lifecycle hooks use ordinary host retirement or nested public guest calls;
there is no replacement USER adapter or invented input FIFO. Nested SetCapture
inside WM_CAPTURECHANGED is a robustness control, not recommended application
practice or a historical callback-order claim.

Whole candidate: **4,771 PASS / 0 FAIL**. Matched baseline: **4,661 PASS / 110
FAIL**, confined to retained hardware routing/filtering and geometry reentry.
Four separately compiled local causal negatives fail: suppress notifications
(**840**), refuse every ReleaseCapture (**986**), retarget ordinary posts
(**32**), omit snapshot validation (**8**). Baseline and negatives have normal
process closure with expected assertion exits. The baseline differs from the
previous canonical module only by its omitted layout custom section; appending
that section reproduces SHA-256 `e5548911c3122fdd5792ade72d2db3abdc5d0da557c48e7e2f2105cbc6091c27`.

All eleven neighboring whole batches passed (**372,418 checks**). Commands were
`node test/test-<name>-api-batch.js`, with the names/counts below, plus
`node test/test-setparent-lifetime.js`. Each used Node 24, the pinned candidate,
the recorded compiler preload and its default whole mode.

| Name | PASS |
|---|---:|
| setcapture | 3,162 |
| setforegroundwindow | 8,906 |
| setactivewindow | 7,778 |
| setfocus | 6,579 |
| destroywindow | 41,357 |
| enablewindow | 87,785 |
| showwindow | 28,246 |
| setwindowplacement | 16,140 |
| setwindowlong | 36,480 |
| setwindowpos | 135,732 |
| setparent-lifetime | 253 |

This run's Long count comes from the top-level JSON summary. The earlier
SetCapture report's 1,040 bounded count remains an earlier report, not this
task's full count. Eighteen focused capture, physical-input retirement,
authoritative publication, drag, relative input, foreground input/DirectInput,
held keyboard, actual NE focus/destruction, PE↔NE callbacks, synchronous
ownership, timer retirement and host/worker lifetime controls also passed.
Node 24 locked full build and the LoadPE caller gate passed.

Early fixture failures remain in evidence: down was queued before capture and
entered renderer activation handling instead of the intended capture route;
the corrected setup acquires capture before the physical down. An intermediate
candidate refreshed internal destruction probes; the NULL-buffer guard fixes
that before final validation. Previously recorded supplemental DirectInput and
WM_NCACTIVATE failures are unchanged and are not this batch's RED. Foreground,
activation, focus, destroy/enable/show/placement/Long/Pos/Parent and Turok187
DirectInput implementations are preserved. AttachThreadInput, foreign authority,
full Win98 parity, undocumented LastError and parked 4439/4352 remain outside
this repair. No games, performance runs, exact captures or Windows/Wine
reference runs were performed.

Evidence: `scratch/runs/releasecapture-api-batch-fix-20261212T3788/`, with exact
Git/source and new-file patches, compiler input pins, module identities and
binary delta, commands/counts, finite native receipts and honest intermediate
failures. `result.json` is written last. Boat box ID/state/expiry/stop receipt
are all null; no box was created.
