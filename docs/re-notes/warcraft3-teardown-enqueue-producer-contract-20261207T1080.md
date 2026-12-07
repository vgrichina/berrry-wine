# Warcraft III: actual teardown enqueue caller and remaining decision boundary

Run: `scratch/runs/warcraft3-teardown-enqueue-producer-contract-20261207T1080/`.
Follow-up to [the selected handler receipt](warcraft3-selected-frame-handler-failed-operation-20261207T1044.md).
Original-game inspection and ordinary guest input are Windows 98 emulator compatibility engineering only.

The first selected enqueue is now observed: **Game `6f4e38aa` calls the endpoint-close contract through `6f428822`, EXE ordinal 451 / `418a70`, and the actual tail sites `417010 → 416ed0` enqueue the endpoint pair.** The previously registered callbacks execute later. The operation or API contract responsible for the Prologue request error remains unproved. No emulator source changed.

## Native qualification before the single original

NEW `native-v3` qualifies the root, nested root, tail transfer, child completion, actual import callsite-to-return, conditional branch and endpoint/list observations on an independently authored native PE. Both main and cooperative execution run known paired-positive, missing-peer and flagged-negative cases. Independent final PE bytes, six guest result slots `[2,0,2,2,0,0]`, enqueue count exactly twice the suite count, and teardown count exactly six times the suite count are checked. Fresh and strict-restored scopes each produce 132 records, two root pairs, 30 nested/tail sites and 384 instruction callbacks. All selected calls complete, pending/loss arrays are empty, and observers retire.

The exact mode is **`native_store_arm(1,2,0,0,1000000)`**, with instruction trace enabled only during active selected roots, for both native and original. Intercepted APIs qualify at the actual callsite and completed return; there is no fictitious instruction entry into an intercepted function. The native gate also qualifies every serialized query/input/PNG/atomic-reader/save/restore family, including the actual Prologue coordinates and 120/2 hold/release, guest dequeue and DispatchMessage edges, eight decoded and personally viewed PNGs, partial/final/duplicate/malformed atomic-reader cases, save/continue/later-save, and all 19 parts plus full 512 MiB / two banks × 4411 globals before STEP.

Historical task-local qualification failures remain unchanged. `native-v1` shares endpoint data across yielding Sleep(0), so its interleaved results fail independence. NEW `native-v2` uses a nonyielding actual GetWindowTextA completion, but its synthetic consumer overwrites EAX and nested-root specs admit extra standalone fixture roots. NEW `native-v3` preserves producer EAX and limits those fixture child sites to active suites. All six earlier fixture guests quit normally; the two failed qualification controllers close with exit 1 before any original. An initial offline disassembler-spacing failure and an offline reviewer entry/return-stack mistake are also retained. No closed runtime endpoint was retried.

## Actual enqueue and callbacks

The sole original uses the exact DIRECT0500 S1595 selector SHA-256 `1600571e8e875ae2922a5c9740a06a2863f2cb2e20faf891ea2eb8c9c8afe60b`, module `ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`, immutable 148 runtime inputs, reconstructed 153 compiler inputs, 12 media files and exact 0564 argv. Full 512 MiB, 12 banks × 4411 globals and all 19 parts match after host restore before STEP. A fresh personally reviewed selector PNG admits one Prologue click `(433,155)`, hold 120, release 2, followed by 150 neutral advances. Final S1867: 272 advances, one choice, two original PNGs; the request-error dialog remains undismissed. No diagnostic save or additional original was used.

The original retains 107 records, five completed root invocations, 12 nested/tail sites, 33 completed child calls and 19 actual branch outcomes, with 8534 instruction callbacks. Code verification compares captured root/site/child/callsite/branch bytes with relocated original PE images. No loss, pending root/child/branch or armed observer remains; the record cap is not reached.

The first root, token 1 in `coop-3`, enters EXE `418a70` with endpoint `0f9600b0`, reciprocal peer `0f8f00b0`, owner `0dc500b0`, and actual return PC **Game `6f4e38af`**. Verified caller bytes identify the call at **`6f4e38aa`**. The frame chain continues through EXE `440c4b`, `43da11`, `43d79a`; entry into the preceding Game function itself was outside selection.

Within this invocation:

