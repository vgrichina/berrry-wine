# Recorder scanner failure patch finish, 2026-12-03

**The exact released patch is preserved and remains uncommitted. The required
full build could not be admitted above the owner's 6 GB disk floor.** This is
continued Windows 98 emulator recorder implementation/testing in one worker.
Evidence: `scratch/runs/20261203-recorder-scanner-failure-finish/`.

The b0f427ce note, source identity, 48 prior artifact pins, prior result hash,
baseline Git file hashes and all three released sourceWip hashes verified.
The current binary Git diff equals the prior `owned-source.diff` exactly.
The released paths were claimed after checking the board; keyboard reset and
host WIP were preserved. No new source or tracked-test edits were made.

The patch retains shared failure control slot 2, synchronous failure checks,
peer stop/wake, partial-constructor cleanup and unconditional finish stop.
Ordinary final-I/O retry falls back to serial scanning; scanner failure remains
terminal. Production publishes stop requests, without synchronously joining.
The prior focused suite explicitly joined real scanners and checked parallel
and serial WARP/pages/final-memory identity with real host-byte differences.
Its Node 20 pass remains historical evidence, not this worker's test result.
Abrupt OOM and bootstrap failure before control initialization remain limits.
The b201086d diagnostics/boundary-unwind work was not reimplemented.

The fresh focused process was independently supervised with a 30-second
deadline and 100 ms sampled disk guard at 6.05 GB. It was stopped immediately
with SIGTERM at 6,042,648,576 bytes free, before a test pass. Its terminal
receipt reports no leaks. No focused retry was made.

One fresh admission check then ran under `/tmp/wine-build.lock`, independently
supervised with a finite deadline and 6.01 GB sampled disk stop. Actual current
artifact sizes total 35,426,182 bytes; two artifact families forecast
70,852,364 bytes. The earlier failed build's observed shared-filesystem drop
was 172,974,080 bytes. This is not an isolated build-allocation measurement;
it is retained as the larger known highwater instead of repeating the earlier
disproved forecast. Adding 50,000,000 bytes growth margin and the entire
2,000,000-byte evidence cap gives 224,974,080 bytes. Total reserve is exactly
`max(forecast including margins, 150,000,000)`; there is no second reserve.

Admission failed: 6,172,831,744 bytes free versus 6,224,974,080 required,
a shortfall of 52,142,336 bytes. The admission process exited 2 with no signal,
disk trigger or leaks. The ordinary build was not launched. No polling,
admission retry, stale build-pass substitution or source commit followed.
The concrete blocker is sufficient disk headroom for a fresh full build and
focused pass while preserving the 6 GB floor. The patch is not marked done.

GTA2 ctl10 cause remains UNKNOWN; no endpoint was contacted. No game, browser,
emulator/Wasm execution, replay, performance run, Boat box, download,
media/module/snapshot copy, guest write, forced call, deployment, cleanup of
foreign files or worker launch occurred. Box ID/state/expiry/stop receipt are
all null. Both native scopes and the finite board watcher were joined; no
owned synthetic temporary output remains. Evidence is below 2 MB; source and
artifact hashes are read back before writing result.json last. Only this note
is eligible for publication; all three released source/test files remain WIP.
