# NFS2 SE public window owner and bounded throttle diagnostic, 2026-12-12

The diagnostic owner-selector blocker is a run-only harness assumption: the primary endpoint need not create the game's window. Public shared window metadata identifies the actual creator correctly. The original throttle failure4392 remains **unknown**: one balanced Up press reached the selected owner, both callbacks returned, and HUD speed stayed at 0 MPH. No armed reader or update site executed on that owner during the observation. No emulator API fix is justified by this result.

Evidence is in ignored `scratch/runs/nfs2se-browser-window-owner-throttle-fix-20261212T4556/`. This is a fresh continuation of [4540](nfs2se-browser-ordered-throttle-consumer-20261212.md) and [4404](nfs2se-browser-throttle-consumer-20261212.md). The sealed 4540 artifacts, helper and note were preserved; all 527 retained artifact hashes were checked. Earlier 4540 closed before observer arm or Up and supplies no original consumer evidence.

## Genuine topology and selector qualification

The authored PE loads through `WineAssembly.loadExe`, checked `stageAndLoadPeOwned/load_pe`, and public `CreateThread`. It creates sixteen simultaneous actual guest instances with real current TIDs 1–16. In secondary-window cases the primary has no main HWND and the chosen secondary creates the visible window. This does not manually manufacture a TID or infer one from a slot.

`controls/selector.cjs` persists metadata before selection assertions and again before arm: primary endpoint, every actual endpoint/slot/current TID/main HWND/retiring state, renderer window registry, and public shared top-level window enumeration using `wnd_next_child_slot`, `wnd_slot_hwnd`, `get_window_thread`, styles and parents. It finds the unique public visible top-level window creator and matches that TID to one live Worker. Multiple windows belonging to that same creator are accepted. Missing creators, ambiguity, retired instances, stale endpoints and inconsistent registries are refused. Exactly one owning Worker is armed; shared `HIT_COUNT_BASE` slots make arming every Worker invalid.

The exact old `single-owner.cjs` fails on secondary-created windows; the new selector succeeds; invoking the unchanged old selector again reproduces the failure. Normal primary-created windows pass. The current matrix passed target TIDs 1–16, two windows with the same owner, an explicit cap-8 overflow case, actual public no-window and two-creator ambiguity fixtures, plus retirement/stale checks. Metadata is retained before each assertion. There was no valid-window `get_main_hwnd` API failure to fix: the primary legitimately has no window.

The same fixtures verify synchronous, read-only `onTag` observations through the existing 4532 `GuestWorkerMemUtils.g2w` adapter: callback completion, internal reader entry, actual reader return, gameplay update before Up, release, and adversarial down/up before the next reader returning zero. The normal record cap is 256 with bounded return nesting of eight; overflow is explicit, disarm freezes records, and normal stop releases memory. An additional nested guest callback proves actual `RET 24` and return-stack nesting inside a `RET 16` window procedure. These are debug-tier, timing-perturbed diagnostics, not timing-equivalence or performance claims.

All authoritative current controls and the original used exactly:

- Published source: `5e666c20adac0dd652abd53787dce185d1752be6`.
- Module SHA-256: `ed98a75268be7eeb72a4729d10ea802a587b21fd75fcbf9ec160013f950df860`.
- Run-only Worker adapter SHA-256: `5dc6b71bbe0e6cd9462b00de2e284290dfae95c5c548219c6be65ef71a275726`.

The first-module directory also retains earlier `a5bd78c9` controls, setup failures and corrections. Those earlier controls did not qualify the current original; `controls/matrix.json`, the nested-RET24 control and `qualification.json` qualified `ed98a752`. Unrun harness syntax/schema corrections are retained and are not production regressions. Historical CLI source-extraction failures from 4540 are not claimed fixed; the relevant actual browser controls passed.

## One original diagnostic

All 73 original payload pins matched before and after the run. `NFS2SEA.EXE` SHA-256 is `7e357542a3f7a3a67f6fac06c299e6bdc23529f0b9a16d9e7639079e56c039d9`; the registered original manifest SHA-256 is `7022d85d9b8fd801ca391c6bbf0219a2cb5a1bbc8b11ec4d966c2eddfcc750b0`. No source recovery was needed; native installer execution and archive revalidation were not performed. The README Up binding and registered `THRASH_DRIVER=1` were retained. Threads, audio, Glide, clock, capacity and optimizer defaults were unchanged. All disassembly and input inspection here serve guest Windows 98 API/x86 compatibility; no host input capture or external target is involved.

