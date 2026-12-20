# Capture API fixture context repair (10456, 2026-12-20)

These tests exercise emulated Windows SetCapture/ReleaseCapture in authored
synthetic guests. No real OS capture, real user input, Wine reference, original
game, desktop/browser launch, agent worker, or external box was used.

## Reproduced cause

Both unchanged full suites failed at the actor's beforeInstantiate hook with
current shared-tree RAM module
5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f.
The preceding NE portion ran; the PE actor had not been instantiated.

```text
TypeError: Cannot set properties of undefined (setting 'kernelHandleInformation')
    at WineAssembly.getImports (evalmachine.<anonymous>:3119:43)
    at beforeInstantiate (/home/user/wine-assembly/test/test-setcapture-api-batch.js:55:32)
    at bootRenderHarness (/home/user/wine-assembly/test/render-helper.js:127:32)
    at module.exports.<computed> (/home/user/wine-assembly/test/render-helper.js:256:47)
    at actor (/home/user/wine-assembly/test/test-setcapture-api-batch.js:49:17)
    at main (/home/user/wine-assembly/test/test-setcapture-api-batch.js:355:17)
    at async /home/user/wine-assembly/test/test-setcapture-api-batch.js:386:179

TypeError: Cannot set properties of undefined (setting 'kernelHandleInformation')
    at WineAssembly.getImports (evalmachine.<anonymous>:3119:43)
    at beforeInstantiate (/home/user/wine-assembly/test/test-releasecapture-api-batch.js:58:32)
    at bootRenderHarness (/home/user/wine-assembly/test/render-helper.js:127:32)
    at module.exports.<computed> (/home/user/wine-assembly/test/render-helper.js:256:47)
    at actor (/home/user/wine-assembly/test/test-releasecapture-api-batch.js:52:17)
    at main (/home/user/wine-assembly/test/test-releasecapture-api-batch.js:425:17)
    at async /home/user/wine-assembly/test/test-releasecapture-api-batch.js:456:179
```

The fixture constructed a WineAssembly only for renderer dequeue, immediately
called detached getImports, and assigned its instance/memory/PID afterward.
Detached imports retain the main service context; they do not initialize it.
The constructor's process directory also could not follow a later PID overwrite.
Auxiliary actors incorrectly constructed independent process lifetimes.

## Repair and controls

Only the two capture fixtures change. Input forwarding is installed before
instantiation, then armed after loading the synthetic PE or initializing the
auxiliary instance. The real constructor receives the actual guest process
identity; complete main getImports initializes hostCtx/_helpCtx. Maintained
ThreadManager supplies the primary-thread record and real handle table.
Detached dequeue imports receive their actual executing instance and exports.
Auxiliary actors share the owner's host, memory and process lifetime. Cleanup
uses real Stop for the main and preserves the process when an auxiliary ends.

New controls verify constructor publication, main-context/instance retention,
PID/memory identity, actual primary aliases, delegated mutable reference flags,
unknown/closed-handle rejection, and stopped retained imports refusing a
nonempty authored stale input event without consuming it. No kernel service
stub, dummy handle, mock capture handler, callback disabling or constructor
bypass was added. No production defect was established or production file edited.

All original assertion-bearing lines are retained verbatim: SetCapture 90,
ReleaseCapture 118 (lines may contain several assertions). Existing native
controls, old/new HWND, whole-batch counts, callbacks, ownership/reentry,
stdcall frames/registers, code and memory guards remain unchanged.

Six RAM-only negative fixture controls were caught at the intended failures:
for each suite, detached-before-main reproduces the original TypeError;
clearing constructor publication fails its identity assertion; reopening the
retired lifetime admits message 512 and fails the retained-dequeue assertion.
Faults were evaluated using a private CommonJS Module in memory; no test or
production mutation was written to disk.

## Results

Base HEAD: aec78a900e4a098c8d1aff74d17742e124d7c2e9. Node v20.20.2.
Focused runs were serialized within each acquired emulator slot; at most three
slots were held. All subprocesses completed normally, including fault runs
whose expected assertion exits were 1.

