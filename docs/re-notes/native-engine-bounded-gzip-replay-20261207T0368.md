# Native bounded gzip WARP consumer — 2026-12-07

Run: `scratch/runs/native-engine-bounded-gzip-replay-20261207T0368/`.
Task T-797f7d86 consumer support; single worker, no delegated workers or boxes.

`tools/wasm-replay.js replay --log-compression=gzip` now supports native
`--engine=d8` and `--engine=sm`, in addition to Node. It uses the unchanged
replay core and reuses `gzip-reader.cjs` for authenticated, capped decoding.
JavaScriptCore and wasm2c still refuse direct gzip. Uncompressed callers keep
their existing path and CPU scope.

The transport host validates the complete chain before starting the shell.
It pins the parsed manifest, then authenticates every requested segment again
before transferring it. Shells receive framed 16 KiB hex chunks over private
stdin and use their actual synchronous `readline()` API. Source compressed
and decoded SHA-256, exact lengths, all row caps, WARP/WSEG identities,
consecutive segments, SEG boundaries and final END remain mandatory. Replay
core retains crossing, SNAP, instance/global, nested import and end-state checks.
There is no expanded raw capture on disk, capture encoded into a generated
script, alternate decoder or producer change.

The default per-segment cap is 128 MiB, configurable to at most 512 MiB. RAM
also includes guest memory, compressed input, codec workspace, the host and
shell decoded buffers, and transient GC copies; this is not an RSS ceiling.
Initial native log loading uses a getter so replay options do not retain the
first decoded segment. Backpressure limits transfer to one chunk at a time.
Output is capped at 1 MiB per native stream, with a 900-second deadline shared
by preflight and child execution (checked between synchronous decoded segments).
The host owns the native process group, including jsvu wrappers; failures
terminate that owned group and await close after both output EOFs. A valid
result followed by a failed exit is rejected.

Whole-process wait4 CPU surrounds the transport host and its waited native
shell: full-chain preflight, decode, transfer, compilation, restore, tier-up
and final verification are included. Results label this scope explicitly.
Uncompressed shell measurements exclude a transport host, so their counters
are not an equivalent-work gzip comparison. No performance claim is made.

## Validation and its limits

Final native generated fixture v2: **49 checks pass** on V8 15.7.57 and
SpiderMonkey JavaScript-C158.0. It has concatenated members, two segments,
4 MiB memory, two initial instances and a third during the window, all mutable
global types, nested imports, a 288-byte host input write and an END-only
last-byte mutation. Positive full hashes and both memory/every-global endpoints
pass; individual endpoint mutations fail on each engine. Late compressed and
decoded hash corruption, length cap, missing segment, foreign WSEG, corrupt
gzip trailer and missing END refuse before native launch. Closure cases cover
nonzero and premature-zero exits, bad requests, deadlines, output caps,
wrapper descendants and native failure after valid result/DONE text. Fixture v1
also passed (44 checks); v2 gives every global mutation a unique retained script
name and adds the stronger lifecycle cases. Generated offline v1 passed 12 checks.

Focused existing reader tests pass 36 checks; segment-contract tests pass 52.
Legacy segments/settings/integration tests pass 17/12/13 checks respectively.
**Workflow error:** these three broader legacy tests were run before inspecting
their runtime behavior. The segment suite launched native children outside the
worker's slot wrapper and generated temporary raw captures (including a 100 MB
v2 file). This violated this task's slot/no-heavy-write restrictions. They
finished and their own temporary directories were removed. Their logs remain;
they were not rerun. No claim of compliant slot custody is made for those tests.
The settings/integration suites used small Node/mock fixtures. The intended
native gzip fixtures and retained original replay used the detached
task controller, native supervisor, finite 900-second queue and one weighted
slot. Both fixture admissions completed; owned slots were released. Final
locked build passes (see `build-final.log`).

Exactly one retained genuine Solitaire capture was replayed, sequentially in
both engines, with no new live game or capture:

- Log: `scratch/runs/solitaire-startup-pin-order-and-gameplay-20261206T072954/original.warp.gz`
- Exact module: `scratch/runs/solitaire-compressed-current-gameplay-20261206T071633/snapshot.wasm`
- Module SHA-256: `c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`
- Compressed log SHA-256: `2b883a4e13215a6fd914a19c4971d342ba5e7f03574585b0a663b38ea208defc`
- Decoded 5,914,932 bytes, SHA-256 `f4f01025d81f17305336fbefe53971bb38232b2366542fa09c954f4037d534e5`
- Batches 40..180: 140 run calls, 6,745 exports, 1,398 imports,
  70,490 MEM bytes; both final FULL hashes `[1956650604,1213169573]` agree.
- Original evidence gives 700 guest milliseconds. This is a short correctness
  window; it is not complete gameplay or an 8-second representative benchmark.

The original CLI checks crossings and final memory; this task did not run its
separate original endpoint/global observer. It does not promote the historical
capture's prior failure or qualification status. The native synthetic fixture
does check both full-memory and every-global endpoints. Original replay ran
before the final process-group/preflight-deadline hardening; final v2 validates
that lifecycle change on both engines. Decode, transfer and semantic replay
code were unchanged between those stages. No repeat original was launched.
Both native results have successful nested termination and complete EOFs.
Controller log pipelines finished gzip, fsynced and awaited child closure.
Raw CPU counters are diagnostic process observations only; benchmark CPU/FPS
and per-game performance metrics are null.

## Recovery and native usage

For a future replay, acquire any available weighted slot using the normal
finite queue and run under `tools/native-supervise.cjs`. The single consumer
command is:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/wasm-replay.js replay --log=scratch/runs/solitaire-startup-pin-order-and-gameplay-20261206T072954/original.warp.gz --wasm=scratch/runs/solitaire-compressed-current-gameplay-20261206T071633/snapshot.wasm --log-compression=gzip --engine=d8 --hash=full
```

Replace `d8` with `sm` for SpiderMonkey. No decoded-file recovery is needed.
Keep the original manifest, compressed chain, exact module and original
sidecars at the named locations. Recheck their recorded identities first;
missing original bytes require recovery from retained backup, not substitution.
The transport manifest authenticates bytes but does not establish capture
qualification. Never replace the snapshot module with ordinary gexport prep.

To regenerate meaningful synthetic tests in a NEW destination, inside an
owned slot and normal supervisor:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node test/test-wasm-replay-native-gzip.cjs --native --out=/absolute/new-fixture-directory
```

Git plus this run's `relevant.patch.gz` and `owned-new-files.patch.gz` recover
tested source changes; `source-identities.json` pins the inputs. Original
media/module/captures are referenced by identity and are not duplicated.
Per-game entry: `scratch/perf-suite/sol/native-engine-bounded-gzip-replay-20261207T0368.json`.
No Wine, Python, profiling, benchmark box or deployment. LF20320's files,
failed baseline, rejection bundle and its parts, recorder/transport/scan/qualifier
producers and all foreign WIP remain unmodified by this worker. No closed
endpoint was contacted. Box id/state/expiry/create/delete/stop receipt are null.
