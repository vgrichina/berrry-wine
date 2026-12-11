# EnumThreadWindows creator filtering (2026-12-11)

`EnumThreadWindows` ignored `dwThreadId` and enumerated the process's top-level
registry records. The registry already publishes the creating thread separately
from popup ownership and preserves it when WNDPROC changes. The handler now
selects nonchild records whose known creator equals the requested thread.
Visibility and popup ownership do not exclude a window. Unknown creator zero
supplies no membership evidence; thread ID zero is not treated as the caller.
Existing process/descendant selection and host mirror lookup remain unchanged.

The shared CACA002B walker previously returned TRUE even when EnumWindows or
EnumThreadWindows callbacks returned FALSE, and silently skipped nested calls.
Each invocation now spills the nine outer walk fields in 36 bytes on its guest
stack. Completion restores those fields and the exact caller continuation.
Thread enumeration returns FALSE for no match or callback FALSE. EnumWindows
returns FALSE on callback FALSE. EnumChildWindows retains its existing unused
return value. The preexisting NULL-callback guard is preserved, without claiming
that its result is a Windows contract.

Primary references reviewed:

- [EnumThreadWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumthreadwindows): requested thread's nonchildren, opaque LPARAM, callback stop, empty/FALSE result.
- [EnumWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumwindows): top-level selection, callback FALSE gives FALSE.
- [EnumChildWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumchildwindows): descendants, NULL-parent equivalence, callback stop; return value unused.
- [Window Features](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features): popup/overlapped windows are top-level, distinct from child windows and window visibility.

These are Microsoft's current API documents, not a new Windows 98 VM reference
run. They provide no basis for treating valid nested callbacks as an unsupported
operation. The existing untracked closure probes' nested-rejection and unconditional
EnumWindows-success expectations are emulator limitations, not Windows oracles.
They are left untouched; the new tracked runtime test supplies independent public
API coverage. No numeric last-error policy or NULL-callback Windows result is
inferred. The existing slot scan is retained; this change does not add a generic
snapshot enumeration algorithm or claim complete creation/Z-order semantics.

`test/test-enumthreadwindows-creator.js` loads the whole canonical module and a
generated PE, resolves USER32/KERNEL32 thunks through GetProcAddress, and creates
actual guest windows in two independently initialized guest thread instances
sharing memory and the real renderer registry. Guest x86 WNDENUMPROC code records
HWND/LPARAM, makes nested public API calls, and executes RET 8. It does not simulate
callback returns in JavaScript or force window creator metadata. Every public
call checks continuation, ESP/stack guard, nonvolatile registers, caller identity,
and balanced synchronous callback depth. This is a deterministic guest-thread
fixture, not an OS Worker scheduler stress test.

The same 46 cases give **7 PASS / 39 FAIL before**, **46 PASS / 0 FAIL after**.
The paired compiler inputs differ only in `01-header.wat` and
`09a5b-handlers-window-late.wat`. Passing baseline controls independently establish
both caller identities, valid hidden/owned/native/child windows, process-wide
EnumWindows membership and recursive EnumChildWindows membership/stop behavior.
Checks include both caller/requested-thread combinations, opaque payloads,
noncanonical nonzero callback BOOL, first/middle/last callback stop, absent thread
IDs, WNDPROC replacement preserving creator, nine nested enumerator combinations,
nested FALSE/empty walks, successive walks, self-destruction, and future-window
retirement with actual slot reuse by the other creator. That replacement remains
absent from the first thread walk and appears in subsequent process/second-thread
walks. Replacement creation is triggered at a guest GetTickCount after guest
DestroyWindow returns, ensuring registry retirement has completed.

Evidence: `scratch/runs/enumthreadwindows-creator-20261211T3100/`. Early fixture
attempts are retained: the first observer was installed after import capture;
the next accidentally queried on the active caller instance; the next created a
replacement before registry retirement. Each process ended; fresh runs corrected
only the fixture. The first candidate build stopped at the callback inventory
gate; a scoped, hash-anchored lifetime review now covers the three changed enum
boundaries. It leaves general invocation ownership pending. No registry/query,
menu, GUI or timer implementation was changed.

Validation also passed the Node 24 full build under `/tmp/wine-build.lock` and
nine focused tests: creator/query (including its closure controls), foreign and
invalid destruction, sibling destruction during window positioning, thread
thunk synchronization, ShowWindow destruction reentry, parent/child paint order,
message descendant filtering, and the callback inventory mutation checks.
