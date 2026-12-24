# Captain Claw: play-completion candidate and observer blocker

**Result: genuine observer blocker; no completed active-play frame, busy speed, cap, audio/input, or normal Quit acceptance in this scope.** The one authorized original failed during its first owning-CPU observation. No retry occurred and the performance gate remains open.

Task evidence: `scratch/runs/P1-claw-play-frame-boundary-20261224/`.
This is Windows 98 emulator compatibility and performance inspection of the original demo. No guest-state patch or Wine reference is used.

## Boundary and units

The original `clawdemo.exe` is 1,227,776 bytes, SHA-256 `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`. Decode from aligned function start `0x4696d0`, never the earlier exploratory unaligned `0x469710` prefix.

The candidate marker is `0x46976b`, bytes `5f b8 01 00 00 00 5e c3`. It follows the normal CPlay/CRacing update route, drawing helper `0x4bf8a0`, service virtual `+0x34`, `0x46ad60`, submission helper `0x4ad400`, and the optional `0x4c5f20` call. Both update branches rejoin before this drawing sequence. Reaching it counts a completed normal play callback through those calls. It does **not** prove successful Flip: submission can return an error, and the caller ignores its result before returning 1.

The dispatch is application virtual `+0x20` through `0x4acbc0`, gated by application fields `+0x240` and `+0x244`, to manager virtual `+0x10` (`0x427fa0`). Manager `+0xb0` suppresses dispatch; otherwise its current state `+0x2c` is called at virtual `+0x14`. CPlay (`0x4fc2d4`) and CRacing (`0x4fc264`) share `0x4696d0`; menus have different update targets. The old outer GAME marker `0x4ac8e7` includes those menus.

Manager delta `0x52453c` selects one normal actor pass for delta <=18 or >=100; values19..99 invoke `0x469810`, using ceil(delta/18) synthetic substeps and restoring manager clocks afterward. Actor time/delta have separate storage and sampling. Completion counts therefore are neither actor-substep counts nor universal simulation ticks.

The optional limiter in `0x4abe30` requires manager `+0x1c` >0 and a previous timestamp, and waits only when elapsed time is below manager `+0x28`. The wait helper polls `timeGetTime`; delta is sampled before the wait. Neither the local18ms subdivision constant nor an unrelated33 countdown establishes a universal cap.

## Runtime result

Published main was `c9220f81d152460491c1cd7b74309e8de72e153f`, pulled immediately before launch. The browser compiled the exact published-equivalent canonical module: 2,950,067 bytes, SHA-256 `2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`. Actual compiler-input equivalence is retained; no physical dirty module was adopted. Node24.18.1 and Chrome151.0.7922.108 were pinned. Browser and Node source readers used the published Git view; MDK2's held physical WIP stayed excluded. The offline audit verified568 source reads,170 HTTP responses and both reconstructed bundles, plus module and media pins. Three denied optional build-info/type-library requests remain explicitly recorded in `final-audit.json`.

The original lease began17:39:48.338Z and joined17:40:12.568Z (24.230 seconds including queue and teardown), bounded by the unchanged1800s+20 cleanup and18:18:11.630Z assignment deadline. MDK2 explicitly handed off its terminal heavy scopes at17:38:41.174Z. There was one normal direct-app launch intent, no snapshot, guest patch, emulator-default override, `perf-verify`, WARP, profile, or replacement window. The existing logical marker was requested through the supported setter; its actual original pace/debug/state/count receipt never completed.

At BOOT, `observer.cjs` read the application pointer from original global `0x528308`, then refused its first dereference at guest `0x083f2b60`. Pure affine `RegionMap.g2w` gives `0x08004b60`; the observer permits only addresses below `VIRTUAL_BACKING_BASE=0x08000000`. The four-byte read exceeds that bound by19,300 bytes. It correctly refused to guess, but the observer's direct-window-only design was insufficient for this original allocation class. A pure affine helper is not a general sparse guest translator. This is an owned diagnostic limitation, **not an established game defect** or an automatic review rejection.

