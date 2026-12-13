# Native IPC GUI WaitForInputIdle — 5364, 2026-12-13

This work implements guest Win32 queue behavior in Wine Assembly. A native
child is an emulator-created Node child executing an authored guest PE. No
real-system GUI discovery, user input capture, original game, Wine/Windows
oracle, remote box, deployment or multiple-object-wait work is involved.
Evidence is ignored in `scratch/runs/native-ipc-gui-inputidle-20261213T5364/`.

## Baseline and boundary

The published 5336 implementation supports browser queue state and native
console children. Its CLI op18 explicitly returns unsupported for native GUI
children. The existing guest `INPUT_IDLE_STATE` word records queue creation
and first actual empty GetMessage/WaitMessage/supported finite MsgWait, shared
across guest threads and sticky after the first idle. WinExec input readiness
is a separate contract and cannot establish this latch.

The first authored native fixture attempt failed its protocol wait before the
target API. Its broad expected-failure assertion was corrected; that scope is
retained as a harness failure and is not the causal RED. Child gate polling
uses public zero-time single-event waits and Sleep only to coordinate known
milestones. Neither operation establishes input idle. Qualification executes
actual public CreateProcess A/W, WaitForInputIdle, OpenProcess, DuplicateHandle,
query, single-object wait and close calls in the canonical module, with checked
PE entries. Supplemental JavaScript controls isolate transport/lifetime edges.

## Transport and limits

`lib/native-inputidle.cjs` reads the existing process-shared word, suppresses
duplicate publications, and sends a small message on the existing fork IPC
channel. The normal CLI child loop publishes before snapshot tree ordering;
guest exit also publishes before its exit message. The receiver is bound to
the existing VFS, memory or pipe child record. It accepts only the word's
valid states (0, 1, 3), ORs the sticky bits and ignores messages after native
close. No payload PID, observer callback, readiness notification, first window,
Sleep or CPU observation can create idle.

Native op18 keeps existing handle resolution and access checks, then reads
this same object through E4, OpenProcess or local duplicate references.
Console PE subsystem immediacy is unchanged. Live GUI children stay pending
until the first-idle bit arrives, including before queue creation. Existing
op19 supplies the finite-wait clock. Last-reference retirement and normal
child closure continue to use the existing lifecycle. Live child descriptors,
completed original rows and alias-only completed rows in `process-tree`
snapshots include the scalar; missing fields normalize to zero in the decoder.
Cross-revision snapshot compatibility is not qualified. A restored
child republishes its saved guest word. Publisher duplicate suppression is
derived state and starts fresh.

Historical Windows-specific
exit-before-idle, API-specific rights/error precedence and other unsupported
entry points remain unqualified pending an owner real Windows VM run. The
existing emulator access policy is not a historical Windows claim. No native
E5 expansion, automatic inheritance, suspended start, cross-owner handle
transfer, global PID directory or NT ACL work is in scope.

## Qualification record

The causal native baseline reaches the public child-ready milestone and then
fails `original-child-first-idle` with the published op18. The first repaired
run uses byte-identical parent and child PEs and succeeds. The parent PE SHA-256
is `e1770b237a5a417294dd2e27fa2946355b06b9ccff0f79a07026433a2781bc97`;
the child is `fceae9c2c2db654d2915fda739c9dd74922d163b05b13d0c71c973113065014b`.
The initial qualification module is `786854dd0259909854a0081eaeaa36cd497234a7a3cff757b6c5756b4f003d81`.
The separately retained combined physical build includes the concurrent 5368
palette changes and has SHA-256
`d73c05c5f3dc9164b39a0dc3d59e59fc6a008965593287d59281eaf8e13fc626`.
These builds also include preserved foreign/frozen WIP; neither is represented
as a clean published-Git module. Executed native JavaScript bytes and served
browser bytes are pinned separately from compiler inputs and final Git.

The initial 20-case native tracing-on matrix passes on the first module.
It covers CreateProcess A/W, GUI/console, VFS/pipe, pre-idle, a busy queue,
empty GetMessage, WaitMessage, finite MsgWait, secondary-thread idle, real
zero/finite/INFINITE waits, repeated idle after resumed work, normal exit,
independent references and final retirement. The final matrix adds memory
transport. Actual native execution uses `native-supervise.cjs` with finite
primary and cleanup deadlines, two-slot admission, child EOF/close waits and
recorded PID closure. Supplementary 64 KiB memory controls exercise malformed,
out-of-order and late IPC without changing guest state.

On the combined module, all 24 native cases pass with tracing on and off.
All 24 parent/child PE pairs and public guest exit multisets match across
tracing modes; the original GUI pair also matches the causal baseline.
The exact published `processCtl` function reversion fails the original public
first-idle assertion. Actual native semantic controls detect queue-created
false idle, an immediate finite timeout, consuming the sticky latch, splitting
alias state and retaining discovery after the last reference. Supplemental
transport controls also detect resetting sticky state and accepting late IPC.

Actual native snapshots pass before first idle, after first idle with a live
busy child, and after normal exit with only independent aliases remaining.
The saved live descriptors contain exactly 1 and 3 respectively; the
alias-only completed row contains 3. Save/load execute identical authored
PEs and complete the public continuation. A restore mutation dropping that
completed scalar is rejected by the existing snapshot digest check, with
`process-tree retained[0][4]: 3 != 0`, before guest continuation. The negative
wrapper expected a later public assertion failure and therefore exits 1;
that expectation error and the actual early refusal are retained explicitly.
No digest check was bypassed and the failed scope was not resumed.

The 19 initial admitted focused checks and six final checks pass, including
44 new checked PE variants, the existing queue snapshot test, native reference
bridge, WinExec, CLI child-state/routing, single-object finite idle, process
query/retirement and snapshot refusal inventory. Existing extracted CLI test
contexts gain only the new helper dependency; their assertions are unchanged.
The 5336 native console family (5 cases), 5312 native OpenProcess family
(8 cases) and 5324 native termination family (11 cases) pass unchanged.
Browser 5336 passes all nine cases with tracing on and off; browser 5324 passes
seven cases. Browser 5292 self, live child and completed-DWORD259 cases pass,
as does the existing CLI memory-child family. Browser Stop memory release,
Worker/link retirement, Chrome close, server completion and profile removal
are checked. Node 24 locked full builds and the LoadPE caller gate pass.
Final publication and post-merge integration identities are recorded in the
sealed run result; qualification of the two earlier modules remains distinct.

Retained harness mistakes are not accepted evidence: the first protocol-wait
failure, early module checks without admission (subsequently rerun admitted),
an admission-helper output-directory error, and the first snapshot fixture
which completed before its requested batch. That snapshot scope is closed;
the fresh fixture holds a real finite self WaitForInputIdle on a created queue
to span the save point. Admission WAIT/cancellation creates no runtime scope.
An initial supplemental snapshot-codec test also used objects from a different
VM realm; the fixture was corrected to exercise the installed capture/restore
code in the codec's realm. This was not a guest/runtime failure.

Source recovery is through the own-path Git commit and its normal merge,
not a source-tree archive. The run retains compiler facts, relevant dirty
patches, new-file patches, executed/served hashes, unique authored PEs and
WASNAPs, receipts and a re-read artifact manifest. No final performance claim,
original-game qualification, CI result or real Windows parity is made.
