# Arcanum: VM rejection versus recovered heap attempt and later guest failures

Evidence: `scratch/runs/arcanum-vm-rejection-startup-trace-20261205T215738/`.
This is Windows 98 WebAssembly compatibility engineering. Guest memory reads
and bounded disassembly identify the emulator APIs required by the original.
The change is an opt-in diagnostic. Allocation policy and memory size stay
unchanged; no allocator defect or repair is claimed.

The existing `heap_oom_trace` import now accepts two extra diagnostic arguments:
guest address and VM rejection-site identifier. Ordinary OOM calls supply
zeroes and retain their behavior. `set_virtual_rejection_trace(N)` arms at most
sixteen callbacks per instance, initially zero; select the existing
`--trace-host=heap_oom_trace` to print VM attempts. Callbacks run at rejection,
before reservation release/rollback. Seven sites distinguish split minimum,
lease conflict, maximum extent, guest-end overflow, map count, and the two
page-publication failures. This does not claim exhaustive coverage of every
transitive refusal or every instance created later.

`test/test-vm-rejection-trace.cjs` uses real compiled allocator paths at fixed
512 MiB. A commit fills backing successfully; another reservation fails at a
real split leaf, while a large heap allocation succeeds through ordinary
fallback. The passive callback sees the reservation before release and
preserves the full memory hash and every exported global. Diagnostics on/off
produce identical memory, results and globals except the armed budget.
Success is silent, default-off emits no callback, and failures stop after
sixteen. The existing heap caller-stack regression and locked full build pass.

The corrected tiny CLI fixture validates the retained compact passive reader,
balanced key/left/right input consumption, atomic sequential nonce requests,
and the five-total-step bound. Its induced maximum-extent rejection is
synchronous, sees the reservation, and preserves all 4,413 globals. It quits
normally with native zero and both EOFs. Earlier authored test failures remain
retained: the reader initially omitted the protection-bit mask on reservation
addresses; a CLI fixture tried unavailable `require` in the eval sandbox and
closed after its explicit error. Neither scope was reused. No original ran
until the corrected checks passed.

The single fresh original uses module
`8744091c4ec92a110fa6cb0b09ad24b01e9fe65db4d1beffb25c41bb4d271286`.
Compiler facts match helper/header/register inputs; the named sibling differs
only in custom sections. Host/CLI hashes match before launch and after closure.
All 37 retained media pins match before and after. Actual argv selects the
original app, 512 MiB, memory API trace and heap host trace. There is no snapshot
load. Registry `bigMemory` admission takes global flock slots 1 and 3, bounded
by 180 seconds admission, 600 runtime and 780 overall.

During step 504→505 the synchronous callback captures the missing facts:

- Reservation **`0x6cf60000`, 1,048,576 bytes**, still present before release.
- Refused leaf **65,536 bytes**, branch **1: split minimum exhausted**.
- EIP `0x00575370`, return address `0x00575388`, heap payload **367,200 bytes**
  and aligned need 367,208 bytes.
- 296 maps; backing cursor **12,288 bytes** below the compiler-derived primary
  pool end; actual linear memory 512 MiB.
- Two instances, 4,413 globals each, unchanged by the passive callback reader;
  executing main has run depth one.

The callback tick label is last completed batch 504; the enclosing step ACK is
505. Reading the cached trace does not alter the controller batch. This
replaces the information-losing post-release observation without repeating its
census. API #5909 proves the same `HeapReAlloc` succeeds at **`0x010f859c`**.
That first sparse attempt is therefore not a failed guest API.

Later actual guest failures are captured:

- After ACK 506, API #6279: `VirtualAlloc(0x08620000, 0x8000, 0x1000, 4)`
  returns zero, caller return `0x0057aeac`. Bounded VM logging also records that
  address/32 KiB request at the split-minimum branch. Subsequent heap fallbacks
  succeed, so this alone does not establish a fatal condition.
- During 845→850, API #15739: `HeapAlloc(hHeap, 0, 0x148000)` returns zero,
  caller return `0x00575975`. The logger reports a refused 1,376,256-byte sparse
  envelope and aligned heap need 1,343,496 bytes. Startup continues afterward.

At 15,660→15,665 another internal allocation fails: a 1 MiB sparse envelope
and aligned heap need **960,072 bytes**, from guest basic-block EIP
`0x005193b6`. Bounded disassembly shows this block calls COM vtable offset
`0x18` at `0x005193cf`, the DirectDraw `CreateSurface` slot, and tests its
HRESULT. The tested implementation allocates pixel storage plus 64 bytes;
960,064 requested bytes are consistent with 960,000 pixel bytes. Its
zero-storage path returns `DDERR_OUTOFVIDEOMEMORY` (`0x8876017c`).
This is source/disassembly inference: the selected API trace did **not** include
`IDirectDraw_CreateSurface`, and the first-event/budget cap did not retain the
terminal callback stack. Actual descriptor, dimensions and surface HRESULT
remain unobserved. EIP is the dispatch basic-block origin, not necessarily the
call opcode. The exact fatal dependency is not proved.

The original calls `ExitProcess(0)` at **batch 15,678**, before menu, after
229.084 reported runtime seconds. Native exit is zero with both EOFs and no
leaked processes. The final request asked for five steps after ACK 15,675;
exit closed it without an ACK. Completion remains **UNKNOWN**, despite the
observed exit batch. No ordinary quit, resend, stale contact or second original
followed. A controller regex lost its escaped parentheses and missed its live
failed-API marker; the actual zero returns remain in the trace and were
extracted offline without upgrading UNKNOWN.

The established blocker is allocation capacity during startup, with directly
observed failed VM and guest memory calls and a pre-menu exit. The terminal
surface HRESULT/fatal dependency remains the narrower trace gap. No safe
carved-arena release predicate or allocator defect was demonstrated. There is
no speculative fix, memory increase, menu, gameplay, WARP or CPU claim.
Historical evidence and foreign helper resource-name/NC edits are preserved.
No boxes or workers were created; box ID/state/expiry/create/stop receipt are
null. Logs are losslessly compressed; `result.json` is written after cleanup.
