# Native supervisor termination receipts, 2026-12-05

One bounded production improvement adds receiver OS identity and distinguishes
incoming signal delivery from the supervisor's own termination cause. It does
not identify either historical AoE sender. Node's signal callbacks expose the
signal name, without `si_pid`, `si_uid` or `si_code`; receipts explicitly record
null siginfo and its availability limit. No sender PID is inferred.

Read `CLAUDE.md`, `docs/agent-workflow.md`, `docs/build.md`, the canonical AoE
note, [the predecessor diagnosis](aoe1-signal-20261205T0352.md),
[the sender audit](aoe1-signal-sender-20261205T0402.md), production supervisor,
process helpers and supervisor tests. Original guest controls and lifetime code
serve Windows98 emulator compatibility. This task runs only authored finite
Node fixtures: no emulator, failed-route replay, peer signal, patch or cheat.
Gameplay checkpoints, visual actions and authentic game save/reload therefore
do not apply to this supervisor-only regression.

## Receipt changes

- `receiver` records PID, OS start token, parent PID, process group, session
  where available, boot identity and observation time. OS read errors leave
  explicit null fields and diagnostics without preventing cleanup.
- `targetScope` joins the absolute run path to the detached root PID, its
  captured start token when available, and process group. The receiver is
  distinct from that root; a tool session number is not an OS process ID.
- Every handled incoming TERM/INT/HUP records an `incoming-signal` event with
  a fresh receiver observation, run scope, signal name, unavailable siginfo
  and the prior termination reason, including delivery during cleanup.
- `terminationCause` identifies the first cause: incoming signal, runtime
  deadline, disk guard, post-exit cleanup or cleanup deadline. Terminate and
  outgoing signal events carry this cause. Existing reason strings, command
  status and cleanup behavior remain compatible.

This is prospective correlation evidence. A caller retaining the run path and
OS identities can join its scope to the receipt; external owner cancellation
reasons still require an outer receipt. No new historical attribution follows.

## Validation and preservation

Evidence: `scratch/runs/supervisor-receipts-progress-20261205T0416/`.
`verify.cjs focus` passes `test-native-supervise.js`,
`test-native-supervise-disk.js` and `test-native-supervise-lifetime.cjs`.
The enhanced disk test sends TERM only through its own spawned supervisor
handle after its finite child explicitly reports readiness. That child ignores
TERM, requiring KILL escalation. It also tests incoming TERM after an actual
own-deadline TERM: the delivery is recorded and the deadline remains the cause.
Checks cover receiver PID/start/group/session/boot identity, exact target
correlation, null siginfo, one first cause, actual outer exit137, both pipe EOFs
and no live tracked fixtures. Ordinary exit, deadline, disk guard and post-exit
sweep remain distinct. The existing deterministic PID-reuse test still passes.

`flock /tmp/wine-build.lock bash tools/build.sh` passes. Its existing wall-time
warning reflects shared-box load; all required build gates pass. No performance
claim is made. Focused logs, build log, tested source hashes, relevant binary
diff and the new-note patch retain provenance; Git remains the source archive.

All qualified/open comparison inputs stay in place, including qualified AoE
S6402; no replaced capsule is archived or deleted. Heroes-owned files are
untouched. Task evidence has a 2,000,000-byte cap with 200,000 bytes reserved
for finalization and before-write guards; actual free space stays above 6GB.
The whole 772,000,000-byte batch was already reserved; it is not reserved twice.
No WARP/CPU capture, staging, emulator slots, workers, /dev/shm or boxes are
used. Box ID/state/expiry/stop receipt are all null. Own-path commit is followed
immediately by strict pinned-SSH pull/push; result.json is written last after
publication and resource closure, then ownership is released and work stops.
