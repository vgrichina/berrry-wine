# 5852: startup DLL TLS timeout is a fixture TID-reuse mismatch

This is Windows 98 guest compatibility engineering with independently authored
PEs, not host input capture or security research. No original game, browser,
Wine, Windows reference, remote box, worker agent or deployment was used.

Evidence: `scratch/runs/tls-timeout-cause-20261214T5852/`. The retained 5592,
5640 and 5652 scopes were inspected without restarting or contacting them.

## Falsifiable cause

The 5624 fixture correctly replaced a shared readiness increment with one flag
per public TID. Its second creation round nevertheless cleared and waited for
the flag belonging to public TID 2, regardless of CreateThread's returned TID.
It checked reuse of TID 2 only when `count === 1`.

A public thread wait completes after guest detach and cleanup, before the
asynchronous Worker termination/retirement delivery necessarily completes.
`ThreadManager._allocWorkerSlot` excludes a still-retiring slot. Consequently
the reused thread can receive public TID 3, or another free TID, while public
TID 2 remains unavailable. Scheduler TID N maps to public Win32 TID N+1;
Worker endpoint slots are a third identity and are not guest TIDs.

Exactly one new ordinary `parallel-2-true` baseline used the original 30-second
CLI limit, 40/50-second inner native deadlines, the repaired 5624 EXE SHA
`714baff308b87382f8cd3cedf0f9a7e1ea86e2ad0c6bf2aecd0b12b3df919712`
and module SHA
`b5077505a8ba44d6f4aa78db39c7360b4552d5ba56ea172f0d2447dd724bf729`.
It timed out. Before cleanup, the existing default-off 5652 diagnostic captured:

* Main public TID 1, PC `0x4059fc`, yield 0. Decoding the pinned authored PE
  shows a jump back to `ready1-0`, which reads public TID 2's readiness flag.
* Actual CreateThread output public TID 3, scheduler TID 2, handle `0xe100f`.
  Its flag equals 1; public TID 2's flag equals 0. Gate, summary, failure and
  done are zero. The primary's last queried DWORD is `0xfedcba98`.
* That actual secondary is active with no parked object wait, repeatedly
  sleeping. Cached completed-reply PC `0x4044cf` jumps to the gate polling
  loop. Its link remains owned and not stopped. Private current Worker PC/ESP
  are unavailable; the cached reply is not represented as a live snapshot.

Thus main waits for the wrong flag, and the actual child waits for the gate
that only main releases. TLS initialization has reached ThreadProc readiness;
this evidence does not establish a production TLS continuation deadlock. The
main's old waitHandle is residual state: yield 0 and the decoded PC identify
the current readiness loop, not an active wait on that old thread handle.
The bounded independent memory reads were equal but are not an atomic snapshot.

The 5640 timeout used the same PE/module, ended at the same main PC, and logged
reused scheduler TID 2: public TID 3. This explains that configuration's
failure. The 5652 positive instead reused scheduler TID 1: public TID 2. That
positive is an interleaving observation, not a root-cause proof. Historical
5592 used the older shared predicate and remains **UNKNOWN**; this finding
does not retrospectively qualify or explain it.

## Deterministic proof and narrow fixture repair

The new test's explicit scheduling mode holds delivery of public TID 2's
terminate Promise after actual termination. Other completed first-round
Workers deliver their final slice only after actual retirement joins. The
ordinary allocator therefore chooses actual public TID 3 for round two.
The hold releases immediately after allocation and has a finite failure guard.
No TID, exit state, readiness word, PC, wait result, gate or TLS data is forged.
Actual Worker exit, actual terminate resolution and delayed delivery have
separate receipts. The test asserts the returned public identity.

That schedule reproduced the baseline's precise wrong-row state. The fix is
limited to `test/helpers/startup-dll-tls-5548.cjs:fixture`:

* Clear all secondary readiness slots before a reuse round, so another TID's
  previous contribution cannot satisfy the new round.
* Preserve exact first-round TIDs 2..16; validate a reused public TID is 2..16.
* Read the reused thread's readiness row through its public CreateThread TID.
  Keep the original first-round predicate and 5624 single-writer producer.

