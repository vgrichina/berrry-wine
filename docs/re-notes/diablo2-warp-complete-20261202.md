# Diablo II demo: recording cost after the 620-second timeout

Run: `scratch/runs/20261202-diablo2-warp-complete/`.
Task: **D2-WARP-NATIVE-RENDER-SCAN-COST-20261202**, open.
This is original guest compatibility/performance work in the Windows 98
emulator. No guest executable, guest memory, input implementation, renderer,
collector, or interpreter source was changed.

The capsule remains `game-preparation`. No replay hashes were queued for
quiet benchmarking. The requested complete representative WARP was not
produced; END, actual guest duration, presentation delta, final full-memory
hash, complete counts and segments remain unqualified. Another long recording
was not started after the narrow calibration failed.

## Retained evidence and diagnosis

The requested canonical `perf-blocker.json` did not exist at task entry. Its
predecessor was in `20261202-diablo2-name-entry/perf-blocker.json`; that original
is preserved. A new precise blocker now exists both in this run and under
`scratch/perf-suite/diablo2_demo/perf-blocker.json`. All seven pre-existing
canonical capsule files remain at their original paths and pass byte-for-byte
SHA-256/size preservation, including `recipe.json`, the incomplete WARP,
snapshot, paired module and map. No partial was promoted.

An independent signature-aware decoder finds only SNAP and PAGES in the
old 88,080,384-byte WARP. SNAP declares three instances and 21,489 nonzero
pages; the last PAGES event is cut by the recorder's buffered output. There
is no persisted MARK or crossing. This alone cannot establish zero guest
execution: pending recorder words had not been flushed at termination.

Fresh, independently bounded one-slot diagnostic scopes used the retained
original module, snapshot and region map. The original installed media pins
pass for all 25 files. The first 65-second probe closed with SIGKILL and
`leaked:false`. A separate 30-second Atomics probe also closed with SIGKILL
and no leaks. Worker traces show successive scan generations completing;
main-thread wait stacks point to `record.js`'s `dirtyChunks`/`scan`.
Thus this observed interval contains advancing comparisons, not evidence
of a scan-worker deadlock.

A separate 45-second progress probe captured recorder reports while it
compared memory. The last report has **807 diffs and 806 absorbs**, 2,493
imports and 920 exports, within the first requested batch. Memory is
536,870,912 bytes; that scan policy nominally compares 865,972,781,056 bytes
for those 1,613 scans. This is diagnostic work volume, not measured CPU time,
throughput, game FPS, or an extrapolated full-window duration. The prefix
includes 342 `d3d_software_prepare_step`, 142 `guest_to_wasm`, 71 `guest_alloc`,
63 `guest_free`, and 45 `d3d_software_step` exports. Only one `wait_single`
has occurred: sync imports are not the dominant observed source of scans.

## Supported-policy calibration, not qualification

Source review covered `lib/thread-manager.js`'s sync-table operations,
`lib/d3d9-software-backend.js`'s descriptor construction/binding/step sequence,
and the corresponding WAT exports. A separate one-batch calibration used the
recorder's existing flags:

- `--replay-sync=heavy --replay-sync-imports=writers`;
- sync-table range scans only for `wait_single,set_event,create_event`, with
  addresses derived from the retained region map;
- the existing `--replay-light` policy additionally names repeated native
  prepare/raster steps, bounds/sample queries and `guest_to_wasm`. Descriptor
  creation, bindings, allocation and free exports retain full scans.

The exact regex, argv and rationale are in `scan-policy.json` and
`calibration-command.json`. No recorder source fix was made. This policy
remains **unqualified**, since a completed strict full-memory replay is
mandatory and none exists.

Even this calibration did not reach batch 3476 before its independent
140-second guard; SIGTERM escalated to SIGKILL after the grace period,
`leaked:false`. Its 92,274,688-byte prefix decodes 25,560 complete events,
including 9,704 export calls, 2,493 imports and 1,159 complete MEM events
carrying 3,234,222 bytes. These are prefix counts, not full replay counts.
Only MARK 3475 is present. The open call stack is main `run` →
`gpu_stream_kick`. It has advanced through 103 completed native draw
setup/binding/free cycles, 3,020 prepare calls and 1,043 raster steps.
The final MEM event is truncated; there is no HASH or END.

The evidenced blocker is costly full-memory comparison around numerous
nested native Direct3D software callbacks. There is no isolated host
correctness defect proved here. Broad scan suppression, renderer changes,
and speculative optimization were not substituted for the one narrow
recording-defect allowance. Starting another long capture without a proved,
correct recording strategy would repeat the unresolved cost.

## Fresh ordinary movement and exact restore

The ordinary original run restored snapshot 3475, clicked open ground at
(450,300), then returned toward (250,180), through batch 3525. Mouse downs
at 3481/3501 have matching releases at 3483/3503. I personally viewed
`ordinary-start.png`, `ordinary-moved.png`, and `ordinary-end.png`: the
Barbarian walks, terrain/wagon positions scroll, and the life/mana HUD and
NPCs remain visible. This qualifies this town movement route, not combat,
audio, browser behavior or game completion.

Fresh A/C at 3525 match memory `2c776125:3d10efc2`, **137,615 crossings**,
crossing digest `a3f80130:ea2c4737`, all 19 host parts and PNG bytes. The
ordinary and verified end PNGs match. Re-saving with the same input recipe
matches all 22 non-META snapshot chunks exactly. `verify/verdict.json` holds
the complete per-part digests.

The initial R check accidentally omitted the input recipe and differed only
in HOST `run-loop`, which holds the scheduled input queue. Its failed verifier
and successful inner runtime receipts are retained. The corrected fresh
same-input R scope passed; no refusal or guest-state mismatch was bypassed.
All ordinary and A/C/R runtimes exited zero with no leaks.

The authoritative prepared module SHA-256 is
`5007447926ed42085020f5cc1d450dbff6efc9202ca33c981b626d918df88074`;
the base is `79ac087fe48c259c1b5e808b0f55beef4720a26c1b7269e82ad6382bbdc2e522`.
The retained original snapshot, fresh verified snapshot, source commits and
relevant binary diffs are pinned in the run. `WINE_REGION_MAP` must select
`original-region-map.cjs`, never the changing shared build map. Run-local
launchers reproduce the bounded scopes through the common one-slot helper
and `tools/native-supervise.cjs`.

No local performance timing, benchmark box or deployment occurred. Box ID,
state, expiry, creation/deletion time and stop receipt are all null. All failed
scopes are closed and have no reusable endpoint. No automatic-review rejection
occurred. This is a documentation/evidence-only publication; no code build was
needed. Artifact/schema, media, input balance, restore, process cleanup and
old-capsule preservation checks are recorded, with `result.json` published last.
