# Solitaire production entry: cost refusal and exact memory digest cache

T797's first authentic Solitaire production entry is **not qualified** by this
task. No original game was started, no game input was injected, and no new game
WARP, original authority, game native proof, projection or CPU measurement was
produced. CPU/FPS are null. The independent Solitaire1112 gameplay run was left
untouched. This is Windows 98 emulator compatibility and performance engineering.

Evidence: `scratch/runs/perf-first-real-solitaire-production-entry-20261207T1120/`.
The published `5ae5d9d54` recovery and current production runner were read. That
runner still refuses snapshot loads; the existing legal continuation cannot be
silently substituted into its authored-fixture test. No synthetic red pixel is
credited as a game or legal Solitaire action.

## Actual retained work and the expensive operation

An offline grammar audit SHA-verifies the retained real Solitaire S240..2240
WARP and its exact module against the existing per-game entry. Its original
denominators are 10,000 guest milliseconds and one changed GDI publication.
The audit counts 91,507 export calls and 16,005 import calls. The maintained
crossing grammar therefore requires 215,024 call/return observations, plus two
endpoints: 215,026 complete 512 MiB memory digest observations per native engine.
That represents 115,441,204,723,712 bytes (115.44 TB), before additional original
verification work. Completing that many whole-memory reads in 900 seconds alone
would require 128.27 GB/s. The exact expensive operation is `observer.state()`
calling `fullHex()` before and after each crossing, including unchanged memory
around getters. All globals and the ASCII chain also remain necessary.

The retained recorder report identifies the largest actual callers:
`get_yield_reason` 40,015, `get_help_macro_suspended_token` 9,993, `get_eip`
8,008, and `get_sleep_yielded` 5,993 exports; `get_ticks` 8,223 and
`get_window_rect` 4,312 imports. Its import/export totals match the independent
grammar audit. That historical recording used `sync=heavy`; it is not upgraded
to a new `sync=all` production input-coverage or host-part proof by this audit.

The published component's scalar helper diagnostics imply approximately 454,508
V8 and 508,573 SpiderMonkey CPU seconds if that retained count is multiplied by
their historical per-hash estimates. Those are feasibility estimates from old
component measurements, **not current game CPU measurements**, and the retained
count is not asserted to equal a fresh production capture. No shortened prefix
or predictably failing unchanged 900-second attempt was run. Both production
native deadlines remain 900000 ms.

## New optional independent consumer change

`full-memory-sha256-exact-cache-v1` wraps the unchanged, pinned read-only SHA
helper. On a cache hit it compares every byte, including zeros, against a private
copy of the memory for which the previous complete SHA succeeded. It uses exact
word comparisons, with a byte tail, rather than hashes, dirty hints or sampling.
A miss performs a complete SHA and updates the private copy only after success.
Memory growth invalidates the cached digest. The native replay has one
synchronous writer, parked on the observation stack; shared memory still needs
the explicit quiescent-writer declaration. The private copy adds one memory-sized
allocation, so production callers must budget for it and use two weighted slots.

Only the memory SHA reader is cached. Every crossing, endpoint, instance and
mutable global remains in the proof. The ASCII crossing chain uses the existing
portable SHA implementation. Default portable behavior and the published v1
reader remain available. No game memory/global is written, no recorder, transport,
scanner, legacy qualifier or historical receipt is changed, and no JSON can
create an original WeakMap capability. The original process must still retain
its actual finish object through both qualifications and projection.

Focused checks use a NEW small authored fixture. Node crypto supplies independent
expected digests. Both actual native engines reproduce the portable reference's
complete crossing proof and endpoints; changed endpoint memory and each mutable
global are refused. Shared/unshared controls cover first/last bytes, word and
64 KiB bank boundaries, changed-then-restored bytes, read-only memory, growth and
failed-hash cache publication. Each native control performs 262,219 assertions.
The control's 31 calls require 20 complete hashes, with exact comparisons on
the other calls. This proves avoided recomputation in that control, not game
speedup or a real-game cache hit rate. The actual scalar Wasm SHA modules are
unchanged; there is no new emulator/interpreter Wasm optimization variant.
The final fixture has 128 KiB memory, two instances, eight mutable globals per
instance, and 24 crossing observations across six compressed segments. It passes
on local V8 15.7.57 and SpiderMonkey JavaScript-C158.0. All 31 loaded source files
reconstruct exactly from Git plus the retained patches. The locked absolute
Node24 build passes. This is explicitly not a fresh 512 MiB/19-part game proof.

## Allocation failure and custody

The new temporary box allocation returned HTTP 503 `service_unavailable`,
request `req_6f812a09868d4f8fb1e657cf243ee14b`. Complete post-allocation and final
inventories contained no box with the requested unique name. No runtime, media
or replay was uploaded. The detached controller and its independent guard
joined; only their verified unallocated reservation was removed. The allocation
was not repeated. Box ID/state/create/archive/expiry/delete/stop receipt are null.

The small native correctness fixtures instead ran locally under a finite
900-second queue and two weighted locks, without preemption, timing, profiling
or heavy capture. Each closed scope retains its own stdout/stderr gzip streams,
EOF/finish/fsync records and native supervision receipt. The first fixture used
900000 ms with a non-GDI component request; the existing 300000 ms component cap
refused it before a replay process launched. A NEW corrected fixture uses that
component test's 120000 ms deadline. This does not change either production
deadline. Historical failures and these failed attempts remain intact.

## Concrete recovery and remaining requirement

Recover tested source from `tested-runtime-recovery.json`'s exact main commit
plus `tested-runtime-source.patch` and `tested-runtime-new-files.patch`. Its
per-file SHA checks reconstruct the tested bytes in a private index; no source
archive, repository copy, worktree or media archive is retained. The final
source commit also contains the cache, integration and focused test. Native
engine versions, ELF SHA-256s, local CPU inventory, fixture module identities,
allocation receipts, controller joins and closure receipts are retained.

To validate the new code in another NEW output directory, build the existing
helper with absolute Node24 and run:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node \
  test/perf-memory-sha-exact-cache.cjs --native --out=NEW_DIRECTORY
```

The caller supplies actual `WARP_D8`/`WARP_SM` ELF paths, SpiderMonkey library
path, finite native supervision and two weighted slots. No retained endpoint is
reopened. To opt in on a future fresh production request, set `memoryReader` to
`{kind:"full-memory-sha256-exact-cache-v1",shared:ABS_SHARED_MODULE,
unshared:ABS_UNSHARED_MODULE}`. Both module paths must contain the unchanged
published helper bytes. This setting does not itself make the Solitaire route
admissible or establish that a real window can meet the deadlines.

Still required: a minimal maintained producer integration for an authentic legal
Solitaire continuation; visibly grounded stock/tableau/foundation actions in an
8..12 guest-second window; full 512 MiB/all-crossing/all-global/19-part original
and recording agreement; both native proofs under unchanged 900000 ms deadlines;
projection using that same live original object; and equivalent quiet repeated
V8/SpiderMonkey CPU trials with truthful compile/restore/tier accounting. The
new cache alone is not claimed to make that work fit. In particular, redundant
actual host/guest getter crossings and the original producer's full-memory
coverage scans still need an independently justified solution without dropping
proof coverage or changing the workload's clock to manufacture a shorter proof.