The controlled fixed run completed with actual public TID 3. Exact in-memory
reversal of only these three own hunks restores the entire pre5852 producer
SHA `2933670cf09a7d32807e99dabd2036224b263301f470ad141e89b8f8cff58fa3`,
the exact original PE, and the same RED under the same module and schedule.
The shared tree was never reverted. The final fixed PE SHA is
`d8cc27e7f79476df1d793f340f7bd3b06b8cd79a60ad06390d271ce7ff6a92d3`.
No production loader, scheduler, diagnostic or snapshot allowance changed.

Run the maintained controlled positive with Node 24:

```sh
EVIDENCE_DIR=/absolute/new-directory QUERY_WASM=/absolute/module.wasm \
  node test/test-tls-timeout-cause-5852.cjs
```

`TLS5852_REVERT=1` selects exact own-hunk reversion and expects the causal RED.
Its unchanged 30-second deadline remains a failure of guest completion, even
when the proof harness correctly accepts that expected RED. `--baseline` is
the archived pre-repair invocation and rejects a different fixture/module;
it must not be used to hunt repeated ordinary passes.

## Verification, first failures and disposition

Twenty-one focused final checks passed: controlled GREEN, 5624 interleaving and
predicate controls, all four fixed native 5548 variants, cooperative 5548 TLS
and fresh snapshots, 5516 cooperative/native, 5576 cooperative/native, 5640
cooperative plus native serial/parallel and normal/suspended child routes,
all 25 5592 cases, DLL lifecycle/races, snapshot codec/refusal gates, checked
PE callers and its test, and the Node 24 PATH-locked full build using
`flock /tmp/wine-build.lock bash tools/build.sh`. The last observation-enhanced
controlled positive additionally checked all 20 observed Workers: 16 guest
and four service Workers, each with actual exit and terminate-Promise join.
The original baseline and each causal RED also retain 16 guest joins, actual
native wait/close, both EOFs and no tracked native leak.

The initial baseline passive slice wrapper used the handle argument as the
thread record, so those optional slice rows contain no PC/TID data. They are
not used as evidence. Actual CreateThread output and the maintained 5652
capture are intact. The wrapper was corrected before the deterministic proof.
An initial check wrapper held slots outside a self-admitting test; its inner
admission returned WAIT75 before spawning any guest. That scope closed and is
retained separately. No ordinary native baseline was repeated or extended.
The first fixed emitter made both rounds dynamic; final source preserves the
existing first-round standalone predicate for the 5624 controls.
The first evidence seal also stopped on absent historical 5592 EXE/DLL inputs;
their absence is retained explicitly, with no invented hash attestation.

**Publication is blocked by scope, not a failing runtime gate.** The own-only
fixture patch cannot apply to the Git index: line 66 lacks the uncommitted
5624 readiness changes on which these hunks operate. The new diagnostic helper
is also untracked prerequisite WIP. Committing a complete staged repair would
require adopting foreign prerequisite hunks/files. This task leaves the tested
fixture repair, new test and note uncommitted rather than commit a partial
broken repair or adopt the released TLS feature. No own staging, commit, pull
or push was performed. Foreign staging was observed and preserved.

The evidence records exact Git/diffs, source/module/input hashes, selected
retained receipt references and SHA/length manifest. Recovery uses the recorded
Git commit plus the pre-repair patch and own-only patch, not a source archive.
Native custody is sampled, not an exhaustive kernel fork census; initial
baseline service Worker joins and private live Worker globals are unavailable.
The five inherited cooperative/snapshot drivers additionally exit with two
unref service Workers each lacking observed exit/terminate joins (ten rows,
retained in `custody-audit.json`). Their native processes closed, but process
exit is not an in-process Worker retirement proof. No cleanup repair or rerun
of those foreign fixtures was attempted; this limits broad cleanup qualification.
The unchanged five retained TLS oracle/probe/parser files remain unchanged.
No CI, clean-module, performance, Windows or browser parity claim is made.
Box ID, state, expiry, stop receipt and remote watchdog are all null.

## Author continuation (5864)

The released fixture readiness, diagnostic and deterministic TID-reuse repair
are adopted together by 5864. The earlier WIP/publication disposition above is
historical. Current staged-source checks, fixture cleanup implementation and
remaining limits are recorded in [the completion note](tls-fixture-completion-5864-20261214.md).
