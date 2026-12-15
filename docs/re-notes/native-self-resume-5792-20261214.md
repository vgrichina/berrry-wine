# Native running-thread self-resume, 5792 (2026-12-14)

This is Windows 98 emulator guest-thread compatibility work. An independent
authored PE calls public APIs; no original game, host input, Wine reference,
browser, Windows VM, remote box or security workflow is involved.

`ResumeThread(GetCurrentThread())` returned `0xffffffff` both on main TID 1
and twice on actual native TID 2. `resumeThread` looked up only real handles.
Its narrow correction resolves pseudo-handle `-2` using the broker's existing
running secondary handle, or the existing main-thread record when main is
calling. It allocates no handle. The existing zero-count guard, count
transitions, startup wake, aliases and retirement paths are unchanged.
`suspendThread`, WAT handlers, scheduler, heap and cancellation are unchanged.

Microsoft's [GetCurrentThread reference](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getcurrentthread)
defines the pseudo-handle as naming the calling thread and describes converting
it to a real handle with DuplicateHandle. Its
[ResumeThread reference](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-resumethread)
defines the return as the previous suspend count and leaves zero unchanged.
These are API-contract references, not a new Windows 98 execution oracle or
an assertion about historical last-error or asynchronous suspension timing.

`test/helpers/native-self-resume-5792.cjs` authors the independent PE.
`test/test-native-self-resume-5792.cjs` runs it with serial and parallel actual
native CPUWorkers. Main first checks its own public zero return. It creates
TID 2 suspended and a separate TID 3 held at count two using public calls,
then starts TID 2. TID 2 calls the same self-resume wrapper twice with distinct
stack sentinels, checks ESP, zero returns, TID 2 and exactly two progress
increments. It materializes two real aliases from GetCurrentThread, closes
one, then makes the second self-resume call. The retained alias reports active
259 in the target and DWORD 12 after its exit while main is still running.
Main waits and closes typed handles normally. TID 3's subsequent public
resumes return two then one, and it exits with DWORD 13.

The passive observer checks actual native initialization addresses and distinct
Worker identities, no cooperative target instance, caller identity, unchanged
handle allocator/alias size and unchanged per-thread counts at each pseudo
resume. It never writes private handles, counts, guest registers or yields.
Five controls (wrong expected previous count, duplicate progress, wrong TID,
corrupt sentinel and treating a closed real alias as valid) report public guest
254 with normal cleanup. Every variant also passes independent checked LoadPE.
Closing the real alias does not retarget the pseudo-handle; no new policy for
CloseHandle(pseudo), last-error, GetContext or already-blocked self-resume is
introduced.

Evidence is in `scratch/runs/native-self-resume-20261214T5792/`.
`baseline-corrected/` is the causal pre-fix public failure; `final/` contains
the final positives and five controls. `exact-reversion/` removes only the
owned lookup against the same positive PE and module and restores public 254
with all three pseudo calls returning `0xffffffff`; the full fixed manager
SHA is restored. The initial `baseline/` also exposed an authored-fixture
mistake: duplicating a real secondary alias is outside the existing supported
duplicate path. The corrected fixture duplicates the current-thread pseudo
twice. That initial result is retained separately and is not the final causal
proof. Two post-fix attempts received admission 75 with no runtime admitted.
The final harness reports such admission as WAIT/exit 75.

Focused checks pass: 5760 self-suspend, QueueAPC 5708 and Wait 5720 positives
in both native modes; existing main self-suspend, maximum/error/startup/alias
counts, full thread-manager suite, native-primary state and checked loads,
public native-primary resuspension, priority, DuplicateHandle, CLI retirement
order and actual process-live retirement, snapshot codec/refusal and caller
checks. A separately observed primary resuspension also checks actual Worker
exits and terminate Promise joins; the first primary regression run had no
Worker observer, so its closure is not retroactively qualified by that run.
Node 24 PATH with `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The built module matches the causal module SHA. Five existing Win98 oracle
files are unchanged. Only the manager producer's new review companion is added.

Native evidence retains finite supervisor deadlines, PID/start identities,
actual direct-child close, both EOFs and leaked-false receipts. Worker exits
and terminate joins are checked in the new native contract, focused native
positives, CLI retirement and the observed primary regression. Native tracking
is sampled; it does not prove a complete descendant census. Source/module/PE
hashes, source pins before CommonJS evaluation, exact relevant Git diffs and
raw logs are retained. The shared tree contains foreign WIP; no clean-tree,
CI, performance, browser or Windows parity claim is made. Remote box ID,
state, expiry and stop receipt are null.

Publication uses the required single ordinary strict-SSH pull/push attempt.
Any pull refusal caused by foreign WIP is recorded as local-only, without
stashing, resetting, repairing or publishing another way.
