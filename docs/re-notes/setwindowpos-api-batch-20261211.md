# SetWindowPos transaction, lifetime and publication batch

Run: `setwindowpos-api-batch-fix-20261211T3684`.

This is Windows 98 emulator guest compatibility work. Authored PE/x86 fixtures
manipulate emulator guest windows and allocated guest memory only. There are
no host windows, real-user input, external targets, game runs, performance
measurements, Wine reference runs or deployments. Fallout3672 and SimCity3680
retained priority and published their independent changes during this batch.

## Contracts and audit boundaries

Microsoft's [SetWindowPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
defines positioning, insertion handles and the preservation/visibility flags.
[WM_WINDOWPOSCHANGING](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-windowposchanging)
allows proposal mutation while protecting NOACTIVATE and NOOWNERZORDER.
[WM_WINDOWPOSCHANGED](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-windowposchanged)
describes the committed operation; derived MOVE/SIZE belong to DefWindowProc.
[IsWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow)
explicitly warns that recycled handles can identify a different window.
These are documented API contracts, not measurements from a Windows 98 VM.

| Area | Audited support and limits |
| --- | --- |
| Local targets | Registered A/W, builtin STATIC, zero-procedure, child and owned popup windows; hidden, normal, iconic, maximized and disabled states |
| Position/size | Independent NOMOVE/NOSIZE, signed coordinates and positive dimensions; callback-mutated proposals; existing CW_USEDEFAULT/adjusted-center compatibility retained |
| Visibility | SHOW/HIDE with movement, sizing, order, NOACTIVATE and FRAMECHANGED combinations; simultaneous SHOW+HIDE precedence is not asserted |
| Z order | TOP, BOTTOM, explicit local sibling, self insertion, NOZORDER and public/renderer coherence; child TOPMOST/NOTOPMOST use the existing single sibling band |
| Top-level special handles | -1/-2 admission, geometry and NOACTIVATE are checked separately; persistent topmost bands and complete owner-group ordering remain incomplete and are not given a literal Windows parity oracle |
| Activation | NOACTIVATE preserves the caller queue; clear-NOACTIVATE calls participate in the matrix, but the existing core has no general activation transaction for that flag being clear. This batch does not claim that missing behavior is implemented |
| Frame changes | FRAMECHANGED participates in the combined matrix and existing client recalculation; precise WM_NCCALCSIZE delivery is an existing gap, not established by internal recalculation |
| Lifetime/admission | NULL, unknown, desktop, destroyed, retained retired row, reused numeric HWND and known foreign target; local live admission remains the setter policy |
| Publication | Independent process memories with socket desktop and shared renderer; full owner placement, STYLE and USERDATA, visibility and absence of caller-local aliases |

Foreign setter refusal is retained policy, not an inferred Windows permission
contract. Neither numeric historical LastError nor exact reentrant return
semantics are inferred. Failing an old CHANGING transaction after its target
was replaced is the emulator's conservative lifetime policy. A completed
CHANGED transaction retains its prior successful result while subsequent paint
must not affect the replacement. Self insertion retains existing order, and
the child NOTOPMOST projection retains the existing USER policy; neither
introduces a new Windows topmost model. The unrelated Windows foreign-extra
reference 4352 is not duplicated. No Wine oracle was used.

The audit included the published ShowWindow activation/lifetime change
`79f6967c4`, SetWindowPlacement `0add742a9`, SetWindowLong `42495fe30`,
MoveWindow's separate core, insertion-sibling destruction, native Win16
positioning and existing top-level order publication. ShowWindow's successor
selection for 0/6, secondary command 2 and nonactivating 4/7/8 are unchanged.
The actual Win16 position continuation remains its own notification owner;
this batch adds no adapter or bridge.

## Actual defects and repair

The original SetWindowPos admission accepted a host-retired row because it
checked only table membership. Its CHANGING continuation likewise checked
only numeric membership. A guest callback can DestroyWindow, create another
window with the recycled number, then return: the old transaction moves,
resizes, reveals and sends CHANGED to the replacement. A callback in CHANGED
can also replace the window before final nonclient paint is queued.

The core now admits a live row and captures its 64-bit generation in an
invocation-owned local. CHANGING must return to the same live generation
before commit. CHANGED must return to that generation before final paint.
Cancellation still releases the invocation's WINDOWPOS slot; callback-mutated
fields, protected flags, existing locals and stdcall continuation stay intact.
There is no new allocation, retained callback context or export.