- Actual `418a72` takes the nonnull arm. Nested/tail root observations land at `417010` and `416ed0` with the same endpoint and return chain.
- `416ed9` falls through with peer `0f8f00b0`. `416f0b` and `416f49` both fall through with byte flags zero.
- `416f18 → 419a70` enqueues peer `0f8f00b0`, then `416f56 → 419a70` enqueues endpoint `0f9600b0`. Both use ECX `0dc50108 = owner+58` and arguments `(endpoint,2,0)`, and both complete with cleanup 12. Returned EAX values are the actual intrusive nodes `0f8f011c` and `0f96011c`.
- The list descriptor retains offset `6c`. Its tail changes from sentinel `0dc5010c` to `0f8f011c`, then `0f96011c`; the second call's before state exactly equals the first call's after state. The second endpoint's node links to the first node. These are paired endpoint/list observations within token 1.
- EnterCriticalSection and LeaveCriticalSection callsites complete around the operation; SetEvent completes with 1. The enclosing contract returns 2. Those observations establish neither a failing Win32 API nor a timer defect.

Subsequent EXE `416620` entries in `coop-7` have ECX `0f8f00b0` and `0f9600b0`, owner `0dc500b0`, peer zero, and actual caller `4153ed` / return `4153f2`. Their nested `416ed0` calls take `416ed9 → 416f85`, the no-peer path. The earlier paired enqueue is proved within token 1; later worker teardown matches the raw addresses and owner. **No allocation lifetime lease spans those separate invocations**, so this is not a claim that pointer equality alone proves cross-invocation identity or linkage to an older serializer allocation.

Registered callback A, Game `6f4d13a0`, enters later through EXE return `440c4b` and returns 1. Its `13a7` branch takes `13b2` and its three selected children complete. Callback B, Game `6f4d13e0`, also enters through `440c4b` and returns 1. Its identifier query completes with 1; `1415` takes `1477` with ESI zero, skipping its endpoint loop. Therefore the proposed `13e0:1463` chain is not the first enqueue producer in this observation. Several completed game-export thunks return zero; their return contracts were not independently proved to mean failure and are not labeled failed APIs.

## Exact next unresolved boundary

Select **Game `6f4e37a0`**, whose retained static body contains the actually observed caller **`6f4e38aa`**. Observe the actual conditions leading to that call:

- `3852 → 6f007614` / EXE ordinal 372 / GetTickCount completion, actual EDI tick and ESI `+124` deadline;
- branches `3864`, `386c`, `3880`, `3887`, `3890`, `389f`, with actual ESI `+e8`, `+100`, `+124` values;
- conditional child `3898 → 6f4c3b20`, its 16-byte comparison input and actual completion;
- `38aa` call/return with the endpoint obtained from the actual owner record, scoped to a proved invocation/lifetime.

These earlier branch decisions and completions were **UNOBSERVED**. Static context suggests a scheduled/deadline decision; it does not prove a clock, timer, worker or API failure. Helper `6f4c3b20` is a comparison routine, not a failed API merely because a result may be zero. Peer `6f4dee30` remains unobserved. A future original requires separate authorization and fresh native qualification; this task exhausted its single original.

## Closure and recovery

All seven fixture/original guests quit normally with physical inputs up and input queue zero. Detached controllers, supervisors, children and watchers joined; both streams reached EOF, gzip finish and fsync. Every admission released its single weighted slot, after a finite 900-second queue and without preemption; Heroes III priority was preserved. No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null. CPU/FPS are null because no valid performance measurement was taken.

`producer-contract.json`, `actual-summary.json`, `captured-code-verification.json`, `postflight.json` and `all-scope-closure.json` retain the checks. `recovery.json` records exact Git bases and relevant binary patches, immutable runtime/module/compiler/media hashes, direct selector argv, task-owned new-file patches and inherited synthetic generator recipes. All three fixture byte rebuilds and owned-input patch reconstruction are checked in NEW offline directories. Git is the source archive; no source-tree/media copy was created. Frozen LF20320/UT input producers, RF0948 rejected actions and their parts, foreign WIP, and old runs remain unchanged. No Wine, Python, workers, worktrees, guest writes, forced calls, timing clamps or heavy capture/profile/benchmark writes were used. `result.json` is written last after publication and closure verification.
