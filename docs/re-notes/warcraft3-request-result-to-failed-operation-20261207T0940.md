# Warcraft III: local request result and downstream operation boundary

2026-12-07, T121de/T797. Run `scratch/runs/warcraft3-request-result-to-failed-operation-20261207T0940/`.

The requested emulator fix is **not proved**. The sole original still displays “There was an error in handling the request.” The new usable evidence is ten tagged entry/return pairs: both local-pair type-0 dispatchers return 1, and both endpoints later enter teardown from the queue-processing caller. No failing Win32 operation, CPU contract violation, first mission, or allocation-instance linkage is established. No production source changed.

Read-only inspection of original game code and ordinary guest input here are Windows 98 emulator compatibility engineering. This note extends the [0920 producer/store investigation](warcraft3-request-producer-write-and-contract-20261207T0920.md) and [0672 upstream callback investigation](warcraft3-callback-guard-and-status-producer-20261207T0672.md), without changing their evidence or interpreting their DWORD12 as an operating-system error.

## Selected upstream boundary

Static EXE analysis selected the local-pair constructor `00414160`, type-0 dispatcher `00416780`, surrounding `00416b20`, queued-data consumer `00416bc0`, and teardown `00416620` / type-2 dispatcher `004167c0`. Constructor code allocates and constructs two endpoint objects, installs peer links at +68, then calls `00416b20` for each endpoint. `00416b20` calls `00416780`; its zero-return arm calls teardown immediately. The later queue-processing code calls teardown at `004153ed`, returning to `004153f2`.

The sole original produced these matched pairs, all on `coop-7`; tokens are invocation identifiers, **not allocation leases**. ECX addresses identify only this bounded invocation context.

| Token / parent | Entry | ECX | Actual return PC | EAX | Callee stack cleanup |
|---|---|---|---|---|---|
| 1 / none | 00414160 | 0dc500b0 | 004142cf | f069fed7 | 20 |
| 2 / 1 | 00416b20 | 0f8f00b0 | 0041421f | f070fed7 | 0 |
| 3 / 2 | 00416780 | 0f8f00b0 | 00416b2c | 1 | 0 |
| 4 / 1 | 00416b20 | 0f9600b0 | 00414226 | f069fed7 | 0 |
| 5 / 4 | 00416780 | 0f9600b0 | 00416b2c | 1 | 0 |
| 6 / none | 00416bc0 | 0f8f00b0 | 00415379 | 1 | 4 |
| 7 / none | 00416620 | 0f8f00b0 | 004153f2 | 0f8f00b0 | 4 |
| 8 / 7 | 004167c0 | 0f8f00b0 | 00416644 | 0 | 0 |
| 9 / none | 00416620 | 0f9600b0 | 004153f2 | 0f9600b0 | 4 |
| 10 / 9 | 004167c0 | 0f9600b0 | 00416644 | 0 | 0 |

Token 1 receives `[00a3fe30,00a39670,1,0,0]`; these first two values relocate to the historical Game callback addresses `6f4dee30` and `6f4d8670`. Tokens 2–10 see endpoint vtable `004456d8`. Token 1's ECX first word is 6, not an endpoint vtable. Its and tokens 2/4's incidental EAX values are not interpreted as success/status. Token 6 receives `0f9800b0`, but its bytes and allocation/free/reuse lifetime were not captured; return 1 alone does not establish a particular accepted packet or message type. Teardown tokens 7/9 receive argument 1.

The dispatcher returns establish that the enclosing calls returned 1; newly selected inner callback instructions were **not** observed. Static surrounding branches do not substitute for actual branch receipts. The teardown caller is the queue-processing path rather than the immediate callback-rejection return site, but this run does not identify which producer queued it or which earlier operation failed. Address equality with older runs is not buffer continuity. Constructor allocations and subsequent free/reuse history were not observed; no link to the 0920 raw store or earlier packet reader is claimed.

`probe-analysis.json` contains 20 records, ten pairs, 6008 trace callbacks, twelve retired instances, no unmatched calls/API completions, and no recorded loss. `captured-code-verification.json` verifies the captured entry/return code regions and sampled caller bytes against original PE bytes. These samples are all in War3Demo.exe; the verifier also supports Game.dll HIGHLOW relocation, but no Game code sample was observed here. This proves byte identity of those samples, not execution of every instruction in them.

## Observer mode limitation and native negative control

The new authored native v4 qualifies byte/word/DWORD/unchanged/REP-delta3 store observations; direct, virtual+90, absolute-IAT and register-indirect calls; cleanup 0/4/16/20/24/28/32; actual imported Sleep completion; and taken/fallthrough conditional branches on main and cooperative instances. Fresh and fresh-restored scopes each produce 142 records / 40 pairs with independent authored counters and no loss. Serialized query families, atomic reader, physical input, eight decoded/reviewed native PNGs, save/continue/later-save, and full-memory fresh restore pass before the original.

