# GetScrollInfo allocated shared-heap output (2026-12-04)

Run: `20261204-refill-1104-scrollinfo-shared`.
Purpose: emulator compatibility for original-game scrollbar UI. No game
binary, real-user input, Wine reference, browser route or benchmark is involved.

Existing `test/test-scrollinfo-page-clamp.cjs` exercises public exports with
linear SCROLLINFO storage; `test/test-scrollinfo-control-axis.cjs` injects WAT
wrappers and constructs control state internally. The other GetScrollInfo
fixtures exercise listbox/combobox behavior. None provides equivalent public
compiled-x86 output coverage on a real HeapCreate(HEAP_SHARED)/HeapAlloc buffer.

The new `test/test-scroll-info-shared-output.js` loads the unchanged compiled
module and authored PE fixture. Authored x86 calls resolve public DLL exports,
register an authored class with a public DefWindowProcA tail-call wndproc,
create an ordinary window with horizontal and vertical standard scrollbars,
and allocate a 60-byte shared destination and unrelated 73-byte shared object.
HeapSize and HeapValidate establish actual allocated shared-heap membership.

Public SetScrollInfo authors two independent, valid literal states with mask
7 (SIF_RANGE | SIF_PAGE | SIF_POS), without clamping:

| Bar | nMin | nMax | nPage | nPos | Literal field bytes |
| --- | ---: | ---: | ---: | ---: | --- |
| SB_HORZ | -17 | 123 | 13 | 39 | `efffffff7b0000000d00000027000000` |
| SB_VERT | -29 | 456 | 31 | 84 | `e3ffffffc80100001f00000054000000` |

Each axis is queried on linear and allocated shared storage, twice per mask
(7, 1, 2, 4, 3, 5, 6), giving 56 GetScrollInfo queries. The expected bytes come
from the literals, independently of the getter and internal window tables.
The complete 60-byte destination is checked: 28-byte SCROLLINFO, unchanged
cbSize=28 and exact fMask, selected fields, unselected fields including
nTrackPos, and all 32 outer guard bytes. Inactive output, setter storage and
the unrelated shared allocation must remain unchanged. SetScrollInfo input
and its guards are checked too. Every public call checks stdcall ESP cleanup,
EBX/ESI/EDI/EBP, unchanged authored x86 and guest span closure. Get/Set and
noncallback calls check all 4096 stack bytes; window lifecycle callbacks
check outer lower guards and the upper half of the stack.

This follows the documented [GetScrollInfo field selection](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollinfo)
and [SCROLLINFO layout](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-scrollinfo).
The fixture does not set or query a tracking position: SetScrollInfo cannot
author nTrackPos. It avoids empty/unknown masks, invalid handles and unrelated
validation-policy changes. The values satisfy the documented
[SetScrollInfo bounds](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollinfo).

Baseline module SHA-256:
`b6d6d0969de9fa879e170fc5f3a66121827ac1d146167c0b70b29ce3584e4057`.
Both first linear queries pass. The first allocated shared query throws
`ESHAREDHEAP_LINEAR_ACCESS` at GetScrollInfo's eager g2w conversion. The
finally block still destroys and verifies the window, unregisters the class,
validates/frees both heap objects, destroys the heap, unloads USER32, frees
all fixture allocations and verifies zero outstanding guest spans.

The narrow repair in `src/09a5b-handlers-window-late.wat`, solely
`handle_GetScrollInfo`, keeps the destination as a guest pointer and uses
`$gl32` for fMask and `$gs32` for selected outputs. Internal
scrollbar reads, axis choice, return value and stdcall epilogue are unchanged.
The isolated `implementation.patch` is retained in the run and reverse-checks
against the working file. Other owners' modifications in that file are
preserved. The mixed source file and dependent new regression stay as tested
uncommitted WIP; this independent investigation note is publishable alone.

Validation and final evidence are recorded in the run's `result.json`, written
last, together with finite supervision receipts and exact relevant diffs.
The normal and compatibility modules both pass all 56 queries and 93 public
calls including cleanup. Existing page-clamp coverage passes 331 public calls;
existing control-axis coverage passes 1024 queries/1032 calls with no failures.
The mandatory locked build passes. Tested normal module SHA-256:
`b148e0152c8121bb0ed338a6decaf2f869c1701a51f2bcbff66d6c09d5b72bdc`.
Its hash matches the retained compiler facts. At the post-build source check,
151/152 compiler inputs match; an unrelated concurrent edit to 09c5-menu.wat
accounts for the sole mismatch. The owned scrollbar source matches exactly.
The tested binaries are retained; this does not claim an isolated whole-tree
build or final gameplay acceptance.
The first build failed because the patch initially used the JavaScript export
names guest_read32/guest_write32 as WAT identifiers. Those calls were corrected
to the existing internal helpers; the failed build receipt is retained.
No Boat box was created: box ID/state/expiry/create/stop receipt are all null.
