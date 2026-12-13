# Dungeon Keeper: mouse semaphore lifecycle audit; timeout cause unknown (4692)

Run: `scratch/runs/dungeon-keeper-mouse-wait-lifecycle-cause-20261213T4692/`.
Guest disassembly and read-only memory/input observation are for Windows 98 emulator
compatibility, with no host input capture or external security target.

**The synchronization object is an unnamed semaphore, initially 1 with maximum
1. Its frame path deliberately retains an acquired token across a display
callback. This identifies a relevant contention interval, not the cause of the
previous mouse timeout.** There was no fresh original launch, move, click or core
change in this task. The new observer did not complete original admission.

The sealed 4676 result remains unchanged: one trusted move on actual TID 2 reached
wrapper `4d1f50`, virtual+8 method `4d6920`, real method return `4d1f6f` and wrapper
return `4d6cdc`. `WaitForSingleObject(917507,5)` returned raw 258 at `4d7631`,
normalized to zero at `4d0258`; the reference became `(321,125)` while the hand
stayed `(320,240)`. Credits had replaced the reviewed menu before clicking:
zero LEFT, zero frontend calls, New Game cause UNKNOWN. That handle value alone
is not proof of the same object in another launch.

## Literal creation, guards and display lifetime

The installed `KEEPER95.EXE` SHA-256 is
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
`static-sync.json` checks ten literal byte spans and the actual PE import table,
including creation, both wait modes, release and destruction. The aligned
mouse-region listing, separate frame listings and direct-call cross references
are retained. Exploratory listings starting inside an instruction are not used
as aligned proof.

| Path | Byte-audited behavior |
| --- | --- |
| `4cf8f3` / `4cf8f9` | Constructs the object at global field `7614e8` through `4d7580`. |
| `4d7580` / IAT `770510` | Actual `KERNEL32!CreateSemaphoreA(NULL,1,1,NULL)`; raw continuation `4d7591` stores the returned handle through the object pointer. |
| `4d75b0` | Scoped guard fields: handle +0, acquired-token flag +4, suppress-release flag +8. The constructor can accept acquired=1 without executing a wait. |
| `4d7600` | Mode zero calls `WaitForSingleObject(handle,5)`; raw continuation `4d7631`. Nonzero uses bytes `6a ff`, which sign-extend to `0xffffffff` (INFINITE), with continuation `4d7615`. Both normalize only raw zero to acquired=1. |
| `4d75d0` / `4d7650` | Release only when acquired is nonzero and suppress-release is zero. Actual `ReleaseSemaphore(handle,1,NULL)` has raw continuations `4d75ec` / `4d766c`. Acquired is cleared even if release fails. |
| `4cfac4` / `4cfac9` | Calls destructor `4d75a0`; actual `CloseHandle` IAT `7704c4`, raw continuation `4d75a9`. The guest handle field is not zeroed. |

A semaphore has no Win32 owner field, reset mode or mutex recursion. The guard
flag is not proof of an acquisition; a count sample is not proof of a holder.
A holder candidate requires complete successful-wait/release history for a
creation generation. The inner display semaphore is separately constructed at
`762560`; it must not be mistaken for the outer object at `7614e8`.

The mouse path `4d0220` checks enabled/inhibited gates before constructing its
guard. Its failed wait returns -1 after the destructor skips release. Success
enters secondary `4d0440`, which uses the inner semaphore, transient coordinate
stores and display virtual+48 callbacks; secondary failure returns through an
outer release, while success publishes `761378/76137c` before release. This
establishes how raw 258 suppresses hand publication, not why a token was absent.

The frame prelude `4d0300` acquires the outer semaphore using INFINITE and sets
suppress-release at `4d0340`. Its local destructor intentionally retains the
token. Caller `4ce760` returns from the prelude at `4ce778`, invokes the window's
virtual+2c display method, then calls `4d0390`. That tail constructs an acquired=1
guard and releases the outer token at its common tail `4d0434`. The inner prelude
`4d0d50` similarly sets suppress-release at `4d0d7c`; the matching frame tail
releases the inner token as well. Cross-scope transfer is therefore not, by
itself, an early-return leak. Callbacks and object/gate changes inside these
intervals remain relevant. No credits/menu-specific leak, GUI reentrancy chain,
or exhaustive indirect-alias reachability was proved. The direct cross-reference
inventory includes 26 guard-constructor callers, 24 wait callers and 44 callers
of the primary guard destructor; inventory is not runtime branch coverage.

## Bounded extension and authored controls

