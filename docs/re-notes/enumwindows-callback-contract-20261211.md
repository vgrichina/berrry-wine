# EnumWindows callback contract fixture correction (2026-12-11)

The reported `test/test-enumwindows-callback-result.cjs` failure reproduces as
**2 PASS / 128 FAIL**. It is an untracked extraction fixture left behind by the
earlier enumeration implementation. The unchanged canonical module independently
passes the tracked public x86 enumeration suite's original **46 cases**. This
task changes tests only; no enumeration runtime correction is justified by this
reproduction.

The source closure and CACA002B routing were already current. Its assumptions
about the guest stack were stale: `enum_window_walk_begin` saves nine outer walk
fields in 36 bytes after consuming the API frame. A callback sees its thunk,
HWND and LPARAM followed by that spill, rather than a caller return address at
ESP+12. The caller continuation is held in the current walk's saved return
field. The old S-16 canary was inside the legitimate spill; it now sits below
both the spill and callback arguments at S-64. The test checks the spill and
exact callback ESP, retains the thunk/arguments, RET 8 simulation, final ESP/EIP,
non-EAX register, table-byte, bounded-walk and stack-guard checks, and executes
nested continuations instead of expecting nested requests to be rejected.

The first correction gives 129 PASS and exposes one further stale oracle:
the NULL-callback guard literally returns 1 for every mode, whereas the old
fixture expected 0 for thread enumeration. That assertion remains an explicitly
labelled emulator compatibility check. It is not a valid-callback Windows
contract. The final closure retains all 130 cases. Record stride for its two
synthetic hole/reuse writes now comes from `size-of WndRecord`; the current
24-byte production layout itself was not the failure. No runtime source, global
registry, lifecycle, timer, thread semantics, callback result ownership, token
allocator or completion-refusal guard changed.

The public contracts used to review the oracles are Microsoft's references:

- [EnumWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumwindows)
  selects top-level windows, continues on nonzero callbacks and returns zero
  when the callback returns zero. The callback may set last error for its caller.
- [EnumThreadWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumthreadwindows)
  selects the requested thread's nonchildren and returns FALSE on an empty set
  or callback FALSE. Visibility and popup ownership do not make a nonchild into
  a child.
- [EnumChildWindows](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumchildwindows)
  includes descendants, stops on FALSE, and treats NULL parent as EnumWindows.
  Its BOOL is unused. It excludes children destroyed before their turn and
  children created during the call, including when siblings are repositioned.

These are public API documentation, not a real Windows 98 VM trace. No numeric
Win98 error mapping, success-path last-error preservation or NULL-callback
Windows result is inferred. The references do not prescribe the numeric HWND
order used by the small fixture.

`test/test-enumwindows-callback-contract.js` is the mandatory unit-tier entry.
It runs both the corrected closure and the whole-module public x86 suite, then
two independently compiled negative controls. It cannot pass by substituting
the extracted closure for public controls. The audited `.cjs` fixture is now
tracked together with this entry; tests read no retained run directory.

The public suite now has **88 passing cases**. Added controls exercise BOOL
values 1, 2, 0x80000000 and 0xffffffff, opaque LPARAM, first/middle FALSE stops,
callback-provided last error (including zero and full DWORD), nested FALSE with
independent outer error/result, and destroyed future process/child targets with
actual retired-slot reuse in the next walk. Existing controls retain two
independently initialized guest-thread instances sharing memory, local creator
selection, hidden/native/owned popup membership, recursive children, all nine
nested API combinations, self-destruction, destruction/reuse during a requested
thread walk, and empty/successive calls. Every public API call checks its actual
x86 continuation, exact stdcall ESP, caller guard, nonvolatile registers, caller
thread identity and synchronous callback balance.

The FALSE-completion negative control returns success without changing selection
or callback termination. The same public oracles reject **29 cases**, including
EnumWindows FALSE and nested BOOL assertions. A separate completion-only error
clobber leaves BOOL and membership intact; the same error assertions reject
**3 cases**. Both mutations are confined to compiler input strings and never
written to production files. Their expected failures are distinct from the
original stale-fixture failures.

Scope remains bounded: stable order is checked only across unchanged fixtures;
the public child Z-order regression is a separate control. This task does not
qualify general enumeration snapshots, children created/reordered during the
call, all same-thread replacement choices, cross-process desktop enumeration,
system WS_CHILD exceptions, real Worker scheduling or general retained
invocation ownership. Win16 USER.54 has its own far-callback walker and is not
this Win32 CACA002B path; actual nearby NE USER.46/far-callback coverage is run
separately. No guest game, real input capture, Wine reference, browser, benchmark
box or deployment is involved.

Evidence and complete test/build receipts:
`scratch/runs/enumwindows-callback-contract-fix-20261211T3324/`.

Validation: Node 24.18.1 full build under `/tmp/wine-build.lock`, the mandatory
130-closure/88-public/two-negative-control entry, and 14 focused suites pass.
Those suites cover invocation tokens, actual allocator concurrency, PE/NE/thread
lifetimes, qsort/bsearch retained-result and completion refusal, loader retirement,
callback inventory/reviews, thread thunk synchronization, invalid/foreign window
destruction, sibling destruction, public child Z-order and 14 nearby actual NE
USER.46 cases. The canonical module hash is identical before and after the build;
all extracted production function/global/layout/routing hashes are unchanged.

A fifteenth supplementary probe, the existing **untracked**
`test/test-callback-preflight-order.cjs`, fails its source-order assertion before
instantiating any module. Its entire dispatcher input is byte-identical to
reproduction baseline `960a97a6c1314acc10e2e4e7f176cd6018297a6c`, whose source
also fails that assertion. This separate unlanded probe was preserved unchanged;
its runtime authentication checks were not reached and are not claimed as PASS.
The passing tracked qsort/bsearch tests independently retain their actual guest
result/token and stale-completion refusal checks. Initial supervisor require-path
setup failure and a one-off evidence script argument error occurred before their
intended work; neither was an emulator failure.
