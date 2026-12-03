# GPU stream WebGL current-diff review — 2026-12-03

Source-only compatibility review supporting original Windows 98 games in the WebAssembly emulator. Reviewed shared foreign WIP against HEAD 7f770ce68366e208b5ba71889fb1f5ae75a754e4; no production edits, tests, builds, browser/native/guest runs, downloads, binaries, workers or boxes. Evidence: scratch/runs/20261203-gpu-stream-webgl-current-diff-review/. Authored scenario assertions are not original-game execution evidence.

## Finding: P2 — vertex shader RELEASE retains dead linked-program variants

This is a reachable existing resource-lifecycle defect, not introduced by the current point-size diff. In lib/gpu-stream-webgl.js:511, RELEASE deletes linked programs only when the released shader has a variants map. Pixel shaders have that map; vertex shader records created at :535 do not. Releasing a vertex shader therefore removes its resource record but leaves every linked program compiled with it in surviving pixel shaders' caches.

Concrete path: _draw (:1130–1179) resolves a live VS and PS, then _program (:881–885) includes _vsKey(VS) in the PS variant key. _vsKey (:1028–1030) assigns a fresh serial to each new VS record. _program (:1022–1023) retains each linked program in PS.variants; gpu-backend.js:1071 also retains its handle in backend._programs. _release (:511–514) never visits the surviving PS caches when releasing a VS. No eviction bounds this cache; deleting the PS or closing the executor eventually frees it.

Reachable sequence: keep one PS, layout and targets live; repeatedly emit SHADER(VS), a valid DRAW_UP(VS,PS), and RELEASE(VS). Each successful iteration adds another retained program, despite only one VS being live at once. Reusing the released wire id does not help because each record gets a fresh serial. Production also reaches this through src/09akg-d3d9-gps.wat:1928 ($d9g_guest_vs): its 32-entry round-robin VS cache evicts through $d9g_release at :1966, which calls $gps_release (:549; src/09a8gs-gpu-stream.wat:638). Cycling more than 32 guest VS with a stable PS repeats the retention. Both local (gpu-stream-host.js:277) and Worker (gpu-stream-render-worker.js:69) instantiate this executor.

Impact is unbounded linked-program and JS cache retention over a device lifetime under shader churn. No specific game's churn rate, memory cost, out-of-memory event or context loss was measured or claimed.

Fix: record VS identity on cached variants, or maintain reverse dependencies, and delete/remove all variants dependent on a VS during its RELEASE. Preserve unrelated variants. A bounded cache is an alternative if its retirement policy is explicit.

Focused regression proposal: keep one PS alive across at least 64 VS create/draw/release cycles; assert retained program count returns to baseline after each release and each retired program is deleted exactly once. Keep another VS live and verify it still draws. Repeat with the same released wire id and verify fresh compilation; releasing PS and closing must not double-delete. An instrumented backend can assert lifetime without inferring it from pixel output. This proposal was not implemented or run.

## Production change versus actual authored assertions

The production diff only changes _vsSource's gl_PointSize from 1.0 to gps_opts.x when compileNativeIR reports an oPts write, retaining 1.0 otherwise. lib/d3d9-shader.js:242 sets that metadata and :319 initializes the output. No resource or context cleanup changes are present in this diff.

The new programmedPointSizeCases generator (scenario :2351) asserts every pixel in 16x16 color/depth readbacks, for sizes 1/3/5, unequal positive W, direct/indexed point draws, viewport/scissor combinations, one-pixel controls, and VS/topology switches. Its final RELEASE order (:2427) releases PS before the vertex shaders, freeing the linked variants through PS cleanup and masking this finding. It never asserts retained program counts or deletion on VS release.

Execution bounds matter: the new generator is called only from run94a (:1103–1106), gated on ESSL/WebGL and point-size range covering [1,5]. test/test-gpu-stream-webgl.js calls run94a (:41), but its documented desktop GLSL route skips that gate. The existing browser test/test-glide-web.js:54 calls run(), which calls runD1 (:444), not run94a. Source search found no other callers of programmedPointSizeCases. Thus these entrypoints do not establish browser execution of the new assertions. No historical pass or game compatibility is inferred from authored tests.

The review is bounded to the current diff, shader generation/cache/retirement, the scenario entrypoints, and direct executor/producer callers. It does not claim an exhaustive bounds/context-loss audit or a newly introduced point-size defect.