Only the new ignored run contains observer/controller development. The inherited
cursor ABI and menu observer files are byte-identical to 4676. The extension
filters the actual target creation by its qualified continuation and object
pointer, then follows the dynamically returned handle and diagnostic generation.
It observes selected public imports plus actual guest continuations and qualified
method returns. Snapshots include actual TID, registers, object field, shared
synchronization row and guest dispatch/wait state. It writes only dedicated
host diagnostic banks; it does not modify guest RAM, registers or kernel state.

The retained limits remain total 256, pending 8, API 20,000, trace 20,000, host
2,048, audit 512, maximum 16 TIDs and a 32-call closing reserve. There is no ring
replacement or cap reset. Record and numeric-ordinal overflow controls exercise
the actual browser controller and diagnostic bank; closed/cancelled controller
calls are rejected before contacting an endpoint. Dedicated host-bank seeding
for numeric overflow is not a guest-state write. The shared table scan covers
all 4,096 entries, rather than assuming a low handle slot.

Canonical authored checked PEs use actual public kernel APIs, real
`CreateThread` TIDs 1..16 and independent literal guest result words. On the
current published module, ordinary successful wait/release with actual method
RET, semaphore reentry timeout, maximum-count rejection, wrong live-handle decoy,
wrong event operation, close/recreate and stale-generation filtering passed.
The boundary control holds a token while 15 other TIDs each return raw 258 from
a declared 5 ms wait, releases it, then reverses main/worker roles: the next
wait succeeds, the competing main wait times out, and release succeeds. These
are current-contract results, not a Windows reference or a scheduler fairness
claim. The record-cap case retains 255 records, reaches counter 256 and terminal
state, and observes guarded callbacks after close without appending records.

Exploratory failures are retained and excluded from qualification: the first
multi-waiter fixture timed out using a non-atomic shared completion counter; the
fresh atomic-counter version completed. Two scopes then failed an incorrect
stale-handle oracle expecting WAIT_FAILED. The audited current `waitSingle`
contract explicitly retains immediate success for legacy unknown handles.
The corrected literal expected value is zero; that public result does not make
the old handle part of the current lifecycle generation. No production fix was
made to satisfy an invented Windows expectation. A numeric-overflow scope also
closed after its collector incorrectly dereferenced an uninitialized per-thread
snapshot; a fresh null-safe scope passed. A misnamed numeric-guard scope ran the
ordinary mode and is excluded from numeric-overflow qualification.

## Admission withheld and verification limits

The extension records native import-entry time and the declared timeout, while
keeping guest logical time separate. Import-entry+5 is **not** the exact kernel
deadline. The nested Worker path in `lib/guest-rpc.js` sets its own
`Date.now()+timeout` deadline and attempts consumption before its expiry check;
the ordinary broker path has a different continuation. The extension explicitly
leaves `actualKernelDeadline` null. Host SAB ordinal intervals also do not order
unobserved instructions across Workers.

Consequently the ordinary PE controls do not establish the requested nested GUI
callback/release-versus-exact-deadline behavior. Nor was complete early original
creation/acquisition history demonstrated within the fixed record cap. No
original was admitted, and the inherited original controller was not presented
as extended or qualified. Original holder candidate, release timing, display
reentrancy, close generation and synchronization-unavailability cause are all
UNKNOWN. Normal contention or a deliberately expired 5 ms wait is not an
emulator defect. There is no literal emulator RED, semantic fix, reversion claim
or post-fix original.

After ModuleHandle4688 publication and NFS2Block4684 build release, the full
Node 24.22.1 locked build passed at published source
`4a36ea1640cb502807bc885fddd3035984664069`. All 160 compiler-input hashes matched
that commit; retained module SHA-256 is
`88bd9b9b3071f45b089fdd9251f2313a85a00608331806a30f463026a310782d`.
Checked-load-PE callers, cursor native delivery, renderer input, semaphore release
grant and the existing nested-wait focused test passed. The nested-wait unit test
is supporting regression coverage, not a substitute for the missing canonical
GUI control. The preceding 84 preflights were not repeated. Servers use immutable
published Git members and the retained module, excluding foreign WIP.

Run evidence records authored Stop memory acknowledgements, browser zero exits
and both EOFs, server closure, native receipts and PID absence. Individual render
and audio acknowledgements remain null. No original controller-before-browser
custody claim is made for this task, since no original or new custody control
ran. Prior sealed artifacts, original assets and frozen cleanup scopes were left
untouched. No Boat box, snapshot, performance replay or deployment was created.