| Module | SHA-256 | Full SetCapture | Full ReleaseCapture |
| --- | --- | --- | --- |
| Existing canonical normal | 9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11 | 3162 pass, 0 fail | 4771 pass, 0 fail |
| Existing canonical compat | bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69 | 3162 pass, 0 fail | 4771 pass, 0 fail |
| Current shared-tree RAM normal candidate | 5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f | 3162 pass, 0 fail | 4771 pass, 0 fail |
| Current shared-tree RAM compat candidate | 32f26e2a9007176146f443a225e58646be8d7944a3847995b14525a361d8f41f | 3162 pass, 0 fail | 4771 pass, 0 fail |

Canonical commands: WINE_TEST_WASM=build/wine-assembly[.compat].wasm node
 test/test-{setcapture,releasecapture}-api-batch.js (expand each path, no mode
restriction). RAM normal uses the unchanged default compile-src path; RAM
compat wraps compileSrcWasm to select tailCalls:false in memory. Those
candidates include foreign shared-tree WIP and are not published builds.

Passing neighbors:

- Both canonical modes: SetFocus 6579, SetActiveWindow 7778, GetQueueStatus
  82155; full keyboard process retirement; public stale-capture retarget;
  mouse destroy-then-sibling-capture (48 public calls, guards/ABI/cleanup);
  public foreground/actual Worker TIDs 2..16 and rejoin; actual Worker
  PeekMessage/GetMessage/GetKeyState/GetKeyboardState removal state.
- Held-focus full six groups in normal and compat RAM harness candidates:
  blur/hidden/keyup across ArrowUp, W and Pause, element focus, real auxiliary,
  Stop/relaunch, exact lParam, physical state and valid capture.
- Mouse capture native/guest callback ownership, authoritative actual Worker
  capture transfer/release/retirement/reuse, and native hover public-pump
  --unit controls. These use their existing RAM harness or canonical module;
  no native application/controller integration was launched. Hover unit timing
  output is not a quiet-box performance result.
- Process/pointer/keyboard ownership, queued-only pointer retirement;
  Worker RPC input publication (pending/foreign-capture/failure), idle polling,
  per-slot input event reads, API batching, Worker focus and focus seed with
  transitions, terminal Stop, and capture-receipt unit controls.
- Syntax, scoped whitespace, no-Python, tracked-test scratch dependency checks;
  tier validation 3833 files and both existing capture tests in unit tier.

Observed, not repaired: ClipCursor and SetCursor batch neighbors fail before
assertions with the same detached kernelHandleInformation context error in
both canonical modes. Those files are unowned and unchanged. Initial
GetQueueStatus runs ignored WINE_TEST_WASM and actually used normal RAM
5dd3ed70 twice; both explicit positional canonical reruns passed. Initial
--compat on the Worker removal test is unsupported and ran normal again;
proper WA_TEST_WASM canonical compat rerun passed with bf5cd15f in its receipt.

## Capacity, evidence and publication limits

Initial /home available bytes: 1446846464, below required 1500000000. Only RAM
focused tests and tiny text edits were performed. No capacity polling, cleanup,
reservation or pending capacity proposal was acted on. No full build, Node24
locked build, commit, pull or push was attempted or claimed. Own fixture/note
changes remain uncommitted; safe headroom and applicable publication checks
remain necessary. All foreign changes, holds, originals, donors, recovery maps
and UT proofs remain unadopted and preserved.

Conditional evidence destination:
scratch/runs/capture-api-fixture-context-10456-20261220/result.json.
The run directory and result.json were not allocated below the floor; absence
was checked. Full baseline stacks, actual test receipts, exact own binary Git
diff plus new-note patch and relevant unadopted dependency diffs are retained
in this task's session, not represented as a successful on-disk run archive.
Telegram delivery and ownership release are recorded on the append-only board.
Box ID/state/expiry/stop receipt: null/null/null/null (none created).
