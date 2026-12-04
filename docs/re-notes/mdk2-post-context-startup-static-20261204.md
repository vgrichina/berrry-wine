# MDK2 post-context resource boundary — 2026-12-04

**The immediate next call after the observed `ResumeThread` return at original
VA `0x4534a9` is a conditional resource reload scan, `0x4548f0`. Its first
useful completion boundary is `0x4534ae`, before startup clears
`[0x4b87fc]` and returns. Neither scan entry nor completion was observed.**

This is bounded static compatibility inspection of the original demo, to learn
which Windows/OpenGL behavior the emulator must implement. No original, browser,
WASM, benchmark, download, box or other worker ran; no retired endpoint was
contacted. Production, media and prior evidence stayed read-only. No violated
API contract was established and no source patch is proposed.

Evidence: `scratch/runs/20261204-mdk2-post-context-startup-static/`.
The [closed startup observation](mdk2-launch-log-open-repair-20261204.md)
remains a harness error; actual runner exit, both EOFs and completed batches
remain **UNKNOWN**. Its already successful historical lookups were not
reinventoried or treated as rendering evidence.

## Observed boundary and original identity

The retained `api.jsonl` ends with four selected events: `CreateWindowExA`
returns HWND `0x10001`, `wglCreateContext(0x310001)` returns `1`,
`wglMakeCurrent(0x310001,1)` returns `1`, then
`ResumeThread(0xe1000)` returns previous count `1` with return address
`0x4534a9`. These are actual API observations. A return-address field identifies
the continuation; it is not an instruction trace proving that continuation ran.
No scan, file-worker completion, first draw, swap or message-loop event follows
in the retained selected trace. The trace did not select all those APIs, so
their absence is not evidence that they did not occur.

The original is
`test/binaries/candidates/mdk2-demo/installed/mdk2demo/mdk2Main.exe`,
761,856 bytes, SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
It matches the prior run's exact media pin. PE image base is `0x400000`;
addresses below are original guest VAs, with no relocation arithmetic applied.
No media copy was made. Recovery remains the canonical acquisition/install
recipe plus the retained prior `media-pins.json`; recheck size/hash before reuse.

## Narrow connected path

| Original VA | Static behavior and prerequisite |
| --- | --- |
| `0x4534a3` → `0x4534a9` | Indirect `ResumeThread` via IAT `0x48c040`, followed immediately by `call 0x4548f0`. There is no test of ResumeThread's EAX before the scan. |
| `0x4548f2`–`0x454920` | ESI starts at `0x5ce0fe`; record base R is ESI−`0x1e`. Select only byte `[R+0x1c]==1` **and** byte `[R+0x1e]!=0`. Otherwise skip. Advance `0x20` until ESI reaches `0x5f20fe`: 4,608 records, bases `0x5ce0e0` through `0x5f20c0`. |
| `0x454906`–`0x454914` | For a selected record, call `0x44f3f0(R)`, clear `[R+0x1e]`, then call `0x44fa80(R)`. These calls are conditional; the scan can return without either. |
| `0x44f3f0` | If status `[R+0x1e]==2`, dispatch by signed type `[R+0x1c]` through a seven-entry table; otherwise use the generic buffer-release path. Type 1 selects `0x461590`, not inspected further. No GL draw/swap is established by this dispatcher. |
| `0x44fa80` | Save registers, call preflight `0x4514a0(0)`, and drain any preexisting global record `[0x4b7d14]` before installing R there. Skip the new request if its status is 2 or byte `[R+0x1d]` is zero. The scan has just cleared its status, but the enable/reference byte and preexisting global record remain runtime unknowns. |
| `0x44fb3c` → `0x452140` | Request setup requires nonempty name at R+`0x0c`. It tries helper `0x451f70`, otherwise `0x451b20`; failed lookup or zero size takes error/zero-return alternatives. Their internals and exact file API calls were not expanded. With nonzero size, allocate/store the destination and length, publish R at `[0x4b87d4]`, clear completion `[0x4b87d0]`, then set request `[0x4b87cc]=1` and return 1. |
| `0x44fb7f` → `0x4522d0` | Poll helper always calls `0x4515c0(10)`, then returns `[0x4b87d0]`. The wrapper at `0x4515c7` invokes IAT `0x48c070`, byte-bound to `SleepEx(10,TRUE)`. Thus a queued selected reload can yield while awaiting the worker. |
| `0x451f30`–`0x451f65` | File worker tests request `[0x4b87cc]`. If nonzero, load R from `[0x4b87d4]`, clear request, call read helper `0x4520b0(R)`, then set completion `[0x4b87d0]=1` at `0x451f51`. It yields through `SleepEx(0,TRUE)` and loops. If no request, it yields without a read. |
| `0x44fbd4`–`0x44fbec` | When poll returns 1 and reload latch `[0x5ce0b4]` is nonzero, mark status 2, call resource-finalization dispatcher `0x44f4a0(R)`, then clear global current record. That dispatcher and typed rendering leaves were not followed. |
| `0x454924` → `0x4534ae` | After the whole scan returns, store EDI to `[0x4b87fc]`, pop EDI, return. Startup initializes EDI=0 at `0x453301`; this is the normal preserved-register zero-clear path. It is not proof of first rendering or Lua/menu startup. |

