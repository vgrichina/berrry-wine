# SetWindowLongA/W whole API audit

This is Win98 guest USER32 compatibility. Authored PE fixtures manipulate only
emulated windows and allocated guest memory. There is no game, host window,
real-user input, Wine reference or Windows VM measurement. Evidence lives in
`scratch/runs/setwindowlong-api-batch-fix-20261211T3632/`.

## Contract and scope

Microsoft's [SetWindowLongA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlonga)
and [SetWindowLongW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowlongw)
contracts return the previous LONG on success and zero on failure. They
explicitly prohibit replacing another process's WNDPROC. The restriction is
about process ownership, not the creating thread: another thread in the same
process can install its procedure. The [window procedure overview](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-window-procedures)
also disallows subclassing another application's windows.

| Index | Field | Audited behavior |
| --- | --- | --- |
| -4 | WNDPROC | Owner-local procedure, previous value and real guest dispatch; foreign procedure replacement rejected |
| -16 | STYLE | Local replacement and previous value; foreign readers retain live USER selector 33 |
| -20 | EXSTYLE | Local replacement and previous value; foreign readers use selector 10 |
| -12 | ID | Local replacement and previous value; foreign readers use selector 11 |
| -21 | USERDATA | Local opaque bits and previous value; foreign readers use selector 20 |
| -6 | HINSTANCE | Existing unsupported setter remains zero/no mutation; creation value and selector 21 preserved |
| -8 | HWNDPARENT | Existing unsupported setter remains zero/no mutation; stored parent/owner and selector 19 preserved |
| nonnegative | Existing extra allocation | Explicit cbWndExtra=28 registration, every valid LONG offset 0..24, overlapping writes and independent byte model |
| 37..40, large positive | Outside existing stride | Zero/no mutation; no new allocation or resize semantics |
| other negative | Unknown | Existing zero/no-mutation policy preserved |

The named scalar contracts do not establish a blanket foreign-setter rejection.
USERDATA is application-defined, which alone does not establish an operating
system permission check. Foreign STYLE, EXSTYLE, ID, module, parent, USERDATA
and extra setter controls preserve existing policy without claiming historical
Windows permission or LastError parity. Getter access does not imply setter
permission. The existing real-Windows extra-byte reference request Telegram4352
remains pending and was not duplicated; no foreign extra transport was added.

The HWNDPARENT contract concerns a top-level owner; changing a child's parent
requires SetParent. This task does not add either missing setter. Existing
native control and trackbar procedure policies, dialog-extra routing, Win16
adapters, subclass forwarding and A/W text conversion remain in place.

## Demonstrated ownership failure

The original foreign WNDPROC setter reaches `wnd_table_set`, which allocates a
caller-local row for an HWND owned by another guest process. It returns zero,
but zero is also the successful previous-value result. A repeated setter and
the row/state observations reveal the mutation. The new row supplies caller
defaults to subsequent named getters, hiding the true owner's metadata, and
later scalar and extra setters can modify that alias. The owner's independent
memory and original procedure remain unchanged. This is a shared-desktop
ownership/publication defect, demonstrated through public PE imports.

The repair checks the known owner PID before the procedure path can allocate
a local row. It applies only to the documented foreign-procedure operation;
other fields keep their own policies. Live local rows, including windows
created by thread 1 and changed by initialized thread 2, stay admitted.
Known-retired admission remains before the setter branches. Absent and
renderer-only compatibility paths retain their existing handling.

A surface-free control exposed a necessary second part: the existing shared
host PID selector read only renderer surfaces. The setter check alone still
created aliases for live foreign USER windows after their surface was removed.
Selector 3 now first asks a live USER owner's process metadata, then retains
the existing renderer fallback. Socket desktop publication already carries
the PID without requiring a surface. No new import or selector is introduced.
The focused surface-free public run with the first setter-only repair reports
30 failures; a control restoring the renderer-only PID route independently
tests this dependency in the completed batch.

## Validation and limits

The fixture uses separately allocated 512MiB process memories, distinct real
process metadata, a socket desktop and a shared renderer, A/W classes and
setters, hidden/visible windows, both caller directions, numeric HWND reuse,
independent siblings, and an initialized second module thread sharing only
its own process memory. Public calls check complete stack frames, stdcall
cleanup, continuations, nonvolatile registers, callback depth and allocated
code/memory canaries. Every PE load calls `checkLoadPeEntry`.

In the final fixture, baseline aliases are never deliberately published. A process whose public
setter produced an alias is retired as a whole process instead of issuing
window teardown through that invalid authority. Canary checks still run.
Candidate scopes perform ordinary public window/class teardown. Finite native
supervision, actual weighted emulator locks and the owner's disk/RAM floors
apply to all runtime scopes. Admission failures cannot count as negative proof:
the run wrapper requires the public assertion summary and a terminal receipt.

Early fixture incidents are retained in `incidents.json`: an oversized
reservation entered existing dialog policy, post-removal probes confused
absence with a retained retired row, alias publication recursed during baseline
teardown, and a shared renderer context had an inconsistent default PID. These
closed scopes are excluded from final RED/GREEN totals. The corrected fixture
preserves each underlying emulator policy and checks actual process identity.

The completed candidate passes 36,480 checks; the exact original reports
36,240 passes and 240 failures. Disabling precisely the new procedure guard
recreates those 240 failures. Restoring the renderer-only PID route produces
60 failures. Six setter-disabled controls (WNDPROC, STYLE, EXSTYLE, ID, USERDATA
and extra storage) and six named publication-disabled controls each fail actual
public field assertions, without skipping admission or exiting before the
summary. The six compiled setter controls each differ only in the same handler
body and preserve the complete module ABI.

All ten focused regressions pass: PID retirement, setter/getter retirement,
foreign named getters, SetClassLong batch (5,304 checks), GetClassLong batch
(6,217 checks), existing extra storage, native superclass, and both ANSI/Unicode
text-conversion regressions. The existing native Win16 USER136 setter bridge
runs 15 cases and USER135 getter bridge runs 11 cases. The Node24 locked full
build and public PE-load caller gate pass.

Detailed field-disabled controls, focused regressions, compiler
input identity, normal pull/push, bounded CI observations and process closure
are recorded in result.json. No performance or Windows parity claim is made.
No external box was created; box ID/state/expiry/stop receipt are null.
