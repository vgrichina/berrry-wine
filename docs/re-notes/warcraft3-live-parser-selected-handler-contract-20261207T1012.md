# Warcraft III: actual frame parser and selected message handler

2026-12-07, T121de/T797. Run `scratch/runs/warcraft3-live-parser-selected-handler-contract-20261207T1012/`.

The requested failing operation and emulator fix remain **unproved**. The new live evidence identifies a complete **F7/1d, 24-byte frame**, parser result **2**, actual dispatch to **Game!6f4d4160**, and handler result **2**. The parser consumes all 24 bytes. This invocation does not demonstrate a parser or selected-handler rejection. The original still displays “There was an error in handling the request.” No production source changed, and no mission or performance improvement is claimed.

Original binary inspection and ordinary guest input here are Windows 98 emulator compatibility engineering. This extends the [0940 request-result investigation](warcraft3-request-result-to-failed-operation-20261207T0940.md) and its mode-control correction, without revising historical failures or linking raw pointers across allocation instances.

## Actual frame and handler

All nine matched pairs are on `coop-7`. The root label `type1Boundary` in the report names the connection callback function; its actual event arguments include types 0, 1 and 2. Tokens identify invocations, not allocation leases.

| Token / parent | Function, preferred address | Actual return PC | EAX | Stack cleanup |
|---|---|---|---|---|
| 1 / none | Game6f4d8670, event 0 | 004167af | 1 | 28 |
| 2 / none | EXE00416bc0 queue consumer | 00415379 | 1 | 4 |
| 3 / 2 | Game6f4d8670, event 1 | 0041683b | 1 | 28 |
| 4 / 3 | Game6f4d0330 parser | 00a39771 | 2 | 24 |
| 5 / 4 | Game6f4d3d30 message callback | 00a3148d | 2 | 20 |
| 6 / 5 | Game6f4d4160 selected handler | 00a34d8a | 2 | 12 |
| 7 / none | EXE00416620 teardown | 004153f2 | 0f8f00b0 | 4 |
| 8 / 7 | Game6f4d8670, event 2 | 004167ef | 0 | 28 |
| 9 / none | EXE00416620 teardown | 004153f2 | 0f9600b0 | 4 |

Parser token 4 receives connection-reference `7d9dff38`, fresh buffer `0f9800cc`, available length 24, consumed-count pointer `7d9dff88`, callback `00a34d30`, and trailing 1. Its bounded entry bytes are:

```text
f7 1d 18 00 01 00 00 00 72 55 0b 29 00 00 00 00
01 00 00 00 61 00 01 00
```

The referenced connection is `0f9700b0`; consumed count changes from 0 to 24 within this invocation. Five actual parser branch receipts take the full-frame path: available header, F7 header match, length at least 4, length below 4096, and enough available bytes. The callback receives the exact 20 bytes following the header. Its raw message argument is `0600181d`; the dispatcher uses the low byte **1d**, not the entire DWORD. Actual instruction `6f4d3d61` selects table index 0 and lands at `6f4d3d7c`. The actual direct call at `6f4d3d85` then enters handler `6f4d4160`, with arguments `[0f9700b0,0f9800d0,00000014]`. Handler, callback and parser each return 2. A later actual parser branch reaches the incomplete/empty-remainder arm after this full frame has been consumed.

These are game protocol results, not Win32 error codes. The evidence does not establish a failing API or concrete failed Prologue operation. No imported operation inside the original handler was selected by this observer. Its inner branches were also not selected; captured function bytes and total instruction-callback counts do not prove execution of those individual instructions. The later teardown calls are directly paired, but their queue producer and cause remain unknown. Static worker code places `004153ed` in processing of the local teardown list. Static peer callback `6f4dee30` is a possible further boundary; it was not selected here, and this run makes no nonexecution inference about it.

`frame-summary.json` verifies the actual header, message, length, payload equality, consumed count, dispatch and returns. `probe-analysis.json` records 27 records, nine pairs, three selected calls, eight actual branch receipts, one dynamic dispatch and 21,089 instruction callbacks, with no pending pair/API completion or recorded loss. `captured-code-verification.json` verifies 35 sampled code regions against original EXE/Game PE bytes, including HIGHLOW relocation for Game.dll. Byte identity does not imply execution of every sampled byte. `static-context.json` retains the selected handler, peer callback and worker-list disassembly as static context only.

