# BringWindowToTop target admission (2026-12-11)

This is guest USER compatibility in the Windows 98 WebAssembly emulator. It
does not capture real input or target external systems.

Microsoft's [BringWindowToTop contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-bringwindowtotop)
specifies a window handle, nonzero success and zero failure, raising among
siblings and activating the associated top-level window for a child. Its
[window features description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features)
describes the separate top-level, owned and child ordering domains. These
documents do not establish a numeric LastError value for this change, and no
numeric error assignment is added. No Wine or Windows reference run was used.

The original full production module, invoked through loader-resolved public
x86 thunks, failed 14 admission assertions. NULL changed the native rank
table with an empty or partially populated registry. Unknown and destroyed
handles returned zero but still reached host z-order and activation imports.
During actual DestroyWindow retirement, a lingering renderer publication
allowed BringWindowToTop to return one, raise the retired window and change
activation. This last case observes the real renderer deletion boundary; it
does not manufacture a retirement flag.

The handler now applies the existing `window_handle_valid` and
`wnd_lookup_retired` predicates before calculating ancestors, assigning rank,
publishing host order or activating. Failure writes EAX=0 and performs the
normal one-argument stdcall cleanup. The permanent desktop and legitimate
host-only publications retain their existing downstream policy. Live rows
with a zero procedure remain admissible. All later live-window behavior is
unchanged.

Evidence: `scratch/runs/bringwindowtotop-invalid-target-fix-20261211T3272/`.
The corrected public regression has 41 passing Win32 checks, including
NULL with empty/partial/full registries, unknown/destroyed/retired targets,
actual slot and numeric-handle reuse, top-level/child/popup/hidden/minimized
controls, renderer and native child rank, callback destruction/replacement,
and a genuinely initialized second guest-thread instance sharing memory.
Each call verifies the guest continuation, ESP, nonvolatile registers and
callback depth. Complete window, rank and lifetime regions are compared
around rejected calls. The original module and guard-disabled candidate each
fail the same 14 assertions; all live controls pass.

The actual NE loader/import bridge USER.45 is present and tested with far
Pascal calls: 13 checks pass, and disabling the shared guard fails five.
The historical bridge describes a void API; AX checks here observe its
existing forwarded shared-handler result, rather than asserting a new Win16
BOOL contract. A destroyed HWND16 mapping widens to zero, so that case proves
the existing bridge reaches NULL rejection, not a lingering 32-bit identity.

Initial fixture failures are retained: a synthetic current-thread switch did
not initialize a real worker and trapped during cleanup; the earlier harness
caught that trap and continued assertions within the failed process. It was
replaced with `init_thread` on a separate shared-memory instance. A first
runner also attempted to reuse an existing receipt directory and stopped
before launching that next check. Neither failure is counted as a pass.

Run the new checks with Node 24:

```sh
node test/test-bringwindowtotop-invalid-target.js
node test/test-bringwindowtotop-invalid-target.js --win16
```

The focused validation results, locked build output, exact compiler input
hashes, retained original/candidate/disabled modules and source patches are
recorded in the run. Twelve focused tests pass: existing BringWindowToTop
guest paint pixels, active-window transitions, public child and sibling
order, sibling destruction callbacks, hidden owner groups, GetParent owner
semantics, invalid and foreign-thread destruction, Win16 window positioning
and destruction notifications, and main-window recreation. Both Node 24
locked builds pass. The final shared shipped module also passes all 41+13
new checks. Its separately owned placement-handler changes are retained in
the evidence diff and compiler hashes, outside this commit's scope.
All 157 original, candidate and final shipped source inputs recover exactly
from the recorded Git base plus their respective diffs. The recovery helper
initially exceeded execFileSync's default output buffer on a large source
file; increasing its bounded buffer corrected this evidence-only error.
There are no browser or game routes, captures, benchmark
boxes, or deployments in this task.