The complete reload coordinator also contains checks for poll values −1/−2
and a retry latch. The inspected poll helper itself simply returns the global
completion word; only its runtime value can select these alternatives. They
are not observed errors. Its preflight can call `0x47acb0`/`0x47ac30` when
`[0x4b7d80]` is nonzero; these leaves were deliberately not expanded. The worker
read helper has two branches selected by `[0x5ce090]`, calling
`0x47ef70`/`0x47f374` or `0x457600`; their success and Windows I/O behavior are
unobserved here. Completion publication means the helper returned, not that
the bytes were valid or the resource rendered.

The record table is in the PE `.data` virtual tail with **no raw file bytes**.
Initial loader zero-fill does not reveal its state after earlier startup.
No dump from the observed continuation is retained. Consequently this task
cannot claim that any record was selected, any request was pending, or the
resumed worker actually received CPU time. Calling this an unconditional
texture upload, render loop, message pump or worker deadlock would invent a
finding.

## Relevant existing emulator behavior

`src/09a7d-handlers-shell-file.wat` implements `$handle_ResumeThread` through
`$host_resume_thread`, returning its result with eight-byte stdcall cleanup.
The CLI binds that import to `threadManager.resumeThread` in `test/run.js`.
`lib/thread-manager.js` returns the previous suspend count and decrements it
when positive. Its cooperative scheduler excludes suspended, inactive, parked
and not-yet-due sleeping threads. Thus the observed previous count 1 is
consistent with making the worker eligible; it does not certify execution.
`$handle_SuspendThread` in `src/09a0b-handlers-base-late.wat` handles the
earlier suspension and private self-suspend yield.

`$handle_SleepEx` in `src/09a0-handlers-base.wat` checks alertable I/O completion,
otherwise returns zero, cleans twelve stack bytes, yields and records nonzero
sleep duration. The cooperative scheduler consumes sleep state and records a
deadline. These are the relevant handlers for a possible resource-poll wait;
there is no evidence here of a wrong return, missing yield or lost request.
The retired run's suspended-worker GL-error deadlock must not be inferred on
this successful-resume path.

All three inspected WAT files match the retained module's producer pins.
The inspected CLI, thread manager and host-import files match the prior
runtime pins. `pins.json` records those comparisons, the exact inspection Git
anchor and tool hashes; `relevant-source.patch` preserves relevant shared WIP
for recovery without adopting or changing it.

## One next compatibility observation

For a **separately authorized future observation**, determine whether the
post-video resource scan reaches **`0x4534ae`**, bounded by entry at
`0x4548f0`. This is the single next completion question; no new run is
authorized or performed by this note. Preserve a small ordered record of
entry/return and, only if a record is selected, R and bytes R+`0x1c..0x1e`,
the request tuple `[0x4b87cc,0x4b87d0,0x4b87d4]`, current record
`[0x4b7d14]`, and worker `0xe1000` EIP/suspend count at the bound.

A hit at `0x4534ae` establishes scan completion and permits investigating the
caller next. If it is not reached, a selected reload plus request=1,
completion=0 narrows the next diagnosis to worker service; request=0 alone
cannot distinguish no request from a claimed request still being read. Entry
without any such state or continuation evidence remains UNKNOWN, not a
scheduler/API defect. No writes, forced resume, success stub, config change
or broad GL trace is justified by this static result.

## Finite validation and limits

Scratch `inspect.cjs` uses existing `lib/pe.js` and `tools/disasm.js` only.
Its 11 bounded windows contain **393 contiguous instructions**, each checked
against exact original raw bytes and precise window ends. Forty-four explicit
byte/relative-target assertions bind the call path, branch polarity, record
offsets, publication order and worker completion store. Only the two relevant
IAT names were decoded. In-memory wrong-call-target and reversed-branch
controls must fail. `check.log`, `instructions.log`, `static-checks.json` and
`observed-boundary.json` retain results. No emulator import or execution occurs.

An initial exploratory listing started at `0x453490` inside an instruction;
its prefix was discarded. Final listings start at byte-checked boundaries.
An initial `disasm.js` CLI invocation without `0x` prefixes emitted no listing;
no claims depend on it. Static decode validates the stated instructions and
local alternatives, not all indirect helper semantics or runtime liveness.
No build is required for this documentation-only change. Disk stayed above
6 GB. No fixture/watch process is retained; box ID/state/expiry/stop receipt
are null. Recovery pins and owned documentation patches accompany the final
run metadata, written after publication and watcher retirement.
