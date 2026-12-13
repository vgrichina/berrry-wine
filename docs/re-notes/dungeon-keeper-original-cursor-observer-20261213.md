# Dungeon Keeper: original cursor observer qualification, 2026-12-13

Run: `scratch/runs/dungeon-keeper-original-cursor-observer-20261213T4644/`.
**Original observer remains unqualified; zero original launches.** The bounded
qualification closes without a game trace, Imp interaction or emulator fix.
Guest disassembly and read-only inspection here concern Win98 emulator
compatibility, with no host input capture or external security target.

## Original audit

The installed `KEEPER95.EXE` retains SHA-256
`4d3cd6a7866520f360288b08440e0f20379b4b39216a9576c388e42fcdf72c84`.
The audit checks its import table and twenty original-code sites. These are
original EXE addresses; no emulator-region base is assumed.

The public WNDPROC is the wrapper at `0x4d1f50`: it copies four stack arguments,
loads the object from `0x51b5ec` into ECX, and calls virtual slot +8. The method
at `0x4d6920` saves ESI/EDI and allocates eight local bytes. On its mouse branch
at `0x4d6a63`, ESI contains the message and lParam is at ESP+32. EAX is volatile.
Both coordinate words are **zero-extended**. The move branch calls
`0x4d2110`, whose mouse jump-table arm calls `0x4d2020` with a local point.

When `0x51b674` is nonzero, `GetClipCursor` failure returns without calculating
a delta or updating the last reference. Otherwise the helper subtracts
`0x762b70/74`, saves the received point there, and recenters only strictly
outside the clip rectangle inset by 50. Equality is interior. It writes the
signed rectangle midpoint to the last reference **before** calling
`SetCursorPos`. When relative mode is disabled, it instead subtracts software
hand `0x761378/7c`. There is no one-shot pending-center suppression on this
move path: a center message subtracts the center reference to give zero.

Only afterwards does `0x4d0220` test enable `0x51b51c` and inhibit `0x51b520`.
Its lock wrapper `0x4d7600` receives ECX pointing to a stack lock object; the
zero argument selects `WaitForSingleObject(handle,5)`. The real return at
`0x4d7631` is converted using unsigned result <1. Raw 0 succeeds; 258 fails.
A failed acquire skips the outer hand update, although recenter/reference
changes may already have happened.

Success enters the cursor object method `0x4d0440`, which checks object+4,
clamps against `0x761360/64/68/6c`, and can return unchanged success. Its optional
secondary display lock/callback path can also fail and restore the old object
position before returning -1; that result skips the outer hand stores. Thus
an outer semaphore success alone cannot establish hand publication. The two
outer stores are at `0x4d02d6` and `0x4d02df`. A future observer could sample
after both at the destructor entry only with saved caller return `0x4d02ee`
and a matched outer-call token. An instruction-entry observation at either
store does not prove execution.

The method calls `DefWindowProcA`, returns with RET16 to wrapper continuation
`0x4d1f6f`, then the wrapper itself executes RET16. The normal pump's actual
DispatchMessage continuation is `0x4d6cdc`. API-exit, pre-epilogue entry and
method return are separate boundaries. The audit also verifies camera zoom
getter/setter type-dependent fields and packet branches; these do **not**
qualify mouse edge scrolling, active camera pan/orientation, or independent
frame-associated camera versus software-hand observations.

## Corrected authored controls

Fresh Chromium controls use published source
`dbc5c04771f2abb0b4a20d0bf155cf7de05de9c1`, module SHA-256
`ccc4d735489f564a9d37ca6f4f67ae0d52df3746062a25a6cc9d2c75d8e87885`, and
all 160 matching compiler input hashes. This is the peer's published postmerge
build; no new build or foreign WIP was adopted. The predecessor used a different
published module and remains immutable.

Each public checked PE has real TIDs 1–16 and actual owning guest WNDPROC,
ordinary DOM input, SetCursorPos, semaphore waits, and executed RET16/caller
continuations. Six controls yield 38 genuine return pairs. Their two physical
points map independently to (384,441) and (384,434).

| Control / owner TID | Recenters | Wait timeouts | Completed authored hand updates | Final authored hand |
| --- | ---: | ---: | ---: | --- |
| Relative / 16 | 2 | 0 | 2 | (448,635) |
| Semaphore unavailable / 8 | 2 | 2 | 0 | (320,240) |
| Explicit queued centers / 15 | 2 | 0 | 4 | (448,635) |
| Absolute mode / 1 | 0 | 0 | 2 | (384,434) |
| Hand inhibited / 7 | 2 | 0 | 0 | (320,240) |
| Hand disabled / 2 | 2 | 0 | 0 | (320,240) |

Recenter precedes the wait, including both timeouts. Explicit centers are
consumed with zero delta and still execute authored updates; none is silently
suppressed. The 640×480 clip and fixed midpoint are disclosed fixture limits.
The accumulator also omits the original clamp, secondary object rollback and
display callback path. Its direct stdcall WNDPROC does not match the original
object wrapper/method ABI. **These passes therefore do not qualify an
original-specific observer.** They establish the corrected subset only.

The actual controller rejects three targeted controls: wait-before-recenter,
API-exit reported as RET, and EAX substituted for the stack message predicate.
Their expected failures are retained and scopes closed. No production RED or
fix follows. An intentional eight-record overflow closes/disarms the observer;
no cap is increased. Positive scopes retain every diagnostic ordinal, with
64–108 essential records and 62–120 callbacks each. A dedicated diagnostic SAB
provides the process-wide 256-record cap and ordering. Pending callbacks and
API nesting cap at eight; EIP callbacks cap at 20,000. The API-log callbacks
have no separate numeric budget and are bounded by the controller deadline;
this is an additional limit on observer qualification. Tracing starts at the entry
predicate, expands only during relevant callbacks, then narrows again. Reads
translate every byte dynamically, including stack samples. There are no guest
RAM/register writes, forced callbacks or additional event pumps. Balanced
buttons finish all-up, and the actual controller refuses a closed-scope request
before endpoint access.

## Qualification boundary

The recenter-before-timeout hypothesis is now material in a corrected subset,
but the original ABI, secondary-result/rollback and independent hand/camera
frame coverage remain unqualified. The conditional original allowance is
unused. Actual original consumed messages, recenter host completion, wait
history, hand/camera movement, hover and pickup/drop remain UNKNOWN. Public
renderer coordinates alone are not hand evidence. Synthetic warp parity with
real Windows also remains UNKNOWN; no Win32 cursor semantic change is justified
by these models.

The LoadPE caller gate passes under Node24. All 166 originals (19,754,866 bytes) retain their SHA/size/catalog CRC pins;
the installer and browser manifest also retain their SHA/size pins. All ten
native scopes close without leaks; 296 recorded PID references are absent.
Browsers exit 0 with both pipes at EOF, servers close, temporary profiles are
removed, and Stop reports memory released. Individual Worker/render/audio ACKs
remain null. Original rendering/audio and actual game process closure are
unobserved because there was no original launch. The 383 predecessor sealed
artifacts retain their hashes. One audit-script metadata-row assumption failed
and was corrected without a guest rerun; it was not an emulator RED. No original session,
snapshot, WARP, performance capture, deployment or Boat box was created.
