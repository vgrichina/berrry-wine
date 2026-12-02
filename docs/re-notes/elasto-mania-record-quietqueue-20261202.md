# ElastoMania: verified gameplay snapshot and WARP

Evidence: `scratch/runs/20261202-elasto-record-quietqueue/`.
Canonical capsule: `scratch/perf-suite/elasto_mania/recipe.json`.
This supersedes the historical missing-runner-wiring blocker in
`elasto-mania-current-execution-20261202.md`. Original preparation and failed
recordings remain preserved. This is original guest compatibility work;
no guest binary changes, Wine reference, deployment or benchmark box.

The Enter120/260/400/540/700 route reaches the clifftop. The representative
save is S1040, requested1040+20 and saved exactly1040. Its personally reviewed
640×480 image shows the bike by the tree. Ordinary Up1060..1160 moves it off
the cliff; the reviewed continuation shows the bike inverted and airborne.
Fresh A/C/R through1250 passes full memory hash,152104 guest crossings and
digest, all19 host parts, identical end PNG and byte-exact non-META snapshot
roundtrip. S1030 was also restorable but showed Loading; it is excluded.

The qualifying WARP is1040..1294. Original loop-top counters give
24857−16668 = **8189 guest milliseconds** and6348−6109 = **239 presentation
events**. Strict Node replay passes full-memory hash
`4126093784:2352928355`,254 run calls,15185 export calls,1242114 import calls,
1 MEM event/1161904 bytes and1 instance, with no loose mismatches or side
segments. `loadRecipe` validates the capsule. No batch-time normalization,
CPU timing, FPS or level-completion claim is made.

The recorder uses documented `--replay-sync=none`. Heavy and known-writers
scans repeatedly exceeded finite guards; a complete known-writers calibration
passed full replay but lasted only7840 guestms, so it remains excluded.
That calibration recorded0 MEM patches. The final no-scan recording still
must, and does, pass strict calls/results and full-memory hash; its actual
1 MEM event is retained explicitly. No recorder or host code was changed.

The exact base is retained SHA c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644;
the actual snapshot twin is08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8.
Original base-source/build recovery, current per-stage host Git/WIP/new-file
patches and media hashes are in the run. A shared sync changed the default
region mirror mid-task; the supported WINE_REGION_MAP override selects the
exact prior mirror recovered from Git and checked against VERIFY's SHA.
All512 media paths remain unchanged after execution.

The capsule records snapshot/WARP/module/input/recipe identities, real
boundaries, counts, segments and hashed capture logs. The original preparation
recipe is byte-preserved as `preparation-recipe-20261202.json`. The designated
quiet benchmark worker has been notified; native V8/SpiderMonkey CPU remains
pending. Final capture and correctness scope exit0/leakedfalse. All earlier
partial/time-bound/Loading scopes remain honestly recorded and closed.
Box ID/state/expiry/create/delete/stop receipt are all null.
