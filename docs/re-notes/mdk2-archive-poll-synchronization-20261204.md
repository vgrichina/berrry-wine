# MDK2 descriptor locks and resource completion handoff — 2026-12-04

**`0x4890c8(d)` enters a lazily initialized per-descriptor critical section;
`0x489127(d)` leaves it. They do not poll resource completion.** The resource
worker separately publishes completion after its read helper returns. Existing
evidence does not show which boundary, if any, the current original reached,
so legitimate waiting versus an emulator defect remains **UNKNOWN**.

This is bounded static compatibility engineering on the original Windows guest
game: disassembly identifies the Win32 scheduling/file behavior the emulator
must provide. No game, emulator, WASM, browser, fixture, instrumentation,
patching, download, Wine, benchmark, Boat box or workers ran. Production,
tests, original media and prior evidence stayed read-only. Evidence is
`scratch/runs/20261204-refill-mdk2-archive-poll/`.

The requested `mdk2.md` does not exist; the actual index
[mdk2-demo.md](mdk2-demo.md) and latest
[poll-helper](mdk2-archive-poll-helper-contract-20261204.md),
[input-callback](mdk2-archive-input-callback-20261204.md),
[post-context](mdk2-post-context-startup-static-20261204.md) and file-contract
notes were read first. Established fread and SetFilePointer paths were not
decoded again. The earlier startup monitor failure and unknown exit/EOF/batch
state remain unchanged; no stale endpoint was contacted.

## Original bytes and finite inspection

