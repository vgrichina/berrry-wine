# Owning CLI readiness 5952

This fixes the controller startup ordering demonstrated in 5944: its first
state request preceded the CLI listening event and failed with ECONNREFUSED.
The retained 5932 green housing previews and the explicit 5944 correction
remain unchanged. This is Windows 98 emulator guest UI/input compatibility
work; read-only guest observation only learns emulator requirements.

`tools/cli-control-ready.cjs` reserves one fresh ephemeral loopback port and
spawns one child immediately after releasing that reservation. Every command
awaits the exact complete listening line from that child's stdout. Before
admission and each HTTP request it checks the child's PID/start token, parent,
process group and exact owning listener inode. A conflicting binder cannot
qualify readiness. There is no endpoint reuse, port retry or command replay.
The caller/native supervisor retains cleanup ownership.

Startup, commands, stdout lines and response bodies have finite bounds.
Cancellation, early exit/EOF, wrong/duplicate readiness and identity loss
preserve the first failure and fence subsequent commands. This is a narrow
HTTP helper; the existing stdin framing and native output reservation helpers
retain their separate roles.

The focused tracked test uses authored child processes only. It demonstrates
literal old-order ECONNREFUSED and gated delayed/immediate commands, early
commands, never-ready, early exit, cancellation, foreign PID/socket, wrong
endpoint, duplicate readiness, partial EOF and oversized stdout. It reads no
run evidence. Node24 locked build and check-load-pe-callers pass. No CI claim.

Evidence is in `scratch/runs/cli-ready-caesar-20261214T5952/`. An actual checked
PE/public CLI gate uses the same controller stack with deliberately delayed
listening. It creates a public window, probes the maintained plain-object
window schema before input, paints a green house through guest GDI, captures
an actual PNG, binds its contour/SHA/batch/pointer, rejects four mismatches,
and exercises ordinary mouse/key down/up. The author personally viewed the
full green-house PNG. Both desktop Workers actually exit and their terminate
promises join; native exit/close/both EOF are recorded separately.

The first authored actual gate assertion incorrectly expected status `visible`
instead of the maintained schema's `available`. Its first error is retained;
normal public quit closed it before a fresh authored scope. This was before
any original launch. The final gate executes the exact maintained helper.

Original gameplay and final publication results are appended after closure.
No Boat box is used: box ID/state/expiry/create/delete/stop receipt/watchdog
are null. No agents, workers, Python, Wine, Chrome, Telegram, remote box or
public deployment are used.