However, the fixture arms native-store mode at its producer root, while the original roots use block tracing alone. Native-store mode exposes instruction boundaries. Block tracing alone does not. Consequently the original has **zero selected call-PC receipts and zero conditional-branch receipts**. Its interior event coverage was not actually qualified by the store-enabled fixture. Missing events do not prove nonexecution. The ten root-entry/actual-return pairs remain directly recorded and independently supported by native root/return oracles.

A separate NEW `native-mode-control` synthetic fixture, with original-stage code structurally unreachable, mirrors block-only mode. Both fresh/restored scopes return producer EAX61 on main and coop-1, with 60 pairs, no loss, no unmatched calls, and normal quit. They see only call PC `00403b81` (eight selections), versus ten distinct call PCs and 40 selections in each store-enabled fixture, and no branches versus four branch receipts. This establishes incomplete block-only coverage; it is not evidence that omitted instructions did not execute. `observer-mode-control.json` records the comparison. The first offline control checker incorrectly expected zero block-boundary calls and failed; its script remains intact, and `check-mode-control-v2.cjs` corrects only the offline assertion. No runtime was retried.

Earlier task-local fixture histories remain unchanged: v1 absolute-IAT decoding loss; v2 incomplete API/register-call qualification; v3 restored root/child selection gap. Each closed its two guest scopes with normal quit, both EOF/gzip finish/fsync, outer controller exit 1, and no original. v4 and the negative control each close normally with controller exit 0. No automatic-review rejection occurred in this task.

## Specific downstream consumer selected statically

`Game!6f4d8670` type-1 path looks up a connection and at `6f4d876c` calls `6f4d0330` with six stack arguments, including callback `6f4d3d30` and trailing 1. It compares the parser result with 2 and converts equality to its boolean return. This is a more specific downstream boundary than another DWORD12 producer census.

`6f4d0330` checks header byte F7, obtains the following message byte and 16-bit length, accepts lengths from 4 through 4095, handles partial frames, and calls the supplied callback at `6f4d03db` or `6f4d048a` with connection reference, message type, payload pointer, payload length and continuation-callback pointer. Static return 1 occurs on bad header/length, while 2 also occurs on partial/incomplete processing. Neither number is assumed to be Win32 status. These code paths are static findings, **not observed parser results** in this original.

`6f4d3d30` checks connection +50, dispatches the low message byte in range 1d..46 via table `6f4d3fe8`, and routes to concrete per-message handlers. The retained 42-entry table and source-aligned disassembly are in `static-dispatch.json`; the table bytes are data, not executable instructions. The original does not establish its actual message byte or selected handler. The next justified live boundary is parser entry/return plus the selected dispatch target and handler result, with actual mode-matched native branch qualification first. If linking packet bytes to the earlier serializer, allocation/free/reuse lifecycle must also be observed. No additional original is authorized or attempted by this task.

## Original route, closure and recovery

The immutable 0564 argv/runtime and DIRECT0500 S1595 are retained: snapshot SHA256 `1600571e8e875ae2922a5c9740a06a2863f2cb2e20faf891ea2eb8c9c8afe60b`; module `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`. Preflight verifies 153 compiler inputs, twelve media files and immutable148 runtime reconstruction from Git+patch before fixtures; foreign Perf0928 `test/run.js` is read-only. Original restore verifies all 512 MiB, twelve banks ×4411 globals, and all nineteen parts before STEP.

The only reviewed choice is Prologue `(433,155)`, hold120/release2/neutral150: 272 advances, one choice, two decoded/personally viewed 640×480 PNGs, final batch1867. No dismiss/Diag, guest writes, forced calls, original save, extra restore or second original. The actual error remains visible in `native-v4/original/actual-prologue-response.png`.

`postflight.json` verifies eleven normal guest quits, all 32 sampled owned runtime/controller/watch PIDs absent, physical inputs up, queues zero, both stream EOF/gzip finish/fsync and slot release. Detached owned controllers survived foreground return and had independent finite custody. All admissions used one weighted slot, finite900-second queue, no preemption; minimum sampled /home free 8,424,140,800 bytes. No heavy capture/profile/benchmark writes, no external box, no Wine/Python/agents/worktrees. CPU/FPS are null because no valid performance measurement was made. Box ID/state/expiry/create/delete/stop receipt are all null.

Recovery: `recovery.json` gives exact Git bases, relevant binary patches, immutable runtime/module/compiler/media hashes, original snapshot dependency and argv, owned new-file patch and verified fixture-generator reconstruction. It contains no source-tree snapshot or media copy. Rebuild fixtures only into a NEW directory; never contact any closed endpoint. `selector-recovery-command.json` is a recipe for a future separately authorized controller, not an instruction to reopen this run. Evidence and per-game entry are ignored; only this unique note is committed. Result is sealed last after publication and child closure. No source fix, API/CPU defect or mission claim.
