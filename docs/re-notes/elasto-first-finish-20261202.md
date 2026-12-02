# Elasto Mania: one first-finish attempt, 2026-12-02

Task T-c2cdfca7. Evidence: `scratch/runs/20261202-elasto-first-finish/`.
The single fresh ordinary Warm Up ride failed before apple collection. I
personally viewed all seven captures, including the final **Level 1: Warm Up /
You Failed to Finish!** menu. Apple collection, flower contact and completion
remain unproven. Failed riding does not establish an emulator defect; no source
or test change was warranted.

This is original-game compatibility engineering for the Windows 98 WebAssembly
emulator. Only ordinary keyboard input was used: no guest patches, cheats,
forced state, imported saves or saved-state changes. Historical notes supplied
route information only. No historical module, snapshot or WARP was executed,
and no rejected input/filter/clipboard/toolbar/hittest/GetCaps action was retried.

## Identity and preparation

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed before the
original game launch. The explicit task-owned `current.wasm` matches the fresh
build: SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Preparation HEAD was `82fada5a1a6116db590667dc135f955d332c9492`.
`source.patch` and `runtime-new.patch` retain relevant shared-tree differences;
foreign WIP was preserved. DirectX source matches the allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
This task does not claim an audit of every compiler/runtime read or cross-build
qualification; concurrent source activity is possible.

All 512 registered original paths were installed before launch, so no fetch
was needed. The 513-file inventory includes the browser manifest. Every hash
matches the preceding first-level inventory and remains unchanged after this
run, including `state.dat` SHA-256
`d9fc672ccf9a00c9b5270a991d6facbcc8d53825002631abe5a02c6e34128f30`.
EXE SHA-256 is
`348d1f3480c001956493f67f159d815bbe5bc51d8a16f8805cc2052039c1c44d`;
resource SHA-256 is
`87a24b8f9e56066b418e78c80e30561235118dbf20344089e94bad1bfea50146`.

## Actual input and observed outcome

`command.json` holds the exact `test/run.js` vector: registered app
`elasto_mania`, explicit current module, 200000-block batches, tick 16,
copy-superops, entropy seed 42, 640×480, cooperative scheduling,
`--control-stdin --frozen`, finite 600-second/15000-batch bounds. Frozen mode
only parks between batches; no guest state was edited.

Enter pulses at 120/121, 260/261 and 400/401 select player san, Main Menu Play,
and Select Level. Fifteen separate Up pulses at 540..690 select **1 Warm Up**,
personally reviewed in `01-selected.png`. Enter at 690/691 loads the level;
`02-start.png` at 1050 shows the original bike, tree and flower.

Space 1050/1051 reverses direction. Up 1060..1180 rides toward the valley;
Right 1180..1196 rotates the bike, then Up 1196..1236 approaches the apple.
`04-approach.png` at 1237 shows an airborne bike and the apple ahead. Up from
1237 reaches the slope at 1287. The rider is already tipped forward in
`05-slope.png`, with the apple still visible. Left 1287..1302 attempted an
earlier correction than the preceding run's late Right rotation, followed by
15 batches of acceleration. `06-climb.png` at 1317 is byte-identical to the
1287 image; it does not prove a continuing climb or successful rotation. Up
was released at 1317; 80 more batches reach the explicit failure menu at 1397.
The bounded blocker is failed riding before collection, with no demonstrated
compatibility fault. A future ordinary attempt would need a different approach
before the valley impact; this task did not restart or select Play Again.

All 107 requests have actual successful CLI acknowledgements, including quit;
key edges are balanced. `commands.ndjson` and `game.log` retain the actual
request/ACK limits. Seven personally inspected PNGs total 1,339,510 bytes,
below the 10 MB limit; no video or frame series was recorded.

## Closure and perf preparation

The maintained native supervisor ran 17:06:04..17:07:27 UTC, exited 0 with
`leaked:false`, and recorded no signal or early cancellation. The game and
launcher also exited 0. All four recorded native PIDs are absent. One common
flock slot was held and released. The independent 1.7 GB guard did not trigger;
its observed minimum was 1,708,998,656 bytes, above the 1.5 GB floor.

The immutable app-named nested entry
`scratch/perf-suite/elasto_mania/first-finish-20261202/elasto_mania/recipe.json`
is **PREPARATION** only: default `loadRecipe` refuses it and
`allowPreparations:true` passes. It explicitly lacks a new snapshot, WARP,
recording, timing, guest-time/presentation denominator and V8/SpiderMonkey CPU
receipts. All 106 previously present canonical files, qualified recipe and
previous exclusions remain byte-preserved. Their measurements are not inherited
by this attempt. No performance/FPS or Tier A promotion is claimed.

Evidence validation is retained in `validation.json`; `result.json` is written
last. No snapshot/WARP copies, ops CPU/FPS measurements, benchmark box,
workers, Wine reference, Python, /dev/shm scratch, public deployment or automatic
review rejection occurred. Box ID/state/expiry/create/delete/stop receipt are
all null. Only this truthful new note is published.
