# Heroes III exact-profile feasibility, 2026-12-04

**The CPU share of guest map reconstruction at `0x40e090` remains unknown.**
The permitted existing profiler cannot bind native CPU samples to this guest
controller or its guest callees. This bounded task stops at that concrete
capability blocker, without collecting an approximate profile or allocating a
Boat box. It does not establish that either engine lacks native Wasm profiling
support; neither engine's remote profiling environment was probed here.

This continues published `901c96103` and
[the performance prerequisite](heroes3-performance-next-20261204.md).
Evidence: `scratch/runs/20261204-refill-h3-exact-profile/`.
This is Windows 98 emulator compatibility and performance engineering.
Guest addresses identify the emulated game's map controller, not a host native
routine. No original game disassembly, guest-byte change or input route was
performed. The existing game note has concurrent foreign edits; this requested
new note is the sole tracked change.

## Exact input checks

The static audit rehashed the original retained files in
`scratch/runs/20261203-heroes3-post-gate-repair-movement/heroes3_demo/`:

| Input | SHA-256 |
| --- | --- |
| Recipe | `5fd61dd0d2e552d988bfed126cccb617475bcb7d5a5a1d2f16f9a73abd347732` |
| Actual snapshot-twin module | `81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217` |
| Snapshot | `93fd1a9738e0055466238437a535504736da47fc3fa9dd6680c999fe141638e1` |
| WARP, no segments | `ef880dbe98b24e1ff31bc248507d3fb54ca81f71d3357024a5039f192c5df56e` |

The retained fixed work remains batches **5682–5782**, **300 run calls**,
**10,000 guest milliseconds**, **eight presentation events**. No bytes were
copied or regenerated. The preceding task's strict replays and CPU totals are
historical evidence, not fresh measurements in this task.

## Concrete blocker in both engine paths

The unchanged `tools/wasm-replay-profile.cjs` has these limits:

- `sampledCommand` records `cpu-clock:u` and native frame-pointer callchains.
  `postProcess` requests `comm,pid,tid,time,period,event,ip,sym,dso`. There is
  no sample-time guest PC, guest stack, guest-controller interval or state join.
  Native engine callchains do not reconstruct the interpreted guest call tree.
- `moduleMap` binds supplied Wasm function indices, body extents, exports and
  any binary function names. The exact module has **18,094 functions**,
  **2,799 named through imports/exports**, **15,295 unnamed defined functions**,
  and **zero declared function names**. Its exported `run` wrapper is index
  **18093**. No mapped name identifies `0x40e090` or `0x40e4e0`.
  This absence alone is not proof of missing guest execution; the missing
  sample-time guest-state join is the decisive limitation.
- V8 symbol decoding and SpiderMonkey `bindSmRanges` identify native code
  belonging to Wasm functions. A Wasm function identity does not distinguish
  its execution for this controller from other interpreted guest code.
  `decodeSamples` explicitly returns `guestPcShares:null` and
  `internalUopShares:null`; the existing decoder test asserts both limits.
- `tools/wasm-native.js` extracts native code by Wasm function index using
  V8 jitdump or SpiderMonkey `wasmExtractCode`. That is useful native compiler
  evidence, but it does not supply the missing guest execution binding.
  A fresh extraction would not create a native function for the guest map
  controller or qualify samples from a separate process.

Consequently, a native interpreter-function census cannot establish the
controller's inclusive CPU share, distinguish its descendant map/render work
from Miles/audio using the same interpreter paths, or prove that this
controller is a bottleneck. Static graph membership, entry counts, native
disassembly and whole-process CPU receipts do not provide that missing join.
No historical `$uop_fast` ranking, guest visit count, or proportional allocation
was substituted. Unknown samples and the controller share remain unknown.

The missing capability is an authenticated sample-time relation between native
execution and guest PC/call ancestry for the exact module and fixed window,
including explicit unresolved samples. Implementing or enabling a new guest
observer, modifying the collector, or changing the module is outside this
task's existing-tools/no-observer-change constraint. There is no claim that
the underlying engines or a future profiler could never provide it.

## Validation and closure

`node scratch/runs/20261204-refill-h3-exact-profile/audit.cjs` passed. It parses
the actual module without instantiation, checks all four hashes and fixed work,
retains `module-map.json`, and verifies the collector's native-only sample
format and explicit null guest shares. `source-identities.json` records exact
tool hashes and relevant line anchors; `relevant-git.diff` retains the relevant
working changes, and `own-note.patch` preserves this new file. No current-build
source mapping was applied to the historical module. This documentation-only
change requires no emulator build or runtime test.

No engine, replay, game, browser, emulator fixture, worker, remote command or
Boat allocation ran. No native captures or sampled CPU results were produced.
The sandbox skill was read before the allocation decision. Box ID, state,
CPU/core metadata, engine versions, creation/expiry/stop/delete times and all
remote receipts are **null** because no box was created. There are no owned
remote resources to retrieve or archive and no emulator slots were taken.
The finite local board watcher is retired before final evidence publication.
Additional reservation is 500 MiB; actual free disk remains above 6 GiB.
Evidence, publication receipts and ownership release precede `result.json`,
written last. The task ends at this blocker; no optimization is proposed.