Two reviewed neutral views show gear 1, 0 MPH, stationary player/ground, elapsed race time and departed rivals. These support post-start admission; a literal GO frame was not retained. Before assertions and arm, all actual endpoint and HWND metadata was written to `browser/owner-view-*.json` and `owner-metadata-*.json`. Stable metadata shows primary endpoint 1/slot 0/TID 1/main HWND 0; visible HWND 98305 (`0x18001`) belongs publicly to TID 2, endpoint 2/slot 1/main HWND 98305. All eight actual live instances agree on the public window creator. Initial in-flight startup metadata is separately retained and is not an API diagnosis.

Only endpoint 2 was armed. The sole trusted balanced Up lasted **1506.105 ms**, within the 1700 ms limit. `browser/ordered-consumer.json` contains exactly six ordered records, all on TID 2:

| Sequence | Observation |
| --- | --- |
| 1 | Down callback `0x47a020`: VK 38, lParam `0x01480001`, translation pointer zero |
| 2 | Down selection `0x47a06b`: selected scan 72 (`0x48`), translation pointer zero |
| 3 | Actual callback return `0x479d9b`: EAX 1, ESP equals entry ESP + 28 (`RET 24`) |
| 4 | Up callback `0x479fd0`: VK 38, lParam `0xc1480001`, translation pointer zero |
| 5 | Up selection `0x479ff5`: scan 72 |
| 6 | Actual callback return `0x479d9b`: EAX 0, expected ESP |

The ring reports observed 6, suppressed 0, no pending returns, and identical records after disarm. The armed reader sites (`0x4701e0`, `0x470250`, `0x47ee84`), binding call/continuation and update sites produced no records on this owner. Consequently this diagnostic does **not** establish the actual consumer sample, reader return or update before Up. It also does not establish that a reader ran on another thread or identify that thread. The remaining boundary is consumer execution/identity; guessing an owner or arming all Workers would not resolve it legitimately.

Released and persisted views remain gear 1, 0 MPH with the same car and ground. Keys and buttons are all up and the input queue is zero. There was no second Up, steering, settings/transmission alternative, private guest write, forced callback, register change, snapshot or performance run. No emulator cause was proved, so there was no core patch or post-fix original.

## Validation and closure

Node 24 full builds under `flock /tmp/wine-build.lock bash tools/build.sh` passed, including the build that produced the exact current module. Focused load-PE caller, keyboard lParam, GetKeyState queue synchronization, guest RPC input polling and launch-progress checks passed. The current topology matrix and nested RET24 control passed before original admission. The controller cancellation/closed-endpoint checks passed; the actual primary deadline and cancellation remained enforced.

`served-identity.json` covers all 145 successful recorded responses, including three reconstructed byte-verified bundles: 243 response/member rows, zero uncovered items. Rows distinguish published Git blobs, all served original pins, exact module and adapter, the pinned generated manifest, and the explicitly dynamic local auth response. Repeated original member rows do not inflate the 73 unique payload pins. This supersedes neither the historical 123-of-143 overlap nor its 20 uncovered items; it is a separate complete audit for this run. HTTP failures remain recorded, including 404s; no successful-body identity is inferred for failures.

The original primary, native supervisor and browser exited normally with code 0; stdout/stderr EOF, temporary directory removal, server closure and guest memory release are recorded. No primary incoming signal, page/Worker exception or collector error occurred. The collector records the expected page-close event from final browser closure; individual renderer/audio acknowledgements remain unknown. No closed endpoint was contacted afterward. All owned scopes and the board watcher are audited at sealing. No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.

This publication changes notes only. CI status is recorded separately as unverified unless independently observed; local results are not a queued-CI claim. Recovery uses the published Git source above, source pins, Node 24 build recipe, exact retained module, authored inputs and run-only harnesses. Evidence hashes and `result.json` are written last. The bounded task ends with throttle root cause unknown and no retry.
