# Warcraft III: selected F7/1d handler decisions and teardown boundary

Run: `scratch/runs/warcraft3-selected-frame-handler-failed-operation-20261207T1044/`.
Follow-up to [the selected parser/handler receipt](warcraft3-live-parser-selected-handler-contract-20261207T1012.md).
Original-game inspection and ordinary guest input here are Windows 98 emulator compatibility engineering only.

The actual selected `Game!6f4d4160` invocation follows its success path. Its allocation completes with a non-null result, it registers a continuation, and it returns protocol value 2. The enclosing dispatch consumer accepts result 1 and all 24 bytes. No failed operation or unsupported emulator API contract is proved. The visible request error and subsequent endpoint teardown remain unresolved; no emulator source changed.

## Selected native observation

Before the sole original, a separately authored PE fixture qualified the selected call/return, conditional-branch, dynamic-dispatch and import-completion contracts, using **the same instruction mode** `native_store_arm(1,2,0,0,1000000)`. Diagnostic selection is scoped to active roots and retired afterward. This is not a block-only qualification. Fresh and strict-restored fixture scopes each produced 164 records, 32 pairs and 614 instruction callbacks, with independently checked PE bytes, guest counters and eight guest result slots `[1,1,1,2,2,2,1,2]`. Generic child calls qualified cleanup 0/4/12; enclosing parser/callback contracts also qualify 20/24. Intercepted API calls use actual callsite-to-return completion, without requiring a fictitious instruction entry into an intercepted function.

The native gate also qualified every serialized query/input/observer/atomic-reader/save/restore family before the original: actual input dequeue/dispatch, the exact Prologue gesture, eight decoded and personally viewed native PNGs, atomic partial/final/duplicate/malformed handling, save/continue/later-save, and full 512 MiB restoration with all 19 parts before STEP. `native-v2/qualification-review.json` and `fixture-reviewed.json` retain the independent checks.

The first native scope failed because a task-local observer incorrectly required guest instruction entry into intercepted Sleep. That scope closed UNKNOWN before any original; its endpoints and evidence remain closed and unchanged. The ordinary task-local correction was qualified in NEW `native-v2`, not by retrying the failed endpoint. Two earlier offline disassembler-format corrections and the incorrect first offline import-name resolution are likewise retained as historical failures. `static-import-resolution-v2.json` is the corrected DLL-qualified resolution; ordinal numbers from another DLL are not EXE exports.

## Actual handler and result consumer

The exact DIRECT0500 S1595 selector and module were reverified, with immutable 148 runtime inputs, reconstructed 153 compiler inputs, 12 media files and the exact 0564 argv. Full 512 MiB, 12 banks × 4411 globals and all 19 snapshot parts matched after host restoration **before STEP**. A fresh reviewed menu PNG selected only Prologue at `(433,155)`, hold 120, release 2; 150 neutral advances followed. Total: 272 advances, one choice, two original PNGs, final S1867. The request-error dialog was not dismissed. No diagnostic save, guest writes, forced calls, timing clamps or protocol rewrites were used.

The scoped original observer produced 196 records, nine paired root invocations, 61 completed child calls and 55 actual conditional-branch outcomes in `coop-7`; no loss, unmatched return or armed observer remains. Captured code verification checks 204 regions against original PE bytes with relocation handling. Static import resolution identifies 26 completed calls through import thunks; a zero count for *directly named API callsites* is not an absence-of-import claim.

The same complete frame `f71d18000100000072550b29000000000100000061000100` is wholly consumed. Parser `6f4d0330` returns 2, callback `6f4d3d30` returns 2, actual table index 0 lands at `6f4d3d7c`, and child `6f4d4160` returns 2 with cleanup 12. These are game protocol values, not Win32 errors.

Selected decisions and completions now narrow the handler itself:

