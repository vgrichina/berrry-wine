# Cursor API fixture context repair (10464, 2026-12-20)

Synthetic emulated Windows ClipCursor/SetCursor APIs only. No real OS input
capture, Wine, game, desktop/browser launch, worker agent or external box.
Only the two existing cursor fixtures and this note were edited. Capture
10456 fixtures/note and all other peer WIP remain unadopted and unchanged.

## Cause and repair

Both full originals failed against canonical normal module
9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11:

```text
TypeError: Cannot set properties of undefined (setting 'kernelHandleInformation')
    at WineAssembly.getImports (evalmachine.<anonymous>:3119:43)
    at beforeInstantiate (/home/user/wine-assembly/test/test-clipcursor-api-batch.js:28:32)
    at bootRenderHarness (/home/user/wine-assembly/test/render-helper.js:127:32)
    at module.exports.<computed> (/home/user/wine-assembly/test/render-helper.js:256:47)
    at actor (/home/user/wine-assembly/test/test-clipcursor-api-batch.js:22:17)
    at main (/home/user/wine-assembly/test/test-clipcursor-api-batch.js:226:43)
    at /home/user/wine-assembly/test/test-clipcursor-api-batch.js:278:327
    at Object.<anonymous> (/home/user/wine-assembly/test/test-clipcursor-api-batch.js:278:474)
    at Module._compile (node:internal/modules/cjs/loader:1521:14)
    at Module._extensions..js (node:internal/modules/cjs/loader:1623:10)

TypeError: Cannot set properties of undefined (setting 'kernelHandleInformation')
    at WineAssembly.getImports (evalmachine.<anonymous>:3119:43)
    at actor (/home/user/wine-assembly/test/test-setcursor-api-batch.js:59:28)
    at main (/home/user/wine-assembly/test/test-setcursor-api-batch.js:169:19)
    at /home/user/wine-assembly/test/test-setcursor-api-batch.js:295:9
    at Object.<anonymous> (/home/user/wine-assembly/test/test-setcursor-api-batch.js:297:3)
    at Module._compile (node:internal/modules/cjs/loader:1521:14)
    at Module._extensions..js (node:internal/modules/cjs/loader:1623:10)
    at Module.load (node:internal/modules/cjs/loader:1266:32)
    at Module._load (node:internal/modules/cjs/loader:1091:12)
    at Function.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:164:12)
```

Detached imports retain the main service context; they do not initialize it.
The repaired fixtures initialize the actual memory/loaded instance and guest
PID, call main getImports, install maintained ThreadManager with its real
primary-thread handle table, then request detached imports bound to the
executing instance. Constructor publication matches the guest PID; auxiliary
actors share the process lifetime and memory while keeping their own instance.
Unknown and closed handles are rejected, and an actual primary alias exercises
reference flags and durable-record identity. No kernelHandleInformation stub,
dummy handle, mock cursor function, constructor bypass or disabled callback.

Cleanup uses real Stop. ClipCursor auxiliary cleanup preserves the owner;
retained imports refuse a nonempty authored event after retirement. SetCursor
uses the production Win98Renderer and canvas implementation, retaining the
original initial CSS. An intermediate canvas-only renderer failed in real Stop
at Object.values(renderer.windows); the complete renderer fixes that setup
failure. Retained main/auxiliary dequeue imports are checked after real Stop.
No production defect was established and no production file was edited.

All original assertion-bearing lines are retained verbatim: ClipCursor 77,
SetCursor 54. All original cursor/clip rectangles, prior handles, resource
images, numeric-slot reuse, TIDs 1..16, batch, ownership, reentry, actual Worker,
ABI, registers, stack frames and code/allocation canaries remain intact.

## Validation

Base HEAD aec78a900e4a098c8d1aff74d17742e124d7c2e9; Node v20.20.2.
No mode restriction was used for either full fixture.

| Module | SHA-256 | ClipCursor | SetCursor |
| --- | --- | --- | --- |
| Canonical normal | 9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11 | 2617/0 | 13177/0 |
| Canonical compat | bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69 | 2617/0 | 13177/0 |
| Shared-tree RAM normal candidate | 5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f | 2617/0 | 13177/0 |
| Shared-tree RAM compat candidate | 32f26e2a9007176146f443a225e58646be8d7944a3847995b14525a361d8f41f | 2617/0 | 13177/0 |

Numbers are pass/fail. Canonical commands set WINE_TEST_WASM to the existing
build/wine-assembly.wasm or build/wine-assembly.compat.wasm, then execute each
test/test-{clipcursor,setcursor}-api-batch.js. RAM runs compile current shared
sources through compile-src in memory, selecting tailCalls true/false. They
include foreign WIP and are candidates, not rebuilt canonical artifacts.

For each fixture, private CommonJS modules evaluated in RAM caught missing
main initialization at kernelHandleInformation and a reopened retired owner
at retained dequeue (512 versus 0). Wrong public API return controls preserve
the original oracles and corrupt only the returned observation: ClipCursor
reports 234 failures, SetCursor 213. Earlier direct observation corruptions
also failed (219/213); they are weaker controls, not additional production
coverage. All fault processes exited 1 normally; no faults were written.

Passing full neighbors in both canonical modes: SetCursorPos 24810,
SetCapture 3162, ReleaseCapture 4771, SetFocus 6579, SetActiveWindow 7778.
Process retirement and stale-capture retarget passed normal and proper compat
reruns. Their first environment-only selections ignored WINE_TEST_WASM and
ran normal twice; corrected commands use --compat and WA_TEST_WASM respectively.

Passing transport/ownership neighbors: actual Worker RPC input publication
(pending/foreign-capture/failure), local idle polling, Worker API batching,
keyboard process ownership, focus seed and five transition groups, browser
Worker focus, ClipCursor mapping (402 public calls, 225 controls, 1290 splits),
GetCursorPos signed coordinates (16 literals), renderer cursor transitions
(8 existing mock guest/dispatch cases with real renderer helpers).

Additional neighbors: GetCursor/ShowCursor per-thread state passes. Actual
Worker ClipCursor publication passes 22 cases against identical cooperative
observations, including signed input, ABI/FIFO/owner binding and intentionally
failed render-transport controls. These are existing RAM harnesses, not
canonical module runs. The separate immediate-confinement fixture exits 1
with 114 failures: negative SetCursorPos expectations conflict with observed
screen clamping (for example -27,5 becomes 0,5). It imports neither repaired
fixture; its assertions and production dependencies were not edited here.
That failure is recorded, not claimed green or adopted. Its process exited
and no failed scope or stale endpoint was reused.

Syntax, no-Python, tracked-test scratch dependencies and scoped whitespace
checks pass. Discovery validates 3834 tests; both repaired existing .js files
remain in the unit tier. No new standalone test/helper framework was needed.

## Resource and publication limits

The task and recent board establish /home below the 1.5 GB floor; no capacity
poll, cleanup, reservation or pending proposal was executed. Only RAM focused
checks and tiny text edits were performed. No full build, Node24 locked build,
commit, pull or push was attempted or claimed. The two fixture edits and this
note remain uncommitted pending safe headroom and applicable publication checks.

Conditional destination is
scratch/runs/cursor-api-fixture-context-10464-20261220/result.json. The run
directory/result were verified absent and were not allocated below the floor.
Stacks, test receipts, exact own Git/new-note patches and relevant unadopted
dependency diffs are retained in this session; no disk evidence is fabricated.
All foreign originals, holds, donors, recovery maps and UT proofs are preserved.
No source view, persistent module copy, temporary file, Python or deployment.
Box ID/state/expiry/stop receipt: null/null/null/null (none created).