Original: `test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
761,856 bytes, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
All addresses below are original VAs, image base `0x400000`.

The complete new decoding is **four entries / 88 instructions**, each decoded
once, with normal stop at its first return: `0x4890c8`, `0x489127`, and only
their two CRT initialization-lock helpers `0x482fa4`, `0x483005`.
Reproduce the two retained listings with:

```sh
node tools/disasm_fn.js test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe 4890c8,489127 50
node tools/disasm_fn.js test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe 482fa4,483005 65
```

No allocation, error-handler, stream-lock, refill, close or decompression leaf
was expanded. The 393-instruction post-context listing was reused and checked
against original bytes without decoding. The existing read/seek caller listings
establish that the descriptor wrapper calls enter, performs its operation,
saves EAX, calls leave, and restores the operation's EAX. This note resolves
those two formerly unknown helpers only; it does not expand the operation.

## Concrete imported synchronization calls

Let d be the descriptor argument at entry ESP+4,
T=`[0x5f2700 + 4*(d arithmetic-shift-right 5)]`,
F=`T + 36*(d & 31)`, and C=`F+0x0c`.
The helpers themselves do not check descriptor bounds, open flags or pointers;
the previously inspected callers check the bound/open bit before calling them.
The descriptor's OS file HANDLE is `[F]`, distinct from C and d.

| Original boundary | Exact contract on normal return |
| --- | --- |
| `4890ed`–`4890f1` | If DWORD `[F+8]` is nonzero, skip initialization. Otherwise enter CRT lock **17**, by `482fa4(17)` at `4890f5`. |
| `4890fa`–`48910b` | Recheck `[F+8]` under lock 17. If still zero, call **InitializeCriticalSection(C)** at `489105`, bytes `ff152cc14800`, then increment `[F+8]`. If the call does not return normally, the increment and later release are not reached. |
| `48910e`–`489115` | Release CRT lock 17 using `483005(17)`, including when the second check found another initializer already completed. |
| `489116`–`489126` | Reload T through the saved table-slot address, form C again, call **EnterCriticalSection(C)** at `48911d`, bytes `ff15e8c04800`, restore EBX/ESI/EDI and plain `ret`. Thus final C uses the current table pointer, not necessarily the earlier saved T. |
| `489127`–`489148` | Form the same descriptor C and call **LeaveCriticalSection(C)** at `489142`, bytes `ff15ecc04800`; plain `ret`. There is no initialization check here. |

Import names are established from the original KERNEL32.dll descriptor
`0x48db68`, OFT RVA `0x8dc54`, FT RVA `0x8c038`, zero-free lookup prefixes,
hint/name records and matching original IAT DWORDs:

| IAT VA | Lookup VA | Hint/name VA | Original IAT bytes | Imported API |
| --- | --- | --- | --- | --- |
| `48c12c` | `48dd48` | `48e3a6` | `a6e30800` | InitializeCriticalSection |
| `48c0e8` | `48dd04` | `48e28e` | `8ee20800` | EnterCriticalSection |
| `48c0ec` | `48dd08` | `48e2a6` | `a6e20800` | LeaveCriticalSection |

The CRT lock functions use pointer slot `[0x4b5528 + 4*k]`.
`482fa4(k)` enters its pointed-to critical section at `482ffc`.
If the pointer is zero, it first calls unexpanded `481403(24)`, tests EAX,
and on zero calls unexpanded `4801ad(17)`. It then recursively acquires lock
17, rechecks the slot, initializes/stores the candidate if still absent, or
calls unexpanded `48160c(candidate)` if another pointer appeared; it releases
17 and enters the selected lock. Allocation, disposal and failure-handler
semantics remain UNKNOWN. No successful allocation or failure exit is inferred.
`483005(k)` directly calls LeaveCriticalSection on the slot pointer at
`483012`. Original raw DWORD slot 17 (`0x4b556c`) is **`0x5cc818`**, not NULL;
this pins the on-disk pointer only, not its initialization/ownership at runtime.

These are critical-section API calls, not HANDLE waits or alertable sleeps.
There is **no BOOL/status test, GetLastError call, timeout argument or error
mapping** in either descriptor helper, or around these three imported calls
in the two CRT helpers. The imported APIs have void return contracts: incidental
EAX after enter/leave is not a read count or documented success code. Callers
preserve the underlying read/seek result across leave. The lazy initialization
marker certifies only normal return from initialization, not read success.
Exception handling below these APIs and the unexpanded zero-allocation handler
are not resolved by these bytes. An exceptional/nonreturning path must not be
invented as a returned −1 or a resource-completion error.

Required emulator behavior is therefore initialization plus recursive ownership
and exclusion at the exact guest critical-section address: entry by another
owner must wait, entry by the owner must recurse, and a matching final leave
must permit a waiting thread to proceed. No finite lock-wait timeout follows
from this guest code. The exact scheduler/host mechanism is not established by
the original bytes, and no implementation defect is asserted here.

## Separate resource publication and return conditions

The retained post-context listing, not a new decode, establishes:

1. `45224d` publishes R to `[4b87d4]`; `452261` clears completion `[4b87d0]`;
   `452267` sets request `[4b87cc]=1`. Setup returns 1 for this queued path;
   its existing error/empty/zero-size alternatives return 0 without this handoff.
2. Worker `451f30` tests request. If nonzero, it loads R, clears request at
   `451f3f`, calls `4520b0(R)` at `451f49`, and **unconditionally stores
   completion=1 at `451f51` after normal helper return**. It does not branch
   on the helper's EAX. No SetEvent, wait-handle API or critical-section call
   surrounds this literal handoff sequence.
3. `4522d0` calls the already resolved `SleepEx(10,TRUE)` wrapper and then
   returns `[4b87d0]`, overwriting the API return. Archive callback `457700`
   separately calls `SleepEx(0,TRUE)` before reading. Neither sleep return is
   the resource completion word or the stream byte count.
4. Coordinator `44fb7f` polls; with reload latch `[5ce0b4]!=0`, completion 1
   selects status `[R+1e]=2` and finalizer `44f4a0(R)`, then clears current
   record `[4b7d14]`. A completion −1 selects its setup/retry path; −2 can
   leave the loop. Those are tested **completion-word** values, not mapped
   SleepEx or critical-section errors. This worker loop publishes only 1;
   writers of other values are outside this bounded inspection.

No atomic import or explicit memory-barrier instruction appears in the retained
handoff windows. Correct visibility of guest stores across scheduled guest
threads is necessary; the byte listing does not prove a lost-store bug.
Completion 1 proves helper return only, including a possible short/error read;
it proves neither valid decoded bytes nor finalizer completion. Request 0 can
mean no work, work already claimed, or work finished. A single completion
sample can also belong to an earlier request unless tied to its clear/store
ordering. These distinctions prevent treating repeated polls as a diagnosis.

## Exact missing observation needed to classify a wait

All of the following remain unobserved on the current route. This describes
the missing evidence; it does not authorize or perform a new runtime.

| Boundary in question | Minimum state/order needed | What would distinguish it |
| --- | --- | --- |
| No selected request versus queued work | Scan entry/return (`4548f0` / `4534ae`), selected R and bytes R+`1c..1e`, current record `[4b7d14]`, reload latch `[5ce0b4]`, ordered tuple `[4b87cc,d0,d4]` stores/poll reads for the same R | No queued request permits normal scan completion; request=1/completion=0 identifies queued work only after its publication. No selection is yet observed. |
| Worker service versus worker suspension | Actual worker identity, EIP/stack, active/suspend/park/sleep state and wake deadline, eligible scheduling decisions after the observed ResumeThread return, claim at `451f3f` | Runnable work awaiting service differs from a suspended/parked worker. One absent completion or one EIP sample cannot establish starvation. |
| Legitimate descriptor-lock contention | Actual d, table slot/T/F, `[F+8]`, final C passed to each API; C's owner/recursion/waiter state and the owner's EIP/eligibility and enter/leave history; lock-17 pointer and equivalent ownership if initializing | Another live owner with outstanding work can justify waiting. Same-owner entry requires recursion. Returning past a contended enter without ownership, missing a final release/wakeup, or incoherent C identity would supply a concrete contract violation. None is observed. |
| Read in progress versus blocked completion | Worker location inside `4520b0`, selected stream/archive branch, any retained OS file-call arguments and matching return/error/count, pending host read state; return at `451f4e` then store `451f51` | A pending read or unfinished archive helper can legitimately delay completion. Normal helper return must lead to the completion store on this path. Existing fread/seek analysis already defines the file boundaries; no replay is needed here. |
| Poll visibility versus later finalization | Ordered completion clear/store/read for the same request, main poll EAX after `4522d7`, coordinator latch/status, finalizer entry/return and current-record clear | Worker store 1 followed by an unjustified stale poll read would implicate visibility; observed poll 1 followed by continued work may instead be finalization. Neither is captured. |
| Timed/alertable wait versus completion | Actual SleepEx arguments/return, per-thread pending APC/I/O completion and continuation, guest deadline advancement and worker service between polls | SleepEx may return before the request completes. Its return alone cannot identify completion, a pending APC or an error. No exact timing/fairness result follows from static code. |

The old suspended-worker GL-error wait must not be transferred to this
successful-resume continuation. The newest retained startup only observes
ResumeThread returning previous suspend count 1 to `4534a9`; it does not
observe scan entry, worker claim, lock contention, I/O result or publication.
There is currently **no concrete emulator defect, legitimate-wait proof, hang,
rendering or gameplay result**.

## Verification and closeout

`node scratch/runs/20261204-refill-mdk2-archive-poll/verify.cjs` passes exact
original size/hash, 88 new instruction-byte/raw-offset checks, 393 reused
instruction checks, 20 explicit branch/call/publication byte claims, three
descriptor-bound imported identities, original lock-17 pointer, and three
wrong-import/branch/order negative controls. It invokes no decoder or runtime.
The byte checks establish the static contract only; no production tests or
build ran for this documentation-only change.

Recovery retains the inspection Git anchor, exact relevant Git binary diff,
owned new-note patch and selected original/prior-evidence hashes. No source
tree or media copy was made. Only this new note is committed and published;
other owners' WIP is preserved. The board watcher is closed, no emulator slot
was acquired, and disk remains above 6 GB. Box ID/state/expiry/create/stop
receipt are all null. Publication and release receipts precede `result.json`,
written LAST; this single-task worker then stops.
