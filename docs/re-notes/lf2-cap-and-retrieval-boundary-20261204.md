# LF2 retained checkpoint: cap and retrieval boundary, 2026-12-04

**The witness did not admit its requested API trace after restore. Its final
step also ended exactly at the exclusive batch cap, before the next-loop-top
ACK settlement. Neither observation establishes missing guest input support.**
This is guest Windows keyboard/message compatibility for original freeware
LF2 inside the emulator, not real-user input capture. No original-game run,
guest disassembly, browser, download, build, benchmark, worker or Boat was used.
Evidence: `scratch/runs/20261204-lf2-cap-and-retrieval-boundary/`.

## Trace admission precedes any retrieval conclusion

The stable-host witness's `admission.json` and `consumed.ndjson` identify the
runner and snapshot implementation actually used. Six relevant current source
hashes still match that admission, including `test/run.js`, snapshot session,
run wiring, globals serializer, control server and WASM signature reader.
`static-inspection.json` records those identities. This is inspection of that
run's code, rather than an assumption that current HEAD was its loaded build.

The exact retained checkpoint SHA-256 is
`d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`;
the base module is
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
Read-only inspection hashes the whole 5,147,784-byte container, verifies the
META/GLOB chunk hashes and trailer, and decompresses only META/GLOB. It does
not instantiate WASM or decompress/restore guest memory. The retained module's
`set_api_log` export has an existing trap-fence wrapper; following its sole call
resolves the implementation `local.get 0; i32.const 0; i32.ne; global.set`.
That operand identifies the diagnostic flag without assuming a current-source
global index. Its saved value in the single instance is **0** (default is 1).
The checkpoint acquisition command used `--quiet-api` without API tracing.

`lib/snapshot/session.js:restoreFrom` restores all mutable globals, including
this flag. Before restore, `test/run.js:apiLogRequired` sees
`--trace-api=GetMessageA` and `--trace-input-dispatch`, so JS expects logging on;
it does not explicitly set 1 there. After restore, both the startup and
control-load override sites invoke `set_api_log(1)` **only if `apiCounts`**.
That variable requires `--trace-api-counts` or the all-instance handler
histogram. The witness supplied neither. Thus saved logging-off state survives
the restore while the JS trace consumer is enabled. The retained dispatch
logging gate suppresses the API name/exit imports before the JS name filter or
LPMSG decoder can run. Required imports/exports existing was insufficient
trace admission. A wider trace window alone would not correct this gate.

The window itself is not the first missing boundary: `traceGateBatch` is set
at each batch, and 1139/1141 fall inside the requested inclusive 1138..1145
window. The host trace uses separate hooks, so it remains visible with API
logging disabled. The printed `Stats: 4 API calls` cannot serve as coverage:
`apiCount` is restored from the run-loop part, while JS `apiLogOff` remains
false and therefore does not fold the WAT counter into that total.

This is a static cause of unadmitted tracing, **not a tiny runtime reproduction
or a repaired CLI**. There is no post-restore live flag receipt in the old run.
Do not treat zero entries, zero exits or zero dispatch-input records as guest
absence evidence. No production/test files were edited; existing foreign
`test/run.js` WIP remains untouched.

## Host consumption, guest scheduling and cap are distinct

The controller queued S down at 06:35:38.398Z and received its queue ACK at
06:35:38.400Z. The retained host trace then dequeued WM_KEYDOWN at batch1139,
VK83, lParam `0x1f0001`, routing to focus hwnd `0x10001`. S up was queued and
ACKed at 06:35:38.457Z, then dequeued at1141 with WM_KEYUP and lParam
`0xc01f0001`, same focus. These prove host queue consumption/routing through
the poll imports. They do not identify the calling guest API, prove its
positive return/MSG write, dispatch completion, loaded binding or fighter action.

ACKs progress from checkpoint1131 through opening-eight1139, held-two1141 and
release-two1143. This establishes finite guest batch execution around both
edges. There is no scheduler trace identifying a GetMessage call/return, and
the API observer was not admitted. **The first unestablished guest boundary is
which retrieval call consumed the host result and what it returned/wrote.**
The earlier `lf2-getmessage-retrieval-witness` stopped before launch on a host
identity mismatch; it provides no dynamic retrieval evidence to fill this gap.

The final-two command was written at 06:35:38.583Z, requesting1143→1145.
The controller planned8+2+2+2=14 batches and chose `--max-batches=1145`.
The runner's loop condition is `batch < MAX_BATCHES`; batch1145 is not entered.
`finishPreviousControlBatch()` decrements credits/remaining and resolves the
step promise at the **next loop top**, after setting `tickState.batch`. After
executing1144 the runner exits the loop, so the final completion has no seam
at which to settle. The 14 chunk samples and final batches1145 agree with
execution of1131..1144; they do not mean a batch1145 body ran.

Native exit0 was recorded at 06:35:38.656Z; the controller observed that receipt
and retired the endpoint at38.660Z, 77ms after final-two dispatch, well inside
its4000ms ACK deadline. This is cap/settlement ordering, not an expired ACK,
unbalanced key release, wall-time limit, pipe-backpressure finding or rejected
input. Final PNG and quit were never sent. Controller completion remains
incomplete despite normal native exit; its earlier honest UNKNOWN stands.

## Smallest next prerequisite

Before another LF2 run, use one tiny authored guest with a known GetMessageA
call and host key edge, an ordinary quiet snapshot and a frozen restore. Check
logging immediately after restore, then require the selected entry and exit
with copied MSG under `--trace-api=GetMessageA --trace-input-dispatch` **without
counts**. Compare logging-on/off saved flags and paused-trace semantics to
show the active request wins only when appropriate. This isolates the first
failed observer boundary without any LF2 gameplay or broad instrumentation.
It has not been run here; a reproduced defect must be fixed/tested by its owner
with the locked full build before publication.

A separate minimal controller check should request one step ending at an
exclusive cap and determine the intended terminal contract (completed ACK or
explicit rejection). For a future witness on unchanged code, reserve a loop
top beyond the final target, e.g. cap1146 for target1145, and issue PNG/quit
while frozen there: the extra cap admits settlement, not another requested
guest batch. More batches cannot substitute for proving API trace admission.
The original caller/positive-EAX/LPMSG witness, wndproc, binding, attack and
damage all remain UNKNOWN.

Only this note is published. Exact relevant foreign diffs and input hashes
are retained without adoption; no old rejected action was retried. No owned
emulator process or slot exists; box ID/state/expiry/stop receipt are null.
`result.json` is written last after publication and ownership release.
