# Native secondary self-suspension, 5760 (2026-12-14)

This is Windows 98 emulator guest scheduling compatibility. The independent
authored PE uses no original game, browser, host input, Wine reference or
security workflow.

The actual native TID 2 returned `0xffffffff` from
`SuspendThread(GetCurrentThread())` and executed its after-call phase before
any final resume. `ThreadManager.suspendThread` did not resolve the public
current-thread pseudo-handle. Six added lines resolve it to the secondary
caller already identified by RPC dispatch (or a cooperative slice). Existing
count checks, private self-yield tagging, WAT stdcall continuation, scheduler
and retirement paths perform the rest. No handler or scheduler rewrite was
needed. Main-thread pseudo-handle behavior is outside this narrow change.

`test/helpers/native-self-suspend-5760.cjs` authors the PE;
`test/test-native-self-suspend-5760.cjs` runs serial and parallel actual
CPUWorkers. Public CreateThread returns TID 2; the target records phase 1,
self-suspends through GetCurrentThread's pseudo-handle and parks before the
next instruction. A passive scheduling observer signals a separate owned
readiness event only after the actual native record reports yield 11, count 1
and no in-flight slice. The observer never writes PC, yield or count, calls a
target export or injects a guest callback.

Main duplicates the returned real handle, suspends its alias (previous 1),
resumes the original (previous 2), then reaches another main-wait scheduler
boundary. Count remains 1 with the same PC, phase and native slice count.
The CLI skips worker dispatch while every secondary is suspended, so the
observer also reads that ordinary main-wait boundary. Final alias resume
returns 1; only then does the same call return previous 0, preserve a stack
sentinel, record TID 2 and its single phase transition, and ExitThread(12).
Main queries the DWORD and closes both typed aliases and both events. The
optional pre-suspend active-target ResumeThread case is omitted.

Six negative controls report guest FAIL and complete normal cleanup: omitted
final resume, wrong previous count, early after-call phase, duplicate phase,
wrong target TID expectation and corrupt sentinel. Omission uses a finite
guest thread wait followed by the ordinary recovery resume and thread wait.
Every observed actual Worker exit and terminate Promise join is checked.
All PE variants also pass `checkLoadPeEntry(e.load_pe(image.length))`.

Evidence: `scratch/runs/native-self-suspend-20261214T5760/`. Final public
cases are under `final-committed/`; `exact-reversion/` removes only the owned
six-line hunk against the same positive PE/module and demonstrates FAIL with
the pseudo-handle returning `0xffffffff`. The original fixed whole-file SHA
is restored and verified. `tested.wasm` is the consumed raw module; full
build produces the same SHA. Source/module/input hashes, source hashes before
CommonJS evaluation, raw logs, native receipts and actual Worker joins are
retained. Earlier observation mistakes and admission-75 attempts remain
separate; none is silently promoted to a positive result.

Focused checks pass: browser-main self-suspend host path, manager maximum/
error/startup/alias/main counts, native primary state/checked load/public live
resuspend, CLI retirement order and actual process-live retirement, snapshot
codec/refusal and checked-load callers. QueueAPC5708 and Wait5720 positives
pass in serial and parallel. Node 24 PATH with
`flock /tmp/wine-build.lock bash tools/build.sh` passes. The broader existing
`test-thread-manager.js` fails at its unrelated OpenEvent identity assertion
(234881024 versus 917504); loading the exact pre-fix manager in memory
reproduces it without editing production files. This is retained as a known
failing broader check, not a passing full thread-manager suite.

No Windows timing/last-error parity, async arbitrary-PC suspension, APC or
snapshot matrix, clean foreign source tree, CI or performance claim is made.
Native custody is sampled process-group/pdeathsig tracking with PID/start
identity, direct-child wait and both EOFs; it is not a complete fork census.
No remote box was created (box ID/state/expiry/stop receipt are null).
