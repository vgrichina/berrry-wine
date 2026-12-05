# AoE I scenario capture: desktop enumeration bottleneck, 2026-12-05

Evidence: `scratch/runs/aoe-current-scenario-gameplay-20261205T195040/`.
The requested useful new unit response and representative 8–12 guest second
canonical replay were **not achieved**. Two normal S6402 restores displayed the
settlement; neither first two-batch control request completed before deliberate
scope termination. Their completion stays UNKNOWN. No selected-unit movement,
new food delivery, strict FULL endpoint qualification, CPU result or quiet box
is claimed. This is guest input/rendering compatibility engineering inside the
Windows 98 emulator, not real input capture or security research.

## Retained route and concrete capture blocker

The strongest retained normally restored route found was AoE I Homelands
S6402, `scratch/runs/aoe1-progress-20261205T0326/progress.wasnap`, SHA256
`70b9f5d420116f6f49c0d061ec759515d63e707224ea65f3c8adc89fc71eda5c`.
The exact retained module is
`scratch/runs/20261204-aoe1-bounded-granary/current.wasm`, SHA256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All 136 original input pins and the maintained normal recipe fingerprint
matched. App aoe1, 640×480, 200000-block batches, batch clock, 50ms tick,
Node v20.20.2 and cooperative instances were retained. No fresh media inventory,
boot route, download or Wine oracle was used.

The first recording used heavy synchronization. After its first two-batch ACK
remained pending for over 100 seconds, this worker explicitly signalled its own
native supervisor. It escalated TERM to KILL after the configured grace period;
this is an interrupted run, not normal quit or an emulator crash diagnosis.

The distinct second attempt used a startup `--snapshot-save=6402:...` and
bounded scanning. All nonzero checkpoint 64KiB chunks (1066, 66.625MiB)
seeded import coverage. Exact-module facts supplied the host scratch/GPU export
bounds plus endpoint-proven allocation coverage. Probes were disabled, so only
an eventual strict FULL replay could accept these experimental bounds. No such
acceptance occurred. This checkpoint actually saved at6402, matching WARP SNAP;
the later ordinary control-save fixture instead saved at11 after a request at10.

The second partial WARP, parsed read-only with its exact generated snapshot
module signature/fingerprint, contains MARK6402 and MARK6403 and **1,367,713
`wnd_lookup_slot` export calls**, alongside5322 `foreground_window` imports.
It has no END and only the original start globals boundary. The last event is
partial. This demonstrates some recorded execution, not completion of the
pending two-batch request or delivery of the queued MOVE.

There is a specific maintained source explanation: `lib/process-desktop.js`
wraps `foreground_window` with `this.snapshot().foreground`; `snapshot()` calls
`publish()`, which calls `rows()` before checking its resulting signature.
`rows()` enumerates257 `wnd_lookup_slot` entries per memory. In ranges mode,
`tools/wasm-replay/record.js` synchronizes every export, including these lookup
calls. The observed count is consistent with that enumeration per foreground
query. The expensive recorded call/scan fanout is a concrete capture-runner
blocker; this evidence does not establish a guest gameplay compatibility defect.
No peer-owned desktop, host-window, renderer or recorder source was modified.

## One bounded helper repair

The maintained `tools/aoe1-bounded-controller.cjs` previously defaulted to16
steps per ACK and accepted up to32. It now defaults to5 and rejects anything
over5 before sending a command, enforcing the current owner contract. Its
absolute stage deadline, exact batch liveness checks and refusal to retry failed
chunks remain. The focused test covers450 retired batches, five-step requests,
nonrenewable deadlines, bad replies, stalled ACK and oversized chunk rejection.
This repair does **not** solve the separate desktop enumeration bottleneck.

`node test/test-aoe1-bounded-controller.cjs` and
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The new build was not
substituted for the retained gameplay module. The ordinary harmless CLI fixture
passed balanced A/down-up pointer input, persistent nonce-tagged requests,
END/writer-FD-closed before quit, exit0 and both EOFs. An earlier fixture failed
before guest allocation because this task's source guard omitted host.js; its
receipt is retained separately. The scratch parser's initial CJS variable-name
syntax error was corrected without contacting a game.

## Limits and recovery

Current maintained launcher source bytes were hashed before launch and compiled
from authenticated in-memory buffers; source pins, Git commits, tracked binary
diffs and untracked new-file patches retain recovery. This is not a proof of
the predecessor's actually loaded shared JS stability, which remains UNKNOWN.
Worker/package bytes were not independently frozen; no complete immutable
launcher qualification is claimed. No canonical recipe or historical capture
was overwritten, and no rejected scope was retried.

Exactly two fresh game scopes used global weighted slot1 admission180s,
runtime600s and an independent total778s controller ceiling, with a1.56GB disk
guard. Both were explicitly closed by this worker; all recorded owned process
identities are absent, pipe EOFs and no tracked leaks are recorded. No further
scope was launched or stale endpoint contacted. Native receipt roots do not
prove closure of an unobserved fork; cleanup-audit.json states its limits.
CPU and box ID/state/expiry/stop receipt are null. RECOVERY.md, checksums and
result.json retain exact paths and exclusions; result.json is written last.

Desktop socket-directory cleanup is UNKNOWN: the killed runs did not record
their generated `/tmp/wine-desktop-*` path binding. Two timestamp candidates
remain unassigned and were not removed. There is no live owned process, but
this is a filesystem cleanup limitation, not a fully proven root cleanup.
