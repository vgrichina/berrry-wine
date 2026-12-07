# AoE1 direct compressed replay, 2026-12-07

Direct gzip replay now works in the maintained Node loader without expanded
recovery files. This is Windows 98 emulator compatibility and performance
engineering. There was no fresh original-game launch, input, PNG or capture.

The prior 0224 result remains correct: the 63,397,888-byte initial page
payload cannot fit its 32 MiB raw-recovery output cap. The prior 0208
19,811,967-byte compressed capture includes fixed initialization; its 50 ms
duration is not a steady-state compression rate. Neither historical result
nor any failure/rejected action or part was changed.

`tools/wasm-replay.js replay --log-compression=gzip --engine=node` now uses
`tools/wasm-replay/gzip-reader.cjs`. Each compressed and decoded segment is
bounded before reading; the default limit is 128 MiB, configurable up to
512 MiB. Compressed SHA precedes bounded decompression; decoded size/SHA,
WARP/WSEG linkage and SEG/END framing precede the unchanged replay core.
It decodes whole segments in RAM, not an event stream. No raw file/cache is
written. RAM has no output-budget charge; callers still charge their actual
persisted metadata/logs. Recorder, gzip transport/recovery, scanner, core and
qualifier were left unchanged, including all foreign WIP. LF2 acknowledged
these consumer files were outside its producer freeze.

Validation: 36 generated-fixture checks and 52 existing in-memory segment
contract checks pass, as does `flock /tmp/wine-build.lock bash tools/build.sh`
with Node 24.18.1. The fixture covers multiple gzip members and segments,
nested imports/exports, all 288 input bytes, an END-only write, full memory
and every mutable-global type at both endpoints, truncation, SHA failures,
size caps, missing/linkage failures and strict END/crossing mismatch refusal.
Fixture-v1's endpoint expectation preceded the recorder's END-only scan
incorrectly. Its failure is retained; new fixture-v2 corrected the authored
ordering and passed. Fixture-v3 adds import-argument/export-result negatives
and the existing segment regression; it passed. No loader relaxation was
needed for that fixture correction.

After those prerequisites, one offline replay of the retained authentic 0208
capture passed with the new reader, using the existing endpoint observer.
The recording manifest pinned the exact module, transport, endpoints and
independent boundary observations. Four compressed segments (19,811,967
bytes, 66,383,528 decoded bytes) were decoded under a 32 MiB per-segment RAM
cap. Both endpoints match all 512 MiB and all 4,412 mutable globals in each
of two instances. All 3,825 export and 67,780 import calls match; the final
FULL hash is `1845082397:3772084206`. Actual recorded snapshot module:
`aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`.
Peak process RSS was 692,668 KiB. No expanded byte was persisted.

The child returned normally at END, both pipes reached EOF, both output
gzip streams finished and were fsynced, and the finite queue/watchdog parent
was awaited with exit zero. Synthetic fixtures and this offline replay held
one weighted slot each, sequentially; no preemption or fresh game control
endpoint was involved. Fresh original launches/advances/input/PNGs are zero.
No CPU/FPS measurement, native profile or Boat box was made; box ID, state,
expiry and stop receipt are null.

This establishes compressed replay correctness in Node. Native V8 and
SpiderMonkey shell gzip decoding is still unsupported; their verified raw
recovery path remains unchanged. The retained capture independently records
only 816000 to 816050 guest ms and two presentation frame ends. It does not
qualify an 8000–12000 ms perf-suite window. Benchmark readiness stays false,
CPU/FPS null. The maintained fix consumed this task's implementation scope;
no fresh original was launched.

Recovery: retain this Git change and
`scratch/runs/aoe1-compressed-replay-without-raw-output-20261207T0244/`,
especially `authentic-offline.cjs`, `offline-stdout.gz`, `offline-close.json`,
the fixture logs, source-provenance/patches and recovery metadata. Original
compressed segments, manifest, recorded module and endpoint expectations stay
in the untouched 0208 run. Its source-recipe.json retains full original argv,
the exact NEW2300 S16321 snapshot, D9 module, b992 facts and media recovery.
Do not use the historical `decoded/` directory for the new compressed route.

Concrete direct CLI command (after normal finite, one-slot admission):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/wasm-replay.js replay \
  --engine=node --hash=full --log-compression=gzip \
  --gzip-max-segment-bytes=33554432 \
  --log=scratch/runs/aoe1-correct-memory-header-gameplay-replay-20261207T0208/game/capture.warp.gz \
  --wasm=scratch/runs/aoe1-correct-memory-header-gameplay-replay-20261207T0208/game/recorded.wasm
```

For both endpoint checks, run the retained `authentic-offline.cjs` with the
same Node under a finite 180-second watchdog and one-slot admission, directing
its small receipt to a fresh owned destination. It asserts exact historical
identities and never reads raw recovery files or contacts an endpoint.
The next fresh recording harness must replace its task-local `recover()`
stage with this direct reader and retain the same 64 MiB total persisted
output budget; it must still prove full restore/host parts, all crossings,
independent 8–12 s clocks and ordinary closure. This note grants no new run.

Evidence and per-app perf-suite entry are owned by this task; `result.json`
is published last. The earlier capture's native-engine passes remain its
historical evidence, not fresh shell gzip support.
