# D3D9 blend-state transport review — 2026-12-04

No concrete uncovered production defect demonstrated. This bounded review concerns
adapter state for Windows game rendering compatibility only. Production and tests
remained read only. Covered cases were cited and review stopped without duplicate
fixtures, new controls, or execution of existing pixel tests.

Evidence: `scratch/runs/20261204-d3d9-blend-state-review/`. Exact HEAD, blob IDs,
working-file SHA-256 and sizes are in `source-pins.json`; `relevant.diff` is empty.
The foreign `lib/gpu-stream-webgl.js` binary diff is retained separately and was
not edited. Git plus these diffs is the recovery source; no source snapshots.

## Reachable caller and payload

- `src/09akg-d3d9-gps.wat:1082` admits blend factors 1–11, expands source
  BOTHSRCALPHA/BOTHINVSRCALPHA (12/13) at lines 1142–1143 and 1150–1151,
  and refuses factors outside the stream contract. At lines 1145–1149 it
  initializes alpha factors/operation from RGB, replacing them with render states
  207/208/209 only when state 206 enables separate alpha. Operations are stored
  at lines 1160–1165; the color mask is state 168 masked to four bits and the
  target's available alpha at lines 1174–1177.
- `lib/gpu-stream.generated.js:155` specifies raster byte fields: blend at 4,
  RGB factors at 5/6, alpha factors at 7/8, mask at 11, operations at 44/45.
  Its decoder reads these fields at lines 436–456.
- `lib/gpu-stream.js:482` validates factors 1–11, operations 1–5 and masks
  0–15. `lib/gpu-stream-software.js:365` retains the validated raster state.
  `_nativeState` at lines 523–557 forwards both factor pairs, both operations
  and `colorWriteMask` (lines 538–541). Always setting `separateAlpha: true`
  is consistent with the producer's already expanded alpha state. Fixed draws
  pass this state to `native.draw` at lines 487–516; programmable draws obtain
  the same state at line 576.
- `lib/d3d9-software-backend.js:493` validates flags/mask, constructs the nine
  literal descriptor words `[1, flags, srcRGB, dstRGB, opRGB, srcA, dstA, opA,
  factor]` at lines 501–502, and binds them at lines 854–856. Mask goes into
  descriptor word 27 at line 777 (X8 strips alpha). The direct backend's
  `blendFactor` defaults to `0xffffffff`; the current raster schema has no
  blend-constant field and its admitted factors exclude 14/15. Its omission in
  `_nativeState` therefore does not prove a reachable constant transport defect.
  No unsupported API expansion is proposed.

## Existing coverage and its limits

- `test/test-d3d9-valid-alpha-blend.js:81` through 104 covers four ordinary
  factor pairs, source/destination alpha 0/128/255, separate alpha off/on,
  and all 16 masks, using literal source/destination bytes and an independent
  integer ADD equation at lines 13–16. Separate alpha uses ONE/ZERO/ADD
  configured at line 73. The nested loops specify 1,152 cases. This was read,
  not run.
- `test/test-d3d9-software-backend.js:300` through 330 already covers ordinary
  alpha blending, separate alpha ZERO/ONE/ADD, operations ADD/SUBTRACT/
  REVSUBTRACT/MIN/MAX, direct constant factor 14 with `0x80402010`, source
  factor 12, all masks, and invalid input rejection. RGB565 masks and repeated
  destination blends are covered at lines 626–649. These fixtures were read,
  not run; they are not current native pixel evidence from this review.
- `test/test-gpu-stream-software.js:167` through 191 already exercises actual
  stream alpha testing, additive RGB blend and a zero write mask. The similarly
  named `test/test-d3d9-gps-blend.js` tests vertex blending/tweening, not this
  framebuffer transport contract.
- Historical commit `7d52300f355a30a81f42a9ffa4db7fd6cef922a7` reports 1,152
  native valid-triangle cases, software slices and a locked build passing in
  `20261113-d3d9-valid-alpha-2200`. That run directory is absent here. The commit
  message is retained as historical reporting, not independently verified raw
  evidence. Later `a6ee42aed64648b624c9d17a14b6b73b7ccb49db` migrated the
  alpha test to the GPU stream as the sole renderer.

Zero new adapter controls; zero test/build executions. No WASM, emulator, game,
browser, capture, media copy/download, disassembly, benchmark, Boat, or workers.
No native pixels, Windows reference behavior, or game success proved. All box
ID/state/expiry/create/stop receipt fields are null. Disk remained above 6 GiB.
This is a note-only change; foreign work is preserved and ownership is released
on the append-only board after publication. `result.json` is written last.
