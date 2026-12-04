# Win16 nested modeless return repair, 2026-12-04

Evidence: `scratch/runs/20261204-refill-1317-win16-nested-modeless-return/`.
This is Windows 98 emulator guest callback compatibility; it does not capture
real user input. No Wine reference, game media, worker or Boat box was used.

The retained 1308 failure and its note identify outer USER.219 creation parking
forever after an inner USER.219 creation/destruction inside WM_INITDIALOG.
The [Microsoft API contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-createdialogindirectparama)
requires modeless creation to send WM_INITDIALOG and then return its HWND;
DestroyWindow destroys the resulting window. The historical Win16 reference
and exact Pascal argument forms are linked in the 1308 note. Current public
USER.219 consumes a far template pointer and 12 argument bytes; USER.218 takes
an HGLOBAL and consumes 10. Those public frames remain unchanged.

## Repair in shared working tree

Inspected DialogBox, DialogBoxIndirect, run, init_complete and the entire pump
before claiming precise spans. The shared `win16_dlg_modeless_pending` HWND
cannot describe nested suspended creations: inner completion clears it before
outer completion tests it. Both creation entry points now pass their existing
modeless argument into `win16_dlg_run`. That invocation's existing stack owner
restore DWORD at +6 holds -1 for modeless creation, zero for modal without an
owner to restore, or the real modal owner HWND. Synthetic live HWNDs cannot
be -1. No frame size or offsets change: HWND +0, far return +2/+4, owner/mode
DWORD +6, total ten bytes. init_complete and pump consult that DWORD. The
modeless arm retires all ten bytes and returns the live HWND. The modal arm
continues the existing owner-disable/restore and EndDialog result teardown.
No modal consumer needs offset changes, and query frames keep their zero-HWND
recognition before creation-mode inspection.

The production changes are limited to the five named functions, their frame
comment and removal of the obsolete global. Foreign pump query dispatch,
modeless query functions and modal TIMERPROC routing are byte-preserved.
`own-source.patch` is a minimal patch relative to the exact pre-edit shared
source. Reversing our replacements reproduces its recorded SHA-256 exactly.
The callback-census feature review anchors only the changed pump hash; callback
ownership remains pending. The legacy temp-file test's obsolete shared-global
regex now checks the explicit modeless argument at the run call.

## Verification and limits

`test/test-win16-nested-modeless-return-1317.js` retains the 1308 NE bytes
exactly for its first case: SHA-256
`5a9a64078d0ccdbd36982f2d8a752cd754567115e0c11ab3f98bba52a13aaa4a`.
It completes in one run(200), compared with the retained failure's 200 calls.
Both handles return correctly, inner destruction retires its lifetime, the
outer/edit remain live during the callback, outer destruction succeeds,
IsWindow(outer) becomes zero and GlobalFree returns zero. All 972 data bytes
outside the exact 26 output words remain unchanged against the loaded image
(including loader-owned DGROUP bytes). SP/BP, BX/SI/DI and CS/SS/DS/ES restore.
Two mixed callbacks use the same generator, public USER.218/219/88 and real
RETF 10: modeless outer/modal inner returns EndDialog result 43 from inner;
modal outer/modeless inner returns EndDialog result 42 from outer. Both pass
these guards, ABI and cleanup checks. No extra game matrix was created.

The original 1308 test was rerun meaningfully: its outer return, completion,
stack and window-lifetime observations now succeed, but it still exits 1 at
its separate focus assertion (observed zero, expected edit 258). The focused
1317 regression observes that focus value without asserting the unresolved
focus policy. This task does not claim that the original test fully passes
or that focus is repaired.

The same-module suite also passes existing ordinary modeless creation/query,
modal destroy/reentry/handle reuse, WINDOWPOS/focus/modal completion, modal
timer routing (106 isolated cases), and temp-file/indirect-frame coverage.
The legacy modal destroy fixture needs a run-local VM `require` shim because
current host.js gained that dependency; its guest and production module are
unchanged. This is recorded in `legacy-host-require.cjs`. The timer test itself
is an isolated source harness, not a full-module delivery proof. The temp-file
suite compiles its own source harness. Full-module controls share the exact
current built module under a build lock and one weighted emulator lock.
The suite records its SHA-256 before/after and fails if it changes.

The first locked build correctly refused the changed pump census hash. After
adding the anchored lifetime description, the locked build passed. An initial
additional guard compared DGROUP loader bytes with pre-load file bytes and
failed at offset 6; the corrected guard snapshots the actual loaded image.
The original modal fixture initially failed before guest launch for missing
VM require; the explicit run-local shim addresses that prerequisite. These
failures are retained in supervisor logs and are not represented as passes.
Final build/suite receipts and exact final module identity are in result.json.

## Publication boundary

The production file already contained foreign unpublished query/timer WIP.
Its mixed source, dependent regression, legacy regex edit and census anchor
remain uncommitted. Only this diagnostic/repair note is published. Do not
commit the dependent test alone to main: it requires the retained source
patch. `result.json` records final publication and resource receipts. The
existing uncommitted 1308 fixture is preserved. No source/module copies were
retained; Git diffs, our minimal patch, unique authored NE and recovery recipe
(`node test/test-win16-nested-modeless-return-1317.js` after a locked build)
provide the task evidence.