The combined matrix also exposes publication errors. The host's SHOW branch
could raise a surface despite NOZORDER. Revealing a hidden child while inserting
after itself could similarly raise only the renderer. The host show bump now
respects NOZORDER, and the core normalizes self insertion to preserve order
before calling the host. Finally, the renderer recognizes the existing child
NOTOPMOST-to-TOP policy rather than leaving its previous rank unchanged while
USER raises the child. Existing ordinary top-level authority insertion and
insertion-sibling retirement normalization remain in place.

## Fixture and evidence

`test/test-setwindowpos-api-batch.js` loads an authored PE into the whole
canonical module and resolves public USER exports. Calls execute real x86
PUSH/CALL thunks. Every call checks exact stdcall cleanup, nonvolatile registers,
one continuation, complete caller frames, executable bytes, allocated canaries
and zero synchronous callback depth. Each PE load uses checkLoadPeEntry.

The matrix combines seven flag dimensions across the six target classes and
five starting states. It establishes order with public positioning after
ShowWindow setup, avoiding assumptions about creation/show order. Callback
observations check the prior rectangle and owner style during CHANGING and
the committed rectangle/style during CHANGED. Nested positioning checks
independent WINDOWPOS storage. Callback reuse uses real public destruction and
creation; a host retirement hook steers only the allocator's next numeric
handle. It never writes generations or creator metadata. A second initialized
thread shares real process memory, and every TID is in the actual 1..16 range.

The two-process topologies use distinct 512 MiB memories and process IDs.
Owner getters observe the complete placement and opaque owner data after
publication, without creating a local row. Retained retired rows must receive
neither position notification. A replacement created in CHANGED drains only
its own initial nonclient work; public PeekMessage must find no stale paint
from the retired outer transaction.

The final identical fixture reports **135,732 passed / zero failed** on the
candidate and **135,214 passed / 518 failed** on the original. Independently
removing live admission, generation validation, final paint validation, self
insertion normalization, SHOW preservation or child NOTOPMOST publication
produces 5, 58, 12, 3, 171 and 1 public failures respectively. Suppressing owner
publication selectors 13/14/20/33 produces 960/960/5760/5760 public failures.
All ten negatives terminate normally with assertion failure and no leaked
scope; none uses admission failure as RED.

The final Node 24 locked full build passes and reproduces the tested candidate
module SHA-256 `080a9482eade4953e08277d88cb5ae1a2cbb82bfbaeb2a09d80358bc341e755b`.
All 157 compiler inputs agree with the causal-control inputs and final build.
The 62 common actual compiled JavaScript files differ only in
`lib/host-window.js` between the final baseline and candidate.

The optional TetriNET-backed WM_WINDOWPOSCHANGED regression was excluded under
the task's no-game restriction. Its lock-waiting process was stopped before
any guest started; its terminal native receipt records 143 and no leak. The
remaining positioning/lifecycle controls use authored guests, including the
existing native Win16 controls. This omitted game test is not counted as a
passing regression.

The full ShowWindow (28,246), placement (16,140) and SetWindowLong (36,480)
batches pass, along with 22 tracked position/lifecycle controls and the
preexisting untracked SHOW/NOZORDER control (157 checks). The preexisting
untracked `test-child-position-final-z-commit.cjs` cannot instantiate its
extracted module: it omits `wnd_lookup_retired`, which GetTopWindow requires.
It fails identically with the original position source substituted. That
admission failure is recorded separately and supplies no RED/GREEN evidence;
the new whole-module matrix covers child final order through public APIs.

Final numerical results, causal controls, focused regressions, compiler-input
identity, native terminal receipts and publication status are recorded in the
run's `result.json`, written last. Original source recovery uses Git commit
`79f6967c4351402860d10d58d7808b33c12d96ee` and the retained patches and
control-generation scripts, not a source-tree snapshot. Disabling all own WAT
changes reproduces the retained baseline module byte for byte. The candidate
and WAT controls differ from the original in exactly one function body; all
other standard sections and the module ABI are unchanged.

Failed scopes remain named: the first full build encountered a foreign
in-progress callback-review hash; the first fixture incorrectly returned zero
for NCCREATE; an early renderer oracle confused iconic surfaces with visibility;
the first two-memory oracle imposed unimplemented topmost-band ordering;
resetting ShowWindow setup initially left child order unestablished. Those
scopes are not substituted for final contract RED/GREEN. An initial admission
negative stayed green because the later lifetime guard still rejected the
retired window; the final negative also checks that no callback is delivered.
A failed attempt to generate an unnecessary host callback review wrote no
review file. No producer census exception was added.

No external box was created. Box ID, state, expiry, creation/deletion times and
stop receipt are all null.
