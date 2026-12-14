# CLI owned infrastructure retirement, 5544 (2026-12-14)

Ordinary CLI cleanup now awaits the existing `GuestThreadHost.stop()` barrier,
the manager's named-event client termination, native child closure, and the
process's owned named-event infrastructure before final memory-child completion,
performance completion and EOF. This is authored Windows 98 guest compatibility
work inside the emulator. No original game, browser, real-system input capture,
Windows reference run, remote box or performance qualification was used.

The independent public CreateEvent/SetEvent/WaitForSingleObject/CloseHandle and
CreateThread fixture reproduced the gap before production edits. Its last-thread
completion returned guest code 37 and native code 0. Constructor labels showed
the guest Worker and both process-desktop Workers already had actual exit and
terminate-promise joins; the named-event authority and shared-heap client did
not. The manager's event client happened to join while desktop cleanup yielded.
That incidental join did not make its discarded shutdown promise correct.
This finding does not establish a cause for any historical browser exit 143 or
an independently reported authority lifetime.

`NamedEventClient.shutdown()` still performs the synchronous shutdown RPC and
lease/wait release before returning. It now retains and returns actual Worker
termination. Failed constructors and poisoned clients retain their terminations
in the module's retirement set, so a process barrier can join resources for which
the caller never received an object. Synchronous shutdown errors still throw.

The CLI-only process barrier fences new namespace admission, shuts down its
remaining clients (including the shared-heap transport), joins retained
terminations, and drains its privately owned server before terminating and
joining that Worker. Drain keeps the Worker referenced until settlement and
allows existing clients in other active processes to finish. An inherited
server is never terminated by its client process. Successful retirement clears
only the matching owned endpoint and permits a fresh namespace; failed
retirement retains the admission fence. Existing explicit authority `close()`
transport-loss behavior remains available to its consumers.

Failure cleanup awaits guest Stop before manager/client shutdown and runs the
namespace barrier after native child and desktop cleanup. It preserves the
original error and attempts remaining cleanup. Process-desktop retirement,
guest completion DWORDs, synchronous lease handoff, owner/incarnation/generation
and late-publication fences, snapshot broker ownership/refusals and the native
supervisor are unchanged. The retirement-set coverage entry follows the existing
CLI transport ownership classification; promises and Workers are not guest
snapshot data. No allocator or arena was rewritten.

Evidence is in ignored
`scratch/runs/cli-named-authority-retirement-20261214T5544/`; its final
`result.json` records hashes, process closure, joins, validation and publication.
`pins/` retains module/compiler identities and Git/diff recovery inputs.

Validation covers serial and parallel actual Workers and cooperative execution:
ExitProcess, last ExitThread and main ExitThread with a live sibling, each with
no named event, a closed lease or a live lease. Guest process codes remain 37,
37 and 259 respectively; 259 is completed, not an active-state inference.
The canonical build also passes the nine serial cases and the native memory
completion transport. Constructor-labelled receipts record actual exit codes,
termination-promise joins, Stop settlement, native waits and parent stdout/stderr
EOF. Separate cases cover explicit Stop, real SIGTERM cancellation, an injected
Stop failure, inherited private-tree event clients, primary-thread exit with a
live sibling, synchronous wait/lease teardown, a real external peer during root
retirement, poisoned initialization, stale managers and namespace reinitialization.

Exact Git source reversion and omission of infrastructure cleanup reproduce
the missing labelled joins. Held-boundary controls reject omitted Stop/client
awaits, early final completion and namespace admission during retirement.
Existing authority/API/CLI reservation, transport-loss, Worker Stop, snapshot
settle/freerun/wave and refusal checks are recorded alongside the required locked
Node 24 full build and LoadPE caller check.

Maintained named-event tests contained older fork-declaration and shared-public-
handle assumptions. The focused updates execute both current fork expressions
and preserve separate public leases and closed-handle checks; no WaitMultiple
implementation or frozen fixture was changed. Historical diagnostic failures
remain in the evidence. A broader test initially compiled during the DLL-TLS
owner's incomplete source edit; after source stabilization it passed with the
correct public-lease assertions. The first required build rejected the new
retirement set's missing coverage entry; the corrected locked build passed.

An additional authored snapshot probe saved batch 2 and joined its Workers,
but its fresh restore exited the guest with code 254 before scheduled Stop.
That runtime closed and its failure is retained. It does not qualify snapshot
round-trip correctness or establish that this cleanup change caused the failure.
Focused snapshot settlement/refusal tests pass. No sleeping real-Worker snapshot,
Windows parity, original-game, CI, clean published-module or performance claim
is made. All frozen and foreign work remains owned by its authors.
