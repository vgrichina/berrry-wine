# LF2 / Solitaire corrected endpoint native-profile batch

T-797f7d86 remains incomplete: all four original trials ran once, and all four
passed strict replay and both full endpoint observers, but only the two V8
profiles passed native binding and postprocessing. Both SpiderMonkey trials
failed with `missing live start jitdump (buffering is not absence of support)`.
No collector was retried. No shared hot path across both games and engines,
optimization, emulator defect, CPU benchmark or FPS result is established.

Evidence: `scratch/runs/lf2-solitaire-corrected-endpoint-profile-batch-20261206T1906/`.
`analysis.json`, `proof-sources.json`, `offline-checks.json`, the exact run-owned
scripts, and the single verified `native-evidence.wce` retain the result.

## Corrected expectations and offline checks

The earlier `lf2-solitaire-actual-native-profiles-20261206T1854` attempt failed
before enabling sampling because its endpoint objects omitted crossing counts.
Its archived box `bx_ca5kuw2w` was never contacted by this task.

This task derived counts from the pinned WARP grammar and retained actual full
observer replay receipts, and checked the raw 4,412 mutable-global values and
536,870,912-byte memory hashes against the original observations. Both engines
used the same complete expectations, without loose replay settings.

| Expectation | LF2 | Solitaire |
| --- | ---: | ---: |
| First / last mark | 4756 / 4806 | 240 / 2240 |
| Final mark count | 51 | 2001 |
| `run` calls | 50 | 2000 |
| BEGIN xcalls / icalls / mem / memBytes / insts | 0 / 0 / 0 / 0 / 1 | 0 / 0 / 0 / 0 / 1 |
| Last-mark READY xcalls | 3912 | 91500 |
| Complete END xcalls / icalls / mem / memBytes / insts | 3919 / 74912 / 170 / 66545987 / 1 | 91507 / 16005 / 250 / 149364 / 1 |

The seven final export crossings after the last mark are included in each END
observer. Sampling is enabled after the BEGIN observer and map capture; it is
disabled and acknowledged at END READY before the final scan and END observer.
Every actual trial subsequently verified those complete counts and marks.

Before allocation, the exact observer scanned real 512 MiB test buffers with
real `WebAssembly.Global` objects carrying all recorded endpoint values.
These scanner fixtures used their own real memory hash. Separately, the
unchanged constructed shell and actual endpoint configuration ran against an
offline replay/transcript adapter for the retained hashes, without executing
guest code. Missing/wrong endpoint counts, missing count fields, wrong globals,
wrong memory hashes, and wrong expected/actual final mark counts were rejected.
The transcript adapter is an offline configuration test, not a replay or native
measurement. `offline-checks.json` records that distinction and the ordering.

## Actual collection and attribution

| Trial | Endpoint / replay checks | Accepted native samples | Result |
| --- | --- | ---: | --- |
| LF2 / V8 | PASS | 2002 | Optimized native binding, postprocessing, selected disassembly PASS |
| LF2 / SpiderMonkey | PASS | unavailable | Missing required live BEGIN jitdump; native binding rejected |
| Solitaire / V8 | PASS | 89 | Optimized native binding, postprocessing, selected disassembly PASS |
| Solitaire / SpiderMonkey | PASS | unavailable | Missing required live BEGIN jitdump; native binding rejected |

The rejected SpiderMonkey trials retain their raw interior `perf.data`, complete
observer output, process maps, custody, and successful native exit receipts.
Their accepted sample counts are unavailable, not measured zero. Neither
SpiderMonkey trial has a qualified native map/JIT identity or disassembly.

V8 LF2 sampled function 6592 at 676/2002 leaf periods (33.77%), function 6589 at
288/2002 (14.39%), and function 15637 at 287/2002 (14.34%). These internal names
are unknown in the supplied stripped module. Same-process code hashes, native
ranges, module maps and selected binary/objdump artifacts are retained.
For example, function 6589's native code branches between a 32-bit memory load
and a 16-bit-plus-byte load; that observation does not assign a source name.

Solitaire's largest bound Wasm row has four of 89 samples, function 14656
(4.49%). Much of its sample distribution is JS/native/replay/JIT residual.
Only three byte-identical Wasm bodies were sampled in both V8 games: functions
488, 1153 and 675. Each has one Solitaire sample; their LF2 counts are 15, 2 and
1. This sparse overlap does not establish a shared hot path. Guest-PC and
internal-uop shares remain unknown. All shares refer to sampled user-CPU leaf
periods; they are neither achieved FPS nor optimization gains.

The host was AMD EPYC 4465P, four exposed cores. Engines were V8 16.1.73
(`--no-liftoff --no-wasm-lazy-compilation`) and JavaScript-C162.0
(`--wasm-compiler=ion`). Engine executable identities are retained in
`environment.json` and the trial artifacts. Module identities:

- LF2: `aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`.
- Solitaire: `c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`.

## Transport failure, retention and closure

The Boat observation of command 6789 returned HTTP 502, closing that command
scope as UNKNOWN. Its endpoint was never contacted again. A fresh containment
command found no live collector or owned native descendants; the already
completed batch report and artifacts provide the trial evidence independently.
The containment command itself exited 1 during its packaging step. Its failed
process endpoint was also not contacted again.

The original inventory held 41,001 files, including 40,891 small perf-inject ELF
files. That exceeded the unchanged retention helper's 10,000-member limit.
Fresh closed-evidence preservation grouped those ELF files into two remote-only,
self-describing `WARPES01` members, verifying every original length and SHA-256.
The added containment receipt brings preserved original coverage to 41,002
files. Original remote artifacts were not deleted. All other originals and the
two bundles enter one outer cross-trial chunk-deduplicated archive; local review
also verified every bundled ELF. No raw native files were staged or extracted
on the local filesystem.

Archive: 55,027,680 bytes, SHA-256
`c5e77a1f5d6d6d6332d74a3528ea6f7fc3dd45e9d2408bd74f292ff1e9af467c`.
Its 114 outer members cover 330,903,084 raw bytes and 203,680,268 unique chunk
bytes, including the bundle manifests. The remote archive was verified first;
the actual size then passed the fresh local storage plan with 1,666,400,256
bytes available, a 1,500,000,000-byte floor, and unchanged metadata/transfer
reserves. Local transfer and every outer/inner identity passed verification
before stopping the box.

The maintained `755e99cc7` per-file/injection bounds and `59982a71c` storage
planner remain unchanged. Collection inherited a 134,217,728-byte per-file
limit; injection used its 64,000,000-byte bound. The 1,560,000,000-byte packer
guard and 100,000,000-byte retention/retrieval caps were preserved. The 6 GB
cumulative capture allowance was checked between trials; it was not a hard
concurrent filesystem quota. Actual retained original capture was about 326 MB.

One box only: `bx_c85w5b79`, `wine-bench-lf2-sol-corrected-202612061906`, created
2026-12-06T19:06:54.356Z; expiry 2026-12-06T21:56:54.356Z. Independent watchdog
retrieved and verified the archive, then stopped the box at
2026-12-06T19:12:22.982Z. Stop `stop_5bac0ddb74a4ff02` completed; ARCHIVED was
verified at 2026-12-06T19:12:23.393Z. Archived is normal cleanup.

No local emulator, game binaries or repository copies, local emulator slots,
new snapshots/WARPs, workers, foreign boxes, or protected rejection scopes were
used. No maintained code changed, so no build or emulator fix is claimed.
Both perf-suite supplements keep CPU/FPS null and remain excluded from timing
aggregation. The four-profile goal remains unmet because both SpiderMonkey
native bindings are missing; no second box or runtime retry was attempted.