The exception came from the branch guarded by tid1/slot0/imageBase0x400000, but no full identity/receiver/state/gate/limiter/surface observation returned. No original screenshot or active CPlay evidence was obtained. No completion/update/presentation rate, enabled limiter/duration, universal cap, or30fps comparison can be reported. The predesignated first60-second lower-La-Roca movement/combat segment was never reached; no passing-window search or subsequent profiler was run. Prior gameplay/audio/Quit evidence was not substituted for this scope.

## Controls and their limits

Before the original, the pinned-byte/raw-memory observer controls passed, including bad-PE, ownership/slot, lower-address alias, menu, gate, tier, pacing, startup-null and unmapped-pointer rejection. Their synthetic low-address state fixture did **not** cover the original's high allocation class.

An authored PE fixture used the actual production Node CPU Worker and the same module, entering an instruction-aligned completion sequence257 times. Through the published host setter, the exact marker counted257; lower-address alias `0x45976b` counted0; disabled counted0; rearmed counted257. The shadow stayed0, actual tid was1, pace0, debug tier0, and the fixture Worker stopped. This proves marker ownership/counting mechanics, not original play dispatch or successful presentation.

Actual inherited-FLOCK queue controls passed contention, partial timeout, cancellation, child-spawn failure, descriptor closure and process joins. The actual native entry passed success, intentional wrong physical-source refusal, cancellation and deadline controls without Chrome/game dispatch. Final-entry locked pngjs7.0.0 roundtrip/import attribution, actual short socket, source/module/media/DLL graph, and maintained host finish-protocol/owning-profiler controls passed. A host-only second PNG preflight initially refused an existing capture directory; a new final directory and requalified caller passed before the original. The balanced60-second input routine also passed authored timing/cancellation controls; it never ran against this original.

## Failure closure

The failed command closed its scope permanently. No stale endpoint was contacted. The queue sent SIGTERM then SIGKILL to controller2240756; the native supervisor performed a post-exit SIGTERM sweep of remaining Chrome descendants. Both controller streams reached EOF, whole gzip completion and fsync. There is no separate normal Chrome join receipt, natural guest Quit, unforced retirement, or `client.finish()` receipt: those are **failed/not reached**, not successes.

Offline closure verified47 native receipts,83 tracked PIDs absent,49 process groups empty, all four owned runtime locks free, samplers stopped before temporary-root removal, and the disk-backed workspace removed. Launcher tool25034 and client27040 both joined exit1; inherited client TTY EOF remains UNKNOWN. The incoming signal observer recorded0 external signals. Disk minimum was7,559,184,384 bytes; lease observer minimum available RAM3,315,240,960 bytes; combined evidence/transient allocation peaked13,418,496 bytes and owned-tree RSS2,705,559,552 bytes. Fixed disk6GB/RAM2.5GB/output64MiB floors/cap stayed unchanged. No local wall timing is presented as final CPU performance.

ROOT guardian2111588/start195436204 remains ROOT-owned; its registered expiry is19:05:22.924Z. No external box was created: box ID/state/expiry/stop receipt are all null.

## Remaining gate

A separately admitted investigation needs a tested **read-only, page-table-aware existing translation facility**, with a real owning-Worker high guest-allocation control before any original. Do not remove the conservative guard or treat its affine alias as the object. The aligned candidate still needs actual original receiver/state/gates, optional limiter/delta semantics, submission edge and independent visible presentation evidence, followed by the single predesignated sustained busy segment and normal Quit/unforced retirement/separate finish. The present task supplies no runtime acceptance for that gate.

No maintained emulator implementation was changed or committed. Incomplete scratch observers/callers remain ignored evidence; this report records the terminal blocker. No physical FULL is claimed by this worker, and MDK2's separate FULL is not borrowed as acceptance.
