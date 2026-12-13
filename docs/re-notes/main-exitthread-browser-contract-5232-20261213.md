# Explicit browser main ExitThread — 5232, 2026-12-13

This bounded Windows 98 emulator lifecycle repair uses independently authored
PEs only. Evidence is in
`scratch/runs/main-exitthread-browser-contract-fix-20261213T5232/`.
No original game, private binary, Wine, real Windows run, native CI parity,
performance benchmark or deployment was used. This does not diagnose SimGolf
5200's zero-EIP/zero-yield terminal, establish a SimGolf fix, reinterpret EAX
260, or answer Tresp4092's pending Windows98 raw-entry-RET question. The failed
5212 original custody scope remains FAILED/UNKNOWN; no original retry occurred.

## Contract and cause

Microsoft's [ExitThread contract](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-exitthread)
ends only the caller, records its DWORD and signals its thread object after
termination. Its last thread also ends the process. The
[thread termination contract](https://learn.microsoft.com/en-us/windows/win32/procthread/terminating-a-thread)
includes thread-owned resource cleanup and preserves the object until its last
handle closes. The [process termination contract](https://learn.microsoft.com/en-us/windows/win32/procthread/terminating-a-process)
signals the process object and preserves externally held objects.
[GetExitCodeThread](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodethread)
and [GetExitCodeProcess](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodeprocess)
separate successful status retrieval from the reported DWORD. They discourage
259 as an application exit code because it resembles STILL_ACTIVE, rather than
reserving it as an impossible completed code. Wait/signaled state must decide
completion.

These are current Microsoft public contracts, not a measured Windows98 oracle.
The task's required last-thread DWORD is implemented and independently asserted;
the cited pages establish last-thread process termination but do not explicitly
specify that DWORD selection. No undocumented ordering between concurrently
finishing Workers is asserted. Fixtures force an identifiable final thread with
public joins. Windows98 reference confirmation remains unclaimed.

Before edits, a compact authored main Sleep/ExitThread(37) through production
`launchApp`/browser Worker returned EIP0/yield2; `_runThreaded` reported an
unsupported-yield fatal with unknown process code. `ThreadManager.exitThread`
recorded intent only for secondary handles, and the main loop had no explicit
ExitThread completion path. This is independent of its existing zero-yield
terminal. Also, CreateProcess published an E5 primary-thread handle without a
resolvable thread record; process E4 status did not implement that handle.

## Repair and ownership

The public import now records intent and DWORD on its actual calling record,
including main TID1. Only a main EIP0/yield2 reply with that explicit intent can
complete main. The existing Worker already runs DLL_THREAD_DETACH and publishes
its final callbacks/render packets before replying. Ordinary thread cleanup is
reused after that boundary. Other unsupported yields still fail.

Main is never sliced again. Its Worker remains available as a process metadata
and service endpoint while live, suspended or pending siblings continue. Once
none remains, the last completed thread DWORD becomes the process code and
ordinary Stop retires all owners. Existing callback ABI/publication/ownership,
secondary termination/recognized ThreadProc return, Stop budgets, cleanup ACKs,
zero-yield and raw entry-return behavior are preserved. No Worker wire ABI was
changed and no global yield/error/signal suppression was introduced.

The child's primary record is installed before asynchronous startup and bound
to the child's actual main registry at initialization. The parent's E5 handle
aliases this durable record independently of E4. After process retirement it
retains no Worker link, broker or process Memory. Stop/failed startup mark an
otherwise live primary record exited; an already completed primary retains its
own code when later process shutdown has a different code.

## Independent controls and evidence

`test/helpers/main-exitthread-pe.cjs` builds compact PEs with public API calls
and literal comparisons. `test/test-main-exitthread-browser-contract.cjs` serves
only those authored inputs through the actual production browser launch and
Worker path. Production `ProcessBoot.stageAndLoadPeOwned` validates `load_pe`
with `checkLoadPeEntry`; the fixture adds no unchecked loader call. API/frame
tracing stays off. Named-event create/close literals communicate guest results
without modal dialogs or guest-storage reads. Actual GetCurrentThreadId values
and Worker initialization confirm TIDs1..16.

The 16 root cases cover main ExitThread0/37/259, one and fifteen live siblings,
last sibling ExitThread259, a surviving sibling creating/joining actual TID3
after main exit, last recognized ThreadProc return41, secondary
ExitThread37 and recognized return41 while main remains live, root ExitProcess0
and23, self-TerminateProcess29, ExitProcess23 with a sibling, ordinary Stop
while main is exited and a sibling remains, and cancellation at the pending
main yield2 delivery. Four ordinary-child cases cover main0/37/259 and a child
with a sibling. The parent's public before/after waits and exit-code queries
assert primary/process separation, post-process-close primary handle validity,
and no root terminal for ordinary child completion. Guest public joins force
the final owner, mixing sibling returns and ExitThread without a global reply
order. Main aliases report STILL_ACTIVE before completion and the exact code
after; remaining siblings see main37 while process still reports259.

Both matrices pass with the bounded scalar slice observer enabled and disabled.
Comparisons use public literal multisets, process state and terminal rows;
inter-Worker literal order is deliberately unconstrained. Each scope performs
ordinary Stop and joins memory release plus link retirement, checks all created
Workers terminated, and locally replays a captured retired reply to verify no
late terminal publication. Existing RPC reuse/retirement tests cover stale
request and endpoint identities. No failed/closed runtime was contacted again.

An exact production reversion serves committed `f0e32143eadb3734056e648a4727d12c847d27fc`
`host.js` and `lib/thread-manager.js` bytes from Git, without changing the shared
tree. The expanded fixture then reproduces the unsupported-yield2 fatal. The
initial pre-edit RED and this reversion RED are both retained. Fixed root and
child matrices pass. Early authored harness failures (missing default mode,
releaseNow/microtask ACK timing, a modal marker, then a pseudo-process-handle
query) are closed and retained, not counted as production successes. A later repeat also closed on a Puppeteer long-lived poller wait failure
during 15-Worker initialization, with no guest fatal; its cleanup ACKs passed.
The harness now uses synchronous CDP condition queries within the original
45-second bound; subsequent fresh matrices pass. The final
fixture uses nonblocking named-event markers and a duplicated real process
handle; it does not repair unrelated pseudo-handle query behavior.

Node24 `flock /tmp/wine-build.lock bash tools/build.sh` passes. Focused checks
pass: new registry DWORD/wait/cleanup controls, yield reasons, main exit register
reporting, host Stop terminal and fanout, force retirement, slice retirement,
RPC slot reuse, thread exit callback cleanup, bootstrap retirement, retired
stack lease, actual PE retirement heap, terminal-transfer provenance, shared
thread counter and `tools/check-load-pe-callers.js`. Registry inert records are
not claimed as guest execution. The provenance and retirement suites execute
only independently authored code.

All browser/Worker scopes use finite `tools/native-supervise.cjs` custody,
nonblocking emulator locks (two for parent/child memory), RAM admission and a
/home free-space reserve. Native receipts and browser closure acknowledgements
are retained. No Boat box exists: ID/state/expiry/stop receipt are null.

The shared physical module includes unpublished frozen resource WIP; source
hashes identify the tested closure, not a clean published-build identity.
Frozen 5216/4696/2928/5148 work and foreign files were neither continued nor
reverted. Recovery uses the tracked PE builder, the named Git reversion and
module/source hashes; evidence includes unique inputs/module, own patches,
receipts and a final hash seal. `result.json` is written last.