- Decode `6f4ea100` completes; actual equality, identifier and matching-entry branches reach allocation. At `6f4d4278`, Storm ordinal 401 allocation thunk `6f408276` returns `0f6000b0`; the null branch at `4281` falls through.
- Virtual call `44e1` resolves to `6f4cfa00` and returns zero; the subsequent equality branch passes. Zero here is a compared value, not evidence of failure. Virtual `4509` returns `0f5200b0`; string copy `4565` returns 1; list insertion `4578` returns `0f9700c4`; serialization `45c2` returns `1d`.
- Virtual `45f0` resolves to `6f4cfc50`, whose verified body is just `ret 0x1c`. Its inherited EAX `00aa4c68` is not a status contract.
- Actual success child `6f4d1350` completes with 1. Its GetTickCount thunk completes with `290c78d3`. Registration at `1377`, through EXE ordinal 178 / `43b390`, returns 3, with callbacks `6f4d13a0` and `6f4d13e0` and stack arguments `(callbackB,100,0)`. Data attachment at `1395`, through EXE ordinal 192 / `43b800`, returns 1 for handle 3, type `13`, four-byte identifier 1. No unselected leaf instruction or asynchronous callback execution is inferred from these completed thunks.
- Branch `4668` takes `4675`, skipping the rejection finalization. Outer type-1 callback returns 1. EXE `416cd8 -> 416800` completes with 1; `416cdf` takes `416cf1`, and `416cf6` takes `416d31` after all 24 bytes. This invocation does not take that consumer's zero-result disconnect arm.

Both endpoints subsequently enter EXE `416620` from `4153ed`, returning to `4153f2`: `0f8f00b0` and `0f9600b0`, shared owner `0dc500b0`, vtable `004456d8`. The producer that placed them on the teardown list was not selected. Peer `6f4dee30` remains UNOBSERVED. Sampled registers, stack words and buffer bytes are invocation-local observations, never a lifetime lease or proof of linkage to an older serializer allocation.

## Exact next boundary

Select **EXE `416ed0`**, particularly calls **`416f18` and `416f56 -> 419a70`**, with endpoint/peer/owner identities, caller chain, the `416ed9`, `416f0b`, `416f49` branch outcomes, and owner `+58` list state before and after the call. Associate the first actual enqueue with the subsequent `416620` teardown endpoint.

This boundary comes from retained static context, not another original: the actually registered `Game!6f4d13e0` callback can call `6f428822` at `1463`; that imports EXE ordinal 451 / `418a70`, which dispatches endpoint vtable `+24`. The captured endpoint vtable contains `+24 = 417010` and `+0c = 416ed0`. Static `417010` takes the owner's critical section and tailcalls `+0c`; `416ed0` unlinks the pair and conditionally inserts both endpoints into owner `+58` through the two calls above. Worker `4152a1` moves that list to the local teardown list. **This candidate producer/callback chain was not observed executing; causality is unproved.** `static-next-boundary.json` retains exact PE context, observed vtable identities and the future selection contract. A future original needs separate authorization and independent native qualification; this task used its one original.

## Closure and recovery

The two final native scopes and sole original all quit normally with physical inputs up and queue zero. Detached controller, supervisors, children and watchers joined; both streams reached EOF, gzip finish and fsync; the single weighted slot was released. The failed first native scope is reported separately, not counted as normal quit: its failure followed a synthetic mouse-down, so release/queue completion was not established before the process died; no stale endpoint was contacted. Native-v2 runtime-supervisor minimum free space was 7,904,112,640 bytes. No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null. CPU/FPS are null because no valid performance measurement was taken.

`recovery.json` gives the exact Git bases, relevant patches, immutable runtime/module/compiler/media hashes, original selector/argv and recursively retained synthetic generator recipes. Fixture byte reconstruction and owned-input patch reconstruction are checked offline in NEW directories; no broad source-tree/media copy or runtime retry is involved. Evidence remains ignored; only this unique note is committed. Frozen LF20320 producers, rejected actions and their parts, foreign WIP, and historical failures remain untouched. No Wine, Python, workers, worktrees, heavy captures, profiles or benchmarks were used. `result.json` is sealed last after publication and closure verification.