No allocation/free/reuse observer is installed or claimed qualified. Fresh frame bytes belong only to parser token 4. Neither matching addresses nor payload values link this frame to the earlier serializer or historical DWORD12.

## Exact observer mode qualified before the original

Both native and original stages use the same scoped instruction mechanism: `native_store_arm(1,2,0,0,1000000)` plus the existing trace range while a matched root is active. The nonempty sentinel range enables instruction observation; the controller does not write guest memory. Every instruction callback checks that diagnostic mode is enabled and not invalidated. Root return and retirement disable both diagnostics. This avoids the prior store-enabled-native versus block-only-original mismatch. The observer/controller/transport are task-local; the qualified transport was reused.

The authored native fixture independently stores eight parser results and suite/parser/callback/handler/nested counters. Final PE bytes and those guest-produced results qualify bad F7 header, length 3, length 4096, a partial header, a partial payload, complete frames, three dynamic message arms, three actual selected handlers, nested function entry/return, and completed imported Sleep calls beneath handlers. Every selected parser conditional is observed taken and falling through on both main and cooperative instances. Fresh and fresh-restored scopes each produce **136 records / 32 pairs**, including three imports per instance, no loss, no unmatched calls, and all instances retired. The eight result slots are `[1,1,1,2,2,2,1,2]`.

All serialized query, ordinary input, atomic reader and PNG families pass before the sole original. Qualification includes 24 actual mouse dequeue/dispatch edges, the exact `(433,155)` hold120/release2 gesture, balanced printable/space input, eight decoded and personally viewed native PNGs, partial/final-once/duplicate/malformed atomic control handling, SAVE/CONTINUE/later SAVE, and full 512 MiB / two banks ×4411 globals / all nineteen parts restored before STEP. No task-local runtime attempt failed. Historical 0940/0920 failures remain unchanged.

## Route, closure and recovery

Before fixtures, preflight verifies all 153 compiler inputs, twelve media hashes, immutable148 runtime reconstruction from Git+patch, the exact 0564 argv, DIRECT0500 S1595 SHA256 `1600571e8e875ae2922a5c9740a06a2863f2cb2e20faf891ea2eb8c9c8afe60b`, and module `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`. Shared Perf0928 `test/run.js` remains read-only. Original restore proves full 512 MiB, twelve banks ×4411 globals and all nineteen parts before the first STEP.

The personally reviewed selector receives exactly one Prologue choice `(433,155)`, hold120/release2, then 150 neutral advances: 272 advances, one choice, two reviewed original PNGs, final batch1867. No dismiss/Diag, guest write, forced call, extra original, original save or additional restore occurs. The response is the request error.

All three guest scopes quit normally with physical inputs up and queue zero. Detached ownership survives foreground return; finite supervision, joined children, both EOFs, gzip finish/fsync and slot release are verified in `postflight.json`. Admission uses one weighted slot, finite900-second queue and no preemption; minimum sampled /home free is 8,232,726,528 bytes. No heavy capture/profile/benchmark writes, external box, Wine, Python, agent spawn, worktree or closed-endpoint retry occurs. Frozen LF20320, protected UT input, RF0948 rejected actions **and parts**, and foreign WIP remain untouched. CPU/FPS/measurement are null. Box ID/state/expiry/create/delete/stop receipt are all null; no box was created.

Concrete recovery is in `recovery.json`: exact Git bases and relevant binary patches, immutable runtime/module/compiler/media identities, selector argv/dependency, inherited generator recovery, verified byte-identical synthetic fixture rebuild, and owned new-input patch. Git remains the source archive; no source-tree or media copy is made. Rebuild only into a NEW task-local fixture directory; never contact completed endpoints. Unique per-game entry: `scratch/perf-suite/warcraft3_demo/live-parser-selected-handler-contract-20261207T1012.json`. Only this note is committed. Result metadata is sealed last after publication and child closure. The requested source fix is not justified by this evidence.
