# Sleeping cooperative DLL notifications: snapshot repair (5504)

The existing cooperative DLL thread-attach operation is now serializable and
restorable while a real guest callback is sleeping. This repairs 5496's concrete
threads codec failure; it adds no thread TLS cloning, DLL TLS, LoadLibrary
notification feature, refusal, or scheduler policy.

This is authored guest emulator compatibility work: DLL notification calls,
Sleep, guest registers and stack restoration. No real-system interception,
original game, browser, Wine or Windows reference is involved. It does not
establish that every alternative TLS implementation was impossible.

## Reproduction and change

Before production edits, the retained 5496 probe ran the existing admission
fixture under finite native supervision. The actual callback slept 80 ms at
public TID 2 after its prefix, with entry still pending. Quiescence returned
null. The exact threads part failed with:

```
snapshot codec: function at $.threads<921600>._dllAttachOperation.cancel
```

Evidence: `scratch/runs/cooperative-dll-callback-snapshot-20261214T5504/`.

`beginDllThreadNotification` retains its existing scheduling protocol but now
keeps the notification rows and generation pins, cursor, callback phase, saved
parent EIP/ESP/registers/yield/control/SEH state, native coverage token and FT
boundary, unload reservation/cursor, owner identity/depth, cancellation and last
callback outcome as ordinary graph data. The current guest CPU, including the
callback EIP/ESP/registers/yield, remains in the exact instance globals and
memory. The existing thread record retains the Sleep deadline.

Runtime cancel/advance methods are explicitly nonenumerable wiring. They are
recreated by `restoreDllThreadNotification` after the ordinary snapshot path
has recreated instances and restored memory and globals. Rebinding validates
the phase, parent frame, notification cursor identity, DLL generation pins,
unload reservation, and saved native owner/gate depth. It adopts the saved
gate without acquiring another depth or creating an endpoint or authority.
A preexisting cancelled endpoint rejects rebinding.

The existing `dllMainSteps` generator resumes from its parked frame without
pushing another call frame, clearing the saved yield or replaying DllMain's
prefix. The unload iterator has an explicit reservation and callback cursor,
so restore during a later detach callback does not reserve or invoke earlier
callbacks again. An in-progress notification remains in `_dllAttachOperation`;
no graph skip rule or generic function filtering was added.

The real stdcall sentinel and exact ESP still determine completion. Callback
DWORDs are retained. Completed notification progress survives snapshot without
replay. Dead-thread cancellation abandons the callback frame, keeps its image
quarantined, releases the remaining notification pins and gate, and leaves
existing retirement fencing in force. A restored operation can also cancel
before its generator has first resumed; FT retirement uses the retained
boundary in that case.

## Authored qualification

Run with Node 24, the ordinary module, adequate RAM, and an externally acquired
weighted emulator slot reservation:

```
node test/test-cooperative-dll-callback-snapshot-5504.cjs
```

The tracked fixture never reads retained runs. It authors separate PEs using
the existing image/assembler helpers and checked `load_pe`; guest public
CreateThread returns actual TIDs 2..16 under primary TID 1. Actual guest DLL
callbacks execute Sleep(80), a middle marker, Sleep(40), a suffix, and a high
DWORD stdcall return. Guest thread entry completes with DWORD `0xfedcba98`.

Ten cases cover no threads, a thread with zero notifications, pending attach,
both Sleep boundaries, multiple DLLs, a save between completed notifications,
fifteen children, an actual guest fault, and a sleeping second detach in a
three-DLL unload group. Each case saves exact memory, every mutable instance
global and all registered production host/thread/clock parts, resumes the
original, then restores independently into fresh instances and compares the
observable result. Immediate post-restore globals and encoded host parts are
exact. Prefix/middle/suffix counters, per-thread notification order, parent
register/stack/yield restoration, callback DWORD, entry ordering, exit DWORD,
Sleep deadline, and snapshots after completion are asserted. Fault/cancellation
never runs the thread entry or missing suffix.

Seven invalid-state controls reject omitted operation/frame phases, stale
owner, changed gate depth, cursor, context and DLL generation. Original and
restored cancellation, snapshots after cancellation, borrowed caller fencing,
endpoint retirement and absence of late suffix publication are checked.
The exact loader reversion and seven semantic mutations (phase omission,
prefix replay, suffix loss, parent-register loss, early completion, stale-owner
checks removed, and lost unload cursor) all fail the fixture. The first weak
owner mutant survived because an independent gate-owner check still rejected
the corrupted owner; it is not counted as a killed mutant. A revised control
removing both restore-owner checks is killed.

The required locked full Node 24 build and checked-load caller gate passed.
Eighteen focused tests passed: the authored fixture; snapshot codec/refusal/
settle; notification cancellation; cooperative gate/async lookup; DllMain
completion; the existing sleeping admission fixture; real shared-Worker
callback serialization and critical-section/unload paths; scoped native DLL
callbacks; real PE DLL lifecycle; send-frame/loader ownership; primary-thread
registry and checked primary LoadPE. All sixteen native-primary cases passed.
Shared-Worker behavior is regressed separately; this task does not claim a
sleeping Worker notification snapshot feature from the cooperative repair.

## Evidence and limits

The module tested is SHA-256
`a64ae42627dd6c9ccbc0771cc644c861bb97c04419838f63e10b8f8c426b6041`;
the full build produced the same bytes. Retained compiler facts name all 160
inputs. Module-source provenance distinguishes those compiled inputs from
later disjoint 5508 WAT edits; the recorded diff and Git identities recover the
tested inputs. Own JS, fixture, snapshot twin, review and imported mirror hashes
are pinned separately. A Sleep80 memory/globals/host-parts packet is retained.

Initial fixture failures (wrong `saveMemory` return shape, missing VFS boot
baseline, and checking retirement before its real Sleep deadline) and a slot
probe launching no runtime are retained and disqualified. A reused receipt
path launched no runtime and is also disqualified. Source mutants are generated
from Git plus the recorded changes; generated source copies are removed after
recording their hashes and recovery recipe. Finite supervisors and actual
stdout/stderr EOF and exit waits are retained. PID discovery is sampled;
Worker joins are asserted by the existing Worker fixtures, not independently
instrumented per Worker by this task.

The checkout contains foreign WIP and the known host-imports/review-chain
publication boundary. No clean published module, historical Win98 parity,
CI, performance, original-game, browser, complete TLS, or broader invocation
ownership claim is made. Frozen/parked work and foreign ownership remain
untouched. No remote box was created: box ID/state/expiry/create/delete/stop
receipt are all null. Final local commit/publication and artifact verification
status are in the sealed result.
