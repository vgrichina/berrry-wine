# Disciples II original gameplay capsule, 2026-12-02

Evidence: `scratch/runs/20261202-disciples2-warp-complete/`.
The canonical `scratch/perf-suite/disciples2_demo/recipe.json` is qualified
for the next quiet benchmark batch; no CPU measurement was taken here.
Its SHA-256 is `928a1602d4085f40a14a352f363780fe94eece4fdf68029a458695053e10dfcd`.
This task made no production source change, guest patch or save import.

The ONE fresh bounded original quest route replays the prior ordinary input:
Single Player → New Quest → The Search for Timmoria → Undead Hordes →
Warrior Lord/Average → Day 1/default Huun’reh/story → Tab → plot/confirm.
Personally reviewed captures at 2517, 2647 and 2828 show Move 20/20,
blue flags, then displaced leader/camera and Move 16/20 respectively.
All 128 installed original files retain their current recorded hashes,
including the historical original EXE hash. Missing historical full manifests
remain LOST, not a game failure or reconstructed provenance.

A/C/R at 2829 with 600 batches passes full memory `c84f6c4b:af5b45be`,
56,515,953 import crossings and their digest, all 19 host parts, identical
end PNG, and every non-META snapshot round-trip chunk. All physical inputs
are up at the gameplay snapshot. The final recording PNG also equals A.

The requested WARP 2829..3429 reaches END with seven complete segments.
The actual boundary guest clock advances 39295 → 49295: **10000 ms**.
Main presentations advance 1359 → 1659: **300 presentation events**.
All four other saved instances contribute zero. The snapshot contains an
old retired cooperative tid3 instance as well as its live replacement;
`present-start-all-instances.json` and `present-end-all-instances.json`
decode the exact module getter/global and prove both contribute zero.
Live boundary rows and all-five-instance snapshot totals agree. There are
4178 timed `run` calls and 601 WARP marks; marks are not frames.

Strict Node correctness replay uses a constant-zero clock and reads no CPU
counter. Recorded and replayed full-memory hashes both equal
`3360648267:2941994430`; there are no loose results, settings, flush or guest
hash exclusions. Independent decoding reconciles all 56,528,953 imports,
265,477 exports, 3044 MEM events/160629 bytes, five instances, import/export
name counts, batch boundaries and all seven segment identities.
Every one of 18,422 `apc_wake_wait` results is zero.

## Recorder diagnosis and supported capture policy

The retained earlier seven-segment recording has a structurally valid emergency
END at batch 3420, but not the requested 3429 boundary or requested end-state
and presentation evidence. It remains excluded and byte-for-byte preserved.
Its report names 55,206,061 `math_pow2` calls, **zero promoted writers**, and
only 195 pure-import probes in total. The actual host implementation is
`(x) => 2 ** x`, with no memory access, nested export or mutable host object.
It was already classified pure; it did not cause one full scan per call.
Its call volume enlarges the stream. Frequent scanned exports, especially
18,146 zero-returning `apc_wake_wait` calls, plus writer scans dominate the
retained scan workload. No math-import or shared-recorder repair was warranted.
The Diablo II author was notified before any shared source editing; none
was performed. GDI and Claw census source ownership was respected.

The successful recording uses only existing documented options: `heavy`,
light-export regex, and SYNC_TABLE ranges for wait/set/create event imports.
The range comes from the exact module-paired mirror and actual ThreadManager
syncView stores; every other writer import and non-light export keeps full
scans. Pure probes remain enabled. The additional light exports are the
zero-return APC check, global-only clear_yield and scalar register setters;
replay still executes and verifies every export. `policy.json` records the
contracts and limitations. A separate 21-batch calibration first passes strict
full memory `386076382:2859798313`, all 2,452,544 imports/9425 exports,
101 MEM events/878 bytes and segment/count reconciliation. Its 633 APC
results are all zero. The full window independently passes the same gates.

## Identity, history and validation

The retained base is
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`;
the exact snapshot twin is
`08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`.
Today's default JS map disagreed with that module, so the first invocation
correctly stopped before guest execution and its failed closed scope remains.
The paired mirror was recovered from Git `daeb4075c1656aa829fb972a69acf112743ada1a`
and verified against layout stamp `43a670375606843d`; it is selected explicitly
with WINE_REGION_MAP. No current-build substitution or mismatch bypass occurred.

`quiet-batch-queue.json` seals the exact base/twin/mirror, snapshot/input,
source patch/actual loaded-source manifests, all segment hashes and expected
counts/full hash. The current host baseline is Git `27cde200b46576364cd5acc2f25967a24de3e64e`
plus the retained patch/new-file patches. Each of both processes’ 116 actual
Module._compile hashes was reproduced in memory from Git blobs and those
patches. Original module recovery uses its earlier Git/patch/build evidence,
retained alongside the current host capture evidence. Git is the source archive;
no source tree or media copy was made. Immutable canonical artifacts use
hardlinks. All three previous preparation files remain intact in
`history-preparation-20261202/`; the two original adjacent notes remain intact.

Five focused snapshot/recorder test programs pass. The full
`flock /tmp/wine-build.lock bash tools/build.sh` passes. Its first failure
identified the concurrently owned AoE2 process-boot lifetime review; that author
added the review and the second full build passed without a local bypass.
All emulator/correctness scopes use the common ONE slot and finite independent
native supervision, with no leaks or stale endpoint reuse. No workers or boxes
were created; box ID/state/expiry/create/delete/stop receipt are all null.
The remaining work is quiet native V8/SpiderMonkey measurement of this qualified
capsule. No local CPU, timing, browser FPS, audio, combat or quest-completion
claim is made.
