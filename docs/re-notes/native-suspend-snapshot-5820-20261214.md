# Native secondary self-suspend snapshot, 5820

This is Windows 98 emulator guest thread state and call continuation coverage.
The independent MiniPe program uses public Win32 imports. No original game,
host input, Wine reference, security target or production source change is involved.

The actual native secondary is public TID2. It pushes its own `0x5820cafe`
stack sentinel and calls `SuspendThread(GetCurrentThread())`. A passive scheduler
observer signals an owned readiness event only after the actual native record
is held at count one, lastYield 11, with no instance or in-flight work. The
parent duplicates the returned real handle once, then publicly suspends through
that alias: previous count one becomes two. Main makes bounded deterministic
Sleep/progress turns while the target remains held.

The bounded save at batch 16 captures count two, phase/once zero, the live
typed alias pointing to the same thread object, one genuine WRKR and its
complete mutable globals/JS. Read-only preflight accepts this hermetic state.
The original SuspendThread stdcall has already unwound: its original return
address remains in the consumed stack frame, while the actual saved native
PC is the first guest instruction after the call and ESP points at the live
sentinel. The guest instruction has not run. The ordinary scheduler has cleared
the native CPU's private yield to zero; its thread record still says lastYield
11 and the positive suspend count prevents a slice. Both values are retained
truthfully; no observer edits PC, yield, count or guest continuation.

The original parent resumes through the alias, observes previous two, and
leaves count one. A later scheduler turn sees the same PC/slice count and
phase zero after main progress. Resume through the real handle observes
previous one and releases count zero. The same original SuspendThread produces
previous zero; the guest checks balanced ESP, the distinct live sentinel,
public TID2 and phase exactly once, then calls ExitThread(12). The parent
queries DWORD 12 through the alias, closes it, queries 12 through the retained
real handle, and closes all remaining handles. Main exits 37.

Serial and parallel each have a successful original/fresh pair. Every observed
original physical Worker actually exits and its terminate promise joins;
outer wait/close and both pipe EOFs complete, with known PID/start identities
absent or reused, before the independent fresh process starts. Restore runs
the same PE/module/continuation, without replaying the prefix. Public suffix,
the complete 64-byte DWORD dump, full restored logical thread state and alias
object identity, all main/native mutable globals and native JS agree. Final
logical thread state and main globals agree as well.

Raw memory differences are retained without masking, separately from physical
registration metadata. In both modes the sole differing word at adoption and
the final checkpoint is THREAD_RPC slot-one MAIL, two higher in the fresh
process because of its additional read-only adoption/SNAP observations. No
raw-memory equality or cross-process numeric Worker/endpoint equality is claimed.

Each mode has six separately checksummed snapshot controls. Omitted and
decremented count metadata retain the original independent part digest and
fail supported restored-part validation before guest code. A duplicate alias
value fails public handle lifetime checks. A saved CPU-row identity changed to
a different logical CPU fails supported native adoption validation. Corrupting
the live stack sentinel fails the resumed guest continuation; premature
after-call phase fails public guest checks. These are container-data mutations,
never runtime count/PC/yield edits or optional callExport credentials.

Evidence is `scratch/runs/native-suspend-snapshot-20261214T5820/`; the successful
complete pairs and twelve controls are under `final/`. Earlier closed scopes
remain: a test observer dereferenced an already-retired Worker's null physical
worker; an ineffective control changed an already-consumed return word and
correctly failed the harness expectation; a read-only CPU assertion initially
expected yield 11 instead of the scheduler's already-cleared zero. None was an
emulator RED. A scratch rollback probe initially modified the registration
specification rather than the registry's stored part; its corrected isolated
probe exercises actual late-part memory/global/host rollback.

The focused checks include 5760/5792 positives in both modes, 5736 pending-APC
native original/fresh snapshots in both modes (no shared heap), native-primary
state/checked loads, snapshot codec/format/refusal/preflight/settle, caller
checks, native-primary live original/fresh snapshot, actual CLI retirement,
and the real tiny-session late-part rollback probe. Node 24.18.1 PATH with
`flock /tmp/wine-build.lock bash tools/build.sh` passes. Two auxiliary existing unit tests returned PASS/0
but their abrupt process exit left named-event Worker exit/terminate-join
observations incomplete: free-run hold and cooperative DLL snapshot. Their
functional results and physical-observation gaps are retained separately;
they do not qualify physical retirement. No failed endpoint was reused.

Native process discovery is sampled, not an exhaustive fork census. This is
local coverage, not CI, performance, a clean-module provenance claim or Windows
parity. No remote box was created: box ID/state/expiry/stop receipt are null.
