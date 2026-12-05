# Pinball: one new ordinary score advance, 2026-12-05

Continued the qualified ordinary game and personally viewed **83,500** at
batch 3002: **51,750 new points** beyond the retained checkpoint. The panel
now says **Wormhole Open** and still offers **Launch Ramp To Accept Re-Entry
Training**. No mission acceptance or completion is claimed. Original guest
controls and inspection serve Windows 98 emulator compatibility.

Evidence: `scratch/runs/pinball-progress-20261205T044001/`.
Personally viewed the prior run's `restored.png`, then this run's
`reference.png` and `restored.png`. The two new full 640×480 PNG files are
byte-identical (SHA-256
`7562b5ea8ad31055cc17f861c454d280cbfb3db08b5e3627578ad10d2ab28482`).
This verifies the visible short continuation, not strict memory/crossing
equivalence or performance.

## Qualified checkpoint and actual short restore

The [00:25 note](pinball-score-progress-20261205T0025.md), its actual files,
and subsequent Pinball board notes resolve the starting checkpoint to
`scratch/runs/20261205T0025-pinball-score-progress/progress.wasnap`, batch
2301, SHA-256
`d3396e4d0655f1a05655205dc815ae52a0ff0af057579153274b15c67285866a`.
No later qualified replacement appeared before this task.

One ordinary continuation loaded that checkpoint, saved normally at **3001**,
and stopped at **3002**. The new `progress.wasnap` is **2,656,110 bytes**,
SHA-256
`b26b112e59616b54c1f6324c820dae5faad8d127dd55812b9acee68eaaba9cfd`.
The sole second guest loaded this new checkpoint normally (one instance,
19 parts), advanced to 3002, and produced the matching reviewed image.
Both guests and native supervisors exited 0 with `leaked:false`; every
tracked PID was absent at verification. No failed-runtime retry occurred.

The attempted new `--input-file` flipper/capture schedule was **not consumed**:
`armRunLoop` receives `getArg('input', null)` instead of `INPUT_SPEC`, so
both saved and current input identity were null and the restored schedule
replaced the supplied file. No scheduled `before.png` or `after.png` exists.
The successful score advance is continued original ordinary play, with no
claim that new flipper presses caused it. No second gameplay attempt was made.
For a future explicitly requested ordinary action, use the existing direct
`--input=...` option or normal control transport so its identity differs;
this task makes no source fix.

## Exact recovery, verified before both guests

Use **`/usr/bin/node` as argv0 and executable, v20.20.2**, executable SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
Use the retained original `tested.wasm` in the 00:25 run, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
No module rebuild or fingerprint override was used.

Host source recovery is the original Git base
`6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus that run's
`relevant-before.patch` and `untracked-runtime.patch`, checked against
`opening-source-pins-before.json`. This task's `recovery.cjs` reconstructs
**all 237 recorded host files in memory** and verifies every SHA-256 before
each launch and again inside each guest process. Only guest host file
`lib/thread-manager.js` differed on disk; its recovered bytes are compiled
in memory at the original path. No shared source file is modified. The
other drift is `tools/native-supervise.cjs`: its recorded version also
reconstructs correctly, while the current supervisor deliberately supplies
the safety envelope and is hashed separately in the receipts.

All 67 original media files match the original `provenance.json` names,
sizes and hashes before both guests and after completion. That file and the
00:25 note retain the source URL/archive extraction recipe. Existing module,
patches, media and prior qualified/open inputs remain retained without copies
or archival mutations.

Exact argv is in `ordinary-command.json` and `restore-command.json`; the
guarded, finite launcher is `run.cjs`. To recover this new checkpoint with
the verified original host, run from the shared checkout:

```sh
/usr/bin/node scratch/runs/pinball-progress-20261205T044001/run.cjs restore
```

That command records a unique-scope restore only when its output names are
unused; do not overwrite the retained evidence. For subsequent work, create
new owned output paths while retaining the execution flags and recovery
preloads in the recorded command. Native supervision has a 900-second
deadline, blocking `flock -w 900` on global emulator slot 1, plus finite
cleanup; Pinball has no `bigMemory` setting and uses one weighted slot.

## Resource and evidence closeout

The whole reservation
`scratch/usage-watch/goal12-refill-20261205T044001-reservation.json`
remained unchanged (380,000,000 bytes). Admission checked that whole amount
against the 6 GB free-space floor. The write guard limits ordinary evidence
to 5.5 MB of the 10 MB cap, preserving the 4.5 MB final reserve, and checks
free disk before its writes. Native disk sampling also enforces 6 GB;
the minimum across both guests was **6,404,739,072 bytes**. Unique evidence
was approximately 3.14 MB before closeout. Quiet native stdout was retained
directly as small logs; that descriptor is outside the JS write interception.
The guard is not a continuous filesystem guarantee.

Both global-slot scopes and board watchers closed. No archive/delete action,
guest patch, cheat, forced guest call, WARP/CPU capture, worker, benchmark
box or deployment occurred. Box id/state/expiry/stop receipt are all null.
No automatic review rejection occurred. Only this owned note is committed;
the run retains its source patch, checks, receipts and final `result.json`.
