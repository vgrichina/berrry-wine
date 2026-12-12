# ClipCursor: shared guest bounds across thread instances

ClipCursor stored its active flag and four RECT coordinates in instance-local
WASM globals. A real guest thread has its own instance over the process's shared
Memory. Consequently GetClipCursor on a sibling could report the desktop while
another thread had installed a clip, and a sibling's NULL release could leave
both the owner query and the renderer confined. This affects emulated game
coordinates only; no real OS cursor or real-user input is inspected or confined.

The five words now live in an allocated, process-shared CLIP_CURSOR_STATE region.
There is no initializing data segment that could reset it when another thread
instantiates. LOCK_WND protects complete updates, GetClipCursor snapshots and the
shared point-clamping helper. These critical sections call no host imports or
guest procedures. GetCursorPos and TrackMouseEvent retain their existing screen
clamp and use the same clip helper. The renderer's existing clip getters read
the shared words, so SetCursorPos, absolute and relative guest input observe
updates and NULL releases without copying a tuple back from the host.

The synchronous publish_clip_cursor import remains a Worker FIFO/transport
barrier, before committing the new state. A failed barrier leaves the prior
state intact. An internal module export identifies shared-state modules; the
host retains the former mirror path for older pinned modules. This adds no
Win32 import or companion API. The existing sync_clip_cursor host seam writes
the same shared tuple. No TrackMouseEvent generation/lifetime, capture, focus,
DirectInput, DirectSound or Worker IO behavior is repaired in this batch.

## Contract and scope

Microsoft documents [ClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clipcursor)
as screen-coordinate confinement of positions set by either SetCursorPos or the
mouse, with NULL freeing movement across the screen. It describes the cursor as
a shared resource and requires the application to release it before relinquishing
control. [GetClipCursor](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclipcursor)
observes those bounds and reports screen dimensions when unconfined.
[RECT](https://learn.microsoft.com/en-us/windows/win32/api/windef/ns-windef-rect)
contains four LONGs in left, top, right, bottom order. These references are API
contracts, not a measured Windows 98 VM trace.

The batch audits all currently supported RECT fields together:

| Surface | Coverage / policy |
| --- | --- |
| RECT memory | Allocated direct and HEAP_SHARED inputs; every byte split across two separately backed guest pages; a backed affine-continuation decoy; const input, full page and allocation canaries; independent literal output observations |
| Coordinates | Positive, zero, signed negative and distinct large signed LONG fields; full desktop, mixed-sign and one-pixel rectangles; no invented multi-monitor geometry |
| Point boundaries | Interior, included edges/corners, exact excluded right/bottom and outside corners; immediate confinement, later SetCursorPos, actual absolute mouse_event through renderer/host/PeekMessage and relative movement clipped at the edge and after release |
| Repeated calls | Repeated same rectangle and NULL; replacement changes all four fields; release does not move the existing guest point |
| Threads / creators | Real USER TIDs 1–16 and actual creator HWNDs; a new instance observes extant state; sibling replacement/release changes production guest input; cleanup and new thread instances do not reset it |
| Window lifetime | Public foreground/active/focus changes, move/resize, hide, disable, destroy and actual numeric HWND reuse with a new generation retain the screen-coordinate clip until explicit release |
| Desktop | Current configured desktop dimensions after NULL; explicit clip remains screen-relative through a desktop size change |
| Win16 | Actual NE loader relocation and far USER.16/.17/.70 calls; signed RECT16 widening, one-pixel bounds, NULL far pointer, returned points, Pascal cleanup, nonvolatile registers and canaries |

Empty/inverted RECTs retain the existing success/inactive behavior; the fixture
logs these as compatibility observations without claiming an undocumented
Windows oracle. No invalid-pointer exception, LastError ordering, window-station
ACL, input-desktop switching, foreign-process clipping authority,
AttachThreadInput, multi-monitor intersection or full Win98 parity is inferred.
The existing per-process desktop/foreground selection policy is retained.
A real Windows VM is required before extending any essential unknown contract;
Wine is not a reference here.

## Validation and evidence

Evidence: `scratch/runs/clipcursor-api-batch-fix-20261212T3816/`.
The public fixture loads a PE through checkLoadPeEntry, resolves USER32/KERNEL32
imports, and executes real x86 PUSH/CALL stdcall thunks and a separate guest
continuation. It checks stack cleanup, argument frames, nonvolatile registers,
allocated code/data canaries and real TIDs. Input retrieval uses the production
host check_input imports and renderer, not a fabricated input adapter.

The matched public PE baseline has 2,456 passing / 150 failing assertions;
the candidate has 2,606 passing / zero failing assertions. The native NE control
adds 11 passing assertions. Causal variants bypassing clip clamping or NULL
release fail 32 and 149 assertions respectively. The default whole mode passes 2,617 assertions (PE + NE); the matched
whole baseline passes 2,467 and fails 150. All 13 full neighboring batches pass:
TrackMouseEvent has 4,919 assertions and the other 12 total 377,189, including
SetWindowLong at its full 36,480 (the 1,040 field subset is not a full run).
Final publication receipts are recorded in result.json.

The legacy immediate-confinement supplement retains its 114 failures on both
matched modules: its unclipped-negative-position expectations conflict with the
existing screen clamp. Eight renderer-only relative/absolute/release/retirement supplements
also retain their original failures on both baselines; their source is unchanged.
Current and older-module Worker publication/FIFO/transport-failure controls,
pointer and keyboard process retirement, actual Worker DLL IO for TIDs 1–16,
and the DirectInput cooperative lifecycle control pass.

An initial screen-clamp fixture preparation failed because source inputs changed
during sealed compilation; a fresh stable invocation passes on both modules.
These are retained honestly and are not this defect's RED evidence.
