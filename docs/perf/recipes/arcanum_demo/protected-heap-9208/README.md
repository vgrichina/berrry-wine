# Arcanum 9208 — UNREADY preparation

The [dated game note](../../../../re-notes/arcanum-protected-heap-blocker-9208-20261219.md)
records the protected shared-heap dependency and the missing historical raw
allocation/media evidence. This task performed no original run or emulator
change. The inspected commit is source provenance, not a tested module.

Validate the entry with Node 24:

```sh
node tools/perf-suite.js validate \
  --suite=docs/perf/recipes/arcanum_demo/protected-heap-9208/suite
```

Expected: one preparation, zero runnable recipes. No snapshot, WARP, replay
equivalence, CPU or FPS result is claimed.

Future completion plan, after protected-source authorization and evidence
recovery:

1. Authenticate the retained original 35-file installed tree against the
   recovered original pinset, supply only its legitimate mounting manifest,
   and preserve original files/defaults. The old loose cache must not be
   invented; the existing notes describe the guest's normal regeneration.
2. Implement and independently test safe cross-instance carved-arena ownership
   and reclamation, including stale-link/live-peer, failed-allocation rollback,
   affine surface storage, Worker retirement and snapshot restore controls.
   Preserve all existing guards and protected unrelated scopes. Obtain causal
   baseline RED/final GREEN and the Node24 locked full build before publishing.
3. Use canonical current Git plus only the owned immutable repair overlay,
   including FD-aware source binding for render-artifact bounded reads. Admit
   sufficient disk for complete compressed capture inputs above 1.5 GB and
   available RAM above 2.5 GB; use two weighted emulator slots and maintained
   native-supervise with an absolute 600-second scope and finite cleanup.
   Keep explicit ordinary work budget and default clock/audio/quality settings.
4. Freshly reach the original menu, create a character through ordinary UI,
   reach the crash site, establish an idle player view, and issue balanced
   ordinary walking input with visible persistent displacement. Record the
   actual route/batches and complete normal game Quit separately from harness
   Quit, signals or caps. Do not reuse any closed endpoint.
5. At an actually observed gameplay boundary B, save a complete maintained
   WASNAP using a bounded quiet slide B+200, retaining the actual saved batch.
   Translate the fully recorded input route from that actual boundary. Verify
   memory/globals/host restore with tools/snapshot-verify.js. Capture a complete
   active WARP window for the maintained 8–12-second suite requirement,
   including ordinary walking and settling; prove full replay equivalence,
   fixed work, HOST/global/memory state and reviewed gameplay images. No
   compression estimate or dropped state substitutes for storage admission.
6. Only after all capture gates pass, replace this preparation with a genuine
   measurement recipe using actual artifact hashes and recovery instructions.
   Queue sufficient V8/SpiderMonkey replay repetitions on an authorized quiet
   benchmark box before claiming CPU medians. No CPU lever is part of 9208.

This plan does not authorize reopening historical failed/UNKNOWN scopes or
changing original game files, memory defaults, timing, audio or quality.
