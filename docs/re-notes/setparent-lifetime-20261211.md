# SetParent retired-lifetime admission

Run: `setparent-lifetime-regression-and-fix-20261211T3708`, following
`setparent-api-batch-fix-20261211T3700`. This is Win98 emulator compatibility
work on guest windows and allocated guest memory. No game, host-window,
real-user capture, Wine reference, performance run or deployment is involved.

`handle_SetParent` previously admitted both arguments with `wnd_table_find`.
That lookup can find a retired row during renderer deletion, and HWND zero
can match an empty slot. Public SetParent could mutate the retired target or
attach a surviving window to a retired parent. Later recursive removal of
that parent could destroy the surviving window. Host-initiated retirement
also exposes the stale-row path.

Both admission checks now use `wnd_lookup_live`. The existing NULL/desktop
destination normalization and failure epilogues remain. No callback, import,
export, style rewrite, allocation, thread permission or continuation changes.
The published ShowWindow `79f6967c4`, placement `0add742a9`, SetWindowLong
`42495fe30` and SetWindowPos `1781d38b7` repairs are preserved.

The tracked `test/test-setparent-lifetime.js` runs the full canonical module
through public x86 imports. It observes actual renderer deletion, where
IsWindow already reports the retiring HWND invalid, rather than assigning
retirement or a generation in a test seam. It covers registered/native A/W
windows, child and popup targets, retired target and destination, host
retirement, complete deletion, numeric HWND reuse, local/NULL/desktop live
controls, cycles, unknown handles and retained foreign refusal policy. The
foreign controls use independent process memories with both socket desktop
publication and a shared renderer. An initialized actual TID 2 also exercises
same-process mutation; all observed TIDs are in 1..16.

The expected refusal is checked through public results and absence of USER
and renderer mutation. Positive controls check successful public parent
queries, full style retention and surviving generations. The fixture does
not calculate its expected result by calling the admission helper. Real guest
PUSH/CALL/RET execution checks exact stdcall cleanup, nonvolatile registers,
one continuation, call-code preservation and allocated stack/memory canaries.
Each PE load checks `checkLoadPeEntry`. State hashes are atomicity observers,
not an implementation of SetParent. This establishes deterministic reentry;
arbitrary concurrent cross-thread retirement after validation is unproven.

## Separate mixed-style diagnostic

The whole API audit is **not green**. The earlier completed original reports
151146 PASS / 1848 FAIL; its candidate reports 151234 PASS / 1760 FAIL. The
remaining 1760 failures concern public/root sibling order after reparenting
non-child windows whose WS_CHILD/WS_POPUP bits are deliberately unchanged.
The retained fixture's stored-parent grouping and the renderer's style-based
root grouping disagree. These are diagnostic mismatches, not an established
Windows ordering oracle or a reason to expand this lifetime fix.

The exact final authored fixture is recovered in this run with SHA-256
`d64f7e45e6a5e41c6d3f9e7675df227b6fc9cfd62165f44b4fecf695148e42e7`.
Its unchanged 175-assertion lifetime scope previously measured candidate
175/0, original 131/44, and each individual restored guard 153/22. Those
numbers are lifetime scope only. The new tracked fixture adds independent
controls; its final results and the exact-fixture diagnostic reruns are in
this run's receipts and result, with neither scope relabeled as whole-API
acceptance.

Final identical tracked-fixture results are candidate 253 PASS / 0 FAIL,
original 209 PASS / 44 FAIL, target-guard-disabled 231 PASS / 22 FAIL and
parent-guard-disabled 231 PASS / 22 FAIL. All four exit normally with no
leaked tracked processes. Exact authored-fixture reruns reproduce both the
175-assertion lifetime counts and the whole diagnostic counts above.

Owner real-Windows reference request 4439 remains pending for owned popup
and owned overlapped targets reparented to another local window and NULL:
return, GetParent, GetAncestor, GW_OWNER, GWL_HWNDPARENT A/W, rectangle,
GetTopWindow and GW_HWNDNEXT chains. It is separate from request 4352.
No native Win16 SetParent adapter or new foreign setter permission is assumed.

## Existing harness limitations

The old untracked `test-native-parent-surface-attachment.cjs` explicitly
expects public SetParent to accept a retired raw row. Its direct-host
`set_parent` publication policy is separate: that host import can retain a
raw relation while declining child status. The public-acceptance expectation
conflicts with the lifetime repair. A run-local assertion audit requires
public rejection and exact preservation of both existing publications; the
shared old fixture remains unchanged. Its other attachment assertions are
not weakened or promoted to passing evidence.

That run-local audit passes its corrected retirement case on the candidate
and fails it on the original. Overall it still reports candidate 4 PASS /
11 FAIL and original 3 PASS / 12 FAIL because the unrelated cases remain red.

The prior original/candidate attachment totals are 4 PASS / 11 FAIL and
3 PASS / 12 FAIL, respectively, including that obsolete acceptance assertion.
Native composite clipping remains 6 PASS / 27 FAIL in both versions;
compositor traversal remains 34 PASS / 33 FAIL in both. The child-Z extraction
fixtures lack `wnd_lookup_retired` in their dependency closures on both
versions. These failures are explicit limitations, not regression proof or
green tests. This task does not expand runtime source to repair old harnesses.

The required full suites pass on the byte-identical fresh candidate:
ShowWindow 28246, placement 16140, SetWindowLong 36480 and SetWindowPos 135732.
Node 24.18.1 runs the locked full build. All 157 compiler inputs match the
retained candidate; restoring both guards reproduces the original module
byte for byte with the normal layout stamp. ABI, data and signatures match;
only one of 18095 function bodies differs. Individual guard-disabled modules
are built from the same source through the canonical compiler.

Evidence retains finite native receipts, failures, source/new-file patches,
module identities, actual runtime dependencies and closure observations.
No box was created: box ID/state/expiry/create/delete/stop receipt are null.

The first two-slot attempt did not start because slot 2 was occupied; it is
an admission failure. A test-helper cleanup briefly omitted its `str` export;
those four failed setup runs are retained and are not causal RED evidence.
The final fixture restores that export and is identical across all four
acceptance/causality runs. All 15 runnable focused parent/lifecycle controls
also pass, including the four two-memory controls previously lacking slots.
