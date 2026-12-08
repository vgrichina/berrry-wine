# Heroes III fixed compact gameplay CPU optimization, 2376

The headless RasterCanvas compositor now copies unscaled opaque pixels as
32-bit words. Transparent pixels retain source-over blending; scaling,
fractional source coordinates, global alpha, unaligned buffers and aliased
surfaces retain the scalar path. This optimizes the measured CLI runtime;
the browser uses native Canvas2D, so no browser speedup is claimed.

Actual quiet-box gameplay profiling selected this change. In the fixed2372
1873..1985 route, `$uop_fast` accounts for 44.49% of main-isolate sampled
time, `drawImage`17.62%, `putImageData`3.15%, `$th_fpu_mem_ro`2.61%,
and `fillRect`2.54%. The candidate profile observes `drawImage`8.52%.
Profiles are separate diagnostics, not the USER measurement receipts;
compiler threads are outside the Inspector profile. Function names were
recovered by compiling pinned source through immutable Git blob reads and
proving every non-custom Wasm section identical to the measured module.
The shared build's indices were not assumed to describe the pinned module.

Five independent alternating control/candidate pairs use exactly the2372
seed, route, module, service5000 retired-block clock and native hardware.
Order is AB BA AB BA AB. USER milliseconds, in pair order:

| Side | Samples | Actual middle | Range | USER ms/presentation |
|---|---|---|---|---|
| Control |8851.755,8486.115,8709.775,9081.997,8154.686|8709.775 (repeat3)|8154.686..9081.997|79.906192661|
| Candidate |7864.586,8666.526,7641.415,7658.578,7381.390|7658.578 (repeat4)|7381.390..8666.526|70.262183486|

The actual-middle reduction is **12.0692%**; four of five pairs improve.
Pair2 regresses2.126%, and ranges overlap. The earlier serially grouped five
controls and five candidates are also retained: actual middles8298.466 and
7943.805ms, a4.2738% reduction, with ranges7997.031..8801.702 and
7350.726..8613.726ms. Broad variation and ordering uncertainty prompted the
alternating cohort; neither cohort is pooled or hidden. These are native
process USER deltas across the prepared gameplay window, all process
threads included. Boot, compilation/restore and start/end canonical
snapshot checks are outside that interval; concurrent tier-up remains in it.

Both sides have109 authentic presentations over112batches and52326.949
service-clock guest seconds. **fps=guestFps=0.0020830566674162484** is
109/guestSeconds, never a CPU reciprocal, monitor FPS or logical game rate.
The old2372 USERmiddle16029.409ms/range13136.477..17365.415 and
147.058798165ms/presentation retain their original attribution and are not
used as this optimization's control.

All20 timing processes, two separate profiles and two successful validation
processes exit0 without leaks. Every23-chunk normalized canonical endpoint
matches2372, including full guest memory, actual instance globals, host,
renderer and input state. Every delivered-input log matches2372. Separate
scene and unchanged committed DirectDraw observers match every109 event,
pixel SHA, complete chain and endpoint from2372; the scene retains all53
large terrain changes. Only task-local observer source-path prefixes differ
in tool metadata; their bytes/SHA and all event payloads are identical.
Two forged-ledger checks reject. An earlier observer process failed because
its task-local module could not resolve pngjs; native1/leakedfalse, excluded
and closed. The dependency link was repaired before fresh successful runs.

Reference runtime is published2fb6bad8e929b5d0aaeb50d9fe3e2fe6f6829104,
reference compiler6d5fa61471d9c3bf72916e035709c1a59647fabb. Canonical module
7c3d1f98135c50a5fdd281a0b35d48eff91c3f90f3df2e8d4fe499c9cb405436,
snapshot twin26660eeea221585c32079ae63e220beb271fc6fe7ed2a8a46318cddc50a76e7c
are unchanged. The only candidate runtime overlay is lib/raster-canvas.js,
SHA3e90d579cdf61b0df856532103fb40e335732f9d75de0632144023d55ed19869.
Remote source and original input SHA checks pass. No uncommitted runtime
hunk, newer shared main module, input/MSG WIP, frozen2048 action, guest write,
guard bypass, artificial redraw or new route is used.

Hardware is owned quiet bx_2q3g2uz8, AMD EPYC4logical cores/x86-64/KVM;
Node24.22.1/V8 13.6.233.17-node.58, normal tiering with concurrent tier-up.
No Wasm optimization is introduced; the both-engine native-disassembly
requirement for new Wasm variants is not triggered. Matching SpiderMonkey
gameplay CPU and full WARP replay remain unavailable.2372's measured
127196.514USER+SYSms first presenting full512 capture batch/12800crossings
and2368's incomplete host-write authority explain the retained caveat.
No unchanged capture retry, prefix replay substitution or cross-engine
speedup is claimed. Full per-crossing original/record/WARP parity remains
unestablished; actual endpoint/presentation/input parity is established.

Validation:600 scalar-reference clipped/alpha/scaled/overlap comparisons,
existing raster-canvas tests,50 retained actual-route checks, and
`flock /tmp/wine-build.lock bash tools/build.sh` pass. The locked shared-tree
build validates integration but is not the measured module. Evidence is
`scratch/runs/heroes3-compact-gameplay-cpu-hotspot-fix-20261208T2376/`;
unique2376 prepared gameplay JSON is under
`scratch/perf-suite/heroes3_demo/unique2376/`. Source recovery uses Git blobs
and the owned patch; unchanged seed/module/media and selected2372 PNGs are
referenced rather than copied. Final publication and verified normal archive
receipts are in the run's result.json.
