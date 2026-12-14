# Successful native thread-alias CLOSE_SOURCE (5836)

The existing production implementation passes this contract. This change adds
an independently authored public PE fixture and native regression test only;
no production routing, reference counts or flags were changed. Evidence is in
`scratch/runs/native-close-source-20261214T5836/` (ignored).

## Contract and reference

This is guest Windows 98 emulator compatibility work, using authored executable
bytes and emulated handles. It does not collect host input or target a host
system. The ordinary valid-source, same-process operation follows Microsoft's
[DuplicateHandle reference](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-duplicatehandle):
the new handle refers to the same object, `bInheritHandle` selects inheritability,
and `DUPLICATE_SAME_ACCESS | DUPLICATE_CLOSE_SOURCE` (3) closes the source while
returning a duplicate. The
[SetHandleInformation reference](https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-sethandleinformation)
defines inherit as bit 1 and protect-from-close as bit 2. Consulted 2026-12-14;
these current references are not a real Windows 98 parity measurement.

Actual native public TID 2 obtains A from `GetCurrentThread`, duplicates A to
independent C, and explicitly clears A's inherit/protect flags. It performs the
successful A-to-B transfer with inherit TRUE and options 3. Stack position, stack
sentinel and both output-neighbor DWORDs are checked. B differs numerically from
A, C and the original `CreateThread` handle. A is invalid to
`GetHandleInformation`, `GetExitCodeThread` and `CloseHandle`; failed output
queries leave their sentinels unchanged. No last-error precedence is asserted.

B has flags 1, C and the original have flags 0. Both B and C query 259 before
the target is released, then 12 after its `ExitThread(12)`. Closing B leaves C
and the original queryable; closing C leaves the original queryable. The main
thread remains public TID 1 with its normal pseudo handle and exits 37.
Guest queries precede owned final cleanup; the test does not force physical
retirement or rewrite private handles/counts.

## Validation

`test/test-native-close-source-5836.cjs` runs one positive in each native serial
and parallel mode, then seven parallel public negative controls. Each control
must emit its specific first assertion and guest FAIL/254, while retaining normal
owned cleanup: accepting transferred A, wrong inherit, wrong completion,
B/C identity equality, closing B before querying it, wrong stdcall sentinel,
and wrong output-neighbor sentinel. The early-close control actually closes B
through `CloseHandle`; the other controls invert an individual public contract
expectation. They do not alter production behavior. All eight distinct images
also pass checked `load_pe` entry validation. Unknown controls are rejected.

Native stages use an available nonblocking pair of the three emulator locks,
resource floors, finite `native-supervise.cjs` deadlines, actual parent close with
both output EOFs, PID/start identities and actual Worker exit/terminate joins.
Admission 75 is distinguished from a runtime result. Source hashes are checked
before/after each stage, including observed source bytes before evaluation.
The module is recorded by SHA-256 and retained compressed in the run.

Focused regressions cover 5812 real-alias positives in both modes and its
forwarding/typed-close test, 5792/5760 positives in both modes, handle-information
checked loading/local/native flags, duplicate file/mapping and Win98 mapping
contracts, broad ThreadManager and named-alias fixtures, CLI retirement/order,
caller cleanup and ESP, snapshot codec/format/refusal/preflight/settlement.
The locked full build runs with Node 24 on PATH. No CI or performance result
is claimed. Final logs and exact source/module identities are in the evidence.

## Limits and earlier failure

The initial serial guest passed/37, but a passive harness assertion failed:
its observer resolved A after the successful transfer, when A was already
invalid. The observer now records the target identity before the call. That
closed scope and its failure are retained. The final validation also requires
each negative control's exact first assertion; these metadata checks preserve
the generated PE bytes. There was no production RED, fix or causal source
reversion to perform.

The auxiliary caller-retirement regression deliberately reverts its own cleanup
in one child. Its passive inventory therefore includes one expected client with
missing exit/join evidence; four actors have actual natural exit joins rather
than terminate calls. Its functional checks passed. Its temporary internal
subcase logs were removed by that existing fixture; this run retains the outer
logs, passive inventories and native receipts. This is separate from the new
native contract stages, whose Worker exits and terminate joins are all observed.
Native process discovery is sampled, not a complete fork census. No physical
in-process retirement ordering, clean-module provenance, Windows parity,
browser/GPU/audio, failure-CLOSE_SOURCE or protected-source semantics are claimed.
No remote box was created (box ID/state/expiry/stop receipt/watchdog: null).
