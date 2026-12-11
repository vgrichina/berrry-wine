# SetScrollInfo split guest input (2026-12-11)

Run: `setscrollinfo-split-input-fix-20261211T3244`.
This is original-game Win98 USER/scrollbar compatibility engineering.

`handle_SetScrollInfo` formerly used guest-aware scalar reads only for
HEAP_SHARED. Other callers translated the structure once and then loaded
fMask and selected fields at linear offsets. Guest-adjacent mappings can
have disjoint backing, so valid SCROLLINFO input could read an unrelated
physical allocation. The repair selects existing `gl32` reads for mapped
guest pointers as well. The original NULL/missing-pointer sentinel-offset
fallback remains. No shared helper, allocator, scrollbar math, axis, return,
painting, visibility or runtime policy is changed. GetScrollInfo3240 published
its separate handler before this edit; that implementation is preserved.

The [Microsoft SetScrollInfo contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollinfo)
defines fMask selection, page bounds of zero through the inclusive range size,
position bounds through nMax-max(nPage-1,0), and the current position return.
These are documentation-based expectations, not measured Windows VM results.

`test/test-setscrollinfo-split-input.js` runs the whole production module,
public loader-resolved exports and authored x86 calls. It registers a real
window class forwarding to DefWindowProcA, creates a window with both standard
bars and horizontal/vertical SCROLLBAR children, and checks both SB axes and
SB_CTL. Two separately allocated 64-KiB mappings are guest-adjacent; a third
independent allocation physically separates them. The fixture verifies that
layout before using all 27 split positions of a valid cbSize=28 structure,
including splits inside fMask and the selected range/page/position DWORDs.
The physical spacer is independently filled with zero and 0xb9; expected API
values never derive from that data. Ordinary linear and real
HeapCreate(HEAP_SHARED)/HeapAlloc pointers are positive controls.

Eight literal cases cover range-only, page-only, position-only, combined
selection, oversized unsigned pages, lower/upper position clamps,
SIF_DISABLENOSCROLL and the existing emulator tracking compatibility.
For example [-29,456,31,999] becomes [-29,456,31,426], and
[-7,2,UINT_MAX,30] becomes [-7,2,10,-7].
Tracking is explicitly existing emulator behavior; Windows SetScrollInfo
does not set nTrackPos.

All 1,856 setters check literal returns, actual axis records using existing
production diagnostics, opposite-axis isolation, independent normal-mask
public GetScrollInfo readback, arrow state, standard scrollbar style bits,
unchanged window visibility and requested/state-change painting. Controls
retain their own visibility and acquire no standard scrollbar style bits;
no-redraw calls with no arrow change leave their client paint flag clear.
The whole input, outer guards, both full physical backings, all 64 KiB of the
spacer and an unrelated shared allocation remain unchanged. Authored x86,
exact caller ESP/stack guards, EBX/ESI/EDI/EBP, bounded return continuation and
closed guest spans are checked on public calls. Cleanup destroys windows,
unregisters the class, frees mappings/heap objects/guest allocations, closes
the heap and DLL and stops harness audio.

The original module has 1,156 wrong actual/readback states and 992 wrong
returns; linear and HEAP_SHARED controls pass. A fresh compile disabling only
this fix exactly reproduces the original module and those failures.
The candidate passes all 1,856 cases.
Original SHA-256:
`19deaeb4f82ee7126eba16bb7de993513e6903216abc7c33975758796d6a043d`.
Candidate SHA-256:
`a0777dfdcbffd255e8a023b07cd1c813d57371664f4d3ee7be92f82913914c84`.

The inherited untracked `test-scroll-info-shared-output.js` mask-zero BOOL
assertion remains unchanged and is not waived. This fixture uses mask 7
readback plus direct production state diagnostics to isolate input mapping.
No Win16 SetScrollInfo adapter calls this handler: USER.475 has an ordinal
name but no implemented dispatch in `09e-win16-api.wat`. No actual Win16
SetScrollInfo bridge is claimed; focused Win16 scroll-control and USER
scratch tests cover the adjacent implemented paths.

An initial fixture assertion wrongly demanded a control repaint when only
the page covered the range with redraw zero. Control visibility is retained,
and no arrow change occurred, so the existing implementation correctly left
it clean. The owned assertion was corrected; the failed candidate scope is
retained. The first baseline also seeded the opposite control axis through
standard-bar calls; the final fixture leaves it at its literal fresh zero
state so it can assert that SB_CTL never adds standard scrollbar style bits.
Neither correction changed production UI semantics or a foreign test.

The Node 24 locked build, focused results, unchanged inherited failure,
source/binary provenance, negative control, publication and terminal
supervision receipts are recorded in the run's `result.json`, written last.
No Boat box was created: ID/state/expiry/create/delete/stop receipt are null.

Nine focused tests pass: full shared-client (9,904 queries), shared range
output, page clamp, control axis, Win16 scroll control, Win16 USER scratch,
main-window destruction/recreation, host terminal stop and EnableScrollBar
(10 checks, including arrow pixels and hit testing). The preserved
GetScrollInfo split-output fixture also passes all 1,856 queries against the
candidate. The inherited mask-zero assertion independently fails before and
after with the same BOOL 1 versus expected 0; its normal-mask checks pass.
