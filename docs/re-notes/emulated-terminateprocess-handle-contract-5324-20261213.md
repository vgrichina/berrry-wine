# Emulated TerminateProcess public handles (5324, 2026-12-13)

This is Windows 98 emulator compatibility for independently authored guest
programs. All process identities and references come from public guest APIs
inside this emulator. No OS identity is exposed to guest lookup or termination.

The independent PE baseline calls `TerminateProcess(NULL, 37)` before its next
public import. Both the actual native CLI and browser Worker exit the caller
with 37, without the continuation. The old WAT routed E4/E6 to the process
control import but treated every other value as self. It also sent real self
references to a child-only termination route.

`handle_TerminateProcess` now uses the existing current-process identity check.
Only the contextual pseudo handle or a validated real self reference can call
the existing guest exit import. Real self references first require
PROCESS_TERMINATE. All remaining references use the existing typed process
control operation and BOOL/error stdcall completion. The repair changes only
this WAT function plus its anchored EIP-producer lifetime review. No host,
ThreadManager, native IPC, global handle allocator or OS PID API changes.

The primary [TerminateProcess documentation](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-terminateprocess)
requires PROCESS_TERMINATE, a zero result on failure, no return for self
termination, and a wait when completion of another target matters. The
[process termination description](https://learn.microsoft.com/en-us/windows/win32/procthread/terminating-a-process)
separates the exit DWORD, signaled completion and retained object lifetime.
These are documentation-based contracts; no real Windows 98 VM reference was
available. In particular this work establishes no new historical ACL, generic
access-mask or unsupported-handle policy from a modern Windows assumption.

The authored fixtures exercise NULL, arbitrary values, wrong-type event and
thread handles, closed process and event references, supported restricted
access, pseudo/real/duplicated self termination in separate finite children,
and actual child termination through original E4 and independent E6 aliases.
Public queries and waits check 0, 37, 259 and 0xfedcba98 exactly. Completed 259
is signaled, independently of its numeric value. Repeated termination of a
completed retained target fails with 5 and preserves its first DWORD. Closing
one reference preserves independent opens/duplicates and retained completed
reopening. Browser primary-thread query/wait completion is also checked; native
E5 primary-thread semantics remain outside the supported bridge.

Browser children signal readiness using public SetEvent and the parent waits
on that event. Native ordinary children use the existing CLI named-event
authority for the same public readiness, while redirected children publish a
four-byte readiness token to their stdout pipe. Observers record public
verdicts and lifecycle receipts; they never set state or signal completion.
The browser harness requires actual root and child Workers, joins all guest
Workers and Stop memory release, closes Chrome/server/profile, and retains
served-source hashes. Native scopes use finite native-supervise deadlines,
actual launcher waits, EOF and identity closure receipts.

The supported process-access mask remains the existing TERMINATE, DUP_HANDLE,
SET_INFORMATION, QUERY_INFORMATION and SYNCHRONIZE subset. No native suspended
creation, automatic inheritance, cross-owner transfer, native named-event
namespace expansion or global handle redesign is added. Native Windows parity,
gameplay, and untested cancellation races are unqualified.

Evidence and exact build/source pins:
`scratch/runs/emulated-terminateprocess-handle-contract-20261213T5324/`.
The candidate module includes pinned shared frozen WIP; it is not a clean
published-tree module claim. Git plus retained binary diffs reconstruct all 160
compiler inputs for baseline and candidate. Earlier fixture readiness failure
and the initial required producer-review build failure are retained honestly.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.

Validation: the final seven browser cases pass with observation on/off and
identical public verdict multisets and parent/child PE bytes. Eleven native
cases per tracing mode pass with identical PE bytes and exit multisets,
including public readiness for ordinary and redirected children. All 128
native/browser authored PE variants pass checked LoadPE entry validation.
The exact old function reversion and independent self-rights, child-DWORD,
false-success and self-DWORD mutants fail at their expected public verdicts.
The reversion retains the candidate's surrounding source/build fingerprint;
it is an exact function reversion, not a byte-identical historical module.

Existing 5292 self/live/completed-259 controls, 5232 one-sibling/child-sibling/
cancellation, the 5252 actual TIDs 1..16 matrix, and the 5312 eight native cases
pass. Focused process object/table/reference/query, snapshot tree, send lifetime,
retirement, finite-wait, child handback and actual memory-child transport checks
pass. Node 24 locked full build and the LoadPE caller gate pass. The tested
candidate module is `eed1f1d90bd53e0455680c41b524fcb6f7e6110be88145bc3a5d29be4c939127`;
the retained independent baseline is `b79d540a87f22ce90300b0df8bb5e84dcd79328c3a116a9618f8ac79a288eb60`.
234 served source identities recover exactly from Git. Initial native ordinary
cases using a timed live-object wait remain labeled separately from the final
readiness-qualified runs. Coordination admission exits of 75 are WAIT with no
runtime started, not runtime failures.
