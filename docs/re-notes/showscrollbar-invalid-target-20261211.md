# ShowScrollBar target admission

This is guest Win98 window/scrollbar compatibility inside Wine Assembly, with
generated PE/NE guests. No real input capture, security research, Wine reference
run or measured numeric Windows 98 error parity is involved.

Microsoft's [ShowScrollBar contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-showscrollbar)
requires a window handle for SB_HORZ/SB_VERT/SB_BOTH or a scrollbar-control handle
for SB_CTL, shows/hides the selected bars, and specifies nonzero success and zero
failure. It directs callers to GetLastError but does not establish a numeric
Win98 error for these cases. The emulator's existing LastError preservation on
both success and failure is retained.

`show_scroll_bar_core` tested table membership with `wnd_table_find`. That helper
deliberately treats NULL as a search for the first unused row. With free rows,
ShowScrollBar(NULL, ...) therefore returned success and could write the unused
row's style and NC state, call host visibility/layout operations, or clear paint.
A full table happened to reject NULL. A retired row could also pass membership
while its host publication was still being destroyed.

The repair replaces only that admission predicate with `wnd_lookup_live`, which
already rejects NULL, missing and retired rows. It leaves every valid branch
unchanged: style masks, client layout, host synchronization, effective visibility,
NC paint, subtree clearing, parent exposure, same-state success, invalid-selector
failure and LastError. Renderer-only publications remain unsupported here, as
before. No SB_CTL class-policy change or new target-race policy is introduced.

`test/test-showscrollbar-invalid-target.js` uses the full canonical production
module without added exports or source replacement. Its Win32 mode loads a
generated PE and resolves public imports, checking actual x86 continuations,
stdcall cleanup, nonvolatile registers, caller-frame perimeters and callback depth.
It covers every selector with show/hide, NULL at empty/partial/full/emptied table
occupancy, unknown handles, actual DestroyWindow and slot/numeric reuse, live
hidden windows, builtin windows, both real scrollbar-control axes and a retired
row observed during actual host teardown. Invalid cases compare window/style,
client rectangles, scrollbar state, damage counters/flags, host publications,
backing pixels, guest callback logs and host calls. Positive controls check
client resizing/synchronization, visible NC work, hidden no-paint, control
visibility, pending-paint clearing, sibling retention and repeated-call behavior.

The `--win16` mode generates an NE image with real loader-relocated USER.267
calls and USER.41/53 window lifetimes. Ordinary guest gates permit observations
around each call. It checks NULL with empty/partial/emptied tables, all standard
selectors, a real scrollbar control, actual mapped HWND16 identities and far
Pascal SP/nonvolatile restoration. USER.267 directly shares the repaired core;
its void result and six-byte Pascal argument cleanup are unchanged.

Evidence: `scratch/runs/showscrollbar-invalid-target-20261211T3212/`.
The paired canonical modules differ only in this function. Public Win32 baseline
88 PASS / 32 FAIL becomes 120 PASS; Win16 baseline 20 PASS / 15 FAIL becomes
35 PASS. Disabling only the new guard reproduces failures in both public modes.
Source/input hashes, relevant Git diffs, retained modules, finite supervisor
receipts, final focused checks, build and publication status live in that run.

Initial fixture corrections are disclosed in the evidence: STATIC retains its
existing builtin client-size policy, Win16 uses mapped handles rather than the
low word of HWND32, and window-rectangle host reads also serve layout, so they
are not a paint-only oracle. An unsupported guest_read16 helper was replaced
with existing byte reads. A reused receipt name stopped one driver entry before
guest execution. Two mistakenly selected browser fixtures failed and were closed;
one produced an initial image before its missing-move-ack failure. A failed
cross-device temporary-directory move interrupted removal of that fixture list,
causing one unintended keyboard restart, then explicit cancellation. These
browser attempts are not acceptance evidence and were not pursued. The final
focused set contains inspected in-process tests only.

Final focused checks: 15 PASS. `test-scroll-info-shared-output.js` separately
fails its mask-zero BOOL expectation with both original and repaired modules
(`linear BOOL`, 1 versus expected 0); this test never calls ShowScrollBar and
was left unchanged. The initial required build encountered the independently
introduced `test-worker-guest.js` raw-region literal. Repair3216 corrected that
file separately; the Node 24 locked build then passed. Shipped bytes match the
candidate plus the build's 37-byte layout stamp, with all 157 compiler inputs
verified. An initial provenance comparison mixed compiler comment-normalized
text hashes with raw file hashes; the retained corrected comparison checks
each representation against the same representation.
