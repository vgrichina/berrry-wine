# Original Pharaoh SpiderMonkey native-symbol qualification — 2026-12-02

T-cdda2617: **one fresh original replay qualifies**, using official
SpiderMonkey 163.0a1 and the published `3ecbaaa71` collector's post-sudo/setpriv
environment forwarding. Both live endpoints bind 17,783 identical optimized
native ranges to the exact original module. Both complete memory/global
observers and strict FULL replay pass. A narrowly repaired sample-field parser
then attributes the **same retained samples offline**. No original was rerun,
no artificial compilation was introduced, and no shared CPU ranking is made.
Evidence: `scratch/runs/20261202-sm-original-profile/`.

## Original and actual engine identities

The maintained recipe loader admits unchanged Pharaoh recipe
`61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2`,
module `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`,
and recording `cb393259a1303c427e6144ead6fcebf631ed681efacb0c80e2ce10fac2ef0fd5`.
This is the original producer's module, not a current-source replacement.
The window remains MARKs 8873–8923, 10,000 guest milliseconds, 21 presentation
events and 352 run calls. Complete END, strict FULL, crossing counts,
all 512 MiB of linear memory and all 4,323 mutable globals in each of four
actual instances pass at **both** endpoints. Memory uses WARP's two-word
full-memory digest; this is not collision-free bytewise equality. Raw global
words, including their types and indices, are checked separately.

The official ZIP SHA-256 is
`ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909`;
the actual ELF and live `/proc/PID/exe` SHA-256 are both
`d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448`.
The shell reports `JavaScript-C163.0a1`, with `--wasm-compiler=ion`.
The quiet host reports AMD EPYC and four logical CPUs. Its full `lscpu`,
engine identities, collector hash and pinned upload hashes are retained.
Official provenance and the earlier buffer investigation remain in
[the nightly report](sm-nightly-native-ranges-20261202.md).

A separate read-only process records 125 live environment observations for
engine PID **6809**, start token **14796**, from 16:56:00.670Z through
16:56:03.244Z. Their monotonic bounds bracket both command/ACK boundaries;
every observation has `IONPERF=func`,
`PERF_SPEW_DIR=/home/user/bench/results/proof-sm` and
`LD_LIBRARY_PATH=/home/user/bench/nightly`. Only these variables are retained.
The first observation also hashes the executable and records the actual
command line. No shell code or compilation is injected by this monitor.
This establishes actual environment delivery, which the previous run lacked;
it does not retroactively establish the previous failure's exclusive cause.

## Both live native endpoints and sampled attribution

At each endpoint the collector retains executable process mappings and the
live jitdump while the original engine is held. Both dumps are 12,582,912
bytes, SHA-256
`f207b28a0dd99f45dd904ef4dc0bc4ba7e9b8dd7b39437ff5750f0dd64250bed`.
Both parse completely, with zero trailing bytes. All **17,783** admitted
optimized ranges match both endpoints by address, size, code index and
native-byte SHA-256. Each retains the exact Wasm function index/name,
module/engine SHA, PID, optimized tier, executable mapping and creation site
`/home/user/bench/results/proof-sm/replay.js line 324 > WebAssembly.Module`.
The complete ranges and native code bytes are recoverable from the retained
archive. No synthetic buffer-filling compiles were used in this replay.

The initial maintained sample decoder reported zero Wasm periods despite
these valid native bindings. Its leaf regex split at the symbol's
`(WASM:index)` suffix instead of the final parenthesized DSO field. This
truncated the exact symbol; the creation path's `WebAssembly.Module` also
caused a misleading heuristic JIT classification. The initial raw samples,
summary and BLOCKED verdict are preserved unchanged.

The narrow maintained repair finds the final balanced parenthesized DSO
field, preserving SM's index suffix and C++ argument lists. It also supports
balanced parentheses/spaces in DSO paths. Range/module/tier/name/PID gates
are unchanged. New focused cases fail against the previous source and pass
against the repair, including exact bound labels, unbound/contradictory
labels, C++ names and nested DSO parentheses. Existing boundary/ACK,
observer/negative controls and bounded postprocessor tests pass, as does
`flock /tmp/wine-build.lock bash tools/build.sh`. An initial test command
used the nonexistent `.js` filename; the correct `.cjs` suite subsequently
passed, with both logs retained.

Offline decoding of the same **677** samples now binds **640,922,751 of
679,037,093 periods (94.39%)** to exact original Wasm ranges. The remaining
38,114,342 periods stay residual; native/JS/GC/JIT categories do not become
guest-PC or internal-uop measurements. This is leaf user-CPU attribution,
not inclusive stacks, whole-process CPU, a speedup or a five-repetition result.
The independent environment monitor is additional diagnostic observation;
its overhead has not been measured with matched controls.

The broad Pharaoh/Diablo II/MDK2 cohort stopped at the initial postprocessing
gate. The offline repair did not reopen its closed runtime or start a new
cohort. There are **zero cohort trials**, no matched observer-overhead controls,
no five-repetition medians and no CPU-weighted shared ranking. Near-floor disk
also makes retaining a 30-profile cohort unsafe without a new storage plan:
this one compressed proof is 10,893,247 bytes before independent receipts.
The next step is a separately bounded cohort using the repaired maintained
decoder, actual engine identities and the unchanged original capsules,
with at least five repetitions per mode/engine and sufficient evidence space.

## Lifecycle and recovery

| Field | Verified value |
| --- | --- |
| Box | `bx_94atu6d4`, `wine-bench-sm-original-profile-202612021655` |
| Created / server expiry | 2026-12-02 16:55:54.351Z / 19:45:54.351Z |
| STOP / final state | 16:56:51.807Z / **ARCHIVED**, verified 16:56:52.270Z |
| Stop operation | `stop_758a51eff7974f30` |
| Delete | null; no DELETE attempted or required |

Allocation checked the global two-box limit under the maintained shared lock;
the other worker's box was left untouched. A separate finite three-hour
watchdog started before allocation, server TTL was 10,200 seconds, the local
orchestrator had finite native supervision, and a separate disk guard stayed
above its 1.6-GB trigger. No final CPU timing ran on the ops box.
Only pinned standalone replay helpers, original module/WARP, observer
expectations, official shell archive and read-only monitor were uploaded;
no repo, game media or credentials were uploaded. No new game recording,
download, worker, public deployment or review rejection occurred.

The original engine, perf inject/script, monitor and orchestration all close
normally with no leaks. Unique result parts were hash-verified into one local
archive **before STOP**; duplicate local part files were never retained.
Large extracted duplicates were removed only after archive-member SHA
verification, with full recovery hashes. The original source is recovered
from Git `3ecbaaa71`; the final owned code/doc patch and relevant binary diff
are retained without a source-tree snapshot. Final manifests and `result.json`
are written last; disk remains above the 1.5-GB floor.

Read-only reproduction, with no engine or old endpoint contact:

```sh
node scratch/runs/20261202-sm-original-profile/qualify-offline.cjs
node scratch/runs/20261202-sm-original-profile/verify.cjs
```

The first re-parses both archived live dumps/maps, compares exact original
module/range binding and re-decodes the actual samples. The second verifies
both original state observers, strict replay, observed environment, retrieval
ordering and closed/archived scopes. The cross-game census remains incomplete.
