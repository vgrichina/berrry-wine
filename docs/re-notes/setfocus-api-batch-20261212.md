# SetFocus whole supported API batch, 2026-12-12

This work manipulates only Wine Assembly guest windows and input queues. It
neither operates on host windows nor captures real-user input. No game, Wine
reference run, benchmark, screenshot or deployment is part of this batch.

Microsoft's [SetFocus contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setfocus)
requires a target attached to the caller's message queue, returns the previous
focus HWND on success and NULL for an invalid or unattached target, sends
[WM_KILLFOCUS](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-killfocus)
to the losing window and
[WM_SETFOCUS](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-setfocus)
to the receiving window, and activates the receiving window or its parent.
These are documented contracts, not a measured complete Win98 parity claim.
The existing hidden/iconic/ancestor policy and callback-selected winner policy
are compatibility controls; this change adds no undocumented nested ordering,
LastError precedence, AttachThreadInput, or activation-policy claim.

The baseline accepted a host-retired HWND while its USER row still existed.
Public IsWindow already returned FALSE, but public SetFocus returned the previous
HWND, sent focus messages and retained the dead numeric target. Separately, an
actual x86 WM_ACTIVATE callback could DestroyWindow the requested child and
CreateWindowExA a new child with the same numeric HWND. The outer SetFocus then
published that replacement and delivered a stale WM_SETFOCUS to it. A retirement
inside WM_KILLFOCUS also left stale focus state and could notify a dead row.
Host retirement can leave a live grandchild beneath a retired parent; the
baseline also admitted focus through that retained ancestor row.

`focus_target_allowed` now uses the live lookup for the target and child
ancestors. `focus_set_core` retains the admitted generation across activation.
`focus_transfer_current` rejects retired rows without changing its signature or
Win16 continuation frames. `focus_notify_transfer` retains the target generation
across KILLFOCUS and clears an invalidated publication only while its original
serial and target still own the transaction. A nested SetFocus winner keeps its
publication. Existing synchronous notification ordering and previous-HWND return
are retained. DestroyWindow b71dc6c51, EnableWindow fe10b54d5, SetParent e767645d8,
and the earlier ShowWindow/placement/Long/Pos repairs are preserved.

`test/test-setfocus-api-batch.js` runs the whole canonical module through PE
GetProcAddress thunks, public A/W class registration and window creation,
allocated guest stacks/code/data with boundary canaries, real PUSH/CALL stdcall
frames, RET 16 callbacks, a real caller continuation and all nonvolatile x86
register checks. It covers custom and builtin A/W procedures and subclasses,
top-level/child/grandchild/owned windows, hidden/visible/iconic/disabled targets,
ancestor restrictions, NULL/idempotent focus, desktop/unknown/destroyed/retired
HWNDs and fresh numeric reuse. Real guest TIDs 1..16 share process memory and
prove per-queue admission/isolation. Independent process memories use both a
shared renderer and the real socket desktop publication/query path. Callback
controls redirect, destroy or recreate targets during KILLFOCUS, SETFOCUS and
activation. Host retirement is a deterministic existing lifecycle seam, not an
invented Win16 adapter or an arbitrary concurrent Windows race reference.

The canonical published-main baseline at `9384b21ea` fails 102 checks in the
complete public batch. The candidate passes all 6,579. Restoring each old helper
individually produces causal RED: admission 72 failures, activation generation
12, notification lifetime 12, and transfer liveness 18. The final candidate
module SHA-256 is
`ab23b227e71e979c44b214ade8d08239b394a033489f2d985fbb913770c6fb62`.
The original b71dc6c51 baseline and earlier local evidence remain retained;
the final comparisons include the subsequently published Delphi helper change.

Node24 locked full build passes. Complete neighboring suites pass:
DestroyWindow 41,357; EnableWindow 87,785; ShowWindow 28,246;
SetWindowPlacement 16,140; SetWindowLong 36,480; SetWindowPos 135,732;
SetParent lifetime 253. Existing dialog SetFocus/tab-stop, button notifications,
actual NE focus/lifetime 1308 and initial focus 1325, actual NE destruction,
timer/paint lifetime, callback ownership, synchronous ownership and main-window
recreation controls pass on the merged source. Original keyboard/worker focus,
held-key release/repress, window-timer retirement and committed DirectInput
foreground-focus controls also pass.

A supplemental foreign, untracked `test-directinput-focus-acquire.js` control
fails the same 16 first-Unacquire-after-loss checks on both the canonical
baseline and candidate. That pre-existing failure is retained, not repaired or
claimed GREEN by this SetFocus batch; the foreign test is unchanged.

Evidence, commands, module/source hashes, causal inputs, finite native receipts
and failed-scope classifications live in
`scratch/runs/setfocus-api-batch-fix-20261212T3736/`; `result.json` is written
last. Harness-oracle/path mistakes and the initial mistaken unlocked resource
admission are retained and excluded from acceptance. The parked Windows
requests 4439 (mixed-style SetParent) and 4352 (extra bytes) are unchanged.
