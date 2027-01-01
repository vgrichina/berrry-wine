# SimCity durable bounded-work caller

Run: `scratch/runs/P1-simcity-durable-work-current-gameplay-20270101T0300/`.
The private durable sender passes its controls. The requested fresh game is
**UNRUN**: its scope closes at the stable initial-resource check before any
guest allocation. No dense-city, Save/reload, dirty Exit, Quit or finish result
is claimed. This work concerns original emulated Windows input compatibility.

The [0245 predecessor](simcity-bounded-step-dense-city-20270101.md) remains
CLOSED FAILED/UNKNOWN. Its actual foreground session83559 returned143 after
caller acceptance of300/1500. Its fourth100 completed only at the operator;
that work remains unaccepted. The signal sender and cause remain unknown.
There is no timeout or memory attribution and no old-endpoint request.

## Durable finite job and controls

`durable-work.cjs` admits a work directory once, publishes its immutable plan
atomically with fsync, then starts a detached finite supervisor. The short
submission process returns a handle. Status observers read that same handle;
they do not send commands, restart the sender or infer completion from an
observation deadline. Duplicate admission refuses the existing directory.

The live submission retains the full1500 total,100-batch command bound and
55-second command deadline. The maintained operator, focused Load and input
guards, five-batch inner stepping,100,000-block budget,25ms batch clock and
seed42 remain unchanged. Each command intent is durably recorded before send.
Accepted ACKs require the exact increasing batch and frozen/released state.
The authoritative journal consists of atomically published numbered events;
an fsynced JSONL copy is also retained. Partial, duplicate, stale, out-of-order
or invalid responses never complete the total and are never replayed.

The supervisor watches the actual author, launcher and Root guards. The
sender also watches its actual supervisor. Failure aborts and permanently
cancels the queue/operator before publishing failure evidence. A narrow
optional failure callback in the run-local join helper makes cancellation
precede the join receipt even when the sender is killed directly. Completion
requires the sender's actual successful exit and close, both pipe EOFs and
fsynced output, in addition to the complete accepted total.

Ten real small-child cases pass on Node24.18.1. A real submission process
exits, then a separate status observer exits between ACKs; the same detached
job still completes1500/1500. Duplicate admission and wrong handles refuse.
Duplicate/order/invalid ACKs close permanently. Actual owner, launcher and
Root-guard loss abort. Sender loss and a finite deadline fail closed. The
in-flight test kills the sender after its second command is submitted, then
publishes a genuine fixture operator-only ACK: accepted work stays100 and
completion stays false. Every observed sender join retains actual close,
both EOFs and fsync. Final source hashes are in `durable-tests.json`.

The previous24 bounded-work and6 actual current-caller cases pass again.
Five small-child lock cases prove refusal on each occupied lock without
allocation, release of partially acquired locks, and release after actual
normal/failed child close. The42 focused Load/lifetime/operator and85 earlier
controls are reused with pinned unchanged production caller bodies. These
are ignored run-dependent tests; no tracked test or emulator source changes.

## Current build binding and preallocation refusal

[P0 current0300](p0-current-upstream-scan-build-20270101.md) actually releases
normal FULL with all53 steps and focused functional checks before admission.
Delphi2009's missing fixture and the optional historical optimization control
remain explicitly SKIP. Tested source is `b8f581b23`; published current main
is `e5da98684`, differing only by P0's report. Physical checks bind168 compiler
inputs,196 canonical files and895 extended source files, plus both current
modules and facts. Tail SHA-256 is
`59235635fd9a2e911a4010e036f29dfdd3dfeaf22c8cd23d307f4e902b130b85`;
compatibility is
`36bae26e6772dedde8de6440739cfd99c7d1c662f5a191f641088be8d8b111d2`.
Historical `da57` is not executed or described as current.

All43 original nonmusic assets verify, Music=No. The genuine27,248-byte POWER
input and its earned persisted blob match SHA-256
`98255c96e16d14f8a025885efdf8cdfee692250e9ac54d9a75943e1d2dd6cc7a`.
The proposed original uses a new overlay and no snapshot or old runtime.

Root's conditional authority is
`P1-simcity-durable-work-refill-20270101T0300/task-authority.json`.
The03:10:10 admission observes RAM4,296,237,056 and disk7,825,682,432 bytes.
The parent acquires all three nonblocking emulator locks together. Inside
native supervision, `exclusive-entry.cjs` then requires five stable samples
at RAM>=4.2GB and disk>=6GB before requiring the actual guest owner. This
check throws `exclusive stable initial resource floor` at03:10:12. The failed
sample values were not persisted, so the record does not identify which
resource failed that combined predicate. Native supervision's separate disk
guard records no trigger. No admission floor is reduced and no retry occurs.

`original-owner.cjs` is never entered: there is no actual-start file, CLI
identity, queue, runtime directory, operator, endpoint, writable overlay or
live work job. Original count is0. There is no game execution against either
current module. All gameplay, calendar, construction, Save fsync/readback,
reload, dirty Exit dialogs, CLI absence before finish and normal whole
completion remain unproved for this task.

## Closure and recovery

Native helper and whole parent actually close1/null with both EOFs, fsync,
no watchdog and no forced pipes. Native target exit1/null is leak-free.
The file-only audit verifies all993 execution pins unchanged, all four known
runtime identities absent and all three locks free. No task game temporary
directory was ever created. The board watcher stops through its own stop
file; its self-reported close and separately observed absence are retained,
without claiming an unavailable actual parent wait.

The ignored caller/tests recover from `owned-new-files.patch`; Git archives
this report. Source/module/media pins, exact Git identities and the relevant
binary diff retain recovery without source-tree snapshots. P0 retains the
unique current module pair. Evidence is sealed with `result.json` last.
No API, browser, remote execution, native fixture campaign, music, performance
measurement or test box is used. Box ID/state/expiry/stop receipt are all null.
Ownership is released and this single-task worker stops.
