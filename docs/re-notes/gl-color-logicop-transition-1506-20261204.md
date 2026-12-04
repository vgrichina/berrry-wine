# Public color logic operation transition (2026-12-04)

Windows 98 emulator rendering compatibility. Production stayed read-only; no
defect reproduced. Earlier 1447 had stopped before authoring. This task adds
`test/test-gl-color-logicop-transition-1506.js`. The 1658 continuation adopted
the released 1506 fixture unchanged, without duplicating tests.

Coverage inspection preceded authoring. `test-gl-logic-operations-native.js`
already checks all sixteen modes, exact integer sources, state, masks, and
overlap, but uses equal RGB channels and selected changed pixels.
`test-gl-logic-operations-frontback-native.js` checks separate destinations and
ordered primitives with equal channels. The 565 suite addresses stored-width
quantization; GPS frame tests compare routes. None is an exact equivalent of
this asymmetric whole-image COPY/XOR/COPY contract. No ambiguity was found.
The implementation history is `gl-full-logic-operations-20261103.md`.

The new test uses one context and a fixed central quad in a 4x2 drawable.
Source bytes are (51,85,119,153), destination bytes (15,30,45,60), and the
literal XOR result is (60,75,90,165). Each frame clears to the same destination;
geometry, current color, viewport, matrices, masks, and buffer remain fixed.
All eight RGBA pixels are literal expectations, including untouched outer
columns. Dither, blend, alpha/depth/stencil/scissor, lighting, fog, textures,
and index logic are disabled. The sequence enables color logic, selects COPY,
XOR, COPY, then pops COLOR_BUFFER_BIT and draws again with original COPY and
disabled color logic. Queries check mode and enable independently of pixels.

Every API resolves through public DLL exports and runs through guest x86
calls. Checks cover export identity, argument count, stdcall ESP, EBX/ESI/EDI/EBP,
the complete 4096-byte caller stack, code/input guards, complete query output,
and complete retained image outputs with both 16-byte guards. Outputs are
rechecked after resource retirement. The test releases context, DC, window,
DLLs, guest allocations, host disk handles, and audio resources.

Prior 1506 validation: syntax passed; the focused runtime passed 138 public calls and
four complete literal images, including state restoration and resource cleanup.
The tested module SHA-256 was
`23edcc998d0288eace07b2fecd913dd5bca3e1d0f73b3dd83389546615570b9d`.
This establishes the native WAT software path only, without browser, GPU,
Worker, game, audio playback, or performance claims. No Wine oracle was used.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` attempt was
terminated by the 100 ms sampled disk guard at 5,991,448,576 bytes free on
`/home`, below 6,000,000,000. Build completion is unverified. No retry, further
runtime, commit, pull, or push was performed. The disk floor was not maintained;
later recovery cannot erase that event. Foreign WIP was preserved.

Evidence: `scratch/runs/20261204-refill-1506-gl-color-logicop-transition/`.
Both native supervisors report `leaked:false`; the board watcher closed. One
weighted emulator slot was held during the focused test only; none was held
while waiting for the build. No box, module/media/source-tree copy, worker,
deployment, or production ownership claim was created. Boat id/state/expiry/
create/stop receipt are all null. Own files remained reviewable WIP because the
required build did not pass. `result.json` was written last.

## Fresh 1658 continuation

Coverage was inspected again before adoption; no exact equivalent or ambiguity
was found. Production remained read-only. Fresh mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by the focused
test (138 public x86 calls, four complete literal RGBA images, ABI/guards,
restoration and cleanup) and both adjacent suites:
`test-gl-logic-operations-native.js` and
`test-gl-logic-operations-frontback-native.js`. The native suite passed its four
16/32-bit, bottom-up/top-down combinations. The front/back suite passed its
drawable and ordered destination controls. These are fresh runtime passes;
the earlier disk stop remains recorded above.

The focused test reused `build/wine-assembly.wasm` directly, SHA-256
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
all 152 compiler input hashes matched at the post-build check. No module,
media or source-tree copy was created. Adjacent suites compiled their existing
harnesses in memory. All four finite native supervisor scopes exited zero and
reported `leaked:false`. At most one weighted emulator slot was held, during
runtime only. The build waited without an emulator slot.

Fresh evidence is in
`scratch/runs/20261204-refill-1658-gl-color-logicop-transition/`, including
exact Git/source diffs, compiler provenance, logs and lifecycle receipts.
The 100 ms sampled disk minimum during checks was 6,070,497,280 bytes, above
the 6,000,000,000-byte floor, with no sampled violation. Samples do not prove
continuous free space. Limits remain native WAT software only: no browser,
GPU, Worker, gameplay, audio playback or performance claim. Foreign WIP was
preserved. No worker or Boat box was created; box id/state/expiry/stop receipt
are null. The author publishes only this test and note after the required
checks; the run's `result.json` is written last.
