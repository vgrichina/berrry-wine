# LF2 range-copy sampler: exact candidate, acceptance blocked

The quotient/remainder X sampler and its new public-COM test remain
**uncommitted WIP**. This task publishes findings only. Both normal locked
FULL builds passed with pinned Node 24.18.1 and `NODE_OPTIONS` unset. The new
independent pixel oracle passes on control and candidate, but three existing
mirror tests fail on both. There is no matching qualified game CPU A/B and
no optimization or whole-game speed claim.

Evidence: `scratch/runs/P2-lf2-range-copy-sampler-20261224/`.
ROOT's current dispatch registered worker 1211249 after higher P1 blockers
were checked, with deadline 2026-12-24T03:37:41.698Z. No workers, original
game processes, captures, benchmark boxes or deployment were started.
This is Windows 98 emulator compatibility/performance engineering, without
real-user capture, guest patches or Wine reference behavior.

## Authenticated hotspot and control

`authentication.json` independently hashes the retained canonical module
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`,
its matching compiler facts and all 165 fact input hashes against original2's
source inventory. Published `src/09a8-handlers-directx.wat` at task HEAD
`05d246ece786e814883b48166e31af8eedd161a7` matches that inventory.
The original2 mandatory profile contains **3209+1** actual self samples at
canonical function 7026, `$dx_blt_range_copy`; the 3209-sample leaf's parent
is canonical 7027, `$handle_IDirectDrawSurface_Blt`. The one-sample leaf has
a different parent, 11405. No old runtime endpoint was contacted.

CPU samples contain no copy dimensions, ratio or key distribution. They
establish sampled attribution, not CPU consumption or a causal speed gain.
The [source profile report](lf2-combat-slowdown-profile-20261223.md) retains
the owning-Worker and observed-combat limitations.

The new physical control is **952e3e9460cee758b445074bc91b3e0efb207cee64a63b3f1df73a751dfac6a7**;
candidate is **fbdf5f7b93c46444610a311c90459cfc81e1395162d1d6dcb57e8cfd831a6516**.
These include retained foreign WIP, have sampler index **7029**, and are
distinct from the profiled canonical module. No game or published-source
acceptance is inferred from them. Matching facts and exact foreign binary
diffs are retained. The candidate changes only this source input relative
to the physical control. Binary section/body comparison independently finds
only code section 10 changed, and only function body 7029 changed.

## Exact mapping and candidate

`Blt` selects the sampler for unequal dimensions or extended source/destination
keys. `BltFast` clips paired coordinates first, then calls it with equal
dimensions and translated key bits. Nonpositive signed extents return before
any division. Destination clipping uses widened endpoint addition and retains
the original sampling anchor. Invalid sampled source coordinates skip the
pixel; clipping holes do not restart sampling.

For every visited X, `t = unsigned32(x-dx)` lies in `[0,dw)`, with
`0 < sw,dw <= INT_MAX`. The original coordinate is
`unsigned32(sx + floor(t*sw/dw))`. The product is below 2^62, and its quotient
is less than `sw`. The candidate computes its quotient/remainder once at the
first visited X, outside both loops. Each row resets that starting state.
It then advances by `floor(sw/dw)` and `sw % dw`; a carry increments the
quotient and subtracts `dw` from the accumulated remainder. The remainder
sum is at most `2*dw-2`, which fits unsigned 32 bits but can exceed INT_MAX.
The carry comparison must remain unsigned. Source addition retains i32 wrap.

Aliasing still uses the original complete immutable source snapshot whenever
dimensions or pitch differ. Reverse traversal can occur only for equal-size,
equal-pitch aliases, so its X quotient step is -1 and remainder step zero.
The first X is then `right-1`. Y sampling, clip checks, range-key comparisons,
pixel loads/stores, allocation/error handling and all public callers remain
unchanged. No SIMD, CPU, guest-work or foreign observer/replay code was edited.

## Correctness evidence and inherited failures

New WIP `test/test-directdraw-range-copy-sampling.js` is discovered in the
normal **unit** tier. It executes public x86 COM vtables in the full module,
checks thunk identities, HRESULT/stdcall cleanup, nonvolatile registers and
guest-span cleanup, and releases all surfaces and guest allocations.
Its independent oracle evaluates each destination coordinate using direct
BigInt division and immutable source/destination pixels, without the stepping
recurrence or the kernel's traversal order.

Each arm passes **1,232 cases / 8,486 COM calls**: 26 named boundary vectors
plus 128 repeatable ratio vectors, across 8/16/24/32 bpp and caller-backed or
created surfaces. Coverage includes inclusive source and destination keys,
both keys together, BltFast, negative/clipped sources, clip holes, equal-size
reverse aliases, stretched snapshots, arbitrary ratios, single pixels,
INT_MAX extents, unsigned remainder carry, wrapped source addition, empty and
fully outside requests. Complete destination bytes and padding are checked;
nonalias sources and caller-backed external canaries remain unchanged.

`focused.json` records **14 passes and six failures** in 20 independent checks.
The source-key-range, keyed-overlap, created-surface-keys, rectangle-boundary
and system-memory tests pass on both arms. Candidate source-level BltFast
overlap and maintained compatibility-module system-memory tests also pass.
The keyed-mirror/clip, horizontal mirror and vertical mirror tests each fail
on both arms with identical pixel/HRESULT results after module identity is
normalized. The current published source has no DDFX mirror implementation;
historical mirror notes exercised different shared WIP. This task neither
repairs those unrelated paths nor reports the failing tests as passes.

A separate read-only published-source check subsequently established that
**all 165 current HEAD WAT inputs match the retained canonical module's
authenticated inputs**, using Git object identities against the original
source inventory. The three mirror fixtures then ran against that exact
canonical module, with tracked JavaScript/JSON dependencies loaded directly
from pinned Git HEAD in memory. All three returned the identical failures,
including complete pixel/HRESULT outputs. The new 1,232-case oracle also
passed in this published-module/import view. `published-mirrors.json` and
`published-oracle.json` retain commands, input identities, actual exits,
imports and pre-child disk samples. Thus these are existing failures with
current published WAT and imports, not failures caused by this candidate or
an inference from the dirty physical build. Their historical introduction
and a mirror repair remain outside this task.

Initial authored test setup incorrectly detached a nonexistent clipper, and
cleanup initially masked that HRESULT. The final fixture tracks attachment
and lock state; both corrected final oracle runs pass. An authentication
command first exceeded Node's default Git-output buffer, then passed with
an explicit finite buffer. Native capture required the installed
`OBJDUMP=/usr/bin/objdump`. Those setup failures are not emulator regressions.
The optional fault-injection driver was refused at its 6 GB disk gate before
compiling or starting a child; no fault-injection result is claimed or retried.

## Matching native code, no measured performance

Both physical modules were captured on x86-64 using `tools/wasm-native.js`,
numeric index 7029, `--limit=10000`, and retained `--out` files. Actual engines:
**V8 15.7.57 / TurboFan**, **SpiderMonkey JavaScript-C158.0 / Ion**. Both
arm captures use the same respective engine/tier; no ARM64 claim is made.
Exact commands, hashes and engine metadata are in `native-summary.json`.

| Engine | Control bytes | Candidate bytes | Stack reservation, control → candidate |
|---|---:|---:|---|
| V8 TurboFan | 11200 | 12736 | 0x1c0 → 0x1b8 |
| SpiderMonkey Ion | 1763 | 1887 | 0xc0 → 0xc0 |

Both show the control's per-pixel X multiply/divide removed from the candidate
column loop, replaced by unsigned carry and quotient updates. Y division
remains per row. Both emit **four setup divides**, rather than combining the
quotient/remainder pairs. Ion keeps the extra recurrence state in stack
slots; both arms already have substantial spills across clipper/pixel helper
calls. Candidate retains the existing clipper, wide-pixel, allocation,
snapshot-copy and free calls. The larger functions and setup cost could hurt
small copies. Removing an instruction from a hot loop does not establish a
net CPU benefit.

## Rejection, recovery and next requirement

Optimization publication is withheld. The current normal-production LF2
independent full-state ORIGINAL/RECORD remains blocked by
[capture cost](lf2-cost-terminal-reservation-20261223.md). The retained older
`scratch/perf-suite/little_fighter_2/window.warp` declares heavy synchronization
and an older module/source; it is not a matching accepted current replay.
No full80/full200, capture-cost retry, new original or relaxed resource bound
was authorized here, so no benchmark box was created merely to time a kernel.

Before acceptance, obtain separately authorized matching full-state fixed-work
LF2 evidence, authenticate current published control plus only this candidate,
prove cross-build input/output and guest-work equivalence, then queue a full
control/candidate batch on an authorized quiet `wine-bench-*` Boat box. Retain
at least five odd repetitions per engine, actual process CPU medians and the
declared presentation denominator, alongside the required regression coverage
and matching native code. Resolve or explicitly authorize disposition of the
inherited mirror failures. Neither kernel-only measurements nor profile sample
counts replace these requirements. No game may be presumed under the separate
1% optimization regression limit without measurements.

Recovery uses Git task HEAD, `foreign-before.patch`, `candidate.patch` and
`new-test.patch`; no source-tree snapshot is required. Retained control and
candidate canonical/compatibility modules and their compiler facts identify
the actual tested artifacts. Re-run the oracle against the selected retained
module with pinned Node 24.18.1 and `NODE_OPTIONS` unset. `focused.cjs` records
the exact independent commands; preserve the six inherited failures.
The uncommitted source and test are released for ROOT to disposition.

Disk varied across the unchanged 6 GB admission floor; no manual recovery or
floor reduction occurred. All focused children started with retained samples
above 6 GB. This task does not claim continuous disk or memory minima.
No original process or stale endpoint was used. Box ID/state/expiry/create
time/stop receipt are **null**. Final artifact identities, publication and
ownership release are recorded in the run's last-written `result.json`.
